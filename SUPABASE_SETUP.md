# আম - জাম (Am - Jam) — Supabase Setup Guide

> Complete backend documentation lives in [`supabase/README.md`](supabase/README.md).

## Quick Phone-Friendly Checklist
1. Open your Supabase project (`https://cjohlsaropzqsattnfwh.supabase.co`) in your Android browser.
2. Enable **Authentication → Sign In / Providers → Anonymous Sign-Ins** and tap **Save**.
3. Open **SQL Editor → New Query** and run:
   - Either the single canonical file `supabase/schema.sql`, **OR**
   - The 6 ordered parts in `supabase/sql/`:
     1. `01_extensions_and_tables.sql`
     2. `02_rls_and_security.sql`
     3. `03_helpers_and_bot_ai.sql`
     4. `04_game_rpcs_part1_rooms.sql`
     5. `05_game_rpcs_part2_gameplay.sql`
     6. `06_grants_and_realtime.sql`
4. Open **আম - জাম → Settings → Run Connection Test** to confirm Server, Schema (`am_jam_v1`), and Auth are ready.

No Edge Function and no Supabase Secret/`service_role` key are required. Fair bot turns run server-side inside PostgreSQL (`ft_execute_bot_turn`).
