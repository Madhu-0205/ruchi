# RUCHI — Phase B0.8.6 Condition Remediation

## Correction of the Four Mandatory Pre-Implementation Conditions (P1–P4)

Date: 2026-11-15<br>
Phase: B0.8.6<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`<br>
Input: `RUCHI_PHASE_B0_8_5_FINAL_INDEPENDENT_REVIEW.md` §6, §7.1; `RUCHI_PHASE_B0_8_5_IMPLEMENTATION_GATE.md` §3.1; `RUCHI_PHASE_B0_8_5_FINAL_FINDINGS_REGISTER.md` §5; `RUCHI_PHASE_B0_8_4_RISK_DISPOSITION.md` §2.<br>
Mode: documentation-only<br>
No SQL executed. No migration authored.

---

## 0. Orientation

B0.8.5 imposed four conditions as pre-requisites to any implementation:

- **P1** — replace the non-atomic `localStorage` nonce "compare-and-swap" with an honest design;
- **P2** — adoption of a `legacy` account must defer, never create;
- **P3** — applying a `committed`/`resolved` document equal to the draft must reset `authored`;
- **P4** — fix the 63-character `contentHash` example to 64.

This document tells each condition's original text, the corrected design, the exact state transition, the failure cases, the acceptance criteria, the regression tests, and the residual limitations. It is the remediation register for conditions, not a re-architecture.

Where B0.8.4 proposed a correction that this phase rejects (the nonce CAS, §2.4 of `RUCHI_PHASE_B0_8_4_RISK_DISPOSITION.md`), this phase records the rejection explicitly and requires the replacement before the migration is authored.

---

## 1. P1 — Non-atomic localStorage nonce coordination (NOT RESOLVED → replaced)

### 1.1 Original condition

From B0.8.5 gate §3.1:

> Replace the `localStorage` nonce "CAS" with an honest design: delete the nonce claim, delete "the sender repeats this check before transmitting" as a safety argument, and choose one of — (a) durability requires IndexedDB with `storage_unavailable` otherwise, (b) lease-before-read single writer, (c) per-mutation append-only with a stated residual.

### 1.2 Why the B0.8.4 correction must not be carried forward

`RUCHI_PHASE_B0_8_4_RISK_DISPOSITION.md` §2.3 proposed adding a nonce compare-and-set to the localStorage fallback:

```ts
interface StoredRecord {
  ...OutboxRecord;
  nonce: string;
}
```

write: read, capture the nonce, write a new record with a fresh nonce, re-read, compare the stored nonce to the one just written, discard if they differ.

That algorithm is **not** a compare-and-set. `localStorage` offers no conditional write and no atomic read-modify-write. The nonce only detects a competing write that lands **between** one tab's write and that same tab's re-read — a window measured in microseconds, not a guarantee.

B0.8.5 §6.1 derives two interleavings and §6.2 derives an ack-resurrection:

| t | Tab A | Tab B | Stored |
|---|---|---|---|
| 1 | read `{nonce:A, status:queued}` | | `A/queued` |
| 2 | | read `{nonce:A, status:queued}` | `A/queued` |
| 3 | put `{nonce:B, status:sending}` | | `B/sending` |
| 4 | re-read → sees `B` = its own → "I won" | | `B/sending` |
| 5 | | put `{nonce:C, status:sending}` (unconditional) | `C/sending` |
| 6 | | re-read → sees `C` = its own → "I won" | `C/sending` |

A's write is lost and undetected because A's re-read happened before B's write. In the ack case, A writes `acked`, never re-reads, B writes `queued`, re-reads its own nonce and concludes it won — the record is resurrected and re-sent with no tab detecting it.

The nonce is a detection heuristic, not mutual exclusion, not ordering, not rollback.

### 1.3 Selection

**Option (a) is selected: IndexedDB is the authoritative durable outbox. localStorage is not used for outbox records at all.**

This is not a new invention. B0.8.2 §6.2 already proposes IndexedDB (`ruchi-sync-v1`, database version 1) as the primary store, with per-mutation records and atomic `readwrite` transactions. The correction is to stop pretending the localStorage fallback is equivalent, and to stop writing outbox records into localStorage.

The selected architecture:

- **IndexDB (primary, durable).** Database `ruchi-sync-v1` version 1. Object store `mutations`, key path `["ownerKey", "mutationId"]`; index `byOwnerSeq` on `["ownerKey", "seq"]`. Object store `meta`, key path `"ownerKey"`. Every state change to a record is a `put` inside one `readwrite` transaction; record creation plus `nextSeq` bump is one transaction.
- **Web Locks (coordination, not data authority).** `navigator.locks.request("ruchi-food-sync:" + ownerKey, ...)` serialises the sender per owner. Locks are advisory with respect to IndexedDB: they reduce collisions, they do not make the transaction atomic.
- **BroadcastChannel (notification only).** `"ruchi-sync"` carries "baseline advanced" and "entered conflict" signals so a peer re-reads. Correctness never depends on the message arriving; if it is delayed or absent, the tab re-reads on its own send.
- **Re-read before send (authoritative).** Before sending, the tab re-reads the record from IndexedDB. If status is `acked`, `failed` or `discarded`, the record is not sent. The re-read is inside the same transaction as any status bump when the implementation writes the bump, so the read and the decision are not separated by a free-threaded gap.

### 1.4 What happens when IndexedDB is unavailable

Define an explicit degraded mode. Do not silently fall back to a localStorage outbox.

| Condition | Behaviour |
|---|---|
| `setVersion` / `open` fails, or `window.indexedDB` is absent, or the request is denied | the sync block state becomes `storage_unavailable`; no outbox record is written; the user sees "We can't save this on your device right now" and may choose **Keep this change on screen only** (memory-only, explicit warning: will not survive a reload) or **Cancel** |
| The user accepted memory-only and a reload happens | the change is gone, and the UI said so at accept time; no false "saved" |
| Storage recovers (e.g. the user leaves private mode) | the user may retry an edit; no silent transition to "saved" |
| Out-of-scope: a partial IndexedDB write failure | the record write fails, the draft persists in the envelope, no record is queued, the UI says "not saved for sync"; the store does not invent a fallback backend |

A preference edit is **never** silently downgraded to memory-only. The `storage_unavailable` state is visible wherever the preference is shown (UI §11 in B0.8.2).

### 1.5 State transitions (authoritative path)

| Event | Before | After |
|---|---|---|
| Local edit | baseline equals server | draft written to envelope; one `mutations` record created in one transaction with `status=queued`, `seq=nextSeq`; `meta.nextSeq` bumped |
| Schedule send | no in-flight, no conflict, account/owner stable | `navigator.locks.request(...)` obtained; records processed in ascending `seq`; nothing sent if a lower-seq record is not terminal |
| Send | record `queued` | record `status=sending`, `attempts+=1`, `lastAttemptAt=now`; RPC; after: assert account/owner unchanged else leave record and discard result |
| Commit/resolved | record `sending` | `meta.baselineRevision` advanced; if draft equals committed document, draft written with `authored=false, origin="server"` (see P3), state `synced`; else draft kept, `draftDirty=true`, a **new** record enqueued for the remaining edit; record `status=acked`, `ackedAt=now` |
| Conflict (stale) | record `sending` | `conflict={server, draft, detectedAt}` persisted in envelope; record `acked` with outcome recorded; no auto-retry |
| Network/5xx | record `queued` | `attempts+=1`, `lastError`, `nextRetryAt` per backoff; record stays `queued` |
| Auth expiry | record `queued`/`sending` | outbox paused; record preserved; no send under guest |
| Record acknowledged | `sending` | `acked`; opportunistic GC after 7 days only if `status=acked` |
| Crash with `sending` | `sending` | on load, if `sending` and `lastAttemptAt` older than 60 s, reset to `queued`; same mutation id eligible to send again |

### 1.6 Failure cases

| Failure | Effect | Residual |
|---|---|---|
| IndexedDB unavailable | `storage_unavailable`; no outbox record; no durability claim | user may lose an in-memory draft on reload; that is stated |
| Quota exceeded | `storage_unavailable`; same as above | same |
| Web Lock unavailable | lease-fallback is **not** used for outbox correctness; the tab still reads the authoritative record before send; two tabs may both send, server serialises, loser gets a conflict, duplicate mutation id returns the identical receipt | duplicate send absorbed by the receipt; no double revision |
| BroadcastChannel absent | peer does not get the latency optimisation; tab re-reads on its own send | no correctness effect |
| Record write fails but draft write succeeded | draft persists; no record queued; UI says "not saved for sync" | no false durability |
| Crash with `sending` record | reset to `queued` after 60 s; same id retried; if the server already committed, the retry returns the stored response | one revision |
| Two tabs send the same mutation | one receipt; one revision; second send returns stored response | bounded, stated |
| GC deletes an acked record while a tab still holds an in-memory stale copy | the tab re-reads from IndexedDB before send and finds nothing to send, or finds `acked`/`failed`/`discarded` and does not send | the record is authoritative in IndexedDB; in-memory is not |

### 1.7 What is deleted

- The nonce field and the nonce-read-write-compare algorithm.
- The sentence "the sender repeats this check before transmitting" as a safety argument (it appeared in B0.8.4 Risk §2.3 and is echoed in B0.8.2 §6.4).
- The absolute claim "an acked record cannot be resurrected" on the localStorage fallback.

What is retained and corrected: the per-mutation record structure from B0.8.2 §6.3 (it is sound and is now the only outbox path), and the explicit `storage_unavailable` from B0.8.2 §9.

### 1.8 Acceptance criteria

- [ ] IndexedDB is the only store used for outbox records.
- [ ] No localStorage key is written or read for an outbox record.
- [ ] Every record state change is a `put` inside a `readwrite` transaction; creation + `nextSeq` bump is one transaction.
- [ ] Before send, the record is re-read from IndexedDB; `acked`/`failed`/`discarded` records are not sent.
- [ ] On IndexedDB unavailability, the state is `storage_unavailable`, no outbox record is written, and the UI states the limitation.
- [ ] A preference edit is never silently downgraded to memory-only.
- [ ] A crash leaves a `sending` record resettable to `queued` after a stale-send threshold, with the same mutation id.
- [ ] Two tabs sending the same mutation produce one revision and one stored response.
- [ ] A memory-only acceptance is explicit and warned that reload loses the change.

### 1.9 Regression tests (spec, not executed)

| ID | Property | Environment |
|---|---|---|
| BR1 | Outbox record created in one IndexedDB `readwrite` transaction with `seq` bump | jsdom + fake IndexedDB |
| BR2 | A record write failure leaves the draft intact and queues nothing | jsdom |
| BR3 | On `indexedDB` absent, state is `storage_unavailable`, no outbox key written | jsdom |
| BR4 | Memory-only accept warns of reload loss; reload loses the change | jsdom |
| BR5 | Before send, record re-read from IndexedDB; `acked` not re-sent | jsdom + fake IndexedDB |
| BR6 | Two tabs, same mutation id, one commit: second send returns stored response, one revision | two real tabs (M) |
| BR7 | Crash with `sending` resets to `queued` after threshold; same id retried | jsdom + fake IndexedDB |
| BR8 | `BroadcastChannel` absent: correctness unaffected; tab re-reads on send | jsdom |
| BR9 | Web Lock unavailable: two tabs may both send; server idempotency absorbs duplicate | two real tabs (M) |

### 1.10 Residual limitations

- The server receipt is the ultimate guard against a duplicate revision. The client outbox cannot prevent a duplicate send on its own in every interleaving; it reduces them and bounds them. This is honest and stated.
- IndexedDB unavailability is a real production condition (private mode, enterprise policies, storage pressure). The design treats it as `storage_unavailable`, not as a hidden fallback. That is safer than a silent downgrade, but it is a degradation the user experiences.
- Web Locks reduce but do not eliminate the two-sender case. The residual — duplicate send absorbed by the receipt — is stated, not claimed away.

---

## 2. P2 and V-09 — Defer adoption for legacy accounts

### 2.1 Original condition and finding

From B0.8.5 gate §3.1 (P2): "Adoption case `legacy` must **defer**, never create: creation from a guest draft requires account state `missing`."

From B0.8.5 findings register §5 (V-09): adoption into a `legacy` account can create revision 1 ignoring the account's legacy food data.

Evidence: B0.8.4 Adoption §4.3 case E — "treat account as having no document for adoption purposes" — combined with case C (authored + `missing` → create at revision 1), an authored guest draft adopted into a `legacy` account would create a row that omits the account's legacy allergy data.

### 2.2 Why this is a defect

`legacy` means no usable authoritative row exists while `profiles.extras` holds food data. That is exactly the state the backfill was meant to eliminate, and exactly the state in which the account's allergies are known to the server but not yet to the new authoritative table.

If adoption creates revision 1 from the guest draft, the account's legacy allergy data is never surfaced, never confirmed, and never blocks eligibility once the guest confirms. Fail-open in the direction that matters.

### 2.3 Corrected design

Account read states relevant to adoption:

| Read status | Meaning for adoption |
|---|---|
| `ok` | authoritative row exists; adoption branches on the draft |
| `missing` | no authoritative row; a guest authored draft may create revision 1 |
| `legacy` / `legacy_change_pending` / `legacy_unconfirmed` | the account has food data that has not been reconciled into the authoritative table; **do not create from a guest draft** |
| `unavailable` | cannot inspect; defer |
| `unsupported_schema` | preserve local draft; show update-required; do not adopt |

Adoption branches (corrected):

| Case | Guest draft | Account read | Action | Server write | Guest partition |
|---|---|---|---|---|---|
| A | empty | `ok` | copy server document into the account partition | none | released after verified copy |
| B | empty | `missing` | nothing to adopt; next edit creates revision 1 | none | released after verified copy |
| C | authored | `missing` | creation: commit `expected 0` | revision 1 | released after `committed` |
| D | authored | `ok` | adoption conflict | none until the user chooses | retained until acknowledged |
| E | any | `legacy` / `legacy_change_pending` / `legacy_unconfirmed` | **defer**: show "We're still preparing your account settings"; do not create; do not adopt; retain the guest draft | none | retained |
| F | any | `unavailable` | defer; retry later | none | retained |
| G | any | `unsupported_schema` | preserve local draft; show update-required | none | retained |

Case E now says, explicitly: "The account has food settings that have not yet been brought into the sync system. We're still preparing your account settings. Your device preferences are kept on this device until the account is ready."

Case E does **not** say "treat the account as having no document." It says the opposite: the account **does** have food data, it is simply not yet authoritative, and creating a row from the guest draft would omit it.

### 2.4 Transitions

```
AdoptionReading
  → AdoptEmpty          (draft empty, read ok)          → copy server doc; release guest
  → NoAdoptionNeeded     (draft empty, read missing)    → release guest; next edit creates
  → CreateFromGuest      (draft authored, read missing) → commit expected 0; release after committed
  → AdoptionConflict     (draft authored, read ok)      → panel; no RPC before choice
  → DeferredLegacy       (read legacy / legacy_change_pending / legacy_unconfirmed)
  → DeferredUnavailable  (read unavailable)
  → DeferredSchema       (read unsupported_schema)

