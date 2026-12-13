# RUCHI — Phase B0.7 Architecture

## Cross-Device Allergy Preference Consistency

Date: 2026-11-15<br>
Mode: architecture and design only — no implementation<br>
Status: proposed for review

---

## 1. Executive decision

**Recommended target: Design A — server-authoritative preference revisions with compare-and-swap commits.**

The server owns a monotonically increasing revision for a small food-preference document (diet + allergies + review state). Every client write names the revision it read. The database accepts exactly one write per revision, assigns the next revision itself, and rejects stale writes with a conflict response containing the authoritative document. Clients keep an offline draft and a persisted outbox; they never overwrite a newer confirmed preference automatically. Notifications read only the committed revision and suppress whenever that document is absent, legacy, unrecognized, malformed or unreadable.

**Immediate fallback if the server migration is delayed: Design C.** Keep the current schema, but treat personalized food notifications as disabled unless the server can prove a current, shape-valid review state. C is a containment measure, not a synchronization design.

Design B — a revision envelope inside `profiles.extras` with conditional updates — is a credible no-migration step, but it cannot make the server assign the revision without a database function, and therefore cannot make notification eligibility fully authoritative. It is retained as an implementation stepping stone, not as the target.

---

## 2. What exists today

### 2.1 Storage and ownership

| Layer | Current shape | Relevant behavior |
|---|---|---|
| Local persistence | `ruchi.store.v2` envelope, owner partitions, `revision` per device write | `src/lib/store/persistence/envelope.ts` |
| Owner selection | `local:unowned`, `user:<uuid>`, `legacy:<raw>` | `owner-key.ts`, `index.ts` |
| Local prefs | `UserPreferences` with `allergies` and `allergyStatus` | `src/lib/types` |
| Server profile | `profiles` columns plus JSON `extras` | `src/lib/auth/supabase-data.ts` |
| Server allergy marker | `extras.allergyStatus` | added in B0.6 |
| Notification read | `extras.allergies` + `extras.allergyStatus` | `src/lib/notifications/pipeline.ts` |

The local envelope `revision` is **not** a preference revision. It advances on every owner-partition write and exists to detect stale storage writes on one browser. It does not identify a preference version across devices.

The server profile has an `updated_at`, but `upsertProfile` writes it from the **client clock**:

```ts
row.updated_at = new Date().toISOString();
```

It therefore cannot establish ordering. The brief is correct: timestamps alone must not be treated as proof of preference ordering.

### 2.2 Current write path

1. A preference edit calls `setPrefs`.
2. `setPrefs` merges into the in-memory prefs and immediately persists the owner partition locally.
3. `scheduleProfilePush` captures the whole `prefs` object and a 1.2 s timer.
4. When the timer fires, `upsertProfile` sends a full profile row.
5. The server performs an unconditional upsert.

There is no expected revision, no compare-and-swap, no mutation id, no server-assigned version and no durable outbox. A stale device therefore overwrites a newer confirmed preference.

### 2.3 Current conflict handling

On a returning owner, `signInToPartition` calls `fetchProfile` and compares local and server **allergy arrays only**:

- equal → no conflict marker;
- different → stores both, forces local `needs_review`, sets `serverAllergyStatus`, and blocks profile pushes;
- profile read fails → local `needs_review`, `syncError`, no push;
- missing server allergy field → `legacy` conflict.

This is useful, but incomplete:

- it runs only at sign-in / owner transition;
- it does not compare confirmation state, revision or diet;
- `fetchProfile` does not read `extras.allergyStatus` at all;
- a device already signed in never notices a remote change;
- clearing the marker on a local allergy edit is treated as conflict resolution;
- there is no server-enforced protection against a stale push.

### 2.4 Current notification path

`fetchAllergies` requires the B0.6 marker, and `generateOpportunities` returns no candidates unless `preferences.status === "ok"`. Both scheduled `/api/notifications/run` and user-triggered `/api/notifications/check-now` call the same `processUser`.

