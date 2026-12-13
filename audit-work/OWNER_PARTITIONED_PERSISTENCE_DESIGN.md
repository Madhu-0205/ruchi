# RUCHI — Owner-Partitioned Local Persistence: Architecture Design

**Phase 3.1 · READ-ONLY DESIGN · 9 Nov 2026**
**Status:** proposal for approval. **No application source, tests, Clerk settings,
database or configuration were modified to produce this document.**

Everything below was verified against the current source (`src/lib/store/index.ts`
at 1340 lines, `src/lib/auth/*`, the nine store consumers, and the five existing
store test files), not against earlier reports. Where a previous report asserted
something the source contradicts, the correction is noted.

---

## 1. Current architecture

### 1.1 The store

One Zustand store, `useRuchi`, created at `src/lib/store/index.ts:511`, with
`persist` + `createJSONStorage(() => localStorage)`:

| Aspect | Current value |
|---|---|
| Key | `ruchi.store.v1` (`:939`) |
| `version` | **none** → zustand treats it as `0` |
| `migrate` | **none** |
| `partialize` | `:941–955` — 12 fields |
| `skipHydration` | not set → hydrates synchronously on module import |
| Storage failure handling | none — a throwing `setItem` propagates to the caller |
| Reset path | `resetAfterAccountDeletion` wipes in-memory then `useRuchi.persist.clearStorage()` (`:704`) |

### 1.2 Exact contents of `ruchi.store.v1`

```json
{ "state": { …12 fields… }, "version": 0 }
```

| Field | Kind | Owner-scoped? |
|---|---|---|
| `name` | string | yes |
| `inventory` | `KitchenItem[]` (`id`, `ingredientId`, `addedAt`, `expiresAt?`) | yes |
| `prefs` | `UserPreferences` (diet, allergies, fitnessGoal, skill, defaultServings, budget, cuisines, equipment) | yes |
| `history` | `MealHistoryEntry[]`, ≤200, deduped by `(recipeId, local day)` | yes |
| `lastCookedAt` | number? | yes |
| `nudges` / `lastNudges` | `NudgeEvent[]` / kind→ts | yes |
| `notificationChannels` / `notificationTypePrefs` | partial maps | yes (server-mirrored) |
| `attention` | `{lastShown, suppressionUntil}` | yes |
| `pausedCooking` | `{recipeId, stepIndex, stepCount, pausedAt}`? | yes |
| `localOwner` | `null` \| `<uuid>` \| `anon:<uuid>` | the ownership marker itself |

Deliberately **not** persisted: `account`, `authReady`, `authInitFailed`,
`authError`, `recoveryMode`, `pendingConfirmationEmail`, `cloudSyncAt`,
`cloudStats`, `recentCooked`, `cookingSessionToken`, `syncError`, and the
scan-goal transfer triple. A test pins the exclusion of identity material
(`auth-ready.test.ts`), another pins `cookingSessionToken`
(`session-token-persistence.test.ts`).

### 1.3 Other device storage (not store content, still relevant)

| Key | Owner | Notes |
|---|---|---|
| `ruchi.clerk.provisional.v1` | `src/lib/auth/provisional-identity.ts` | `clerk_subject → RUCHI UUID`, per device |
| `ruchi.content.v1` | `src/lib/content/memory.ts` | content rotation cache — device-scoped |
| `ruchi.analytics.v1` | `src/lib/engine/analytics.ts` | event buffer — device-scoped, no identity |
| `ruchi.deeplink` | `src/lib/notifications/deep-link.ts` | one-shot notification marker |

### 1.4 Hydration and boot

