# Phase P1 — Owner-Partitioned Local Persistence

**Implementation report.** Design source of truth: `audit-work/OWNER_PARTITIONED_PERSISTENCE_DESIGN.md`.
No P2 or Phase 3.2 work was started. Nothing was committed or pushed.

Date: 2026-11-10 · Scope: local persistence envelope (`ruchi.store.v2`), identity-aware
hydration, freeze-on-sign-out, scoped deletion, adoption decision logic, migration from
`ruchi.store.v1`.

---

## 1. What changed, file by file

### New modules (`src/lib/store/persistence/`)

| File | Responsibility |
| --- | --- |
| `owner-key.ts` | Owner namespace: `local:unowned`, `user:<id>`, `legacy:<raw>`; safe account-id test; label ↔ key mapping; kind classification. |
| `defaults.ts` | Neutral owner-scoped defaults, so a partition is never hydrated from another owner's values. |
| `envelope.ts` | v2 document: types, `normalizeSnapshot`, `validateEnvelope` (repair-instead-of-drop, with `raw` preserved), `selectSnapshot`, `upsertSnapshot`, `removeSnapshot`, `evictPartitions` (`MAX_PARTITIONS = 5`, never evicts active/unowned), `isEmptySnapshot`, `emptySnapshot`, `emptyEnvelope`. |
| `storage.ts` | `readEnvelope`/`writeEnvelope`/`backupUnreadable`, arm/suspend/resume gate, read-modify-write adapter (`ownerPartitionStorage`), diagnostics, test reset. |
| `migration.ts` | `ensureMigrated`: 11-step v1 → v2 sequence; marker `ruchi.store.v1.migrated`; pending → verified → complete. |
| `adoption.ts` | `decideAdoption` (pure) + `AdoptionReason` + `adoptionReasonCopy`. |

### Integrated

- `src/lib/store/index.ts` — `skipHydration: true`, `version: SCHEMA_VERSION`,
  `createJSONStorage(() => ownerPartitionStorage)`, strict `merge`, new state
  (`activeOwner`, `persistenceReady`, `persistenceError`, `adoptionNotice`,
  `identityUnavailable`), `neutralOwnerFields`, `sessionResetPatch`,
  `signInToPartition`, `signOutToUnclaimed`, `loadPartition`, `adoptPartition`,
  `deleteOwnerPartition`, exported `hydrateLocalPersistence`,
  `resetOwnerPersistenceForTests`; `signOut` → `void signOutToUnclaimed()`;
  deletion deletes only the target account partition (no `clearStorage`);
  `deriveAuthFlowState` reports `initializing` while the partition is not loaded.
- `src/components/SafeArea.tsx` — hydrates the local partition once identity settles
  signed-out; subscribes `authReady`/`account`/`persistenceReady`.
- `src/components/auth/ClerkSessionBridge.tsx` — passes the real
  `IdentityResolution` (no hard-coded `"linked"`).
- `src/lib/store/index.ts` `partialize` no longer includes `localOwner`; the document
  holds `activeOwner`, the partition never does.

### Tests added

| File | Tests |
| --- | --- |
| `src/lib/store/persistence/__tests__/envelope.test.ts` | 16 |
| `src/lib/store/persistence/__tests__/adoption.test.ts` | 15 |
| `src/lib/store/persistence/__tests__/migration.test.ts` | 14 |
| `src/lib/store/persistence/__tests__/storage.test.ts` | 13 |
| `src/lib/store/__tests__/owner-partitioning.test.ts` | 7 |
| `src/lib/store/__tests__/persistence-harness.ts` | shared memory storage + envelope readers |

### Tests updated (superseded behaviour, not weakened)

- `nudge-boundary.test.ts` — the old "sign-out keeps leftovers, deletion wipes them"
  case encoded relabelling. Split into **freeze** (owner's nudges stay in their
  partition, signed-out session shows the device kitchen) and **scoped deletion**
  (only that partition is removed, device kitchen and `activeOwner` survive).
- `session-token-persistence.test.ts` — read `ruchi.store.v2` and now asserts the
  surrounding slice *is* persisted (the old version passed vacuously once v1 stopped
  being written).
