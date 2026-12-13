# RUCHI — Phase B0.8.2 Revised API and Outbox Design

## Transport Types, Mutation Identity, Durable Outbox and Multi-Tab Safety

Date: 2026-11-15<br>
Phase: B0.8.2<br>
Status: authoritative design, not implementation approval

Terms: `RUCHI_PHASE_B0_8_2_REVISED_ARCHITECTURE.md` §2. Schema: `RUCHI_PHASE_B0_8_2_REVISED_DATABASE_DESIGN.md`.

---

## 1. What changed from B0.8

| Item | B0.8 | B0.8.2 | Finding |
|---|---|---|---|
| Conflict `current` | missing 3 fields | complete `FoodPreferenceDocument` | F-04 |
| Serialisation | unspecified | one specification (§4.2) | F-04 |
| `expected_revision` semantics | implicit | `0` = creation, `>=1` = exact | F-01 |
| `p_confirm` | absent | required parameter for confirmed statuses | F-05 |
| Fingerprint | MD5, server-side `::text`, vague | SHA-256, one canonical string, server-only | F-13 |
| Outbox placement | nested in `OwnerSnapshot` | per-mutation records, separate store | F-07 |
| Multi-tab | "storage event may refresh" | Web Locks + per-mutation records + ack state | F-07 |
| Quota failure | undefined | `storage_unavailable` blocks the save honestly | F-12 |
| `Syncing` state | in diagram only | declared derived state | F-15 |
| Guest draft after sign-in | unmentioned | explicit "not applied to this account" copy | F-17 |

---

## 2. Transport

```ts
const { data, error } = await supabase.rpc("commit_food_preferences", {
  p_mutation_id: mutationId,
  p_expected_revision: expectedRevision,   // 0 for creation
  p_schema_version: 1,
  p_diet: draft.diet,
  p_allergies: draft.allergies,
  p_requested_status: draft.review,
  p_confirm: draft.confirm,                // true only from an explicit confirm action
});
```

Resolution:

```ts
const { data, error } = await supabase.rpc("resolve_food_preference_conflict", {
  p_mutation_id: mutationId,
  p_expected_revision: serverRevision,
  p_choice: "use_server" | "use_local",
  p_diet: draft.diet,
  p_allergies: draft.allergies,
  p_confirm: draft.confirm,
});
```

Read:

```ts
const { data, error } = await supabase
  .from("user_food_preferences")
  .select(
    "user_id, revision, schema_version, diet, allergies, allergy_status, " +
    "confirmation_generation, registry_version, content_hash, last_mutation_id, " +
    "conflict_blocked, conflict_blocked_at, created_at, updated_at",
  )
  .eq("user_id", userId)
  .maybeSingle();
```

RLS scopes the row; the client still asserts `data.user_id === session user id` in code and never trusts a UI-supplied id.

A transport error is not a business outcome. Business outcomes arrive in `data` with HTTP 200.

---

## 3. Result contracts

### 3.1 Read

```ts
export type FoodPreferenceRead =
  | { status: "ok"; document: FoodPreferenceDocument }
  | { status: "missing" }
  | { status: "legacy"; reason: "not_backfilled" | "invalid_legacy" }
  | { status: "legacy_unconfirmed"; document: FoodPreferenceDocument }
  | { status: "legacy_change_pending"; document: FoodPreferenceDocument; legacyWrittenAt: string }
  | { status: "unsupported_schema"; version: number }
  | { status: "unavailable"; reason: "db_error" | "network_error" | "malformed" };
```

`legacy_change_pending` is the read outcome when `profiles.food_preferences_legacy_written_at` is newer than `document.updatedAt`. It carries the document so the UI can show what the server currently believes; it is never shown as confirmed-and-current.

### 3.2 Write

