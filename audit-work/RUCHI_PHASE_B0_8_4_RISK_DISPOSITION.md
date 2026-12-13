# RUCHI — Phase B0.8.4 Risk Disposition

## The Seven B0.8.3 Design Risks, Reassessed

Date: 2026-11-15<br>
Phase: B0.8.4<br>
Inputs: `RUCHI_PHASE_B0_8_3_INDEPENDENT_REVIEW.md` §8, §5; `RUCHI_PHASE_B0_8_3_FINDINGS_VERIFICATION.md` §6.

Each risk is reproduced from the source documents, given a disposition, and assigned acceptance criteria. None is closed silently.

---

## 1. Summary

| ID | Risk | Disposition | Blocks B0.9? |
|---|---|---|---|
| V-04 | localStorage fallback has no compare-and-set | **CORRECTED** — nonce CAS specified | No (before stage 6) |
| V-05 | Only-unknown allergens ⇒ permanent ineligibility | **ACCEPTED (product decision)** with criteria | No for design; decision needed before stage 5 |
| V-06 | `\|`-joined fingerprint, unconstrained id charset | **CORRECTED** — charset constraint specified | No |
| V-07 | Backfill audit proves counts, not classification | **CORRECTED** — per-class comparison added | No |
| V-08 | `revision < 1` enforced only transitively | **CORRECTED** — explicit predicate documented | No |
| N-01 | Stale tab can overwrite the local draft | **ACCEPTED** with a stated bound | No |
| N-02 | `preference_exists` sets no guard | **CORRECTED** — client behaviour fixed by V-01 | No |

Four corrected in design, one corrected by dependency on V-01, two accepted with explicit bounds. Zero unaddressed.

---

## 2. V-04 — localStorage fallback lacks compare-and-set

### 2.1 Reproduction

`RUCHI_PHASE_B0_8_2_REVISED_API_OUTBOX_DESIGN.md` §6.3 stores one record per mutation in `localStorage`, which removes the whole-blob clobber. But §6.4 states:

> Before sending, the sender **re-reads the record**; if it is missing, `acked`, `failed` or `discarded`, it does not send.
>
> A tab that still holds a stale in-memory copy of an acked mutation re-reads before sending, so it cannot resurrect it.

The re-read and the subsequent `put` are not atomic in `localStorage`. A tab that read `queued`, then lost the CPU, can write `queued` after another tab wrote `acked`. The absolute wording is not achievable on that backend.

### 2.2 Consequence

A duplicate send of an already-acknowledged mutation. The server's receipt returns the original response and creates no second revision, so the impact is one wasted request, not data loss or a duplicate commit.

### 2.3 Disposition: CORRECTED

Add a nonce compare-and-set:

```ts
interface StoredRecord {
  ...OutboxRecord;
  nonce: string;          // regenerated on every write
}
```

- write: read record, capture `nonce`, compute the new record with a fresh `nonce`, `put`;
- immediately re-read; if the stored `nonce` differs from the one just written, the write lost a race: discard the local change and re-read the authoritative record;
- the sender repeats this check before transmitting;
- IndexedDB keeps its transaction guarantee; the nonce is a no-op there but harmless.

Additionally, weaken §6.4's claim to: "on IndexedDB, an acked record cannot be resurrected; on the `localStorage` fallback, a lost race can produce a duplicate send, which the server's idempotent receipt absorbs."

### 2.4 Acceptance criteria

- [ ] A lost-race write is detected by nonce mismatch and does not overwrite the newer record.
- [ ] An acked record is not re-sent after a lost race.
- [ ] A duplicate send caused by a lost race produces no second revision.
- [ ] The document no longer claims absolute resurrection prevention on the fallback.

---

## 3. V-05 — Only-unknown allergens ⇒ permanent ineligibility

### 3.1 Reproduction

`REVISED_CONFLICT_RECOVERY_DESIGN.md` §7.2 rule 3 blocks confirmation while unknown identifiers remain; `REVISED_SECURITY_NOTIFICATION_DESIGN.md` §7 suppresses `unrecognized` and any id outside the registry. A user whose actual allergy is not in the registry can therefore never become eligible, and the only available action is to delete a real allergy.

### 3.2 Consequence

Fail-closed suppression for an unbounded period, with a recovery path that requires the user to assert something untrue. This is a product/safety trade-off, not an implementation defect, and it predates B0.8.2.

### 3.3 Disposition: ACCEPTED (product decision required)

The safe default stands: an uninterpretable allergy must not produce recommendations. Two acceptable resolutions, to be chosen by product before stage 5:

- **(a)** Accept permanent suppression for that user, with honest copy: "We don't recognise one of your allergies, so personalised recommendations are paused until it's supported."
- **(b)** Introduce an explicit acknowledgement state (`unrecognized_acknowledged`) that suppresses allergy-filtered recommendations but allows diet-only notifications, clearly labelled as not allergy-aware.

The design recommends **(a)** for B0.9 and **(b)** as a later product change, because (b) requires a schema and policy change that should be reviewed separately.

### 3.4 Acceptance criteria

- [ ] The UI explains the pause and does not imply the user is confirmed.
- [ ] No path lets an unknown id pass the claim.
- [ ] The chosen option is recorded before stage 5.
- [ ] If (b) is chosen later, it gets its own design review.

---

## 4. V-06 — Fingerprint charset

### 4.1 Reproduction

`REVISED_API_OUTBOX_DESIGN.md` §5.2 builds the canonical string with `|` joining and does not constrain the allergen id charset. `REVISED_DATABASE_DESIGN.md` §3.1 constrains length only.

### 4.2 Consequence

