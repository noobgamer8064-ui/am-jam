-- ============================================================================
-- আম - জাম (Am - Jam) — Part 1 of 6: Extensions & Core Tables (Fresh Install)
-- Run in order: 01 -> 02 -> 03 -> 04 -> 05 -> 06
-- Matches canonical supabase/schema.sql
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. User profiles (authenticated human players only)
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 24),
  avatar_id text not null default 'mango',
  updated_at timestamptz not null default now()
);

-- 2. Game rooms (supports 2–7 total seats, 1+ humans, 0..(N-1) bots)
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  host_user_id uuid not null references auth.users(id),
  status text not null default 'lobby'
    check (status in ('lobby','playing','round_results','tournament_results','paused','closed')),
  max_players int not null check (max_players between 2 and 7),
  bot_count int not null default 0 check (bot_count >= 0),
  bot_difficulty text check (bot_difficulty in ('easy','medium','hard')),
  round_count int not null check (round_count between 2 and 21),
  score_schedule int[] not null,
  selected_fruits text[] not null,
  current_round int not null default 0,
  state_version bigint not null default 1,
  pause_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rooms_human_minimum_chk check (bot_count < max_players),
  constraint rooms_round_min_chk check (round_count >= max_players),
  constraint rooms_bot_difficulty_chk check (
    (bot_count = 0 and bot_difficulty is null) or
    (bot_count > 0 and bot_difficulty is not null)
  )
);

-- 3. Unified room participants (human + computer players)
create table if not exists public.room_participants (
  participant_id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  player_type text not null check (player_type in ('human','bot')),
  human_user_id uuid references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 24),
  avatar_id text not null default 'mango',
  seat_index int not null check (seat_index between 0 and 6),
  is_ready boolean not null default false,
  is_host boolean not null default false,
  bot_difficulty text check (bot_difficulty in ('easy','medium','hard')),
  connection_status text not null default 'connected'
    check (connection_status in ('connected','disconnected')),
  last_heartbeat timestamptz not null default now(),
  reconnect_deadline timestamptz,
  created_at timestamptz not null default now(),
  unique (room_id, seat_index),
  constraint rp_identity_consistency_chk check (
    (
      player_type = 'human'
      and human_user_id is not null
      and bot_difficulty is null
    )
    or
    (
      player_type = 'bot'
      and human_user_id is null
      and bot_difficulty is not null
      and is_host = false
      and is_ready = true
      and connection_status = 'connected'
      and reconnect_deadline is null
    )
  )
);

-- Prevent duplicate human user in the same room and enforce exactly one real host per room
create unique index if not exists uq_room_participants_human_user
  on public.room_participants (room_id, human_user_id)
  where human_user_id is not null;

create unique index if not exists uq_room_participants_single_host
  on public.room_participants (room_id)
  where is_host = true;

-- 4. Tournaments
create table if not exists public.tournaments (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  round_count int not null,
  current_round int not null default 0,
  status text not null default 'active' check (status in ('active','completed','closed')),
  winner_participant_ids uuid[] not null default '{}',
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

-- 5. Rounds
create table if not exists public.rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  round_number int not null,
  status text not null default 'playing' check (status in ('playing','completed')),
  selected_fruits text[] not null,
  active_order uuid[] not null,
  eliminated_order uuid[] not null default '{}',
  current_turn_participant_id uuid references public.room_participants(participant_id),
  last_sender_participant_id uuid references public.room_participants(participant_id),
  state_version bigint not null default 1,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  unique (room_id, round_number)
);

-- 6. Private per-participant hands (NEVER exposed to other humans or host; bot hands NEVER exposed to any client)
create table if not exists public.player_hands (
  round_id uuid not null references public.rounds(id) on delete cascade,
  participant_id uuid not null references public.room_participants(participant_id) on delete cascade,
  cards jsonb not null default '[]'::jsonb,
  is_eliminated boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (round_id, participant_id)
);

-- 7. Round & cumulative tournament scores
create table if not exists public.player_scores (
  room_id uuid not null references public.rooms(id) on delete cascade,
  round_number int not null,
  participant_id uuid not null references public.room_participants(participant_id) on delete cascade,
  placement int not null,
  points int not null check (points >= 0),
  cumulative_points int not null check (cumulative_points >= 0),
  winning_fruit text,
  winning_cards jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  primary key (room_id, round_number, participant_id)
);

-- 8. Public validated event log (NO hidden card identities in card_passed payload)
create table if not exists public.game_events (
  id bigserial primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  round_id uuid references public.rounds(id) on delete cascade,
  event_seq bigint not null,
  event_type text not null,
  actor_participant_id uuid references public.room_participants(participant_id),
  target_participant_id uuid references public.room_participants(participant_id),
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text,
  created_at timestamptz not null default now(),
  unique (room_id, idempotency_key)
);

