# RUCHI — Phase B0.8 Implementation Specification

## Server-Authoritative Food Preference Architecture

Date: 2026-11-15<br>
Phase: B0.8<br>
Status: implementation-ready design, not authorized for execution<br>
Architecture: Design A — server-authoritative revision with compare-and-swap

---

## 1. Purpose and scope

This specification translates the accepted B0.7 Design A into an engineering plan for one safety-critical slice:

- diet preference;
- allergy identifiers;
- explicit allergy confirmation;
- cross-device revision ordering;
- owner-scoped offline drafts and outbox;
- server-side notification eligibility.

It deliberately does **not** design a general preference platform, migrate meal history, change authentication, or redesign Profile.

### In scope

- New `user_food_preferences` resource.
- New `food_preference_mutations` idempotency ledger.
- `commit_food_preferences` RPC with CAS.
- Legacy backfill from `profiles`.
- Local owner-scoped sync metadata and outbox.
- Explicit conflict resolution.
- Notification reads from one committed document.
- Rollout and rollback.
- Tests and acceptance criteria.

### Out of scope

- B0.9 implementation.
- B1.
- Recipe, nutrition or quantity changes.
- Authentication changes.
- Notification copy redesign.
- Migrating completed meals, cooking stats or notification preferences.
- Deleting legacy profile columns.

---

## 2. Repository evidence

The following is the actual current behavior. No component is assumed production-ready because an interface exists.

