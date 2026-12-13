# RUCHI — Phase 3.1: Guest → First-Account Data Adoption — Implementation Report

**Date:** 9 Nov 2026 · **Scope:** approved Option A (preserve guest-owned local
data on first account creation) · **Mode:** investigation first, then the
smallest change that the evidence supported.

---

## 1. Original root cause

**The reported reset does not occur for a genuine guest on the current source.**
`handleSignedIn` only neutralises local data when `ownsLocalData(localOwner,
user.id)` is `false`, and that function returns `true` for `localOwner === null`
(`src/lib/auth/identity.ts:77`). A device that has never been signed in
therefore keeps its name, pantry, preferences and history when the first account
is created.

The 9 Nov data loss in the Clerk passwordless validation was caused by a
**stale owner label from a different Clerk subject on the same browser origin**,
not by a null-owner guest. That session's `ruchi.clerk.provisional.v1` held two
subjects (`user_3LsUe5XzbWVyIVQXHLOvQbIjspT` → `bdb62614-…`, `user_3Lsc6zEA…` →
`b23d117a-…`). After the first session ended the store was labelled
`anon:bdb62614-…`; the guest-era data created afterwards belonged to that label;
the second subject resolved to a different RUCHI UUID, so the cross-owner branch
correctly ran.

Evidence for the correction, browser, real Clerk Development instance, this
phase:

```
guest  : localOwner=null,  name="Adoption Tester", diet=non-vegetarian, pantry=[egg, tomato]
sign-up: user_3LseMd9O6mfCHfGsITCTcl7s5cf
after  : localOwner=494ad308-… (provisional UUID), name=Adoption Tester,
         diet=non-vegetarian, pantry=[egg, tomato]
```

Full analysis: `audit-work/GUEST_TO_ACCOUNT_ADOPTION_INVESTIGATION.md`.

## 2. Ownership architecture findings

- `localOwner` is the single ownership marker; persisted with the store; written
  only by `handleSignedIn`, `signOut`, `applyAuthUser(null)` and
  `resetAfterAccountDeletion`.
- `ownsLocalData` = `null | <own id> | anon:<own id>`; only a non-matching label
  triggers neutralisation.
- `anon:<id>` re-owns a signed-out device so a later sign-in by the same account
  keeps its data.
- `remapLocalOwner()` is a **no-op stub** (`return { from, to }`), unused in
  `src/`, and cannot be used for adoption.
- Provisional ids are stable per subject per device; the Clerk subject is never
  the RUCHI id (`accountUserFromIdentity` throws otherwise).
- With Clerk owning identity, `isCloudDataEnabled()` is false: no cloud read or
  write happens at sign-in, so adoption is purely local.

## 3. Adoption algorithm (as it stands)

```
ownsLocalData(localOwner, user.id)
  true  → keep every owner-scoped field, set localOwner = user.id   ← guest adoption
  false → single atomic set(): account = user, localOwner = user.id,
          name "", DEFAULT_PREFS, inventory [], history [],
          nudges {}, notification prefs {}, attention/paused null   ← cross-owner
```

Both paths are one synchronous `set()`, hence one persisted snapshot.

## 4. Exact files changed

| File | Change |
|---|---|
| `src/lib/store/__tests__/guest-to-account-adoption.test.ts` | **new** — 16 tests pinning the adoption boundary, isolation, idempotency, persistence atomicity and identity rules |
| `audit-work/GUEST_TO_ACCOUNT_ADOPTION_INVESTIGATION.md` | **new** — investigation (10 required sections) |
| `audit-work/GUEST_TO_ACCOUNT_ADOPTION_IMPLEMENTATION_REPORT.md` | **new** — this report |

**No application source file was modified.** No store field, schema, gate,
middleware, route or UI was touched.

## 5. Data fields adopted

For a genuine guest (`localOwner === null`): `name`, `prefs` (diet, allergies,
fitness goal, skill, servings, budget, cuisines, equipment), `inventory`
(pantry), `history`, `lastCookedAt`, plus `nudges` / `lastNudges` /
`notificationChannels` / `notificationTypePrefs` / `attention` /
`pausedCooking`, which the adopt path never resets.

## 6. Data fields intentionally excluded

- Anything owned by a non-matching label — never transferred.
- `ruchi.clerk.provisional.v1` (device↔subject id cache) — not user content.
- `account`, `authReady`, `authError`, `cloud*`, `cookingSessionToken` — never
  persisted, so never adopted.
- Clerk subjects, cookies, tokens, session material — never read or copied.
- Server/cloud rows — no read or write occurs during adoption.
- **No new fields were invented.** The brief's "locally saved recipes" and
  separate "cooking progress" rows have no counterpart in the store; `history`
  is the only progress record. They are reported as not applicable rather than
  fabricated.

## 7. Isolation guarantees

| Scenario | Expected | Result |
|---|---|---|
| A · guest → new account | guest data adopted by that account | **PASS** (store test + browser) |
| B · account A signs in again | A's device data intact | **PASS** |
| C · A signs out, B signs in | A's data not transferred to B | **PASS** — B gets defaults, own owner id |
| D · ownership ambiguous / other owner | no merge | **PARTIAL** — current code neutralises rather than preserving a separate conflict copy (see §12) |
| E · repeated sign-in | no duplicate adoption | **PASS** — second snapshot byte-identical |
| F · sign-out after adoption | data kept, labelled `anon:<id>` | **PASS** |

## 8. Recovery and idempotency design

- Adoption is a single synchronous state transaction → the persisted snapshot
  is always either "guest data, no owner" or "guest data, owner = UUID". There
  is no intermediate state to observe, so a reload mid-transition re-runs the
  same decision.
