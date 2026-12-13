# RUCHI — Clerk Explicit Feature Gate: Implementation Report

**Date:** 9 November 2026
**Scope:** (A) inspect the Clerk Development configuration read-only, (B) implement an
explicit, default-disabled application-level Clerk gate, (C) validate, (D) report.
**Result:** gate implemented and verified in both states; **no Clerk Dashboard or
instance setting was changed**; new-user passwordless sign-up still requires the
single Dashboard change described in §2.

Companion document: `audit-work/CLERK_PASSWORDLESS_CONFIGURATION_READINESS.md` (Part A).

---

## 1. Clerk Development configuration findings

Read read-only from the instance's public environment payload
(`GET /v1/environment` on the Frontend API) — the same configuration the browser
SDK loads. No keys, secrets or tokens are reproduced.

| Setting | Observed |
|---|---|
| Sign-up mode | `public`, captcha disabled |
| Email address | enabled, **required**, verification `email_code` |
| Password | **enabled**, **required** ← the blocker |
| Username / phone | disabled |
| First / last name | enabled, optional |
| Google OAuth | enabled, authenticatable |
| Allowlist / blocklist | off |
| Test mode | on (Development instance) |

Runtime consequence (already captured in `PHASE_3_1_CLERK_END_TO_END_VALIDATION.md`):
a new address ends at `status: "missing_requirements"`,
`required: ["email_address", "password"]`, `missing: ["password"]`. RUCHI is
deliberately passwordless, so it never supplies that field.

Answers to the six questions in A1: (1) email address authentication — yes;
(2) email verification codes — yes, `email_code`; (3) password required — **yes,
this is the blocker**; (4) passwordless email-code sign-up supported by the
current configuration — no, because a required password is appended to
`missing_requirements`; (5) sign-in and sign-up strategies compatible — yes,
both use `email_code` (existing-account code sign-in passes, G1a); (6) other
required sign-up fields that could block passwordless registration — none
(username and phone disabled, name optional).

---

## 2. Exact Dashboard change proposed

