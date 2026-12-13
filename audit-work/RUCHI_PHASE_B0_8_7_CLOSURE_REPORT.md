# RUCHI Phase B0.8.7 — Closure Report

**Phase:** B0.8.7 — independent technical re-review of the B0.8.6 remediation package
**Type:** audit only. No implementation, no migration, no deployment.
**Date:** 2026-11-19
**Verdict:** **NOT APPROVED** — one HIGH finding (RF-01), three MEDIUM (RF-02…RF-04), eight LOW (RF-05…RF-12).

---

## 1. Deliverables

Exactly four documents were created, all inside `audit-work/`:

| # | Path | Lines | Contents |
|---|---|---|---|
| 1 | `audit-work/RUCHI_PHASE_B0_8_7_INDEPENDENT_REVIEW.md` | 413 | Verdict; scope and method; baseline; sources inspected and missing (L1–L5); invariants I1–I14; findings RF-01…RF-12 with counterexamples; review areas A–I; 12-row cross-document contradiction matrix; test-matrix review; verdict reasoning; limitations |
| 2 | `audit-work/RUCHI_PHASE_B0_8_7_FINDINGS_VERIFICATION.md` | 256 | F-01…F-18 traceability table (17/1/0) with per-finding verification; P1–P4 re-derivation; V-04/V-09…V-12; RF-01…RF-12 verification table; evidentiary-status summary |
| 3 | `audit-work/RUCHI_PHASE_B0_8_7_IMPLEMENTATION_GATE.md` | 121 | Verdict; blocking conditions G-1…G-3; conditional G-4…G-7; advisory A-1…A-10; the eleven decisions classified; production validation V-1…V-9; path to approval |
| 4 | `audit-work/RUCHI_PHASE_B0_8_7_CLOSURE_REPORT.md` | this file | Deliverables; repository verification; statement of non-modification; limitations |

No other files were created, modified, moved or deleted by this phase.

## 2. Repository state