This fails closed for missing markers and read failures. It does **not** detect:

- a stale confirmed snapshot that overwrote a newer one;
- a server marker that no current client has acknowledged;
- a profile marker that is valid JSON but semantically out of date;
- a device holding an uncommitted `needs_review` while the server holds an older `confirmed_*`.

### 2.5 Current divergence examples

| Situation | Current result | Risk |
|---|---|---|
| Device A confirms `peanut`, server rev unknown | A pushes marker + array | Server has no ordering proof |
| Device B was offline with `milk` | B reconnects and pushes `milk` | A's newer confirmation is silently lost |
| Device A stays signed in; B changes allergies | A never refetches | A's next edit can overwrite B |
| Fresh device loads server profile | `serverPrefsForReview` forces `needs_review` | UI blocks cooking while notifications may send |
| Two tabs, same account | Local envelope accepts newer envelope revision | Same-partition edits can still lose an update |
| Server marker removed by an old client | Notifications suppress | Safe, but unexplained to the user |
| Client clock is wrong | `profiles.updated_at` is wrong | Timestamp-based merge would be unsafe |

---

## 3. Invariants the design must preserve

1. **Explicit confirmation is a user event, not an inference.** An empty array, a successful read, a page load or a clock value never confirms allergies.
2. **Revisions are server-assigned and strictly monotonic per account.**
3. **A write is accepted only against the revision it read.** Stale writes are rejected, never merged implicitly.
4. **A conflict preserves both versions until the user resolves it.**
5. **No personalized food notification without an authoritative, shape-valid confirmed state.**
6. **Unknown allergen identifiers are preserved, surfaced and suppressed, never dropped or coerced.**
7. **Legacy data is review-required, not assumed safe.**
8. **Account boundaries are absolute.** A pending write for account A can never be sent under account B.
9. **Offline edits are durable and replay exactly once.**
10. **Timestamps are metadata, not ordering authority.**
11. **A stale device may not silently overwrite a newer confirmed preference.**
12. **Failure to read or validate the authoritative preference suppresses notifications.**

---

## 4. Canonical preference document

The versioned slice is deliberately small:

```ts
interface FoodPreferenceDocument {
  diet: "vegetarian" | "eggetarian" | "non-vegetarian";
  allergies: string[];              // raw identifiers, order-preserving
  review: "needs_review" | "confirmed_none" | "confirmed_selection" | "unrecognized";
  revision: number;                 // server-assigned
  updatedByDevice: string;          // opaque per-install id
  contentHash: string;              // hash of diet + sorted allergies + review
  committedAt: string;              // server time, display only
}
```

Rules:

- `confirmed_none` requires `allergies.length === 0`.
- `confirmed_selection` requires `allergies.length > 0`.
- `unrecognized` is derived whenever any stored identifier is outside the server's canonical allergen registry.
- A client may request `confirmed_selection`; the server re-derives `unrecognized` and stores that instead if an identifier is unknown.
- `contentHash` is computed over canonical JSON. It is an integrity/equality check, not an ordering mechanism.
- `updatedByDevice` is for diagnosis and conflict copy, never authorization.
- `committedAt` is server-generated and never used for ordering.

The existing local `UserPreferences` remains the UI shape. The sync layer adds metadata rather than changing every consumer.

---

## 5. Design A — server-authoritative preference revision

### 5.1 Components

```
┌────────────────────┐        ┌─────────────────────────────┐
│ Local owner         │        │ Server                       │
│ partition           │        │                              │
│  prefs              │        │  profile_food_preferences    │
│  prefsSync {        │◄──────►│   user_id, revision, payload │
│    baseRevision,    │  RPC   │   review, content_hash       │
│    dirty,           │        │   updated_by_device          │
│    pendingMutation, │        │   committed_at               │
│    conflict         │        │                              │
│  }                  │        │  preference_mutations        │
│  outbox[]           │        │   (idempotency log)          │
└────────────────────┘        └──────────────┬───────────────┘
                                             │ read committed row
                                  ┌──────────▼───────────┐
                                  │ Notification pipeline│
                                  │ eligible only if      │
                                  │ review confirmed &    │
                                  │ revision valid        │
                                  └──────────────────────┘
```