`SafeArea` (`src/components/SafeArea.tsx`) is the only boot surface:
`useEffect` → `hydrate()` (the screen store's no-op `hydrate`, `screens.ts:57`),
then `initAuthListener()`. The store itself has already hydrated at import.
`authFlow` is derived from `authReady` + `account` and gated on `mounted` so the
first client render matches SSR. The splash covers "initializing".

**This is the crux of the redesign:** today data hydration happens *before*
identity is known, and there is only one dataset to hydrate.

### 1.5 Every reader/writer of the store

| Consumer | Reads / writes |
|---|---|
| `SafeArea.tsx` | `authReady`, `account`, `recoveryMode`, `pendingConfirmationEmail`, `initAuthListener` |
| `AuthCard.tsx` | account, authError, sign-in/up/reset actions |
| `HomeScreen.tsx` | `inventory`, recommendation goals, `addItem`/`removeItem`, scan transfer |
| `KitchenScreen.tsx` | `inventory`, `setItemExpiry`, `clearKitchen` |
| `DiscoverScreen.tsx` | `prefs` |
| `MealDetailScreen.tsx` | `prefs`, `logCookedMeal` |
| `CookingMode.tsx` | `pausedCooking`, `history`, `beginCookingSession`, `logCookedMeal` |
| `ScanScreen.tsx` | `setPendingScanGoals` |
| `ProfileScreen.tsx` | account, `name`, `prefs`, `history`, notification prefs, `signOut`, `resetAfterAccountDeletion`, `syncNow` |
| `src/lib/notifications/deep-link.ts` | `attention`, `markNotificationOpened`, screen router |

All of them read the *same* twelve fields through the same store; none of them
knows about owners. That is a strong argument for keeping `localOwner` and every
field name unchanged and moving partitioning *underneath* the store API.

### 1.6 Ownership writes today (four places)

| Line | Writer | Value |
|---|---|---|
| `:432` | `handleSignedIn`, cross-owner branch | `<uuid>` |
| `:489` | `handleSignedIn`, same-owner branch | `<uuid>` |
| `:687` | `resetAfterAccountDeletion` | `null` |
| `:931` | `signOut` | `anon:<uuid>` |

Plus `applyAuthUser(null)` (session expiry) → `anon:<uuid>`.

---

## 2. Current root cause and corrected findings

The guest-to-account investigation this task builds on reached these verified
conclusions; the design must not re-open them:

1. **Genuine guest adoption already works.** `ownsLocalData(null, id) === true`
   (`identity.ts:77`), so `handleSignedIn` keeps the data and claims ownership.
   Verified in a browser with a real Clerk Development session (name, diet and
   pantry survived; owner became the provisional UUID, never the subject).
2. **The 9 Nov apparent loss was a stale label from a different Clerk subject**,
   i.e. the cross-owner branch doing its job.
3. **`remapLocalOwner()` is a no-op stub** (`return {from, to}`), unused in `src/`.
4. **`ClerkSessionBridge` discards the resolution status**: it resolves an
   identity, then calls `applyClerkSession(account)` with a hard-coded
   `{status: "linked", source: "ruchi"}` shape. The store cannot distinguish
   `created` from `linked`, and never learns `unavailable`/`unverified`.

**The actual defect this design addresses** is not "guests lose data". It is:

> A single flat key can only represent **one** owner's data at a time, so any
> ownership change must either hand that data to the next person (forbidden) or
> destroy it (destructive). There is nowhere to *keep* account A's kitchen while
> B uses the device, and no way to surface an ambiguous transition instead of
> silently resolving it.

Partitioning fixes (1)–(4) structurally rather than patching the reset branch.

---

## 3. Proposed architecture

### 3.1 Owner keys

An owner key is a stable, encoded string. RUCHI UUIDs stay the only account
identifiers; the Clerk subject never appears.

| Situation | `localOwner` (unchanged API) | Owner key |
|---|---|---|
| Never signed in on this device | `null` | `local:unowned` |
| Signed in as UUID *u* | `<u>` | `user:<u>` |
| Signed out, last account was *u* | `anon:<u>` | `user:<u>` |
| Legacy Supabase-era id (non-UUID) | `user-…` | `legacy:<raw>` |
| Malformed persisted marker | — | `legacy:unmapped` |

Encoding rules: `user:` and `legacy:` prefixes only; the payload is the raw id,
never re-derived from an email; decoding validates UUID shape for `user:`
(except `legacy:`), so a corrupt key cannot collide with a real one.

**Deliberate choice:** `anon:<u>` maps to `user:<u>` — the same partition the
signed-in account uses. That preserves today's product promise ("signed out —
your kitchen is still here") and today's adoption rule (`ownsLocalData` already
treats `anon:<id>` as the same person). The alternative — freezing A's partition
at sign-out and giving the next guest a fresh one — is listed as unresolved
decision **D1**; it is a product choice, not a storage requirement.

