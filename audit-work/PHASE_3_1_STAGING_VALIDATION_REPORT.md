# RUCHI — Phase 3.1 Staging Validation Report (Final)

**Task:** complete G1–G6 against a Clerk Development instance, using a dedicated test account.
**Date:** 8 November 2026. Supersedes the previous staging report; all prior evidence remains valid.
**G6 decision (owner, recorded):** *Clerk must remain disabled for normal users until Neon identity
mapping and cloud data persistence are implemented and validated. Development testing with a dedicated
test account is permitted.*

**Credentials:** none are present in this environment — `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`,
`CLERK_SECRET_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are all unset, and no env file was read.
A live Clerk session therefore cannot be created, and per the brief no mocked result is presented as
proof. What could be established without credentials is established below, including the exact reason
the identity lookup returns `unavailable` and the complete configuration requirement for G4.

**Scope respected:** Clerk stays disabled by default (no key ⇒ Supabase Auth path, verified live);
no production Clerk/Supabase, no SQL, no migration, no deploy, no commit/push, no secret read or
printed, no Phase 3.2 work.

---

## 1. Preconditions rechecked

| Check | Result |
|---|---|
| Clerk variables in the environment | Both unset (rechecked this pass) |
| Dev server | Running at `http://127.0.0.1:3100`, `GET /` → 200 |
| `@clerk/nextjs@7.9.25` | Installed; not loaded (zero Clerk markup in served HTML) |
| Identity lookup code | Read and traced end-to-end (§4) |

## 2. Gates G1–G6

### G1 — Email-code registration and sign-in

| Field | Value |
|---|---|
| Scenario | Email → one-time code → session; `AccountUser.id` is the canonical UUID |
| Actual execution | **None** — no credentials |
| Result | **BLOCKED** |
| Evidence | Env-var presence check (unset); code path unit-tested with mocks only |
| Data-integrity concern | None observed |
| Required correction | Clerk Development keys (§5) |

### G2 — Google OAuth and callback

| Field | Value |
|---|---|
| Scenario | Google handshake → `/sso-callback` → session established |
| Actual execution | **None** — no credentials, no dashboard |
| Result | **BLOCKED** |
| Evidence | Unconfigured route renders 200 ("Returning to RUCHI…"); configured path never exercised |
| Data-integrity concern | Unknown |
| Required correction | §5 |

### G3 — Session restoration and sign-out

| Field | Value |
|---|---|
| Scenario | Reload keeps the account and history; sign-out leads to guest access with history retained as `anon:<id>` |
| Actual execution | **None** for a Clerk session; store-level behaviour is unit-tested with Clerk mocked |
| Result | **BLOCKED** |
| Evidence | Unit tests only |
| Data-integrity concern | None observed |
| Required correction | §5 |

### G4 — Real RUCHI UUID resolution (investigation completed)

**Result: BLOCKED (credentials absent) — with the exact failure chain and configuration requirement
determined, see §4.**

### G5 — Cross-origin requests rejected

| Field | Value |
|---|---|
| Scenario | `POST /api/auth/identity` with a foreign `Origin` → 403 |
| Actual execution | `curl -X POST … -H "Origin: https://evil.example"` |
| Result | **PASS** |
| Evidence | `403 {"status":"forbidden"}` (live, this pass) |
| Data-integrity concern | None |
| Required correction | None |

### G6 — Product decision: local-only window

| Field | Value |
|---|---|
| Decision | **Clerk stays disabled for normal users until Neon identity mapping and cloud data persistence are implemented and validated. Development testing with a dedicated test account is permitted.** |
| Result | **PASS** (decided and recorded) |
| Evidence | This section; the gate is now a standing constraint, not an open question |
| Data-integrity concern | N/A |
| Required correction | None |

## 3. Scenario coverage

| # | Scenario | Result | Notes |
|---|---|---|---|
| 1 | Email-code registration/sign-in | BLOCKED | No credentials |
| 2 | Invalid / expired codes | BLOCKED | Copy + fallback unit-tested |
| 3 | Google OAuth + callback | BLOCKED | No credentials |
| 4 | Session restoration | BLOCKED | No credentials |
| 5 | Verified-email identity resolution | BLOCKED | See §4 |
| 6 | Returning-user mapping | BLOCKED | See §4 |
| 7 | Unverified email cannot claim | NOT TESTED (code-reviewed) | Resolver short-circuits before any fetch; route checks verification before any lookup |
| 8 | Duplicate-claim protection | NOT TESTED | Read-only lookup in 3.1 ⇒ no mapping can be created; unique constraint arrives with Phase 3.2 |
| 9 | Guest → authenticated transition | BLOCKED | No credentials |
| 10 | Local history preservation | BLOCKED | Unit-tested only |
| 11 | Sign-out → guest | BLOCKED | Unit-tested only |
| 12 | Protected API (scan) | **Observed partially** | Unauthenticated POST → `307 → /`, scanning never runs; route-level 401 is unit-tested |

## 4. G4 investigation — exactly why the lookup returns `unavailable`