### 5.2 Server schema (future phase)

Proposed tables:

```sql
create table profile_food_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  diet text not null,
  allergies jsonb not null,
  review text not null,
  content_hash text not null,
  updated_by_device uuid not null,
  committed_at timestamptz not null default now()
);

create table preference_mutations (
  user_id uuid not null references auth.users(id) on delete cascade,
  mutation_id uuid not null,
  resulting_revision bigint not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, mutation_id)
);
```

RLS:

- users may `select` their own preference row;
- direct `insert`/`update` is revoked;
- writes go through a `security definer` function that checks `auth.uid()`.

### 5.3 Commit function

```
commit_food_preferences(
  expected_revision bigint,
  mutation_id uuid,
  device_id uuid,
  diet text,
  allergies jsonb,
  requested_review text
) returns committed document or conflict
```

Transaction:

1. Resolve caller from `auth.uid()`; reject if absent.
2. Look up `(user_id, mutation_id)`; if present, return its stored response (idempotent replay).
3. `select ... for update` the current preference row.
4. If no row, current revision is `0`.
5. If `expected_revision != current revision`, return `409 conflict` with the current committed document. Do not write.
6. Validate diet and allergen identifiers. Unknown identifiers force `review = unrecognized`; they are preserved.
7. Enforce the review/array invariant. An invalid claim becomes `needs_review`, never a confirmation.
8. Compute the next revision **on the server**: `current.revision + 1`, or `1` on first insert.
9. Write the row, `committed_at = now()`, `updated_by_device = device_id`.
10. Insert the mutation receipt with the response.
11. Return the committed document.

Concurrent commits at the same revision: the row lock plus the equality check means one commits and the others receive the new revision as a conflict. No client clock participates.

### 5.4 Local envelope

The owner snapshot gains a sync block (local schema migration, not a cloud migration):

```ts
interface PreferenceSyncState {
  serverRevision: number;          // last committed revision known
  baseRevision: number;            // revision this draft was based on
  localSequence: number;           // device-local monotonic edit counter
  dirty: boolean;
  pending?: {
    mutationId: string;
    baseRevision: number;
    document: FoodPreferenceDocumentDraft;
    createdAtDevice: number;
  };
  conflict?: {
    localDraft: FoodPreferenceDocumentDraft;
    server: FoodPreferenceDocument;
    detectedAt: number;
  };
  lastServerReadAt?: number;       // diagnostic only
}
```

`localSequence` gives deterministic ordering **within one device**. It is not compared across devices and is never used for notification eligibility.

The outbox lives inside the owner partition, so switching accounts cannot leak a pending write. `persistenceReady` gating already prevents writes during owner transitions; the outbox must follow the same rule.

### 5.5 Client sync states

```mermaid
stateDiagram-v2
  [*] --> Clean
  Clean --> Dirty: local edit
  Dirty --> Syncing: online + authenticated
  Syncing --> Clean: commit accepted
  Syncing --> Conflict: 409 stale base
  Syncing --> Offline: network/5xx
  Offline --> Syncing: reconnect / retry
  Conflict --> Clean: user chooses server
  Conflict --> Syncing: user explicitly replaces with draft
  Clean --> Dirty: remote revision ahead + local edit
  Clean --> Clean: remote revision ahead, adopt server
```

Rules:

- **Clean + remote ahead:** adopt the committed server document. This is how a server confirmation made on another device becomes visible here. The UI may say “Confirmed on another device.”
- **Dirty + remote ahead:** conflict. Do not adopt and do not overwrite. Preserve the local draft.
- **Conflict:** notifications are unaffected server-side because the server still holds a valid committed revision, but the local UI must not present the local draft as authoritative. The local review state becomes `needs_review` until resolved.
- **Offline:** the local draft can still drive local browsing/cooking if it was explicitly confirmed on this device, but no notification eligibility changes until a commit is accepted. The UI must say “Saved on this device — not synced.”
- **Retry:** same `mutationId` is reused. The server returns the prior result instead of applying twice.

