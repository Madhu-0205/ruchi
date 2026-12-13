# RUCHI Phase B0.8.7 — Implementation Gate

**Phase:** B0.8.7 (audit only)
**Gate decision on the B0.8.6 package:**

> ## VERDICT: NOT APPROVED
> **B0.9 implementation must not begin.**

**Basis:** one HIGH finding (RF-01), three MEDIUM findings (RF-02, RF-03, RF-04) and eight LOW findings (RF-05…RF-12). Detail in `RUCHI_PHASE_B0_8_7_INDEPENDENT_REVIEW.md` §9 and `RUCHI_PHASE_B0_8_7_FINDINGS_VERIFICATION.md` §5.

---

## 1. Why the gate closes

An implementation gate exists to answer one question: *if B0.9 builds exactly what these documents specify, will the resulting system satisfy the invariants the documents claim?* For this package the answer is no, for one specific reason, and only one:

**RF-01.** B0.8.6 states that the legacy marker is cleared only when the written values supersede the legacy write, and that the database enforces it via the guard trigger. The specified database does not enforce it: B0.8.2 §6.4 step 3 clears the marker unconditionally inside the mirror `UPDATE`, and B0.8.2 §8.1's trigger early-returns whenever `ruchi.legacy_mirror_write = '1'` — which is precisely the window in which the clear happens. A B0.9 implementation faithful to the specification therefore builds a system in which a commit that omits a legacy allergy destroys that allergy, clears the marker, and makes the account eligible for preference-based notification claiming.

Because the specification is what B0.9 is contracted to build, the gate cannot pass while the specification is wrong. This is not a matter of implementation care: there is nothing in the documents for a careful implementer to be careful *about*.

The gate does not close for any other finding. RF-02…RF-12 are documentation and test-matrix defects that an implementer could hit but that do not, on their own, cause an invariant-violating system to be built as specified.

## 2. Conditions

### 2.1 Blocking (must be closed before B0.9 may begin)

| # | Condition | Finding | Test of closure |
|---|---|---|---|
| G-1 | The supersede decision must be made in the database, not asserted in prose. Either the mirror `UPDATE` gains a predicate (clear only when the incoming tuple contains the legacy tuple) or the trigger stops early-returning on the mirror flag and evaluates the clear. | RF-01 | A written statement in a normative document that shows the `insert … on conflict`/`update` predicate or the trigger branch, plus a test row that asserts *rejection* of a non-superseding clear, plus the counterexample in Review §9 re-run against the new text and failing. |
| G-2 | NR3/NR7 must be rewritten to assert rejection rather than intention. | RF-01 | The rows must be falsifiable: removing the control must make the row fail. |
| G-3 | P2 must be re-stated. It currently claims a server-side defence for the marker flow; the supersede condition is client-conformance only. | RF-01 / P2 | P2 is either withdrawn or restated to reference G-1's mechanism. |

### 2.2 Conditional (must be closed before the corresponding gate is declared green; may be closed in the same remediation phase)

| # | Condition | Finding |
|---|---|---|
| G-4 | OUTBOX §6 replaced with the server-deduplication statement: a stale tab **can** resurrect a `queued` record, and the re-send is harmless because `dedup_key` makes the server return the recorded outcome. | RF-02 |
| G-5 | HC6 withdrawn or replaced. The `null`/empty-diet distinction cannot be expressed through the hash; if the domain requires it, it belongs in validation, not in the digest. | RF-03 |
| G-6 | A document of record designated for the B0.8.4 §5.6 hash correction, so that the "Hash corrected" gate has a satisfiable target. Note: B0.8.4 currently holds 63 characters and B0.8.6 forbids editing it. | RF-04 |
| G-7 | `OutboxRecord.payload` gains `schemaVersion`, or the replay path is documented as unable to produce `unsupported_schema`. | RF-08 |

### 2.3 Advisory (single editorial pass; no gate impact)

