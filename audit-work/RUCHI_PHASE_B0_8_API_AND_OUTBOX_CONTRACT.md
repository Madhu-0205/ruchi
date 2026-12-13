# RUCHI — Phase B0.8 API and Outbox Contract

## CAS Transport, Mutation Identity, Local Draft and Retry Lifecycle

Date: 2026-11-15<br>
Status: design only

---

## 1. Transport shape

The authoritative write is a Supabase RPC over PostgREST:

```ts
const { data, error } = await supabase.rpc("commit_food_preferences", {
  p_mutation_id: mutationId,
  p_expected_revision: expectedRevision,
  p_schema_version: 1,
  p_diet: draft.diet,
  p_allergies: draft.allergies,
  p_requested_status: draft.review,
});
```

A transport error is not a business outcome. Business outcomes are returned in `data`.

The authoritative read is:

```ts
const { data, error } = await supabase
  .from("user_food_preferences")
  .select(
    "user_id, revision, schema_version, diet, allergies, allergy_status, confirmation_generation, content_hash, last_mutation_id, conflict_blocked, conflict_blocked_at, created_at, updated_at",
  )
  .eq("user_id", userId)
  .maybeSingle();
```

RLS scopes the row. The client must still verify that `data.user_id === authenticated user id` in code; never rely on a UI-supplied id.

---

## 2. Read result contract

```ts
export interface FoodPreferenceReadOk {
  status: "ok";
  document: FoodPreferenceDocument;
}

export type FoodPreferenceRead =
  | FoodPreferenceReadOk
  | { status: "missing" }
  | { status: "legacy"; reason: "not_backfilled" | "invalid_legacy" }
  | { status: "unsupported_schema"; version: number }
  | {
      status: "unavailable";
      reason: "db_error" | "network_error" | "malformed";
    };
```

Rules:

| Result | Store behavior | Notification eligibility |
|---|---|---|
| `ok` | Adopt if clean; conflict if dirty and revision ahead | Only if review confirmed, generation ≥2, not blocked |
| `missing` | Treat as revision 0 for a new/created account; never as “no allergies” | Suppress |
| `legacy` | Show review-required; do not invent confirmation | Suppress |
| `unsupported_schema` | Preserve local draft; show update-required | Suppress |
| `unavailable` | Preserve local draft; mark offline/unavailable | Suppress |

---

## 3. Write result contract

```ts
export interface CommittedFoodPreference {
  ok: true;
  outcome: "committed";
  document: FoodPreferenceDocument;
}

export type FoodPreferenceCommitResult =
  | CommittedFoodPreference
  | {
      ok: false;
      outcome: "conflict";
      expectedRevision: number;
      current: FoodPreferenceDocument | null;
      reason: "stale_expected_revision" | "no_current_document";
    }
  | {
      ok: false;
      outcome: "mutation_reused";
      mutationId: string;
      reason: "different_payload";
    }
  | {
      ok: false;
      outcome: "invalid";
      reason:
        | "mutation_id_required"
        | "expected_revision_invalid"
        | "unsupported_schema"
        | "diet_invalid"
        | "allergies_not_array"
        | "allergies_too_large"
        | "allergen_id_invalid"
        | "status_invalid"
        | "confirmed_none_nonempty"
        | "confirmed_selection_empty"
        | "unrecognized_not_requestable";
    };
```

### Mapping table

| Function outcome | Client action |
|---|---|
| `committed` | Apply document, update revision, clear/advance draft |
| `conflict` | Persist both copies, stop automatic retries, open conflict UI |
| `mutation_reused` | Treat as a client bug: preserve draft, do not generate a new id automatically, surface recovery |
| `invalid` | Show a validation error; keep draft; no server write |
| RPC/transport 4xx auth | Pause outbox; require reauthentication |
| RPC/transport 5xx/timeout | Preserve in-flight mutation; retry same id with backoff |
| Malformed response | Do not apply; mark unavailable; retry/read later |

A `conflict` returned to a duplicate mutation id is the **original conflict response**, not a new conflict. That is intentional idempotency.

---

## 4. Mutation identity

### Generation

- `crypto.randomUUID()` in the browser.
- Generated only when a send begins, not on every keystroke.
- Stored in `inFlight` **before** the RPC.
- Scoped by owner partition and account id in local metadata. The server primary key is `(user_id, mutation_id)`.

### Fingerprint

Canonical request fingerprint:

```ts
function fingerprint(input: {
  schemaVersion: 1;
  diet: string;
  allergies: string[];
  requestedReview: string;
  expectedRevision: number;
}): string {
  return [
    input.schemaVersion,
    input.diet,
    JSON.stringify(input.allergies), // preserves array order exactly
    input.requestedReview,
    input.expectedRevision,
  ].join("|");
}
```

The server currently proposes `md5(concat_ws('|', ...))`; the client does not need to reproduce the exact SQL hash. The server stores its own fingerprint and compares incoming payloads. The client stores the same request shape for its own diagnosis.

### Reuse rules

