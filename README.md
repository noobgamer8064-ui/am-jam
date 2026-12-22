# আম - জাম (React Web App)

A nostalgic real-time multiplayer Bangla fruit card game for 2–7 human and computer players on a deep-green felt tabletop, rewritten from Android (Kotlin/Jetpack Compose) to React, TypeScript, Vite, and Tailwind CSS.

## Features

- **Classic 4N + 1 Fruit Deck**: Core fruits (আম, জাম, কাঁঠাল, লিচু), optional fruits (পেয়ারা, আনারস, তরমুজ) for 5–7 player rooms, and 1 special green ডাব card. Card faces always display Bangla script and Bangla numerals (১–৪).
- **2–7 Players (Human + Computer Bots)**: Mix real players and Easy, Medium, or Hard AI bots while enforcing at least 1 human player per room.
- **Real-Time Multiplayer via Supabase**: Uses Supabase Auth (anonymous & email sign-in), PostgreSQL RPCs, and Phoenix Realtime WebSockets. See `SUPABASE_SETUP.md` and `supabase/sql/` for deploying the database schema.
- **Full Game Flow**: Home, Profile, Create/Join Room, Lobby, oval Game Table with fanned hand and curved card-pass animation, Round Results, Tournament Leaderboard (with shared tie ranks), How to Play, and Settings (Sound, Haptics, Reduce Motion, Bangla/English UI, Connection Test).

## Run Locally

```bash
npm install
npm run dev
```

The development server runs on `http://0.0.0.0:3000`.

## Build

```bash
npm run build
```

## Optional Environment Variables

Copy `.env.example` to `.env` if overriding the public Supabase client URL or publishable key (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`). Never place a `service_role` or secret key in any `VITE_*` variable.