| # | Item | Finding |
|---|---|---|
| A-1 | Adoption §1 sentence corrected: creation/commit also clears the marker. | RF-05 |
| A-2 | Decision count reconciled to the actual enumeration. | RF-06 |
| A-3 | BR1–BR9 namespaced so FINAL §1.9 and Matrix §2 cannot collide. | RF-07 |
| A-4 | F-17's closure re-cited or changed to ACCEPTED RISK with rationale. | RF-09 |
| A-5 | Hash contract states the duplicate-allergen rule and the NULL-`p_status` rule. | RF-10 |
| A-6 | A test row added for the ack-applied / follow-on-not-enqueued crash window, with the recovery rule stated ("retry the prior record"). | RF-11 |
| A-7 | P3 rule 5's treatment of a newer `authoredAt`, and A1's coalesce comparison basis, stated. | RF-12 |
| A-8 | V-04 (NOT RESOLVED at B0.8.5) given a named correction and a test, or re-recorded as unresolved. | Verification §4 |
| A-9 | V-10 and V-11 re-derived or re-recorded as unverified. | Verification §4 |
| A-10 | F-03 (CRITICAL) independently re-derived rather than carried forward. | Verification §2 |

**Closure requirement:** G-1 through G-7 plus A-1 through A-10 in a subsequent documentation phase (B0.8.8), followed by an independent re-review of that phase — not a self-declaration, which is the failure mode this phase was created to correct.

## 3. What B0.9 may and may not do

**May not begin.** No implementation of the preference tables, RPCs, triggers, outbox, adoption UI or hash computation may start while G-1 is open.

**May do, if a decision is taken to proceed in parallel:** author scaffolding that does not encode any preference semantics — routing, build configuration, test harness wiring — provided no preference-state logic, no marker handling and no hash computation is written. This review recommends against it: the hash canonicalisation (A-5) and the outbox record shape (G-7) are both still in flux, and scaffolding written against a shape that changes is rework.

**Must not do under any circumstances:** deploy the mirror `UPDATE` in its current form to any environment where real legacy data exists.

---

## 4. Decision classification — the eleven open decisions

The brief for this phase names eleven decisions: O1, O2, O3, O4, S1, A1, C1, C2, C4, N-03, D-V05. They are the rows of `RUCHI_PHASE_B0_8_5_IMPLEMENTATION_GATE.md` §4 (lines 74–84). The **titles are not reproduced here**; this document classifies each by its subject as declared in that table and records when the decision must be made. Reproduction of the exact wording was not retained at a level of precision that would justify restating it, and inventing it would be worse than omitting it.

| ID | Decision area | Classification | Rationale |
|---|---|---|---|
| **O1** | Outbox — durability / storage-shape decision | **MUST DECIDE BEFORE IMPLEMENTATION** | It fixes a stored shape. A shape chosen after code exists is a migration of client-resident data, which cannot be migrated from the server. |
| **O2** | Outbox — ordering / concurrency behaviour | DECIDE DURING IMPLEMENTATION | Depends on the concrete storage primitive but does not change the record shape; a decision can follow the first working send path. |
| **O3** | Outbox — degraded-mode presentation | DECIDE DURING IMPLEMENTATION | Presentation-layer; cannot be validated before there is a surface to present. |
| **O4** | Outbox — secondary behaviour | **DEFER** | No invariant depends on it. Deferring costs nothing and keeps focus on O1. |
| **S1** | Schema / compatibility decision | **MUST DECIDE BEFORE IMPLEMENTATION** | Schema decisions that are deferred become migrations, and this package has just demonstrated (RF-08) that the schema-version field was not carried into the outbox shape. Decide first. |
| **A1** | Adoption — coalescing behaviour | **MUST DECIDE BEFORE IMPLEMENTATION** | It defines the comparison basis for the authored lifecycle (RF-12). Tests written before it is decided will encode one arbitrary reading. |
| **C1** | Conflict response — payload/behaviour decision | DECIDE DURING IMPLEMENTATION | Bounded by the B0.8.4 contract already fixed; the remaining choice is local. |
| **C2** | Conflict response — second behaviour decision | DECIDE DURING IMPLEMENTATION | As C1. |
| **C4** | Conflict response — fourth behaviour decision | DECIDE DURING IMPLEMENTATION | As C1. |
| **N-03** | Notification-related decision | **DEFER** | Not on the B0.9 critical path; the eligibility predicate is already fixed by F-02's revalidation. |
| **D-V05** | Derived from V-05 | **MUST DECIDE BEFORE IMPLEMENTATION** | Derived from a verification condition, so it carries an evidence obligation: the decision must be recorded with the V-05 evidence that motivates it, or it becomes folklore. |

