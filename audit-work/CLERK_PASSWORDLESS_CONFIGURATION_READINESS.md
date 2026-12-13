# RUCHI — Clerk Passwordless Configuration Readiness

**Scope:** inspection and recommendation only. Nothing in the Clerk Dashboard, the
instance configuration, Google OAuth, redirect URLs or production settings was
changed in producing this document.

**Date:** 9 November 2026
**Instance:** RUCHI Clerk **Development** instance (`noted-porpoise-7623.clerk.accounts.dev`),
`auth_config.test_mode = true`
**Method:** read-only `GET /v1/environment` against the instance's Frontend API
(public configuration, the same payload the browser SDK loads) plus the
end-to-end observations already recorded in
`audit-work/PHASE_3_1_CLERK_END_TO_END_VALIDATION.md`.

---

## 1. Current observed Development settings

Read directly from the instance's public environment payload. No values of keys,
secrets or tokens are reproduced here.

| Setting | Observed |
|---|---|
| Sign-up mode | `public` (open registration), captcha disabled |
| Email address | **enabled**, **required**, verification `email_code` |
| Password | **enabled**, **required** ← blocker |
| Username | disabled |
| Phone number | disabled |
| First / last name | enabled, not required |
| Google OAuth (`oauth_google`) | enabled, authenticatable |
| Allowlist / blocklist | both disabled |
| Test mode | on (development instance) |

Derived sign-up requirement set (observed at runtime in the earlier validation):

```
status:   "missing_requirements"
required: ["email_address", "password"]
missing:  ["password"]
```

---

## 2. Which setting prevents passwordless registration

**`attributes.password.required = true`** (with `attributes.password.enabled = true`).

RUCHI's sign-up is deliberately passwordless: `AuthCard` collects an email
address, asks Clerk to send an email code, verifies it, and never collects,
stores or transports a password ("no password to store, reset or migrate"). Clerk
therefore reports the pending sign-up as `missing_requirements` with
`missing: ["password"]`, and the transfer to a sign-in attempt cannot complete —
this is the G1b failure in the Phase 3.1 validation report. The UI surface for
that state is now the explicit `sign-up-incomplete` message rather than a generic
error, but the account is still not created.

Email-code authentication itself is **not** the problem: email address is
enabled and verified with `email_code`, and existing-account email-code sign-in
already passes (G1a). Every other sign-up attribute (username, phone, name) is
already optional.

---

## 3. Exact Clerk Dashboard navigation path (verified)

