-- ============================================================================
-- আম - জাম (Am - Jam) — Part 4 of 6: Profile, Game View & Room Management RPCs
-- Run after 03_helpers_and_bot_ai.sql
-- ============================================================================

create or replace function public.ft_upsert_profile(p_display_name text, p_avatar_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := trim(coalesce(p_display_name, ''));
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 24 then
    raise exception 'INVALID_DISPLAY_NAME';
  end if;

  insert into public.profiles (user_id, display_name, avatar_id, updated_at)
  values (v_uid, v_name, coalesce(nullif(p_avatar_id, ''), 'mango'), now())
  on conflict (user_id) do update
  set display_name = excluded.display_name,
      avatar_id = excluded.avatar_id,
      updated_at = now();

  return jsonb_build_object('ok', true, 'user_id', v_uid);
end;
$$;

-- Returns caller-scoped private view: ONLY caller's own human hand + public room state.
-- Bot hands and other human hands are NEVER included.
create or replace function public.ft_get_game_view(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_uid uuid := auth.uid();
  v_my_pid uuid;
  v_room public.rooms%rowtype;
  v_round public.rounds%rowtype;
  v_has_round boolean := false;
  v_my_hand jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  select rp.participant_id into v_my_pid
  from public.room_participants rp
  where rp.room_id = p_room_id
    and rp.player_type = 'human'
    and rp.human_user_id = v_uid
  limit 1;

  if v_my_pid is null then
    raise exception 'NOT_ROOM_MEMBER';
  end if;

  select * into v_room from public.rooms where id = p_room_id;
  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  if v_room.current_round > 0 then
    select * into v_round
    from public.rounds
    where room_id = p_room_id and round_number = v_room.current_round;
    v_has_round := found;
  end if;

  if v_has_round then
    -- Strictly read ONLY caller's own human participant hand
    select coalesce(ph.cards, '[]'::jsonb) into v_my_hand
    from public.player_hands ph
    join public.room_participants rp on rp.participant_id = ph.participant_id
    where ph.round_id = v_round.id
      and ph.participant_id = v_my_pid
      and rp.player_type = 'human'
      and rp.human_user_id = v_uid;
  end if;

  return jsonb_build_object(
    'my_user_id', v_uid,
    'my_participant_id', v_my_pid,
    'server_time', now(),
    'room', jsonb_build_object(
      'id', v_room.id,
      'code', v_room.code,
      'host_id', v_room.host_user_id,
      'status', v_room.status,
      'max_players', v_room.max_players,
      'bot_count', v_room.bot_count,
      'required_human_count', v_room.max_players - v_room.bot_count,
      'bot_difficulty', v_room.bot_difficulty,
      'round_count', v_room.round_count,
      'score_schedule', v_room.score_schedule,
      'selected_fruits', v_room.selected_fruits,
      'current_round', v_room.current_round,
      'state_version', v_room.state_version,
      'pause_reason', v_room.pause_reason
    ),
    'round', case when v_has_round then jsonb_build_object(
      'id', v_round.id,
      'round_number', v_round.round_number,
      'status', v_round.status,
      'active_order', v_round.active_order,
      'eliminated_order', v_round.eliminated_order,
      'current_turn_participant_id', v_round.current_turn_participant_id,
      'last_sender_participant_id', v_round.last_sender_participant_id,
      'state_version', v_round.state_version
    ) else null end,
    'players', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'participant_id', rp.participant_id,
          'player_type', rp.player_type,
          'bot_difficulty', rp.bot_difficulty,
          'display_name', rp.display_name,
          'avatar_id', rp.avatar_id,
          'seat_index', rp.seat_index,
          'is_ready', rp.is_ready,
          'is_host', rp.is_host,
          'connection_status', rp.connection_status,
          'reconnect_seconds_left',
            case
              when rp.player_type = 'human'
                   and rp.connection_status = 'disconnected'
                   and rp.reconnect_deadline is not null
              then greatest(0, floor(extract(epoch from (rp.reconnect_deadline - now())))::int)
              else null
            end,
          'card_count',
            case when v_has_round then
              coalesce((
                select jsonb_array_length(ph.cards)
                from public.player_hands ph
                where ph.round_id = v_round.id and ph.participant_id = rp.participant_id
              ), 0)
            else 0 end,
          'is_eliminated',
            case when v_has_round then
              coalesce((
                select ph.is_eliminated
                from public.player_hands ph
                where ph.round_id = v_round.id and ph.participant_id = rp.participant_id
              ), false)
            else false end,
          'round_placement', (
            select ps.placement
            from public.player_scores ps
            where ps.room_id = p_room_id
              and ps.round_number = v_room.current_round
              and ps.participant_id = rp.participant_id
            limit 1
          ),
          'total_points', coalesce((
            select sum(ps.points)
            from public.player_scores ps
            where ps.room_id = p_room_id and ps.participant_id = rp.participant_id
          ), 0)
        ) order by rp.seat_index asc
      )
      from public.room_participants rp
      where rp.room_id = p_room_id
    ), '[]'::jsonb),
    'my_hand', coalesce(v_my_hand, '[]'::jsonb),
    'scores', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'round_number', ps.round_number,
          'participant_id', ps.participant_id,
          'placement', ps.placement,
          'points', ps.points,
          'cumulative_points', ps.cumulative_points,
          'winning_fruit', ps.winning_fruit,
          'winning_cards', ps.winning_cards
        ) order by ps.round_number asc, ps.placement asc
      )
      from public.player_scores ps
      where ps.room_id = p_room_id
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(ev order by (ev->>'event_seq')::bigint asc)
      from (
        select jsonb_build_object(
          'event_seq', ge.event_seq,
          'event_type', ge.event_type,
          'actor_participant_id', ge.actor_participant_id,
          'target_participant_id', ge.target_participant_id,
          'payload', ge.payload
        ) as ev
        from public.game_events ge
        where ge.room_id = p_room_id
        order by ge.event_seq desc
        limit 25
      ) recent
    ), '[]'::jsonb)
  );