### 3.2 One envelope, namespaced partitions

Single key **`ruchi.store.v2`**, one JSON document:

```jsonc
{
  "version": 2,
  "activeOwner": "local:unowned",          // which partition the UI is showing
  "signedOutOf": "user:<uuid>" | null,     // last signed-in owner, for anon labelling
  "partitions": {
    "local:unowned": { "name": "", "prefs": {…}, "inventory": [], "history": [], …,
                       "updatedAt": 1762… },
    "user:494ad308-…": { … }
  },
  "device": { "lastWriteAt": 1762…, "writeFailures": 0, "evictions": 0 },
  "recovery": null | { "kind": "corrupt-envelope" | "unmapped-legacy", "at": … }
}
```

- Each partition holds **exactly** today's twelve owner-scoped fields, minus
  `localOwner` (which becomes a view over `activeOwner` + `account`).
- `localOwner` stays in the store API, computed:
  `local:unowned → null`, `user:<u>` → `<u>` when signed in, `anon:<u>` when
  signed out. No consumer changes; `ownsLocalData` keeps its meaning.
- Nothing about `account`, tokens, Clerk, or emails is written to disk.
- Free-text HTML/JS is never injected from the envelope; values are rendered as
  text as they are today.

### 3.3 Custom storage adapter

`persist` gets a `StateStorage` implementation (`getItem` / `setItem` /
`removeItem`) that reads and writes the envelope instead of a flat blob:

- `getItem("ruchi.store.v2")` → returns the **active partition** serialised as
  today's `{state, version}` shape, so `partialize` and every consumer keep
  working untouched.
- `setItem("ruchi.store.v2", value)` → parse the partition payload, write it
  into `partitions[activeOwner]` (refreshing `updatedAt`), leave every other
  partition byte-identical, and write the whole envelope once. **Read-modify-
  write, never write-from-memory-of-other-owners**, so an account that was
  switched away from can never be clobbered by stale in-memory state.
- `setItem` is wrapped in `try/catch`: a quota failure sets
  `device.writeFailures++` and a `persistFailed` flag instead of throwing
  (today it throws out of `applyClerkSession`).

### 3.4 Deferred hydration (the isolation guarantee)

`persist` is configured with `skipHydration: true`. Boot order becomes:

```
module import        store exists with EMPTY data, nothing hydrated
SafeArea effect      initAuthListener()            → auth probe
auth settles         owner = ownerKeyFor(account, envelope.signedOutOf)
                     adoption decision (pure, §5)
                     set activeOwner  → useRuchi.persist.rehydrate()
                     UI renders that partition
```

Nothing renders another owner's data because nothing is hydrated until the owner
is known. The existing splash (`initializing` flow state, `mounted` gate) already
covers that window, so this needs no new UI state.

Two consequences to design for explicitly:

- A **signed-out** device must still show data at boot, so the "owner" for an `authReady
  && !account` session is `envelope.signedOutOf ?? "local:unowned"`. The probe
  settles it; the splash covers the wait.
- The four identity statuses sit in the middle of that decision and are handled in
  §5, not guessed.

### 3.5 What does not change

`useScreen` (in-memory), `ruchi.content.v1`, `ruchi.analytics.v1`,
`ruchi.deeplink`, the Clerk feature gate, the resolver ladder, the provisional
map's shape, `partialize` field names, and every component's store usage.

---

## 4. Data ownership matrix