Verified against Clerk's configuration documentation
(<https://clerk.com/docs/guides/configure/auth-strategies/sign-up-sign-in-options> and
<https://clerk.com/docs/guides/development/custom-flows/authentication/email-sms-otp>),
which both describe this page as the place to configure it:

1. Open the Clerk Dashboard for the **development** application.
2. **User & authentication** — `https://dashboard.clerk.com/~/user-authentication/user-and-authentication`
3. Select the **Email** tab.
4. In the **Password** section of that tab, turn Password **off** for sign-up
   (the docs' instruction is literally: "Ensure **Password** is disabled, as you
   want to use email OTP and not password authentication").
5. Save.

### Verified alternative (also a configuration change — not used here)

Clerk documents a CLI path for the same settings: `npx clerk@latest config schema`
lists the keys (`auth_email`, `auth_password`, …) and `npx clerk@latest config patch`
applies them. This was **not** run: it would download a package and modify the
instance, both outside this task's permissions.

### What I could not verify without touching the instance

The 2026 Dashboard may expose the password strategy as two checkboxes
("Sign-up with password" / "Sign-in with password") or as a single Password
toggle plus a "Require password" switch. The underlying configuration the
instance reports is a single pair — `auth_password.enabled` and
`auth_password.required` — so either control surface reaches the same state. If
the UI shows only a **Require password** switch, turning that off
(`required = false`) is sufficient for passwordless sign-up, because a
*required* attribute is what appears in `missing_requirements`; turning the whole
strategy off additionally removes password from the card/Account Portal, which
matches RUCHI's product posture better.

---

## 4. Exact proposed setting change

**Disable the Password strategy on the Development instance** so
`auth_password` becomes `{ enabled: false, required: false }`.

- Preferred: turn Password off entirely (RUCHI never collects one).
- Minimum: set `auth_password.required = false` (keeps password available for
  users who already have one, but new sign-ups are not blocked by it).

Nothing else changes: email address stays required, verification stays
`email_code`, sign-up stays public, captcha stays off, Google OAuth stays
enabled and authenticatable, name fields stay optional, no redirect URLs change,
no production instance is touched.

---

## 5. Expected impact on existing-account sign-in

None of RUCHI's paths break, and per Clerk's own documentation the change is
**forward-only**:

> "Disabling **Password** will only affect new users. Existing users will still
> be able to sign in with their existing password."

RUCHI's UI does not offer password sign-in at all; it uses email code, which
remains enabled and already passes for existing accounts (Phase 3.1 G1a). The
two development fixture accounts keep working exactly as they do today. Google
sign-in is unaffected.

---

## 6. Expected impact on new-user sign-up

The intended flow becomes reachable:

`email address → "Email me a code" → 6-digit code → session`

Clerk no longer adds a password to `required`, the pending sign-up reaches
`complete`, `signUpAttempt.createdSessionId` is produced, and RUCHI's existing
identity bridge maps the Clerk subject to its provisional local UUID (unchanged;
`Clerk subject` still never becomes `AccountUser.id`). No client code change is
needed for this — the failure is configuration-side only.

---

## 7. Security and compatibility considerations

- **Authentication strength:** email OTP remains the single factor. Disabling an
  unused password strategy does not weaken anything RUCHI relies on; it removes a
  credential nobody is asked to create. Server-side session verification, the
  identity bridge and account ownership are untouched.
- **No credential migration:** no existing password is deleted by this change and
  no account loses an identifier.
- **Instance hygiene:** leaving a *required* strategy that the product never
  collects is itself the security-adjacent defect — it makes sign-up fail
  rather than fail open, but it also means the instance's configuration no
  longer describes the product.
- **Development vs production:** this recommendation is for the Development
  instance only. The production instance does not exist in this project's scope
  yet; if/when it does, the same reconciliation must be reviewed separately.
- **Google OAuth:** must not be touched, and is not part of this change.
- **Scope note:** Clerk Dashboard settings on paid features (passkeys, MFA) are
  irrelevant here; the instance has none enabled.

---

## 8. Statement of no modification

**No Clerk Dashboard setting, instance configuration, OAuth configuration,
redirect URL or production setting was changed.** The instance was inspected
read-only via its public environment payload and the state above is what it
reported at the time of inspection. No Save / Apply / Publish action was taken,
no CLI configuration patch was applied, and no sign-up was attempted with a real
address in this task.

---

## 9. Approval required

Proceeding requires explicit approval of exactly one change:

> On the Clerk **Development** instance, in **User & authentication → Email →
> Password**, disable the Password strategy (preferred), or at minimum turn off
> **Require password**, then save.

After that change lands, the passwordless path should be re-validated end to end
(new address → code → session → local UUID bridge) before any further
authentication work. Until it lands, new-user sign-up remains impossible by
configuration, and RUCHI's gate keeps accounts switched off by default
regardless.

---

## 10. APPROVED AND APPLIED — change log (9 Nov 2026)

The owner approved the change above. It was applied in the Clerk Dashboard (one
setting, Development instance only) and verified against the instance's public
environment payload.

**What was changed**

| | Setting | Where | Action |
|---|---|---|---|
| ✅ | `attributes.password.required` — "Sign-up with password" | User & authentication → **Password** tab | turned **off**, then **Save** |
| — | `attributes.password.enabled` — "Add password to account" | same tab | left **on** (password remains an optional strategy for existing users) |
| — | Email settings | Email tab | untouched |
| — | Google OAuth | SSO connections | untouched |
| — | Anything else | — | untouched |

Path correction: in this dashboard version the strategy switch lives under the
**Password** tab of User & authentication, not nested inside the Email tab as
§2 originally described. The effect is the same field (`attributes.password.required`).

**Post-change instance state (read-only environment payload, 200):**

```
password     : { enabled: true,  required: false, first_factors: [], verify_at_sign_up: false }
email_address: { enabled: true,  required: true,  first_factors: ["email_code"], verify_at_sign_up: true }
oauth_google : { enabled: true,  authenticatable: true }
username     : { enabled: false }   phone_number: { enabled: false }
```

`password.required` moved `true → false`; nothing else moved.

---

## 11. End-to-end passwordless validation (after the change)

Run against the local dev server with `NEXT_PUBLIC_CLERK_ENABLED=true` and the
development key — i.e. the real Clerk Development instance, real SDK, real
network calls.

| Step | Result |
|---|---|
| Guest Profile → "Sign in or create an account" | Passwordless card: email field, "Email me a code", "Continue with Google", no password input |
| New address `ruchi.validation+clerk_test@example.com` → "Email me a code" | Reached the code-entry step. **The old `missing_requirements: ["password"]` failure did not recur.** |
| Code `424242` (Clerk test-mode OTP) → "Verify and continue" | User created: `user_3Lsc6zEAIBWbtTukuM5K5R2VQZH`; session `active` |
| Account shape | `passwordEnabled: false`, no factors, email `verified` — a genuinely passwordless account |
| Profile UI | "Hey ruchi.validation+clerk_test", email shown, "Signed in", Back up now / Sign out / Delete account |
| `POST /api/auth/identity` | `200 {"status":"new"}` (server has no RUCHI account yet — Neon mapping is Phase 3.2) |
| Local UUID bridge | `localOwner = b23d117a-1f83-4795-9612-738be5ba4fde`, **≠** Clerk subject; provisional map holds `clerk_subject → RUCHI UUID` |
| Session across reload | Survives: `Clerk.loaded`, same `user.id`, session `active` |
| Sign out | `Clerk.user = null`; `localOwner → anon:b23d117a…`; local data kept, not deleted |
| Second sign-in, same address, guest name "Return Tester" | Code flow again, same `user.id`, localOwner back to the provisional UUID, **guest name preserved** |
| Unauthenticated `POST /api/analyze-ingredients` (with Clerk on) | `401 {"error":"Sign in to analyze ingredients.","code":"unauthorized"}` |
| Unauthenticated `POST /api/auth/identity` (with Clerk on) | `401 {"status":"unauthorized"}` |

### Behaviour worth flagging

**A first-ever sign-in from a pure guest device neutralises that device's guest
data.** With `localOwner = null`, `handleSignedIn` treats the new account as a
cross-owner boundary and resets name / prefs / inventory / history
(`src/lib/store/index.ts`, the `!ownsLocal` branch). Observed in this run: the
guest's name "Phase31 Tester" and egg inventory were gone after the first
verification. A sign-out → sign-in cycle does *not* do this, because sign-out
re-owns the data as `anon:<uuid>` and `ownsLocalData` recognises it.

This is existing Phase 3.1 boundary design, not a regression from the gate, and
it is precisely the case the documented `remapLocalOwner()` hook exists for. It
needs an explicit product decision before Phase 3.2: adopt guest data into the
new account, or keep the current wipe and warn the user.

### Housekeeping

The test-mode user `ruchi.validation+clerk_test@example.com` remains in the
Development instance (harmless, test data); it was not deleted because deletion
was not requested. The local dev server was returned to its default Clerk-off
state afterwards.
