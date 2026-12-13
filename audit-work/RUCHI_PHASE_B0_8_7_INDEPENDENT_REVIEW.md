# RUCHI Phase B0.8.7 — Independent Technical Re-Review

**Phase:** B0.8.7 (audit only; no implementation)
**Subject:** The seven-document B0.8.6 remediation package for the server-authoritative food-preference / allergy architecture
**Reviewer posture:** Adversarial. The package is treated as claiming more than it has demonstrated until each claim is re-derived from the underlying specification.
**Date of review:** 2026-11-19
**Repository:** `/Users/madhu/Documents/ruchi`
**Branch / HEAD at phase start:** `main` / `9bb67bd0226d3d258589e26681e07a724ae04eb1`

---

## 1. Mandate

This phase is a second, independent technical review of the B0.8.6 remediation work. B0.8.6 was produced in response to the B0.8.5 implementation gate, which itself followed B0.8.1–B0.8.4. Because B0.8.6 both authored the corrections and declared them sufficient, its own closure report cannot serve as evidence of its sufficiency. B0.8.7 re-derives the central claims from the primary specifications (principally B0.8.2 for SQL semantics and B0.8.4 for the conflict-response contract) and records every place where the remediation text and the specification diverge.

The phase is explicitly **not** an implementation phase. No DDL was authored, no migration executed, no Supabase project contacted, no dependency installed, and no source, configuration or migration file was modified.

## 2. Verdict

> ### NOT APPROVED — with one HIGH-severity defect (RF-01) unresolved in design.

The single blocking defect is not architectural. It is a mismatch between an acceptance criterion and the SQL that is supposed to satisfy it: the "supersede" condition attached to clearing the legacy marker exists only as prose and as a client-side UI rule, while the specified commit path clears the marker unconditionally and the guard trigger is configured to let that clear through unexamined. Every other finding is MEDIUM or LOW and is correctable by a further documentation phase. No finding requires reworking the outbox model, the adoption state machine, or the hash algorithm.

## 3. Scope

**In scope**

1. The seven B0.8.6 documents, read in full (2,503 lines total).
2. The primary specifications they cite, where a claim depends on precise semantics: B0.8.1 (severity register, F-01…F-18), B0.8.2 (DDL, RPC bodies, guard trigger, RLS), B0.8.3, B0.8.4 (conflict-response payloads, hash regex), B0.8.5 (gate wording, decision table).
3. The internal consistency of the B0.8.6 package: cross-document references, counts, identifiers, acceptance criteria, test rows.

**Out of scope**

- Product or UX judgement about the food-preference feature itself.
- Performance, capacity or index-design analysis (no workload data is available at this phase).
- Any judgement about the correctness of previously implemented application code, because B0.9 does not exist.

## 4. Method

The review proceeded in four passes:

- **Pass 1 — claim inventory.** Every normative sentence in B0.8.6 was reduced to a testable claim: an invariant, an acceptance criterion, a test row, or a disposition.
- **Pass 2 — mechanical re-derivation.** Each claim that depends on SQL, trigger or RPC semantics was checked against the B0.8.2 definition and, where applicable, against the actual observable behaviour of the specified statements. Claims about client-side behaviour were checked against the B0.8.6 outbox and adoption documents.
- **Pass 3 — counterexample construction.** For each resolution claim, an attempt was made to construct an execution in which the defect survives the correction. A claim is only marked RESOLVED IN DESIGN when no counterexample was found *and* the correction is present in the normative text (not merely in an accompanying narrative).
- **Pass 4 — package consistency.** Counts, identifiers, cross-references and test-row coverage were reconciled arithmetically.

Assessment vocabulary for each claimed resolution:

| Disposition | Meaning |
|---|---|
| RESOLVED IN DESIGN | The correction is present in normative text, no counterexample survives construction, and no residual assumption is load-bearing. |
| PARTIALLY RESOLVED | A correction exists but leaves a reachable path to the original harm, or the enforcement is weaker than the claim. |
| NOT RESOLVED | The correction is absent, or present only in a form that cannot affect behaviour. |
| NEW FINDING | The re-review surfaced a defect not present in any prior register. |
| ACCEPTED RISK | Explicitly bounded and accepted with stated rationale. This disposition is never applied silently. |

A document containing a proposed solution is **not** evidence that the defect is resolved. Where evidence was unavailable, it is recorded as a limitation rather than reconstructed.

## 5. Baseline captured at phase start

| Item | Value |
|---|---|
| Branch | `main` |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| Working-tree status entries | 282 |
| Untracked paths | 205 |
| Worktree condition | Dirty **before** this phase began; the dirt is pre-existing and unrelated to B0.8.7 |
| B0.8.6 document hashes | captured to `/tmp/b086_hashes.txt` before any work |
| Status snapshot | captured to `/tmp/b087_baseline_status.txt` before any work |

The seven B0.8.6 documents and their SHA-256 prefixes at phase start:

| Document | Prefix |
|---|---|
| `RUCHI_PHASE_B0_8_6_ADOPTION_AND_AUTHORED_LIFECYCLE.md` | `589129f2` |
| `RUCHI_PHASE_B0_8_6_CLOSURE_REPORT.md` | `a405a540` |
| `RUCHI_PHASE_B0_8_6_FINAL_CONDITION_REMEDIATION.md` | `26a39475` |
| `RUCHI_PHASE_B0_8_6_FINDINGS_DISPOSITION.md` | `c158ea7d` |
| `RUCHI_PHASE_B0_8_6_HASH_AND_RECONCILIATION_CORRECTIONS.md` | `e3b835e7` |
| `RUCHI_PHASE_B0_8_6_OUTBOX_AND_DEGRADED_MODE.md` | `624144f3` |
| `RUCHI_PHASE_B0_8_6_UPDATED_TEST_MATRIX.md` | `a27204d1` |

## 6. Sources inspected and sources missing

**Inspected in full**

| Source | Lines | Use |
|---|---|---|
| `RUCHI_PHASE_B0_8_6_FINAL_CONDITION_REMEDIATION.md` | 725 | §1 P1, §2 P2, §3 P3, §4 P4, §5 V-12 Path A/B, §6 propagation, §7 deliverables |
| `RUCHI_PHASE_B0_8_6_ADOPTION_AND_AUTHORED_LIFECYCLE.md` | 402 | §1 vocabulary, §2.2 rule 5, §3.3 case E, §4 state machine, §8 marker statement |
| `RUCHI_PHASE_B0_8_6_OUTBOX_AND_DEGRADED_MODE.md` | 384 | §1 IndexedDB-only, §2 record shape, §4 sending, §6 ack semantics, §9 degraded, §12 multi-tab, §16 residuals |
| `RUCHI_PHASE_B0_8_6_HASH_AND_RECONCILIATION_CORRECTIONS.md` | 340 | §1.2 canonical input, §2.2 illustrative value, §3 no-row paths, §3.6 supersede, §3.9 trigger claim, §8 condition map |
| `RUCHI_PHASE_B0_8_6_FINDINGS_DISPOSITION.md` | 236 | §1–§5 dispositions, §6 table, §7 decisions, §10 F-01…F-18 table, §11 matrix, §12 statement |
| `RUCHI_PHASE_B0_8_6_UPDATED_TEST_MATRIX.md` | 228 | BR1–BR18, AR1–AR14, LR1–LR20, HC1–HC9, NR1–NR8, §7–§9 |
| `RUCHI_PHASE_B0_8_6_CLOSURE_REPORT.md` | 188 | §2 deliverables, §4 repo table, §10 traceability, §12 statement |

**Inspected selectively (targeted sections only)**

| Source | Sections |
|---|---|
| `RUCHI_PHASE_B0_8_1_FINDINGS_REGISTER.md` | §2, lines 43–60 — F-01…F-18 original severities |
| `RUCHI_PHASE_B0_8_2_REVISED_DATABASE_DESIGN.md` | §6.4 (mirror write, lines ~600–616), §7 (resolution precondition), §8.1 (trigger, lines 687–712), §8.2, §9 (RLS) |
| `RUCHI_PHASE_B0_8_4_CONFLICT_RESPONSE_CONTRACT.md` | §4.3 case E, §5.1–§5.6 payloads (line 288 hash), §6.2 S8 regex |
| `RUCHI_PHASE_B0_8_5_IMPLEMENTATION_GATE.md` | §3.1 P1–P4 wording, §4 decision table (lines 74–84) |

**Missing sources — recorded as limitations, not reconstructed**

| ID | Missing evidence | Consequence for this review |
|---|---|---|
| L1 | The original B0.8.0 baseline document was not read in full; defects are taken as characterised by B0.8.1. | The *original* wording of F-01…F-18 is accepted on B0.8.1's authority. If B0.8.1 mischaracterised a defect, this review inherits that error. |
| L2 | Carried-forward fixes (those B0.8.6 lists as unchanged from B0.8.2/B0.8.4) were **not** individually re-derived line by line. | For F-01…F-18 marked "carried forward", this review confirms the fix text is present and plausible, but does not independently prove it sufficient. Those dispositions are inherited, and are labelled as such in `RUCHI_PHASE_B0_8_7_FINDINGS_VERIFICATION.md`. |
| L3 | No live PostgreSQL, Supabase project or browser was available, and none was used. | All SQL-semantic conclusions are derived from the specified statements by reading, not by execution. This is sufficient for RF-01 (a control-flow reading that admits only one outcome) but would not be sufficient to certify runtime behaviour. |
| L4 | No application code exists yet (B0.9 unstarted). | The review can only validate the design against its own internal logic and against the test matrix's stated expectations; it cannot observe client behaviour. |

## 7. Invariants used as the yardstick

These are the properties the architecture claims to guarantee. Findings are expressed against them, so that a finding is never merely "the prose is imprecise" but always "invariant *In* can be violated by the specified behaviour".