DeferredLegacy
  → AdoptionReading      on retry when read becomes ok / missing
  → DeferredLegacy       on retry while still legacy

DeferredUnavailable
  → AdoptionReading      on retry when read becomes available

DeferredSchema
  → AdoptionReading      after the user updates the app / schema
```

A retry is a fresh read, not a re-submission. The guest draft is preserved across retries; it is released only on an acknowledged outcome or an explicit "keep account" after confirmation.

### 2.5 Unknown allergen IDs during deferred adoption

The guest draft may contain unknown identifiers. They are preserved in the draft (listed as unresolved, blocking confirmation), but they do **not** accelerate creation. They also do **not** cause the account to be treated as `missing`. The presence of unknown IDs is a draft property, not an account-state property.

The account's legacy food data (which may itself contain unknown IDs from an older client) is preserved in `profiles.extras` until reconciliation; adoption does not touch it.

### 2.6 Idempotency

A deferred adoption is a read with a decision, not a mutation. There is no mutation id to idempotenize at this stage. If the user retries, each retry is a fresh read and the same branch is taken until the read state changes. The guest draft is not mutated by the retry.

If the account later becomes `missing` (e.g. after a reconciliation that migrates the legacy data and then the account has no row — unlikely but possible), the retry re-classifies and case C may apply. The mutation id is generated at creation time (case C), not at deferral time.

### 2.7 Account switching

A guest draft is scoped to the guest owner key. Adoption is scoped to the account being signed into. If the user switches away from the account during a deferred adoption:

- the deferred state is abandoned (timers cancelled, UI returns to guest);
- the guest draft remains under the guest owner key;
- the draft is **not** transferred to another account on sign-in;
- if the user later signs back into the same account and the read is still `legacy`, the deferral is re-evaluated from scratch.

Account switching never transfers one user's guest draft to another account. The draft is always read from the guest owner key and always evaluated against the account being signed into at that moment.

### 2.8 UI states

| State | Copy |
|---|---|
| Deferred legacy | "We're still preparing your account settings. Your device preferences are kept on this device until the account is ready." |
| Deferred unavailable | "We couldn't verify your account preferences. Your device preferences are kept on this device." |
| Deferred schema | "Your device preferences are kept on this device. Update the app to sync them." |

In all deferred states, the device preferences are described as **kept on this device**, not lost and not applied.

### 2.9 Failure cases

| Failure | Effect | Recovery |
|---|---|---|
| Read returns `legacy` and stays `legacy` | defer; guest draft retained | reconciliation (stage 7) migrates the legacy data; retry then re-classifies |
| Read returns `legacy_change_pending` | defer; the legacy marker is newer than the revision | reconciliation clears the marker; retry then re-classifies |
| Read returns `legacy_unconfirmed` | defer; the authoritative row exists but is generation 1 | the generation-1 review panel is the account's own flow; adoption does not race it |
| Read unavailable, then available as `legacy` | defer again; do not create | same as above |
| Guest draft contains unknown IDs | preserved in draft; do not accelerate creation | user removes/corrects them, or registry adds them |
| Retry while still deferred | same branch; no mutation id created | no idempotency concern at deferral stage |

### 2.10 Acceptance criteria

- [ ] A guest draft is never used to create a row against a `legacy` / `legacy_change_pending` / `legacy_unconfirmed` account.
- [ ] Case E defers and retains the guest draft; it does not create and does not adopt.
- [ ] The guest draft is preserved across retries.
- [ ] Unknown IDs in the guest draft do not cause the account to be treated as `missing`.
- [ ] Account switching does not transfer the guest draft to another account.
- [ ] Re-sign-in to the same account re-evaluates deferral from a fresh read.
- [ ] The UI states the preference is kept on the device in all deferred states.

### 2.11 Regression tests (spec, not executed)

| ID | Property | Environment |
|---|---|---|
| AR1 | Authored guest draft + account read `legacy_change_pending` → deferred, no creation | jsdom + fake storage |
| AR2 | Authored guest draft + account read `legacy_unconfirmed` → deferred | jsdom |
| AR3 | Authored guest draft + account read `legacy` → deferred | jsdom |
| AR4 | Authored guest draft + account read `missing` → case C, creation at revision 1 | jsdom + fake storage |
| AR5 | Deferred adoption retry while still `legacy` → same branch; draft preserved | jsdom |
| AR6 | Deferred adoption retry after read becomes `missing` → re-classify to case C | jsdom + fake storage |
| AR7 | Guest draft with unknown IDs + `legacy` account → deferred; unknowns preserved in draft | jsdom |
| AR8 | Sign-out during deferred adoption → abandoned; guest draft retained under guest key | jsdom + fake storage |
| AR9 | Sign-in to a different account → guest draft not transferred | jsdom + fake storage |
| AR10 | Re-sign-in to the same account → fresh read re-evaluates deferral | jsdom + fake storage |

### 2.12 Residual limitations

- Deferral depends on the read returning a `legacy`-class state. If the read is `unavailable` and the implementation cannot distinguish `legacy` from `missing`, it must defer conservatively (treat as not-`missing`), not create. The corrected branch F does this.
- After the backfill (stage 2) and reconciliation (stage 7), the `legacy` read state should be rare. But the design must not rely on rollout ordering to be correct; it must forbid creation against a `legacy` account even if that state is unlikely.
- A race between the read and a legacy write arriving just after the read is handled by the retry: the next read sees `legacy_change_pending` and defers again. No creation occurs in that window.

---

## 3. P3 and V-10 — Correct the authored lifecycle

### 3.1 Original condition and finding

From B0.8.5 gate §3.1 (P3): "Applying a `committed`/`resolved` document equal to the draft sets `authored = false`, `origin = \"server\"`."