| # | Component | File / symbol | Current behavior | Proposed behavior | Dependency | Risk |
|---|---|---|---|---|---|---|
| 1 | Profile table | `supabase/migrations/0001_ruchi_init.sql` → `public.profiles` | One row per `auth.users`; `diet_preference` text; `extras jsonb`; client owns update | Keep as legacy mirror for old clients; new food authority lives in `user_food_preferences` | Migration 0008 | Two writable copies can diverge |
| 2 | Profile RLS | 0001 → `profiles_select_own`, `profiles_insert_own`, `profiles_update_own` | Authenticated user can select/insert/update own row | Keep for legacy profile basics; revoke direct food authority from this path | New policies | Old clients remain able to write the mirror |
| 3 | Profile grants | 0001 → `grant select, insert, update on public.profiles to authenticated` | Client can upsert the row | Keep for non-food fields; new food table grants only SELECT to authenticated | Migration 0008 | A stale client can write legacy allergy fields |
| 4 | Profile timestamp | 0001 → `profiles.updated_at` default; `src/lib/auth/supabase-data.ts` `upsertProfile` | Client writes `updated_at: new Date().toISOString()` | Ignore for ordering; use server revision only | None | Clock skew and forged time |
| 5 | Profile read | `src/lib/auth/supabase-data.ts` `fetchProfile` | Reads `diet_preference`, `extras.allergies`; ignores `extras.allergyStatus` | Read food slice from `user_food_preferences`; use profile only for display name and non-food fields | New read function | UI/server disagreement until swapped |
| 6 | Profile write | `src/lib/auth/supabase-data.ts` `upsertProfile` | Unconditional full-row upsert, including all prefs and `extras` | Split: basics update must not carry the food slice; food writes go through RPC | Store refactor | A stale full upsert can erase the mirror |
| 7 | Local prefs | `src/lib/types/index.ts` `UserPreferences`; `AllergyPreferenceStatus` | `diet`, `allergies`, optional `allergyStatus` | Keep UI shape; add sync metadata separately | Envelope schema v3 | Mixing sync state into `prefs` would be ambiguous |
| 8 | Local persistence | `src/lib/store/persistence/envelope.ts` `OwnerSnapshot`, `normalizeSnapshot` | One owner partition per account; `revision` is per-device envelope write | Add `foodPreference` sync block to each owner partition | Local migration | Must not confuse envelope revision with server revision |
| 9 | Store preference write | `src/lib/store/index.ts` `setPrefs` | Merges prefs, clears conflict on allergy edit, schedules profile push | Update local draft, mark dirty, notify food outbox; conflict requires explicit resolution | New store slice | Current implicit conflict clearing is unsafe |
| 10 | Profile debounce | `src/lib/store/index.ts` `scheduleProfilePush` | Captures full prefs, 1.2 s timer, account-id check, blocks while `serverAllergyStatus` set | Keep for non-food profile basics only; never for food slice | Outbox design | Reusing it for food would repeat the bug |
| 11 | Sign-in reconciliation | `src/lib/store/index.ts` `signInToPartition`, `serverPrefsForReview`, `sameAllergies` | Compares arrays only, at sign-in only; fresh device forces review | Read committed revision; adopt clean server state; conflict on dirty state | New sync coordinator | Current code cannot see server confirmation |
| 12 | Adoption | `src/lib/store/persistence/adoption.ts` `decideAdoption`; `index.ts` `adoptPartition` | Created account may adopt unowned partition; source released after verified copy | Same policy; adopted sync block starts at expected revision 0 | Envelope v3 | Race with another device's first commit |
| 13 | Account switch | `src/lib/store/index.ts` `signOutToUnclaimed`, `loadPartition` | Suspends writes, neutralises fields, freezes partition | Freeze outbox and guard in-flight responses by owner/account | Outbox design | A response can land after switch |
| 14 | Allergen registry | `src/lib/food/allergens.ts` `ALLERGENS`, `SUPPORTED_ALLERGEN_IDS` | 10 canonical IDs; unknown preserved | Server must have the same registry; unknown → `unrecognized` | Registry table / seed | Client/server drift |
| 15 | Review derivation | `src/lib/food/allergens.ts` `allergyPreferenceState`, `inspectAllergySelection` | Unknown forces unrecognized; missing marker needs review | Server re-derives the same invariants | RPC validation | Client-only enforcement is insufficient |
| 16 | Recommendation policy | `src/lib/food/recommendation-policy.ts` `browseCatalog`, `evaluateCooking` | `needs_review` browses diet-compatible; cooking blocked | Unchanged; consume authoritative review state | Store sync | Local draft must not be presented as confirmed |
| 17 | Notification types | `src/lib/notifications/pipeline.ts` `PreferenceRead`; `opportunities.ts` `PreferenceAvailability` | `ok`, `legacy`, `needs_review`, `unrecognized`, `unavailable` | Add `missing`/schema-invalid; read one document | New fetch function | Status ambiguity |
| 18 | Notification read | `pipeline.ts` `fetchDiet`, `fetchAllergies` | Two independent reads from `profiles` | One read from `user_food_preferences` | Migration | Split revisions |
| 19 | Notification gate | `opportunities.ts` `generateOpportunities` | Requires `preferences.status === "ok"` | Same gate; `ok` only from valid committed document | None | Must not fall back |
| 20 | Scheduled run | `src/app/api/notifications/run/route.ts` | Batches opted-in users; calls `processUser` | Unchanged shell; new pipeline read | Notification change | Service role must not bypass eligibility |
| 21 | Check-now | `src/app/api/notifications/check-now/route.ts` | Authenticated caller; calls `processUser` | Same | Notification change | Must use identical gate |
| 22 | Existing migration style | `supabase/migrations/0003_cooking_stats.sql`, `0006_notification_ledger.sql` | `security definer`, explicit `search_path`, RLS, explicit grants | Follow same style for 0008 | Migration review | Inconsistent security posture |
| 23 | Local DB verification | `supabase/tests/verify-0006.sh`, `local_emulation.sql` | Throwaway Postgres, `auth.uid()` GUC, role `authenticated` | Extend for 0008 | Test harness | No production DB access in this phase |

### Actual schema findings

- `profiles` has no food-preference revision, no mutation identity, no conflict guard and no server-owned `updated_at` trigger.
- `profiles.updated_at` is written by `upsertProfile` from the browser clock.
- `profiles` RLS allows the authenticated client to update every column, including `diet_preference` and `extras`.
- `fetchProfile` does **not** select or interpret `extras.allergyStatus`; `allergyState` is `legacy`/`ready`/`unrecognized` based only on the array.
- `serverPrefsForReview` forces `needs_review` for any server-loaded prefs.
- `setPrefs` clears `serverAllergyStatus` when `p.allergies` is defined or the status is confirmed.
- `scheduleProfilePush` captures the whole `prefs` object; a budget edit carries allergies.
- `processUser` reads diet and allergies from two independent queries.
- No existing migration creates a food-preference revision table or CAS function.

