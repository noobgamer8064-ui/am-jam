-- ============================================================================
-- আম - জাম (Am - Jam) — Part 5 of 6: Round Start, Human Pass, Bot Turn & Reconnect
-- Run after 04_game_rpcs_part1_rooms.sql
-- ============================================================================

-- Starts tournament & deals Round 1, or deals the next round after round_results
create or replace function public.ft_start_tournament_or_round(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_pids uuid[];
  v_human_count int;
  v_not_ready int;
  v_next_round int;
  v_starter_idx int;
  v_round_id uuid;
  v_deck jsonb;
  v_shuffled jsonb;
  v_attempt int;
  v_has_instant_win boolean;
  v_cursor int;
  v_take int;
  v_idx int;
  v_pid uuid;
  v_hand jsonb;
  v_hands jsonb[];
  v_host_pid uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;
  if v_room.host_user_id <> v_uid then
    raise exception 'HOST_ONLY';
  end if;
  if v_room.status not in ('lobby','round_results') then
    raise exception 'INVALID_ROOM_STATE';
  end if;

  select array_agg(participant_id order by seat_index asc),
         count(*) filter (where player_type = 'human'),
         count(*) filter (where not is_ready)
    into v_pids, v_human_count, v_not_ready
  from public.room_participants
  where room_id = p_room_id;

  if coalesce(v_human_count, 0) < 1 then
    raise exception 'NO_HUMAN_PLAYERS';
  end if;
  if coalesce(array_length(v_pids, 1), 0) <> v_room.max_players then
    raise exception 'WAITING_FOR_PLAYERS';
  end if;
  if v_room.status = 'lobby' and v_not_ready > 0 then
    raise exception 'PLAYERS_NOT_READY';
  end if;

  select participant_id into v_host_pid
  from public.room_participants
  where room_id = p_room_id and player_type = 'human' and human_user_id = v_uid;

  v_next_round := v_room.current_round + 1;
  if v_next_round > v_room.round_count then
    raise exception 'TOURNAMENT_COMPLETE';
  end if;

  insert into public.tournaments (room_id, round_count, current_round, status)
  values (p_room_id, v_room.round_count, v_next_round, 'active')
  on conflict (room_id) do update
  set current_round = v_next_round, status = 'active';

  -- Build exact 4N + 1 deck: 4 cards per fruit (1..4) + 1 special ডাব card
  select jsonb_agg(card_obj) into v_deck
  from (
    select jsonb_build_object('id', f || '_' || n::text, 'fruit_id', f, 'number', n) as card_obj
    from unnest(v_room.selected_fruits) as f
    cross join generate_series(1, 4) as n
    union all
    select jsonb_build_object('id', 'coconut_special', 'fruit_id', 'coconut', 'number', 0)
  ) d;

  v_starter_idx := ((v_next_round - 1) % v_room.max_players) + 1; -- 1-indexed

  -- Shuffle fairly & avoid dealing an instant pre-pass 4-of-a-kind
  for v_attempt in 1..12 loop
    select jsonb_agg(elem order by random()) into v_shuffled
    from jsonb_array_elements(v_deck) as elem;

    v_cursor := 0;
    v_has_instant_win := false;
    v_hands := array[]::jsonb[];

    for v_idx in 1..v_room.max_players loop
      v_take := case when v_idx = v_starter_idx then 5 else 4 end;
      select jsonb_agg(elem) into v_hand
      from (
        select elem
        from jsonb_array_elements(v_shuffled) with ordinality as t(elem, ord)
        where ord > v_cursor and ord <= v_cursor + v_take
      ) sub;
      v_cursor := v_cursor + v_take;
      if public.ft_find_winning_fruit(v_hand) is not null then
        v_has_instant_win := true;
      end if;
      v_hands := array_append(v_hands, v_hand);
    end loop;

    exit when not v_has_instant_win;
  end loop;

  insert into public.rounds (
    room_id, round_number, status, selected_fruits,
    active_order, eliminated_order, current_turn_participant_id
  ) values (
    p_room_id, v_next_round, 'playing', v_room.selected_fruits,
    v_pids, '{}', v_pids[v_starter_idx]
  ) returning id into v_round_id;

  for v_idx in 1..v_room.max_players loop
    v_pid := v_pids[v_idx];
    insert into public.player_hands (round_id, participant_id, cards, is_eliminated)
    values (v_round_id, v_pid, v_hands[v_idx], false);
  end loop;

  update public.rooms
  set status = 'playing',
      current_round = v_next_round,
      state_version = state_version + 1,
      pause_reason = null,
      updated_at = now()
  where id = p_room_id;

  perform public.ft_log_event(
    p_room_id, v_round_id, 'round_started', v_host_pid, v_pids[v_starter_idx],
    jsonb_build_object('round_number', v_next_round, 'deck_size', 4 * v_room.max_players + 1)
  );

  return public.ft_get_game_view(p_room_id);
end;
$$;

-- Human player pass action (derives participant_id strictly from auth.uid())
create or replace function public.ft_pass_card(
  p_room_id uuid,
  p_card_id text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_my_pid uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  select participant_id into v_my_pid
  from public.room_participants
  where room_id = p_room_id
    and player_type = 'human'
    and human_user_id = v_uid
  limit 1;

  if v_my_pid is null then
    raise exception 'NOT_ROOM_MEMBER';
  end if;

  perform public.ft_apply_pass_internal(p_room_id, v_my_pid, p_card_id, p_idempotency_key);
  return public.ft_get_game_view(p_room_id);
end;
$$;

-- Trusted server-side bot turn RPC (atomic, locked, idempotent, zero hidden-hand peeking)
create or replace function public.ft_execute_bot_turn(
  p_room_id uuid,
  p_expected_version bigint default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_round public.rounds%rowtype;
  v_bot public.room_participants%rowtype;
  v_bot_hand jsonb;
  v_revealed_fruits text[];
  v_chosen_card_id text;
  v_key text;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if not public.is_room_member(p_room_id) then
    raise exception 'NOT_ROOM_MEMBER';
  end if;

  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  -- If already completed idempotently, return fresh snapshot safely
  if p_idempotency_key is not null and exists (
    select 1 from public.game_events
    where room_id = p_room_id and idempotency_key = p_idempotency_key
  ) then
    return public.ft_get_game_view(p_room_id);
  end if;

  if v_room.status <> 'playing' then
    return public.ft_get_game_view(p_room_id);
  end if;

  select * into v_round
  from public.rounds
  where room_id = p_room_id and round_number = v_room.current_round
  for update;

  if not found or v_round.status <> 'playing' or v_round.current_turn_participant_id is null then
    return public.ft_get_game_view(p_room_id);
  end if;

  -- Optimistic version guard prevents concurrent human clients from double-playing a bot turn
  if p_expected_version is not null and v_round.state_version <> p_expected_version then
    return public.ft_get_game_view(p_room_id);
  end if;

  select * into v_bot
  from public.room_participants
  where participant_id = v_round.current_turn_participant_id
    and room_id = p_room_id;

  -- Strictly execute ONLY if the current turn belongs to a bot participant
  if not found or v_bot.player_type <> 'bot' then
    return public.ft_get_game_view(p_room_id);
  end if;

  -- Read ONLY this bot's own private hand (never any other player's hand)
  select cards into v_bot_hand
  from public.player_hands
  where round_id = v_round.id and participant_id = v_bot.participant_id;

  -- Publicly revealed fruits only (already eliminated winning sets)
  select coalesce(array_agg(distinct winning_fruit), '{}') into v_revealed_fruits
  from public.player_scores
  where room_id = p_room_id
    and round_number = v_room.current_round
    and winning_fruit is not null;

  v_chosen_card_id := public.ft_choose_bot_card(v_bot_hand, v_bot.bot_difficulty, v_revealed_fruits);
  v_key := coalesce(nullif(trim(p_idempotency_key), ''), 'bot_' || v_round.id::text || '_v' || v_round.state_version::text);

  perform public.ft_apply_pass_internal(p_room_id, v_bot.participant_id, v_chosen_card_id, v_key);
  return public.ft_get_game_view(p_room_id);
end;
$$;

-- Heartbeat & 60s reconnect hold (NEVER marks bots as disconnected)
create or replace function public.ft_heartbeat(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_expired_count int;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  update public.room_participants
  set last_heartbeat = now(),
      connection_status = 'connected',
      reconnect_deadline = null
  where room_id = p_room_id
    and player_type = 'human'
    and human_user_id = v_uid;

  if not found then
    raise exception 'NOT_ROOM_MEMBER';
  end if;

  if v_room.status = 'playing' then
    -- Mark silent HUMAN participants (>25s) as disconnected with a 60s hold.
    -- Bots are explicitly excluded (player_type = 'human').
    update public.room_participants
    set connection_status = 'disconnected',
        reconnect_deadline = coalesce(reconnect_deadline, now() + interval '60 seconds')
    where room_id = p_room_id
      and player_type = 'human'
      and connection_status = 'connected'
      and last_heartbeat < now() - interval '25 seconds';

    select count(*) into v_expired_count
    from public.room_participants
    where room_id = p_room_id
      and player_type = 'human'
      and connection_status = 'disconnected'
      and reconnect_deadline is not null
      and reconnect_deadline <= now();

    if v_expired_count > 0 then
      update public.rooms
      set status = 'paused',
          pause_reason = 'reconnect_timeout_expired',
          state_version = state_version + 1,
          updated_at = now()
      where id = p_room_id;
    end if;
  end if;

  return public.ft_get_game_view(p_room_id);
end;
$$;

-- Host-approved post-timeout policy: extend 60s or safely close room
create or replace function public.ft_resolve_timeout(p_room_id uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;
  if v_room.host_user_id <> v_uid then
    raise exception 'HOST_ONLY';
  end if;

  if p_action = 'extend_60s' then
    update public.room_participants
    set reconnect_deadline = now() + interval '60 seconds'
    where room_id = p_room_id
      and player_type = 'human'
      and connection_status = 'disconnected';

    update public.rooms
    set status = 'playing',
        pause_reason = null,
        state_version = state_version + 1,
        updated_at = now()
    where id = p_room_id;

    return public.ft_get_game_view(p_room_id);
  elsif p_action = 'close_room' then
    return public.ft_close_room(p_room_id);
  else
    raise exception 'INVALID_TIMEOUT_ACTION';
  end if;
end;
$$;