From B0.8.5 findings register §5 (V-10): `authored` is never reset after a successful commit, causing spurious adoption conflicts and permanently false `isEmptyDraft`.

Evidence: B0.8.4 Adoption §3.2 rule 5 — `authored = false` only on discard or adopting into a non-authored draft. No path resets it after a commit.

### 3.2 The defect

After a successful commit, the draft equals the server document, but `authored` remains `true`. Consequences:

- `isEmptyDraft(d) = d === null || d.authored === false` is permanently `false` for that user after the first edit.
- Every later adoption of that partition (e.g. after sign-out and back-in, or after a device transfer) compares the draft to the server document, finds them equal, and still reports an adoption conflict because the draft is authored.
- The user sees a conflict panel for identical content.

This is behaviour-spurious, not safety-critical. The server never sees `authored`, and the server's authority is unchanged. But it is visible in the first week of a staged rollout and undermines the empty-draft fast path.

### 3.3 Corrected lifecycle

Fields (from B0.8.4 Adoption §3.1):

```ts
interface FoodPreferenceDraft {
  diet: "vegetarian" | "eggetarian" | "non-vegetarian" | null;
  allergies: string[];
  review: "needs_review" | "confirmed_none" | "confirmed_selection" | "unrecognized";
  schemaVersion: 1;
  confirm: boolean;

  authored: boolean;
  origin: "user" | "server" | "legacy-review" | "none";
  authoredAt: number | null;
}
```