### 5.6 Conflict resolution

Profile shows:

```
Account: peanut, confirmed 2 hours ago (revision 12)
This device: milk, confirmed yesterday (based on revision 9)
```

Actions:

1. **Use account version** — discard the local draft, adopt revision 12, clear conflict.
2. **Review and replace** — keep the local draft, require the user to confirm the allergy selection, then commit with `expected_revision = 12`. This is an intentional, explicit overwrite and creates revision 13.
3. **Merge manually** — select identifiers, confirm, then commit against 12.

There is no automatic merge and no “newest timestamp wins.”

### 5.7 Offline behavior

- Every offline edit persists locally and sets `dirty`.
- A single pending mutation is retained per owner; successive offline edits replace the document but keep the earliest `baseRevision`. Reusing the same mutation id for the coalesced draft is acceptable only if the server treats the latest payload for an uncommitted mutation as the one to apply; simpler and safer is a fresh mutation id per coalesced send, with the old one never sent.
- On reconnect, sync runs on app focus, `syncNow`, sign-in, and a bounded retry schedule with jitter.
- If the server is unreachable, retry later. Never fall back to an unconditional upsert.
- If the app closes before the debounce, the local draft is still durable; on next launch `dirty` is visible and sync resumes.
- If the user signs out with a dirty draft, it stays frozen in that account's partition. A different account cannot send it.

### 5.8 Account switching and guest adoption

- The sync block and outbox are owner-scoped. `loadPartition` continues to suspend persistence during the switch.
- A pending mutation must be re-checked against the active account id immediately before sending, just as the current profile debounce does.
- The existing adoption policy remains: only a **created** account with a free destination may adopt the device kitchen. The adopted partition starts with `serverRevision = 0` and a draft.
- If the server account still has revision 0, the draft commits as revision 1.
- If the server account already has revision > 0 (for example another device seeded it during the race), adoption produces a conflict, not an overwrite. Both documents are shown.
- `linked`, `unverified` and `unavailable` identities never adopt, unchanged from current policy.

### 5.9 Legacy profiles

- A profile without a preference row is considered **revision 0, review `needs_review`**.
- Backfill during migration:
  - if `extras.allergies` is a valid array and `extras.allergyStatus` matches `confirmed_none`/`confirmed_selection`, create revision 1 with that state;
  - otherwise create revision 1 with `review = needs_review`;
  - unknown identifiers become `unrecognized`;
  - an invalid/missing diet is stored as `needs_review` for notification purposes (do not invent a diet for safety decisions).
- Existing local confirmed state is **not** auto-committed at sign-in. It becomes a draft with base revision 0. The user sees the account has no confirmed preferences and can commit the device values explicitly. This avoids silently overwriting a server that may have been populated by another device between migration and sign-in.
- Pre-B0.7 clients that write the old columns cannot create a revision. Their writes do not update `profile_food_preferences`, so notifications continue to read the last committed revision. During rollout, the notification path must ignore legacy columns when a preference row exists.

### 5.10 Unknown identifiers

- Raw identifiers are stored.
- The server derives `unrecognized` from its canonical registry, regardless of the client's requested review.
- `unrecognized` is notification-ineligible.
- The client may remove unknown identifiers or add a supported one. Removing the last unknown still requires an explicit confirmation before `confirmed_none`/`confirmed_selection`.
- New allergen IDs require a server registry update first. A newer client cannot make its own identifier trusted by assertion.

### 5.11 Notification eligibility

```
eligible =
  preference row exists
  AND revision >= 1
  AND review ∈ { confirmed_none, confirmed_selection }
  AND array satisfies review
  AND every identifier is known
  AND the row was read successfully
```