end;
$$;

-- Create room with total seats (2–7), bot count (0..max_players-1), and optional bot difficulty
create or replace function public.ft_create_room(
  p_max_players int,
  p_round_count int,
  p_score_schedule int[],
  p_selected_fruits text[],
  p_display_name text,
  p_avatar_id text,
  p_bot_count int default 0,
  p_bot_difficulty text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_allowed text[] := array['mango','jamun','jackfruit','lychee','guava','pineapple','watermelon'];
  v_bot_avatars text[] := array['jamun','jackfruit','lychee','guava','pineapple','watermelon'];
  v_bot_names text[] := array['রোবট ১','রোবট ২','রোবট ৩','রোবট ৪','রোবট ৫','রোবট ৬'];
  v_room_id uuid;
  v_code text;
  v_host_pid uuid;
  v_host_name text := trim(coalesce(p_display_name, ''));
  v_fruit text;
  v_score int;
  v_effective_diff text;
  v_i int;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if p_max_players < 2 or p_max_players > 7 then
    raise exception 'INVALID_PLAYER_COUNT';
  end if;
  if p_bot_count < 0 or p_bot_count >= p_max_players then
    raise exception 'INVALID_BOT_COUNT';
  end if;

  if p_bot_count = 0 then
    v_effective_diff := null;
  else
    v_effective_diff := coalesce(nullif(lower(trim(p_bot_difficulty)), ''), 'medium');
    if v_effective_diff not in ('easy','medium','hard') then
      raise exception 'INVALID_BOT_DIFFICULTY';
    end if;
  end if;

  if p_round_count < p_max_players or p_round_count > 21 then
    raise exception 'INVALID_ROUND_COUNT';
  end if;
  if coalesce(array_length(p_selected_fruits, 1), 0) <> p_max_players then
    raise exception 'INVALID_FRUIT_COUNT';
  end if;
  if (select count(distinct f) from unnest(p_selected_fruits) f) <> p_max_players then
    raise exception 'DUPLICATE_FRUITS';
  end if;
  foreach v_fruit in array p_selected_fruits loop
    if not (v_fruit = any(v_allowed)) then
      raise exception 'UNKNOWN_FRUIT';
    end if;
  end loop;
  if coalesce(array_length(p_score_schedule, 1), 0) <> p_max_players then
    raise exception 'INVALID_SCORE_SCHEDULE';
  end if;
  foreach v_score in array p_score_schedule loop
    if v_score < 0 then
      raise exception 'INVALID_SCORE_SCHEDULE';
    end if;
  end loop;
  if char_length(v_host_name) < 1 then
    v_host_name := 'হোস্ট';
  end if;

  v_code := public.ft_generate_room_code();

  insert into public.rooms (
    code, host_user_id, status, max_players, bot_count, bot_difficulty,
    round_count, score_schedule, selected_fruits
  ) values (
    v_code, v_uid, 'lobby', p_max_players, p_bot_count, v_effective_diff,
    p_round_count, p_score_schedule, p_selected_fruits
  ) returning id into v_room_id;

  insert into public.profiles (user_id, display_name, avatar_id, updated_at)
  values (v_uid, left(v_host_name, 24), coalesce(nullif(p_avatar_id, ''), 'mango'), now())
  on conflict (user_id) do update
  set display_name = excluded.display_name,
      avatar_id = excluded.avatar_id,
      updated_at = now();

  -- Seat 0: Real human host (bots can NEVER be host)
  insert into public.room_participants (
    room_id, player_type, human_user_id, display_name, avatar_id,
    seat_index, is_ready, is_host, bot_difficulty, connection_status
  ) values (
    v_room_id, 'human', v_uid, left(v_host_name, 24), coalesce(nullif(p_avatar_id, ''), 'mango'),
    0, true, true, null, 'connected'
  ) returning participant_id into v_host_pid;

  -- Seats 1..bot_count: Computer players (always ready, always connected, human_user_id NULL)
  for v_i in 1..p_bot_count loop
    insert into public.room_participants (
      room_id, player_type, human_user_id, display_name, avatar_id,
      seat_index, is_ready, is_host, bot_difficulty, connection_status
    ) values (
      v_room_id, 'bot', null, v_bot_names[v_i], v_bot_avatars[v_i],
      v_i, true, false, v_effective_diff, 'connected'
    );
  end loop;

  perform public.ft_log_event(
    v_room_id, null, 'room_created', v_host_pid, null,
    jsonb_build_object(
      'code', v_code,
      'max_players', p_max_players,
      'bot_count', p_bot_count,
      'bot_difficulty', v_effective_diff
    )
  );

  return public.ft_get_game_view(v_room_id);
end;
$$;

-- Join an existing room (fills only open human seats; bots are already seated)
create or replace function public.ft_join_room(
  p_code text,
  p_display_name text,
  p_avatar_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean_code text := upper(trim(coalesce(p_code, '')));
  v_room public.rooms%rowtype;
  v_count int;
  v_next_seat int;
  v_pid uuid;
  v_name text := trim(coalesce(p_display_name, ''));
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if v_clean_code !~ '^[A-Z0-9]{6}$' then
    raise exception 'INVALID_ROOM_CODE';
  end if;
  if char_length(v_name) < 1 then
    v_name := 'খেলোয়াড়';
  end if;

  select * into v_room from public.rooms where code = v_clean_code for update;
  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;
  if v_room.status = 'closed' then
    raise exception 'ROOM_CLOSED';
  end if;

  -- Already a human member? Allow safe reconnect regardless of status.
  select participant_id into v_pid
  from public.room_participants
  where room_id = v_room.id and player_type = 'human' and human_user_id = v_uid;

  if v_pid is not null then
    update public.room_participants
    set connection_status = 'connected', last_heartbeat = now(), reconnect_deadline = null
    where participant_id = v_pid;
    return public.ft_get_game_view(v_room.id);
  end if;

  if v_room.status <> 'lobby' then
    raise exception 'GAME_ALREADY_STARTED';
  end if;

  select count(*) into v_count from public.room_participants where room_id = v_room.id;
  if v_count >= v_room.max_players then
    raise exception 'ROOM_FULL';
  end if;

  select s into v_next_seat
  from generate_series(0, v_room.max_players - 1) s
  where not exists (
    select 1 from public.room_participants rp
    where rp.room_id = v_room.id and rp.seat_index = s
  )
  order by s asc
  limit 1;

  insert into public.profiles (user_id, display_name, avatar_id, updated_at)
  values (v_uid, left(v_name, 24), coalesce(nullif(p_avatar_id, ''), 'mango'), now())
  on conflict (user_id) do update
  set display_name = excluded.display_name,
      avatar_id = excluded.avatar_id,
      updated_at = now();

  insert into public.room_participants (
    room_id, player_type, human_user_id, display_name, avatar_id,
    seat_index, is_ready, is_host, bot_difficulty, connection_status
  ) values (
    v_room.id, 'human', v_uid, left(v_name, 24), coalesce(nullif(p_avatar_id, ''), 'mango'),
    v_next_seat, false, false, null, 'connected'
  ) returning participant_id into v_pid;

  update public.rooms set state_version = state_version + 1, updated_at = now()
  where id = v_room.id;

  perform public.ft_log_event(
    v_room.id, null, 'player_joined', v_pid, null,
    jsonb_build_object('seat_index', v_next_seat)
  );

  return public.ft_get_game_view(v_room.id);
end;
$$;

create or replace function public.ft_set_ready(p_room_id uuid, p_is_ready boolean)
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
  if not found or v_room.status <> 'lobby' then
    raise exception 'ROOM_NOT_IN_LOBBY';
  end if;

  update public.room_participants
  set is_ready = p_is_ready, last_heartbeat = now()
  where room_id = p_room_id and player_type = 'human' and human_user_id = v_uid;

  if not found then
    raise exception 'NOT_ROOM_MEMBER';
  end if;

  update public.rooms set state_version = state_version + 1, updated_at = now()
  where id = p_room_id;

  return public.ft_get_game_view(p_room_id);
end;
$$;

create or replace function public.ft_close_room(p_room_id uuid)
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

  update public.rooms
  set status = 'closed', state_version = state_version + 1, updated_at = now()
  where id = p_room_id;

  update public.tournaments
  set status = 'closed', ended_at = coalesce(ended_at, now())
  where room_id = p_room_id;

  return jsonb_build_object('ok', true, 'closed', true);
end;
$$;
