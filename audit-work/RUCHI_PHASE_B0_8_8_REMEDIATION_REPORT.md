# RUCHI — Phase B0.8.8 Remediation Report

## Targeted Documentation Remediation of the B0.8.7 Findings

Date: 2026-11-19<br>
Phase: B0.8.8 — documentation and specification only<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`<br>
Inputs: the four B0.8.7 documents; the seven B0.8.6 documents; `RUCHI_PHASE_B0_8_1_FINDINGS_REGISTER.md` §2; `RUCHI_PHASE_B0_8_2_REVISED_DATABASE_DESIGN.md` §5–§9; `RUCHI_PHASE_B0_8_4_CONFLICT_RESPONSE_CONTRACT.md` §5–§6; `RUCHI_PHASE_B0_8_5_IMPLEMENTATION_GATE.md` §3–§4.<br>
Mode: no SQL executed, no migration authored, no source or configuration modified, no dependency installed, no database contacted.

---

## 0. What this document is

B0.8.7 returned **NOT APPROVED** for the B0.8.6 package: one HIGH finding (RF-01), three MEDIUM (RF-02, RF-03, RF-04), eight LOW (RF-05…RF-12), and seventeen gate/advisory conditions (G-1…G-7, A-1…A-10).

This phase corrects them. It is **not** a re-review and it does **not** grant approval:

- No implementation approval is granted by this phase.
- The verdict on B0.8.8 belongs to B0.8.9, an independent re-review.
- Where a defect could not be corrected at the documentation layer, it is retained as unresolved rather than described around. §5 lists those.

The normative results live in six companion documents, listed in §2.2. This report is the audit trail: what was wrong, what the authoritative source said, what was changed, where the change lives, what test covers it, and what disposition applies.

## 1. Baseline captured before any edit

| Item | Value |
|---|---|
| Branch | `main` |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| `git status --short` entries | 286 (pre-existing; this phase added only its own seven documents) |
| Frozen-document hash baseline | `/tmp/b088_baseline_hashes.txt`, 38 files: B0.8.1–B0.8.7 |

The worktree was dirty **before** this phase began, by 286 entries, and remains dirty afterwards. That dirt is unrelated pre-existing work. It was not cleaned, stashed, reset or committed.

## 2. Recovery of the findings, and the mapping used

### 2.1 Sources actually read for this remediation

| Source | Sections used |
|---|---|
| `RUCHI_PHASE_B0_8_7_INDEPENDENT_REVIEW.md` | §8 findings table, §9 RF-01…RF-12 detail, §11 contradiction matrix, §12 test-matrix review, §14 what would change the verdict |
| `RUCHI_PHASE_B0_8_7_FINDINGS_VERIFICATION.md` | §1 F-table, §2 verified findings, §3 P1–P4, §4 V-series, §5 RF table |
| `RUCHI_PHASE_B0_8_7_IMPLEMENTATION_GATE.md` | §2.1 G-1…G-3, §2.2 G-4…G-7, §2.3 A-1…A-10, §4 decisions, §5 V-1…V-9 |
| `RUCHI_PHASE_B0_8_7_CLOSURE_REPORT.md` | §5, §6 limitations L1–L7 |
| `RUCHI_PHASE_B0_8_6_HASH_AND_RECONCILIATION_CORRECTIONS.md` | §1, §2, §3.3, §3.6, §3.9, §5 |
| `RUCHI_PHASE_B0_8_6_OUTBOX_AND_DEGRADED_MODE.md` | §1–§4, §6, §10, §12, §14–§16 |
| `RUCHI_PHASE_B0_8_6_ADOPTION_AND_AUTHORED_LIFECYCLE.md` | §1 vocabulary, §2.2 rules |
| `RUCHI_PHASE_B0_8_2_REVISED_DATABASE_DESIGN.md` | §5 revision semantics, §6.3 core, §6.4 write contract, §7 resolution, §8 trigger, §9 RLS |
| `RUCHI_PHASE_B0_8_5_IMPLEMENTATION_GATE.md` | §3.1 P1–P4, §4 the eleven decisions with their exact titles |

The eleven decision **titles** in B0.8.5 §4 were read directly in this phase; B0.8.7's limitation L7 (titles not reproduced) is therefore discharged. They are reproduced verbatim in §4 below and in `RUCHI_PHASE_B0_8_8_REVISED_ARCHITECTURE.md` §9.

### 2.2 Source-to-remediation map

| Finding group | Authoritative statement of the defect | Corrected in |
|---|---|---|
| RF-01, G-1…G-3, V-12, P2 | B0.8.7 Review §9 RF-01; Gate §2.1 | `RUCHI_PHASE_B0_8_8_REVISED_DATABASE_DESIGN.md` §3–§5; `…REVISED_SECURITY_NOTIFICATION_DESIGN.md` §3; `…REVISED_TEST_MATRIX.md` HS/LG rows |
| RF-02, G-4, RF-11, A-6 | Review §9 RF-02, RF-11 | `RUCHI_PHASE_B0_8_8_REVISED_API_OUTBOX_DESIGN.md` §4–§5 |
| RF-03, RF-10, G-5, A-5 | Review §9 RF-03, RF-10 | `…REVISED_API_OUTBOX_DESIGN.md` §6 |
| RF-04, G-6 | Review §9 RF-04 | `…REVISED_API_OUTBOX_DESIGN.md` §6.7 |
| RF-05, A-1 | Review §9 RF-05 | `…REVISED_ARCHITECTURE.md` §2.3 |
| RF-06, A-2 | Review §9 RF-06 | this document §4; `…REVISED_ARCHITECTURE.md` §9 |
| RF-07, A-3 | Review §9 RF-07 | `…REVISED_TEST_MATRIX.md` §1.2 |
| RF-08, G-7 | Review §9 RF-08 | `…REVISED_API_OUTBOX_DESIGN.md` §4.1 |
| RF-09, A-4 | Review §9 RF-09; Verification §2 | `…REVISED_ARCHITECTURE.md` §4.6 |
| RF-12, A-7 | Review §9 RF-12 | `…REVISED_ARCHITECTURE.md` §6 |
| A-8, A-9, A-10 | Verification §2, §4 | this document §3.9; `…REVISED_TEST_MATRIX.md` §7 |

### 2.3 What could not be recovered

Nothing required by the brief was unavailable. Two evidentiary limits carry forward unchanged and are **not** filled in: the B0.8.0 baseline was never read (B0.8.7 L1), and eleven F-row corrections remain carried-forward rather than independently re-derived (B0.8.7 L2). This phase does not convert either into a pass.

## 3. Finding-by-finding remediation

Each entry states the original defect, its authoritative source, the correction, the documents affected, the new normative location, the covering test, and the disposition. Disposition vocabulary:

| Disposition | Meaning |
|---|---|
| RESOLVED IN DESIGN | A normative, mechanically checkable correction now exists, and a counterexample was attempted and fails against it. |
| PARTIALLY RESOLVED | A correction exists but a named residual remains reachable. |
| NOT RESOLVED | No correction exists in this phase. |
| NEW FINDING | Surfaced by this phase while remediating. |
| ACCEPTED RISK | Bounded and accepted explicitly, with rationale and an owner. |

### 3.1 RF-01 — HIGH — server-enforced legacy allergy preservation

**Original defect (B0.8.7 Review §9).** The claim that the legacy marker clears "only if the written values supersede the legacy write" is prose plus a client UI affordance. `B0.8.2 §6.4` step 3 sets `food_preferences_legacy_written_at = null` unconditionally inside the mirror `UPDATE`, and `B0.8.2 §8.1`'s trigger `return new` whenever `ruchi.legacy_mirror_write = '1'` — the exact window of that `UPDATE`. A commit omitting a legacy allergy therefore destroys it, clears the marker, and makes the account notification-eligible.

**Correction.** Three layers, all inside the database:

1. **Refusal, not repair.** The commit is rejected when the incoming document does not account for every legacy allergen ID. "Account for" means carried in `p_allergies` **or** named in a new explicit `p_legacy_removed` acknowledgement array. The server therefore distinguishes "the user deliberately removed it" from "this client never offered it" — the distinction B0.8.7 showed was missing.
2. **Token-bound clear.** The mirror `UPDATE` carries a compare-and-set predicate on the marker value plus a non-zero `row_count` assertion, so a clear can only happen for the exact marker value the preservation decision was made against. A concurrent legacy write causes a serialization failure, not a silent clear.
3. **Trigger rejects, does not early-return.** The trigger's mirror branch now inspects a `null` transition: it requires (a) the transaction-local preservation token to equal the marker being cleared and (b) an `user_food_preferences` row carrying that marker in `legacy_marker_ack`. Otherwise it raises `23514`.

The new `legacy_marker_ack` column records which marker value each revision was validated against, so the trigger's requirement (b) is checkable rather than declarative.

**Counterexample from B0.8.7 §9 re-run against the new text.** Legacy holds `peanut`, marker set, no row. A stale draft omitting `peanut` commits: `v_preservation_ok` is false because `peanut` is neither in `p_allergies` nor in `p_legacy_removed`; the core returns `conflict`/`legacy_preservation_required` with `legacy.allergies` and `missingAllergens: ["peanut"]`; no revision is written, the mirror is untouched, the marker stays, and the account stays suppressed. The counterexample fails. The same commit carrying `p_legacy_removed: ["peanut"]` succeeds, which is the intended deliberate-removal path, and the removal is recorded in `legacy_removed` on the row for audit.

**Residual.** A trusted direct-SQL role can still set the GUC and forge an ack row; that is the database-owner trust boundary, not a client path. Recorded as an accepted residual in `…REVISED_DATABASE_DESIGN.md` §7.4, and it is why V-1 (executed adversarial test) remains mandatory.

**Disposition: RESOLVED IN DESIGN.** V-12 moves from PARTIALLY RESOLVED to RESOLVED IN DESIGN; P2 becomes satisfiable because the decision is now made by the database. G-1, G-2, G-3 close.

### 3.2 RF-02 — MEDIUM — outbox resurrection claim

**Original defect.** OUTBOX §6 asserts resurrection "cannot occur on IndexedDB". A stale tab's unconditional `put(status='queued')` succeeds and its own re-read then observes its own write. Correctness comes from the server receipt, not from IndexedDB.

**Correction.** The absolute claim is withdrawn and replaced by a two-level statement: (a) a monotone `meta.highestAckedSeq` makes a locally observable resurrection self-healing without a network call; (b) even when that fails, the re-send is harmless because `(user_id, mutation_id)` is the idempotency key and the server returns the recorded outcome. The specification now states what each layer guarantees and what it does not, and adds the previously undefined behaviour when a receipt has been purged.

**Disposition: RESOLVED IN DESIGN.** G-4 closes.

### 3.3 RF-03 — MEDIUM — HC6 unsatisfiable

**Original defect.** HC6 asserts `null` and `''` diet hash differently while `coalesce(p_diet,'')` makes the canonical inputs identical.

**Correction.** The canonical encoding is rebuilt as `v2` with explicit typed, length-prefixed fields. `null` encodes as the tag `~`; `''` encodes as `#0:`. They now hash differently, so the intended distinction is expressible; separately, validation rejects `''` as `diet_invalid`, so the distinction is a defence rather than a domain state. HC6 is replaced by HS rows in the new matrix.