No timestamp freshness check is needed for ordering, because the revision is authoritative. Read failures, missing rows, malformed payloads and unknown identifiers all suppress.

The pipeline should fetch diet and allergies from the **same committed revision**, not from separate columns, so a notification cannot combine a new diet with an old allergy state.

### 5.12 Separating food-preference writes from profile writes

A revisioned food slice only works if unrelated profile writes cannot carry a stale copy of it.

Rules:

- `upsertProfile` must stop writing `extras.allergies`, `extras.allergyStatus` or `diet_preference` as part of a display-name or unrelated-preference update.
- The only writer of the food slice is `commit_food_preferences`.
- The RPC may mirror the committed values into the legacy `profiles` columns and `extras` inside the same transaction, so old clients still see a coherent snapshot. The revisioned row remains authoritative.
- A display-name or non-food preference write must preserve the existing legacy mirror fields, or update only its own columns. It must never send a full `extras` object assembled from stale local preferences.
- Sign-in reads food fields from `profile_food_preferences`. It may read display name and non-food preferences from `profiles`.
- An old client can overwrite the legacy mirror; it cannot advance the revision. New clients and notifications ignore the mirror once a revisioned row exists.

This split is the main reason Design A needs a migration: it removes the current single-upsert path that mixes display name, food preferences and unrelated fields.

---

## 6. Design B — versioned local/server preference envelope

### 6.1 Shape

Keep the table. Add to `extras`:

```json
{
  "allergies": ["peanut"],
  "allergyStatus": "confirmed_selection",
  "preferenceRevision": 12,
  "preferenceHash": "sha256:…",
  "preferenceParentRevision": 11,
  "preferenceDeviceId": "…",
  "preferenceMutationId": "…",
  "preferenceCommittedAt": "2026-11-15T…"
}
```

A write uses a conditional update:

```
UPDATE profiles
SET extras = :next
WHERE id = auth.uid()
  AND extras->>'preferenceRevision' = :expected
```

If no row is updated → conflict, read current and show both. A null/missing revision is treated as 0 on first write.

### 6.2 Strengths

- No cloud schema migration.
- Works with offline drafts and a local outbox.
- Protects honest stale clients from overwriting a newer revision.
- Supabase/PostgREST supports a JSON-path filter in principle, so a CAS-shaped update may be possible without a function.

### 6.3 Weaknesses

- **The client computes the next revision.** A buggy or modified client can write any revision. The database does not assign monotonic order.
- A conditional update must be proven atomic under concurrent requests. If the JSON filter is not evaluated under a row lock in the deployed stack, the CAS is illusory.
- Old clients overwrite the whole `extras` object and erase revision metadata. The server can fail closed, but the user loses sync state.
- Direct `INSERT` races for a first profile require `ON CONFLICT` handling and can produce duplicate/failed writes.
- JSON indexing and size are manageable here, but field-level updates are brittle.
- Notifications cannot fully trust the revision. At best they can require a hash and a marker; a stale confirmed envelope can still overwrite a newer one.
- Every future preference field must be added to the envelope or split authority returns.

### 6.4 Verdict

Use B only as a transitional protocol if a database migration cannot ship. It improves honest-client behavior but does not meet the authoritative-server requirement.

---

## 7. Design C — conservative notification suppression until synchronization is confirmed

### 7.1 Shape

Keep the current schema and last-write-wins profile. Disable personalized food notifications unless the server can prove a **current, explicit, shape-valid** confirmation. Possible implementations:

- simplest: suppress all personalized food notifications until Design A ships;
- stricter marker: require `allergyStatus` plus a server-generated confirmation receipt bound to a hash of the array;
- session gate: require a recent authenticated confirmation event and suppress after any profile write that changes the array without a new receipt.

### 7.2 Strengths

- Lowest implementation cost.
- No migration.
- Maximum fail-closed safety.
- Can ship immediately as a containment measure.

### 7.3 Weaknesses

