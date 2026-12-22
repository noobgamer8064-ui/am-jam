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