| Data | Scope | `local:unowned` | `user:<uuid>` | Device (unpartitioned) | Retained after sign-out | Deleted on account deletion |
|---|---|---|---|---|---|---|
| `name` | owner | ✓ | ✓ | — | ✓ | ✓ (its partition) |
| `prefs` | owner | ✓ | ✓ | — | ✓ | ✓ |
| `inventory` | owner | ✓ | ✓ | — | ✓ | ✓ |
| `history` | owner | ✓ | ✓ | — | ✓ | ✓ |
| `lastCookedAt` | owner | ✓ | ✓ | — | ✓ | ✓ |
| `nudges`, `lastNudges` | owner | ✓ | ✓ | — | ✓ | ✓ |
| `notificationChannels`, `notificationTypePrefs` | owner | ✓ | ✓ | — | ✓ | ✓ |
| `attention`, `pausedCooking` | owner (session-ish) | ✓ | ✓ | — | reset per session, not on switch | ✓ |
| `localOwner` | derived view | `null` | `<uuid>` / `anon:<uuid>` | — | — | — |
| `account`, auth flags, `cookingSessionToken` | session | — | — | **never persisted** | — | — |
| `ruchi.clerk.provisional.v1` | device | — | — | ✓ | ✓ | **kept** (not account data) |
| content/analytics/deeplink caches | device | — | — | ✓ | ✓ | **kept** |
| envelopes' `device` block | device | — | — | ✓ | ✓ | kept |

Rule of thumb encoded above: **anything a screen shows as "yours" lives in a
partition; anything that authenticates or caches lives outside and is never
copied.**

---

## 5. Identity resolution flow

### 5.1 The five states the app must tell apart

| State | Source | Meaning for storage |
|---|---|---|
| `created` | resolver: server says no RUCHI account for this verified email | a genuinely new identity on this device |
| `linked` | resolver: server returned a canonical UUID | an existing account; its partition may already exist here |
| `unverified` | resolver: email not verified | provisional id only; no adoption |
| `unavailable` | resolver: no credential / network / 401 / 503 | **unknown** — never proof of new |
| `unauthorized` / no session | `applyClerkSession(null)` | signed out; show `signedOutOf` partition |
| ambiguous owner | envelope has an existing `user:<uuid>` partition **and** a non-empty `local:unowned` partition, or the marker was unreadable | conflict — no automatic copy |

`ClerkSessionBridge` must pass the real `IdentityResolution` through —
`applyClerkSession(user, { resolution, subject })` — instead of discarding it.
The subject is passed only so the store can assert `userId !== subject`.

### 5.2 Adoption decision table (pure function, no I/O)

Inputs: `resolution.status`, `partitionExists(ownerKey)`, `unownedIsEmpty`.

| resolution | unowned partition | target partition | action |
|---|---|---|---|
| `created` | non-empty | empty/absent | **adopt**: move `local:unowned` → `user:<u>`, keep a `movedTo` marker |
| `created` | empty | any | no copy; switch only |
| `linked` | non-empty | absent | **conflict** (`D2`): keep both, offer explicit "use my device pantry with this account" |
| `linked` | non-empty | non-empty | keep both; account partition wins; conflict notice |
| `unavailable` / `unverified` | non-empty | any | **no adoption**, no claim: stay signed in but keep using the unowned partition, show "we couldn't confirm this is a new account" |
| any | — | — | a `legacy:` or unreadable marker never adopts |

`unavailable` explicitly does **not** adopt. In the current single-key design
that would mean destroying data; with partitions it is a safe no-op, which is
precisely why partitioning is worth the change.

### 5.3 Never

Never derive an id from an email; never hash a subject into a UUID; never treat
two subjects with the same email as one owner on-device (only the server may
link them, and 3.2 owns that); never let a provisional id become `AccountUser.id`
(`accountUserFromIdentity` already throws).

---

## 6. Migration algorithm (v1 → v2)

Preconditions: `ruchi.store.v2` absent. Run once, in the persistence module,
before first hydration.