- `auth-ready.test.ts` — supabase-data mock extended for the full-read path; the
  `retryAuthInit` case now waits for the transition to return instead of assuming it
  is synchronous.
- `auth-flow.test.ts`, `account-switch-isolation`, `cooking-stats`, `profile-push`,
  `guest-persistence`, `account-deletion`, `guest-to-account-adoption`,
  `clerk-identity-boundary`, `sync` — storage stubs replaced with the shared harness
  and hydration in `beforeEach` (old `getItem: () => null` stubs cannot work once
  hydration is gated).
- `guest-persistence.test.ts` still enforces that `src/lib/store/index.ts` contains
  no occurrence of the word `guest` — verified: `grep -c guest` = 0.

---

## 2. Behaviour actually implemented

1. **Document.** `ruchi.store.v2` = `{version:2, revision, activeOwner, device, partitions{ownerKey → snapshot}, migration?, recovery?}`. One write updates one partition; `revision` increments once per write.
2. **Owner keys.** `local:unowned` (device kitchen), `user:<accountId>` (Clerk subject is never used as the id), `legacy:unmapped` / `legacy:<raw>` (ambiguous or unreadable ownership). Only safe ids are accepted (`/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/`), because the legacy Supabase authority (Clerk gate off) legitimately uses ids like `u1`.
3. **Identity-aware hydration.** Nothing is read from disk until an owner is armed and `hydrateLocalPersistence()` resolves. On boot the store sets neutral defaults; a signed-out boot loads `local:unowned`; a session loads `user:<id>`.
4. **Sign-in.** `signInToPartition` suspends writes, arms the target, neutralises owner fields synchronously, loads the target's snapshot, then resumes writes. The flow stays `initializing` until the partition is in memory, so the splash covers the transition.
5. **Freeze on sign-out.** `signOutToUnclaimed` keeps the account partition byte-identical, switches to `local:unowned`, and leaves the device kitchen as it was. The flow settles in one transition (no second splash), because the fields are already neutral.
6. **Adoption.** Only a `created` resolution may adopt the unowned partition, and only when the destination is absent/empty and the source is non-empty. The copy is verified by read-back before the unowned partition is emptied. `linked`, `unverified`, `unavailable`, `no-resolution`, `identity-mismatch`, `subject-as-id`, `invalid-account-id`, `source-is-not-unclaimed`, `destination-occupied` all refuse. Re-running is `already-adopted`.
7. **Legacy authority.** When Clerk is off there is no `IdentityResolution`; P1 calls the pre-P1 `ownsLocalData()` gate and passes the result as `legacyOwnership`. The Clerk path never uses that gate.
8. **Deletion.** `resetAfterAccountDeletion` removes exactly the target account partition (and its provenance), leaves the envelope valid, and switches to the device kitchen. There is no `persist.clearStorage()`.
9. **Write safety.** The adapter refuses writes before arming, while suspended, when the envelope is missing, when the stored revision went backwards (`staleWrites`), and on quota (`writeFailures`); unreadable bytes are backed up under `ruchi.store.v2.unreadable.<ts>` and never overwritten. Writes re-read the latest envelope, so another tab's owner is preserved.
10. **Migration.** Reads v1, classifies its owner, writes v2 with a `pending` record, reads it back, verifies the copied partition, then marks `complete`; v1 bytes are never modified or deleted, unparseable v1 data is preserved verbatim with `recovery.kind = "legacy-malformed"`, ambiguous ownership goes to a legacy partition with `recovery.kind = "legacy-ambiguous"` and the active owner forced to the device kitchen. Failure is recoverable and re-runs to completion.

---

## 3. Verification status

### Implemented and tested (automated)

- `npx vitest run` — **891 passed, 1 skipped, 65 files** (1 skipped file is the
  pre-existing conditional skip).
- Store suites: `src/lib/store` — **22 files, 266 tests**.
- New pure-module suites: **58 tests** (envelope 16, adoption 15, migration 14,
  storage 13) plus `owner-partitioning` 7.
- `npx tsc --noEmit` — clean.
- `npm run build` — clean (Next 15.5.28, lint + types; ESLint unused-import errors
  from the first attempt were fixed by removing the genuinely unused imports).
