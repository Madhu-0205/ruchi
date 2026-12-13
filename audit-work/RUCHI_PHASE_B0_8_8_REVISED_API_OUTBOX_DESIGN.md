# RUCHI — Phase B0.8.8 Revised API and Outbox Design

## Corrected Read/Write Contract, the Durable Outbox, and the Canonical Hash v2

Date: 2026-11-19<br>
Phase: B0.8.8 — specification only<br>
Standing: normative. Supersedes the corresponding sections of `RUCHI_PHASE_B0_8_6_OUTBOX_AND_DEGRADED_MODE.md` (§2, §6) and `RUCHI_PHASE_B0_8_6_HASH_AND_RECONCILIATION_CORRECTIONS.md` (§1, §2). B0.8.4 §5.6 is superseded as normative and preserved as history — see §6.7.<br>
Companions: `RUCHI_PHASE_B0_8_8_REVISED_ARCHITECTURE.md`, `…REVISED_DATABASE_DESIGN.md`, `…REVISED_SECURITY_NOTIFICATION_DESIGN.md`, `…REVISED_TEST_MATRIX.md`

---

## 0. Scope

Five corrections live here: RF-02 (outbox resurrection claim), RF-08 (`schemaVersion` in the record), RF-10 and RF-03 (canonical hash inputs), RF-04 (document of record for the corrected hash example), and RF-11 (the ack crash window). Adoption state rules are in the architecture document; the claim is in the security document.

## 1. Write contract

### 1.1 `commit_food_preferences`

```ts
commit_food_preferences({
  mutationId: string;            // uuid; the idempotency key
  expectedRevision: number;      // null rejected; 0 = creation
  schemaVersion: 1;
  diet: "vegetarian" | "eggetarian" | "non-vegetarian" | null;
  allergies: string[];           // registry ids, no duplicates
  requestedStatus: "needs_review" | "confirmed_none" | "confirmed_selection";
  confirm: boolean;              // no default
  legacyRemoved: string[];       // NEW: legacy ids the user explicitly removed; default []
})
```

`legacyRemoved` is **not** a convenience for clients that cannot render legacy values. It is the only way to discard a legacy allergen, it must name ids that actually exist in the legacy mirror, and the server records it (`…REVISED_DATABASE_DESIGN.md` §3.3, §4).

`allergies` and `legacyRemoved` are each capped at 100 entries; exceeding either returns `invalid` / `allergen_limit_exceeded`. The cap exists because `legacy_removed` is retained per revision and is otherwise unbounded under a repeated add/remove cycle.

### 1.2 `resolve_food_preference_conflict`

```ts
resolve_food_preference_conflict({
  mutationId, expectedRevision,       // expectedRevision >= 1
  choice: "use_server" | "use_local",
  diet, allergies, schemaVersion, confirm,
  legacyRemoved
})
```

`use_server` re-commits the authoritative values verbatim and preserves generation; `use_local` commits the supplied document under the normal validation. Both pass the same preservation gate, because both are commits.

### 1.3 Read

`read_food_preferences` returns the document plus `state` and, when applicable, a `legacy` block:

| Field | Meaning |
|---|---|
| `state` | `authoritative` \| `legacy` \| `missing` \| `unavailable` |
| `legacy.marker` | The marker value the client must echo to reconcile |
| `legacy.allergies` | The legacy allergen ids, offered as an **unconfirmed** draft |
| `legacy.unknownIds` | Legacy ids not in the registry; must be shown as unsupported |
| `document` | The authoritative document, or `null` |

A `legacy` display document is for presentation only. It is never used for eligibility, for creation, or as a commit base.

## 2. Outcomes

