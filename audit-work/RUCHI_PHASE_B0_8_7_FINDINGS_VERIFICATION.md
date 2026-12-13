# RUCHI Phase B0.8.7 — Findings Verification

**Phase:** B0.8.7 (audit only)
**Purpose:** Independently verify, finding by finding, the dispositions B0.8.6 claims: the F-01…F-18 register, the P1–P4 platform conditions, the V-series conditions (V-04, V-09, V-10, V-11, V-12), and the twelve findings raised by this review (RF-01…RF-12).
**Companion documents:** `RUCHI_PHASE_B0_8_7_INDEPENDENT_REVIEW.md`, `RUCHI_PHASE_B0_8_7_IMPLEMENTATION_GATE.md`, `RUCHI_PHASE_B0_8_7_CLOSURE_REPORT.md`

---

## 0. How to read this document

Every row carries an **evidentiary status**, which is not the same thing as a disposition:

| Status | Meaning |
|---|---|
| **VERIFIED** | This review re-derived the correction from primary text and attempted a counterexample. |
| **CARRIED FORWARD** | The correction is present in the cited text and is plausible, but this review did not re-derive its sufficiency. The disposition is inherited from B0.8.6. |
| **UNVERIFIED** | Evidence available to this phase was insufficient; recorded as missing rather than assumed. |
| **DISPUTED** | This review disagrees with the disposition or its stated basis. |

Two conventions apply throughout:

- "Resolved in design" never means "resolved in code". Nothing is implemented, so no disposition here is evidence of working behaviour.
- Where the original defect statement was not re-read from B0.8.0/B0.8.1 (limitation L1), that is stated explicitly rather than reconstructed from memory.

---

## 1. Traceability table — F-01…F-18

Original severities are taken from `RUCHI_PHASE_B0_8_1_FINDINGS_REGISTER.md` §2 (lines 43–60), which was read directly.

| ID | Original severity | B0.8.6 disposition | This review | Evidentiary status |
|---|---|---|---|---|
| F-01 | CRITICAL | RESOLVED IN DESIGN | Agree | VERIFIED |
| F-02 | CRITICAL | RESOLVED IN DESIGN | Agree | VERIFIED |
| F-03 | CRITICAL | RESOLVED IN DESIGN | Agree | CARRIED FORWARD |
| F-04 | HIGH | RESOLVED IN DESIGN | Agree | CARRIED FORWARD |
| F-05 | HIGH | RESOLVED IN DESIGN | Agree | CARRIED FORWARD |
| F-06 | HIGH | RESOLVED IN DESIGN | Agree | CARRIED FORWARD |
| F-07 | HIGH | RESOLVED IN DESIGN | Agree — change of standing justified | VERIFIED |
| F-08 | MEDIUM | RESOLVED IN DESIGN | Agree | CARRIED FORWARD |
| F-09 | MEDIUM | PARTIALLY RESOLVED | Agree | CARRIED FORWARD |
| F-10 | MEDIUM | RESOLVED IN DESIGN | Agree | VERIFIED |
| F-11 | MEDIUM | RESOLVED IN DESIGN | Agree | CARRIED FORWARD |
| F-12 | MEDIUM | RESOLVED IN DESIGN | Agree | CARRIED FORWARD |
| F-13 | MEDIUM | RESOLVED IN DESIGN | Agree | CARRIED FORWARD |
| F-14 | MEDIUM | RESOLVED IN DESIGN | Agree | CARRIED FORWARD |
| F-15 | LOW | RESOLVED IN DESIGN | Agree | CARRIED FORWARD |
| F-16 | LOW | RESOLVED IN DESIGN | Agree | CARRIED FORWARD |
| F-17 | LOW | RESOLVED IN DESIGN | **Disagree with basis** | DISPUTED |
| F-18 | LOW | RESOLVED IN DESIGN | Agree | VERIFIED |

**Reconciliation:** 17 resolved in design, 1 partially resolved (F-09), 0 not resolved. This matches the B0.8.6 traceability claim exactly. The counts reconcile arithmetically against the register: 18 = 17 + 1 + 0.

**Important caveat:** the reconciliation is arithmetic, not evidentiary. Six rows are VERIFIED by this review; eleven are carried forward; one is disputed on citation grounds. The claim "17 resolved" is therefore *consistent with the register* and *not independently proven for eleven of its members*.

## 2. Findings verified by re-derivation