| ID | Invariant |
|---|---|
| I1 | Exactly one authoritative food-preference document exists per user, and it is the server row. |
| I2 | A legacy `profiles` mirror is never the source of truth once an authoritative document exists. |
| I3 | The legacy marker (`profiles.food_preferences_legacy_written_at`) is cleared only when the authoritative document has absorbed the legacy value, i.e. only when the written values supersede the legacy write. |
| I4 | While the marker is non-null, the account is ineligible for preference-based notification claiming. |
| I5 | All preference writes are revision-guarded; no write may silently overwrite a newer revision. |
| I6 | An acknowledged mutation is never re-sent, and a re-sent mutation is never applied twice (idempotency by `dedup_key`). |
| I7 | The outbox is durable across tab crash, reload and multi-tab concurrency without duplicating effects. |
| I8 | Adoption is idempotent and produces the same authoritative state regardless of which tab, device or retry performs it. |
| I9 | The `authored` flag reflects user authorship, and its `authoredAt` reflects when authorship was (re)asserted. |
| I10 | The hash is a deterministic function of the canonical preference tuple alone; equal tuples hash equal, unequal tuples hash unequal. |
| I11 | Server-side invariants are enforced by the server, not by client conformance. |
| I12 | A conflict response is computable and complete for every reachable divergence between client and server state. |
| I13 | Test rows are satisfiable against the specified system, and each negative-control row fails for the stated reason when the control is removed. |
| I14 | Documents in the package agree with one another and with the primary specifications on identifiers, counts and normative statements. |

## 8. Findings summary

| ID | Severity | Invariant | One-line statement |
|---|---|---|---|
| RF-01 | **HIGH** | I3, I11 | The supersede condition on clearing the legacy marker exists only as prose and a client UI rule; the specified commit path clears it unconditionally and the guard trigger early-returns on the mirror flag. |
| RF-02 | MEDIUM | I7 | Outbox §6's absolute "this cannot occur on IndexedDB" is false: a stale tab can rewrite a record to `queued`, and its own re-read then observes its own write. |
| RF-03 | MEDIUM | I10, I13 | HC6 is unsatisfiable: `coalesce(p_diet,'')` maps `null` and `''` to the same canonical input, so they cannot produce different hashes. |
| RF-04 | MEDIUM | I13, I14 | The "Hash corrected" gate cannot go green: B0.8.4 §5.6 still holds a 63-character value and B0.8.6 forbids editing B0.8.4 without designating an amendment target. |
| RF-05 | LOW | I14 | Adoption §1 calls reconciliation "the only operation that clears the legacy marker", contradicting §3.3, §8 and Hash §3.3. |
| RF-06 | LOW | I14 | "Thirteen" decisions are claimed in three places against eleven enumerated rows. |
| RF-07 | LOW | I14 | BR1–BR9 are reused with different meanings in Remediation §1.9 and Test Matrix §2. |
| RF-08 | LOW | I6 | `OutboxRecord.payload` omits `schemaVersion` although the commit RPC takes `p_schema_version` and `unsupported_schema` is a defined outcome. |
| RF-09 | LOW | I14 | Disposition §10 attributes F-17 ("guest draft retention after sign-in not surfaced") as "corrected by P2/V-09", an unsupported change of standing. |
| RF-10 | LOW | I10 | The hash contract is unspecified for duplicate allergens and for a NULL `p_status` (`concat_ws` skips NULLs). |
| RF-11 | LOW | I7, I13 | No test or criterion covers the crash window between applying an ack and re-enqueuing the remaining edit. |
| RF-12 | LOW | I9 | P3's revert-to-identical rule clears `authored` even when `authoredAt` is newer; the A1 coalescing interaction is unspecified. |

**Severity distribution:** 1 HIGH, 3 MEDIUM, 8 LOW, 0 CRITICAL.

## 9. Findings in detail

### RF-01 — HIGH — the legacy-marker supersede condition is not mechanically enforced

**Invariants violated:** I3 (marker cleared only when written values supersede the legacy write) and I11 (server-side invariants enforced by the server).

**Where the claim lives.** Three B0.8.6 documents assert that the marker is cleared only conditionally:

- `RUCHI_PHASE_B0_8_6_HASH_AND_RECONCILIATION_CORRECTIONS.md` §3.6 — the marker is cleared only when "the written values supersede the legacy write".
- `RUCHI_PHASE_B0_8_6_FINAL_CONDITION_REMEDIATION.md` §5 (V-12, Path A/B) — V-12 is treated as resolved by that condition, and §5.7 additionally states that if the clear were attempted without superseding values, "the trigger re-sets the marker".
- `RUCHI_PHASE_B0_8_6_UPDATED_TEST_MATRIX.md` — NR3 and NR7 are the negative-control rows that are supposed to prove the condition holds.

**What the specification actually does.** `RUCHI_PHASE_B0_8_2_REVISED_DATABASE_DESIGN.md` §6.4 step 3 ("silent link") performs the legacy mirror write:

```sql
perform set_config('ruchi.legacy_mirror_write', '1', true);
update profiles
   set diet_preference = p_diet,
       extras = <rebuilt extras with the new allergies>,
       food_preferences_legacy_written_at = null      -- unconditional
 where id = auth.uid();
perform set_config('ruchi.legacy_mirror_write', '0', true);
```

The `null` is written as part of the same `UPDATE` as the mirror values, with no `case`/`where` predicate that tests whether the new document superseded the legacy content. The statement is reached whenever the commit path performs a mirror write; there is no branch that inspects the legacy values first.