The endpoint `POST /api/auth/identity` (`src/app/api/auth/identity/route.ts`) fails in this exact
order. Each step was traced in code and the first one is confirmed live:

1. **Today (no Clerk key):** `verifyClerkSession()` returns 503 ("not configured") because
   `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is unset. The route answers `503 {"status":"unavailable"}`.
   **Live evidence:** `curl POST /api/auth/identity` → 503 `{"status":"unavailable"}`.
2. **After adding Clerk keys, no session:** `401 {"status":"unauthorized"}` — correct, nothing wrong.
3. **Session, unverified email:** `200 {"status":"unverified"}` — correct by design (rule R3).
4. **Session, verified email, no service-role credential:** `createServiceRoleClient()` returns `null`
   when `NEXT_PUBLIC_SUPABASE_URL` **or** `SUPABASE_SERVICE_ROLE_KEY` is missing
   (`api-auth.ts:43-48`). The route then answers `200 {"status":"unavailable"}`. **This is the most
   likely reason G4 will report `unavailable` on a developer machine**: the service-role key is
   server-only, is not prefixed `NEXT_PUBLIC_`, and is easy to forget. The shell environment here
   does not have it; whether a local env file provides one was **not** checked (env files were not
   read), but no Clerk session exists to reach this code anyway.
5. **Service-role present but wrong/unreachable:** `auth.admin.listUsers` errors → cached
   `unavailable` (5 minutes, including for transient network failures).

### Configuration requirement for G4

For the lookup to resolve a real UUID, all of these must hold:

| Variable | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | env | Development `pk_test_…` |
| `CLERK_SECRET_KEY` | env (server) | Development `sk_test_…`, never `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_SUPABASE_URL` | env | The **development** Supabase project that holds the test user's `auth.users` row |
| `SUPABASE_SERVICE_ROLE_KEY` | env (server only) | Same project's service-role key (Supabase → Project Settings → API). Must belong to the **same** project as the URL; never `NEXT_PUBLIC_` |

Plus: the test address must exist as an `auth.users` row in that Supabase project (creating it is a
dashboard action, not something from here), and Clerk must have "email verification code" enabled so
the session is verified.

### Two further findings from the code (no correction applied — out of scope for staging)

1. **Errors are silent.** `findRuchiUserIdByEmail` swallows provider errors and caches `unavailable`
   for five minutes, with no server log line. A misconfigured service-role key would be invisible in
   production. Required correction (small, 3.2 or earlier): log the error class server-side.
2. **Docstring/code mismatch beyond 2,000 users.** `ruchi-identity-lookup.ts` claims it "degrades to
   `unavailable`" after 10×200 pages, but the loop actually returns `new` after exhausting the pages
   without a match — meaning a user beyond page 10 would be given a *provisional* identity instead of
   their existing UUID. Harmless today (RUCHI is far below that bound), but the docstring is wrong
   and the behaviour is unsafe at scale. Required correction when user count approaches the bound:
   return `unavailable` after 10 pages without a match, and make it distinguishable from a genuine
   "no such account".

### Identity-integrity claims (unchanged from the previous report)

All unit-tested, none live-verified: canonical UUID (constructor guard), subject never an id,
unverified never claims, no duplicate mapping possible (read-only), provisional identity is
device-local and not silently permanent — with the caveat that the UI does not label it provisional,
which Phase 3.2's remap (N6) must handle.

## 5. Transitional behaviour (unchanged from previous pass)

| Behaviour | Evidence | Result |
|---|---|---|
| Clerk disabled ⇒ app unchanged | `GET /` 200, zero Clerk markup, `/privacy` 200, `/kitchen` 307, `/sso-callback` 200, identity 503 | PASS |
| Guest rendering | Screenshot `audit-work/phase31-staging-guest-disabled.png` | PASS |
| Cloud local-only when Clerk enabled | Gate unit-tested; never activated without a key | BLOCKED |
| Deletion 501 when Clerk enabled | Implemented + unit-tested; `DELETE` on the route is 405 (POST only) | BLOCKED |
| Scanning protected | `POST /api/scan` → 307 → `/` without a session; route 401 unit-tested | PASS (middleware level) |

## 6. Setup to unblock (unchanged; repeat on demand)

Clerk Dashboard → **Development** instance → require email, enable **email verification code**,
enable **Google**, add redirect URLs `http://127.0.0.1:3100/sso-callback` and
`http://localhost:3100/sso-callback` → take the `pk_test_…` / `sk_test_…` keys → set the four
variables in §4 in the local env file (never committed) → restart the dev server. A dedicated test
account and one known existing RUCHI test UUID are needed for G4.

## 7. Final recommendation

**NOT READY** — for Phase 3.2.

The G6 decision is now recorded and constrains production correctly, but it does not supply the
missing evidence: G1–G4 and scenarios 1–6/9–11 have never run against a real Clerk session in this
environment. All that stands between this phase and validation is the configuration in §4–§6; nothing
in the code was found to block it. The two latent findings in §4 (silent errors; the 2,000-user
bound) are small and scheduled, not blocking for dev-scale testing.

**No Phase 3.2 work was started. Stopping here.**