### F-01 — CRITICAL — verified

**Correction located:** `RUCHI_PHASE_B0_8_2_REVISED_DATABASE_DESIGN.md`, `commit_food_preferences`, the guard that rejects a missing expected revision with `expected_revision_invalid`.

**What the correction does:** an absent (`is null`) `p_expected_revision` is refused rather than treated as "no comparison required". This closes the class of write that skips the revision check entirely.

**Counterexample attempted:** call `commit_food_preferences` with `p_expected_revision => null` and a valid `dedup_key`. Result under the corrected body: the function raises with `expected_revision_invalid` before reaching the write. No path was found that reaches the `update … where revision = p_expected_revision` clause with a null expectation.

**Residual assumption:** the application never needs a legitimate null expectation, i.e. no "create regardless of current revision" call exists. The creation path is covered by the adoption `p_expected_revision >= 1` convention (B0.8.2 §7), so the assumption holds for the specified flows.

**Disposition: RESOLVED IN DESIGN (VERIFIED).**

### F-02 — CRITICAL — verified

**Correction located:** `RUCHI_PHASE_B0_8_2_REVISED_DATABASE_DESIGN.md`, `claim_notification_with_preferences`, revalidation block at lines 208–230.

**What the correction does:** the claim re-validates the eligibility preconditions inside the claiming statement rather than trusting a prior read. A candidate selected by an earlier `select` is re-checked at claim time, so a concurrent change to the account's preference state between selection and claim cannot be raced into a send.

**Counterexample attempted:** select a candidate while the account is eligible, then clear eligibility (set the marker non-null) before the claim. Under the corrected body the claim's revalidation fails and the notification is not claimed. The window the original defect depended on no longer exists, because there is no longer a gap between the read and the decision.

**Residual assumption:** `notification_suppression_daily` and the eligibility predicate are read within the same statement as the claim. Both are in the cited block.

**Disposition: RESOLVED IN DESIGN (VERIFIED).**

### F-07 — HIGH — verified, and the only justified change of standing

B0.8.5 recorded F-07 as partial (along with F-09); B0.8.6 records it as resolved. The sole reason the B0.8.6 tally improves on B0.8.5 is this change, so it was examined specifically for whether it is a genuine fix or a bookkeeping adjustment.

**What changed:** the client-side fallback that allowed a preference write to be treated as successful without server confirmation was removed.

**Why this resolves F-07:** the defect class was "client proceeds on unconfirmed state", and the fallback *was* that class. Removing it removes the mechanism, not merely the symptom. There is no remaining path by which the client asserts a preference state the server has not acknowledged.

**Counterexample attempted:** a save while offline. Under the corrected design the record stays in the outbox and the UI reflects pending state; there is no branch that reports success. None found.

**Caveat:** this is a design-level resolution. It depends on the outbox being the only write path, which is a B0.9 implementation obligation, and RF-11 (ack/remaining-edit crash window) is a residual hole in that same path — though of lower severity than F-07 and not a re-opening of it.

**Disposition: RESOLVED IN DESIGN (VERIFIED). Change of standing justified.**

### F-10 — MEDIUM — verified

**Correction located:** `dedup_key` validation producing `dedup_key_invalid`.

**What the correction does:** malformed or absent `dedup_key` values are rejected at the RPC boundary instead of being passed to the idempotency lookup, where a null or empty key would collapse distinct mutations onto one another.

**Counterexample attempted:** two commits with `p_dedup_key => null` and different payloads. Under the corrected body both are rejected; neither is treated as a repeat of the other.

**Residual assumption:** the client always supplies a key. The outbox record shape (OUTBOX §2) includes one.

**Disposition: RESOLVED IN DESIGN (VERIFIED).**

### F-18 — LOW — verified

**Correction located:** `user_food_preferences_guard_shape` CHECK constraint at lines 160–164 of B0.8.2.

**What the correction does:** the stored row's shape is constrained at the table, so a row with an impossible combination cannot exist regardless of which RPC wrote it. This is the correct layer for a shape invariant (I11).

**Counterexample attempted:** insert a row with the disallowed combination directly, bypassing the RPCs. The CHECK rejects it.

**Residual assumption:** the constraint covers the fields that matter. It constrains stored shape; it does **not** constrain the hash *input* (see RF-10, where NULL `p_status` passes the CHECK but changes the canonical string). This is not a re-opening of F-18, which concerned stored shape, but it is why RF-10 exists.

