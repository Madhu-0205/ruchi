# RUCHI — Guest → First-Account Data Adoption: Investigation

**Phase 3.1 · read-only investigation, 9 Nov 2026**
**Scope:** whether a genuine guest's local data is adopted by the first RUCHI
identity they create, and what the current ownership architecture actually does.
**No application code was changed to produce this document.**

---

## 0. Headline finding — the reported bug does not reproduce on the current source

The brief states that a first-time guest's data is reset by `handleSignedIn`.
**That is not what the current code does for a genuine guest.** Verified in the
browser on the real build (Clerk Development instance, email-code sign-up):

| Before sign-up (guest) | After sign-up |
|---|---|
| `localOwner: null` | `localOwner: "494ad308-532c-41ea-be17-b6e2438cee24"` (provisional RUCHI UUID) |
| `name: "Adoption Tester"` | `name: "Adoption Tester"` |
| `prefs.diet: "non-vegetarian"` | `prefs.diet: "non-vegetarian"` |
| `inventory: [egg, tomato]` | `inventory: [egg, tomato]` |

The Clerk subject was `user_3LseMd9O6mfCHfGsITCTcl7s5cf` — never used as the id.

**Why the earlier report was wrong:** it asserted that `ownsLocalData(null, id)`
is `false`. In the current source it is `true` (`src/lib/auth/identity.ts:77`):

```ts
return localOwner === null || localOwner === userId || localOwner === `anon:${userId}`;
```

`localOwner === null` is the "fresh device, nothing was ever owned here" clause,
so the cross-owner reset branch never runs for a genuine guest.

**What actually produced the data loss observed on 9 Nov** (during the Clerk
passwordless validation) was a *stale owner label from a different Clerk
identity* on the same browser origin, not a guest with a null owner. Evidence
from that session: `ruchi.clerk.provisional.v1` held **two** subjects
(`user_3LsUe5XzbWVyIVQXHLOvQbIjspT` → `bdb62614-…`, `user_3Lsc6zEA…` → `b23d117a-…`).
After the first subject's session ended, the store was labelled
`anon:bdb62614-…`; the guest-era name/pantry were created under that label; the
second subject resolved to a different UUID, so `ownsLocalData` correctly
returned `false` and the boundary neutralised the state. That is Scenario C
(isolation between two accounts), not a failure to adopt a guest.

This distinction matters: it is the difference between "fix adoption" (nothing
to fix) and "change who is allowed to keep data" (a product/privacy decision).

---

## 1. Current guest ownership lifecycle

`localOwner: string | null` in the Zustand store is the only ownership marker.
It is persisted inside `ruchi.store.v1` and written in exactly four places:

| Line (`src/lib/store/index.ts`) | Writer | Value |
|---|---|---|
| `:432` | `handleSignedIn`, owner-change branch | `user.id` |
| `:489` | `handleSignedIn`, same-owner branch | `user.id` |
| `:687` | `resetAfterAccountDeletion` | `null` |
| `:931` | `signOut` | `anon:<user.id>` (or `null` if no account) |
| `:948` | `applyAuthUser(null)` (session expiry) | `anon:<user.id>` |

Lifecycle:

```
fresh device        localOwner = null            ← genuine guest
  └─ sign in (first time)                        ownsLocalData(null) === true
       localOwner = <RUCHI UUID>                 data kept, ownership claimed
  └─ sign out                                    localOwner = anon:<RUCHI UUID>
       guest keeps cooking                       data kept, re-labelled
  └─ sign in as the same account                 ownsLocalData(anon:<id>) === true
       localOwner = <RUCHI UUID>                 data kept (no re-adoption needed)
  └─ sign in as a different account              ownsLocalData === false
       localOwner = <other UUID>                 owner-scoped state neutralised
  └─ account deleted                             localOwner = null + storage cleared
```

`null` therefore means precisely "no account has ever owned anything on this
device" — which is the condition the adoption policy asks for.

## 2. Provisional identity lifecycle

`src/lib/auth/provisional-identity.ts` keeps `clerk_subject → RUCHI UUID` in
`localStorage["ruchi.clerk.provisional.v1"]`, per device, per subject.

