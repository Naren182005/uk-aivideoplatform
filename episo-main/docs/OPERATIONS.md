# Operations: Setup, Deploy, Demo → Prod

## Environment variables

| Variable | Where | Notes |
|---|---|---|
| `APP_MODE` / `NEXT_PUBLIC_APP_MODE` | server / client | `demo` or `prod`. Set both to the same value. |
| `NEXT_PUBLIC_SITE_URL` | both | Public URL, e.g. `https://epiearn.vercel.app` |
| `NEXT_PUBLIC_SUPABASE_URL` | both | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | both | Same page. Public by design, because RLS protects the data. |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | Same page. Never expose it to the browser or commit it. |
| `NEXT_PUBLIC_OTP_LENGTH` | client | Must match Supabase → Authentication → Email → Email OTP Length (6 by default; this demo project uses 8). |
| `BKASH_BASE_URL`, `BKASH_APP_KEY`, `BKASH_APP_SECRET`, `BKASH_USERNAME`, `BKASH_PASSWORD` | server only | bKash Tokenized Checkout merchant credentials. Used when `APP_MODE=prod`. |
| `CRON_SECRET` | server only | Protects `/api/cron/reconcile`. Vercel Cron sends it automatically. |
| `CF_ACCOUNT_ID`, `CF_STREAM_API_TOKEN`, `CF_STREAM_CUSTOMER_CODE`, `CF_STREAM_SIGNING_KEY_ID`, `CF_STREAM_SIGNING_KEY_PEM`, `CF_STREAM_WEBHOOK_SECRET` | server only | Cloudflare Stream. When the first five are set, all new uploads and pasted URLs go to Stream. |

## Database

Apply `supabase/migrations/*.sql` in order. Either paste each file into the Supabase SQL editor, or use the CLI (`supabase link` then `supabase db push`).

The migration creates:
- tables, enums and Row-Level Security
- the `videos` bucket (private) and the `covers` bucket (public)
- `can_watch()` and `confirm_payment()`, which only the service role can execute

Seed demo data with `npm run seed`. It refuses to run unless `APP_MODE=demo`.

## Deploy to Vercel

1. Push the repo to GitHub and import it in Vercel. The framework is detected automatically.
2. Add the environment variables above for Production (and Preview if you want).
3. Deploy.
4. In Supabase → Authentication → URL Configuration, set **Site URL** to the Vercel URL.

## What demo mode changes

| Concern | Demo | Prod |
|---|---|---|
| Login OTP | Generated with `auth.admin.generateLink` and shown on screen. A BD phone number maps to `880…@phone.demo`. | Supabase emails the code. Configure custom SMTP for volume. |
| Payments | `DemoProvider`: simulated wallet screen. Writes real `payments`, `unlocks` and `earnings` rows (provider `demo`). | bKash Tokenized Checkout |
| Video | Supabase Storage (private, 1-hour signed URLs) or a pasted MP4/HLS URL | Cloudflare Stream when configured (signed HLS), otherwise the same as demo |
| Creators | Admin approves (same as prod) | Admin approves |
| UI | Identical to prod, except the on-screen login code and the simulated wallet | Real bKash page |

The demo-only server action (`completeDemoPayment`) throw an error when `APP_MODE=prod`, and the demo checkout page returns 404.

## Going live (Phase B is built)

Everything below is implemented. Going live is configuration, not code.

### 1. bKash
1. Get Tokenized Checkout credentials from bKash (sandbox first, then live merchant).
2. Set the five `BKASH_*` variables. Sandbox base URL: `https://tokenized.sandbox.bka.sh/v1.2.0-beta`. Live: `https://tokenized.pay.bka.sh/v1.2.0-beta`.
3. Set `NEXT_PUBLIC_SITE_URL` to the public https URL. bKash redirects users to `${SITE_URL}/api/pay/bkash/callback`.
4. Set `CRON_SECRET` to a long random string.

How it works:
- **Checkout** (`lib/providers/payments.ts`, `lib/providers/bkash.ts`): grant token (cached ~1 h) → create payment → the user is sent to bKash.
- **Callback** (`app/api/pay/bkash/callback`): the query string is never trusted. On `status=success` the server calls *execute* (falling back to *payment/status*); on cancel/failure it queries. Only a `Completed` answer from bKash reaches `confirm_payment()`, with bKash's amount, so a tampered amount is marked failed.
- **Reconcile job** (`app/api/cron/reconcile`): settles bKash payments still `initiated` after 5 minutes (closed tab, lost redirect) by calling execute/query. After 1 hour still unpaid → `cancelled`. `vercel.json` runs it daily, which is the most Vercel Hobby allows. On Vercel Pro change the schedule to `*/10 * * * *`, or call it from any external scheduler with `Authorization: Bearer $CRON_SECRET`.

Testing without credentials: `npm run mock:bkash` runs a local bKash stand-in on :4010 with Approve / Cancel / Fail buttons. Start the app with `APP_MODE=prod NEXT_PUBLIC_APP_MODE=prod BKASH_BASE_URL=http://localhost:4010 BKASH_APP_KEY=k BKASH_APP_SECRET=s BKASH_USERNAME=u BKASH_PASSWORD=p CRON_SECRET=localcron npm run dev`, then run `CRON_SECRET=localcron npm run e2e:bkash`.

### 2. Cloudflare Stream
1. Create an API token with **Stream: Edit**. Note your account ID and the customer code from any video URL (`customer-<code>.cloudflarestream.com`).
2. Create a signing key: `POST /accounts/{id}/stream/keys`. Store `id` as `CF_STREAM_SIGNING_KEY_ID` and `pem` as `CF_STREAM_SIGNING_KEY_PEM`.
3. Register the webhook: `PUT /accounts/{id}/stream/webhook` with `{"notificationUrl": "<SITE_URL>/api/stream/webhook"}`. Store the returned `secret` as `CF_STREAM_WEBHOOK_SECRET`.

How it works:
- **Uploads**: the creator's browser posts the file straight to a one-time Stream upload URL (up to 200 MB). The video is tagged with the creator and series, and the server checks that tag before attaching it to an episode.
- **Pasted URLs** are imported into Stream (`/stream/copy`), so playback is protected too.
- **Playback**: every video requires signed URLs. `/api/playback` checks access, then returns an HLS URL with a 1-hour RS256 token signed locally (no API call per view).
- **Webhook**: records the duration when processing finishes, and rejects the episode with a reason if processing fails.
- Episodes already on Supabase Storage keep working. Only new uploads go to Stream.

### 3. Auth and the switch
1. In Supabase → Authentication, configure custom SMTP (the built-in sender is rate-limited) and set **Site URL** to the public URL. Set `NEXT_PUBLIC_OTP_LENGTH` to the project's OTP length.
2. Set `APP_MODE=prod` and `NEXT_PUBLIC_APP_MODE=prod`, then redeploy.
3. Check **Admin → Settings → Environment**: it shows whether bKash, Stream and the reconcile job are configured.
4. Use a **separate Supabase project** for production. Apply the migrations there, and don't run the seed.

## Limits and known gaps

- Without Stream: Supabase free tier allows 50 MB per uploaded file and 1 GB of storage in total. With Stream: 200 MB per browser upload, no limit for pasted URLs.
- Without Stream, pasted video URLs are only revealed after the access check, but the URL itself isn't signed. With Stream configured they're imported and signed.
- No DRM: screen recording can't be prevented in a web app.
- Payouts are recorded manually. Automated bKash B2C disbursement is a later phase.