These are the concrete gaps B0.8 addresses.

---

## 3. Domain model

### 3.1 Persisted status vs derived status

Do not use one field for retrieval, confirmation and synchronization.

```ts
/** Persisted review state. `unavailable` and `conflict` are never persisted. */
export type FoodPreferenceReview =
  | "needs_review"
  | "confirmed_none"
  | "confirmed_selection"
  | "unrecognized";

/** Runtime read outcome. Never stored in the preference row. */
export type FoodPreferenceReadStatus =
  | "ok"
  | "missing"
  | "legacy"
  | "unavailable"
  | "unsupported_schema";

/** Runtime sync state. Never stored in the preference row. */
export type FoodPreferenceSyncStatus =
  | "local"        // guest partition; no server document exists
  | "synced"
  | "pending"
  | "offline"
  | "conflict"
  | "unavailable";
```

The required states are covered as follows:

| Required state | Where it lives |
|---|---|
| `synced` | derived sync status |
| `pending` | derived sync status |
| `offline` | derived sync status |
| `conflict` | derived sync status |
| `needs_review` | persisted review state |
| `unrecognized` | persisted review state |
| `unavailable` | derived read/sync status |

### 3.2 Persisted document

```ts
export interface FoodPreferenceDocument {
  userId: string;
  revision: number;                 // server-assigned, >= 1
  schemaVersion: 1;
  diet: "vegetarian" | "eggetarian" | "non-vegetarian" | null;
  allergies: string[];              // raw, exact, order-preserving
  review: FoodPreferenceReview;
  confirmationGeneration: 0 | 1 | 2;
  contentHash: string;
  lastMutationId: string | null;
  createdAt: string;                // server timestamp
  updatedAt: string;                // server timestamp
  conflictBlocked: boolean;
  conflictBlockedAt: string | null;
}
```

`confirmationGeneration`:

- `0` — never explicitly confirmed, or legacy with no valid marker.
- `1` — backfilled from a valid B0.6 marker; not sufficient for B0.8 notifications.
- `2` — confirmed through the CAS RPC; required for notifications.

This gate prevents a backfilled confirmed row from being used while an old client can still change only the legacy mirror.

`diet` is nullable **only** for legacy rows that never stored a valid diet. A new RPC commit requires a non-null diet. Notifications reject `diet === null`.

### 3.3 Draft and outbox

```ts
export interface FoodPreferenceDraft {
  diet: FoodPreferenceDocument["diet"];
  allergies: string[];
  review: FoodPreferenceReview;
  schemaVersion: 1;
}

export interface PendingFoodMutation {
  mutationId: string;              // UUID v4, generated per send
  accountId: string;               // canonical account id
  ownerKey: string;                // owner partition key
  expectedRevision: number;
  schemaVersion: 1;
  document: FoodPreferenceDraft;
  fingerprint: string;             // canonical request fingerprint
  createdAtDevice: number;         // display/diagnostics only
  attempts: number;
  lastAttemptAt: number | null;
  nextRetryAt: number | null;
  lastError: string | null;        // code only, never allergen values
}

export interface FoodPreferenceSync {
  serverDocument: FoodPreferenceDocument | null;
  serverRevision: number;
  draft: FoodPreferenceDraft | null;
  draftDirty: boolean;
  inFlight: PendingFoodMutation | null;
  conflict: {
    server: FoodPreferenceDocument;
    draft: FoodPreferenceDraft;
    detectedAt: number;
  } | null;
  lastSuccessfulSyncAt: number | null;
}
```

Persisted inside the owner partition. `serverRevision` is the server revision, not the local envelope revision.

---

## 4. Validity rules