- `provisionalUserIdFor(subject)` mints a random v4 UUID once per subject per
  device and returns the same value on every later call (stable, not derived
  from the subject, so it can never be mistaken for a canonical id).
- `hasProvisionalUserId(subject)` reports presence.
- `remapLocalOwner(from, to)` is a **no-op stub**: it returns `{from, to}` and
  changes nothing. Its own comment says it is the Phase 3.2 hook and is
  "unused in 3.1 by design".
- The map is memory-only when storage is unavailable (Safari private mode), so
  a blocked-storage device mints a new id per page load. Nothing in the
  adoption decision depends on the map, so this cannot cause data loss.

In the browser run: subject `user_3LseMd9O6mfCHfGsITCTcl7s5cf` → UUID
`494ad308-532c-41ea-be17-b6e2438cee24`, stable across reload, sign-out and a
second sign-in.

## 3. Why first sign-in "resets" guest data (corrected)

It does not, for `localOwner === null`. The reset runs only when
`ownsLocalData(localOwner, user.id)` is `false`, i.e. when the device's data is
labelled with a *different* owner:

```ts
const ownsLocal = ownsLocalData(localOwner, user.id);
if (!ownsLocal) { /* neutralise name, prefs, inventory, history, nudges, … */ }
```

Reproduced first-hand in this investigation (browser, real Clerk sessions):

1. Guest A created data, signed in → adopted (owner `494ad308-…`).
2. Signed out → owner `anon:494ad308-…`, data intact.
3. Signed in as account B (`user_3Lsc6zEA…` → `2e8e4037-…`): name `""`, diet back
   to the default, pantry `[]`, history `0`.

Step 3 is the mechanism behind the reported wipe, and it is isolation working as
designed — B must not see A's kitchen.

## 4. How `remapLocalOwner()` works today

It does not remap anything:

```ts
export function remapLocalOwner(fromUserId: string, toUserId: string) {
  return { from: fromUserId, to: toUserId };
}
```

It has a unit test that pins that shape (`identity.test.ts:162`) and no caller in
`src/`. It cannot be "used" for adoption: rewiring the store's ownership through
a function that mutates nothing would only produce a false sense of change.

## 5. Owner-scoped local data

Persisted in `ruchi.store.v1` (`partialize`, `index.ts:941`) and neutralised by
the cross-owner branch:

| Field | Owner-scoped | Notes |
|---|---|---|
| `name` | yes | display name |
| `prefs` | yes | diet, allergies, goals, skill, servings, budget, cuisines, equipment |
| `inventory` | yes | pantry (`{id, ingredientId, addedAt, expiresAt?}`) |
| `history` | yes | cooked meals (`recipeId`, nutrition, cost, `cookedAt`) |
| `lastCookedAt` | yes | derived streak input |
| `nudges` / `lastNudges` | yes | personalised notifications |
| `notificationChannels` / `notificationTypePrefs` | yes | delivery prefs |
| `attention`, `pausedCooking` | yes (in-memory view) | session-scoped, not persisted except `attention`/`pausedCooking` |
| `localOwner` | — | the ownership marker itself |

## 6. Device-scoped or non-persisted data

| Data | Storage | Why it is not part of adoption |
|---|---|---|
| `ruchi.clerk.provisional.v1` | localStorage | device ↔ subject id cache, not user content |
| `ruchi.analytics.v1`, `ruchi.content.v1` | localStorage | content/copy cache and counters |
| `cookingSessionToken` | memory only | deliberately excluded from `partialize` |
| `account`, `authReady`, `authError`, `cloud*` | memory only | never persisted, so never "transferred" |
| Clerk cookies / SDK cache | browser cookie jar | authentication material; never read or copied |

## 7. What should be adopted (and is, today)

For a verified first-time identity on a device whose `localOwner` is `null`:

- pantry (`inventory`), display name, dietary/preference set (`prefs`),
  cooking history (`history`), `lastCookedAt`, nudges and notification prefs —
  all of it, simply because the device has never belonged to anyone else, so
  there is nobody to protect it from.

There is **no saved-recipes or "progress" field** in the store at all; `history`
is the only cooking-progress record. The brief's "locally saved recipes"
row has nothing behind it — it is deliberately not invented here.