Rules (corrected and extended):

1. Every user edit path sets `authored = true`, `origin = "user"`, `authoredAt = now`. Including: allergy toggle, allergen removal, diet change, either confirmation action, clearing all allergies to `[]`.
2. A server read into a clean draft sets `origin = "server"`, `authored = false`, `authoredAt = null`.
3. Envelope normalisation for an envelope that predates the sync block produces `{ authored: false, origin: "none", authoredAt: null }`. This is the upgrade path.
4. Adoption copies the draft **verbatim**, including `authored`.
5. **Applying a `committed` or `resolved` document:**
   - if the document equals the current draft (deep equality of diet, allergies, review, schemaVersion, confirm): set `authored = false`, `origin = "server"`, `authoredAt = null`.
   - if the document differs from the current draft (the user edited during flight): keep `authored = true`, `origin = "user"`, `authoredAt` unchanged; advance the server baseline; keep `draftDirty = true`; enqueue a new mutation for the remaining edit.
   - in both cases, clear the in-flight record only after the response is applied.
6. Discarding the draft after an explicit user action sets `authored = false`, `origin = "none"`, `authoredAt = null`.
7. Adopting a server document into a draft that was not authored sets `origin = "server"`, `authored = false`, `authoredAt = null` (rule 2 already covers this as a server read; adoption A is equivalent).
8. A server read must not erase a pending local change. If `authored = true` and the user has a queued record, a server read updates the baseline but does not clear `authored`.
9. Conflict resolution must not clear a newer edit. If the user edited during the conflict, the resolution applies to the conflict's baseline; the newer draft is preserved as `authored = true` and a new record is enqueued (rule 5 case 2).
10. Restart and account switch preserve the lifecycle: `authored` and `authoredAt` travel with the draft in the partition; they are not recomputed on load.

### 3.4 Timeline: two edits and one delayed acknowledgement