```
read v1 = localStorage["ruchi.store.v1"]
if v1 missing or unparseable:
    create empty envelope { activeOwner: "local:unowned", partitions: {} }
    mark done, return
state = v1.state ?? {}
target = ownerKeyFromLocalOwner(state.localOwner)
    null                → "local:unowned"
    "<uuid>"            → "user:<uuid>"
    "anon:<uuid>"       → "user:<uuid>"
    "user-…"/other      → "legacy:<raw>"
    unreadable/absent   → "local:unowned" + recovery.kind = "unmapped-legacy"

partition = pick the twelve owner fields from state (unknown fields dropped)
activeOwner = target
signedOutOf = target is "user:<u>" and state.localOwner startsWith "anon:" ? u : null

if partitions[target] already exists and is non-empty:   # cannot happen on a
    keep both; do NOT overwrite; set recovery conflict  # fresh v2, kept for safety
else partitions[target] = partition

write envelope  (single setItem)
verify: read back, version === 2, partitions[target] deep-equals partition
only then set localStorage["ruchi.store.v1.migrated"] = <iso ts>
leave ruchi.store.v1 untouched for one release (rollback)
```

Properties:

- **Idempotent by presence of v2**, not by marker: the marker is informational,
  so a crash after the envelope write simply skips migration next boot.
- **Never overwrites**: an existing partition is authoritative; the legacy copy
  stays in `ruchi.store.v1` (and can be re-imported as `legacy:` if ever needed).
- **Never merges**: one legacy blob → one partition. No cross-owner inference.
- **Interruption-safe**: a crash before the envelope write loses nothing (v1
  intact, migration re-runs); a crash after it leaves v2 authoritative. There is
  no half-written partition because the envelope is one string.
- **No cross-owner exposure during hydration**: migration finishes before the
  adapter is allowed to serve `getItem`; if verification fails, the app stays on
  an empty `local:unowned` partition and sets `recovery`, never on another
  owner's data.

### Legacy id note

Pre-Clerk Supabase ids (`user-…`, per the Phase 2 stores) are not RUCHI UUIDs.
They migrate to `legacy:<raw>`, are never adopted, and are surfaced as a recovery
notice offering "discard" (explicit) — the data is not deleted automatically.

---

## 7. Failure recovery strategy

| Failure | Detection | Behaviour |
|---|---|---|
| Envelope unparseable / wrong version | `validateEnvelope` on read | copy the raw string to `ruchi.store.v2.unreadable.<ts>`, start `local:unowned` empty, `recovery.kind = "corrupt-envelope"`, Profile shows a non-blocking recovery card |
| Partition missing for the resolved owner | lookup miss | hydrate defaults, do **not** copy another partition; adoption table decides (§5.2) |
| Write fails (quota / private mode) | `try/catch` in `setItem` | keep in-memory state, `device.writeFailures++`, `persistFailed` flag; sign-in **does not throw** (today it does) |
| Crash mid-switch | `activeOwner` mismatch with `account` on next boot | boot recomputes the owner from identity, never from the stale pointer |
| Two tabs, different owners | `storage` event / last-write-wins | adapter re-reads the envelope before every write, so partitions merge instead of clobbering; a tab whose `activeOwner` no longer matches its `account` re-hydrates or signs out (documented limitation: zustand state is per tab) |
| Quota exhausted by many partitions | `QUOTA_EXCEEDED` / size check | evict least-recently-used non-active partitions beyond N=5, `device.evictions++`; never evict the signed-in owner or `local:unowned` while it is non-empty and unused |
| Deletion | `resetAfterAccountDeletion` | delete that owner's partition + entry, pointer → `local:unowned`; keep device caches |

Protected state: if the owner cannot be established at all (identity settled but
envelope unreadable), the app renders the guest UI on an empty partition with a
recovery notice and never hydrates a `user:` partition on a guess.

---

## 8. Account-switching sequences

### 8.1 Guest → account A (`created`)

```
boot: authReady, account=null       → active=local:unowned  → rehydrate guest data
user signs up (email code)
bridge: resolution{status:"created", userId:U}
store : decideAdoption(created, unowned non-empty, user:U absent) = adopt
        one write: partitions[user:U] = copy(partitions[local:unowned]) + movedFrom
                  activeOwner = user:U         (unowned retained, emptied? no — kept as origin)
        set account=U, localOwner=U
        rehydrate(user:U)  → same values, no reset
```
Unowned partition is retained read-only as the adoption origin (cheap, auditable);
it is cleared on the first explicit "not my data" action or after N days.

### 8.2 A signs out