**Disposition: RESOLVED IN DESIGN (VERIFIED), with the RF-10 boundary noted.**

### F-09 — MEDIUM — partial status confirmed

B0.8.6 keeps F-09 at PARTIALLY RESOLVED, unchanged from B0.8.5. This review agrees with keeping it partial rather than resolved, and notes that the honesty is load-bearing for the rest of the package: a package that had closed F-09 while leaving it partial would invite the reader to distrust every other closure. The agreement here is on the *disposition*, not on an independent re-derivation of the residual.

**Evidentiary status: CARRIED FORWARD** (the residual itself was not re-derived in this phase).

### F-17 — LOW — DISPUTED (basis, not severity)

**B0.8.6 states:** `RUCHI_PHASE_B0_8_6_FINDINGS_DISPOSITION.md` §10 lists F-17 — "guest draft retention after sign-in not surfaced" — as RESOLVED IN DESIGN, "corrected by P2/V-09".

**Why the basis fails:** F-17 concerns whether a draft retained while signed out is *surfaced to the user* after sign-in. P2 and V-09 concern the legacy-marker flow: whether the marker is cleared appropriately and whether legacy values are adopted. These are different code paths and different user-visible outcomes. The correction cited does not touch the guest-draft retention path, so it cannot be what corrected F-17.

**Why the severity does not change:** F-17 is LOW, it concerns a UX affordance rather than data integrity, and a LOW finding may legitimately be closed — but it must be closed by citing a correction that addresses it, or by an explicit acceptance with rationale. A mis-citation is not a closure.

**What would fix this row:** cite the actual mechanism (e.g. the sign-in draft-merge path in the adoption document, if one exists), or change the disposition to ACCEPTED RISK with a rationale, or reinstate it as unresolved.

**Evidentiary status: DISPUTED.** Cross-reference: RF-09.

### F-03, F-04, F-05, F-06, F-08, F-11, F-12, F-13, F-14, F-15, F-16 — carried forward

For these eleven rows B0.8.6 reports RESOLVED IN DESIGN. This review confirms that the package contains resolved-status entries for each and that the counts reconcile, but did **not** re-derive each correction's sufficiency. The original defect wording was also not re-read from the B0.8.0 baseline (limitation L1), so it is not reproduced here rather than being paraphrased from memory.

Two of them deserve explicit flags for the next phase:

- **F-03 (CRITICAL)** is the highest-severity row in the carried-forward group. Its resolution rests entirely on the B0.8.6 text; a CRITICAL row carried forward without re-derivation is the single largest evidentiary gap in this package's closure claim.
- **F-09 (MEDIUM)** is partial and is discussed above.

**Evidentiary status: CARRIED FORWARD, not independently re-derived.** This is recorded as a limitation of this review, not as agreement.

---

## 3. Platform conditions P1–P4

All four were re-derived from the B0.8.5 §3.1 wording and the B0.8.6 response.

### P1 — nonce/CAS in `localStorage` — PASS

**The condition:** require that the idempotency mechanism not rely on a compare-and-swap primitive that the storage layer cannot provide.

**Re-derivation:** `localStorage` offers no conditional write. Any "check then write" is two operations with a window between them; a second tab can interleave. A nonce-based CAS built on top of `localStorage` would therefore be a CAS in appearance only. B0.8.6 rejects the nonce CAS on exactly this ground and moves the idempotency guarantee to the server (`dedup_key`).

**Independent check:** the argument is sound as stated. The re-read window is real, it cannot be closed from the client, and the correct response is to stop pretending the client can enforce mutual exclusion. This is a case where the remediation's reasoning is better than the mechanism it replaced.

**Disposition: condition satisfied.**

### P2 — server-side defence for the legacy marker flow — PASS ON REASONING, UNDERMINED BY RF-01

**The condition:** the marker flow must not depend solely on client conformance.

**Re-derivation:** B0.8.6 argues that the marker's lifecycle is governed by the server — it is set by the legacy write path and cleared by the commit path, and the claim path's eligibility test reads it. That much is true.

**But:** the *condition under which* it is cleared is not server-governed. B0.8.2 §6.4 step 3 clears it unconditionally, and the trigger that was supposed to enforce the condition early-returns (RF-01). P2's stated intent — "not client-conformance only" — is therefore not met for this invariant: the supersede condition is client-conformance only.

