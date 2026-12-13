# RUCHI — Phase B0.8.6 Outbox and Degraded Mode

## Authoritative Durable Outbox (IndexedDB), Coordination, Notification and Explicit Degraded Mode

Date: 2026-11-15<br>
Phase: B0.8.6<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`<br>
Input: `RUCHI_PHASE_B0_8_6_FINAL_CONDITION_REMEDIATION.md` §1; `RUCHI_PHASE_B0_8_2_REVISED_API_OUTBOX_DESIGN.md` §6; `RUCHI_PHASE_B0_8_API_AND_OUTBOX_CONTRACT.md` §7; `RUCHI_PHASE_B0_8_5_FINAL_INDEPENDENT_REVIEW.md` §6.<br>
Mode: documentation-only<br>
No SQL executed. No migration authored. No source modified.

---

## 0. What this document governs

This document is the corrected, authoritative specification for the food-preference outbox. It supersedes the localStorage-fallback-as-equivalent-implication in B0.8.2 §6.3 and §6.4, and rejects the nonce compare-and-swap proposed in B0.8.4 Risk §2.3.

It does **not** re-specify the sync algorithm, adoption, conflict resolution, or the claim. It specifies only:

- where outbox records live (IndexedDB, exclusively);
- what a record contains;
- how record state changes are made atomic;
- how sending works (re-read from IndexedDB, Web Locks, re-read guard);
- how BroadcastChannel is used (notification only);
- what happens when IndexedDB is unavailable (explicit `storage_unavailable`, no outbox record, no silent fallback);
- crash, quota, and account-switch behaviour;
- the residual (two tabs may both send; the server receipt absorbs the duplicate).

---

## 1. Storage choice

**IndexDB is the only store used for outbox records.**

| Backend | Used for outbox records? | Reason |
|---|---|---|
| IndexedDB (`ruchi-sync-v1`, version 1) | Yes — primary, durable | Transactional, key-scoped, no clobbering |
| localStorage | No | No conditional write, no atomic read-modify-write; any per-record scheme still needs a lease for the ack transition; the non-atomic "CAS" is a detection heuristic, not mutual exclusion |
| In-memory (after IDB failure) | Only as an explicit user choice, and never as an outbox | Memory-only is not durable; it is a draft-only mode |

The localStorage per-key scheme from B0.8.2 §6.3 was a sound way to avoid the whole-blob clobber, and the per-mutation record shape is retained — but it is retained **as the shape that IndexedDB stores**, not as a localStorage fallback. There is no localStorage outbox path.

### 1.1 Why the nonce must not be used

From B0.8.5 §6.1–§6.2 and B0.8.6 Remediation §1.2: the nonce read-write-re-read sequence detects a competing write only if it lands between one tab's write and that same tab's re-read. It provides no mutual exclusion, no ordering, no rollback. It is a detection heuristic, not a compare-and-swap.

In the ack-resurrection case, a tab that writes `acked`, then never re-reads, can have its record resurrected by another tab that writes `queued`. The nonce does not prevent this, because the resurrecting tab's re-read sees its own nonce.

The nonce claim is deleted. The sentence "the sender repeats this check before transmitting" is deleted as a safety argument.

### 1.2 What IndexedDB gives that localStorage does not

- A `put` inside a `readwrite` transaction is atomic with respect to that transaction's scope. Two tabs writing different keys do not clobber each other.
- A record's key is `["ownerKey", "mutationId"]`. No collection rewrite ever occurs. A stale tab can only affect the record it owns.
- Creation of a record plus bump of `meta.nextSeq` can be one transaction, so the per-owner sequence is not split across two writers.
- A re-read before send reads from the authoritative store, not from an in-memory cache that another tab may have overwritten.

---

## 2. Record shape

```ts
interface OutboxRecord {
  ownerKey: string;        // primary key part 1; the partition this record belongs to
  mutationId: string;      // primary key part 2; generated once, never mutated
  seq: number;             // per-owner monotonic order; tie-broken by createdAt
  accountId: string;
  expectedRevision: number;
  payload: {
    diet: string;
    allergies: string[];
    review: string;
    confirm: boolean;
  };
  resolution: "use_server" | "use_local" | null;
  createdAt: number;
  attempts: number;
  lastAttemptAt: number | null;
  nextRetryAt: number | null;
  lastError: string | null;   // code only, never an allergen or document
  status: "queued" | "sending" | "acked" | "failed" | "discarded";
  ackedAt: number | null;
}
```

The shape is retained from B0.8.2 §6.2. It is the shape IndexedDB stores.

### 2.1 Meta record

```ts
interface OutboxMeta {
  ownerKey: string;       // keyPath
  nextSeq: number;
  baselineRevision: number;
  lastSyncAt: number | null;
}
```

`meta` is keyPath `"ownerKey"`. It is the only shared-per-owner value. A lost increment reuses a number; the FIFO rule in §7 tolerates ties by `createdAt`.

---

## 3. Object store layout

Database: `"ruchi-sync-v1"`, version 1.

Object stores:

- `mutations` — keyPath `["ownerKey", "mutationId"]`; index `byOwnerSeq` on `["ownerKey", "seq"]`.
- `meta` — keyPath `"ownerKey"`.

Every state change to a record is a `put` inside one `readwrite` transaction. Creation of a record plus bump of `meta.nextSeq` happens in **one** transaction.

Enumeration by prefix uses the `byOwnerSeq` index. There is no index blob and no collection rewrite.

---

## 4. Sending algorithm (corrected)

```text
on local edit:
  write draft to envelope
  create record in one transaction with the envelope write:
    record.status = queued
    record.seq = meta.nextSeq; meta.nextSeq += 1
    record.ownerKey, record.mutationId (generated once), record.accountId
    record.expectedRevision = meta.baselineRevision
    record.payload = draft
    record.resolution = null
    record.createdAt = now
    record.attempts = 0
  scheduleSend()

