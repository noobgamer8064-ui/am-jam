-- ============================================================================
-- আম - জাম (Am - Jam) — Part 3 of 6: Internal Helpers & Fair Server-Side Bot AI
-- Run after 02_rls_and_security.sql
-- ============================================================================

-- Safe schema health check (does not expose any user or room data)
create or replace function public.ft_ping()
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'ok', true,
    'schema', 'am_jam_v1',
    'server_time', now()
  );
$$;

-- Generate unique 6-character alphanumeric room code
create or replace function public.ft_generate_room_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_i int;
begin
  loop
    v_code := '';
    for v_i in 1..6 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.rooms where code = v_code);
  end loop;
  return v_code;
end;
$$;

-- Detect four matching fruit cards (ডাব / coconut NEVER forms a winning set)
create or replace function public.ft_find_winning_fruit(p_cards jsonb)
returns text
language sql
immutable
as $$
  select elem->>'fruit_id'
  from jsonb_array_elements(coalesce(p_cards, '[]'::jsonb)) as elem
  where elem->>'fruit_id' <> 'coconut'
  group by elem->>'fruit_id'
  having count(*) >= 4
  limit 1;
$$;

-- Next active participant_id in fixed clockwise order
create or replace function public.ft_next_active_participant(p_active uuid[], p_current uuid)
returns uuid
language plpgsql
immutable
as $$
declare
  v_len int := coalesce(array_length(p_active, 1), 0);
  v_idx int;
begin
  if v_len < 2 then
    return null;
  end if;
  v_idx := array_position(p_active, p_current);
  if v_idx is null then
    return null;
  end if;
  return p_active[(v_idx % v_len) + 1];
end;
$$;