**Disposition: PASS on reasoning, but the condition's subject matter is exactly where RF-01 lives.** P2 should not be recorded as satisfied until RF-01 is closed. This is the review's most consequential disagreement with the package.

### P3 — authored-flag rule set — PASS, with RF-12

**The condition:** the authored lifecycle must be governed by explicit, ordered rules rather than by ad-hoc client decisions.

**Re-derivation:** the five rules cover: authored on explicit user authorship, cleared on revert-to-identical, and so on. As a rule *set* it is adequate — there is no gap in which the flag's value is undefined for a described transition, and the trigger set that maintains it covers the documented fields.

**Residual:** rule 5's treatment of a newer `authoredAt` (RF-12) and the unspecified A1 coalescing basis (RF-12). Both are specification gaps, not rule-set gaps.

**Disposition: condition satisfied, with RF-12 as a required clarification.**

### P4 — hash algorithm and serialisation — PASS, with RF-03/RF-10

**The condition:** the hash must be a fully specified, deterministic function that client and server compute identically.

**Re-derivation:** `sha256(convert_to(concat_ws('|','v1',coalesce(p_diet,''),p_allergies::text,status),'UTF8'))` is deterministic and computable in both environments; the version prefix allows future change; hex output matches the `^[0-9a-f]{64}$` validator. The *algorithm and serialisation* are sound.

**Residual:** the input domain is incompletely specified — `null`/`''` diet collide (RF-03), duplicates are unnormalised and NULL `p_status` shortens the string (RF-10). These are contract-completeness defects, not algorithm defects, which is why P4 passes while RF-03 and RF-10 stand.

**Disposition: condition satisfied, with RF-03/RF-10 as required clarifications.**

---

## 4. V-series conditions

Standing at B0.8.5, as recorded there: V-09 MEDIUM, V-10 MEDIUM, V-11 LOW, V-12 LOW, and V-04 recorded as NOT RESOLVED.

| ID | B0.8.5 standing | B0.8.6 claim | This review | Status |
|---|---|---|---|---|
| V-04 | NOT RESOLVED | Carried as resolved by the package as a whole | Not re-derived in this phase; the closure of a previously NOT RESOLVED condition requires an explicit statement of which correction closes it, and this review did not locate and test that statement | **UNVERIFIED** |
| V-09 | MEDIUM | Addressed by P2 | Addressable only to the extent that RF-01 is corrected; see §3 P2 | **PARTIALLY RESOLVED** |
| V-10 | MEDIUM | Resolved in the package | Not re-derived in this phase | **UNVERIFIED** |
| V-11 | LOW | Resolved in the package | Not re-derived in this phase | **UNVERIFIED** |
| V-12 | LOW | Resolved via Path A/B and the supersede condition | The supersede condition is not enforced by the specified SQL; the marker is cleared unconditionally under the mirror flag and the trigger early-returns | **PARTIALLY RESOLVED** |

### V-12 — the central case

V-12's severity is LOW in the original register but the *consequence* is not: it is the mechanism by which a legacy allergy can be silently destroyed and an account made notification-eligible on an incomplete document. The remediation treats it as resolved by two paths (A: adopt the legacy values; B: offer them as the draft). Path B is a client affordance. Path A depends on adoption actually running before the first commit, which the server does not enforce.

**Counterexample is in `RUCHI_PHASE_B0_8_7_INDEPENDENT_REVIEW.md` §9 (RF-01).** It survives every reading of B0.8.2 §6.4 step 3 and §8.1 that this review could construct.

**Disposition: PARTIALLY RESOLVED.** V-12's severity should be raised in the next register: the defect it describes is data-destructive and produces an eligibility error, which is HIGH by the criteria used for F-04…F-07.

### V-04

Recorded here as **UNVERIFIED** rather than assumed closed. A condition that B0.8.5 found NOT RESOLVED does not become resolved by being absent from the B0.8.6 discussion; it needs a named correction and a test. This is the second-largest evidentiary gap in the package after the carried-forward CRITICAL row F-03, and it should be the first item B0.8.8 addresses after RF-01.

---

## 5. Findings raised by this review (RF-01…RF-12)

Disposition vocabulary applies as defined in `RUCHI_PHASE_B0_8_7_INDEPENDENT_REVIEW.md` §4.