| Item | At phase start | At phase end | Changed? |
|---|---|---|---|
| Branch | `main` | `main` | No |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` | `9bb67bd0226d3d258589e26681e07a724ae04eb1` | No |
| `git status --short` entries | 282 | 286 | +4 (the four B0.8.7 documents) |
| Untracked paths | 205 | 209 | +4 |
| `git diff --check` | — | exit 0, no output | Clean |

**Pre-existing dirty worktree, stated accurately:** the worktree was dirty *before this phase began* — 282 status entries and 205 untracked paths, none of which this phase created. The dirt is unrelated to B0.8.7 and was neither cleaned nor otherwise touched. The phase did not stash, reset, checkout, commit or push anything.

## 3. Verification performed

| Check | Method | Result |
|---|---|---|
| Exactly four B0.8.7 documents exist | `ls audit-work/RUCHI_PHASE_B0_8_7_*` | **PASS** — 4 files |
| All seven B0.8.6 documents byte-identical | `shasum -a 256` of all seven compared against the phase-start baseline; `diff` | **PASS** — identical, all seven SHA-256 values unchanged |
| Historical documents unchanged | `find audit-work -name '*.md' -newer <B0.8.6 closure report>` and `ls -lT` of B0.8.1–B0.8.5 | **PASS** — only the B0.8.7 files are newer; all B0.8.1–B0.8.5 documents still dated Nov 15 2026 |
| Branch and HEAD unchanged | `git rev-parse --abbrev-ref HEAD`, `git rev-parse HEAD` | **PASS** — `main`, `9bb67bd…` |
| No files outside the four new documents modified | `git status --short` diffed against the phase-start snapshot | **PASS** — the only delta is the four new `??` lines |
| `git diff --check` | run in repository root | **PASS** — exit 0, no whitespace errors |
| No source/config/migration/SQL changes | covered by the status diff above; no write was issued outside `audit-work/` | **PASS** |
| No generated files | status diff shows no build output, lockfile or cache changes | **PASS** |

**B0.8.6 hashes verified identical (baseline = final):**

```
589129f26827d1b686c71a06a70443831912fa43b7a01518a02374cd0bb27256  ADOPTION_AND_AUTHORED_LIFECYCLE.md
a405a540d4737f309100e9f6e4d0f89a5ea7dddfc2ed537697f8f48c659e746e  CLOSURE_REPORT.md
26a39475abeaca4db58b5799ad4dcc2bca0a9f1da1b693727493bd3433e05e32  FINAL_CONDITION_REMEDIATION.md
c158ea7d240d25a2ddddeec06e94b4ae47f9cb232431752fcf4f7c809fd46512  FINDINGS_DISPOSITION.md
e3b835e7286e807fdec1f8401dbe6febdfca286ed69f2f08e7e66fc06b23d083  HASH_AND_RECONCILIATION_CORRECTIONS.md
624144f3b18bc7932da06f055dff0f8566da7d352aedb2dde100d1e404dbcf4a  OUTBOX_AND_DEGRADED_MODE.md
a27204d1627f2360e524dc76d3e7ae403215238f758805c080ee9e6e98009df1  UPDATED_TEST_MATRIX.md
```

## 4. Operations not performed

This phase performed **no** migrations, **no** SQL execution, **no** Supabase or database connection, **no** dependency installation, **no** transformations, **no** test runs, **no** builds, and **no** git commit, push, stash, clean, reset, branch switch or deployment. There are therefore no test results or runtime observations to report: **no tests were run and no runtime behaviour was observed.** All conclusions in these four documents are derived by reading the specified statements.

## 5. What was found

**Verdict: NOT APPROVED.**

The blocking defect is RF-01. B0.8.6 asserts that the legacy marker is cleared only when the written values supersede the legacy write, and that the guard trigger enforces this. The specification does the opposite: `RUCHI_PHASE_B0_8_2_REVISED_DATABASE_DESIGN.md` §6.4 step 3 sets `food_preferences_legacy_written_at = null` unconditionally inside the mirror `UPDATE`, and the §8.1 trigger `return new` whenever `ruchi.legacy_mirror_write = '1'` — the exact window in which that `UPDATE` runs. The "trigger re-sets the marker" statement in the remediation is mechanically false. Enforcement reduces to a client UI rule that offers legacy values as the starting draft. A commit that omits a legacy allergy therefore clears the marker, overwrites `extras.allergies`, destroys the legacy value irrecoverably, and makes the account eligible for preference-based notification claiming. V-12 and P2 are consequently PARTIALLY RESOLVED, not resolved.

The MEDIUM findings are correctable text: OUTBOX §6's absolute "cannot occur on IndexedDB" claim (RF-02), the unsatisfiable HC6 row (RF-03), and the unsatisfiable "Hash corrected" gate against B0.8.4's 63-character §5.6 value with no designated amendment target (RF-04).

The eight LOW findings are consistency and completeness defects: the adoption §1 sentence naming the wrong operation (RF-05), "thirteen" decisions against eleven enumerated (RF-06), colliding BR1–BR9 identifiers (RF-07), a missing `schemaVersion` in the outbox record (RF-08), F-17's unsupported closure citation (RF-09), unspecified duplicate-allergen and NULL-status hash inputs (RF-10), no coverage of the ack/remaining-edit crash window (RF-11), and the `authored` revert rule plus A1 coalescing ambiguity (RF-12).

**What held up.** P1's rejection of the nonce CAS is correct and better reasoned than the mechanism it replaced. P3's rule set is adequate. P4's algorithm and serialisation are sound. The adoption state machine, the outbox model (for duplication, not resurrection), the conflict contract and the `p_expected_revision >= 1` convention all survive independent re-derivation. F-01, F-02, F-07, F-10 and F-18 were verified by locating the correcting text and failing to construct a counterexample; F-07's change of standing is justified and is the sole reason the B0.8.6 tally improves on B0.8.5. The F-01…F-18 counts reconcile at 17 resolved in design / 1 partial / 0 unresolved.

## 6. Limitations of this phase

| ID | Limitation |
|---|---|
| L1 | The B0.8.0 baseline was not read in full; original defect wording is accepted as characterised by B0.8.1 and is not reproduced where it was not re-read. |
| L2 | Eleven of the eighteen F-findings are recorded as **carried forward**, not independently re-derived. F-03 (CRITICAL) is the largest such gap. |
| L3 | No PostgreSQL, Supabase project or browser was used or was permitted. All SQL conclusions are static readings of the specified statements. RF-01 depends only on control flow, so it is not sensitive to this limitation; other findings may be. |
| L4 | No application code exists (B0.9 unstarted), so client-side claims are assessed as specifications only. |
| L5 | Negative controls LR2, LR3 and row HC7 were reviewed without raising an independent finding, but their exact assertions are not reproduced; they are reported as reviewed-not-re-derived. |
| L6 | V-04 (NOT RESOLVED at B0.8.5), V-10 and V-11 are recorded **UNVERIFIED**: the evidence needed to close them was not available in this phase. They are not assumed closed. |
| L7 | The eleven decision titles in B0.8.5 §4 are not reproduced in the gate document; the decisions are classified by subject. Exact wording was not retained at a fidelity that would justify restating it. |

## 7. Required next action

**B0.8.8 — documentation remediation** of gate conditions G-1…G-7 and advisory A-1…A-10 in `RUCHI_PHASE_B0_8_7_IMPLEMENTATION_GATE.md` §2, followed by **B0.8.9 — independent re-review** of that remediation. B0.9 implementation must not begin until G-1 is closed and independently verified.

## 8. Statement

This phase reviewed, did not modify, the work of a previous phase. Its verdict is negative on one point of substance and positive on the underlying architecture. Nothing in this report should be read as certifying any runtime behaviour: no code exists, no test was run, and no database was contacted.

**Phase B0.8.7 is closed. Verdict: NOT APPROVED. B0.9 is not authorised.**