```ts
export interface CommittedFoodPreference {
  ok: true;
  outcome: "committed";
  document: FoodPreferenceDocument;
}

export interface ResolvedFoodPreference {
  ok: true;
  outcome: "resolved";
  resolution: "use_server" | "use_local";
  document: FoodPreferenceDocument;
}

export type FoodPreferenceConflictReason =
  | "stale_expected_revision"
  | "preference_exists"
  | "no_current_document";

export type FoodPreferenceCommitResult =
  | CommittedFoodPreference
  | ResolvedFoodPreference
  | {
      ok: false;
      outcome: "conflict";
      expectedRevision: number;
      current: FoodPreferenceDocument | null;   // complete document when present
      reason: FoodPreferenceConflictReason;
    }
  | { ok: false; outcome: "mutation_reused"; mutationId: string; reason: "different_payload" }
  | { ok: false; outcome: "invalid"; reason: FoodPreferenceInvalidReason };

export type FoodPreferenceInvalidReason =
  | "mutation_id_required"
  | "expected_revision_invalid"
  | "revision_out_of_range"
  | "unsupported_schema"
  | "diet_invalid"
  | "allergies_not_array"
  | "allergen_id_invalid"
  | "status_invalid"
  | "confirmed_none_nonempty"
  | "confirmed_selection_empty"
  | "confirmation_required"
  | "unrecognized_not_requestable";
```

There is no separate conflict-snapshot type. `current` is the same `FoodPreferenceDocument` used everywhere, so a client has exactly one shape to validate (F-04).

### 3.3 Client action mapping

| Outcome | Client action |
|---|---|
| `committed` | apply document, advance baseline, mark outbox record `acked` |
| `resolved` | apply document, clear conflict state, mark record `acked` |
| `conflict` / `stale_expected_revision` | persist both copies, stop automatic retries, open conflict UI |
| `conflict` / `preference_exists` | adopt `current`, discard the empty-base draft, **no** conflict UI (migration event) |
| `conflict` / `no_current_document` | re-read, restart the draft from `missing` |
| `mutation_reused` | preserve draft, surface recovery, never auto-generate a new id |
| `invalid` | show the validation error, keep the draft, mark the record `failed` (no auto-retry) |
| transport 401/403 | pause the outbox, require reauthentication |
| transport 5xx/timeout | keep the record, retry the same mutation id with backoff |
| malformed response | do not apply; mark `unavailable`; re-read later |

---

## 4. Document type and serialisation

### 4.1 Type

```ts
export interface FoodPreferenceDocument {
  userId: string;
  revision: number;                 // >= 1, <= 2^53-1
  schemaVersion: 1;
  diet: "vegetarian" | "eggetarian" | "non-vegetarian" | null;
  allergies: string[];              // exact, order-preserving, 0..64 entries
  review: "needs_review" | "confirmed_none" | "confirmed_selection" | "unrecognized";
  confirmationGeneration: 0 | 1 | 2;
  registryVersion: number;
  contentHash: string;              // 64 lower-case hex characters
  lastMutationId: string | null;
  createdAt: string;                // ISO-8601 UTC, milliseconds
  updatedAt: string;
  conflictBlocked: boolean;
  conflictBlockedAt: string | null;
}
```

### 4.2 Serialisation rules (normative)

1. Keys are camelCase exactly as above. No additional keys; no missing keys.
2. Timestamps are ISO-8601 in UTC with milliseconds: `2026-11-15T09:30:00.000Z`.
3. `revision`, `confirmationGeneration`, `registryVersion` are JSON numbers.
4. `allergies` is a JSON array of strings, in stored order. Never a set, never sorted by the server.
5. `conflictBlockedAt` is non-null exactly when `conflictBlocked` is true (enforced by the table `CHECK`).
6. `diet` is null only for a legacy row that never had a valid diet.
7. The server builds the document from the **stored row** after writing, so `createdAt`/`updatedAt` are the stored values, not parameters.

### 4.3 Validation helper (client)

```ts
function assertDocument(value: unknown): FoodPreferenceDocument
```

Checks the key set (both directions), types, enum membership, hash shape `/^[0-9a-f]{64}$/`, timestamp parseability, and the status/array invariant. A response failing it is treated as a malformed response, never partially applied.

A contract test asserts that the key set of a committed response, a resolved response and a conflict `current` are all identical.

---

## 5. Mutation identity and fingerprint (F-13)

### 5.1 Generation

- `crypto.randomUUID()` in the browser.
- Created once per send attempt group, not per keystroke.
- Written to the outbox record **before** the RPC.
- Scoped by `(ownerKey, mutationId)` locally and `(user_id, mutation_id)` on the server.
- Never reused across accounts, never mutated after creation.

### 5.2 Canonical fingerprint

Computed **server-side only**. The client never sends a fingerprint and never needs to reproduce it; it stores the request shape for diagnostics.