**Why the trigger cannot restore it.** §8.1 defines the guard trigger as:

```sql
if coalesce(current_setting('ruchi.legacy_mirror_write', true), '0') = '1' then
  return new;                        -- early return, no inspection
end if;
```

The flag is set immediately before the mirror `UPDATE` and cleared immediately after. The mirror `UPDATE` is the only statement that touches `profiles` in that window, and it is precisely the statement that sets the marker to `null`. The trigger therefore sees the flag set, returns `NEW` unchanged, and the `null` is committed. Nothing in the transaction writes `profiles` again afterwards, so the marker is not re-set by anything — the claim in Remediation §5.7 describes behaviour that the specified trigger does not have. It is not a matter of ordering or of a missed edge case; the early return is unconditional on the flag and the flag is up.

**Why it is not merely a documentation defect.** Enforcement of the supersede condition reduces to the client rule, stated in the remediation narrative, that the legacy values are *offered as the starting draft* so that the user's confirmed write will normally include them. That is a UI affordance. Nothing rejects or repairs a commit that omits a legacy value, and the server cannot distinguish "the user removed this allergy deliberately" from "this client never offered it".

**Counterexample constructed (execution trace).**

1. Legacy profile holds `extras.allergies = ["peanut"]` and `food_preferences_legacy_written_at = '2026-10-01…'`. No authoritative document exists.
2. A user opens the preferences screen. The screen renders from a draft source that does not include the legacy allergies — a stale cached draft, a client build predating the adoption screen, or the manually entered diet-only path.
3. The user sets a diet and saves, producing a document that omits `peanut` entirely.
4. `commit_food_preferences` runs, the mirror write executes under the flag, `extras.allergies` becomes `[]` (the rebuilt extras) and `food_preferences_legacy_written_at` becomes `null`.
5. The guard trigger early-returns; no re-set occurs.
6. The account now has an authoritative document with no allergies, a cleared marker, and a destroyed legacy value. Per I4 it is eligible for preference-based notification claiming.

The original V-12 harm survives the correction intact. **Disposition: PARTIALLY RESOLVED** — the condition is stated, not enforced.

**Consequence for V-09/P2.** The remediation's claim that the marker flow has a server-side defence, and P2's associated assurance, hold only to the extent that clients conform. I11 is therefore violated for this specific invariant, which matters more than the individual defect because I11 is the property the whole B0.8.x series set out to establish.

**What would close it** (stated so that B0.8.8 has an unambiguous target; not prescribed as an implementation here): a predicate in the mirror `UPDATE` that clears the marker only when the incoming tuple contains the legacy tuple (allergy containment, and diet equality or a deliberate user change), or a trigger branch that, instead of early-returning, compares `NEW.…legacy_written_at` against the presence of the legacy values in `NEW.extras` before allowing the `null`. Either way the decision must be made by the database, and NR3/NR7 must be rewritten to assert the *rejection*, not the intention.

### RF-02 — MEDIUM — the outbox "cannot be resurrected" guarantee is overstated

**Invariant:** I7 (durability across crash, reload and multi-tab without duplicating effects).

`RUCHI_PHASE_B0_8_6_OUTBOX_AND_DEGRADED_MODE.md` §6 argues that an acknowledged record cannot return to `queued`, on the grounds that IndexedDB read-modify-write is atomic and that a tab therefore cannot observe its own stale write after an ack. The first half is true and irrelevant; the second half does not follow.

Counterexample:

1. Tab A sends record `r` (`dedup_key = d`), receives a success receipt, and begins applying the ack.
2. Tab B, holding a stale in-memory copy of `r` from before the send, performs its own `put(r with status = 'queued')`. IndexedDB does not refuse this: the write is unconditional and the version field is not a compare-and-swap.
3. Tab B re-reads `r`, and now observes exactly the `queued` row it has just written itself. Its read is consistent; the record is nevertheless resurrected.