Adoption is a single synchronous `set()` that writes `account`, `localOwner` and
the (unchanged) data in one persist snapshot, then returns before any network
work. There is no multi-step window to fail in.

## 8. What must never be transferred automatically

1. Anything belonging to a non-matching owner (`user-…`, a canonical UUID,
   `anon:<other>`): today it is neutralised, never copied.
2. Guest data when the server cannot prove this is a *new* identity — the
   `linked` case (an existing RUCHI account, verified email) is the one place
   where on-device guest data could belong to somebody else (a shared or
   borrowed device). Current code adopts it anyway; see §9, risk R1.
3. Clerk subjects, tokens, cookies, `account` objects — never persisted at all.
4. Server/cloud rows — cloud data is unreachable in 3.1 (`isCloudDataEnabled()`
   is false), and adoption performs no cloud read or write.

## 9. Proposed transition algorithm (and why no code change was made)

The permitted-adoption boundary in the brief is, in the current architecture,
exactly:

```
localOwner === null                       ← genuine guest, no prior owner
  ∧ resolution.status === "created"        ← server: no RUCHI account exists
  ∧ emailVerified                          ← already required by the resolver
  ∧ isRuchiUserId(userId) ∧ userId ≠ subject
```

Conditions 1, 3 and 5 of the brief already hold by construction; condition 2 is
`localOwner === null`; conditions 6 and 7 are the `!ownsLocal` branch, which
today takes the conservative path (neutralise, never merge).

Only condition 6 (`created`) is not enforced: the bridge resolves an identity but
**discards the resolution status** (`ClerkSessionBridge.tsx` calls
`applyClerkSession(account)` with a `"linked"`-shaped resolution regardless), so
the store cannot tell "brand-new person" from "existing account with a verified
email".

Making that condition real is a genuine improvement, but it is not a bug fix for
guest adoption — it narrows *which* null-owner devices may adopt. Its failure
mode is worse than the status quo unless a conflict UI ships with it: when the
lookup is unavailable (network/credential), a genuine first-time guest would stop
being adopted and would instead be shown a conflict notice. That is a product
decision (silent-but-safe versus explained-but-noisy), not an implementation
detail, so it is reported for approval rather than taken unilaterally.

### Stop conditions that apply

- **Preserving a previous owner's data instead of neutralising it** (so that
  "A signs out, B signs in" keeps A's kitchen retrievable for A) requires
  per-owner partitions of `ruchi.store.v1` — i.e. a change to the ownership
  model and a persistence migration. Out of scope per §13 of the brief.
- **A surfaced conflict state** requires the same partition plus a UI decision.
  Not implementable as a small safe patch on `handleSignedIn`.

## 10. Risks and test plan

| Risk | Severity | Mitigation / status |
|---|---|---|
| R1 · Null-owner guest data on a *shared* device is claimed by an existing account (`linked` resolution) | medium | Documented; enforcing `created` needs the conflict UI above. Today the data is local-only and cloud writes are disabled, so nothing leaves the device. |
| R2 · Stale `anon:<other>` label from a previous account makes a later guest's data disappear on a *different* account | medium (already observed once) | Correct isolation. Reporting it in the 3.1 docs is the honest remedy until partitions exist. |
| R3 · Provisional map lost (private mode) mints a new UUID per load | low | Adoption does not depend on the map; only the id's stability across reloads does. |
| R4 · Two tabs adopt/neutralise concurrently | low | Zustand persist is last-write-wins per key; no new window is introduced by adoption because it is one synchronous `set()`. |

Test plan (implemented in `src/lib/store/__tests__/guest-to-account-adoption.test.ts`),
driving the real `applyClerkSession` → `handleSignedIn` path with the cloud layer
mocked and `isCloudDataEnabled() === false`:

1. guest → first account adopts name · 2. pantry · 3. dietary prefs ·
4. history · 5. (no saved-recipes field — asserted absent, not invented) ·
6. same account returns · 7. A → B isolation · 8. non-matching owner label is
not adopted · 9. repeat sign-in is idempotent · 10. adoption is one atomic
persisted snapshot (failure/reload recovery) · 11. sign-out after adoption ·
12. the Clerk subject is never the RUCHI id · 13. no cloud read/write during
adoption.
