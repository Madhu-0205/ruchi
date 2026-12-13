# RUCHI — Security Review

Date: 2026-12-09
Scope: repository code, environment template, API routes, auth wiring, Supabase migrations. This is a code review, not a penetration test, and no production system was probed.

## 1. Secrets handling

| Item | State |
|---|---|
| `GEMINI_API_KEY` | Server-only. Used in `/api/analyze-ingredients`; never sent to the browser. |
| `SUPABASE_SERVICE_ROLE_KEY` | Intended for the cron route only, server-side, never `NEXT_PUBLIC_`. Unset in this environment. |
| `VAPID_PRIVATE_KEY` | Server-only, unset here. |
| `CRON_SECRET` | Bearer check for `/api/notifications/run`, unset here. |
| `NEXT_PUBLIC_*` | Only public Supabase URL/publishable key, Clerk publishable key and password-reset redirect. These are safe to expose by design. |

`.env.example` documents every variable and warns on each server-only key. No real key is committed in the template. `ruchi.env.local` is a local file and was not copied into any report.

**Finding S1 (Low, open):** the repo has no automated secret scan. Recommendation: add `gitleaks` or GitHub secret scanning to CI.

## 2. API routes

| Route | Method | Auth | Notes |
|---|---|---|---|
| `/api/analyze-ingredients` | POST | rate limited | Reads a photo, calls Gemini server-side, returns ingredients. Key stays on the server. |
| `/api/ask-ruchi` | POST | rate limited | Calls the model, falls back to the deterministic layer. |
| `/api/auth/identity` | GET | session | Returns the caller's identity only. |
| `/api/account/delete` | POST | session | Deletes the caller's data; needs the service role and must re-check ownership. |
| `/api/notifications/*` | GET/POST | session or `CRON_SECRET` | `run` requires the bearer secret. |
| `/api/notifications/vapid-public` | GET | none | Public key only, by design. |

- **Rate limiting** is present on the AI routes. Missing-key behaviour is a friendly error, not a stack trace.
- **Input handling:** request bodies are parsed and validated before use; failures return 4xx without echoing internals.

**Finding S2 (Medium, open):** `/api/account/delete` and the notification cron route are the highest-impact endpoints. Add an explicit ownership assertion test per route and a max-body-size check.

## 3. Data access and row-level security

- Supabase migrations `0001`–`0010` create tables under row-level security. `verify:household` reports **41 PASS / 0 FAIL** for `0009`; `verify:household-sync` reports **15 PASS / 0 FAIL** for `0010`.
- **S3 (Medium, closed):** the household layer is now used, and every write goes through a `SECURITY INVOKER` function, so RLS still compares `user_id` to `auth.uid()`. The functions are granted to `authenticated` only and `EXECUTE` is revoked from `PUBLIC`, so an anonymous caller gets `permission denied` (asserted in `verify-0010.sh`).
- Household sync keeps one queue per owner key. A pending operation is sent with its own `ownerKey` and rejected if the session belongs to another account (asserted in `sync.test.ts`). The first account to sign in on a device adopts the guest ledger once; a later account cannot read or send the first account's records.

## 4. Client-side storage

- `ruchi.store.v2` and the household ledger are owner-partitioned so two accounts on one browser do not read each other's data. Guest household data keeps `ruchi-household-v1`; an account gets `ruchi-household-v1:user:<id>`.
- Stored values are app data: pantry, prices, expenses, plans, paused cook state, timers. No credentials or tokens are stored there.

**Finding S4 (Low, open):** `localStorage` is readable by any script on the origin. A strict CSP with no `unsafe-inline` for scripts would limit that risk.

## 5. Auth

- Supabase Auth is the active identity provider. Clerk is present but **off by default** and gated behind `NEXT_PUBLIC_CLERK_ENABLED`; a publishable key alone cannot turn accounts on.
- Middleware protects authenticated routes; guest-first use works without an account.
- Password reset uses `NEXT_PUBLIC_PASSWORD_RESET_REDIRECT`, which must also be allow-listed in the Supabase dashboard.

**Finding S5 (Low, open):** confirm the redirect allow-list in staging, otherwise reset links land on the wrong origin.

## 6. Dependency and build posture

- Build and lint are clean (`next build` exit 0, `next lint` 0 warnings/errors).
- No dependency was added during this audit.
- **Finding S6 (Low, open):** run `npm audit` and pin the toolchain in CI; this pass did not run an advisory scan.

## 7. Summary
No critical or high-severity defect was found in the code reviewed. The real risks are operational: unset server secrets in this environment (S1/S5), dead-but-RLS'd household tables (S3), and missing CI checks (S1/S6). None of these expose data today.