- Does not synchronize devices.
- Does not stop a stale device from overwriting a newer confirmed array.
- A hash-bound receipt can still be replayed with an older confirmed snapshot because there is no ordering proof.
- Suppressing all notifications may be a product regression; requiring frequent re-confirmation is user-hostile.
- It hides the problem rather than resolving it.

### 7.4 Verdict

Acceptable as an interim kill switch or rollout guard. Not an architecture for cross-device consistency.

---

## 8. Why not timestamp-based last-write-wins

Rejected explicitly:

- `profiles.updated_at` is supplied by the client.
- Device clocks skew, are manually changed, and can be wrong after restore.
- A newer edit can carry an older timestamp.
- Time cannot distinguish “newer confirmed” from “stale confirmed.”
- Even a server timestamp alone cannot resolve concurrent writes without a revision or lock.

Server time may be displayed as “confirmed 2 hours ago.” It must never decide which document wins.

---

## 9. Migration and rollout plan (future, not this phase)

### Phase 0 — containment

- Keep B0.6 marker checks.
- Add an operational guard: if the server preference row is legacy/malformed/unrecognized, suppress notifications.
- No schema change.

### Phase 1 — additive schema

- Add `profile_food_preferences` and `preference_mutations`.
- Add the commit RPC and RLS/grants.
- Backfill every existing profile into revision 1 using the rules in §5.9.
- Do not remove legacy columns.

### Phase 2 — shadow writes

- New clients write the revisioned row and may continue mirroring legacy columns for old clients.
- Notification pipeline reads the revisioned row first; if absent, suppresses rather than falling back to legacy columns.

### Phase 3 — read authority

- Sign-in and sync read the revisioned row.
- Legacy columns become display-only or are removed from new writes.
- Conflict UI is enabled.

### Phase 4 — cleanup

- Remove dual writes after the old-client support window.
- Keep migration receipts and diagnostics.

Rollback:

- Old clients continue to read legacy columns; notifications stay suppressed for rows they cannot verify.
- The revisioned table is additive and can remain while the app rolls back.
- No data is deleted during rollback.

---

## 10. State diagrams

### 10.1 Review-state transitions

```mermaid
stateDiagram-v2
  [*] --> NeedsReview
  NeedsReview --> ConfirmedNone: explicit "no allergies" (empty)
  NeedsReview --> ConfirmedSelection: explicit selection (known IDs)
  NeedsReview --> Unrecognized: stored IDs outside registry
  Unrecognized --> NeedsReview: remove unknown IDs
  ConfirmedNone --> NeedsReview: any edit / remote conflict
  ConfirmedSelection --> NeedsReview: any edit / remote conflict
  ConfirmedSelection --> Unrecognized: server registry no longer recognizes an ID
  NeedsReview --> NeedsReview: read failure / legacy profile
  ConfirmedNone --> ConfirmedNone: clean re-sync
  ConfirmedSelection --> ConfirmedSelection: clean re-sync
```

“Any edit” means the local draft is unconfirmed until the user explicitly confirms again. A clean server re-sync may preserve confirmed state.

### 10.2 Sync-state transitions

```mermaid
stateDiagram-v2
  [*] --> Clean
  Clean --> Dirty: local change
  Dirty --> Syncing: authenticated + online
  Syncing --> Clean: accepted (revision +1)
  Syncing --> Conflict: rejected (stale base)
  Syncing --> Offline: network / 5xx
  Offline --> Syncing: retry
  Conflict --> Clean: use server
  Conflict --> Syncing: explicit replace
  Clean --> Clean: server ahead, no local changes
  Dirty --> Conflict: server ahead detected
```

### 10.3 Notification eligibility

```mermaid
flowchart TD
  A[Read committed preference row] --> B{Row exists and revision >= 1?}
  B -- no --> S[Suppress]
  B -- yes --> C{Review confirmed?}
  C -- no --> S
  C -- yes --> D{Array shape valid?}
  D -- no --> S
  D -- yes --> E{All IDs known?}
  E -- no --> S
  E -- yes --> F[Eligible for normal policy]
```