**Clerk Dashboard → User & authentication
(`dashboard.clerk.com/~/user-authentication/user-and-authentication`) → Email tab →
Password section → turn Password off** (the docs' instruction is literally "Ensure
**Password** is disabled"), then Save. Preferred outcome:
`auth_password = { enabled: false, required: false }`.
Minimum acceptable outcome if the UI only offers a require switch:
`auth_password.required = false`.

Path verified against Clerk documentation
(<https://clerk.com/docs/guides/configure/auth-strategies/sign-up-sign-in-options>,
<https://clerk.com/docs/guides/development/custom-flows/authentication/email-sms-otp>).
Full impact analysis in the readiness document §5–§7.

**Status: APPLIED 9 Nov 2026 after the owner's explicit approval** — see §14.
In this dashboard version the switch is under User & authentication → **Password**
tab, carrying `attributes.password.required`; it was turned off and saved. The
optional "Add password to account" toggle was left on.

---

## 3. Confirmation that no Dashboard changes were made *during Parts A–C*

*(Superseded later, with approval: see §14. The statements below describe the
implementation and gate-validation phase, which ran before the change was
approved.)*

No Clerk Dashboard setting was opened for editing, saved, applied or published.
No instance configuration patch (`npx clerk@latest config patch`), no OAuth
change, no redirect-URL change, no production-instance change. Inspection was a
read-only `GET` of public configuration plus the already-recorded end-to-end
observations. No real-address sign-up was attempted in this task.

---

## 4. Feature-gate design

Three layers, smallest first:

1. **`isClerkEnabled()`** (`src/lib/auth/clerk-config.ts`) — the decision. Enabled
   requires **all** of:
   - a valid publishable key (`pk_test_…`/`pk_live_…`, existing validation);
   - that key is a **development** key (`isDevelopmentClerkKey()` → `pk_test_…`),
     so a copied production key can never switch accounts on;
   - an explicit `NEXT_PUBLIC_CLERK_ENABLED` of exactly `true` or `1`
     (absent / `false` / `0` / `yes` / empty / whitespace ⇒ disabled);
   - a **non-production** `NODE_ENV`. `next build` inlines
     `NODE_ENV=production`, so a production bundle is disabled even when every
     local development variable is present.
   Default state is therefore disabled, and no key alone can enable anything.
   There is no runtime switch of any kind: no query parameter, no URL flag, no
   localStorage key, no console hook.

2. **`ClerkShell`** (`src/components/auth/ClerkShell.ts`, new) — the mounting
   boundary. `layout.tsx` no longer contains any gate logic; it renders
   `<ClerkShell>{children}</ClerkShell>`. Inside, `isClerkEnabled() && key` decides
   between `<SafeArea>{children}</SafeArea>` (guest shell, no provider, no bridge)
   and `<ClerkProvider …><SafeArea><ClerkSessionBridge/>{children}</SafeArea></ClerkProvider>`.
   It is a server component, so SSR and hydration always agree.

3. **Consumer checks** — `middleware.ts`, `sso-callback/page.tsx`,
   `lib/auth/{api-auth,server-session,identity-resolver,account}.ts`,
   `lib/store/index.ts` and `AuthCard` all ask `isClerkEnabled()` (previously
   `isClerkAccountsEnabled`), and `isCloudDataEnabled()` remains its inverse, so
   with Clerk off the app keeps its exact pre-Clerk, Supabase-authorized posture.

Design notes:
- `ClerkShell` is written with `createElement` instead of JSX, deliberately: the
  test suite runs the app's `jsx: "preserve"` tsconfig and cannot parse `.tsx`,
  and an untested mounting boundary is precisely what this task had to avoid.
  A file-scoped `react/no-children-prop` disable explains why `children` is
  passed in the props object (Clerk types it as required).
- No identity mapping, no session verification and no account ownership changed.
  The Clerk subject → provisional UUID bridge is untouched.
- AuthCard's provider-free wrapper still guards the Clerk-hook component, so the
  guest UI renders even if Clerk is off.

---

## 5. Environment variables and safe example configuration

| Variable | Where | Meaning |
|---|---|---|
| `NEXT_PUBLIC_CLERK_ENABLED` | public | `true` or `1` opts in; anything else (including unset) is off |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | public | `pk_test_…` only for the Development path; `pk_live_…` never enables |
| `CLERK_SECRET_KEY` | **server only** | never referenced by client code (`clerk-config.ts` reads only `NEXT_PUBLIC_*`) |
| `NEXT_PUBLIC_CLERK_PROXY_URL` | public, optional | must be absolute; a relative value is ignored (known Workers SSR crash) |

Safe example (also reflected in `.env.example`, commented out):

```dotenv
# Local validation only — never set the opt-in on a user-facing deployment.
# NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_your_key_here
# CLERK_SECRET_KEY=sk_test_your_key_here
# NEXT_PUBLIC_CLERK_ENABLED=true
```

Default local state is all three unset ⇒ Clerk disabled. No secret value was
printed, logged or inspected in this task.

---

## 6. Exact files changed

New:
- `src/components/auth/ClerkShell.ts`
- `src/components/auth/__tests__/clerk-shell.test.ts`
- `audit-work/CLERK_PASSWORDLESS_CONFIGURATION_READINESS.md`
- `audit-work/CLERK_FEATURE_GATE_IMPLEMENTATION_REPORT.md` (this file)

Modified:
- `src/app/layout.tsx` — provider gating removed; renders `<ClerkShell>`.
- `src/lib/auth/clerk-config.ts` — `isDevelopmentClerkKey()` added; `isClerkEnabled()`
  rewritten to require development key + explicit flag + non-production build;
  `isCloudDataEnabled()` documented as its inverse.
- `src/lib/auth/__tests__/clerk-config.test.ts` — renamed suite, production and
  live-key cases added.
- `src/components/AuthCard.tsx`, `src/middleware.ts`, `src/app/sso-callback/page.tsx`,
  `src/lib/auth/api-auth.ts`, `src/lib/auth/server-session.ts`,
  `src/lib/auth/identity-resolver.ts`, `src/lib/auth/account.ts`,
  `src/lib/store/index.ts` — consume `isClerkEnabled()`.
- `src/lib/auth/__tests__/{identity-resolver,server-session}.test.ts`,
  `src/lib/store/__tests__/clerk-identity-boundary.test.ts` — updated to the new
  names.
- `.env.example` — documents `NEXT_PUBLIC_CLERK_ENABLED=true` with the local-only
  warning.

No dependency was installed or upgraded; no file outside the above was touched;
no Git command modified the tree (no commit, no push, no reset/stash/clean).

---

## 7. Tests added

`src/components/auth/__tests__/clerk-shell.test.ts` (7 tests) — renders the real
mounting boundary with the provider, shell and bridge stubbed, and asserts on the
markup:
1. nothing configured → no provider, no bridge, guest shell + children render;
2. publishable key present, flag absent → **no provider** (key alone never mounts);
3. non-true flag values (`false`, `0`, `yes`, empty, whitespace) → no provider;
4. key + `true` + development `NODE_ENV` → provider **and** bridge mounted;
5. `NODE_ENV=production` with everything valid → no provider;
6. live key (`pk_live_…`) + flag → no provider;
7. malformed key + flag → no provider (warns, never mounts).

`src/lib/auth/__tests__/clerk-config.test.ts` (extended) — added live-key
rejection, production-build rejection and the fully-satisfied development case;
existing cases cover absent/false/invalid/missing-key, and `isCloudDataEnabled()`
inversion.

Guest experience under the disabled gate is covered by the same boundary test
(children and shell render) plus the existing store/auth suites.

---

## 8. Test results

- Targeted: `npx vitest run src/components/auth src/lib/auth` → **9 files, 122 tests passed**.
- Full suite: `npx vitest run` → **59 files passed, 1 skipped; 802 tests passed, 1 skipped**
  (the skip is the pre-existing `live-inference.smoke.test.ts`).

---

## 9. TypeScript

`npx tsc --noEmit` → **exit 0**.

---

## 10. Production build

`npm run build` → **exit 0** (compiled successfully; lint + type validation passed;
`/` , `/privacy`, `/sso-callback`, `/_not-found` prerendered, API routes dynamic).
Immediately after the build, a case-insensitive grep for `clerk` in the
prerendered production HTML returned **0** matches for both
`.next/server/app/index.html` and `.next/server/app/privacy.html` — the production
bundle stays Clerk-off even with the development key present in `.env.local`.
(`ClerkShell` imports the provider statically, so the module is present in the
client bundle; it is simply never rendered and Clerk's browser SDK is never
loaded.)

---

## 11. Browser verification results

Two server runs on `http://127.0.0.1:3100` (nothing but the env flag differs).

**Default state (no `NEXT_PUBLIC_CLERK_ENABLED`):**
- `/`, `/privacy` → 200; `/api/analyze-ingredients` unauthenticated → **401**
  `{"error":"Sign in to analyze ingredients.","code":"unauthorized"}` (auth
  requirement intact).
- Guest Home rendered fully (pantry chips, filters, recipe rails, hero).
- Guest Profile rendered: local name `Phase31 Tester` intact, guest preferences,
  "Sign in or create an account" CTA, no account/session created.
- Guest cooking worked: recipe detail → **Start cooking** → step 1 of 5 with timer,
  "look for" cue and swaps.
- No ClerkProvider: `curl` of `/` and `/privacy` contained **0** Clerk script
  references; in-page `typeof window.Clerk === "undefined"`, no Clerk script
  tags, no `data-clerk-publishable-key`.
- `POST /api/auth/identity` → 503 `{"status":"unavailable"}` (Clerk off).

**Explicit opt-in (`NEXT_PUBLIC_CLERK_ENABLED=true`):**
- `/` → 200, exactly one Clerk script reference in HTML; `typeof window.Clerk === "object"`,
  publishable-key data attribute present ⇒ provider mounted.
- Profile → "Sign in or create an account" opened the passwordless AuthCard
  ("Email / Email me a code", "Continue with Google", "We'll email you a one-time
  code. No password to remember.") — no "accounts unavailable" note.
- `POST /api/auth/identity` → **401** `{"status":"unauthorized"}` (Clerk session
  authority live, no session) instead of the disabled-state 503.
- Scan endpoint still 401 unauthenticated in both states.

Not performed (per instructions): no real email sign-up, no code entry, no OAuth
completion. `next build` cannot be inspected as a live server (it rewrites
`.next`), so production behaviour was verified from the built HTML, not in a browser.

---

## 12. Remaining blockers

1. **Passwordless sign-up is still impossible until the Dashboard change in §2 is
   approved and applied.** No client code can fix it, and none was attempted —
   the earlier SDK workaround (attaching a random password) remains explicitly
   out of bounds.
2. **Production cannot enable Clerk by environment variable alone.** This is by
   design (requirement B2.6/B2.7); enabling it there needs a reviewed code change,
   not a local flag.
3. **Google OAuth completion** was blocked in the earlier validation pass and is
   unchanged here; it was out of scope for both parts.
4. **Neon identity mapping** remains unimplemented by instruction; with Clerk
   enabled the app degrades to local-only (`isCloudDataEnabled()` false).

---

## 13. Guest behaviour and local data preserved (default Clerk-off state)

Confirmed in the disabled state: guest Home, guest Profile and guest cooking all
work with no account and no fake session; the local store (`ruchi.store.v1`)
retained its name and pantry inventory across page loads; `POST /api/auth/identity`
still reports "unavailable"; the ingredient scan endpoint still returns 401
unauthenticated; and no account data was migrated, created or deleted. With
Clerk opted in, the existing identity bridge and provisional-UUID behaviour are
untouched, and the Clerk subject still never becomes `AccountUser.id`.

---

## 14. Addendum — Dashboard change applied and re-validated (9 Nov 2026)

The owner approved the single setting in §2 and it was applied in the Clerk
Dashboard, on the **Development** instance only.

**Change:** User & authentication → **Password** tab → *"Sign-up with password"*
(`attributes.password.required`) turned **off** → **Save**. The sibling
*"Add password to account"* (`attributes.password.enabled`) was deliberately left
on, so password remains a valid strategy for existing accounts. Email settings,
Google OAuth, username/phone, domains and everything else were not touched.

**Verified instance state afterwards** (read-only environment payload, HTTP 200):

```
password      : enabled true,  required false, first_factors [], verify_at_sign_up false
email_address : enabled true,  required true,  first_factors ["email_code"], verify_at_sign_up true
oauth_google  : enabled true,  authenticatable true
```

Only `password.required` changed.

**End-to-end passwordless sign-up, Development instance, real SDK:**

- New test address → "Email me a code" → code step reached (the previous
  `missing_requirements: ["password"]` failure is gone).
- Code `424242` → account created (`user_3Lsc6zEAIBWbtTukuM5K5R2VQZH`), session
  `active`, `passwordEnabled: false`, email verified.
- Profile shows the signed-in account; `POST /api/auth/identity` → `200
  {"status":"new"}`; `localOwner` is the provisional UUID, never the Clerk
  subject; session survives a reload.
- Sign out → `Clerk.user = null`, `localOwner` becomes `anon:<uuid>`, data kept.
- Second sign-in with the same address preserved the guest-era local name.
- Unauthenticated scan `401`; unauthenticated identity `401` while Clerk is on,
  `503` when the gate is off.

**New finding (pre-existing store design, not the gate):** the *first* sign-in
from a pure guest device (`localOwner = null`) resets guest name / prefs /
inventory / history, because `handleSignedIn` treats it as a cross-owner
boundary. Sign-out → sign-in preserves them (`anon:<id>` ownership). This is the
case `remapLocalOwner()` is reserved for and needs a product decision in Phase 3.2.

**Gate state unchanged and re-confirmed after the change:** with the flag absent,
the app serves 200 with no Clerk script and no `window.Clerk`, identity returns
`503 {"status":"unavailable"}`, and the scan endpoint stays `401` unauthenticated.

**Not disturbed:** no test files or source changed in this addendum phase; the
full suite (802 passed / 1 skipped) and `tsc --noEmit` results from §8–§9 remain
valid; the tree is uncommitted, as before. The test-mode Clerk user was left in
place (deletion not requested).
