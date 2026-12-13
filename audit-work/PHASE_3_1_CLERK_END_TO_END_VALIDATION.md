# RUCHI — Phase 3.1: Clerk Development Authentication, End-to-End Validation

- **Date:** 9 November 2026
- **Environment:** local `next dev` on `http://127.0.0.1:3100` (node PID 96034 at time of writing)
- **Clerk instance:** development (`pk_test_…` / `sk_test_…`), frontend API `noted-porpoise-7623.clerk.accounts.dev`
- **Scope:** validation only. No source file was modified, no migration, no SQL, no Supabase write, no deploy.
- **Verdict:** **NOT READY for Phase 3.2** — see §12.

---

## 1. Executive summary

The Clerk identity boundary itself is sound and demonstrably correct, but the end-to-end
authentication experience is **not usable for a new user** in this configuration.

What was proven in a real browser with real Clerk sessions:

- Email sign-in for an **existing** account works end to end through the RUCHI UI
  (address → code → verify → session → authenticated profile), twice.
- The session survives a full page reload, survives navigation between Home, Discover,
  Kitchen, Profile, and survives a visit to `/privacy`.
- Sign-out ends the Clerk session, returns the guest UI, and **preserves local data**
  (name, diet, kitchen entries) while relabelling ownership `anon:<uuid>`.
- `AccountUser.id` was never the Clerk subject: the resolved id is a UUID and was stable
  across three separate sign-ins of the same subject (it is the device's provisional id
  for that subject).
- The identity endpoint enforces its boundary correctly: 401 unauthenticated, 403 for a
  foreign `Origin`, 403 for a same-host-different-port `Origin`, 405 on GET, and
  `Cache-Control: no-store` on every response.
- Guest cooking is unaffected: Home, recommendations, kitchen and profile all render and
  work signed out.

What failed:

- **G1 for a brand-new address fails.** `AuthCard` cannot complete a first-time sign-up on
  this instance, because the instance requires a **password** at sign-up while the card is
  deliberately passwordless. The UI ends on the generic "Something went wrong."

Consequently, the account-claim integration (existing RUCHI UUID by verified email) and
session-cookie behaviour on the server side could not be validated against a real linked
row, and must be treated as BLOCKED (§9).

Test-fixture disclosure: to exercise the existing-account sign-in path I created **one**
user in the Clerk **development** instance, `ruchi.phase31+clerk_test@example.com`, with a
randomly generated password that was never displayed, stored or recorded. No Supabase user,
row or bucket was created or modified.

---

## 2. Preflight configuration status (names only, no values)

| Item | Status |
| --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | present; `pk_test_…` (development). `pk_live_…` absent |
| `CLERK_SECRET_KEY` | present; `sk_test_…` (development). `sk_live_…` absent |
| `NEXT_PUBLIC_CLERK_PROXY_URL` | absent (no proxy — the supported default) |
| `NEXT_PUBLIC_SUPABASE_URL` | present |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | present |
| `SUPABASE_SERVICE_ROLE_KEY` | present (used by the read-only identity lookup) |
| `GEMINI_API_KEY` | present (scanner only; not exercised) |
| `.env.local` | git-ignored (`.gitignore:22 .env*`) — development keys cannot reach a build that is committed |
| Clerk instance `google` OAuth | enabled + authenticatable (`oauth_google.enabled = true`) |
| Clerk instance `email_code` | enabled (`email_address.verifications = ["email_code"]`) |
| Clerk instance `password` | **enabled and required** (`attributes.password.required = true`) ← root cause of G1 |
| Clerk test mode | effectively on: a `+clerk_test` address verified with the documented test code |

Working tree at preflight: branch `main` at `9bb67bd`, **26 tracked-modified**, **55
untracked**, **9 deleted** entries — all pre-existing work, preserved untouched.

Implementation inspected (read-only): `src/lib/auth/clerk-config.ts`,
`api-auth.ts`, `server-session.ts`, `identity.ts`, `identity-resolver.ts`,
`provisional-identity.ts`, `ruchi-identity-lookup.ts`, `src/app/api/auth/identity/route.ts`,
`src/components/auth/ClerkSessionBridge.tsx`, `src/components/AuthCard.tsx`,
`src/app/sso-callback/page.tsx`, `src/middleware.ts`, `src/lib/store/index.ts`,
`src/app/layout.tsx`.

Existing coverage: 10 auth-related suites (`clerk-config`, `clerk-verification-diagnostic`,
`identity`, `identity-resolver`, `server-session`, `supabase-auth`, `auth-flow`,
`auth-ready`, `clerk-identity-boundary`, `session-token-persistence`) — 135 tests, all
passing.