```
t0  user signs in; server read → draft D0, authored=false, origin=server
t1  user toggles peanut → D1, authored=true, origin=user, authoredAt=t1
t2  send begins; mutation M1 created with payload D1, expected revision R; inFlight=M1
t3  user edits diet to vegetarian while M1 in flight → D2 (allergies still peanut, diet vegetarian),
     authored=true, origin=user, authoredAt=t3; draftDirty=true
t4  server acks M1 → committed document CD1 = D1 at revision R+1
t5  apply CD1:
     CD1 != D2 (diet differs: CD1 still the pre-t3 diet, D2 is vegetarian)
     → authored stays true, origin stays user, authoredAt stays t3
     → baseline advanced to R+1; draftDirty stays true
     → new mutation M2 enqueued with payload D2, expected revision R+1
t6  server acks M2 → committed document CD2 = D2 at revision R+2
t7  apply CD2:
     CD2 == D2 (deep equality)
     → authored = false, origin = server, authoredAt = null
     → baseline advanced to R+2; draftDirty = false; state = synced
```

If the acknowledgement at t4 had been delayed until after t6, the same logic applies: each acknowledgement is applied against the then-current draft, and the final one that matches clears `authored`.

### 3.5 Edge cases

| Situation | Effect on authored |
|---|---|
| Commit equals draft | authored = false, origin = server |
| Commit differs from draft (user edited during flight) | authored unchanged (true), origin unchanged (user) |
| Resolution `use_server` returns the server document | applied like a commit: equals draft → authored false; differs → authored true, new record enqueued |
| Resolution `use_local` returns a document the user submitted | same as commit semantics against the draft at resolution time |
| Conflict panel open; server advances; user had edited | draft preserved as authored; resolution applies to conflict baseline; newer draft enqueued |
| Draft discarded by user | authored = false, origin = none |
| Restore from a queue record | record payload, not draft; draft lifecycle unchanged |
| Sign-out | draft frozen with its authored state |
| Sign-back-in; server read into a clean draft | authored = false only if the draft was not authored; if authored=true and a queued record exists, the read updates baseline but does not clear authored |

### 3.6 Failure cases

| Failure | Effect | Recovery |
|---|---|---|
| Commit response lost; retry returns committed | applied as above when it arrives; if it equals the then-current draft, authored cleared | none |
| Two commits in flight (user edited twice); first commit differs from later draft | first commit applied (authored stays true); later commit applied against later draft | none |
| Crash after commit, before apply | on reload, the record is still `sending`/`queued`; retry returns the stored response; applied as above | none |
| Draft equals server document but authored=true due to a bug | adoption conflict for identical content | corrected by rule 5; not auto-healed, so the first corrected build clears it on the next commit that matches |
| Modified client lies about authored | only the client's own data is affected; server cannot see authored | not a security boundary |

### 3.7 Acceptance criteria

- [ ] A successful commit that equals the draft sets `authored = false`, `origin = "server"`, `authoredAt = null`.
- [ ] A successful commit that differs from the draft leaves `authored = true` and enqueues a new mutation for the remaining edit.
- [ ] `isEmptyDraft` becomes true after a commit that matches the draft.
- [ ] A resolution `use_server` is applied like a commit against the draft at resolution time.
- [ ] A server read does not clear `authored` when a queued record exists.
- [ ] Conflict resolution does not clear a newer local edit.
- [ ] `authored` and `authoredAt` survive restart and account switch.
- [ ] A draft discarded by the user is `authored = false`, `origin = "none"`.

### 3.8 Regression tests (spec, not executed)

| ID | Property | Environment |
|---|---|---|
| LR1 | Commit equals draft → authored=false, origin=server | jsdom + fake storage |
| LR2 | Commit differs from draft → authored unchanged, new record enqueued | jsdom + fake storage |
| LR3 | Two edits, one delayed ack: first ack differs → authored stays true; second ack matches → authored=false | jsdom + fake storage |
| LR4 | `use_server` resolution equals draft → authored=false | jsdom + fake storage |
| LR5 | `use_server` resolution differs from draft → authored stays true, new record enqueued | jsdom + fake storage |
| LR6 | Server read while queued record exists → authored unchanged | jsdom |
| LR7 | Conflict panel open; server advances; user edited → draft preserved, new record enqueued | jsdom + fake storage |
| LR8 | Restart preserves authored and authoredAt | jsdom + fake storage |
| LR9 | Account switch preserves authored in the frozen partition | jsdom + fake storage |
| LR10 | Discard draft → authored=false, origin=none | jsdom + fake storage |
| LR11 | `isEmptyDraft` true after matching commit | jsdom |
| LR12 | Identical draft/server after commit → no adoption conflict on later adoption | jsdom + fake storage |

### 3.9 Residual limitations

- Deep equality of diet, allergies, review, schemaVersion, confirm is the trigger. If the implementation uses a weaker comparison (e.g. reference equality or a subset of fields), authored may not clear when it should, or may clear when it should not. The acceptance criteria require deep equality of the documented fields.
- A modified client can still lie about `authored`. That harms only the client's own UI and draft lifecycle; the server is unaffected.
- `authoredAt` is diagnostic only. If the implementation omits it, the rule still holds via `authored` and `origin`; `authoredAt` is not required for correctness.

---

## 4. P4 and V-11 — Correct the hash example

### 4.1 Original condition and finding

From B0.8.5 gate §3.1 (P4): "Fix the 63-character `contentHash` example to 64 characters."

From B0.8.5 findings register §5 (V-11): a normative `contentHash` example is 63 characters, violating its own validator.

Evidence: B0.8.4 Conflict Response §5.6 — the `contentHash` value is 63 characters. The contract requires `^[0-9a-f]{64}$`.

### 4.2 Hash specification (consolidated)

Algorithm: SHA-256. Output: lower-case hex, exactly 64 characters.

Canonical input: the semantic document, not the revision or timestamps. Specifically, the function documented in B0.8.2 Database §3.3:

```sql
create or replace function public.food_preference_content_hash(
  p_diet text,
  p_allergies jsonb,
  p_status text
) returns text
language sql
immutable
set search_path = public
as $$
  select encode(
    sha256(convert_to(
      concat_ws('|',
        'v1',
        coalesce(p_diet, ''),
        p_allergies::text,
        p_status
      ),
      'UTF8'
    )),
    'hex'
  );
$$;
```

Canonical payload serialization:

- `v1` literal prefix.
- diet: `coalesce(p_diet, '')` — empty string for null.
- allergies: `p_allergies::text` — the jsonb text output of the array, stable for arrays of scalars, preserving order.
- status: the stored `allergy_status`, one of `needs_review`, `confirmed_none`, `confirmed_selection`, `unrecognized`.

