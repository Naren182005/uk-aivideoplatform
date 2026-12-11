# EpiEarn Authentication System

Full-stack authentication system for **EpiEarn** with separate **Viewer** (13+) and **Creator** (18+) sign-up flows, real-time 6-digit Gmail OTP verification, JWT + rotating refresh token sessions in `httpOnly` cookies, role-based access control, and password reset.

## Setup

1. **Enable 2-Step Verification on `epiearnn@gmail.com`**
   - Open Google Account → **Security** → turn on **2-Step Verification**.
2. **Create a Gmail App Password**
   - In Google Account → **Security** → search for **App passwords**.
   - Create an App Password (e.g. `EpiEarn Auth`) and copy the 16-character password.
3. **Configure `.env`**
   ```bash
   cp .env.example .env
   ```
   Fill in `GMAIL_APP_PASSWORD` and a strong random `JWT_SECRET` in `.env` (never commit `.env`).
4. **Install & Run**
   ```bash
   npm run install:all
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:3000`

## Sensible Defaults Chosen
- **Password hashing:** `bcryptjs` with cost `12` (pure JS, zero native C++ build issues across Windows/Node versions, matching standard bcrypt cost 12).
- **SQLite driver:** `better-sqlite3` with automatic `node:sqlite` (`DatabaseSync`) fallback on Node 22.5+/26+ if native C++ build tools are not installed.
- **CSRF protection:** Double-submit cookie (`epiearn_csrf`) + `x-csrf-token` header on all state-changing requests, combined with `sameSite: "lax"` cookies and strict `ALLOWED_ORIGIN` CORS.
- **Role immutability:** Roles (`viewer` or `creator`) are locked at sign-up and cannot be changed via any API. Supporting dual roles in the future would require a `user_roles` join table and a role-switcher UI.
- **Daily Gmail cap:** Rolling 24-hour counter stops sending at `450` emails (below Gmail's ~500/day limit) and returns `"Please try again later."`.

## API Endpoints
- `GET /api/csrf` — Issue/read CSRF cookie token
- `POST /api/auth/signup/viewer` — Create pending viewer account (13+) & email 6-digit OTP
- `POST /api/auth/signup/creator` — Create pending creator account (18+, unique channel name) & email 6-digit OTP
- `POST /api/auth/send-code` — Resend verification OTP (60s per-email cooldown, 5/IP/hour)
- `POST /api/auth/verify-email` — Verify 6-digit OTP, activate account, issue session cookies
- `POST /api/auth/signin` — Sign in (generic errors, 15-min lock after 5 failed attempts, redirects pending accounts to verification)
- `POST /api/auth/forgot-password` — Uniform response; sends reset OTP if active account exists
- `POST /api/auth/reset-password` — Verify reset OTP, update password, revoke all refresh tokens
- `POST /api/auth/signout` — Clear session cookies & revoke refresh token
- `GET /api/auth/me` — Authenticated user profile
- `GET /api/viewer/home` — Protected by `requireRole("viewer")`
- `GET /api/creator/dashboard` — Protected by `requireRole("creator")`

## Testing
- **Automated tests (mocked mailer):** `npm test`
- **Manual real email test:** `npm run test:send-real -- your-email@example.com`