scheduleSend():
  if no account or no active owner: stop
  if conflict: stop (explicit resolution only)
  if storageUnavailable: stop (no record was written)
  navigator.locks.request("ruchi-food-sync:" + ownerKey, async () => {
    for each record in ascending seq for this owner:
      if record.status in (acked, failed, discarded): continue
      if record.nextRetryAt > now: break
      send(record)
  })

send(record):
  // authoritative re-read before any write
  re-read record from IndexedDB inside the same transaction that will write the status
  if record.status in (acked, failed, discarded, or missing): abort; do not send
  if account.id !== record.accountId or activeOwner !== record.ownerKey: abort; leave record
  record.status = sending
  record.attempts += 1
  record.lastAttemptAt = now
  result = rpc(commit_food_preferences | resolve_food_preference_conflict, record)
  after:
    if account/owner changed: leave the record; discard the result
    apply(result, record)
```

The re-read before send is the authoritative guard. It reads from IndexedDB, not from an in-memory copy. If another tab wrote `acked` between this tab's earlier observation and this send, this tab sees `acked` and does not send.

The re-read and the status write (`sending`) are inside one `readwrite` transaction, so they are not separated by a free-threaded gap within that tab.

### 4.1 Applying results

| Result | Action on record | Action on baseline/draft |
|---|---|---|
| `committed` / `resolved` | `status = acked`, `ackedAt = now` | advance `meta.baselineRevision`; if draft equals the committed document (deep equality of diet, allergies, review, schemaVersion, confirm): write draft with `authored=false, origin="server"` (see B0.8.6 Remediation §3); else keep draft, `draftDirty=true`, enqueue a new record for the remaining edit |
| `conflict` (stale) | `status = acked` with outcome recorded | persist `conflict = {server, draft, detectedAt}` in envelope; no auto-retry |
| `conflict` (preference_exists) | `status = acked` | adopt `current` as baseline; discard an empty-base draft; mark `acked` |
| `mutation_reused` | `status = failed` with reason | surface recovery; no auto-retry |
| `invalid` | `status = failed` with reason | keep draft; show error; no auto-retry |
| network / 5xx | keep `queued`; `nextRetryAt` per backoff | none |
| auth | keep `queued`; pause until reauthentication | none |

Backoff: 2 s, 5 s, 15 s, 60 s, 5 min, 15 min, cap 30 min, with jitter.

### 4.2 The sender lock

`navigator.locks.request("ruchi-food-sync:" + ownerKey, ...)` serialises the sender per owner. This is a coordination optimisation, not a data authority. If the lock is unavailable, the tab still re-reads the authoritative record before send, and the server receipt absorbs a duplicate.

The lock does **not** make the IndexedDB transaction atomic across tabs; the transaction is already atomic within one tab. The lock reduces collisions; it does not replace the re-read guard or the server receipt.

---

## 5. Coordination mechanisms and their roles

| Mechanism | Role | Authority |
|---|---|---|
| IndexedDB transaction | atomic record create and state change | data integrity |
| `mutations` primary key | one record per mutation, never rewritten by another | per-mutation isolation |
| Re-read before send (from IndexedDB) | guards against a stale in-memory copy | send decision |
| Web Locks | single-flight sender per owner | collision reduction |
| BroadcastChannel `"ruchi-sync"` | "baseline advanced", "entered conflict" signals; peer re-reads | latency optimisation, never correctness |
| Server CAS + receipt | final arbiter of revision and idempotency | ultimate guard |

Correctness never depends on a BroadcastChannel message arriving. If it is delayed or absent, the tab re-reads on its own send.

---

## 6. Acknowledgement and resurrection (corrected)

- Success or a terminal conflict writes `status = "acked"` and `ackedAt = now` on the record, inside a `readwrite` transaction.
- Before send, the sender re-reads the record from IndexedDB. If status is `acked`, `failed`, `discarded`, or the record is missing, it does not send.
- An acked record is deleted only by opportunistic garbage collection after 7 days, and only if `status = "acked"`.
- A tab that holds a stale in-memory copy of an acked mutation re-reads from IndexedDB before sending; it sees `acked` and does not send.
- Even if a tab did not re-read (e.g. it never sends again), the record in IndexedDB is `acked`; another tab's re-read sees `acked` and does not send.
- The resurrection case from B0.8.5 §6.2 cannot occur on IndexedDB: the ack write and the re-read are from the same authoritative store, and a stale in-memory copy is not authoritative. A tab that writes `queued` unrecovered (because it never re-reads) would be writing a stale copy — but the re-read guard in `send()` prevents that tab from sending.

The absolute claim "an acked record cannot be resurrected" is now true for the IndexedDB path, because the re-read is from the authoritative store and the ack is written to that store. It is not claimed for any localStorage path, because there is no localStorage outbox path.

---

## 7. Ordering

Per owner, records are processed in ascending `seq`. A record may only be sent when every lower-`seq` record for that owner is `acked`, `failed`, or `discarded`. Because only one mutation is in flight at a time (the lock serialises), FIFO preserves the intended order of the user's edits.

A tie in `seq` (from a lost increment) is broken by `createdAt`. The FIFO rule tolerates ties.

---

## 8. Ownership

`ownerKey` is part of the storage key. The sender asserts, immediately before and after the RPC:

```ts
if (useRuchi.getState().account?.id !== record.accountId) return;
if (useRuchi.getState().activeOwner !== record.ownerKey) return;
```

A record for account A is structurally unable to be read by account B's enumeration (different key prefix), and the assertion prevents a race where the active account changes mid-flight.

A record is never sent under another account. Account switching does not transfer records.

---

## 9. Storage failure and degraded mode

### 9.1 IndexedDB unavailable

| Condition | Behaviour |
|---|---|
| `window.indexedDB` absent | state `storage_unavailable`; no outbox record written |
| `setVersion` / `open` fails | state `storage_unavailable`; no outbox record written |
| The open request is denied | state `storage_unavailable`; no outbox record written |
| Storage read fails on load | treat as corrupt: preserve unreadable bytes if possible (the existing `backupUnreadable` path from `storage.ts`), start a clean partition for the envelope, never infer confirmation; outbox records from that owner are treated as unreadable and surfaced to the user; the draft in the envelope is preserved if it was readable |

The state `storage_unavailable` is visible wherever the preference is shown. The UI says "We can't save this on your device right now" and offers:

- **Keep this change on screen only** — explicit warning: "This won't survive if you close or refresh. Sign in to an account to keep it safely."
- **Cancel** — the edit is not applied.

A preference edit is **never** silently downgraded to memory-only. The `storage_unavailable` state is the honest degraded mode.

### 9.2 Quota exceeded

| Condition | Behaviour |
|---|---|
| `put` / `setVersion` throws `QuotaExceededError` | state `storage_unavailable`; the save is **not** reported as saved; the same two-option UI as §9.1 |

### 9.3 Recovery

| Condition | Behaviour |
|---|---|
| Storage recovers (e.g. the user leaves private mode, or frees space) | the user may retry an edit; no silent transition to "saved" |
| A record write fails but the draft write in the envelope succeeded | draft persists; no record is queued; the UI says "not saved for sync"; no fallback backend is invented |
| An outbox record is unreadable on load | that record is discarded; the user is informed "a pending change could not be read"; the draft is retained if it was readable |

### 9.4 What is explicitly not done

- No fallback to a localStorage outbox.
- No silent memory-only downgrade.
- No invented backend when IndexedDB is unavailable.
- No claiming that the degraded mode is equivalent to the durable mode.

---

## 10. Crash recovery

| Event | Behaviour |
|---|---|
| App crash with `sending` record | on load, if `status = sending` and `lastAttemptAt` is older than 60 s, reset to `queued`; the same mutation id is eligible to send again; if the server already committed, the retry returns the stored response |
| App crash with `queued` record | on load, the record is eligible to send again with the same mutation id |
| App crash with `acked` record | on load, the record is `acked`; not re-sent; GC may remove it after 7 days |
| Envelope corrupt on load | preserve unreadable bytes; start clean; never infer confirmation; re-read server; the outbox records for that owner are treated as unreadable and surfaced |
| Outbox record corrupt on load | discard that record; surface "a pending change could not be read"; draft retained if readable |
| Conflict state missing after crash | re-derive from a dirty draft plus a newer server revision; do not fabricate a conflict |

No pending mutation may silently disappear. The only removal is a confirmed account deletion or an explicit user discard of a draft/conflict with confirmation.

### 10.1 The stale-send threshold

A `sending` record left by a crash is reset to `queued` after 60 s. This prevents a crashed tab from blocking the queue forever. The threshold is a recovery aid, not a correctness claim: if the server had not committed, the retry will commit; if it had, the retry returns the stored response.

---

## 11. Account switching

| Transition | Rule |
|---|---|
| Guest edit | record written under the unowned owner key; never sent |
| Guest → created account (adoption) | draft copied; `baselineRevision = 0`; first send expects `0`; outbox records copied under the account's owner key |
| Guest → existing linked account | **no** adoption; guest draft stays in the unowned partition; UI states "Your device-only preferences were not applied to this account" with a discard action |
| Account A → B | A's records are untouched under A's keys; no A record is enumerated or sent under B; timers cancelled; A's partition frozen |
| Sign-out | freeze: stop the loop, cancel timers; a `sending` record stays `sending` and is reset by the stale-send threshold on next sign-in |
| Sign back in to A | resume A's queue; re-read authoritative records before send |
| Account deletion | delete all records and meta for the owner key, and the partition |

A pending A mutation remains in A's partition. A response from A is never applied to B.

---

## 12. Multi-tab behaviour (corrected)

| Scenario | Outcome |
|---|---|
| Tab A has a queued record; tab B writes an unrelated store field | A's record lives in IndexedDB under A's keys; untouched |
| Tab A has a queued record; tab B writes the envelope twice | A's record untouched; only the envelope is rewritten |
| Tab A acked; tab B re-sends from a stale in-memory copy | B re-reads from IndexedDB before send; sees `acked`; does not send |
| Both tabs send at the same base | one commit, one conflict; the loser gets a conflict; if both used the same mutation id, the receipt returns the identical response |
| Web Locks available | single sender per owner; fewer collisions |
| Web Locks unavailable | two tabs may both send; server serialises; duplicate mutation id returns the identical receipt; residual: duplicate send absorbed by the receipt |
| BroadcastChannel delayed or absent | correctness unaffected; the sending tab re-reads on its own send |
| Tab closed mid-send, reopened | `sending` reset to `queued` after threshold; record resent with same id |
| Two tabs, one edits the draft | draft is last-writer-wins; no record lost; queued payloads are immutable |
| IndexedDB unavailable (no localStorage fallback) | `storage_unavailable`; no outbox record; no multi-tab outbox at all |

---

## 13. Telemetry

Allowed: outcome code, reason code, revision, expected revision, attempts, duration, opaque owner/account id, conflict count, outbox age bucket, suppression reason aggregate.

Forbidden: allergen identifiers, full documents, dedup-key contents, titles containing allergen names, the payload's allergy array.

---

## 14. Acceptance criteria

- [ ] IndexedDB is the only store used for outbox records.
- [ ] No localStorage key is written or read for an outbox record.
- [ ] Every record state change is a `put` inside a `readwrite` transaction; creation + `nextSeq` bump is one transaction.
- [ ] Before send, the record is re-read from IndexedDB; `acked`/`failed`/`discarded`/missing records are not sent.
- [ ] The re-read and the `sending` status write are inside one transaction.
- [ ] On IndexedDB unavailability, the state is `storage_unavailable`, no outbox record is written, and the UI states the limitation.
- [ ] A preference edit is never silently downgraded to memory-only.
- [ ] Memory-only is an explicit user choice with a reload-loss warning.
- [ ] A crash leaves a `sending` record resettable to `queued` after a stale-send threshold, with the same mutation id.
- [ ] Two tabs sending the same mutation produce one revision and one stored response.
- [ ] Account switching does not transfer records; A's records stay under A's keys.
- [ ] BroadcastChannel is notification only; correctness does not depend on it arriving.
- [ ] Web Locks reduce collisions but do not replace the re-read guard or the server receipt.
- [ ] Telemetry never includes allergens, documents, or dedup-key contents.

---

## 15. Regression tests (spec, not executed)

| ID | Property | Environment |
|---|---|---|
| O1 | Record created in one IndexedDB `readwrite` transaction with `seq` bump | jsdom + fake IndexedDB |
| O2 | Record state change is a `put` inside a `readwrite` transaction | jsdom + fake IndexedDB |
| O3 | Before send, re-read from IndexedDB; `acked` not re-sent | jsdom + fake IndexedDB |
| O4 | Re-read and `sending` write in one transaction | jsdom + fake IndexedDB |
| O5 | `indexedDB` absent → `storage_unavailable`; no outbox key written | jsdom |
| O6 | `QuotaExceededError` → `storage_unavailable`; no false "saved" | jsdom + fake IndexedDB |
| O7 | Memory-only accept warns of reload loss; reload loses the change | jsdom |
| O8 | Crash with `sending` resets to `queued` after 60 s; same id retried | jsdom + fake IndexedDB |
| O9 | Crash with `queued` → same id sent on load | jsdom + fake IndexedDB |
| O10 | Two tabs, same mutation id, one commit → second send returns stored response; one revision | two real tabs (M) |
| O11 | Web Locks unavailable: two tabs may both send; server idempotency absorbs duplicate | two real tabs (M) |
| O12 | BroadcastChannel absent: correctness unaffected; tab re-reads on send | jsdom |
| O13 | Account switch: A's records not sent under B; assertion prevents mid-flight send | jsdom + fake IndexedDB |
| O14 | Record unreadable on load → discarded; draft retained if readable | jsdom + fake IndexedDB |
| O15 | Telemetry: no allergens, no documents, no dedup-key contents | jsdom + fake IndexedDB |

---

## 16. Residual limitations

- The server receipt is the ultimate guard against a duplicate revision. The client outbox cannot prevent a duplicate send in every interleaving; it reduces them and bounds them. This is honest and stated.
- IndexedDB unavailability is a real production condition. The design treats it as `storage_unavailable`, not as a hidden fallback. That is safer than a silent downgrade, but it is a degradation the user experiences.
- Web Locks reduce but do not eliminate the two-sender case. The residual — duplicate send absorbed by the receipt — is stated, not claimed away.
- A `sending` record reset after 60 s is a recovery aid. If the server had not committed, the retry will commit; if it had, the retry returns the stored response. The threshold is not a claim that the server did or did not commit.