| Rule | Client | Server |
|---|---|---|
| `confirmed_none` ⇒ `allergies.length === 0` | yes | yes, reject invalid commit |
| `confirmed_selection` ⇒ `allergies.length > 0` | yes | yes, reject invalid commit |
| Unknown ID ⇒ `unrecognized` | yes | yes, derive and store |
| No aliases, case folding or trimming into another allergen | yes | yes |
| Missing marker / absent field | `needs_review` | backfill `needs_review` |
| Empty array never proves confirmation | yes | yes |
| `diet` required for new commit | yes | yes |
| Raw IDs preserved exactly | yes | yes |
| Max array length | 64 | 64, reject larger |
| Max ID length | 64 | 64, reject larger |
| Duplicate IDs | preserved; no silent dedupe | preserved; no silent dedupe |

---

## 5. Write path after B0.8

```
Profile allergy action
  → local draft updated + persisted in owner partition
  → food outbox marks dirty
  → commit_food_preferences(mutationId, expectedRevision, document)
      → committed  → update serverDocument/revision, clear dirty
      → conflict   → preserve draft, show both, block automatic retry
      → network    → retry same mutation id
      → invalid    → show error, do not change server
```

`upsertProfile` remains for display name and non-food fields. It must not be used for the food slice. The profile debounce must not carry allergies, diet or review.

---

## 6. Read path after B0.8

```ts
fetchFoodPreference(): Promise<
  | { status: "ok"; document: FoodPreferenceDocument }
  | { status: "missing" }
  | { status: "legacy" }
  | { status: "unsupported_schema"; version: number }
  | { status: "unavailable"; reason: "db_error" | "network_error" | "malformed" }
>
```

- `missing` means no row, not “no allergies.”
- `legacy` means the backfill has not produced a usable row for an old profile.
- `unsupported_schema` suppresses writes and notifications until the client supports it.
- The store applies a clean server document only when the local draft is not dirty.
- A dirty local draft plus a newer server revision becomes a conflict.

---

## 7. Ownership model

| Transition | Rule |
|---|---|
| Guest → guest | Local draft only; no server mutation |
| Guest → created verified account | Existing adoption policy may copy the unowned partition; `serverRevision` starts at 0; first commit expects 0 |
| Guest → linked account | No adoption; guest data stays in its partition |
| Guest → unverified | No adoption; existing dedicated partition behavior |
| Account A → account B | Cancel timers; freeze A partition; never send A's outbox under B |
| Sign-out | Freeze A partition; cancel retries; in-flight response applied only if the same account/owner remains active |
| Account deletion | Purge the owner partition, sync block, outbox and conflict copies |
| Same-owner refresh | Keep partition; reconcile with server revision |
| Multiple devices | Same account, separate partitions; CAS resolves ordering |

No pending mutation may be reused across accounts. A mutation id is globally unique per send; the server additionally scopes it by `(user_id, mutation_id)`.

---

## 8. Conflict semantics

A conflict is **not** an invitation to merge automatically.

Allowed user choices:

1. **Use account version** — adopt the server document; discard the local draft.
2. **Review and replace** — keep the draft, require explicit confirmation, commit with `expectedRevision = current server revision`.
3. **Choose manually** — edit the draft, confirm, commit.

Automatic union or intersection is prohibited because:

- intersection can silently drop an allergen the user selected;
- union can assert allergies the user did not select;
- either operation can change a confirmed state without explicit review;
- the safety consequence of a wrong list is not symmetric with convenience.

If another revision lands while the conflict UI is open, the resolution commit conflicts again; the UI refreshes the server copy and repeats. The draft is never discarded automatically.

---

## 9. Notification contract

`processUser` must obtain diet, allergies, review and revision from **one** `user_food_preferences` row.

Eligibility requires all of:

- row exists;
- `schema_version = 1`;
- `revision >= 1`;
- `review ∈ {confirmed_none, confirmed_selection}`;
- array shape matches review;
- every identifier is in the server registry;
- `confirmation_generation >= 2`;
- `conflict_blocked = false`;
- row read succeeded.

Any failure suppresses. There is no legacy fallback and no unfiltered recommendation path.

The pipeline must re-check the preference revision immediately before claiming a notification ledger slot. A DAO check without atomicity is not sufficient for a hard guarantee; the security/notification design proposes an atomic claim helper and documents the remaining race.