**Disposition: RESOLVED IN DESIGN.** G-5 closes.

### 3.4 RF-04 — MEDIUM — no satisfiable "hash corrected" target

**Original defect.** B0.8.4 §5.6 holds a 63-character value, B0.8.6 forbids editing B0.8.4, and no amendment target was designated, so the gate could never go green.

**Correction.** `RUCHI_PHASE_B0_8_8_REVISED_API_OUTBOX_DESIGN.md` §6.7 is designated the **document of record** for the corrected normative hash example. B0.8.4 §5.6 stays frozen as historical evidence and its 63-character value is explicitly **withdrawn as normative** without being rewritten. The gate is re-pointed at B0.8.8, so exactly one normative example exists and it is 64 characters.

**Disposition: RESOLVED IN DESIGN (by supersession, with the historical document preserved).** G-6 closes.

### 3.5 RF-05 — LOW — marker-clearing vocabulary

**Original defect.** ADOPTION §1 calls reconciliation "the only operation that clears the legacy marker", contradicted by §3.3, §8 and Hash §3.3.

**Correction.** The vocabulary entry is replaced by an exhaustive list of the operations that can clear the marker, with the two legitimate ones named (a validated commit, and an audited corrective migration) and adoption explicitly excluded from clearing.

**Disposition: RESOLVED IN DESIGN.** A-1 closes.