```
signOut(): Clerk signOut()
           write: signedOutOf = A, activeOwner = user:A   (no data touched)
           set localOwner = anon:A, account = null
           rehydrate(user:A)  → A's kitchen still visible (today's behaviour)
```

### 8.3 A → B

```
B signs in (created or linked, user:B)
write: activeOwner = user:B, signedOutOf = null
rehydrate(user:B)                 → B's own partition (empty on first use)
A's partition untouched on disk   → A can return
```
No reset, no copy, no deletion. This is the core win over today's behaviour.

### 8.4 B → A

```
A signs in
resolution: created (no server account) or linked
decision: user:A partition exists → no adoption, no conflict (it is A's own data)
write: activeOwner = user:A, signedOutOf = null
rehydrate(user:A) → A's kitchen, exactly as left
```

### 8.5 Reload during any of the above

`activeOwner` is a hint only. Boot always recomputes the owner from the settled
identity: signed out → `signedOutOf ?? local:unowned`; signed in → `user:<uuid>`.
A crash between "account applied" and "partition written" therefore resolves to
the account's own partition, never to the previous owner's.

---

## 9. Backward compatibility

| Concern | Impact | Mitigation |
|---|---|---|
| Existing devices (`ruchi.store.v1`) | one-time migration | §6; v1 kept for one release |
| Consumers of `useRuchi` (9 components + deep-link) | none — field names unchanged | keep `localOwner` as a derived value |
| `ownsLocalData` / `anonOwnerFor` | unchanged semantics | owner key mapping preserves `anon:<id>` behaviour |
| Tests asserting the persisted shape — `guest-persistence`, `session-token-persistence`, `account-deletion` and `guest-to-account-adoption` read `ruchi.store.v1` directly; `auth-ready`, `sync` and `cooking-stats` assert the `partialize` contract via source | four assert the flat key, three assert the contract | rewrite the four key-level assertions for the envelope; leave the three contract assertions as they are (contracts, not values, are preserved) |
| `guest-persistence.test.ts` forbids the literal `guest` in `src/lib/store/index.ts` | naming constraint | new fields in `index.ts` must avoid that word (e.g. `localPartition`, `unownedExpiresAt`); the word may appear in new module files it does not read |
| `scripts/check-store-shape.mjs` | every new `RuchiState` member must be declared in the interface and initial state | add `activeOwner`, `persistFailed`, `recovery` to the interface |
| SSR / first paint | nothing renders before hydration today; after the change the splash covers a longer "initializing" window | splash cap already bounds it (`SPLASH_CAP_MS`), `authReady` timeout is 8s |
| `persist.clearStorage()` on deletion | with a custom adapter this would wipe *all* partitions | reimplement deletion as "remove this owner's partition"; test change required |
| Rollback | delete v2, v1 still present | documented in the migration |

---

## 10. Required code changes by file (design only — nothing implemented)

| File | Change |
|---|---|
| `src/lib/store/persistence/owner-key.ts` *(new)* | `ownerKeyFor(localOwner)`, `ownerKeyFrom(localOwner)`, `localOwnerView(ownerKey, signedIn)`, UUID validation, `legacy:` encoding |
| `src/lib/store/persistence/envelope.ts` *(new)* | envelope type + `validateEnvelope`, `readEnvelope`, `writeEnvelope` (single write), `selectPartition`, `upsertPartition`, `removePartition`, `evictForQuota`, `recordRecovery` |
| `src/lib/store/persistence/migrate-v1.ts` *(new)* | §6 algorithm + `needsMigration()` |
| `src/lib/store/persistence/storage.ts` *(new)* | `StateStorage` adapter (read-modify-write, try/catch, active partition), `setActiveOwner(key)` |
| `src/lib/store/owner-adoption.ts` *(new, pure)* | §5.2 decision table + `adoptionPatch()`; unit-testable with zero I/O |
| `src/lib/store/index.ts` | `skipHydration: true`; `storage` → adapter; `handleSignedIn` → decision + partition switch; `signOut` → pointer only (no data reset); `resetAfterAccountDeletion` → delete one partition; new actions `hydrateForOwner()`, `applyAdoptionChoice()`, `dismissRecovery()`; `partialize` unchanged minus `localOwner`; new declared members (`activeOwner`, `persistFailed`, `recovery`) |
| `src/components/auth/ClerkSessionBridge.tsx` | pass `{ resolution, subject }` into `applyClerkSession`; stop hard-coding `status: "linked"` |
| `src/components/SafeArea.tsx` | after `authReady`, call `hydrateForOwner()` (one effect, no render changes) |
| `src/components/screens/ProfileScreen.tsx` | conflict/recovery card (informational, with explicit "use my device data with this account" / "discard") |
| `src/lib/auth/provisional-identity.ts` | implement `remapLocalOwner(from, to)` as a partition re-key (3.2 only; keeps its signature) |
| `src/lib/store/__tests__/*` | new `owner-partitioning.test.ts`, `owner-adoption-decision.test.ts`, `migration-v1.test.ts`; adjust the four tests that read the flat key |