Theoretical ambiguity between fields. No practical collision, because `jsonb` text output quotes and escapes array elements, so an id containing `|` cannot imitate field boundaries.

### 4.3 Disposition: CORRECTED

Declare the charset explicitly in both places:

```sql
constraint food_allergen_registry_id_charset check (id ~ '^[a-z0-9_]{1,64}$')
```

and validate the same pattern in `food_preference_allergy_array_valid`. Unknown ids that fail the pattern are rejected as `allergen_id_invalid` rather than preserved — a deliberate choice: an id the system cannot even represent cannot be preserved meaningfully, and accepting arbitrary bytes in a safety field is worse than rejecting the write.

Note the interaction with V-05: an id outside the charset is a client bug, not a missing registry entry, so it is a validation error rather than an `unrecognized` state.

### 4.4 Acceptance criteria

- [ ] Registry ids match the pattern.
- [ ] An id failing the pattern is rejected with `allergen_id_invalid`.
- [ ] The fingerprint spec cites the same pattern.
- [ ] Existing data (ten canonical ids) satisfies it.

---

## 5. V-07 — Backfill audit proves counts, not classification

### 5.1 Reproduction

`REVISED_DATABASE_DESIGN.md` §10.2 records counts and `validation_ok` from count equality. A backfill that misclassifies every row consistently still produces matching totals.

### 5.2 Consequence

Silent misclassification (for example, promoting a needs-review row to confirmed) would not be visible in the audit, though it would be caught by G4–G9 tests if run.

### 5.3 Disposition: CORRECTED

The audit computes expected per-class counts directly from the legacy source with the same classification expression, and `validation_ok` requires each class to match:

- expected `confirmed_none` = rows with a valid marker, empty array, valid diet;
- expected `confirmed_selection` = valid marker, non-empty all-known array, valid diet;
- expected `unrecognized` = any unknown id;
- expected `needs_review` = the remainder;
- `validation_ok = (inserted + existing = source) and each class matches`.

### 5.4 Acceptance criteria

- [ ] A deliberately misclassified fixture fails `validation_ok`.
- [ ] Per-class counts are recorded in the audit row.
- [ ] A rerun still reports `inserted_count = 0`.

---

## 6. V-08 — `revision < 1` enforced only transitively

### 6.1 Reproduction

`REVISED_SECURITY_NOTIFICATION_DESIGN.md` §7 lists `revision < 1` as ineligible, but the claim enforces it only through the expected-revision guard plus `IS DISTINCT FROM`.

### 6.2 Consequence

None today: a stored revision of 0 can only be compared against an expected revision that has already been rejected. The risk is a future reader "simplifying" the guard and removing the transitive protection.

### 6.3 Disposition: CORRECTED

State the explicit predicate in §6.2 alongside the guard:

```sql
if v_pref.revision < 1 then
  return jsonb_build_object('claimed', false, 'reason', 'preferences_not_eligible');
end if;
```

and annotate the eligibility table row as "enforced explicitly, not only transitively".

### 6.4 Acceptance criteria

- [ ] A row with `revision = 0` (fixture written by service role) is rejected even if the expected revision matches.
- [ ] The table row cites the explicit check.

---

## 7. N-01 — Stale tab can overwrite the local draft

### 7.1 Reproduction

`REVISED_API_OUTBOX_DESIGN.md` §6.1 keeps the draft inside the envelope (last-writer-wins) while moving mutations to per-record storage. A tab with a stale envelope can write an older draft.

### 7.2 Consequence

The on-screen draft can regress. No committed state depends on it: the outbox record holds the payload that will be sent, and the server holds the authority. The user may see a different draft than another tab, and a subsequent send uses whatever the record says, not the draft.

### 7.3 Disposition: ACCEPTED with a bound

Bound: "A draft regression can change what the user sees and, if the user then edits, what is queued. It cannot change what was already queued and it cannot change the server document without a revision-checked commit."

Mitigations already present: the outbox record is authoritative for its own payload; the CAS rejects a stale base.

### 7.4 Acceptance criteria

- [ ] A queued record's payload is never taken from the draft at send time.
- [ ] A draft regression cannot resurrect an older queued payload.
- [ ] The UI does not claim the draft is synced.

---

## 8. N-02 — `preference_exists` sets no guard

### 8.1 Reproduction

B0.8.2 accepted the server decision to return `preference_exists` without setting the guard, to avoid mass suppression on upgrade. B0.8.3 found that the *client* mapping for this outcome discarded an authored draft.

### 8.2 Consequence

The server decision is correct; the client decision was not. With V-01 corrected, the outcome is handled by authorship classification.

### 8.3 Disposition: CORRECTED (via V-01)

- Server: unchanged — `preference_exists`, no guard, no value change.
- Client: empty draft → adopt; authored draft → adoption conflict.
- `preference_exists` is no longer the adoption discriminator; the client reads before sending.

### 8.4 Acceptance criteria

- [ ] An authored guest draft is never discarded on `preference_exists`.
- [ ] An empty draft still adopts without a conflict panel.
- [ ] Upgrade does not mass-suppress notifications.

---

## 9. What these dispositions do not cover

- No runtime behaviour was observed for any risk.
- V-05 needs a product owner decision; this document only frames the options.
- The nonce CAS in V-04 is specified, not implemented or tested.

---

## 10. Consolidated acceptance gates

| Gate | Requirement |
|---|---|
| Before migration authoring | V-06, V-07, V-08 corrections present in the governing documents |
| Before stage 5 (CAS + adoption UI) | V-01 adoption machine implemented; V-05 option chosen |
| Before stage 6 (offline) | V-04 nonce CAS implemented |
| Before stage 7 (notifications) | V-03 reconciliation implemented and tested |