Encoding: UTF-8 before hashing. Output: hex, lower-case, exactly 64 characters.

The hash covers the semantic document. Two identical documents at different revisions share a hash; that is intentional (detecting unintended value changes).

### 4.3 Example values

All example values in normative payloads must be exactly 64 lower-case hex characters. They are illustrative, not executed digests. Each is labelled as illustrative.

Corrected illustrative value for §5.1 (committed), replacing the existing 64-character value only if it is not already 64 — the existing §5.1 value is 64 characters and is retained; only §5.6 was 63.

For §5.6, replace the 63-character value with a 64-character illustrative value:

```
7d1e2f3a4b5c6d7e8f901a2b3c4d5e6f70819a2b3c4d5e6f708192a3b4c5d6e0
```

Counted: 64 characters. This is labelled illustrative; it is not claimed as the digest of any particular payload.

If an implementer computes the actual digest of the §5.6 payload (vegetarian, `["milk","peanut"]`, `confirmed_selection`), that digest will differ from this illustrative value, and that is expected: the example is illustrative, not canonical-per-payload.

### 4.4 Where to check

Every `contentHash` occurrence in normative payloads across the document set:

- B0.8.4 Conflict Response §5.1, §5.2, §5.3, §5.4, §5.5, §5.6.
- B0.8.2 Database §3.3 (the function, not an example).
- Any other document that reproduces a normative payload.

Each must be exactly 64 lower-case hex characters. If a document reproduces a payload, it must either compute the real digest of that payload or label the value illustrative and ensure it is 64 characters.

### 4.5 Tests (spec, not executed)

| ID | Property | Environment |
|---|---|---|
| HC1 | `contentHash` regex `^[0-9a-f]{64}$` on every normative example | document inspection + unit test of the validator |
| HC2 | The hash function returns 64 lower-case hex for a known input | throwaway Postgres (D) |
| HC3 | Two identical documents at different revisions produce the same hash | throwaway Postgres (D) |
| HC4 | Changing diet changes the hash | throwaway Postgres (D) |
| HC5 | Changing allergy order changes the hash (order is part of intent) | throwaway Postgres (D) |
| HC6 | `null` diet and empty-string diet produce different hashes | throwaway Postgres (D) |
| HC7 | The illustrative example is 64 characters and matches the regex, even though it is not the digest of the payload | document inspection |

### 4.6 Residual limitations

- An illustrative value is not the digest of the payload it accompanies. The contract must say so, and the validator must accept any 64-hex string as well-formed, not only a specific one. The acceptance criteria require the regex check, not a specific value check, on examples.
- The hash does not cover revision, timestamps, `last_mutation_id`, or the guard. A document that changes only those fields shares a hash with its prior semantic self. That is intentional and documented.
- If the deployed PostgreSQL lacks `sha256(bytea)`, the fallback is `pgcrypto`'s `digest(..., 'sha256')`. The migration must record which was used; the hash value is the same algorithm, so the example is unaffected.

---

## 5. V-12 — Reconciliation with a marker but no preference row

### 5.1 Problem

From B0.8.5 findings register §5 (V-12): reconciliation with no preference row is undefined.

Evidence: B0.8.4 Adoption §5.3 requires `p_expected_revision >= 1`. A legacy marker can exist with no row if an old client wrote food before any B0.8 creation (e.g. before the backfill, or if the row was deleted).

### 5.2 Recovery path

A marker can exist with no authoritative row in these situations:

- an old client wrote food into `profiles.extras` before any B0.8 invocation wrote a row into `user_food_preferences`;
- the row was deleted (e.g. account deletion and recreation, or a corrective migration) while the marker was not cleared;
- a partial migration left the marker but not the row.

In all cases, the claim already suppresses: `missing_preferences` is a reason. So this is not unsafe. But the recovery path must be defined so an implementer does not block or create the wrong thing.

### 5.3 Defined recovery

**Path A — commit first, then reconcile.**

1. The user has a marker and no row. The read returns `legacy_change_pending` with no document (or a document derived from the legacy mirror for display only).
2. The user confirms a diet and allergies (the legacy values offered as the starting draft, or a new selection). This is a normal commit with `expected_revision = 0` (creation). The commit:
   - creates revision 1;
   - writes the mirror (clearing the marker — the RPC mirror update sets `food_preferences_legacy_written_at = null`);
   - returns the committed document.
3. After the commit, the marker is null (cleared by the mirror write). Reconciliation is therefore not required — the commit already cleared it.

**But wait** — the marker clear in a normal commit is correct only if the written values supersede the legacy write. In Path A, the user is confirming the legacy values (or a new selection) for the first time, so the written values do supersede the legacy write, and clearing the marker is correct.

If the user confirms values that do **not** include the legacy values (e.g. the legacy had `peanut` and the user confirms `milk` only), then Path A would silently drop `peanut`. That is the V-09 failure mode again, but in a no-row context. So Path A must require that the draft offered for confirmation includes the legacy values, marked unconfirmed, exactly as the legacy review panel does.

So the corrected Path A:

1. Read returns `legacy_change_pending` with no authoritative row; the legacy values are loaded from `profiles.extras` for display and offered as the starting unconfirmed draft.
2. The user confirms (keeps or removes) the legacy values. The commit is a creation with `expected_revision = 0`, and the written values supersede the legacy write, so the mirror clear is correct.
3. The marker is cleared by the mirror write; reconciliation is not needed.

**Path B — reconcile cannot run; return `no_current_document`.**

If the implementation prefers to keep reconciliation as the only marker-clearing path (to avoid relying on the mirror clear in a creation), then:

1. The user has a marker and no row.
2. `reconcile_legacy_food_preferences` requires `p_expected_revision >= 1` and cannot run.
3. The client receives `no_current_document` (or a dedicated outcome `legacy_no_current_document`) and the UI states: "Your account settings are still being prepared. Please confirm your allergies to continue."
4. The user confirms a diet and allergies via an ordinary commit (creation, `expected_revision = 0`). The commit clears the marker via the mirror write (because the written values supersede the legacy write).
5. After the commit, the marker is null, and the account is eligible (subject to generation and confirmation).