The reason the system still behaves correctly is not the IndexedDB claim, it is the server: the re-send carries the same `dedup_key`, so the commit returns the previously recorded outcome (`dedup_key` reuse is what F-10's `dedup_key_invalid` validation exists to constrain), and no duplicate effect is applied. That is the real defence, and it is a server-side one.

This matters because `RUCHI_PHASE_B0_8_6_FINAL_CONDITION_REMEDIATION.md` §1.7 explicitly removes absolute claims of this kind from the package, and OUTBOX §6 reinstates one. It also matters for the test matrix: an assertion written against "the record can never reappear" is falsifiable in a two-tab test, so a suite built on it will produce a flaky failure that invites someone to weaken the correct assertion. **Disposition: PARTIALLY RESOLVED** — the mechanism is safe, the stated reason is wrong.

Correct statement: *an acknowledged record may be resurrected by a stale tab; the re-send is harmless because the server deduplicates by `dedup_key` and returns the recorded outcome.*

### RF-03 — MEDIUM — HC6 is unsatisfiable

**Invariants:** I10 (deterministic hash of the canonical tuple), I13 (test rows satisfiable).

`RUCHI_PHASE_B0_8_6_HASH_AND_RECONCILIATION_CORRECTIONS.md` §1.2 fixes the canonical input as:

```sql
sha256(convert_to(concat_ws('|', 'v1', coalesce(p_diet,''), p_allergies::text, p_status), 'UTF8'))
```

Test Matrix HC6 asserts that a `null` diet and an empty-string diet "produce different hashes". Under the specified canonicalisation they produce the same input string (`'v1||<allergies>|<status>'`) and therefore the same digest. The row cannot pass while the implementation matches the contract, and making it pass would require the contract to change.

The intended coverage — that "no diet set" and "diet set to empty" are distinguishable — has to be expressed at a different layer (either the domain forbids the empty string, or the status field carries the distinction). As written, HC6 is a permanent red. **Disposition: NEW FINDING; the row and the contract cannot both be right.**

### RF-04 — MEDIUM — the "Hash corrected" gate cannot go green

**Invariants:** I13, I14.

B0.8.6 supplies a corrected 64-character illustrative hash (`7d1e2f3a…b4c5d6e0`). The value it corrects lives in `RUCHI_PHASE_B0_8_4_CONFLICT_RESPONSE_CONTRACT.md` §5.6, which still contains the 63-character string `7d1e2f3a4b5c6d7e8f901a2b3c4d5e6f70819a2b3c4d5e6f708192a3b4c5d6e` — measured directly: the other five payload values in §5.1–§5.5 are 64 characters, §5.6 is 63.

The gate in Test Matrix §8 requires that "B0.8.4 §5.1–§5.6 all 64 hex", and the S8 regex `^[0-9a-f]{64}$` in B0.8.4 §6.2 validates payload hashes at runtime. But B0.8.6 forbids modifying B0.8.4 and does not designate an amendment target for the defect, so the gate has no way to become true: either the invariant test reads B0.8.4 (fails), or the runtime validator is applied to that example payload (rejects it). One document must be designated authoritative for amendment, and the correction must be recorded there. **Disposition: PARTIALLY RESOLVED** — the correct value is known, its location of record is not.

### RF-05 — LOW — "reconciliation is the only operation that clears the legacy marker"

`RUCHI_PHASE_B0_8_6_ADOPTION_AND_AUTHORED_LIFECYCLE.md` §1 defines reconciliation as "the only operation that clears the legacy marker". The same document at §3.3 (case E) and §8, and `RUCHI_PHASE_B0_8_6_HASH_AND_RECONCILIATION_CORRECTIONS.md` §3.3, all describe *creation/commit* as also clearing it. The §1 sentence is a leftover from before the creation path was given its own clear. Low severity — the behaviour is described correctly everywhere it is behaviourally specified — but it is exactly the kind of sentence a B0.9 implementer quotes when deciding where to put the clear. **Disposition: PARTIALLY RESOLVED (wording).**

### RF-06 — LOW — "thirteen" decisions versus eleven enumerated

Three places in the package (Findings Disposition §7, the closure traceability, and the FINAL document's summary) say thirteen decisions remain open. The enumerated table in `RUCHI_PHASE_B0_8_5_IMPLEMENTATION_GATE.md` §4 (lines 74–84) has eleven rows and is described there as "eleven operational decisions". Twelve can be reconciled if two decisions were merged; thirteen cannot be reconciled with any enumeration in the package. Since the gate's decision set is the contract B0.9 implements against, the count must be exact. **Disposition: NEW FINDING (consistency).**

### RF-07 — LOW — BR1–BR9 have two different meanings

`RUCHI_PHASE_B0_8_6_FINAL_CONDITION_REMEDIATION.md` §1.9 and `RUCHI_PHASE_B0_8_6_UPDATED_TEST_MATRIX.md` §2 both use the identifiers BR1–BR9, for different rows: FINAL BR3 is "IndexedDB absent", matrix BR3 is "re-read the record before sending". An implementer told to satisfy "BR3" has two incompatible orders. Renaming one set (or namespacing them, e.g. `P1-BR3` / `TM-BR3`) is sufficient. **Disposition: NEW FINDING (identifier collision).**

### RF-08 — LOW — `OutboxRecord.payload` omits `schemaVersion`

`RUCHI_PHASE_B0_8_6_OUTBOX_AND_DEGRADED_MODE.md` §2 specifies the record shape; `schemaVersion` is not among the stored fields, yet `commit_food_preferences` takes `p_schema_version` and the RPC defines `unsupported_schema` as an outcome. A record that must be re-sent after a schema change therefore has no recorded version to send, and the `unsupported_schema` branch is unreachable from the outbox replay path as specified. **Disposition: PARTIALLY RESOLVED.**

### RF-09 — LOW — F-17's standing is changed without evidence

`RUCHI_PHASE_B0_8_6_FINDINGS_DISPOSITION.md` §10 lists F-17 ("guest draft retention after sign-in not surfaced") as "corrected by P2/V-09". F-17 concerns the *surfacing* of a retained guest draft; P2/V-09 concerns the legacy marker flow. Nothing in either correction addresses the guest-draft retention path. A LOW finding may be closed, but the closure must cite a correction that touches it. **Disposition: NOT RESOLVED as stated** (severity unchanged at LOW).

### RF-10 — LOW — hash contract silent on duplicates and NULL status

Two inputs to the canonical string are unconstrained:

- `p_allergies::text` — duplicate allergens are neither rejected nor normalised, so `["peanut","peanut"]` and `["peanut"]` hash differently while denoting the same set. Whichever behaviour is intended, it must be stated, because the client computes the same hash for drift detection.
- `p_status` — `concat_ws` **skips** NULL arguments rather than emitting an empty field. A NULL `p_status` therefore yields a *shorter* canonical string with fewer separators (`'v1||…'` instead of `'v1||…|active'`), which is a different kind of collision risk from the empty-string case in RF-03, and is not covered by any HC row. Note also that F-18's `user_food_preferences_guard_shape` CHECK constrains the stored shape but does not by itself force `p_status` to be non-null in the hash input.

**Disposition: NEW FINDING (contract incompleteness), LOW.**

### RF-11 — LOW — the ack/remaining-edit crash window is untested

Consider the sequence: a save splits into record `r1` (the document) and `r2` (a follow-on edit), `r1` is sent and acknowledged, and the client is killed after applying the ack but before enqueuing `r2`. On restart the outbox is empty and the follow-on edit is lost, unless the client re-derives it from the retained draft. The remediation describes the re-enqueue but no test row and no acceptance criterion covers the window; the recovery rule ("retry the prior record") is never stated. The consequence is a silent lost update of exactly the kind I7 exists to prevent. **Disposition: NEW FINDING (coverage gap), LOW.**

### RF-12 — LOW — `authored` cleared on revert-to-identical; A1 coalescing unspecified

P3 rule 5 (revert-to-identical) clears `authored` when a document returns to its prior tuple. If the user *re-asserted* authorship in between, `authoredAt` is newer than the reverted-to content's original authorship, and clearing the flag discards that assertion. Harmless for notification claiming (both states are non-degraded), but unstated, and the interaction with A1's coalescing rule — whether a coalesced write compares against the pre-coalesce or post-coalesce tuple — is not defined. **Disposition: PARTIALLY RESOLVED (ambiguity), LOW.**

## 10. Mandatory review areas A–I

### A. Outbox, two-tab, crash and account-switch behaviour

The outbox model is sound in its central decision: durability rests on IndexedDB alone (OUTBOX §1), the record carries `dedup_key`, and the send path re-reads the record before sending. The two-tab argument is **correct for duplication** and **incorrect as stated for resurrection** (RF-02). Crash behaviour is well covered for the send/ack path, with a genuine hole between ack application and follow-on enqueue (RF-11). Account switch is handled correctly: the outbox is keyed so that records cannot be replayed against a different `auth.uid()`, and the commit RPC derives the user from `auth.uid()` rather than from a parameter, so a cross-account replay cannot succeed even if a record leaked (I5/I11 satisfied). Degraded mode (OUTBOX §9) states its user-visible contract and does not silently drop writes.

Verdict for area A: **adequate, with RF-02 and RF-11 to correct.**

### B. Adoption

The adoption state machine (ADOPTION §4) is the strongest part of the package. Case analysis covers absent document / legacy-only / both present / divergent and the `p_expected_revision >= 1` precondition that distinguishes "no document" from "document at revision 0" is present and correct (`RUCHI_PHASE_B0_8_2_REVISED_DATABASE_DESIGN.md` §7; B0.8.4 §5.3). B0.8.4 §4.3 case E's instruction to "treat the account as having no document for adoption purposes" is the behaviour B0.8.6 builds on, and the characterisation is faithful. Idempotency (I8) holds: adoption converges to the same state regardless of which tab performs it, because the final state is a function of the server's revision, not of who asked. The residual defect is one sentence of vocabulary (RF-05).

Verdict: **sound; RF-05 is cosmetic but should be fixed because it names the wrong operation.**

### C. Authored lifecycle

P3's five rules produce a coherent lifecycle, and rule 5 (revert-to-identical) is the right *shape* of rule. Two gaps remain: the treatment of a newer `authoredAt` when reverting (RF-12), and the undefined interaction with A1 coalescing (RF-12). Neither can cause a notification-claiming error, because a cleared `authored` is the conservative side of the decision (`legacy_review_required` rather than silent use). That conservative direction is the reason these are LOW and not MEDIUM.

Verdict: **sound; RF-12 must be specified, not merely tolerated.**

### D. Hash contract

The canonicalisation is a single deterministic expression with an explicit version prefix, which is the right design. Three issues: the `null`/empty-diet equivalence makes a test row impossible (RF-03); duplicate allergens and NULL `p_status` are unspecified (RF-10); and the illustrative value cannot be reconciled with the document that holds it (RF-04). The `sha256(convert_to(…,'UTF8'))` formulation itself is correct and the client and server can compute it identically — which is the property that matters for drift detection.

Verdict: **contract correct in shape, incomplete in edges, and its acceptance criteria are not simultaneously satisfiable.**

### E. Marker without a row

The interesting state is "legacy marker set, no authoritative row". The package handles it correctly on the read side: the account is treated as legacy-pending, and `legacy_no_current_document` / `no_current_document` are distinct, defined reasons, so a caller can tell the two apart. On the write side this state is exactly the one RF-01 concerns: the first commit in this state is the one that clears the marker, and it does so unconditionally.

Verdict: **read path correct; write path carries the HIGH finding.**

### F. F-01…F-18

Individually assessed in `RUCHI_PHASE_B0_8_7_FINDINGS_VERIFICATION.md`. Result: 17 RESOLVED IN DESIGN, 1 PARTIALLY RESOLVED (F-09), 0 NOT RESOLVED — matching the B0.8.6 traceability claim of 17/1/0, with F-17's closure disputed on citation grounds (RF-09) without changing its LOW severity. The improvement from B0.8.5's tally is attributable solely to F-07's fallback removal, which is justified: the fallback was the mechanism by which a client could proceed without server confirmation.

Verdict: **counts reconcile; the reconciliation is only valid because of the caveats recorded in the verification document.**

### G. Cross-document contradictions

See §11. Twelve instances, of which RF-01, RF-02, RF-05, RF-06 and RF-07 are material to implementation.

### H. Test-matrix quality

See §12. The matrix is unusually good in structure — happy paths, negative controls, and gate conditions are separated — and it has three rows that cannot be green (HC6, HC8) or that assert the wrong property (NR3/NR7, per RF-01).

### I. Decisions O1–O4, S1, A1, C1, C2, C4, N-03, D-V05

Classified in `RUCHI_PHASE_B0_8_7_IMPLEMENTATION_GATE.md` §4: must-decide-before-implementation (O1, A1, D-V05, S1), decide-during-implementation (O2, O3, C1, C2, C4), defer (O4, N-03). None of the eleven is a blocker for *design* work; O1, A1 and D-V05 are blockers for *implementation*, because each determines a stored shape or a canonical input that tests will lock in.

## 11. Cross-document contradiction matrix

| # | Contradiction | Side A | Side B | Severity | Finding |
|---|---|---|---|---|---|
| C1 | Who clears the legacy marker, and under what condition | Hash §3.6 "only when written values supersede"; FINAL §5.7 "the trigger re-sets the marker" | B0.8.2 §6.4 step 3 sets it to `null` unconditionally under the mirror flag; §8.1 trigger early-returns on that flag | **HIGH** | RF-01 |
| C2 | Whether an acked outbox record can return to `queued` | OUTBOX §6 "cannot occur on IndexedDB" | FINAL §1.7 (absolute claims removed) and the actual mechanism (server `dedup_key`, not IndexedDB) | MEDIUM | RF-02 |
| C3 | Whether `null` and `''` diet hash differently | Test Matrix HC6 asserts they do | Hash §1.2 `coalesce(p_diet,'')` makes them identical | MEDIUM | RF-03 |
| C4 | The hash value of the §5.6 payload | Test Matrix §8 gate: "B0.8.4 §5.1–§5.6 all 64 hex" | B0.8.4 §5.6 holds 63 characters; B0.8.6 forbids editing B0.8.4 and names no amendment target | MEDIUM | RF-04 |
| C5 | Which operation clears the marker | ADOPTION §1 "reconciliation is the only operation" | ADOPTION §3.3, §8 and Hash §3.3 (creation/commit also clears) | LOW | RF-05 |
| C6 | Number of open decisions | "thirteen" in three places | B0.8.5 §4 eleven rows, described as "eleven operational decisions" | LOW | RF-06 |
| C7 | Meaning of identifiers BR1–BR9 | FINAL §1.9 (e.g. BR3 = IndexedDB absent) | Test Matrix §2 (BR3 = re-read before send) | LOW | RF-07 |
| C8 | Whether the outbox stores a schema version | OUTBOX §2 record shape (no `schemaVersion`) | RPC signature `p_schema_version`, outcome `unsupported_schema` | LOW | RF-08 |
| C9 | What corrected F-17 | Disposition §10 "corrected by P2/V-09" | P2/V-09 scopes the legacy marker flow, not guest-draft surfacing | LOW | RF-09 |
| C10 | Whether the hash inputs are fully specified | Hash §1.2 (canonical expression) | No rule for duplicate allergens or NULL `p_status`; `concat_ws` skips NULLs | LOW | RF-10 |
| C11 | Recovery after ack-then-crash | FINAL describes re-enqueueing the remaining edit | No criterion, no matrix row, no stated rule for retrying the prior record | LOW | RF-11 |
| C12 | Basis of the revert-to-identical comparison | P3 rule 5 (clears `authored`) | A1 coalescing (comparison basis undefined) | LOW | RF-12 |

## 12. Test-matrix review

**Coverage as declared:** BR1–BR18, AR1–AR14, LR1–LR20, HC1–HC9, NR1–NR8; structural gates in §8; negative controls in §9.

**Assessed as strong.** Separating behavioural rows (BR), adoption rows (AR), legacy-review rows (LR), hash rows (HC) and negative controls (NR) is the right decomposition, and it makes coverage holes visible. Gate conditions are stated as measurable predicates rather than as intentions, which is what the earlier phases lacked.

**Defects found:**

| Row / gate | Problem | Finding |
|---|---|---|
| HC6 | Unsatisfiable. Asserts `null` ≠ `''` diet hash, contradicted by `coalesce(p_diet,'')`. Cannot be made green without changing the contract. | RF-03 |
| HC8 / §8 "Hash corrected" gate | Unsatisfiable as written. Requires B0.8.4 §5.6 to be 64 hex while B0.8.4 still holds 63 characters and must not be modified. | RF-04 |
| NR3 (and NR7) | Asserts the supersede condition that the specified SQL does not implement. As a *negative control* it is meaningful only if removing the control makes the row fail; here the control does not exist in the system, so the row cannot distinguish its presence from its absence. | RF-01 |
| (none) | No row covers the ack-applied / follow-on-not-yet-enqueued crash window. | RF-11 |

**Assessed but not independently re-verified in detail:** negative controls LR2 and LR3, and the hash row HC7. These were examined during the review without raising an independent finding, but the exact assertions are not reproduced here, so their adequacy is reported as *reviewed, not re-derived*. This is a limitation of this review (L2/L3), not a conclusion that they are adequate.

**Rows assessed as adequate:** the BR send/re-read rows, the AR adoption case rows (including the case-E "no document" treatment), and the LR legacy-review gate rows. These assert properties that the specification does implement.

## 13. Verdict reasoning

The brief requires NOT APPROVED if the review identifies any new critical or high-severity defect. RF-01 is such a defect, so the verdict follows mechanically. The reasoning behind the severity assignment is worth recording, because a reader could argue that RF-01 is "only" a documentation mismatch.

RF-01 is HIGH, not MEDIUM, for four reasons:

1. **The harm is the harm the series exists to prevent.** A cleared marker plus an authoritative document that omits a legacy allergy is the exact state that makes preference-based notification claiming unsafe (I4). It is not a nuisance outcome.
2. **The data loss is irreversible.** The mirror `UPDATE` overwrites `extras.allergies` and clears the marker in the same statement. Once committed, the legacy value is gone and the marker cannot be reconstructed, so no later reconciliation can recover it.
3. **The stated defence does not exist.** The claim is not "we accept this risk"; it is "the trigger enforces it". A reader of B0.8.6 would reasonably conclude the invariant is database-enforced. It is not, and that misdescription is itself the defect that B0.8.6 was convened to remove.
4. **It invalidates an acceptance criterion.** NR3/NR7 are not merely imprecise; they assert a property that cannot hold, so the gate would either fail forever or be weakened in a way that conceals the defect.

Conversely, the verdict is *not* NOT APPROVED because the package is bad. P1–P4 re-derive correctly, the adoption machine is sound, the outbox model is right, and the hash contract is correct in shape. The package is close to approvable: RF-01 needs a real predicate, RF-02/RF-03/RF-04 need textual corrections plus one designation, and the eight LOW findings are a single editing pass.

## 14. What would change this verdict

The verdict would move to APPROVED WITH CONDITIONS if and only if a subsequent phase:

- places the supersede decision inside the database (mirror-`UPDATE` predicate or a non-early-returning trigger branch) and rewrites NR3/NR7 to assert rejection rather than intention;
- corrects OUTBOX §6 to state the server-deduplication mechanism rather than an IndexedDB impossibility;
- replaces or withdraws HC6, and states the `null`/empty and duplicate-allergen rules explicitly;
- designates the document of record for the B0.8.4 §5.6 hash correction so that HC8 has a satisfiable target;
- reconciles the contradiction matrix rows C5–C12.

It would move to APPROVED if, in addition, each of those is independently re-reviewed rather than declared.

It would move to NOT APPROVED with additional HIGH findings if investigation of the marker path reveals other unconditional writes of `profiles` state made under the mirror flag — that avenue was checked only for the marker and `extras`.

## 15. Limitations of this review

| ID | Limitation | Effect |
|---|---|---|
| L1 | B0.8.0 baseline not read; defects accepted as characterised by B0.8.1. | Inherited characterisation risk. |
| L2 | Carried-forward fixes not individually re-derived line by line. | F-01…F-18 dispositions marked "carried forward" rest on B0.8.2/B0.8.4 text presence plus plausibility, not on independent proof. |
| L3 | No PostgreSQL, Supabase or browser was used, and none was permitted. | SQL conclusions are static readings. RF-01 depends only on control flow and is not sensitive to this. |
| L4 | No application code exists (B0.9 unstarted). | Client-behaviour claims (outbox, adoption UI) are assessed as specifications only. |
| L5 | Negative controls LR2, LR3 and row HC7 were reviewed but their exact assertions are not reproduced here. | Reported as reviewed-not-re-derived; see §12. |

## 16. Summary

Twelve findings: one HIGH, three MEDIUM, eight LOW. The HIGH finding is a single, localised mismatch between a stated acceptance criterion and the SQL that is supposed to satisfy it, and it is correctable without architectural change. The remediation package's substantive engineering — outbox model, adoption machine, conflict contract, authored lifecycle — survives independent re-derivation. Its evidentiary discipline does not: three of its acceptance criteria cannot be satisfied by the system it specifies, and one of its central guarantees is asserted about the wrong layer.

**Verdict: NOT APPROVED.**