Canonical string:

```
v1|{schema_version}|{diet}|{allergies as jsonb text}|{requested_status}|{confirm}|{expected_revision}|{resolution}
```

- `allergies` uses the stored JSON array text form, preserving order; the array is never sorted, because order is part of the user's intent record.
- `confirm` is `t`/`f`.
- `resolution` is empty for an ordinary commit.
- Joined with `|`, UTF-8, hashed with SHA-256, lower-case hex.

Ordering note: the fingerprint hashes the **exact submitted** payload, not the derived document. A request for `confirmed_selection` that the server downgrades to `unrecognized` retains the fingerprint of what was asked, so a replay with the same ask still matches.

### 5.3 Reuse rules

| Situation | Result |
|---|---|
| Same id, same fingerprint, first outcome `committed` | identical stored response |
| Same id, same fingerprint, first outcome `conflict` | identical stored response |
| Same id, same fingerprint, first outcome `resolved` | identical stored response |
| Same id, different fingerprint | `mutation_reused`, no write, no revision |
| Same id, different account | independent row; no interaction |
| Retry after timeout | same id and payload → original response |
| Restart with a queued record | same id and payload |
| New edit after a send | new record, new id; an in-flight payload is never edited |

### 5.4 Retention

180 days by default (open decision O1). A receipt that expires while a client still retries cannot create a second revision for the same base: the CAS rejects a stale expected revision. It could repeat a guard update. Retention must therefore stay at least as long as the maximum supported offline window, and the two values are reviewed together.

---

## 6. Durable outbox (F-07)

### 6.1 Root cause and fix

B0.8 stored `inFlight` inside `OwnerSnapshot`, serialised by `writeEnvelope` as one `localStorage` blob. A tab with a stale in-memory snapshot rewrote the whole blob and erased another tab's pending mutation.

B0.8.2 stores **one record per mutation**. Nothing ever rewrites a collection, so a stale writer can only affect the record it owns.

### 6.2 Primary storage: IndexedDB

Database `ruchi-sync-v1`, version 1.

```ts
interface OutboxRecord {
  ownerKey: string;        // primary key part 1
  mutationId: string;      // primary key part 2
  seq: number;             // per-owner monotonic order
  accountId: string;
  expectedRevision: number;
  payload: { diet: string; allergies: string[]; review: string; confirm: boolean };
  resolution: "use_server" | "use_local" | null;
  createdAt: number;
  attempts: number;
  lastAttemptAt: number | null;
  nextRetryAt: number | null;
  lastError: string | null;         // code only
  status: "queued" | "sending" | "acked" | "failed" | "discarded";
  ackedAt: number | null;
}
```

Object stores:

- `mutations`, `keyPath: ["ownerKey", "mutationId"]`, index `byOwnerSeq` on `["ownerKey", "seq"]`;
- `meta`, `keyPath: "ownerKey"`, holding `{ ownerKey, nextSeq, baselineRevision, lastSyncAt }`.

Every state change to a record is a single `put` inside one `readwrite` transaction. Multi-record changes (create record + bump `nextSeq`) happen in **one** transaction, so they are atomic.

### 6.3 Fallback: per-key localStorage

When IndexedDB is unavailable, each mutation is its own key:

```
ruchi.food.outbox.<ownerKey>.<mutationId>  → JSON record
ruchi.food.meta.<ownerKey>                 → { nextSeq, baselineRevision, lastSyncAt }
```

Records are enumerated by prefix using the existing key-listing helper. There is **no index blob** and no collection rewrite, so the F-07 clobbering class of bug cannot occur even in the fallback. `nextSeq` is the only shared value; a lost increment merely reuses a number, and the FIFO rule in §7.3 tolerates ties by `createdAt`.

### 6.4 Acknowledgement and resurrection

- Success or a terminal conflict writes `status = "acked"` and `ackedAt` on that record.
- Before sending, the sender **re-reads the record**; if it is missing, `acked`, `failed` or `discarded`, it does not send.
- An acked record is deleted only by opportunistic garbage collection after 7 days, and only if `status = "acked"`.
- A tab that still holds a stale in-memory copy of an acked mutation re-reads before sending, so it cannot resurrect it. Even if it did, the server's idempotent receipt returns the original response and creates no second revision.

