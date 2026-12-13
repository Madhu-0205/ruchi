# RUCHI — Phase 3.1 Clerk Configuration Verification

**Task:** verify the Clerk Development configuration added to local `.env.local` and prepare RUCHI for
Clerk staging, without exposing credentials or touching production.
**Date:** 8 November 2026

**Method note:** `.env.local` was never opened, printed or dumped. Presence and format were checked
programmatically through `@next/env`, which reports only classification, never values. The dev server
was restarted (only RUCHI's own `next-server`, pid 86273; the unrelated Freebuff helper holding a
socket on the same port was not touched) so the new environment is loaded by the running process.

**Headline: the local development server is now correctly configured for Clerk Development staging.**
No production keys, no secrets in browser output, no prod changes. The sign-in flow itself is still
**not tested** (that is G1, next).

---

## 1. Clerk environment verification

| Variable | Result | Evidence |
|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | **PRESENT AND VALID** (`pk_test_`) | `@next/env` classification |
| `CLERK_SECRET_KEY` | **PRESENT AND VALID** (`sk_test_`) | `@next/env` classification |
| Production key anywhere | **None** | Both keys are `*_test_*` |
| Invalid format | **None** | Format regexes `^pk_(test\|live)_` / `^sk_(test\|live)_` matched test variants |

## 2. Supabase environment verification

| Variable | Result | Evidence |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | **PRESENT** (value not inspected) | `@next/env` presence |
| `SUPABASE_SERVICE_ROLE_KEY` | **PRESENT** (value not inspected) | `@next/env` presence |

The identity lookup therefore has both configuration halves: `NEXT_PUBLIC_SUPABASE_URL` +
`SUPABASE_SERVICE_ROLE_KEY` satisfy `serviceRoleEnv()` (`api-auth.ts:43-48`) — the previously
identified precondition of G4 (`report §4`) is now met. Connectivity to that project's `auth.users`
was **not** exercised (no session exists to call it with, and no production connection is permitted).

## 3. Clerk configuration status

| Behaviour | Result | Evidence |
|---|---|---|
| Clerk detected when both dev keys present | **PASS** | Live: `POST /api/auth/identity` → `401 {"status":"unauthorized"}` (was 503 before keys). The server-side session verification is active |
| Provider renders the OAuth callback | **PASS** | `GET /sso-callback` → 200, "Returning to RUCHI…" fallback absent — the `HandleSSOCallback` component is mounted |
| Clerk markup in guest home | **PASS** | `GET /` → 200 with Clerk literals present and the publishable key inlined in HTML (expected: it is a public key) |
| Configuration switch still inert without keys | **PASS** | Previously verified (503 identity, fallback page, zero Clerk markup); the unconfigured branch is untouched by this change |
| No production configuration enabled | **PASS** | Only `*_test_*` keys present; no proxy configured |

Note what this changes for this local build only: Clerk is now the identity authority, so existing
Supabase sessions are **not** picked up here and cloud data is local-only (the documented transitional
state). Production is untouched — it still has no Clerk keys.

## 4. Runtime route results

| Route | Result | Evidence |
|---|---|---|
| `/` (guest home) | **PASS** | 200, guest markup present ("RUCHI" ×6 in served HTML) |
| `/privacy` | **PASS** | 200 |
| `/sso-callback` | **PASS** | 200, provider component rendered, no crash |
| `POST /api/auth/identity` (no session) | **PASS** | **401** `{"status":"unauthorized"}` — fails closed, never claims |
| `POST /api/auth/identity` (foreign Origin) | **PASS** | **403** `{"status":"forbidden"}` |
| `POST /api/scan` (no session) | **PASS** | `307 → /` — scanning logic does not execute |
| Dev log | **PASS** | No errors from the restarted server |

## 5. Browser secret-exposure checks

| Check | Result | Evidence |
|---|---|---|
| Served HTML contains a secret-shaped string | **PASS** | `grep` for `sk_test_\|sk_live_` over the home and sso-callback HTML → 0 |
| Served JS bundles contain a real key | **PASS** | 4 chunks fetched and scanned; the only `sk_*` strings are 4 JSDoc/helper literals inside Clerk's own client code (e.g. `apiKey.startsWith("sk_test_")`), with **0** strings of real key length |
| `CLERK_SECRET_KEY` referenced in client code | **PASS** | It is read only in server modules (`server-session.ts`, middleware); the client reads only `NEXT_PUBLIC_*` |
| Publishable key in HTML/JS | **Expected** | It is public by design |

## 6. Guest-mode verification

| Behaviour | Result | Evidence |
|---|---|---|
| Guest home renders | **PASS** | 200 + guest markup |
| Guest UI usable without an account | **PASS** | Guest shell (unchanged) renders; cooking flows are client-side |
| No auth wall introduced | **PASS** | Guest-first gating untouched; middleware composed only for redirect passthrough |
| Local data on this device | **PASS** | Store persistence shape unchanged; guest history survives (unit-tested previously) |

## 7. Authentication status

| Item | Status |
|---|---|
| Clerk provider + session verification active | **PASS** (see §3) |
| Email-code sign-in | **NOT TESTED** — no browser session has been completed; needs the test account + code (G1) |
| Google OAuth | **NOT TESTED** — needs dashboard config (Google provider + redirect URLs) (G2) |
| Identity route u
...[truncated 615 chars]