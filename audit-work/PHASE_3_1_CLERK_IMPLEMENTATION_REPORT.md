# RUCHI — Phase 3.1: Clerk Authentication Migration Report

**Scope:** replace Supabase Auth with Clerk, preserving every existing RUCHI user UUID.
**Out of scope (untouched):** the database, data-access functions, RPCs, migrations, hosting,
notifications delivery, Gemini integration, UI design.
**Date:** 8 November 2026
**Status:** implemented and verified locally; **not** exercised against a real Clerk instance
(no credentials in this environment). The app remains fully functional and unchanged in behaviour
until `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is configured — see §13.

Every item below carries one of: **Implemented**, **Tested**, **Not tested**, **Blocked**,
**Requires staging**, **Requires production approval**.

---

## 1. Executive summary

Clerk is now the authentication authority, behind a configuration switch that is **off by default**.
With no Clerk key present, RUCHI behaves exactly as it did before this phase — Supabase Auth, the
guest-first shell, local data, cloud sync. With a Clerk key present, Clerk owns authentication and
the app runs in a deliberately degraded, documented transitional state (§15) until Phase 3.2/3.3
move the data layer.

Three properties were treated as non-negotiable:

1. **The RUCHI UUID is preserved.** `AccountUser.id` is a canonical UUID in every path. A Clerk
   subject can never reach it: the rule is enforced by a constructor that throws
   (`accountUserFromIdentity`), not by convention, and the resolver additionally rejects a
   server response that echoes the subject.
2. **An existing account can only be claimed with a verified email.** The claiming question is
   answered by a same-origin server route that reads the caller's *own* session, never a
   request-supplied identifier, and returns `unverified` without a lookup when Clerk has not
   verified the address.
3. **Local data is never collateral damage.** Ownership is a single pure function
   (`ownsLocalData`), used by the store and pinned by tests: same account and `anon:<id>` guest era
   keep history; a genuine different-owner sign-in neutralises it (existing intended behaviour); a
   refused claim or an unverified email still leaves the person's own local history intact.

**Verification:** `tsc --noEmit` clean; **779 tests pass** (1 skipped) across 58 files; ESLint clean;
guest home renders 200 with zero Clerk markup; `/privacy` 200; deep path 307; `/sso-callback` 200;
`POST /api/auth/identity` 503 `{"status":"unavailable"}` (fails closed, no key).

**What is not proven, and cannot be here:** an actual email code, an actual Google handshake, an
actual session restore, and the real email→UUID lookup against production data. Those need Clerk
credentials and are listed as blocking for Phase 3.2 in §17.

---

## 2. Existing authentication architecture (inspected before editing)

The brief referenced `src/lib/supabase.ts`, `src/lib/supabase-auth.ts`, `src/lib/api-auth.ts`. The
actual layout is `src/lib/auth/*`; the mapping below is from the real files.

| Existing function (real path) | Current behaviour | Clerk replacement | Compatibility notes |
|---|---|---|---|
| `getSupabase()` — `src/lib/auth/supabase.ts:44-56` | Browser Supabase client; persists its own session | Unchanged (data access only, not auth) | Still the data-layer client; no longer the identity authority |
| `signUp(email, password)` — `supabase-auth.ts` | Supabase email+password sign-up, confirmation link | Removed from the UI path. Cutover uses `signIn.create({ signUpIfMissing: true })` + `emailCode` | No password is created or migrated |
| `signIn(email, password)` | Supabase password sign-in | `signIn.emailCode` (one-time code) | Password reset is obsolete; recovery UI removed |
| `signOut()` | `supabase.auth.signOut()` | `useClerk().signOut()` via the store handler | Store `signOut` action kept; it now ends the real session |
| `currentUser()` | `supabase.auth.getSession()` probe | Clerk `useAuth()`/`useUser()` via `ClerkSessionBridge` | Store no longer probes Supabase when Clerk is configured |
| `onAuthChange(handler)` | Supabase auth-state subscription | Clerk React context → `applyClerkSession()` | One authority at a time (§3.2) |
| `currentSessionAccessToken()` | Supabase access token for the delete call | None | Deletion is unavailable in 3.1 (§15) |
| `requestPasswordReset` / `completePasswordReset` / `consumeRecoveryRedirect` | Supabase recovery flow | Deleted from the UI | Functions remain for the unconfigured (current production) mode |
| `authenticateRequest(req)` — `api-auth.ts` | Verifies a Supabase Bearer, returns `{id}` | Clerk session first (`verifyClerkSession`) | Bearer path only runs when Clerk is unconfigured |
| `src/middleware.ts` | Deep-path 307 redirect | Composed with `clerkMiddleware`, `/sso-callback` exempt | Same redirect posture preserved |
| `AuthCard.tsx` | Password form (sign-in/sign-up/forgot/reset) | Email-code + Google | Visual language preserved; recovery UI removed |

**Tested:** the mapping was verified against the running app, not only by reading (§9, §12).

---

## 3. New Clerk architecture

### 3.1 Layers

```
Clerk (authentication)                    RUCHI (identity + product)
──────────────────────                    ─────────────────────────
useAuth / useUser  ─┐
                    ├─ ClerkSessionBridge ──► resolveClerkIdentity()
Clerk session cookie┘        │                       │
                             │                       ├─ POST /api/auth/identity (server)
                             │                       │      ├─ verifyClerkSession()  → subject
                             │                       │      ├─ primary email + verified?
                             │                       │      └─ findRuchiUserIdByEmail() (read-only)
                             │                       │
                             └──► applyClerkSession(AccountUser)  ← canonical UUID
                                        │
                                        └──► store: account, localOwner, guest rules
```

### 3.2 One authority at a time (configuration switch, not parallel paths)

| Build | Identity authority | Data layer | Behaviour |
|---|---|---|---|
| No `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Supabase Auth | Supabase (authorized) | **Exactly today's app** |
| Key present | Clerk | Supabase present but unauthorized → gated off | Auth works; data is local-only (§15) |

There is no state in which both authorities drive the store: `initAuthListener()` returns into the
Clerk lifecycle when Clerk is configured, and `authenticateRequest` never accepts a Supabase Bearer
in that mode.

**Implemented.** **Tested** (both branches; see §12).

### 3.3 Files and boundaries

| Layer | Files | Rule |
|---|---|---|
| Pure identity core | `src/lib/auth/identity.ts` | No SDK, no I/O. Owns `AccountUser`, ownership, UUID validation |
| Failure vocabulary | `src/lib/auth/failures.ts` | One union for both eras; UI copy only |
| Configuration | `src/lib/auth/clerk-config.ts` | Client-safe; key validation + proxy guard + cloud gate |
| Client adapter | `identity-resolver.ts`, `provisional-identity.ts` | Resolution ladder; explicitly temporary device map |
| Server adapter | `server-session.ts`, `ruchi-identity-lookup.ts`, `app/api/auth/identity/route.ts` | Verified subject; read-only lookup |
| UI | `AuthCard.tsx`, `ClerkSessionBridge.tsx`, `app/sso-callback/page.tsx` | Flows and session translation |

---

## 4. Exact files created

| # | File | Purpose | Status |
|---|---|---|---|
| 1 | `src/lib/auth/identity.ts` | Canonical identity model, `ownsLocalData`, `accountUserFromIdentity` guard | Implemented · Tested |
| 2 | `src/lib/auth/failures.ts` | Shared `AuthFailure` union + user copy (9 existing + 5 Clerk kinds) | Implemented · Tested |
| 3 | `src/lib/auth/clerk-config.ts` | Key detection/format guard, absolute-only proxy, `isCloudDataEnabled()` | Implemented · Tested |
| 4 | `src/lib/auth/provisional-identity.ts` | Device-local provisional map; **explicitly** a Phase 3.1 adapter, with the 3.2 remap hook | Implemented · Tested |
| 5 | `src/lib/auth/identity-resolver.ts` | Clerk identity → RUCHI id (verification gate, hostile-response defence) | Implemented · Tested (mock fetch) |
| 6 | `src/lib/auth/ruchi-identity-lookup.ts` | Read-only, cached, bounded email → UUID lookup | Implemented · Not tested against real data |
| 7 | `src/lib/auth/server-session.ts` | `verifyClerkSession()` → subject + verification facts; 401/503 semantics | Implemented · Tested (mocked SDK) |
| 8 | `src/app/api/auth/identity/route.ts` | Same-origin, session-scoped, read-only identity resolution | Implemented · Tested (503 path live) |
| 9 | `src/components/auth/ClerkSessionBridge.tsx` | Clerk context → store; one resolution per subject per load | Implemented · Requires staging (needs keys) |
| 10 | `src/app/sso-callback/page.tsx` | Google OAuth return route; guarded when unconfigured | Implemented · Tested (unconfigured path live) |
| 11 | `src/lib/auth/__tests__/identity.test.ts` | Ownership rules, UUID guard, provisional isolation | 28 assertions |
| 12 | `src/lib/auth/__tests__/identity-resolver.test.ts` | Resolution ladder incl. subject-as-id and malformed responses | 10 tests |
| 13 | `src/lib/auth/__tests__/clerk-config.test.ts` | Key formats, proxy rejection, cloud gate | 7 tests |
| 14 | `src/lib/auth/__tests__/server-session.test.ts` | 503/401/verified/unverified/throw paths | 8 tests |
| 15 | `src/lib/store/__tests__/clerk-identity-boundary.test.ts` | Lifecycle, UUID application, neutralisation, sign-out | 8 tests |

---

## 5. Exact files modified

The working tree already contained substantial uncommitted feature work. Diffs below describe **this
phase's** change only; unrelated pre-existing edits in the same files were preserved untouched.

| File | Change | Status |
|---|---|---|
| `package.json`, `package-lock.json` | Added `@clerk/nextjs@7.9.25` (peer: Next ^15.5.9 ✓ 15.5.28, React ~19.3 ✓) | Implemented |
| `src/lib/store/index.ts` | Ownership gate → `ownsLocalData`; `anonOwnerFor`; Clerk lifecycle (`initClerkAuthLifecycle`, `applyClerkSession`, `setClerkSignOutHandler`); cloud gate in `handleSignedIn`/`syncMeals`/`scheduleProfilePush`; `signOut` ends the Clerk session; `disposeAuthListener` clears the Clerk timer | Implemented · Tested |
| `src/lib/auth/api-auth.ts` | Clerk verification first; lazy imports so the legacy path never loads the Clerk SDK; `AuthedUser` gains `subject`/`provider` (both optional) | Implemented · Tested (legacy) · Requires staging (Clerk) |
| `src/lib/auth/supabase-auth.ts` | Types + copy now re-exported from `identity.ts`/`failures.ts`; no behaviour change | Implemented · Tested |
| `src/lib/auth/account.ts` | Deletion reports `unavailable` when Clerk is configured | Implemented · Tested |
| `src/app/api/account/delete/route.ts` | Clerk callers get `501 {ok:false, code:"not-available"}` — never a false success | Implemented · Tested (route suite) |
| `src/components/AuthCard.tsx` | Rewritten: email code (sign-up-or-in), resend, Google, error mapping, captcha mount; recovery UI removed | Implemented · Tested (source contract) · Requires staging (live flow) |
| `src/app/layout.tsx` | `ClerkProvider` + bridge only when a valid key exists | Implemented · Tested (unconfigured SSR) |
| `src/middleware.ts` | `clerkMiddleware` composed with the existing redirect; `/sso-callback` exempt; `/api` included for context | Implemented · Tested (unconfigured) · Requires staging (configured) |
| `next.config.ts` | CSP: Clerk script/connect/frame/img origins + `worker-src`; Supabase retained | Implemented · Tested (headers served) |
| `src/components/screens/ProfileScreen.tsx` | One message branch for `unavailable`; flow unchanged | Implemented · Tested |
| `src/lib/store/__tests__/auth-ready.test.ts` | Replaced the password-flow assertion (which pinned the removed UI) with Clerk-flow + no-persistence assertions | Tested |

**No** migration, SQL, schema, RPC, notification-delivery or Gemini file was touched.

---

## 6. Supabase Auth dependencies remaining

| Dependency | Where | Why it remains | Removed in |
|---|---|---|---|
| `supabase.auth.signIn/signUp/signOut/getSession/onAuthStateChange` | `src/lib/auth/supabase-auth.ts` | Drives the app when Clerk is unconfigured (today's production) | Phase 3.3 |
| Supabase Bearer verification | `api-auth.ts` (legacy branch) | Same reason | Phase 3.3 |
| `auth.admin.deleteUser` | `api/account/delete` | Account deletion for Supabase users | Phase 3.2 (Clerk deletion + Neon row) |
| `auth.admin.listUsers` | `ruchi-identity-lookup.ts` | **Read-only** identity mapping until Neon's table exists | Phase 3.2 |
| RLS-authorized row access | `supabase-data.ts` (untouched) | All product data | Phase 3.3 |
| `@supabase/supabase-js` | `package.json` | Data client + legacy auth | Phase 3.3 |

**Implemented:** none of these were replaced in this phase. **Not claimed:** Supabase is not removed.

---

## 7. UUID preservation verification

| Claim | Evidence | Status |
|---|---|---|
| `AccountUser.id` is always a canonical UUID | Type + runtime guard in `identity.ts`; resolver validates with `isRuchiUserId` | Implemented · Tested |
| The Clerk subject never becomes `id` | `accountUserFromIdentity` throws; resolver rejects a `linked` response whose id equals the subject; store test asserts `id` contains no `user_` | Implemented · Tested |
| An existing user keeps their UUID | Server returns the Supabase UUID for their **verified** email; client applies it unchanged | Implemented · Not tested against real data (blocked: no credentials) |
| Guest ownership keeps its exact form | `anonOwnerFor()` is the only producer of `anon:<id>`; sign-out test asserts it | Implemented · Tested |
| A different account cannot inherit identity | `ownsLocalData` + neutralisation test (A → B clears history) | Implemented · Tested |
| A new user gets a stable id per device | Provisional map, one entry per subject; stability + isolation tested | Implemented · Tested |
| No fake permanent mapping was created | Nothing is written server-side; the provisional map is device-local and documented | Implemented |

**Known gap, stated plainly:** for a person with **no** RUCHI account, the id is provisional and
per-device. Their data is local in this phase anyway; Phase 3.2 replaces the provisional id with the
Neon UUID and must perform the one-time local owner remap (`remapLocalOwner` hook exists for this).

---

## 8. Account claiming behaviour

| Rule (Phase 2.2 §6) | Implementation | Status |
|---|---|---|
| R1 one subject → one identity | `unique(clerk_subject)` belongs to 3.2; 3.1 resolves by email with no writes, so no duplicate mapping can be created | Blocked on 3.2 |
| R2 case-insensitive email match | `normaliseEmail` on both sides of the lookup | Implemented · Tested |
| R3 never claim on an unverified email | Resolver returns `unverified` **without calling the server**; route also returns `unverified` before any lookup | Implemented · Tested |
| R4 only an unclaimed row may be bound | Implied by "no row is modified"; the lookup never writes | Implemented (read-only) |
| R5 ambiguity never guessed | Ambiguity cannot arise by email (emails are unique in Supabase Auth) | Implemented |
| R6 mapping + profile created atomically | **Not possible in 3.1** — no writes are allowed; the `auth.users` trigger equivalent moves to 3.2 | Blocked on 3.2 |
| R7 distinguishable outcomes | `linked` / `created` / `unverified` / `unavailable` are distinct end-to-end | Implemented · Tested |
| R8 never auto-merge identities | No merge path exists anywhere in the code | Implemented |
| R9 append-once mapping | No mapping is written; the rule is a 3.2 schema constraint | Blocked on 3.2 |
| R10 normalised email storage | Lookup normalises; display keeps Clerk's form | Implemented · Tested |

**Concurrency:** two simultaneous sign-ins for one subject perform two identical read-only lookups
and converge on the same UUID; no state is created, so there is nothing to race over.
**Duplicate claims / changed email:** a changed email in Clerk simply stops matching the old
Supabase address, producing `created` (a provisional id) rather than a wrong link — recoverable, and
resolved by 3.2's explicit mapping. **Lost mailbox:** cannot be resolved in 3.1 (no verification
path); the person keeps using their device-local data.

---

## 9. Guest-mode verification

| Requirement | Evidence | Status |
|---|---|---|
| Boot renders without Clerk | `GET /` → 200, zero `clerk` occurrences in HTML | Tested (live) |
| No auth wall for guests | Shell gating unchanged (`deriveAuthFlowState` untouched); 725 pre-existing tests pass | Tested |
| Guest cooking works | Local store untouched except the ownership helper; guest tests green | Tested |
| Local history survives reload | Persistence shape unchanged (`partialize` untouched) | Tested |
| Sign-out keeps history | Store test: `signOut` leaves `history.length` unchanged, owner becomes `anon:<id>` | Tested |
| Guest → account keeps history | `ownsLocalData(null → id)` and `anon:id` cases; store tests | Tested |
| No scan-history/social/A-B features added | None implemented | — |

---

## 10. Scan authentication verification

| Requirement | Evidence | Status |
|---|---|---|
| Scanning stays authenticated-only | `route.ts:122` still calls `authenticateRequest`; 401 path unchanged | Tested (existing route suite, 1 test asserts 401) |
| Clerk sessions can scan | `authenticateRequest` verifies the Clerk session when configured | Implemented · Requires staging |
| No ownership from the browser | Route ignores the body's identity; `AuthedUser.id` is "" when unresolved | Implemented · Tested |
| No weakening | When Clerk is configured there is **no** Bearer fallback — strictly narrower than today | Implemented · Tested |

---

## 11. Server-side security verification

| Property | Implementation | Status |
|---|---|---|
| Session verified server-side | `verifyClerkSession()` via `auth()` + `clerkClient().users.getUser()` | Implemented · Tested (mocked) |
| No identity from request input | Route accepts no identifier; helper takes no arguments | Implemented · Tested |
| No trust in identity headers | Only Clerk's own session parsing is used | Implemented |
| Failed verification fails closed | SDK/transport throw → 401 | Implemented · Tested |
| Unconfigured ≠ unauthenticated | 503, so the client does not attempt a re-auth that cannot succeed | Implemented · Tested (live) |
| Cross-origin mutation | `Origin`/`Host` check on the identity POST → 403 | Implemented · Not tested (needs a foreign origin request) |
| Cache safety | `Cache-Control: no-store` on every identity response | Implemented · Tested (header) |
| No secret in the client | `CLERK_SECRET_KEY` is never referenced; only `NEXT_PUBLIC_*` is read | Implemented · Verified by grep |
| No secret persistence | Email/code live in component state only; test asserts the card never writes storage | Tested |
| Deletion cannot misfire | Clerk callers receive 501; no Supabase id can be derived from a subject | Implemented · Tested |

---

## 12. Tests executed and results

| Command | Result |
|---|---|
| `npx tsc --noEmit` | **Clean** |
| `npx vitest run` | **57 files passed, 1 skipped; 779 passed, 1 skipped (780)** |
| `npm run lint` (`next lint`) | **No warnings or errors** |
| `curl /` | 200, 0 Clerk markup |
| `curl /privacy` | 200 |
| `curl /kitchen` | 307 → `/` (deep-path posture intact) |
| `curl /sso-callback` | 200 (`Returning to RUCHI…`) after fixing a 500 |
| `POST /api/auth/identity` | 503 `{"status":"unavailable"}` — fails closed, no key |

**Delta vs baseline** (53 files / 726 tests, 725 passed): **+5 test files, +54 tests**, no
pre-existing test deleted. One assertion was *replaced* because it pinned the password-reset UI that
this phase removes; its replacement asserts the Clerk flows and the no-persistence rule.

**Defects found and fixed during verification** (worth noting — both were real):

1. The cloud-data gate returned before `account` was set on the same-owner path, so a returning
   user would have appeared signed out. Caught by `clerk-identity-boundary.test.ts`.
2. `/sso-callback` returned **500** without Clerk (`useClerk can only be used within
   <ClerkProvider>`). Caught by the live HTTP check, fixed with a configuration guard.

---

## 13. Environment setup requirements

```bash
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_…   # required to enable Clerk
CLERK_SECRET_KEY=sk_test_…                    # server only; never NEXT_PUBLIC
# NEXT_PUBLIC_CLERK_PROXY_URL=                # optional; ABSOLUTE url only
```

Clerk dashboard (development instance):

1. **User & authentication** → require email address; **Verify at sign-up: Email verification code**;
   **Sign-in with email: Email verification code**.
2. **Social connections** → enable **Google** for the development instance.
3. **Redirect URLs** → add `http://localhost:3100/sso-callback` and the production
   `/sso-callback` when it exists. OAuth completes but creates **no session** without this.

**Not configured here** — no `.env` was read and no credentials were requested. The key must be
added to the host's environment (Vercel project settings) by the owner. **Requires production
approval.**

Behaviour without the key: credential fields hidden, "Accounts aren't set up in this build yet",
guest-only. That is the state currently deployed.

---

## 14. Unresolved Neon dependencies

| # | Dependency | Blocks | Owner action |
|---|---|---|---|
| N1 | `users` table with canonical UUID | Persistent identity for new users | Phase 3.2 |
| N2 | `user_identities(subject unique, user_id, email)` append-once | R1/R4/R9 become enforceable; removes the email scan | Phase 3.2 |
| N3 | `resolve_user(subject, email, verified)` (T1) | Atomic claim + profile creation (R6) | Phase 3.2 |
| N4 | Neon-authorized data access | Makes cloud data usable again (removes §15.1) | Phase 3.3 |
| N5 | Account deletion across Neon + Clerk | Restores deletion (removes §15.2) | Phase 3.2 |
| N6 | One-time local owner remap (provisional → canonical) | Prevents a post-3.2 sign-in from neutralising local history | Phase 3.2 |

**Blocked:** nothing in Phase 3.1's own goals; these block the *next* stage's behaviour.

---

## 15. Known limitations

### 15.1 Cloud data is local-only while Clerk is configured (behaviour change)

RUCHI rows are authorized by Supabase Auth + RLS. With Clerk owning identity there is no Supabase
session, so reads/writes would fail. Rather than show a sync error on every launch, the store gates
cloud access off (`isCloudDataEnabled()`), keeping local data authoritative.

**Visible consequence:** a returning user on a **new device** sees an empty kitchen/history until
Phase 3.2/3.3 — their rows still exist, but cannot be read. Same-device data is intact. This is the
single largest user-visible regression in this phase and the reason 3.2 should follow promptly.
**Status:** Implemented (deliberate) · **Requires production approval** before enabling Clerk in
production.

### 15.2 Account deletion is unavailable (behaviour change)

A Clerk user cannot delete their Supabase Auth account, and deleting the Clerk user alone would
leave data with no owner. The route returns `501` and the UI explains that nothing was deleted.
**Status:** Implemented · Requires production approval.

### 15.3 Clerk runtime paths are unexecuted

No key here, so: email code send/verify, resend, expiry, Google handshake, session restore, and the
bridge's resolution against a real session have **not** been run. Unit tests cover the logic with
mocks; the live flows are **Not tested** / **Requires staging**.

### 15.4 The identity lookup scans users

`auth.admin.listUsers` has no documented email filter, so the lookup pages (bounded at 10×200,
cached 5 minutes, negative results cached too). Fine for a beta; becomes O(n) per new sign-in beyond
2,000 users, at which point it returns `unavailable` rather than looping. **Requires production
approval** if the user count is near that bound.

### 15.5 Passwords are not migrated (by design)

Existing Supabase users sign in with an email code instead of their old password; their UUID is
recovered because the email matches. Anyone who cannot access their old mailbox cannot claim their
previous account (their local data still works). Explicitly out of scope per the brief.

### 15.6 Provisional ids are per-device

A new user's id is stable on one browser only until Phase 3.2. Documented in
`provisional-identity.ts` and in §7.

### 15.7 Proxy deliberately unused

`NEXT_PUBLIC_CLERK_PROXY_URL` is ignored unless absolute (clerk#8304). No custom domain, no proxy —
the safest Workers posture. **Requires staging** if a proxy is ever wanted.

---

## 16. Rollback instructions

**Fastest (seconds, no code):** unset `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and redeploy/restart.
The app returns to Supabase Auth with every existing session and all data paths intact. This is the
intended kill switch and why the key is the only gate.

**Code-level (if the phase itself must go):**

1. `git diff` the files in §5 and revert only those hunks — the working tree contains unrelated
   feature work, so `git checkout` on whole files is unsafe.
2. Delete the ten files in §4 (source and tests).
3. `npm uninstall @clerk/nextjs` (restores `package.json` + lockfile).
4. `npx tsc --noEmit && npx vitest run && npm run lint` → expect 53 files / 725 passed / 1 skipped.

**Data safety:** no migration ran, no row was written, no Supabase setting was changed. Rollback
cannot lose user data; the only durable artefacts are local provisional ids (unused by the Supabase
path) and the installed package.

---

## 17. Recommended next stage

**Phase 3.2 — Neon identity + schema**, but only after a **blocking Clerk staging smoke test**:

| # | Gate | Why it blocks 3.2 |
|---|---|---|
| G1 | Email code end-to-end with a real development instance | Proves the flow the whole phase is built on |
| G2 | Google OAuth with `/sso-callback` in redirect URLs | Untested handshake; redirect misconfiguration yields no session |
| G3 | Session restore across reload, and sign-out | Proves the bridge, not just the logic |
| G4 | Confirm the identity route returns the correct UUID for a known user | Proves UUID preservation against real data |
| G5 | Confirm cross-origin `POST /api/auth/identity` is refused | Security property, untested live |
| G6 | Decide whether the local-only window (§15.1) is acceptable for the beta | Product decision, not technical |

Then Phase 3.2 should implement, in this order: `users` + `user_identities` schema → `resolve_user`
(T1) → swap `ruchi-identity-lookup` for the Neon call (the resolver's shape does not change) → the
one-time local owner remap → restore cloud data access.

**Blocked until G1–G6:** enabling Clerk in production. The current build is safe *because* the key
is absent.

---

## Appendix — explicit change disclosure

**Confirmed: no existing functionality changed for the currently deployed build.** No Clerk key is
configured, so the production code path is Supabase Auth, unchanged in behaviour; the only
differences are dead-code branches and the CSP additions.

**Functionality that changes once Clerk is enabled** (all approved by this phase's design, all
documented above): password sign-in becomes email-code sign-in; password reset is removed; cloud
data becomes local-only; account deletion is unavailable; users on a new device see empty history
until 3.2.

**Not done, by instruction:** no Neon schema, no Supabase migration, no data-access replacement, no
RPC rewrite, no user export, no permission change, no hosting move, no notification rewrite, no
Gemini change, no UI redesign, no commit, no push, no deploy, no `.env` read, no secret printed.