| Outcome | ok | Meaning | Client action |
|---|---|---|---|
| `committed` | true | Applied at a new revision | Ack; see §5 |
| `resolved` | true | Applied with `resolution` recorded | Ack |
| `conflict` / `stale_expected_revision` | false | Base revision lost a race; guard set | Enter conflict; no auto-retry |
| `conflict` / `preference_exists` | false | Creation against an existing row; guard **not** set | Adopt `current`, discard empty draft |
| `conflict` / `no_current_document` | false | Update against a missing row | Re-read; re-create |
| `conflict` / `legacy_preservation_required` | false | **RF-01** — the commit would discard an unacknowledged legacy allergen | Show the legacy values; require carry or explicit removal; no auto-retry |
| `mutation_reused` | false | Same id, different payload fingerprint | Surface recovery; no auto-retry |
| `invalid` / `receipt_expired` | false | The id is older than the receipt retention window (O1) | Treat as unsent work: present the draft for a fresh commit with a **new** `mutationId` |
| `invalid` / `unsupported_schema` | false | Recorded `schemaVersion` is not supported | Prompt to upgrade; retain draft |
| `invalid` / other | false | `diet_invalid`, `allergen_duplicate`, `allergen_id_invalid`, `allergen_limit_exceeded`, `status_invalid`, `legacy_removal_invalid`, `confirmed_none_nonempty`, `confirmed_selection_empty`, `confirmation_required`, `unrecognized_not_requestable`, `expected_revision_invalid`, `revision_out_of_range`, `mutation_id_required`, `profile_missing` | Show the reason; retain draft |

`legacy_preservation_required` carries `legacy: { marker, allergies, unknownIds }` and `missingAllergens: string[]`. It does **not** set `conflict_blocked`, because the still-set marker already suppresses claiming; setting the guard would add a second, redundant suppression that survives the reconciliation and would have to be cleared separately.

`receipt_expired` closes a hole B0.8.6 left open: without it, a replayed mutation whose receipt had been purged would either be re-applied (wrong) or fail indistinguishably (opaque). It is never re-applied, because the expected-revision check would conflict anyway — but relying on that would be an accident, not a design.

## 3. Conflict and adoption payloads

### 3.1 Conflict

```json
{ "ok": false, "outcome": "conflict", "reason": "stale_expected_revision",
  "expectedRevision": 7,
  "current": { "...": "complete FoodPreferenceDocument" } }
```

`current` is built by the same builder as a success document, so the key sets cannot diverge.

### 3.2 Legacy preservation

```json
{ "ok": false, "outcome": "conflict", "reason": "legacy_preservation_required",
  "expectedRevision": 0,
  "legacy": { "marker": "2026-10-01T09:12:44.318Z",
              "allergies": ["peanut", "milk"],
              "unknownIds": ["khorisa"] },
  "missingAllergens": ["peanut"],
  "current": null }
```

### 3.3 Adoption conflict

`{ kind: "adoption_conflict", guest: Draft, account: FoodPreferenceDocument, options: ["keep_account","keep_device","merge"] }`. Merge is a client-side composition that ends in an ordinary commit; the server has no merge endpoint, so it cannot invent one.

## 4. Outbox

### 4.1 Record shape (RF-08 closed)

```ts
interface OutboxRecord {
  ownerKey: string;
  mutationId: string;               // generated once; never mutated
  seq: number;
  accountId: string;
  expectedRevision: number;
  schemaVersion: 1;                 // NEW: what this record will send
  hashVersion: 2;                   // NEW: digest generation this payload was computed under
  payload: {
    diet: string | null;
    allergies: string[];
    review: "needs_review" | "confirmed_none" | "confirmed_selection";
    confirm: boolean;
    legacyRemoved: string[];        // NEW
  };
  resolution: "use_server" | "use_local" | null;
  createdAt: number;
  attempts: number;
  lastAttemptAt: number | null;
  nextRetryAt: number | null;
  lastError: string | null;         // code only
  status: "queued" | "sending" | "acked" | "failed" | "discarded";
  ackedAt: number | null;
  ackedRevision: number | null;     // NEW: the revision this record produced
}
```

### 4.2 Meta record (RF-02 closed)