**Count:** 11 decisions — 11 rows. This reconciles with B0.8.5 §4 and contradicts the "thirteen" claimed elsewhere in the B0.8.6 package (RF-06, condition A-2).

**Classification totals:** 4 must-decide-before (O1, S1, A1, D-V05) · 5 during implementation (O2, O3, C1, C2, C4) · 2 defer (O4, N-03).

**None of the eleven is a design blocker.** They are implementation blockers for B0.9 only, and the four "must decide" items are cheap to close: each is a one-paragraph decision with a stated rationale.

## 5. Validation required before any production use

Independent of this gate, and recorded here so that the obligation is not lost when the gate later opens. This is the minimum that must be demonstrated against a real database before the feature is used with real accounts:

| # | Validation | Why it cannot be skipped |
|---|---|---|
| V-1 | **The RF-01 counterexample, executed.** A commit that omits a legacy allergy must be rejected or must not clear the marker. | It is the whole reason for the gate. Only an executed test settles it. |
| V-2 | Two-account data isolation on the preference tables and RPCs, including an attempt to commit against another user's `auth.uid()`. | RLS and `auth.uid()`-derived identity are the last line of defence; they are asserted, not yet observed. |
| V-3 | Concurrent commit from two sessions at the same expected revision: exactly one succeeds, the other receives the conflict contract's response. | I5 is the invariant most likely to be quietly broken by an `update … where revision = …` written without checking `row_count`. |
| V-4 | `dedup_key` replay: the same key twice returns the recorded outcome and applies once. | This is the actual defence RF-02 misattributes to IndexedDB. |
| V-5 | Adoption idempotency: running adoption twice, from two tabs, converges. | I8. |
| V-6 | Hash agreement: client-computed and server-computed hash for the same tuple match, including `null` diet and duplicate allergens. | Drift detection is worthless if the two sides disagree on edge inputs (RF-03, RF-10). |
| V-7 | Claim path under a changing marker: a candidate that becomes ineligible between selection and claim is not claimed. | This is F-02's fix; it must be observed, not assumed. |
| V-8 | Crash-and-reload of the outbox mid-send, and the ack/follow-on window (RF-11). | I7. |
| V-9 | The 64-hex validator against every payload in B0.8.4 §5.1–§5.6. | RF-04. This test currently fails; it should be added precisely so that it is not forgotten. |

## 6. Path from here

1. **B0.8.8 — remediation of the gate conditions** (documentation only). Close G-1…G-7 and A-1…A-10. No implementation.
2. **B0.8.9 — independent re-review of B0.8.8.** Same adversarial posture as this phase, with particular attention to whether G-1's replacement text is *executable* rather than merely clear.
3. **Gate re-issue.** If G-1 through G-3 close and the advisory items are addressed, the verdict may move to APPROVED WITH CONDITIONS with V-1…V-9 as the conditions.
4. **B0.9 — implementation**, with V-1 written as the first test, before the feature code, so that it fails first.

## 7. Statement

This gate is closed on one HIGH finding and three MEDIUM findings. It is not closed because the package is unsound in its architecture — it is not. The outbox model, the adoption state machine, the conflict contract and the authored lifecycle all survive independent re-derivation. It is closed because a specific, data-destructive behaviour is specified, described as prevented, and is not prevented; and because a package whose central claim about its own guarantees is wrong cannot certify the guarantees of anything built from it.

**Verdict: NOT APPROVED. B0.9 must not begin.**

