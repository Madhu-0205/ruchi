# RUCHI — Phase B0.8.4 Closure Report

## Targeted Correction of the Three B0.8.3 Blocking Defects

Date: 2026-11-15<br>
Phase: B0.8.4<br>
Mode: documentation-only<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`

---

## 1. Outcome

The three implementation-blocking defects from B0.8.3 are corrected in design:

| Defect | Correction | Where |
|---|---|---|
| V-01 — guest draft discarded on `preference_exists` | Draft authorship marker plus an adoption conflict; `expected 0` is no longer the adoption discriminator | `DEFECT_CORRECTIONS.md` §2, `ADOPTION_AND_RECONCILIATION_DESIGN.md` §3–§4 |
| V-02 — conflict payload `true` + `null` | One serializer, one `UPDATE ... RETURNING` snapshot, no post-hoc overrides | `CONFLICT_RESPONSE_CONTRACT.md` §2–§5 |
| V-03 — `use_server` cleared the legacy marker | Ordinary commits never clear it; a token-checked reconciliation is the only clearing path | `DEFECT_CORRECTIONS.md` §4, `ADOPTION_AND_RECONCILIATION_DESIGN.md` §5 |

The seven B0.8.3 design risks are dispositioned: four corrected, one corrected by dependency, two accepted with explicit bounds.

No implementation, migration, SQL, database, RLS, dependency or configuration change was made. No test was executed.

---

## 2. Deliverables

| # | Document | Content |
|---|---|---|
| 1 | `RUCHI_PHASE_B0_8_4_DEFECT_CORRECTIONS.md` | The three defects, the corrected rules, new contracts, cross-path invariant review |
| 2 | `RUCHI_PHASE_B0_8_4_ADOPTION_AND_RECONCILIATION_DESIGN.md` | Draft authorship, adoption state machine, eight required adoption behaviours, reconciliation operation and its seven behaviours |
| 3 | `RUCHI_PHASE_B0_8_4_CONFLICT_RESPONSE_CONTRACT.md` | Serializer, guard-write semantics, six normative payload examples, client loop prevention |
| 4 | `RUCHI_PHASE_B0_8_4_REGRESSION_TEST_MATRIX.md` | 107 specified tests across U, A, D, X, S, N, C, R, I |
| 5 | `RUCHI_PHASE_B0_8_4_RISK_DISPOSITION.md` | Seven risks with disposition and acceptance criteria |
| 6 | `RUCHI_PHASE_B0_8_4_CLOSURE_REPORT.md` | This document |

---

## 3. What specifically changed

### V-01

- The draft gained `authored: boolean` and `origin`, set by user edit paths and never inferred from array length or base revision.
- Empty means `authored = false`. Nothing else.
- Adoption reads the account **before** any send, then branches: empty + row → adopt; authored + no row → create; authored + row → **adoption conflict panel** with three choices and no default.
- `preference_exists` remains a guard-free safety net, no longer the discriminator.
- The guest partition is released only after an acknowledged outcome or an explicit "keep account".

### V-02

- `food_preference_snapshot(row)` is the only serializer; 14 fixed keys.
- The conflict path uses `UPDATE ... RETURNING *` and builds from the returned row.
- `conflict_blocked_at = coalesce(conflict_blocked_at, now())` preserves first detection, so repeated stale attempts are idempotent in effect.
- The receipt stores the identical JSON.
- Malformed responses terminate after three retries.

### V-03

- The commit core no longer clears `food_preferences_legacy_written_at`.
- `use_server` is rejected with `legacy_review_required` while a marker is pending.
- `use_local` is rejected without the reviewed token.
- `reconcile_legacy_food_preferences(mutation, expected_revision, legacy_written_at, diet, allergies, confirm)` is the only clearer, with a token compare in the same transaction as the new revision and the marker clear.
- A marker that moves mid-flight yields `legacy_changed_since_review`.

---

## 4. Cross-path invariant

Verified by inspection across twelve paths (create, commit, conflict, `use_server`, `use_local`, three adoption branches, reconciliation, trigger, backfill, claim):

> No preference update, conflict resolution, guest adoption or legacy reconciliation discards user-authored allergy information, bypasses the authoritative revision check, or clears an unresolved legacy safety marker.

Two deliberate exceptions are stated rather than hidden:

1. "Keep account settings" discards a guest draft — after an explicit, separate confirmation, which is the user's decision, not the system's.
2. An ordinary commit is allowed while a legacy marker is pending, but it does not clear the marker, so eligibility is not restored.

---

## 5. Repository verification

| Check | Result |
|---|---|
| Branch unchanged | `main` |
| HEAD unchanged | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| Source modified | No |
| Existing migration modified | No |
| Migration file created | No |
| SQL executed | No |
| Supabase / RLS / auth changed | No |
| Dependencies / Docker / env | No |
| B0.8, B0.8.1, B0.8.2, B0.8.3 documents modified | No |
| New documents created | Exactly 6 |
| Commit / push / reset / stash / clean / rebase / deploy | None |
| Dirty worktree | Preserved |
| `git diff --check` | Run; result in the phase summary |
| Trailing whitespace in new documents | Checked; none |
| Tests executed | **None** |

---

## 6. Unresolved risks and limitations

| Item | Status |
|---|---|
| V-04 localStorage nonce CAS | specified, not implemented or tested |
| V-05 unknown-only ineligibility | **needs a product decision**; design recommends accepting suppression for B0.9 |
| V-06 charset constraint | specified; requires a migration step and a client-side validator |
| V-07 per-class audit comparison | specified; not implemented |
| V-08 explicit revision predicate | specified; one added line in the claim |
| N-01 draft regression | accepted with a stated bound |
| N-02 | closed via V-01 |

Further limitations:

1. No SQL was executed; the reconciliation function, the snapshot helper and the guard update are unexecuted sketches.
2. No test was run; the 107 specified tests are a plan.
3. No live Supabase or browser was used; concurrency and storage behaviour are reasoned from documented semantics.
4. The correction and this closure share an author; the fixes were derived by attacking the previous contracts, but a second reviewer should re-derive V-01/V-02/V-03 behaviour independently.
5. The adoption panel's visual composition is specified behaviourally, not designed.

---

## 7. What remains before implementation

1. Independent verification of these six documents (B0.8.5), specifically re-testing the three corrections and the cross-path invariant.
2. The V-05 product decision.
3. The eleven operational decisions from B0.8.2, still open.
4. Then: migration authoring, then client implementation in rollout order.

---

## 8. Stop condition

This phase stops here.

- No source, migration, database, RLS, authentication or configuration change was made.
- No existing document was edited.
- B0.9 has not started.

**Architecture defect correction is not implementation approval.** The three blocking defects are corrected in design and the seven risks are dispositioned, but nothing here has been executed or independently verified.

Wait for independent review before authoring migration 0008 or writing client code.
