# Epiearn

Epiearn is a short-drama streaming MVP. Local creators upload serialized episodes, viewers watch the first 1–3 free and pay to unlock the rest, and creators earn a share of every unlock.

- **Stack:** Next.js 15 (App Router) on Vercel · Supabase (Postgres, Auth, Storage, RLS) · Tailwind v4
- **Modes:** `APP_MODE=demo` (simulated UPI payments, codes on screen) or `APP_MODE=prod` (Razorpay UPI/cards, email codes, Cloudflare Stream). Going live is configuration only: see [docs/OPERATIONS.md](docs/OPERATIONS.md).

| Guide | For |
|---|---|
| [docs/ADMIN_GUIDE.md](docs/ADMIN_GUIDE.md) | Running the platform: reviews, creators, payments, payouts |
| [docs/CREATOR_GUIDE.md](docs/CREATOR_GUIDE.md) | Creators uploading and earning |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Developers: setup, deploy, demo → prod |

## Quick start (demo)

1. Create a free Supabase project at supabase.com.
2. In the Supabase **SQL editor**, run the files in [supabase/migrations/](supabase/migrations/) in order (`0001_init.sql` through `0004_razorpay_provider.sql`).
3. Copy `.env.example` to `.env.local` and fill in the three Supabase values (Project Settings → API).
4. Install, seed and run:

   ```bash
   npm install
   npm run seed            # base accounts, 6 series, 30 days of simulated unlocks
   npm run seed:catalogue  # + ~28 series, 10 studios, 200 viewers, 90 days of unlocks, likes, saves, progress
   npm run dev       # http://localhost:3000
   npm run e2e       # (second terminal) end-to-end checks: login, RLS, playback gate, payments
   ```

   For the bKash path in prod mode, see `npm run mock:bkash` and `npm run e2e:bkash` in [docs/OPERATIONS.md](docs/OPERATIONS.md).

5. Sign in with a seeded account email (`viewer@epiearn.demo`, `creator@epiearn.demo` or `admin@epiearn.demo`). In demo mode the login code appears on screen instead of being emailed.

## How it fits together

```
app/                 routes (viewer, /creator, /admin, /checkout, /api)
app/actions/         server actions: every write, validated with zod and authorised
lib/providers/       otp.ts · payments.ts · video.ts  ← demo/prod switch lives here
lib/mode.ts          APP_MODE
supabase/migrations  schema, RLS, confirm_payment()
scripts/seed.mjs     demo data
```

**Security model**
- Reads go through RLS with the user's session.
- Writes go through server actions using the service role, after explicit checks.
- Prices always come from the database.
- Video URLs are released only by `/api/playback/[id]` after `can_watch()`.
- `confirm_payment()` makes each unlock atomic and idempotent.