---

## 10. Migration shape

Proposed migration number: `0008_food_preference_revisions.sql` (design only; not created).

It adds:

- `public.user_food_preferences`;
- `public.food_preference_mutations`;
- `public.food_preference_migration_audit` (counts only, no raw allergen lists);
- `public.is_known_food_allergen(text)`;
- `public.commit_food_preferences(...)`;
- `public.resolve_food_preference_conflict(...)` or a resolution flag on the commit;
- backfill;
- RLS, grants, indexes, triggers.

No existing migration file is edited.

---

## 11. Acceptance criteria

- [ ] Every accepted write increments the server revision by exactly one.
- [ ] A client cannot submit a revision number; only an expected revision.
- [ ] Two writers from revision N produce exactly one N+1.
- [ ] A stale writer receives the current document and cannot change it.
- [ ] A duplicate mutation id with the same payload returns the original outcome.
- [ ] A duplicate mutation id with a different payload is rejected as `mutation_reused`.
- [ ] A commit lost after server success is recoverable by retrying the same id.
- [ ] Offline drafts survive restart and sign-out.
- [ ] A→B never sends A's pending mutation.
- [ ] Guest adoption cannot overwrite an existing revision.
- [ ] Unknown IDs are preserved and force `unrecognized`.
- [ ] Legacy profiles become revision 1 `needs_review` unless a valid B0.6 marker is present.
- [ ] Notifications use one committed document and suppress on any ambiguity.
- [ ] Old unconditional profile upserts cannot change the authoritative revision.
- [ ] Conflict copies survive a crash.
- [ ] No service-role path bypasses eligibility.
- [ ] No log records raw allergy selections.

---

## 12. Open decisions

These are intentionally unresolved and must be approved before implementation:

1. **Allergen registry storage**: SQL constant vs `food_allergen_registry` table (recommended table for future IDs).
2. **Hash function**: built-in `md5` (no extension) vs `pgcrypto` SHA-256. Hash is integrity/diagnostics, not security.
3. **Mutation retention**: 90 vs 180 days; no cleanup until a decision.
4. **Conflict guard scope**: mark `conflict_blocked` on every CAS conflict (recommended) vs only explicit user conflict.
5. **Confirmation generation gate**: require B0.8 confirmation (`generation >= 2`) before notifications (recommended) vs allow backfilled generation 1.
6. **Profile split**: add `upsert_profile_basics` RPC vs column-only updates from the client.
7. **Outbox storage**: nested in `OwnerSnapshot` (recommended) vs a separate owner-keyed storage document.
8. **Notification claim atomicity**: new claim RPC vs re-read plus ledger insert (recommended RPC for the hard guarantee).
9. **Retention of conflict copies**: until resolved, or a bounded 30-day recovery window.
10. **Diet null handling**: permit backfilled null only, or reject all nulls and use `needs_review` with a separate nullable field.

---

## 13. Dependency order

```
0008 schema + registry + functions
        ↓
backfill + audit
        ↓
read-only shadow comparison
        ↓
authoritative read (UI still legacy writes)
        ↓
CAS write + local outbox
        ↓
conflict UI
        ↓
notification read + atomic claim
        ↓
retire legacy food writes
```

Each arrow is a gate. No stage may assume the next is deployed.

---

## 14. Files that will be affected in implementation (not now)

- `supabase/migrations/0008_food_preference_revisions.sql` (new)
- `supabase/tests/verify-0008.sh` (new)
- `src/lib/auth/supabase-data.ts`
- `src/lib/store/index.ts`
- `src/lib/store/persistence/envelope.ts`
- `src/lib/store/persistence/storage.ts`
- `src/lib/store/persistence/adoption.ts`
- `src/lib/food/allergens.ts` (shared registry / derivation)
- `src/lib/notifications/pipeline.ts`
- `src/lib/notifications/opportunities.ts`
- `src/app/api/notifications/run/route.ts`
- `src/app/api/notifications/check-now/route.ts`
- relevant tests

No file in this list is modified by B0.8.
