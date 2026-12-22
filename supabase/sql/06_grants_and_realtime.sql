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