---

## 11. Acceptance criteria

### Ordering and conflict

- [ ] The server assigns every accepted revision; a client cannot choose it.
- [ ] Two clients committing from revision N: exactly one receives N+1, the other receives a conflict with the current document.
- [ ] No code path performs an unconditional food-preference upsert.
- [ ] A stale client cannot overwrite a newer confirmed document, even if its local clock is ahead.
- [ ] No merge uses `updated_at` or any client timestamp for ordering.

### Explicit confirmation

- [ ] `confirmed_none` and `confirmed_selection` are only produced by an explicit user action.
- [ ] Background sync preserves an already confirmed state without inventing a new confirmation.
- [ ] A page load, empty array or successful read never confirms.
- [ ] Removing the last allergy requires explicit confirmation.
- [ ] Confirmation is stored with a server-assigned revision and server `committed_at`.

### Offline

- [ ] Offline edits survive app restart and sign-out.
- [ ] They replay exactly once after reconnect.
- [ ] A replay never applies twice.
- [ ] A pending A-account edit is never sent under B.
- [ ] The UI distinguishes “saved on this device” from “synced to account.”

### Conflicts

- [ ] A conflict preserves both documents and blocks silent push.
- [ ] The UI shows account revision, device base revision and both allergy sets.
- [ ] “Use account” clears the local draft and adopts the server revision.
- [ ] “Replace” requires explicit confirmation and commits against the current server revision.
- [ ] A conflict does not delete either side.
- [ ] Recovery after a crash during conflict preserves the draft and the server copy.

### Notifications

- [ ] Missing row, legacy row, unknown IDs, malformed payload, read failure or review-required state suppress.
- [ ] Diet and allergies come from one committed revision.
- [ ] A stale confirmed snapshot cannot make notifications eligible after a newer revision exists.
- [ ] Both scheduled and user-triggered paths use the same eligibility function.
- [ ] No unfiltered fallback recommendation is sent.

### Legacy and unknown identifiers

- [ ] Pre-B0.7 profiles are revision 1 `needs_review` unless a matching B0.6 marker proves a valid confirmation.
- [ ] Unknown identifiers are preserved, marked `unrecognized`, and suppress notifications.
- [ ] A newer client's unknown ID cannot be trusted by assertion.
- [ ] No migration deletes allergy values.

### Account switching and adoption

- [ ] Preference metadata and outbox are owner-scoped.
- [ ] Sign-out freezes the partition and cancels pending writes.
- [ ] A→B never sends A's draft.
- [ ] Created-account adoption conflicts safely if the server already has a revision.
- [ ] Linked/unverified/unavailable identities never auto-adopt.

### Observability

- [ ] Conflicts, rejected stale writes, offline queue depth, replay outcomes and notification suppressions are counted without logging allergen values.
- [ ] A support surface can distinguish `legacy`, `needs_review`, `unrecognized`, `unavailable`, `conflict` and `confirmed`.

---

## 12. Non-goals

- No implementation in B0.7.
- No recipe, nutrition or quantity changes.
- No redesign of Profile or notification copy.
- No authentication redesign.
- No deletion or rewriting of existing preference values.
- No B1 work.

---

## 13. Files inspected

- `src/lib/store/index.ts`
- `src/lib/store/persistence/envelope.ts`
- `src/lib/store/persistence/storage.ts`
- `src/lib/store/persistence/adoption.ts`
- `src/lib/store/persistence/owner-key.ts`
- `src/lib/auth/supabase-data.ts`
- `src/lib/notifications/pipeline.ts`
- `src/lib/notifications/opportunities.ts`
- `src/components/screens/ProfileScreen.tsx`
- `src/app/api/notifications/run/route.ts`
- `src/app/api/notifications/check-now/route.ts`
- Store reconciliation and profile-push tests

No source file was modified.