```ts
interface OutboxMeta {
  ownerKey: string;
  nextSeq: number;
  baselineRevision: number;
  highestAckedSeq: number;          // NEW: monotone; max seq ever acked for this owner
  lastSyncAt: number | null;
}
```

`highestAckedSeq` is the local half of the resurrection defence and nothing more. It is monotone by construction: it is only ever raised inside the ack transaction (§5) and never lowered.

### 4.3 Sending

Unchanged in structure from OUTBOX §4: Web Locks for single-flight, a re-read from IndexedDB inside the same transaction that writes `sending`, and an account/owner assertion before and after the RPC. New rules:

1. Before sending, if `record.seq <= meta.highestAckedSeq`, discard the record locally without a network call — it is a resurrected copy of work already acknowledged.
2. If `record.schemaVersion` differs from the client's supported version, do not send; mark `failed` with `unsupported_schema` and prompt an upgrade.
3. The payload is immutable once created. Coalescing (A1) happens **before** creation and produces a new record; it never edits an existing one.

### 4.4 The resurrection guarantee, stated correctly (RF-02)

> **IndexedDB cannot prevent resurrection.** A tab holding a stale copy may `put` the record back to `queued`; IndexedDB has no conditional write, and that tab's subsequent read will see its own write. Two mechanisms make the outcome safe, in this order:
> 1. **Local:** the monotone `meta.highestAckedSeq` lets any reader discard a `queued` record whose `seq` was already acked (§4.3 rule 1).
> 2. **Server:** even if the record is re-sent, `(user_id, mutationId)` is the idempotency key, so the server returns the recorded outcome and applies nothing twice.

The two levels are independent. The first avoids a wasted round trip; the second makes the round trip harmless. Neither is an absolute claim about storage.

### 4.5 Receipt lifetime and `receipt_expired`

Receipts are retained per **O1** (open decision; safe default 180 days). A replay older than the window returns `invalid` / `receipt_expired`. The record is marked `failed`; the draft is retained; the user is offered a fresh commit with a new `mutationId` at the current revision. The old payload is **never** re-applied, because a payload written against a base revision from before the purge window is exactly the stale write the revision guard exists to refuse — and unlike the guard, this refusal is explicit.

## 5. Acknowledgement, and the crash window (RF-11)

Applying an outcome is **one `readwrite` transaction over `mutations` and `meta`**:

```text
tx = db.transaction(["mutations","meta"], "readwrite")
  r = mutations.get([ownerKey, mutationId])
  if r missing or r.status in (acked, discarded): abort
  r.status = "acked"; r.ackedAt = now; r.ackedRevision = doc.revision
  mutations.put(r)
  m = meta.get(ownerKey)
  m.baselineRevision  = max(m.baselineRevision, doc.revision)
  m.highestAckedSeq   = max(m.highestAckedSeq, r.seq)
  m.lastSyncAt        = now
  if draftDirty and draft != doc:
      r2 = newRecord(nextSeq++, payload=draft, expectedRevision=doc.revision,
                     schemaVersion=1, hashVersion=2)
      mutations.put(r2)
      m.nextSeq = nextSeq
  meta.put(m)
tx.commit()
```

Three consequences, each of which the old design lacked:

1. **There is no window between the ack and the follow-on enqueue.** Either both exist or neither does (RF-11).
2. The draft's authored flags are written in the same transaction as the record state, so a crash cannot leave `authored = false` with an un-enqueued edit.
3. If the transaction aborts (quota, storage failure), nothing was acked and the record remains `sending`/`queued` with the original payload; the stale-send threshold retries it and the receipt makes the retry safe.

**Recovery rule when the transaction cannot complete at all** (storage became unavailable mid-ack): the draft stays `draftDirty = true`, the record stays unacked, and on the next successful load a record is created from the draft with a **fresh** `mutationId` at the server's current revision. A duplicate commit is impossible because the new record's `expectedRevision` is the revision already committed; it would conflict, not duplicate.

## 6. The canonical hash, version 2 (RF-03, RF-10, RF-04)

