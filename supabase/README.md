# আম - জাম (Am - Jam) — Supabase Backend Setup

This is a **fresh-install** database schema designed for **আম - জাম**, supporting 2–7 total seats with **human + computer (AI bot) players**, strict hidden-card privacy, and server-side authoritative gameplay.

> **Important:** No SQL has been executed in Supabase yet. Do not run any older `room_players` SQL files—use only the files in this folder.

---

## Option A: Single-File Install (Recommended on Desktop)
Run the entire canonical file once in **Supabase Dashboard → SQL Editor → New Query**:
- `supabase/schema.sql`

## Option B: Ordered Parts (Recommended on Android Phone)
Paste and run these 6 files **strictly in order** in **SQL Editor → New Query**:
1. `supabase/sql/01_extensions_and_tables.sql` — Extensions & core tables (`room_participants` unified human+bot identity)
2. `supabase/sql/02_rls_and_security.sql` — Strict Row Level Security policies
3. `supabase/sql/03_helpers_and_bot_ai.sql` — Helpers, fair bot AI (`ft_choose_bot_card`), shared atomic pass executor
4. `supabase/sql/04_game_rpcs_part1_rooms.sql` — Profile, caller-scoped game view, create/join/ready/close RPCs
5. `supabase/sql/05_game_rpcs_part2_gameplay.sql` — Deal, human pass, server-side bot turn RPC, heartbeat & reconnect
6. `supabase/sql/06_grants_and_realtime.sql` — Least-privilege grants & Realtime publication

---

## Phone-Friendly Setup Steps
1. Open the **Supabase Dashboard** in your browser on your phone.
2. Select project `cjohlsaropzqsattnfwh`.
3. Go to **Authentication → Sign In / Providers → Anonymous Sign-Ins** → enable and tap **Save**.
4. Go to **SQL Editor → New Query**.
5. Run either `supabase/schema.sql` or parts `01` through `06` in order.
6. Confirm zero errors in the query output.
7. Open **আম - জাম → Settings → Run Connection Test**. Both **Server**, **Schema**, and **Auth** should show ready.

> **Public Config Only:** The app embeds only the public Project URL and Publishable Key. Never paste a Secret/`service_role` key into the Android app.

---

## Database Architecture Summary

### Unified Participant Identity (`room_participants`)
Both human players and computer players live in `public.room_participants` and share a stable `participant_id` (UUID):
- **Human (`player_type = 'human'`):** MUST have `human_user_id` referencing `auth.users(id)`, `bot_difficulty IS NULL`. May be host. Can reconnect within 60s.
- **Bot (`player_type = 'bot'`):** MUST have `human_user_id IS NULL`, `bot_difficulty IN ('easy','medium','hard')`, `is_host = false`, `is_ready = true`, `connection_status = 'connected'`. Bots can never be host and never disconnect.
- **Room Constraints:** `2 <= max_players <= 7`, `0 <= bot_count < max_players` (minimum 1 real human guaranteed), `round_count >= max_players`, and `bot_difficulty` is required iff `bot_count > 0`.
- **Single Host & No Duplicates:** Partial unique indexes enforce at most one host per room and no duplicate `human_user_id` in the same room.

### Strict Privacy & RLS
- All 8 tables have Row Level Security enabled with **zero direct client write policies**; every mutation goes through validated `SECURITY DEFINER` RPCs.
- `player_hands` allows `SELECT` **only** when joined to `room_participants` with `player_type = 'human'` and `human_user_id = auth.uid()`.
- **Bot hands are never exposed to any human client or the host.**
- `player_hands` is intentionally **excluded** from the `supabase_realtime` publication.
- Public `card_passed` events log only `from_seat` and `to_seat` (never card ID, fruit ID, or card number).

### Server-Side Fair Bot Execution (No Edge Function Required)
Bot turns run inside PostgreSQL via `public.ft_execute_bot_turn(p_room_id, p_expected_version, p_idempotency_key)`:
- **No Edge Function or Secret Key is required.**
- **Fairness by construction:** `ft_choose_bot_card` accepts only the active bot's own private hand, its difficulty (`easy`, `medium`, `hard`), and publicly revealed winning fruit sets. It never queries other players' hands.
- **Same rules as humans:** Both `ft_pass_card` and `ft_execute_bot_turn` delegate to the internal `ft_apply_pass_internal` executor (`4N+1` deck, `5/4/...` deal, `ডাব` normal passing, deterministic 4-of-a-kind elimination, skipped seats, 0 pts for last place, shared tie ranks).
- **Concurrency & idempotency:** Uses `FOR UPDATE` row locking on `rooms`/`rounds`, optimistic `state_version` checks, and `idempotency_key` deduplication so multiple human clients cannot double-execute a bot turn.

### Realtime Tables
Published to `supabase_realtime`: `rooms`, `room_participants`, `rounds`, `game_events`.
Clients refetch private state strictly via `ft_get_game_view(p_room_id)`.

---

## Not Yet Verified Live
- Live SQL execution on the remote Supabase project has not been performed yet.
- Multi-device Realtime sync and deployed bot turn execution must be tested on separate Android phones after applying the SQL above.