Routes / controls identified:

| Purpose | Where |
| --- | --- |
| Email sign-in | Profile → "Sign in or create an account" → `AuthCard` (`Email me a code`) |
| Code verification | `AuthCard` step 2 (`Verify and continue`) |
| Google sign-in | `AuthCard` → "Continue with Google" → `/sso-callback` |
| OAuth return | `/sso-callback` (`HandleSSOCallback`, exempted in `middleware.ts`) |
| Identity resolution | `POST /api/auth/identity` (browser) → `resolveClerkIdentity` |
| Session restoration | `ClerkSessionBridge` → `applyClerkSession` on every page load |
| Sign-out | Profile → "Sign out" → store `signOut` → Clerk `signOut({redirectUrl:"/"})` |

---

## 3. Result matrix

| ID | Scenario | Result |
| --- | --- | --- |
| G1a | Email code sign-in, **existing** account, through the UI | **PASS** |
| G1b | Email code sign-up, **new** address, through the UI | **FAIL** |
| G2 | Google OAuth — initiation + callback wiring | **PASS** (initiation), **BLOCKED** (completion: no Google account available) |
| G3 | Session persistence across reload / navigation / other route | **PASS** |
| G4 | Guest access, guest cooking, sign-out, local-data preservation | **PASS** (scanning sub-check: **PASS** at API level, photo path **NOT TESTED**) |
| G5 | Identity boundary (401 / 403 / unclaimed / subject≠id / no merge) | **PASS** for enforceable cases; claim-by-verified-email **BLOCKED**; unverified-email and merge-prevention **NOT TESTED** live (covered by 135 unit tests) |
| G6 | Clerk feature-flag boundary for normal users | **FAIL** (no explicit user-facing gate exists — findings in §3.6) |

### 3.1 G1a — existing account, email code (PASS)

1. Profile → `Sign in or create an account` → email entered → `Email me a code`.
2. UI advanced to "Check your email." and "We sent a code to ruchi.phase31+clerk_test@example.com."
3. Test code entered via the UI (keyboard, in the browser) → `Verify and continue`.
4. `signIn.status` reached `complete`; `finalize("sign-in")` navigated to `/`.
5. Profile showed the signed-in state (`Your profile`, `Sign out`, test email visible).
6. Repeated a second time later in the session: identical result.

Session evidence: `window.Clerk.session.status === "active"`, `window.Clerk.user` present.

### 3.2 G1b — new address (FAIL)

Observed console diagnostics (sanitised, no secrets):

```
[ruchi:clerk-auth-diag] {"phase":"verify_code_response","failureKind":"error",
 "sdkError":{"kind":"clerk_api_response_error","code":"sign_up_if_missing_transfer",
 "status":404,"message":"user not found, transfer to sign up"},
 "signInStatus":"needs_first_factor","signUpStatus":"missing_requirements",
 "branch":"classified_error"}

[ruchi:clerk-auth-diag] {"phase":"transfer_create_request", ... "branch":"transfer_then_complete"}

[ruchi:clerk-auth-diag] {"phase":"transfer_create_response",
 "failureKind":null,"sdkError":null,
 "signInStatus":"needs_first_factor","signUpStatus":"missing_requirements",
 "branch":"transfer_not_complete"}
```

Browser-observed result: the card rendered **"Something went wrong. Try again in a bit."**
(classified `error`), and the network log shows the expected 404 for the sign-in attempt.

Root cause (from the live Clerk sign-up resource, no secrets):

```
status: "missing_requirements"
required: ["email_address", "password"]
missing:  ["password"]
verifications.emailAddress: { status: "verified", strategy: "email_code" }
```