### 6.1 Why a new version

The v1 canonical input `concat_ws('|','v1',coalesce(diet,''),allergies::text,status)` has three defects that cannot be fixed without changing the encoding: `null` and `''` diet collide (RF-03); `concat_ws` skips a NULL status, shortening the string and shifting the field count (RF-10); and a diet or status containing the delimiter is ambiguous. Fixing them changes every digest, so the version prefix must change too.

### 6.2 Semantics decided

| Question | Decision |
|---|---|
| `null` vs `''` diet | **Distinct.** `null` encodes as `~`; `''` encodes as `#0:`. Separately, `''` is rejected by validation (`diet_invalid`), so the distinction is defence-in-depth rather than a domain state. |
| Missing vs NULL status | Same thing in this schema; both encode `~`, and validation rejects them (`status_invalid`). |
| Duplicate allergens | **Rejected** (`allergen_duplicate`) before any write. The encoder still counts elements and prefixes ordinals, so duplicates would remain distinguishable if the function were called directly. |
| Array order | **Semantic.** Order is part of the user's intent record; a reorder is a different document. Ordinals are encoded. |
| String normalisation | None. No trimming, no case folding, no Unicode normalisation. Inputs are ids from a closed registry and a closed enum, so normalisation would add ambiguity rather than remove it. |
| Encoding | UTF-8 via `convert_to(...,'UTF8')`. |
| Version prefix | `v2`. |
| Algorithm | SHA-256 over the canonical string. |
| Output | Lower-case hex, exactly 64 characters, matching `^[0-9a-f]{64}$`. |
| Purpose | Drift detection between client and server for the same semantic tuple. Not a revision identity, not an integrity proof against a malicious writer, and not a substitute for the revision guard. |

### 6.3 The function

```sql
create or replace function public.food_preference_content_hash(
  p_diet      text,
  p_allergies jsonb,
  p_status    text
) returns text
language sql
immutable
set search_path = public
as $$
  select encode(
    sha256(convert_to(
      'v2'
      || '|diet:'  || case when p_diet   is null then '~'
                           else '#' || length(p_diet)::text   || ':' || p_diet   end
      || '|all:'   || '#'
         || coalesce(jsonb_array_length(
              case when jsonb_typeof(p_allergies) = 'array' then p_allergies end), 0)::text
         || ':'
         || coalesce((
              select string_agg(length(a.id)::text || ':' || a.id, ',' order by a.ord)
                from jsonb_array_elements_text(p_allergies) with ordinality as a(id, ord)
            ), '')
      || '|status:' || case when p_status is null then '~'
                            else '#' || length(p_status)::text || ':' || p_status end,
      'UTF8'
    )),
    'hex'
  );
$$;
```

### 6.4 Field order and framing

`v2` · `|diet:<tag>` · `|all:#<count>:<len>:<id>,<len>:<id>…` · `|status:<tag>`.

A tag is either `~` (absent) or `#<length>:<value>` (present). Length-prefixing means a value containing `|`, `#` or `,` cannot be confused with the frame. Field names are literal, so a field-order change is itself a version change.

### 6.5 Test vectors — canonical strings only

**No digest in this document was computed.** These vectors assert canonical *strings*, constructed by reading the definition above. A test that needs a digest must compute it in the environment under test and record it there.

| ID | diet | allergies | status | Canonical string |
|---|---|---|---|---|
| HV-1 | `null` | `[]` | `needs_review` | `v2\|diet:~\|all:#0:\|status:#12:needs_review` |
| HV-2 | `''` | `[]` | `needs_review` | `v2\|diet:#0:\|all:#0:\|status:#12:needs_review` |
| HV-3 | `vegetarian` | `["milk","peanut"]` | `confirmed_selection` | `v2\|diet:#10:vegetarian\|all:#2:4:milk,6:peanut\|status:#19:confirmed_selection` |
| HV-4 | `vegetarian` | `["peanut","milk"]` | `confirmed_selection` | `v2\|diet:#10:vegetarian\|all:#2:6:peanut,4:milk\|status:#19:confirmed_selection` |
| HV-5 | `vegetarian` | `["peanut"]` | `confirmed_none` | `v2\|diet:#10:vegetarian\|all:#1:6:peanut\|status:#14:confirmed_none` |
| HV-6 | `a\|b` | `[]` | `needs_review` | `v2\|diet:#3:a\|b\|all:#0:\|status:#12:needs_review` — the length prefix keeps the delimiter inside the value |