### 3.6 RF-06 — LOW — decision count

**Original defect.** "Thirteen" in three places; eleven enumerated rows.

**Correction.** §4 below reproduces all eleven titles verbatim, states the count as eleven, and records why thirteen was wrong: the earlier counts added the four P-series platform conditions and the five V-series verification conditions to the decision set. Those are conditions, not decisions, and are tracked separately (P1–P4 in §3.9, V-04/V-09…V-12 in §5.2).

**Disposition: RESOLVED IN DESIGN.** A-2 closes.

### 3.7 RF-07 — LOW — BR1–BR9 identifier collision

**Original defect.** FINAL §1.9 and Test Matrix §2 use BR1–BR9 for different rows (FINAL BR3 = IndexedDB absent; matrix BR3 = re-read before send).

**Correction.** All B0.8.8 test identifiers are namespaced by area (`OB-`, `AD-`, `CF-`, `HS-`, `NT-`, `NC-`) and the collision is retired by mapping: FINAL §1.9 rows are referred to as `P1-BR1…P1-BR18`, Test Matrix §2 rows as `OB-01…OB-18`. The new matrix contains the mapping table so a reader holding an old identifier can resolve it in one step.

**Disposition: RESOLVED IN DESIGN.** A-3 closes.

### 3.8 RF-08 — LOW — missing `schemaVersion` in the outbox record