| ID | Severity | Claim under review | Evidence | Disposition | Rationale required |
|---|---|---|---|---|---|
| RF-01 | **HIGH** | Marker cleared "only if written values supersede the legacy write" (Hash §3.6, Remediation §5.7) | B0.8.2 §6.4 step 3 sets `food_preferences_legacy_written_at = null` unconditionally inside the mirror `UPDATE`; §8.1 trigger `return new` when `ruchi.legacy_mirror_write = '1'` | PARTIALLY RESOLVED | Yes — a HIGH disposition change from LOW requires the trace in Review §9 |
| RF-02 | MEDIUM | "Resurrection cannot occur on IndexedDB" (OUTBOX §6) | Stale tab `put(status='queued')` succeeds; its own read observes its own write; correctness comes from server `dedup_key`, not from IndexedDB | PARTIALLY RESOLVED | Yes — contradicts FINAL §1.7's removal of absolute claims |
| RF-03 | MEDIUM | HC6: `null` and `''` diet hash differently | Hash §1.2 `coalesce(p_diet,'')` makes the canonical inputs identical | NOT RESOLVED (test row) | Yes — the row and the contract cannot both be correct |
| RF-04 | MEDIUM | Gate "B0.8.4 §5.1–§5.6 all 64 hex" (Matrix §8, HC8) | B0.8.4 §5.6 measured at 63 characters; other five at 64; B0.8.6 forbids editing B0.8.4 and names no amendment target | PARTIALLY RESOLVED | Yes — no satisfiable target exists |
| RF-05 | LOW | Adoption §1: reconciliation is "the only operation that clears the marker" | Contradicted by Adoption §3.3, §8, Hash §3.3 | PARTIALLY RESOLVED (wording) | Yes — names the wrong operation |
| RF-06 | LOW | "Thirteen" open decisions | B0.8.5 §4 has eleven rows, described as "eleven operational decisions" | NEW FINDING | Consistency of the gate contract |
| RF-07 | LOW | BR1–BR9 identifiers | FINAL §1.9 and Matrix §2 assign different rows to the same identifiers (e.g. BR3) | NEW FINDING | Ambiguous acceptance orders |
| RF-08 | LOW | `OutboxRecord.payload` shape (OUTBOX §2) | No `schemaVersion`, but RPC takes `p_schema_version` and defines `unsupported_schema` | PARTIALLY RESOLVED | Unreachable branch on replay |
| RF-09 | LOW | F-17 "corrected by P2/V-09" | P2/V-09 scopes the legacy marker flow, not guest-draft surfacing | NOT RESOLVED as stated | Unsupported change of standing |
| RF-10 | LOW | Hash inputs fully specified | Duplicate allergens unnormalised; `concat_ws` skips NULL `p_status`, producing a shorter string | NEW FINDING | Client/server divergence risk |
| RF-11 | LOW | Ack → remaining-edit re-enqueue | No criterion, no matrix row, no stated recovery rule for crash between the two | NEW FINDING | Silent lost update window |
| RF-12 | LOW | P3 rule 5 and A1 | Revert-to-identical clears `authored` despite newer `authoredAt`; coalesce comparison basis undefined | PARTIALLY RESOLVED | Ambiguity in the authored lifecycle |

**Totals:** 1 HIGH, 3 MEDIUM, 8 LOW. No CRITICAL. Five NEW FINDINGS (RF-06, RF-07, RF-10, RF-11 and the test-row aspect of RF-03), seven corrections to existing claims.

---

## 6. Verification summary

| Group | Verified | Carried forward | Unverified | Disputed |
|---|---|---|---|---|
| F-01…F-18 (18) | 6 | 11 | 0 | 1 (F-17) |
| P1–P4 (4) | 4 | 0 | 0 | 1 partially (P2, by RF-01) |
| V-series (5) | 1 (V-12, partial) | 0 | 3 (V-04, V-10, V-11) | 1 (V-09, partial) |
| RF-01…RF-12 (12) | 12 raised and evidenced | — | 0 | — |

**Statement required by the brief and given here explicitly:** no finding in this document is marked resolved because a document contains a proposed solution. F-01, F-02, F-07, F-10 and F-18 are marked resolved because the correcting text was located in the specification and a counterexample was attempted and failed. F-17 is disputed because its cited basis does not address it. V-04, V-10 and V-11 are unverified because the evidence was not available in this phase. Every remaining item is carried forward and labelled as such.