HV-1 and HV-2 are **different**, which is exactly what RF-03 requires. HV-3 and HV-4 are **different**, because order is semantic. A v1 digest and a v2 digest for the same tuple are **incomparable**.

Duplicates: `["peanut","peanut"]` gives `all:#2:6:peanut,6:peanut`, distinct from `all:#1:6:peanut`. Validation rejects the duplicate before hashing, so this is a property of the function only.

### 6.6 Client computation

The client must reproduce §6.4 exactly: same field order, same tags, `length` in Unicode code points (matching PostgreSQL `length(text)` for valid UTF-8), no normalisation, SHA-256, lower-case hex. Any disagreement is a client defect, not a tolerated difference.

### 6.7 Document of record for the corrected example (RF-04)

- **Historical fact:** `RUCHI_PHASE_B0_8_4_CONFLICT_RESPONSE_CONTRACT.md` §5.6 contains a 63-character `contentHash` value and must remain **frozen**, because it is audit evidence of that phase's state.
- **Supersession:** that value is **withdrawn as normative**. It is not rewritten, and it must not be copied into any new document, migration comment or fixture.
- **Document of record:** this section. The only normative hash example in the forward specification is the following, and it is the value the "hash corrected" gate reads.

```text
7d1e2f3a4b5c6d7e8f901a2b3c4d5e6f70819a2b3c4d5e6f708192a3b4c5d6e0
```

Length 64; lower-case hex; matches `^[0-9a-f]{64}$`. **It is illustrative**, it is not the digest of the HV-3 payload, and no test may assert that it is. Tests assert its *format* (`HS-12`) and, separately, that a fixed payload's digest is stable within an environment (`HS-13`).

**Reference rule for future documents.** Any document needing a hash example cites *this section* and labels its value illustrative. No future document may introduce a second normative example. B0.8.4 §5.6 is cited only as history, with the withdrawal stated.

## 7. Degraded mode, accounts and dedup

| Situation | Guarantee |
|---|---|
| IndexedDB absent/quota | `storage_unavailable`; no record; no "saved"; explicit user choice |
| Account switch | Records keyed by `ownerKey`; never enumerated or sent under another account |
| Two tabs | Both may send; one commit; the receipt absorbs the duplicate |
| Web Locks absent | Same as two tabs; the lock is an optimisation |
| BroadcastChannel absent | Correctness unaffected; re-read is local |
| Receipt purged | `receipt_expired`; fresh commit with a new id; never re-applied |
| Replay after lost response | Recorded outcome; one revision |
| Cross-account replay attempt | Impossible: identity is `auth.uid()`, never a parameter |

## 8. Acceptance criteria

- [ ] Every outbox record stores `schemaVersion` and `hashVersion`, and sends them.
- [ ] `receipt_expired` exists as an outcome and never re-applies a payload.
- [ ] The ack, the baseline advance, `highestAckedSeq` and any follow-on record commit in one transaction.
- [ ] No document claims IndexedDB prevents resurrection; both defence levels are stated.
- [ ] The canonical encoder length-prefixes every variable field and tags absent values.
- [ ] Duplicate allergens are rejected before hashing.
- [ ] `hashVersion` is compared together with `contentHash`.
- [ ] Exactly one normative hash example exists in the forward specification, and it is 64 hex.
- [ ] B0.8.4 §5.6 is described as withdrawn-but-frozen, never as amended.