-- Record public event inside current room transaction
create or replace function public.ft_log_event(
  p_room_id uuid,
  p_round_id uuid,
  p_event_type text,
  p_actor_participant_id uuid,
  p_target_participant_id uuid,
  p_payload jsonb,
  p_idempotency_key text default null
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seq bigint;
begin
  select coalesce(max(event_seq), 0) + 1 into v_seq
  from public.game_events
  where room_id = p_room_id;

  insert into public.game_events (
    room_id, round_id, event_seq, event_type,
    actor_participant_id, target_participant_id, payload, idempotency_key
  ) values (
    p_room_id, p_round_id, v_seq, p_event_type,
    p_actor_participant_id, p_target_participant_id, coalesce(p_payload, '{}'::jsonb), p_idempotency_key
  );
  return v_seq;
end;
$$;

-- FAIR SERVER-SIDE BOT DECISION FUNCTION (INTERNAL ONLY — never granted to clients)
-- Accepts ONLY the bot's OWN private hand, its difficulty, and publicly revealed fruits.
-- NEVER queries player_hands or inspects any other player's cards.
create or replace function public.ft_choose_bot_card(
  p_hand jsonb,
  p_difficulty text,
  p_public_revealed_fruits text[] default '{}'
)
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  v_len int := jsonb_array_length(coalesce(p_hand, '[]'::jsonb));
  v_chosen_id text;
  v_coconut_id text;
  v_top_fruit text;
  v_top_count int;
begin
  if v_len = 0 then
    raise exception 'EMPTY_BOT_HAND';
  end if;

  if v_len = 1 then
    return p_hand->0->>'id';
  end if;

  select elem->>'id' into v_coconut_id
  from jsonb_array_elements(p_hand) as elem
  where elem->>'fruit_id' = 'coconut'
  limit 1;

  -- Identify the bot's own strongest fruit group
  select elem->>'fruit_id', count(*)::int
    into v_top_fruit, v_top_count
  from jsonb_array_elements(p_hand) as elem
  where elem->>'fruit_id' <> 'coconut'
  group by elem->>'fruit_id'
  order by count(*) desc, min(elem->>'id') asc
  limit 1;

  if p_difficulty = 'easy' then
    -- Easy: legal choice, only occasionally protects a 3-card set; often random.
    if v_top_count >= 3 and random() < 0.35 then
      select elem->>'id' into v_chosen_id
      from jsonb_array_elements(p_hand) as elem
      where elem->>'fruit_id' <> v_top_fruit
      order by random()
      limit 1;
    else
      select elem->>'id' into v_chosen_id
      from jsonb_array_elements(p_hand) as elem
      order by random()
      limit 1;
    end if;

  elsif p_difficulty = 'medium' then
    -- Medium: protects its own largest fruit group; passes ডাব defensively when protecting a set.
    if v_top_count >= 2 and v_coconut_id is not null and random() < 0.65 then
      v_chosen_id := v_coconut_id;
    else
      with fruit_counts as (
        select
          elem->>'id' as card_id,
          elem->>'fruit_id' as fruit_id,
          count(*) over (partition by elem->>'fruit_id') as grp_size
        from jsonb_array_elements(p_hand) as elem
      )
      select card_id into v_chosen_id
      from fruit_counts
      where fruit_id <> coalesce(v_top_fruit, '')
      order by
        case when fruit_id = 'coconut' then 0 else 1 end,
        grp_size asc,
        random()
      limit 1;
    end if;

  else
    -- Hard: strictly preserves its strongest fruit set; prioritizes passing safe ডাব
    -- (never completes a 4-of-a-kind for the next player!) or smallest uncollected singleton.
    if v_coconut_id is not null and v_top_count >= 2 then
      v_chosen_id := v_coconut_id;
    else
      with fruit_counts as (
        select
          elem->>'id' as card_id,
          elem->>'fruit_id' as fruit_id,
          count(*) over (partition by elem->>'fruit_id') as grp_size,
          (elem->>'fruit_id' = any(coalesce(p_public_revealed_fruits, '{}'))) as is_revealed
        from jsonb_array_elements(p_hand) as elem
      )
      select card_id into v_chosen_id
      from fruit_counts
      where fruit_id <> coalesce(v_top_fruit, '') or v_len = 1
      order by
        case when fruit_id = 'coconut' then 0 else 1 end,
        case when is_revealed then 0 else 1 end,
        grp_size asc,
        card_id asc
      limit 1;
    end if;
  end if;

  if v_chosen_id is null then
    v_chosen_id := p_hand->0->>'id';
  end if;

  return v_chosen_id;
end;
$$;

-- Internal deterministic pass executor shared identically by HUMAN and BOT moves
create or replace function public.ft_apply_pass_internal(
  p_room_id uuid,
  p_sender_pid uuid,
  p_card_id text,
  p_idempotency_key text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
  v_round public.rounds%rowtype;
  v_sender_hand jsonb;
  v_receiver_pid uuid;
  v_receiver_hand jsonb;
  v_card jsonb;
  v_active uuid[];
  v_eliminated uuid[];
  v_next_turn uuid;
  v_check_pid uuid;
  v_check_hand jsonb;
  v_win_fruit text;
  v_win_cards jsonb;
  v_placement int;
  v_points int;
  v_prev_total int;
  v_last_pid uuid;
  v_from_seat int;
  v_to_seat int;
  v_winner_ids uuid[];
  v_max_score int;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  -- Idempotency check prevents duplicate passes or race-condition double bot moves
  if p_idempotency_key is not null and exists (
    select 1 from public.game_events
    where room_id = p_room_id and idempotency_key = p_idempotency_key
  ) then
    return;
  end if;

  if v_room.status <> 'playing' then
    raise exception 'ROUND_NOT_ACTIVE';
  end if;

  select * into v_round
  from public.rounds
  where room_id = p_room_id and round_number = v_room.current_round
  for update;

  if not found or v_round.status <> 'playing' then
    raise exception 'ROUND_NOT_ACTIVE';
  end if;

  if v_round.current_turn_participant_id <> p_sender_pid then
    raise exception 'NOT_YOUR_TURN';
  end if;

  if array_position(v_round.active_order, p_sender_pid) is null then
    raise exception 'PLAYER_NOT_ACTIVE';
  end if;

  select cards into v_sender_hand
  from public.player_hands
  where round_id = v_round.id and participant_id = p_sender_pid
  for update;

  select elem into v_card
  from jsonb_array_elements(coalesce(v_sender_hand, '[]'::jsonb)) as elem
  where elem->>'id' = p_card_id
  limit 1;

  if v_card is null then
    raise exception 'CARD_NOT_OWNED';
  end if;

  v_receiver_pid := public.ft_next_active_participant(v_round.active_order, p_sender_pid);
  if v_receiver_pid is null then
    raise exception 'NO_RECIPIENT';
  end if;

  select cards into v_receiver_hand
  from public.player_hands
  where round_id = v_round.id and participant_id = v_receiver_pid
  for update;

  -- Remove card from sender and append to receiver
  select coalesce(jsonb_agg(elem), '[]'::jsonb) into v_sender_hand
  from jsonb_array_elements(v_sender_hand) as elem
  where elem->>'id' <> p_card_id;

  v_receiver_hand := coalesce(v_receiver_hand, '[]'::jsonb) || jsonb_build_array(v_card);

  update public.player_hands
  set cards = v_sender_hand, updated_at = now()
  where round_id = v_round.id and participant_id = p_sender_pid;

  update public.player_hands
  set cards = v_receiver_hand, updated_at = now()
  where round_id = v_round.id and participant_id = v_receiver_pid;

  select seat_index into v_from_seat from public.room_participants where participant_id = p_sender_pid;
  select seat_index into v_to_seat from public.room_participants where participant_id = v_receiver_pid;

  -- Log public pass event WITHOUT revealing card id/fruit/number
  perform public.ft_log_event(
    p_room_id, v_round.id, 'card_passed',
    p_sender_pid, v_receiver_pid,
    jsonb_build_object('from_seat', v_from_seat, 'to_seat', v_to_seat),
    p_idempotency_key
  );

  v_active := v_round.active_order;
  v_eliminated := v_round.eliminated_order;
  v_next_turn := v_receiver_pid;

  -- Deterministic four-of-a-kind check: sender first, then receiver
  foreach v_check_pid in array array[p_sender_pid, v_receiver_pid] loop
    exit when coalesce(array_length(v_active, 1), 0) <= 1;

    select cards into v_check_hand
    from public.player_hands
    where round_id = v_round.id and participant_id = v_check_pid;

    v_win_fruit := public.ft_find_winning_fruit(v_check_hand);
    if v_win_fruit is not null then
      select coalesce(jsonb_agg(elem order by (elem->>'number')::int), '[]'::jsonb)
        into v_win_cards
      from jsonb_array_elements(v_check_hand) as elem
      where elem->>'fruit_id' = v_win_fruit;

      -- Remove winning 4-card set without redistribution
      select coalesce(jsonb_agg(elem), '[]'::jsonb)
        into v_check_hand
      from jsonb_array_elements(v_check_hand) as elem
      where elem->>'fruit_id' <> v_win_fruit;

      update public.player_hands
      set cards = v_check_hand, is_eliminated = true, updated_at = now()
      where round_id = v_round.id and participant_id = v_check_pid;

      if v_check_pid = v_receiver_pid then
        v_next_turn := public.ft_next_active_participant(v_active, v_receiver_pid);
      end if;

      v_active := array_remove(v_active, v_check_pid);
      v_eliminated := array_append(v_eliminated, v_check_pid);
      v_placement := array_length(v_eliminated, 1);
      v_points := coalesce(v_room.score_schedule[v_placement], 0);

      select coalesce(sum(points), 0) into v_prev_total
      from public.player_scores
      where room_id = p_room_id and participant_id = v_check_pid;

      insert into public.player_scores (
        room_id, round_number, participant_id, placement, points,
        cumulative_points, winning_fruit, winning_cards
      ) values (
        p_room_id, v_room.current_round, v_check_pid, v_placement, v_points,
        v_prev_total + v_points, v_win_fruit, v_win_cards
      );

      perform public.ft_log_event(
        p_room_id, v_round.id, 'four_of_a_kind',
        v_check_pid, null,
        jsonb_build_object(
          'fruit_id', v_win_fruit,
          'placement', v_placement,
          'points', v_points
        )
      );
    end if;
  end loop;

  -- Finish round if <= 1 active participant remains (last player gets 0 points)
  if coalesce(array_length(v_active, 1), 0) <= 1 then
    if array_length(v_active, 1) = 1 then
      v_last_pid := v_active[1];
      v_eliminated := array_append(v_eliminated, v_last_pid);
      v_placement := array_length(v_eliminated, 1);

      select coalesce(sum(points), 0) into v_prev_total
      from public.player_scores
      where room_id = p_room_id and participant_id = v_last_pid;

      insert into public.player_scores (
        room_id, round_number, participant_id, placement, points,
        cumulative_points, winning_fruit, winning_cards
      ) values (
        p_room_id, v_room.current_round, v_last_pid, v_placement, 0,
        v_prev_total, null, '[]'::jsonb
      );
    end if;

    update public.rounds
    set status = 'completed',
        active_order = '{}',
        eliminated_order = v_eliminated,
        current_turn_participant_id = null,
        last_sender_participant_id = p_sender_pid,
        state_version = state_version + 1,
        ended_at = now()
    where id = v_round.id;

    if v_room.current_round >= v_room.round_count then
      -- Tournament complete: equal totals share rank (no invented tie-break)
      select max(total_pts) into v_max_score
      from (
        select sum(points) as total_pts
        from public.player_scores
        where room_id = p_room_id
        group by participant_id
      ) t;

      select coalesce(array_agg(participant_id), '{}') into v_winner_ids
      from (
        select participant_id, sum(points) as total_pts
        from public.player_scores
        where room_id = p_room_id
        group by participant_id
        having sum(points) = v_max_score
      ) w;

      update public.tournaments
      set status = 'completed',
          winner_participant_ids = v_winner_ids,
          ended_at = now()
      where room_id = p_room_id;

      update public.rooms
      set status = 'tournament_results',
          state_version = state_version + 1,
          updated_at = now()
      where id = p_room_id;
    else
      update public.rooms
      set status = 'round_results',
          state_version = state_version + 1,
          updated_at = now()
      where id = p_room_id;
    end if;
  else
    update public.rounds
    set active_order = v_active,
        eliminated_order = v_eliminated,
        current_turn_participant_id = v_next_turn,
        last_sender_participant_id = p_sender_pid,
        state_version = state_version + 1
    where id = v_round.id;

    update public.rooms
    set state_version = state_version + 1,
        updated_at = now()
    where id = p_room_id;
  end if;
end;
$$;