So the transfer sign-up verified the address successfully, then stopped because the
**instance requires a password**, which `AuthCard` never collects (by design: "There is no
password to store, reset or migrate"). `diagnoseTransferOutcome` correctly reports
`transfer_not_complete`, and the card correctly refuses to claim success — the failure is
honest, but the user is stranded at a generic error.

Fault localisation: **Clerk instance configuration** (password required at sign-up) plus a
**UI gap** in `AuthCard` (no branch for a pending sign-up that needs extra requirements).
Not a callback or backend failure.

Mitigation used for the rest of the validation: the pending sign-up was completed
out-of-band by calling Clerk's own browser SDK (password attached, then `setActive`), which
created the fixture user and a real session. Everything after that was exercised through
the RUCHI UI.

### 3.3 G2 — Google OAuth (initiation PASS, completion BLOCKED)

Clicking "Continue with Google" produced a real redirect to Google's account chooser with:

- `client_id=787459168867-…apps.googleusercontent.com`
- `redirect_uri=https://clerk.shared.lcl.dev/v1/oauth_callback` (Clerk development shared callback)
- `scope=openid email profile`, `prompt=consent`, `response_type=code`
- `state=…` present

That proves the provider is configured, the button is wired, and the handshake starts
correctly. Completion requires a Google account that is not available to this session, so
the return leg to `/sso-callback` was **not** observed. `AuthCard` passes
`redirectCallbackUrl: "/sso-callback"` and `redirectUrl: "/"`, and `/sso-callback` is
exempt from the deep-path redirect, so the return route exists — but it is unverified by
execution.

### 3.4 G3 — session persistence (PASS)

- Reload of `/`: `Clerk.session.status === "active"`, UI signed in, owner still a UUID.
- Home → Kitchen → Profile: session remained active, `Sign out` still present, no guest
  regression.
- `/privacy`: 3,907 characters of policy, no app shell nav, session still `active`.
- No duplicate account: three sign-ins of the same subject mapped to the **same** provisional
  UUID each time (see §7).

### 3.5 G4 — guest and sign-out (PASS)

- Home renders without authentication ("Your kitchen, understood.", recipe cards present).
- Guest cooking: recipes and the cook entry points render signed out; no auth wall anywhere
  in the shell (`gated` only covers `recovery` and `confirmation-required`).
- Ingredient scanning keeps its existing authentication requirement: `POST
  /api/analyze-ingredients` with no session returns **401** `{"error":"Sign in to analyze
  ingredients.","code":"unauthorized"}`. (The photo-scan round trip was not exercised — it
  needs a real photo and spends model credits.)
- Sign-out: `Clerk.user === null`, `Clerk.session === null`, guest CTA
  ("Sign in or create an account") returns, `Sign out` disappears.
- Local data survived the whole cycle. Sequence measured in the browser:

  | Step | `name` | `prefs.diet` | `localOwner` |
  | --- | --- | --- | --- |
  | Guest, before sign-in | `Phase31 Tester` | `non-vegetarian` | `anon:<uuid>` |
  | Signed in (after code verification) | `Phase31 Tester` | `non-vegetarian` | `<uuid>` |
  | After sign-out | `Phase31 Tester` | `non-vegetarian` | `anon:<uuid>` |

  The UI reflected it throughout: "Hey Phase31 Tester" heading and the `Non-veg` choice
  stayed selected, signed in and signed out.

### 3.6 G6 — feature-flag boundary (FAIL, as a finding)

- There is **no explicit user-facing gate**: no `CLERK_ENABLED`, `ACCOUNTS_ENABLED`,
  `DISABLE_CLERK` or equivalent exists anywhere in `src/` or `.env.local`.
- `RootLayout` mounts `ClerkProvider` and `ClerkSessionBridge` whenever a publishable key is
  present, so with this development key **every visitor can sign in** (the card is reachable
  from Profile for any guest).
- What *is* switched off is cloud persistence: `isCloudDataEnabled()` returns
  `!isClerkConfigured()`, and the four cloud read/write paths in the store return early, so
  a signed-in session today is local-only.
- Mitigating fact: the key lives only in git-ignored `.env.local`, so a build without that
  file behaves exactly as before (guest-first, no provider).

Net: the *decision* "Clerk stays disabled for normal users until the Neon mapping exists"
is **not enforced by code**; it currently depends on the absence of the key in the
environment. With the key present, sign-in is live for normal users.

---

## 4. Exact browser-observed evidence

| Observation | Evidence |
| --- | --- |
| Auth card renders | `Email` textbox, `Email me a code`, `Continue with Google`, `Not now — keep cooking as a guest` |
| Code step | "Check your email." / "We sent a code to ruchi.phase31+clerk_test@example.com." / `Verification code` + `Verify and continue` |
| After verification | Navigated to `/`; Profile then showed `Sign out`, `Delete account`, `Privacy & deletion` and the account email |
| Session object | `window.Clerk.session.status === "active"`; `window.Clerk.user.id` begins `user_` |
| Identity applied | `localOwner` is a v4 UUID equal to the device's provisional id for the subject; never equal to the subject |
| Sign-out | `Sign out` clicked → `Clerk.user === null`, guest CTA restored, data intact |
| Google | Redirect to `accounts.google.com/v3/signin/accountchooser` with `redirect_uri=https://clerk.shared.lcl.dev/v1/oauth_callback` |

---

## 5. Sanitised console and network errors

Console (only what is relevant; all sanitised):

- `Clerk: Clerk has been loaded with development keys. …` — expected warning for a dev instance.
- `[ruchi:clerk-auth-diag] {…}` lines quoted in §3.2 — error **codes** only
  (`sign_up_if_missing_transfer`), statuses and branch labels. No email, code, token, JWT,
  cookie or session value was logged by the app at any point.
- `Failed to load resource: the server responded with a status of 404 ()` — the same expected
  `sign_up_if_missing_transfer` response.

Network:

- `/api/auth/identity` authenticated: **200** `{"status":"new"}`, `cache-control: no-store`.
- `/api/auth/identity` unauthenticated: **401** `{"status":"unauthorized"}`.
- `/api/auth/identity` foreign `Origin`: **403** `{"status":"forbidden"}`.
- `/api/auth/identity` mismatched origin (`http://127.0.0.1:9999`): **403** `{"status":"forbidden"}`.
- `GET /api/auth/identity`: **405**.
- `POST /api/account/delete` unauthenticated: **401** `{"error":"Sign in to continue."}`.
- `POST /api/analyze-ingredients` unauthenticated: **401** `{"error":"Sign in to analyze ingredients.","code":"unauthorized"}`.
- `/kitchen`: **307** → `/` (single-application route posture intact).

No verification code, password, API key, token or cookie value appears in this report, in
the console, or in the browser storage inspected (`account` is deliberately **not**
persisted; only `localOwner` and product data are).

---

## 6. Identity-boundary verification

| Check | Method | Result |
| --- | --- | --- |
| Unauthenticated request is refused | `curl -X POST /api/auth/identity` | **401** `{"status":"unauthorized"}` — PASS |
| Cross-origin request is refused | `Origin: https://evil.example` | **403** `{"status":"forbidden"}` — PASS |
| Port/host mismatch is refused | `Origin: http://127.0.0.1:9999` | **403** — PASS |
| Only POST is accepted | `GET` | **405** — PASS |
| No caching of identity answers | response headers | `Cache-Control: no-store` — PASS |
| Authenticated but unclaimed does not become a cloud account | authenticated browser `fetch` | **200** `{"status":"new"}`; no row created (the endpoint is read-only; `ruchi-identity-lookup.ts` performs only `auth.admin.listUsers`) — PASS |
| Body cannot carry an identifier | code inspection | the handler reads no request body at all — PASS |
| Verified-email claim returns the existing RUCHI UUID | not reachable | **BLOCKED** (§9) |
| Unverified email cannot claim | code + unit tests | `if (!emailVerified \|\| !email) return {status:"unverified"}` before any lookup; resolver also short-circuits — **NOT TESTED live** (test-mode addresses verify instantly) |
| Clerk subject is never `AccountUser.id` | runtime + tests | `accountUserFromIdentity` throws on `id === subject`; observed ids are UUIDs — PASS |
| Two UUIDs are never merged | code + tests | no merge path exists; no write path at all in this phase — **NOT TESTED live** |

Server-side session plumbing note: `verifyClerkSession()` reads Clerk's request context via
`clerkMiddleware`, which is installed because the key is present. Because no live linked row
exists, the "Clerk session → `AuthedUser` with a populated `id`" path is unproven end to end;
it is covered by `server-session.test.ts` and `clerk-identity-boundary.test.ts` (both green).

---

## 7. RUCHI UUID preservation evidence

Measured in the browser at three points, comparing the store's `localOwner` with
`window.Clerk.user.id` and with `ruchi.clerk.provisional.v1[subject]`:

| Moment | `localOwner` UUID? | `localOwner === subject`? | `localOwner === provisional(subject)`? |
| --- | --- | --- | --- |
| First session (out-of-band activation) | yes | **no** | yes |
| After reload | yes | **no** | yes |
| After UI sign-in #2, and after sign-out | yes | **no** | yes |

- `account` is absent from the persisted store (`partialize` excludes it), so identity is
  always derived from the session — no stale account can outlive a sign-out.
- Sign-out converts the label to `anon:<uuid>` rather than clearing it, which is exactly the
  documented "leftovers from this account" semantics; the underlying UUID is unchanged.
- The device's provisional id is stable per subject across sign-out/sign-in, so a returning
  user on the same browser keeps their local cooking history (verified with name/diet).
- No existing RUCHI UUID could be exercised because the fixture address has no Supabase
  account; the preservation claim above concerns the *new-user* path only.

---

## 8. Google OAuth configuration status

Configured and functional at the initiation stage: `oauth_google.enabled = true`,
`authenticatable = true`, and the button performs a real redirect carrying
`redirect_uri=https://clerk.shared.lcl.dev/v1/oauth_callback` with `openid email profile`
scopes and a `state` parameter. No Google Cloud or Clerk dashboard setting was changed.

Not verified: the post-consent return to `/sso-callback` and the resulting session, because
no Google account is available to this validation. If Google sign-in must be signed off,
that final leg needs a human-driven consent with a test Google account.

---

## 9. Unresolved blockers

1. **Sign-up requires a password on this instance** (`attributes.password.required = true`)
   while the product is deliberately passwordless. New users cannot create an account
   through the UI; they get "Something went wrong." This is the single blocking defect for
   G1b. Resolution is either a Clerk dashboard change (make password not required / enable
   passwordless sign-up) or an `AuthCard` branch that handles a pending sign-up — both are
   outside "validation only" and need approval.
2. **`AuthCard` has no path for `signUp.status === "missing_requirements"`.** Even with the
   instance fixed, any future pending requirement would surface as the generic error. A
   dedicated message is warranted.
3. **No identity-claim validation possible.** The Supabase-backed lookup answered `"new"`
   because the fixture email has no Supabase account. Proving `"linked"` requires either an
   existing RUCHI user signing in, or a Neon `resolve_user` — creating a Supabase user is a
   mutation and out of scope. Treated as BLOCKED per instructions.
4. **No user-facing gate for Clerk.** With the development key present, sign-in is live for
   every visitor; only cloud persistence is disabled. If "Clerk disabled for normal users"
   must be enforced in code, an explicit flag is missing.
5. **Server-side `AuthedUser.id` for a Clerk session is unproven live**, since it requires a
   linked row (same root cause as (3)).

---

## 10. Regression test results

Run after stopping the dev server (so `next build` could rewrite `.next`), then the server
was restarted and re-verified.

```
npx tsc --noEmit   → exit 0
npx vitest run     → exit 0 · Test Files 58 passed | 1 skipped (59)
                              Tests 786 passed | 1 skipped (787)
npm run build      → exit 0 · ✓ Compiled successfully in 3.6s
                              ✓ Generating static pages (9/9)
```

Focused auth scope: `src/lib/auth` + `auth-ready` + `clerk-identity-boundary` →
**10 files, 135 tests, all passing.** The single skipped test remains the pre-existing
`src/lib/ai/__tests__/live-inference.smoke.test.ts`.

Browser re-verification after restart (`node PID 96034`, HTTP 200):

- Home: renders ("Your kitchen, understood.", recipe cards, nav).
- Profile: renders guest state ("Hey Phase31 Tester", `Sign in or create an account`).
- `/privacy`: HTTP 200, policy content, no app nav.
- Guest cooking: intact; `/api/analyze-ingredients` still 401 unauthenticated.
- Sign-out: verified earlier in this run (§3.5).
- `.next` was not deleted manually; the build regenerated it as normal.

---

## 11. Were any source files modified?

**No.** This phase changed no file under `src/`, no configuration, no lockfile, no
dependency, no migration. The only write is this report.

Pre-existing uncommitted work was left exactly as found (26 tracked-modified, 55 untracked,
9 deleted at preflight). Nothing was committed, pushed, deployed, reset, stashed or cleaned.

External state created (development only, disclosed): one Clerk development-instance user,
`ruchi.phase31+clerk_test@example.com`, with a random password that was never displayed or
recorded. It can be deleted from the Clerk dashboard at any time.

---

## 12. Recommendation for Phase 3.2

**NOT READY.**

The identity *model* is validated and safe: subject never becomes the id, ids are UUIDs,
sign-out is clean, local data survives, guests are unaffected, and the identity endpoint's
401/403/no-store boundary behaves exactly as designed. That is the part Phase 3.2 must build
on, and it holds.

What blocks starting the Neon identity mapping and cloud persistence:

1. New-user sign-up cannot complete on this instance (password required vs passwordless
   product). Until that is resolved, there is no way to create the accounts the Neon mapping
   is meant to resolve, and no way to observe the `"linked"` path.
2. The identity-claim integration itself has never returned a real RUCHI UUID in a live
   session — only `"new"`. Phase 3.2 would be building on an unproven link.
3. There is no explicit "Clerk enabled" gate, so the current safety of normal users depends
   on deployment configuration rather than code.

Suggested order once approved: (a) decide and apply the Clerk sign-up configuration (or add
the missing `AuthCard` branch), (b) re-run G1b and a `"linked"` claim against a real existing
RUCHI account, (c) then start Phase 3.2.

**No fix was applied and none should be applied without explicit approval.** In particular,
do not weaken any auth check, and do not change the Clerk dashboard or instance settings as
part of a follow-up without sign-off.