Both paths clear the marker via the mirror write on the first confirming commit. The difference is whether reconciliation is offered as a separate step (it is not, because there is no row to reconcile). The corrected design states this explicitly.

### 5.4 What the reconciliation operation returns when there is no row

If a client calls `reconcile_legacy_food_preferences` with the marker token but there is no row:

- The function reads the row under `FOR UPDATE`; not found.
- It returns `no_current_document` (or a dedicated outcome) with the reason `legacy_no_current_document` and a hint that the user should confirm first.
- It does **not** create a row.
- It does **not** clear the marker without a row (there is nothing to clear the marker *with* — the marker clear is atomic with the new revision, and there is no new revision to write).

This is consistent with the existing `no_current_document` outcome for `commit_food_preferences` when `expected_revision >= 1` and no row exists.

### 5.5 Lost response after the first commit

If the first confirming commit's response is lost, the retry returns the stored `committed` response with the same revision 1. The marker was cleared by the mirror write in the first commit; the retry does not re-clear it (it is already null) and does not create a second revision. The receipt idempotency applies.

### 5.6 Sign-out during review

If the user signs out during the review of a marker-with-no-row state:

- the draft (with the legacy values offered) is frozen in the partition;
- the marker remains in `profiles`;
- on sign-back-in, the read returns `legacy_change_pending` again; the draft is restored; the user continues the review;
- if the user signed out after the commit but before the ack, the retry on sign-back-in returns the stored response and clears the marker (already cleared).

### 5.7 Failure cases

| Failure | Effect | Recovery |
|---|---|---|
| Marker exists, no row, user confirms legacy values | creation at revision 1; marker cleared by mirror write; eligible (subject to generation) | none |
| Marker exists, no row, user confirms values that omit legacy values | V-09 failure mode; must not create; must defer or require the legacy values in the draft | corrected by requiring the legacy values as the starting draft |
| `reconcile_legacy_food_preferences` called with no row | `no_current_document` / `legacy_no_current_document`; no row created; no marker cleared | user confirms first via creation |
| Lost response after first commit | retry returns stored `committed`; one revision; marker cleared once | none |
| Sign-out during review | draft frozen; marker preserved; on return, review continues | none |
| Another legacy write arrives during the review (before the first commit) | marker moves; the token is stale; the commit's mirror write still clears the marker only if the written values supersede the *new* legacy write — if not, the marker is re-set by the trigger | user re-reviews with the new values |

### 5.8 Acceptance criteria

- [ ] A marker with no row is a defined state; the read returns `legacy_change_pending` with no authoritative document (or a legacy-mirror-derived display document).
- [ ] The first confirming commit (creation, `expected_revision = 0`) clears the marker via the mirror write, and only if the written values supersede the legacy write.
- [ ] The draft offered for confirmation includes the legacy values, marked unconfirmed.
- [ ] `reconcile_legacy_food_preferences` with no row returns `no_current_document` (or `legacy_no_current_document`) and does not create a row or clear the marker.
- [ ] A lost response after the first commit returns the stored response; one revision.
- [ ] Sign-out during review preserves the draft and the marker; sign-back-in re-continues the review.
- [ ] Notification eligibility remains suppressed until the first confirming commit clears the marker and the generation/confirmation requirements are met.

### 5.9 Regression tests (spec, not executed)

| ID | Property | Environment |
|---|---|---|
| NR1 | Marker exists, no row: read returns `legacy_change_pending` with no authoritative document | throwaway Postgres (D) |
| NR2 | Marker exists, no row: first confirming commit (creation) clears the marker via mirror write | throwaway Postgres (D) |
| NR3 | Marker exists, no row: commit that omits legacy values does not clear the marker (or is rejected) | throwaway Postgres (D) |
| NR4 | `reconcile_legacy_food_preferences` with no row returns `no_current_document` / `legacy_no_current_document` | throwaway Postgres (D) |
| NR5 | Lost response after first commit: retry returns stored `committed`; one revision | throwaway Postgres (D) |
| NR6 | Sign-out during review: draft preserved; marker preserved; sign-back-in re-continues | jsdom + fake storage + throwaway Postgres (D) |
| NR7 | Another legacy write during review: marker re-set if values do not supersede | throwaway Postgres (D) |
| NR8 | Claim suppresses while marker exists, no row (`missing_preferences`) | throwaway Postgres (D) |

### 5.10 Residual limitations

- The mirror clear in a creation is correct only if the written values supersede the legacy write. If the user confirms a selection that omits a legacy allergy, the marker should not be cleared. The acceptance criteria require that the draft offered for confirmation includes the legacy values; if the implementation allows a creation that omits them, the marker clear is wrong and V-09 re-applies.
- If the row was deleted by a corrective migration while the marker was not cleared, the marker is stale. The recovery path still works (commit first, then the mirror clear), but the marker's timestamp no longer corresponds to a real legacy write. That is a migration-recovery edge case; the design does not claim to handle it automatically, and a separate reviewed migration should clear stale markers in that scenario.

---

## 6. Cross-document consistency

The corrected designs in this document must propagate to the document set. This section records the required propagations; the amended files are created by B0.8.6 (see §7). This section does not itself amend the files.