| Situation | Result |
|---|---|
| Same id, same payload, first outcome committed | Return original committed response |
| Same id, same payload, first outcome conflict | Return original conflict response |
| Same id, different payload | `mutation_reused`; no write, no new revision |
| Retry after timeout | Same id and payload; may return original success |
| App restart with `inFlight` | Retry the exact stored id/payload |
| New edit after a send | New snapshot; do not mutate the in-flight id |
| Account switch | Never send the old id under the new account |

### Retention

Recommended: 180 days, aligned with the maximum supported offline window. No cleanup job ships until the offline window and old-client support window are approved. A receipt deleted while a client still retries can create a duplicate mutation; because revision CAS would still reject a stale expected revision, the duplicate cannot create a second revision for the same expected base. It could, however, repeat a conflict/guard update. Keep retention conservative.

---

## 5. Local persistence

### Placement

Store the sync block inside each `OwnerSnapshot`:

```ts
export interface OwnerSnapshot {
  // existing fields ...
  foodPreference: FoodPreferenceSync;
}
```

This is owner-scoped, copied by adoption, frozen by sign-out and removed with the owner partition. It is **not** part of `scheduleProfilePush`; the profile debounce and its `pendingProfilePush` are left for non-food profile fields.

A separate storage key is a viable alternative, but it would duplicate adoption, eviction, deletion and corruption handling. Recommended: nested in the owner partition, with its own store actions and coordinator.

### Initial values

```ts
const EMPTY_FOOD_SYNC: FoodPreferenceSync = {
  serverDocument: null,
  serverRevision: 0,
  draft: null,
  draftDirty: false,
  inFlight: null,
  conflict: null,
  lastSuccessfulSyncAt: null,
};
```

Missing fields in an older envelope normalize to this value. It must not infer `confirmed_*`.

### What is persisted

Persisted:

- server document and revision;
- draft;
- dirty flag;
- in-flight mutation (id, expected revision, payload, fingerprint, attempts);
- conflict copies;
- last successful sync timestamp.

Derived, not persisted:

- `synced`, `pending`, `offline`, `conflict`, `unavailable`;
- `needs_review`, `unrecognized` from the draft/server review;
- notification eligibility (server-side only).

---

## 6. Sync state derivation

```
if no account                         -> local
else if conflict != null              -> conflict
else if read status unavailable       -> unavailable
else if inFlight != null or dirty     -> pending (offline if last error is network)
else if serverDocument != null        -> synced
else                                  -> unavailable
```

`needs_review` and `unrecognized` are **review** states shown alongside the sync state, not substituted for it. A document can be `synced` and `needs_review`.

### State transition diagram

```mermaid
stateDiagram-v2
  [*] --> Local
  Local --> Pending: guest edit
  Local --> Synced: sign-in / read
  Synced --> Pending: local edit
  Pending --> Syncing: send
  Syncing --> Synced: committed
  Syncing --> Conflict: 409
  Syncing --> Offline: network/5xx
  Offline --> Syncing: retry
  Conflict --> Synced: use account
  Conflict --> Syncing: explicit replace
  Synced --> Unavailable: read failure
  Unavailable --> Synced: later read
```

`Local` is guest-only. It is not notification-eligible.

---

## 7. Sending algorithm

```
on local edit:
  update draft
  draftDirty = true
  if no inFlight: scheduleSend()

scheduleSend():
  if no account or no active owner: stop
  if no draftDirty: stop
  if conflict: stop (explicit resolution only)
  create snapshot = draft
  mutation = {
    id: randomUUID(),
    accountId: account.id,
    ownerKey: activeOwner,
    expectedRevision: serverRevision,
    document: snapshot,
    fingerprint: fingerprint(snapshot, serverRevision),
    attempts: 0,
    ...
  }
  inFlight = mutation
  persist
  send(mutation)

send(m):
  before request:
    if account.id !== m.accountId or activeOwner !== m.ownerKey: stop
  result = rpc(commit_food_preferences, m)
  after request:
    if account/owner changed: discard result; leave m in the old partition
    apply result
```

### Applying `committed`

- If the committed document equals the latest draft, set `serverDocument`, `serverRevision`, `draftDirty = false`.
- If the committed document differs from the latest draft (the user edited during flight), update the server baseline but keep `draftDirty = true` and send a **new** mutation based on the new revision.
- Clear `inFlight` only after the response is applied.
- Set `lastSuccessfulSyncAt`.

### Applying `conflict`

- Store `conflict = { server, draft, detectedAt }`.
- Keep `inFlight`? No; replace with conflict state and clear `inFlight` after persisting the response.
- Do not retry automatically.
- Do not delete either copy.

### Applying network failure

- Increment `attempts`, set `lastAttemptAt`, `lastError = "network"`, `nextRetryAt`.
- Keep `inFlight` exactly.
- Retry with exponential backoff and jitter: 2 s, 5 s, 15 s, 60 s, 5 min, 15 min, cap 30 min.
- On app foreground, reconnect, `syncNow`, or sign-in, retry immediately if due.
- No infinite tight loop.

### Applying auth failure

- Pause outbox; do not discard.
- Sign-in/refresh resumes.
- If account changed, do not resume under the new account.

---

## 8. Restart and timeout recovery