**Original defect.** `OutboxRecord.payload` omits `schemaVersion` although `commit_food_preferences` takes `p_schema_version` and defines `unsupported_schema`, making that branch unreachable from replay.

**Correction.** The payload gains `schemaVersion` and `hashVersion`. Replay sends the recorded version, and the `unsupported_schema` outcome now has a defined client response: `failed`, retained draft, explicit user-visible upgrade prompt, never silently dropped.

**Disposition: RESOLVED IN DESIGN.** G-7 closes.

### 3.9 RF-09 — LOW — F-17 misattribution

**Original defect.** FINDINGS_DISPOSITION §10 closes F-17 ("guest draft retention after sign-in not surfaced") citing P2/V-09, which concerns the legacy marker flow.

**Correction.** The citation is withdrawn. F-17 is now specified on its own terms in `RUCHI_PHASE_B0_8_8_REVISED_ARCHITECTURE.md` §4.6, which defines when a retained guest draft must be surfaced, for which sign-in cases, with what copy and which user action, and adds test `AD-09`. The disposition becomes RESOLVED IN DESIGN **because a correction now exists**, not because a different finding was cited.

**Disposition: RESOLVED IN DESIGN (newly specified in this phase).** A-4 closes.

### 3.10 RF-10 — LOW — duplicate allergens and NULL status

**Original defect.** `p_allergies::text` leaves duplicates unnormalised; `concat_ws` silently skips a NULL `p_status`, shortening the canonical string.

**Correction.** Duplicates are **rejected** at validation (`allergen_duplicate`) rather than normalised, so the stored document and the hash input are the same set by construction; the hash nevertheless encodes array length and each element's ordinal, so a duplicate would still be distinguishable by the function in isolation. `p_status` null encodes as an explicit `~` tag, and validation rejects a null status as `status_invalid`, making the branch unreachable from the RPC but defined for the function. Both rules carry test vectors.

**Disposition: RESOLVED IN DESIGN.** A-5 closes.

### 3.11 RF-11 — LOW — ack/follow-on-enqueue crash window

**Original defect.** If the client dies after applying an ack but before enqueuing the remaining edit, the follow-on edit is lost with an empty outbox.

**Correction.** The window is closed structurally: the ack, the baseline advance, the `highestAckedSeq` bump and the creation of the follow-on record are **one `readwrite` transaction**. Either all of it commits or none of it does; there is no intermediate state to lose. A recovery rule covers the case where the transaction cannot be completed (storage failure): the draft remains `draftDirty` and a record is recreated from it on load with a fresh `mutationId`.

**Disposition: RESOLVED IN DESIGN.** A-6 closes.

### 3.12 RF-12 — LOW — `authored` revert and A1 coalescing

**Original defect.** Revert-to-identical clears `authored` even when `authoredAt` is newer, discarding a re-assertion; and the coalescing comparison basis is undefined.

**Correction.** Rule 5 is split into three cases keyed on draft dirtiness and content equality, with the newer `authoredAt` preserved in `lastAuthoredAt` as a diagnostic rather than as a live claim, and a stated rationale: `authored` records *unsaved user intent*, and a draft whose content equals the committed document carries none. The coalescing basis is fixed: a coalesced record's payload is the last pending draft's payload, that payload is the comparison basis for rule 5, and intermediate drafts are retained only in `draftHistory` for the revert test. Coalescing never mutates an in-flight record.

**Disposition: RESOLVED IN DESIGN.** A-7 closes.

## 4. The eleven decisions, verbatim, reconciling RF-06

Reproduced from `RUCHI_PHASE_B0_8_5_IMPLEMENTATION_GATE.md` §4. Titles are exact.