| Source | What changes | Where it propagates |
|---|---|---|
| P1 (this §1) | Outbox is IndexedDB only; no localStorage outbox; `storage_unavailable` on IDB absence; delete nonce; delete "repeats this check" safety claim | B0.8.2 Revised API/Outbox §6.3 (fallback removed), §6.4 (acknowledgement), §9 (storage failure), §8 (multi-tab — Web Locks retained, lease fallback removed as outbox authority), B0.8.4 Risk §2 (nonce correction rejected, replaced by P1), B0.8.2 Rollout §8 (stage 6 description), B0.8.2 Test Matrix §5 (C1–C15, M1–M10 updated), B0.8 Security/Notification §8 (post-claim residual restated), B0.8 API/Outbox Contract §7 (sending algorithm — re-read from IDB) |
| P2/V-09 (this §2) | Adoption case E defers; creation requires `missing`, not `legacy` | B0.8.4 Adoption §4.3 (case E rewritten), §4.5 (state machine — `DeferredLegacy` added), §5.7 (interaction — adoption into a legacy-pending account defers), §4.7 (invariants — no creation against legacy), B0.8.4 Regression Test Matrix (adoption scenarios updated), B0.8 API/Outbox Contract §2 (read result table — `legacy` not "no document") |
| P3/V-10 (this §3) | Applying a matching committed/resolved document sets `authored=false, origin=server` | B0.8.4 Adoption §3.2 (rule 5 extended), §3.3 (classification — `isEmptyDraft` definition unchanged but rule 5 now clears it), §4.5 (state machine — `Acknowledged` transition clears authored when matching), §7 (failure/recovery), B0.8.2 API/Outbox §7.4 (applying committed — clarified), B0.8.2 Test Matrix §5 (C25–C31, adoption) and §2.6 (U60–U66 sync state) |
| P4/V-11 (this §4) | All normative `contentHash` examples are 64 hex; illustrative values labelled | B0.8.4 Conflict Response §5.1–§5.6 (each example checked; §5.6 corrected), §6.2 (contract tests S8), B0.8.2 Database §3.3 (hash function — unchanged, referenced), B0.8.2 Test Matrix §2.3 (U34–U36) |
| V-12 (this §5) | Reconciliation with no row returns `no_current_document` / `legacy_no_current_document`; first confirming commit clears marker via mirror write; legacy values offered as starting draft | B0.8.4 Adoption §5.3 (operation — no-row outcome added), §5.7 (required behaviours — no-row case), §5.8 (invariants), §5.4 (atomicity — clarified that creation clears marker only when values supersede), B0.8.4 Regression Test Matrix (reconciliation scenarios), B0.8.2 Database §6.4 (mirror clear — clarified), §8.2 (what happens to an old-client write — no-row path added), B0.8.2 Security/Notification §6.2 (claim — `missing_preferences` already covers) |

---

## 7. Deliverables produced by this phase

This phase produces seven documents; this is the first. The others:

1. `RUCHI_PHASE_B0_8_6_FINAL_CONDITION_REMEDIATION.md` — this document.
2. `RUCHI_PHASE_B0_8_6_OUTBOX_AND_DEGRADED_MODE.md` — the authoritative outbox design (IndexedDB, Web Locks, BroadcastChannel, re-read, `storage_unavailable`, crash/quota/account-switch).
3. `RUCHI_PHASE_B0_8_6_ADOPTION_AND_AUTHORED_LIFECYCLE.md` — corrected adoption (case E deferral, unknown-ID handling, account-switch isolation) and the authored lifecycle (rule 5 correction, timeline, edge cases).
4. `RUCHI_PHASE_B0_8_6_HASH_AND_RECONCILIATION_CORRECTIONS.md` — hash specification and example corrections, and the no-row reconciliation recovery path.
5. `RUCHI_PHASE_B0_8_6_UPDATED_TEST_MATRIX.md` — updated regression matrix with the new tests from §1.9, §2.11, §3.8, §4.5, §5.9.
6. `RUCHI_PHASE_B0_8_6_FINDINGS_DISPOSITION.md` — disposition of P1–P4 and V-09–V-12 with traceability.
7. `RUCHI_PHASE_B0_8_6_CLOSURE_REPORT.md` — closure.

The amendments in items 2–4 are the "corrected design" deliverables; item 1 summarises them; item 5 is the test plan; item 6 is the disposition register; item 7 is the closure. The existing B0.8.2–B0.8.4 documents are preserved as historical records; the amendments are additive (new or replacement documents), not silent overwrites. Where a B0.8.4 correction is rejected (the nonce CAS), this is stated explicitly in the disposition register and in item 2.

---

## 8. What this phase does not do

- It does not author SQL. The functions, triggers, and constraints discussed are referenced from B0.8.2–B0.8.4 and are unchanged by this phase except as documented in the propagation table.
- It does not modify source. The existing `storage.ts`, `envelope.ts`, and `supabase-data.ts` are read for context only.
- It does not execute SQL or tests.
- It does not change Supabase, RLS, or env.
- It does not start B0.9.

---

## 9. Residual risks after remediation

| Risk | Residual | Accepted by |
|---|---|---|
| IndexedDB unavailable | `storage_unavailable`; no outbox durability; memory-only is explicit and warned | Documented limitation |
| Two tabs both send without Web Locks | Server serialises; loser gets conflict; duplicate mutation id returns stored response | Bounded, stated |
| Draft regression across tabs (display-only) | N-01 accepted; queued payloads immutable | Accepted (N-01) |
| Old client changes an allergy | Detected and suppressed; not prevented until stage 9 | Documented limitation |
| Unknown allergen | Permanent suppression until resolved (if D-V05 = a) | Product decision |
| Registry rename | Mass suppression until re-confirm; no tooling | Operational decision |
| Push delivered after a preference change | Cannot be recalled | Documented limitation |
| Marker with no row, user confirms values omitting legacy | V-09 failure mode; corrected by requiring legacy values in draft | Corrected, with residual if implementation allows omission |
| `authoredAt` diagnostic omitted | Rule still holds via `authored`/`origin` | Non-blocking |

---

## 10. What requires independent review

1. The P1 selection (IndexedDB-only outbox, no localStorage outbox) — confirm this matches the project's actual storage capabilities and the rollout's stage 6 commitment.
2. The P2 deferral logic — confirm case E deferral is the intended product behaviour and that the deferred UI copy is acceptable.
3. The P3 authored-reset rule — confirm deep equality of diet, allergies, review, schemaVersion, confirm is the intended trigger, and that `authoredAt` is acceptable as diagnostic-only.
4. The P4 illustrative values — confirm the contract's "illustrative" labelling is sufficient for the team and that no example is expected to be a real digest.
5. The V-12 no-row recovery path — confirm the team prefers Path A (creation clears marker) or Path B (reconciliation returns `no_current_document`), and that the mirror-clear-in-creation is acceptable given the "values must supersede" constraint.
6. The operational decisions (O1, O2, O3, O4, S1, A1, C1, C2, C4, N-03, D-V05) — these are not design defects and are not resolved by this phase; they remain open from B0.8.2/B0.8.5.

Final condition remediation is documentation-only and is not implementation approval.