### 6.5 Ordering

Per owner, records are processed in ascending `seq`. A record may only be sent when every lower-`seq` record for that owner is `acked`, `failed` or `discarded`. Because only one mutation is in flight at a time, FIFO preserves the intended order of the user's edits.

### 6.6 Ownership

`ownerKey` is part of the storage key. The sender asserts, immediately before and after the RPC:

```ts
if (useRuchi.getState().account?.id !== record.accountId) return;
if (useRuchi.getState().activeOwner !== record.ownerKey) return;
```

A record for account A is structurally unable to be read by account B's enumeration (different key prefix), and the assertion prevents a race where the active account changes mid-flight.

---

## 7. Sync algorithm

### 7.1 States

```ts
export type FoodPreferenceSyncStatus =
  | "local" | "synced" | "pending" | "syncing" | "offline" | "conflict" | "storage_unavailable";
```

`syncing` is **derived** (`inFlight && requestActive`) and never persisted. `conflict`, `pending`, `offline`, `storage_unavailable` and `synced` are derived from persisted facts, never stored as a value.

### 7.2 Derivation

```
no account                                   -> local
storage unavailable for this operation       -> storage_unavailable
unresolved conflict exists                   -> conflict
read unavailable                             -> unavailable (shown alongside sync)
queued record exists and a send is active    -> syncing
queued record exists                         -> pending (offline if last error is network-class)
baseline equals server document              -> synced
```

### 7.3 Send loop

```
on local edit:
  write draft to envelope
  append outbox record (IDB transaction) with expectedRevision = baseline
  scheduleSend()

scheduleSend():
  if no account/owner: stop
  if conflict: stop
  if storageUnavailable and user has not accepted in-memory mode: stop
  navigator.locks.request(`ruchi-food-sync:${ownerKey}`, async () => {
     for each record in ascending seq, while none pending ahead:
        if record.status in (acked, failed, discarded): continue
        if record.nextRetryAt > now: break
        send(record)
  })

send(record):
  re-read the record; abort if status changed
  assert account/owner
  mark status = sending, attempts += 1
  result = rpc(...)
  after: assert account/owner unchanged, else leave the record and discard the result
  apply(result, record)
```

### 7.4 Applying results

| Result | Action |
|---|---|
| `committed` / `resolved` | advance `baselineRevision` in `meta`; if the draft equals the committed document, clear the draft and mark synced; otherwise keep the draft and enqueue a new record for the remaining edit; mark the record `acked` |
| `conflict` (stale) | persist `conflict = { server, draft, detectedAt }` in the envelope; mark the record `acked` with the outcome recorded; no auto-retry |
| `conflict` (preference_exists) | adopt `current` as baseline; discard an empty-base draft; mark `acked` |
| `mutation_reused` | mark `failed` with the reason; surface recovery; no auto-retry |
| `invalid` | mark `failed` with the reason; keep the draft; show the error |
| network / 5xx | keep `queued`; `nextRetryAt` per backoff |
| auth | keep `queued`; pause until reauthentication |

Backoff: 2 s, 5 s, 15 s, 60 s, 5 min, 15 min, cap 30 min, with jitter.

### 7.5 Restart recovery

On load, enumerate records for the active owner. Any record in `queued` or `sending` is eligible to send again with the **same mutation id**. A `sending` record left behind by a crash is reset to `queued` after a stale-send threshold (60 s) so a crashed tab does not block the queue forever.

---

## 8. Multi-tab coordination

| Mechanism | Role |
|---|---|
| Web Locks (`ruchi-food-sync:<ownerKey>`) | single-flight sender per owner |
| IndexedDB `readwrite` transaction | atomic record creation and state change |
| `BroadcastChannel("ruchi-sync")` | notification that a peer advanced the baseline or entered conflict; causes a re-read |
| `storage` event | same as above for the localStorage fallback |

Correctness never depends on a broadcast arriving. The locks and the server CAS are the guarantees; broadcasts are latency optimisation.

When Web Locks is unavailable:

- the sender writes a lease `ruchi.food.lease.<ownerKey>` = `{ holderId, expiresAt }` (TTL 15 s, renewed while sending);
- two tabs may still both send in the gap between lease read and write;
- that outcome is safe: the server serialises the commits, one wins, the loser receives a conflict, and a duplicate mutation id returns the identical receipt;
- the fallback degrades to a **duplicate send**, never to data loss.