- `node scripts/check-store-shape.mjs` — "no drift detected".
- Requirement coverage as tested: v2 serialise/parse, partition create, isolation,
  switching, device-field separation, single-snapshot writes, RMW latest-envelope,
  stale revision, quota, write failure, unreadable-envelope backup, removeItem
  scoping, v1 null-owner / account / `anon:<uuid>` / provisional-UUID / ambiguous /
  malformed / interrupted / unverified-write / idempotent / reload-recovery, v1 byte
  retention, adoption decision table (every allow/refuse branch), store-level
  A → sign-out → device → B → sign-out → A, no-leak during a switch, reload
  mid-session, second-tab write preservation, v1 untouched through a whole journey.

### Implemented and verified in a real browser

Local dev (Next `next dev -p 3100`, Clerk **development** instance, `NEXT_PUBLIC_CLERK_ENABLED=true`
supplied only for the session; Cloud/Supabase data is disabled whenever Clerk is the
authority, so no Supabase rows were read or written):

1. Migration ran on first boot: `ruchi.store.v1` (owner `9784614d…`, name "Tommy",
   17 history rows) → `user:9784614d…` partition, `migration: {status: "complete"}`,
   `local:unowned` created empty, `ruchi.store.v1` still byte-identical.
2. Device kitchen seeded via the UI (Eggs, Tomato) and survived a server restart.
3. Sign-in as `ruchi.validation+clerk_test@example.com` (created identity) adopted the
   device kitchen into `user:c095a720…` with `adoptedFrom: "local:unowned"`, and the
   unowned partition was released (emptied).
4. Added Paneer under A; reloaded the page — session and A's three items restored.
5. Sign out — UI returned to the sign-in CTA, Home showed an empty device kitchen
   ("Nothing in the kitchen yet"), A's partition still held `[egg, tomato, paneer]`.
6. Sign-in as `ruchi.adoption+clerk_test@example.com` — empty kitchen, no A data;
   added Rice → written to a separate partition `user:669079fd…` only.
7. Sign out, sign back in as A — Home showed ✓ Eggs, ✓ Paneer, ✓ Tomato and no Rice.

### Implemented but NOT browser-verified

- `unavailable` and `unverified` resolutions in a live session (covered by unit tests
  and the store adoption suite; no way to force them in the Clerk dev instance).
- Quota exhaustion and stale-revision rejection in a browser (unit-tested only).
- The "ambiguous legacy owner → recovery" screen copy (unit-tested; no UI path
  exercised since the local v1 happened to have a valid owner).
- A second physical tab writing concurrently (simulated in the store test; the
  browser run used one tab).
- Signing in on a second device.

### Blocked

- None. The Clerk development gate had to be supplied via an environment variable for
  the validation session; `isClerkEnabled()` deliberately refuses production builds,
  so no production enablement was attempted (out of scope for P1).

### Not tested

- Phase 2/3.2 cloud persistence, Neon, SQL, Supabase mutations, Docker, deployment —
  explicitly out of scope and untouched.
- Any cross-browser behaviour (only the packaged Chromium was used).

---

## 4. Working tree state

Nothing added to version control. All P1 work is uncommitted, alongside the
pre-existing uncommitted Phase 2/3.1 work. New paths introduced by P1:

```
src/lib/store/persistence/{owner-key,defaults,envelope,storage,migration,adoption}.ts
src/lib/store/persistence/__tests__/{envelope,adoption,migration,storage}.test.ts
src/lib/store/__tests__/owner-partitioning.test.ts
src/lib/store/__tests__/persistence-harness.ts
audit-work/OWNER_PARTITIONED_PERSISTENCE_IMPLEMENTATION_REPORT.md   (this file)
```

Modified by P1: `src/lib/store/index.ts`, `src/components/SafeArea.tsx`,
`src/components/auth/ClerkSessionBridge.tsx`, and the store test files listed in §1.
`.env.local` was **not** modified; `.next` was regenerated by `npm run build`.

## 5. Next action (not started)

P1 is complete and awaiting approval. P2 (cloud/Neon persistence) and Phase 3.2 were
not started.
