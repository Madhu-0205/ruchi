# RUCHI — Staging Setup

Date: 2026-12-09
Goal: a staging deployment that behaves like production, with real accounts, AI, push and a database, while local use stays guest-first.

## 1. Prerequisites
- Node and the project's package manager as pinned in `package.json`.
- A Supabase project (Postgres + Auth).
- A Google AI Studio key for Gemini.
- A VAPID key pair for web push.
- A host that runs Next.js 15 (Vercel or a Node server).

## 2. Environment variables

Copy `.env.example` and set these in the staging environment. Names must match exactly.

| Variable | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Yes | Server-side photo analysis and model answers. Without it the app still runs, with fallbacks. |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Publishable/anon key for the browser client. |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes for cron | Server-only; used by the notification cron route. Never expose. |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | For push | `npx web-push generate-vapid-keys`. Private key stays server-side. |
| `CRON_SECRET` | For cron | Bearer secret for `/api/notifications/run`. |
| `NEXT_PUBLIC_PASSWORD_RESET_REDIRECT` | Optional | Reset links land here; root deployments can leave it unset. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_ENABLED` | No | Clerk stays off until Phase 3.2. Leave unset. |

Rules: never prefix a secret with `NEXT_PUBLIC_`. Store secrets in the host's environment settings, not in the repository.

## 3. Database
1. Apply migrations in order: `supabase/migrations/0001_ruchi_init.sql` through `0012_ingredient_conversions.sql`.
2. Verify each layer:
   - `npm run verify:db`
   - `npm run verify:ledger`
   - `npm run verify:stats`
   - `npm run verify:household` (expected: 41 PASS / 0 FAIL)
   - `npm run verify:household-sync` (expected: 15 PASS / 0 FAIL)
   - `npm run verify:household-concurrent` (expected: 27 PASS / 0 FAIL)
   - `npm run verify:ingredient-conversions` (expected: 21 PASS / 0 FAIL)
   - `npm run verify:e2e`
3. In Supabase Auth → URL Configuration, add the staging origin and the password-reset redirect URL.

## 4. Deploy
1. Build check first: `npx tsc --noEmit`, `npx next lint`, `npx vitest run`, `npx next build`.
2. Deploy the build to staging.
3. Open the staging URL in a private window and confirm: Home loads with a starter shelf, Ask answers, Scan reports a friendly message if the key is missing, and sign-in works.

## 5. Known staging gaps (must be stated, not hidden)

### 5.1 Hosted two-profile sync is unproven
Household sync is implemented: guest data stays under `ruchi-household-v1`, an account uses `ruchi-household-v1:user:<id>`, and pending edits live in `ruchi-household-outbox-v1:<owner>` until the server acknowledges them. When the first account signs in on a device that holds guest records, the app asks whether to import them into that account or keep them on the device; the answer is stored in `ruchi-household-claim-v1` and a later account never inherits the first account's rows. Migration `0010_household_sync.sql` adds the atomic purchase function, timestamp-guarded pantry writes, meal-plan snapshot replacement and list tombstones. Migration `0011_household_concurrent_stock.sql` makes a purchase and a confirmed cooking deduction apply a SIGNED stock change inside their own transaction, adds unit conversion with a factor table, and stops the `updated_at` trigger from overwriting a client timestamp. `verify-0009.sh` (41 PASS), `verify-0010.sh` (15 PASS) and `verify-0011.sh` (27 PASS) pass locally.

Consequence still open: the two-real-browser run against a hosted project was not done. No authorised test account was supplied, the `supabase` CLI is not installed on this machine, and the Docker daemon was not running, so no disposable local Auth stack could be started. The client engine and SQL contracts are proven separately (12 engine tests, 7 import tests, 27 SQL checks), not end to end with two signed-in browsers.

Local stack now available (provisioned 2026-12-10): Docker Desktop + Supabase CLI 3.5.0, `supabase start --exclude studio` running on http://127.0.0.1:54321 (db postgresql://postgres:postgres@127.0.0.1:54322/postgres). Migrations 0001–0011 applied. Local publishable and secret keys are in `.env.local` (the local stack prints them on start; they are not repeated here). Test users: testa@ruchi.local / testb@ruchi.local (password TestPass123!). To test the app against it, overwrite `.env.local` with the local values (a hosted backup is at /tmp/ruchi-env.local.hosted.bak) and restart `npm run dev`.

Exact setup still needed for the signed-in run:
1. A disposable Supabase project (or the staging project) with migrations `0001`–`0011` applied.
2. Two test users on that project. Put their credentials in the host's secret settings, never in this repository or a report.
3. Two isolated browser profiles signed into the SAME test user, on the deployed staging origin (not `127.0.0.1`).
4. Run: both pantry at 1 kg rice → both offline → A buys 2 kg (₹120), B buys 3 kg (₹180) → reconnect A then B → refresh both → expect 6 kg, two purchases, ₹300 spent. Repeat with the reconnect order reversed, then replay both purchases.
5. Guest-import check: start signed out with guest pantry rows, sign in as user 1 and decline the import, sign out, sign in as user 2, and confirm both accounts hold zero pantry rows and zero expenses.

### 5.2 Push delivery needs three keys
VAPID keys, `CRON_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` must be set before `npm run verify:notify` can prove delivery. Until then the Profile toggle is a stored preference only.

### 5.3 Live inference test
`src/lib/ai/__tests__/live-inference.smoke.test.ts` runs only with live credentials (`describe.skipIf(!LIVE)`). In CI without a key it stays skipped. Run it once in staging with a real key before release.

## 6. Smoke checklist for staging
- [ ] Home: starter shelf renders, "Why" lines show, no horizontal scroll at 390 px.
- [ ] Ask: English, roman Telugu and Telugu script all answered.
- [ ] Scan: with a key, ingredients are detected; without a key, a friendly message appears.
- [ ] Cook: allergy gate, step persistence across reload, timer restore across reload.
- [ ] Planner: one-sentence plan, then a grocery list.
- [ ] Grocery: quick bill, export, saved list.
- [ ] Profile: sign-in, allergies, budget, expenses.
- [ ] Cron: `npm run verify:notify` passes.