create index if not exists idx_room_participants_room on public.room_participants (room_id);
create index if not exists idx_rounds_room on public.rounds (room_id, round_number);
create index if not exists idx_scores_room on public.player_scores (room_id, round_number);
create index if not exists idx_events_room_seq on public.game_events (room_id, event_seq desc);
-- ============================================================================
-- আম - জাম (Am - Jam) — Part 2 of 6: Strict RLS & Security Policies
-- Run after 01_extensions_and_tables.sql
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_participants enable row level security;
alter table public.tournaments enable row level security;
alter table public.rounds enable row level security;
alter table public.player_hands enable row level security;
alter table public.player_scores enable row level security;
alter table public.game_events enable row level security;

-- Helper: checks if the current authenticated user is a HUMAN participant of the room
create or replace function public.is_room_member(p_room_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.room_participants rp
    where rp.room_id = p_room_id
      and rp.player_type = 'human'
      and rp.human_user_id = auth.uid()
  );
$$;

-- Profiles: human user owns their own profile row
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Public room state: readable ONLY by authenticated human room members.
-- Direct INSERT/UPDATE/DELETE policies are intentionally omitted — all writes go through validated RPCs.
drop policy if exists rooms_select_member on public.rooms;
create policy rooms_select_member on public.rooms
  for select to authenticated
  using (public.is_room_member(id));

drop policy if exists room_participants_select_member on public.room_participants;
create policy room_participants_select_member on public.room_participants
  for select to authenticated
  using (public.is_room_member(room_id));

drop policy if exists tournaments_select_member on public.tournaments;
create policy tournaments_select_member on public.tournaments
  for select to authenticated
  using (public.is_room_member(room_id));

drop policy if exists rounds_select_member on public.rounds;
create policy rounds_select_member on public.rounds
  for select to authenticated
  using (public.is_room_member(room_id));

drop policy if exists player_scores_select_member on public.player_scores;
create policy player_scores_select_member on public.player_scores
  for select to authenticated
  using (public.is_room_member(room_id));

drop policy if exists game_events_select_member on public.game_events;
create policy game_events_select_member on public.game_events
  for select to authenticated
  using (public.is_room_member(room_id));

-- CRITICAL HIDDEN-CARD SECURITY:
-- A human player can read ONLY their own private hand.
-- Bot hands (player_type = 'bot', human_user_id IS NULL) are NEVER readable by any client or host.
drop policy if exists player_hands_select_human_owner_only on public.player_hands;
create policy player_hands_select_human_owner_only on public.player_hands
  for select to authenticated
  using (
    exists (
      select 1
      from public.room_participants rp
      where rp.participant_id = player_hands.participant_id
        and rp.player_type = 'human'
        and rp.human_user_id = auth.uid()
    )
  );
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
-- ============================================================================
-- আম - জাম (Am - Jam) — Part 6 of 6: Least-Privilege Grants & Realtime Publication
-- Run after 05_game_rpcs_part2_gameplay.sql
-- ============================================================================

-- Lock down internal helper functions so clients can never invoke them directly
revoke all on function public.ft_generate_room_code() from public, anon, authenticated;
revoke all on function public.ft_find_winning_fruit(jsonb) from public, anon, authenticated;
revoke all on function public.ft_next_active_participant(uuid[], uuid) from public, anon, authenticated;
revoke all on function public.ft_log_event(uuid, uuid, text, uuid, uuid, jsonb, text) from public, anon, authenticated;
revoke all on function public.ft_choose_bot_card(jsonb, text, text[]) from public, anon, authenticated;
revoke all on function public.ft_apply_pass_internal(uuid, uuid, text, text) from public, anon, authenticated;

-- Grant only safe public & authenticated RPC entrypoints
grant execute on function public.ft_ping() to anon, authenticated;
grant execute on function public.is_room_member(uuid) to authenticated;
grant execute on function public.ft_upsert_profile(text, text) to authenticated;
grant execute on function public.ft_get_game_view(uuid) to authenticated;
grant execute on function public.ft_create_room(int, int, int[], text[], text, text, int, text) to authenticated;
grant execute on function public.ft_join_room(text, text, text) to authenticated;
grant execute on function public.ft_set_ready(uuid, boolean) to authenticated;
grant execute on function public.ft_start_tournament_or_round(uuid) to authenticated;
grant execute on function public.ft_pass_card(uuid, text, text) to authenticated;
grant execute on function public.ft_execute_bot_turn(uuid, bigint, text) to authenticated;
grant execute on function public.ft_heartbeat(uuid) to authenticated;
grant execute on function public.ft_resolve_timeout(uuid, text) to authenticated;
grant execute on function public.ft_close_room(uuid) to authenticated;

-- Realtime publication: public room tables ONLY.
-- player_hands is intentionally NEVER added to supabase_realtime!
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rooms'
  ) then
    alter publication supabase_realtime add table public.rooms;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'room_participants'
  ) then
    alter publication supabase_realtime add table public.room_participants;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rounds'
  ) then
    alter publication supabase_realtime add table public.rounds;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_events'
  ) then
    alter publication supabase_realtime add table public.game_events;
  end if;
end $$;