Not touched: `middleware.ts`, `clerk-config.ts`, API routes, Supabase/Neon code,
`next.config.ts`, dependencies.

---

## 11. Test matrix

| # | Area | Case | Expected |
|---|---|---|---|
| 1 | Migration | v1 guest blob (`localOwner: null`) | becomes `local:unowned`; values equal |
| 2 | Migration | v1 signed-in blob (`localOwner: <uuid>`) | becomes `user:<uuid>`; active |
| 3 | Migration | v1 signed-out blob (`anon:<uuid>`) | `user:<uuid>` + `signedOutOf` |
| 4 | Migration | legacy non-UUID (`user-…`) | `legacy:<raw>`, recovery notice, no adoption |
| 5 | Migration | unparseable v1 | empty envelope + `recovery`, v1 untouched |
| 6 | Migration | run twice / after crash | idempotent, no duplicate partition, no overwrite |
| 7 | Migration | v2 already present with partitions | untouched |
| 8 | Adoption | unowned → `created` | copy, owner = UUID, values identical |
| 9 | Adoption | `linked` + non-empty unowned | no copy, conflict flag, both partitions intact |
| 10 | Adoption | `unavailable` + non-empty unowned | no copy, no claim, no deletion |
| 11 | Adoption | unowned empty + `created` | switch only |
| 12 | Isolation | A → B | B hydrates own (empty) partition; A's bytes unchanged on disk |
| 13 | Isolation | A → out → B | B sees nothing of A |
| 14 | Isolation | out → A | A's partition returns untouched |
| 15 | Isolation | never hydrate before owner known | `getItem` not called before `setActiveOwner` |
| 16 | Switching | guest → A → out → guest cycle | guest partition intact, A intact |
| 17 | Reload | mid-switch crash (pointer stale) | recomputed from identity, no cross-owner read |
| 18 | Failure | `setItem` throws | no throw to caller, `persistFailed`, in-memory intact |
| 19 | Failure | corrupt envelope | backup key written, empty unowned, recovery set |
| 20 | Quota | 7 partitions | LRU eviction of non-active, `evictions` counter |
| 21 | Deletion | delete A | only `user:A` removed; other partitions + device caches intact |
| 22 | Deletion | delete A while signed out of A | A's partition removed, pointer → unowned |
| 23 | Identity | subject never stored | no `user_` string anywhere in v2 |
| 24 | Identity | provisional map survives switch | unchanged, not account data |
| 25 | Idempotency | repeat sign-in | no duplicate partition, no re-adoption |
| 26 | Naming | store source has no `guest` literal | passes `guest-persistence` contract |
| 27 | Shape | new members declared | `check-store-shape.mjs` clean |
| 28 | Concurrency | two tabs different owners | read-modify-write keeps both partitions |

---

## 12. Risks and unresolved decisions