| Event | Behavior |
|---|---|
| App restart | Load owner partition; if `inFlight`, retry same mutation id after a bounded delay |
| Device restart | Same as app restart |
| Network reconnect | Retry due mutation |
| Request timeout after server commit | Retry same id; original response returned |
| Request timeout before commit | Retry same id; commit proceeds once |
| Response lost after commit | Same as above |
| Auth expiry | Pause, preserve, reauthenticate |
| Account switch | Freeze old partition; cancel timers; guard response by account/owner |
| Sign-out | Freeze; cancel retry; no send |
| Account deletion | Purge partition and mutation |

**No pending mutation may silently disappear.** The only removal is a confirmed account deletion or an explicit user discard of a draft/conflict with confirmation.

---

## 9. Multi-tab behavior

Two tabs share localStorage but have separate in-memory stores.

Required:

- Each tab loads `serverRevision` from the owner partition.
- A tab that is about to send checks the stored `serverRevision`; if it is ahead of the tab's baseline and the tab has no dirty draft, adopt it.
- If the tab has a dirty draft and the stored revision is ahead, move to `conflict` locally rather than overwrite.
- A storage event may refresh the UI; correctness must not depend on event timing.
- The server CAS is the final arbiter if two tabs both send at the same base.

The current envelope's `lastSeenRevision` check in `src/lib/store/persistence/storage.ts` detects an envelope going backwards, but not a same-partition lost update. This local base comparison is additional protection; it does not replace CAS.

---

## 10. Account switching and ownership checks

Immediately before an RPC:

```ts
if (useRuchi.getState().account?.id !== mutation.accountId) return;
if (useRuchi.getState().activeOwner !== mutation.ownerKey) return;
```

After the RPC:

```ts
if (useRuchi.getState().account?.id !== mutation.accountId) return;
if (useRuchi.getState().activeOwner !== mutation.ownerKey) return;
```

Rules:

- Mutation ids are never reused across accounts.
- A pending A mutation remains in A's partition.
- A response from A is never applied to B.
- Sign-out cancels timers and marks in-flight as frozen, not failed.
- Re-sign-in to A resumes.
- Adoption copies the sync block; the first commit expects revision 0.
- Linked/unverified identities never adopt.
- Account deletion purges the sync block and outbox.

---

## 11. Conflict resolution API

The commit function is reused, not bypassed.

### Use account version

No RPC. Adopt `conflict.server`, clear draft/conflict, set `serverRevision`.

### Replace with draft

1. Require the user to confirm the draft's allergy state.
2. Set `expectedRevision = conflict.server.revision`.
3. Generate a new mutation id.
4. Commit.
5. If another conflict arrives, refresh `conflict.server` and repeat. Never discard the draft.

### No automatic merge

Union/intersection are prohibited by policy. See the conflict and recovery design.

---

## 12. UI contract

| State | Required UI |
|---|---|
| `local` | “Saved on this device. Sign in to sync.” |
| `pending` | “Saved on this device — waiting to sync.” |
| `offline` | “Saved on this device — we’ll sync when you’re online.” |
| `synced` | “Synced to your account.” |
| `conflict` | Account vs device values, explicit choices |
| `needs_review` | Confirm allergies; browsing remains diet-compatible; cooking blocked |
| `unrecognized` | Unknown identifiers preserved; review/remove; cooking blocked |
| `unavailable` | “We couldn’t verify your account preferences. Personalized recommendations are paused.” |

A conflict must never show the local draft as if it were already authoritative.

---

## 13. Telemetry (no raw allergens)

Allowed:

- outcome code;
- revision number;
- expected revision;
- attempts;
- duration;
- owner/account opaque id;
- conflict count;
- outbox age bucket.

Forbidden:

- allergy identifiers;
- full preference document;
- free-text support copies containing allergen lists.

---

## 14. Acceptance tests for this contract

- [ ] Same id + same payload + committed → identical document and revision.
- [ ] Same id + same payload + conflict → identical conflict response.
- [ ] Same id + different payload → `mutation_reused`, no revision change.
- [ ] Response lost + retry → one revision.
- [ ] Offline edit + restart → same mutation id resent.
- [ ] A→B during flight → no B mutation from A.
- [ ] A→B response arrives → discarded.
- [ ] Two tabs at revision 4 → one revision 5, one local conflict or server conflict.
- [ ] Conflict resolution at revision 9 while server is 10 → second conflict, draft preserved.
- [ ] Guest adoption with server revision 0 → first commit revision 1.
- [ ] Guest adoption with server revision 4 → conflict, no overwrite.

---

## 15. Open API decisions

1. Whether the RPC returns business outcomes as JSON with HTTP 200, or uses PostgREST error codes (`PT409`) for conflicts.
2. Mutation receipt retention and purge mechanics.
3. Whether the client may coalesce multiple offline edits into one mutation (recommended: yes, before send; never mutate an in-flight payload).
4. Whether a `mutation_reused` response should automatically generate a new id after surfacing recovery (recommended: no automatic retry).
5. Exact backoff caps and foreground retry policy.
6. Whether the outbox persists a draft beyond 30 days or until user action.