| # | ID | Decision (exact) | Blocks | Safe default |
|---|---|---|---|---|
| 1 | O1 | Mutation receipt retention: 90 or 180 days | stage 1 | 180 days |
| 2 | O2 | Backfill batch threshold | stage 2 | batch 5,000 rows above 50,000 profiles |
| 3 | O3 | Suppression counter retention | stage 7 | 90 days |
| 4 | O4 | Drop `confirmation_generation` after stage 9 | post-rollout | keep one release, then evaluate |
| 5 | S1 | Edge rate limit for repeated stale commits | stage 5 | 10/hour/account, then 429 |
| 6 | A1 | Coalesce multiple offline edits before send | stage 6 | yes, before the record is created |
| 7 | C1 | Conflict-copy retention | stage 5 | until resolved, plus 30 days |
| 8 | C2 | One stale write blocks notifications indefinitely | stage 5 | yes, until commit or resolution |
| 9 | C4 | Legacy review panel auto-opens on sign-in | stage 5 | no; banner with a badge |
| 10 | N-03 | `requires_reconfirmation` in the operations runbook | stage 7 | add to runbook |
| 11 | D-V05 | Unknown-allergen eligibility policy | stage 5 | accept suppression with honest copy (option a) |

**Count: eleven.** The "thirteen" claim is withdrawn; the arithmetic error is identified above. The full register, with options, recommendation, owner, production impact and deferral boundary, is `RUCHI_PHASE_B0_8_8_REVISED_ARCHITECTURE.md` §9.

**D-V05 status is unchanged from B0.8.7:** unknown-allergen suppression remains the safe default. Nothing in this phase approves option (b). The revised eligibility predicate implements option (a).

## 5. Findings this phase does not close

### 5.1 Retained unresolved or partial

| Item | Why it is not closed here |
|---|---|
| F-09 (MEDIUM, PARTIALLY RESOLVED) | The residual was not re-derived in B0.8.7 and is not resolved by any B0.8.8 change. Retained PARTIALLY RESOLVED. |
| F-03 (CRITICAL) and nine further F rows | Carried forward from B0.8.7 L2; this phase does not re-derive them. They stay CARRIED FORWARD, not VERIFIED. |
| V-04 (outbox interleaving) | The B0.8.8 outbox rewrite is consistent with V-04 but this phase did not re-execute its interleaving proof. Retained UNVERIFIED pending V-4/V-8 execution. |
| V-10, V-11 | W-10 (authored reset) is now specified (§3.12) but unexecuted; V-11 (hash) is superseded by v2 and therefore needs a fresh proof. Both retained UNVERIFIED. |
| Receipt purged before replay | Defined behaviour now exists (`receipt_expired`), but the retention period is O1, an open decision. The behaviour is specified; the window is not yet chosen. |
| Trusted-role marker forgery | Accepted residual at the database-owner boundary (`…REVISED_DATABASE_DESIGN.md` §7.4). Mitigation is V-1, not documentation. |

### 5.2 V-series standing after this phase

| ID | B0.8.7 | B0.8.8 |
|---|---|---|
| V-04 | UNVERIFIED | UNVERIFIED — specification consistent, proof not re-executed |
| V-09 | PARTIALLY RESOLVED | RESOLVED IN DESIGN — RF-01 gate refuses a non-superseding commit |
| V-10 | UNVERIFIED | UNVERIFIED — rule 5′ now specified, still unexecuted |
| V-11 | UNVERIFIED | SUPERSEDED — hash v2 replaces the example; see `…REVISED_API_OUTBOX_DESIGN.md` §6.7 |
| V-12 | PARTIALLY RESOLVED | RESOLVED IN DESIGN — same mechanism as V-09 |

## 6. Counts after remediation

| Group | Total | Resolved in design | Partial | Not resolved | Unverified |
|---|---|---|---|---|---|
| RF-01…RF-12 | 12 | 12 | 0 | 0 | 0 |
| G-1…G-7 | 7 | 7 | 0 | 0 | 0 |
| A-1…A-10 | 10 | 10 | 0 | 0 | 0 |
| F-01…F-18 | 18 | 6 verified + 11 carried | 1 (F-09) | 0 | 0 |
| P1–P4 | 4 | 4 | 0 | 0 | 0 |
| V-04, V-09…V-12 | 5 | 2 | 0 | 0 | 3 |

**The RF/G/A counts are counts of documentation corrections, not of demonstrated behaviour.** No SQL was executed and no test was run in this phase. Every RESOLVED IN DESIGN disposition above means "the specification now says something mechanically checkable and the stated counterexample fails against the text", and nothing more.

## 7. Statement

This phase corrected the specification. It did not approve it. The B0.8.7 verdict NOT APPROVED is not overturned here, and no implementation may begin on the strength of this document. B0.8.9 must re-derive the corrections adversarially, with particular attention to whether the RF-01 database mechanism is *executable* as written, and B0.9 remains unauthorised until that review passes.