| ID | Risk / decision | Severity | Note |
|---|---|---|---|
| **D1** | Does `anon:<uuid>` mean "A's data, still here" (recommended) or "a fresh guest after A"? | product | Choosing "fresh guest" changes today's signed-out UX and needs an explicit "not you?" control. Storage supports either. |
| **D2** | Auto-adopt on `linked`? | privacy | Recommended **no** (borrowed device). Needs the conflict card, which partitions make possible for the first time. |
| **D3** | Retention window for `local:unowned` after adoption and for signed-out accounts | product | Proposal: keep until explicit discard, LRU beyond 5 partitions. |
| R1 | Multi-tab writes are last-write-wins at the envelope level | medium | Read-modify-write removes cross-partition clobbering; same-partition concurrency stays last-write-wins (today's behaviour). `storage` event reconciliation is a follow-up. |
| R2 | Whole-envelope corruption vs per-key corruption | low | Single write is atomic; a corrupt blob is preserved and never silently discarded. Approach A isolates corruption per partition — the main cost of choosing B. |
| R3 | Local plaintext data at rest | low | Unchanged from today; partitions do not add exposure, but more of it persists per device. |
| R4 | Splash duration grows while identity settles | low | Bounded by the existing 8 s auth timeout and splash cap. |
| R5 | Test-surface churn (4 files read the flat key; 3 assert the `partialize` contract) | medium | Contracts preserved; the four key-level assertions are rewritten, not weakened. |
| R6 | `remapLocalOwner` must land with 3.2 or provisional ids strand data | medium | Partition re-key is a single envelope write; must ship before canonical ids replace provisional ones. |

---

## 13. Recommended implementation phases

| Phase | Content | Gate |
|---|---|---|
| **P0** | Pure modules: `owner-key`, `envelope` (validate/select/upsert), `owner-adoption` decision table, `migrate-v1`. Tests 1–11, 23, 25. No wiring. | Zero behaviour change; suite green |
| **P1** | Storage adapter + `skipHydration` + `hydrateForOwner` behind a build-time flag; dual-write to v1 for one release. Tests 12–17, 26–28. | Isolated switch verified in the browser with two test accounts |
| **P2** | Switch the read path to the adapter; implement `signOut`/deletion/eviction changes. Tests 18–22. | A→B→A proven with distinct data in the browser (three separate test accounts on one origin) |
| **P3** | Bridge passes resolution status; conflict + recovery card in Profile. Tests 9–10. | `created`/`linked`/`unavailable` exercised live |
| **P4** | Implement `remapLocalOwner` for Phase 3.2 canonical ids. | Prerequisite for 3.2 sign-in swap |
| **P5** | Remove the v1 dual-write and legacy support after one release. | Migration path documented for rollback |

Sequencing rule: P0 merges only with its tests; P1 must not ship to production
until a two-account browser check passes on the Development instance; P3 is the
first phase that changes what a user sees.

---

## Recommendation

**Adopt approach B — one versioned envelope with owner-keyed partitions — over
approach A (one key per owner).** The comparison:

| Criterion | A · key per owner | B · one envelope | Winner |
|---|---|---|---|
| Isolation | strong: separate strings | strong: separate objects, one writer | A (marginally) |
| Atomic switch | 3 writes (flush, pointer, load) | 1 write | **B** |
| Interruption | recoverable via pointer, but 3 windows | single write, no window | **B** |
| Hydration | needs pointer read first | same, one read | tie |
| Migration | N keys to create/verify | one document, one verification | **B** |
| Quota / cleanup | per-key deletes | LRU inside one doc | **B** |
| Corruption blast radius | one partition | whole document | **A** |
| Cross-account clobber risk | writes touch one key only | read-modify-write required | **A** |
| Testability | more moving parts | pure envelope functions | **B** |
| Rollback | delete N keys | delete one key | **B** |

B wins on atomicity, migration, cleanup, testability and rollback; A wins on
blast radius and write isolation. Given that the existing architecture already
relies on a single atomic `set()` per transition (and five test files assert
exactly that), B keeps one write per transition and one place to reason about —
while the corruption risk is contained by validating on read, preserving the raw
blob, and never hydrating on a failed validation.

**Readiness:** the design is implementable without an ownership-model change to
`AccountUser.id`, without SQL/Neon, and without new dependencies. It resolves the
two limitations the previous phase could not: retaining another account's data,
and surfacing an ambiguous transition instead of deleting it. It requires product
sign-off on D1 and D2 before P1.

**Nothing was implemented. No files outside `audit-work/` were created or changed.**