When both IndexedDB and localStorage are unavailable, the state is `storage_unavailable` (§9). The app may hold a draft in memory only if the user accepts that it will not survive a reload.

---

## 9. Storage failure (F-12)

| Condition | Behaviour |
|---|---|
| `setItem`/`put` throws `QuotaExceededError` | state `storage_unavailable`; the save is **not** reported as saved; a blocking banner offers "Keep this change on screen only" or "Cancel" |
| Storage missing (private mode without persistence) | same as above |
| Storage read fails on load | treat as corrupt: preserve unreadable bytes if possible, start a clean partition, never infer confirmation |
| Record write fails but draft write succeeded | draft persists; no record is queued; the UI says "not saved for sync" |
| Storage recovers | the user may retry the save; no silent state transition |

A preference edit is never silently downgraded to memory-only. The status `storage_unavailable` is visible wherever the preference is shown.

---

## 10. Account switching and adoption

| Transition | Rule |
|---|---|
| Guest edit | record written under the unowned owner key; never sent |
| Guest → created account (adoption) | the draft is copied; `baselineRevision = 0`; the first send expects `0` |
| Guest → existing linked account | **no** adoption; the guest draft stays in the unowned partition; UI states "Your device-only preferences were not applied to this account" with a discard action (F-17) |
| Account A → B | A's records are untouched under A's keys; no A record is enumerated or sent under B; timers cancelled |
| Sign-out | freeze A: stop the loop, cancel timers; a `sending` record stays `sending` and is reset by the stale-send threshold on next sign-in |
| Sign back in to A | resume A's queue |
| Account deletion | delete all records and meta for the owner key, and the partition |

---

## 11. UI contract

| State | Required copy / behaviour |
|---|---|
| `local` | "Saved on this device. Sign in to sync." |
| `pending` | "Saved on this device — waiting to sync." |
| `syncing` | "Syncing…" |
| `offline` | "Saved on this device — we'll sync when you're online." |
| `synced` | "Synced to your account." |
| `conflict` | Account vs device columns, revisions, explicit choices |
| `storage_unavailable` | "We can't save this on your device right now." + explicit choice |
| `needs_review` / `legacy_unconfirmed` | Confirm allergies; browsing stays diet-compatible; cooking blocked |
| `legacy_change_pending` | "Your allergies were changed on an older version of RUCHI. Review and confirm." (Conflict §7) |
| `unrecognized` | Unknown entries preserved and listed; remove/correct; cooking blocked |
| `unavailable` | "We couldn't verify your account preferences. Personalised recommendations are paused." |

No draft is ever labelled as synced. No unconfirmed list is ever shown as confirmed.

---

## 12. Telemetry

Allowed: outcome code, reason code, revision, expected revision, attempts, duration, opaque owner/account id, conflict count, outbox age bucket, suppression reason aggregate.

Forbidden: allergen identifiers, full documents, free-text lists, dedup-key contents.

---

## 13. Acceptance tests

The full matrix is in `RUCHI_PHASE_B0_8_2_REVISED_TEST_MATRIX.md`. The minimum for this contract:

- [ ] Same id + same payload + committed → identical document and revision.
- [ ] Same id + different payload → `mutation_reused`, no write.
- [ ] Conflict `current` has exactly the document key set.
- [ ] `expected 0` against an existing row → `preference_exists`, guard unchanged, client adopts.
- [ ] `expected 0` against no row → revision 1.
- [ ] Two tabs, unrelated write in one, pending record in the other → record survives.
- [ ] Acked record is not re-sent by a stale tab.
- [ ] Quota failure → `storage_unavailable`, no false "saved".
- [ ] Guest draft after sign-in to an existing account → not applied, message shown.
- [ ] A→B mid-flight → no send, result discarded.

---

## 14. Open API decisions

| ID | Decision | Recommended |
|---|---|---|
| A1 | Whether to coalesce multiple offline edits before a send | yes, before the record is created; never edit an in-flight payload |
| A2 | Backoff caps | as §7.4 |
| A3 | Lease TTL without Web Locks | 15 s |
| A4 | Whether `failed` records are auto-pruned | after 30 days, with the draft retained |