- Idempotent by construction: after adoption `localOwner === user.id`, so the
  next sign-in takes the same-owner branch; nothing is appended or re-created.
- Persistence failure (quota / private mode) throws from the persist middleware
  after the in-memory set. The durable snapshot still holds the complete guest
  state, so a reload re-adopts instead of starting from an emptied device.
  Covered by test ("cannot delete data when the persistence write fails").

## 9. Test scenarios and results

`src/lib/store/__tests__/guest-to-account-adoption.test.ts` — drives the real
`applyClerkSession → applyAuthUser → handleSignedIn` path with Clerk owning
identity and the cloud layer mocked.

| # | Scenario | Result |
|---|---|---|
| 1 | genuine guest → first account (ownership + all data) | PASS |
| 2 | guest pantry preserved | PASS |
| 3 | guest name preserved | PASS |
| 4 | dietary preferences preserved | PASS |
| 5 | cooking history preserved; no invented saved-recipes atom | PASS |
| 6 | adoption persisted as one snapshot (reload reads data + owner together) | PASS |
| 7 | no cloud read/write during adoption | PASS |
| 8 | account A returns and keeps its data | PASS |
| 9 | repeated sign-in does not duplicate or re-apply | PASS |
| 10 | sign-out after adoption → `anon:<id>`, data kept, re-sign-in preserved | PASS |
| 11 | A → B: B receives none of A's data, gets defaults | PASS |
| 12 | guest data under a previous different owner label is not adopted | PASS |
| 13 | legacy non-UUID owner label is not adopted | PASS |
| 14 | persistence failure cannot delete data; retry completes adoption | PASS |
| 15 | Clerk subject never becomes the RUCHI id | PASS |
| 16 | `accountUserFromIdentity` refuses a subject-shaped id | PASS |

## 10. Browser verification

Real Clerk **Development** instance, opt-in server on `http://127.0.0.1:3101`
(fresh origin, so a genuinely unowned device), test-mode code `424242`:

| Step | Result |
|---|---|
| Sign out of any prior session, clear store → `localOwner: null` | PASS |
| Add pantry (Eggs, Tomato), name "Adoption Tester", diet Non-veg, as guest | PASS |
| Record guest snapshot | PASS — owner `null` |
| Register `ruchi.adoption+clerk_test@example.com` via email code | PASS — user `user_3LseMd9O6mfCHfGsITCTcl7s5cf` |
| Data after sign-up | PASS — name, diet, `[egg, tomato]` all intact; owner `494ad308-…` (≠ subject) |
| Reload | PASS — same data, same owner |
| Sign out | PASS — `anon:494ad308-…`, data intact |
| Sign back in (same address) | PASS — owner restored, data intact, no duplicates |
| Sign out, sign in as a different account (`ruchi.validation+clerk_test@…`) | PASS — B sees defaults, owner `2e8e4037-…`; A's data not transferred |

One environment note: Clerk's session cookie ignores the port, so a second
localhost origin initially inherited an existing session. That is also the most
likely cause of the contamination in the earlier validation run; the guest
snapshot above was taken only after a verified signed-out state with
`localOwner === null`.

## 11. TypeScript, test and build results

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | **PASS** (exit 0) |
| Full suite | `npx vitest run` | **PASS** — 60 files passed / 1 skipped, 818 tests passed / 1 skipped (802 + 16 new) |
| Production build | `npm run build` | **PASS** (exit 0) |
| Default Clerk-off behaviour | `GET /` 200, identity `503 {"status":"unavailable"}`, unauthenticated scan `401` | **PASS** |

Guest Home, guest Profile, guest cooking and the pantry UI were exercised in the
browser during setup; signed-in Profile, sign-out and second-account sign-in
were exercised during validation.

## 12. Remaining limitations

1. **No conflict state for ambiguous ownership (brief Scenario D).** When the
   device's label belongs to a *different* owner, the data is neutralised. A
   true "preserve it separately and surface a conflict" state needs per-owner
   partitions of `ruchi.store.v1` (a persistence migration and an ownership-model
   change), which the brief's §13 classifies as a stop condition. Not attempted.
2. **A previous account's data is not kept for that account after another
   account signs in** — it is deleted rather than parked. Same partition
   requirement.
3. **The bridge discards the identity resolution status**, so the store cannot
   distinguish "brand-new identity" (`created`) from "existing account with a
   verified email" (`linked`, which can happen on a borrowed device) before
   keeping a null-owner device's guest data. Enforcing `created` needs the
   conflict UI from (1); forcing it without one would stop adopting genuine
   guests whenever the lookup is unavailable. Reported for a product decision.
4. **A failing `localStorage` write surfaces as a thrown error** from the persist
   middleware during sign-in. Data is not lost (durable snapshot unchanged) but
   the exception is not swallowed by the bridge.
5. Adoption is device-local only: nothing is uploaded, because cloud data is
   disabled while Clerk owns identity.

## 13. Recommendation on readiness for Phase 3.2

**Ready to proceed with 3.2 on the identity/data layer; the ownership question in
(1)–(3) should be decided in the same design review, not deferred silently.**

- Adoption for the approved Option A case **PASS**es in unit tests and in the
  real browser, with account isolation proven in both directions.
- `remapLocalOwner()` is still a no-op stub and remains the correct single place
  to perform the one-time `provisional id → canonical id` local owner move 3.2
  introduces. No change was made to it, because 3.2 owns the canonical id.
- Before 3.2 ships, decide: (a) per-owner local partitions (fixes limitations
  1–3), or (b) documented, explicit data loss on cross-owner sign-in with a user
  warning. Option (a) is the only one that matches the brief's "no silent data
  deletion" requirement.

**Phase 3.2 was not started. Nothing was committed, pushed or deployed.**
