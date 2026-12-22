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
