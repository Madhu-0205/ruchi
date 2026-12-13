# RUCHI — Phase B0.8.6 Closure Report

## Remediation of the Four Mandatory Pre-Implementation Conditions and the Four B0.8.5 Findings

Date: 2026-11-15<br>
Phase: B0.8.6<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`<br>
Mode: documentation-only<br>
No SQL executed. No migration authored. No source modified. No test executed.

---

## 1. Outcome

The four mandatory pre-implementation conditions from B0.8.5 and the four B0.8.5 findings were remediated in design.

- **P1 (V-04):** the non-atomic localStorage nonce "CAS" is rejected and replaced. IndexedDB is the only outbox store; no localStorage outbox; Web Locks for collision reduction; BroadcastChannel for notification only; re-read from IndexedDB before send; `storage_unavailable` on IDB absence; no silent fallback.
- **P2 (V-09):** adoption of a `legacy`-class account defers, never creates; creation from a guest draft requires account state `missing`; unknown IDs in the guest draft are preserved but do not accelerate creation; account switching does not transfer the guest draft.
- **P3 (V-10):** applying a `committed`/`resolved` document equal to the draft sets `authored = false`, `origin = "server"`, `authoredAt = null`; a differing document leaves `authored = true` and enqueues a new mutation.
- **P4 (V-11):** the hash specification is consolidated; every normative `contentHash` example must be 64 lower-case hex; illustrative values are labelled illustrative.
- **V-12:** reconciliation with a marker but no row is defined: read returns `legacy_change_pending` with no authoritative document; the first confirming commit (creation) clears the marker via the mirror write only if the written values supersede the legacy write; `reconcile_legacy_food_preferences` with no row returns `no_current_document` (or `legacy_no_current_document`) without creating a row or clearing the marker.

The prior B0.8.4 correction for V-04 (the nonce CAS) is explicitly rejected and not carried forward.

Seven documents were created. The existing B0.8.2–B0.8.5 documents are preserved as historical records.

---

## 2. Deliverables

| # | Document | Content |
|---|---|---|
| 1 | `RUCHI_PHASE_B0_8_6_FINAL_CONDITION_REMEDIATION.md` | Original vs corrected design, state transition, failure cases, acceptance criteria, regression tests, residual limitations for P1–P4 and V-09–V-12; cross-document consistency table |
| 2 | `RUCHI_PHASE_B0_8_6_OUTBOX_AND_DEGRADED_MODE.md` | Authoritative IndexedDB outbox, record shape, object store layout, sending algorithm, coordination roles, degraded mode, crash/quota/account-switch behaviour, regression tests |
| 3 | `RUCHI_PHASE_B0_8_6_ADOPTION_AND_AUTHORED_LIFECYCLE.md` | Corrected adoption (case E deferral, unknown-ID handling, account-switch isolation) and authored lifecycle (rule 5 correction, timeline, edge cases), regression tests |
| 4 | `RUCHI_PHASE_B0_8_6_HASH_AND_RECONCILIATION_CORRECTIONS.md` | Hash specification and example correction; no-row reconciliation recovery path (Path A and Path B), regression tests |
| 5 | `RUCHI_PHASE_B0_8_6_UPDATED_TEST_MATRIX.md` | Updated regression matrix: BR1–BR18, AR1–AR14, LR1–LR20, HC1–HC9, NR1–NR8; updated B0.8.2 rows C13, C14, M3, M6, C36, U66; acceptance gates |
| 6 | `RUCHI_PHASE_B0_8_6_FINDINGS_DISPOSITION.md` | Disposition of P1–P4 and V-09–V-12 with traceability; rejected prior nonce correction; open operational/product decisions listed |
| 7 | `RUCHI_PHASE_B0_8_6_CLOSURE_REPORT.md` | This document |

---

## 3. Disposition summary

| ID | Disposition | Where |
|---|---|---|
| P1 | RESOLVED IN DESIGN (prior nonce correction REJECTED) | B0.8.6 Remediation §1; B0.8.6 Outbox |
| V-04 (same defect as P1) | RESOLVED IN DESIGN via P1 replacement | B0.8.6 Outbox |
| P2 | RESOLVED IN DESIGN | B0.8.6 Remediation §2; B0.8.6 Adoption §3 |
| V-09 | RESOLVED IN DESIGN | B0.8.6 Remediation §2; B0.8.6 Adoption §3, §5, §6 |
| P3 | RESOLVED IN DESIGN | B0.8.6 Remediation §3; B0.8.6 Adoption §2.2, §10 |
| V-10 | RESOLVED IN DESIGN | B0.8.6 Remediation §3; B0.8.6 Adoption §2.2, §10 |
| P4 | RESOLVED IN DESIGN | B0.8.6 Remediation §4; B0.8.6 Hash §1, §2 |
| V-11 | RESOLVED IN DESIGN | B0.8.6 Remediation §4; B0.8.6 Hash §1, §2 |
| V-12 | RESOLVED IN DESIGN | B0.8.6 Remediation §5; B0.8.6 Hash §3 |

All four conditions and all four findings are resolved in design, with acceptance criteria and regression tests specified. No condition is left as "only a suggestion."

---

## 4. Repository verification

| Check | Result |
|---|---|
| Branch | `main` (unchanged) |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` (unchanged) |
| Source files modified | None |
| SQL migrations modified | None |
| SQL migrations created | None |
| SQL executed | None |
| Supabase / RLS / authentication changed | None |
| Dependencies installed | None |
| Docker started | None |
| Environment variables changed | None |
| Existing B0.8–B0.8.5 documents modified | None |
| New documents created | 7 (listed in §2) |
| Commit / push / reset / stash / clean / rebase / deploy | None |
| Dirty worktree | Preserved |

`git diff --check` is run as part of the final verification step below.

---

## 5. Verification checklist

- [ ] Seven documents exist in `audit-work/` with the exact names in §2.
- [ ] `git diff --check` passes on the worktree.
- [ ] Branch is `main` and HEAD is `9bb67bd0226d3d258589e26681e07a724ae04eb1`.
- [ ] No source file in `src/` or `supabase/` was modified or created.
- [ ] No B0.8–B0.8.5 document was modified.
- [ ] No commit, push, reset, stash, clean, rebase, or deploy was performed.
- [ ] Each condition P1–P4 has a specified corrected design, acceptance criteria, and regression tests.
- [ ] Each finding V-09–V-12 has a specified corrected design, acceptance criteria, and regression tests.
- [ ] The rejected prior nonce correction is explicitly identified and not carried forward.
- [ ] The thirteen open operational/product decisions are listed as still open.

---

## 6. Remaining design risks

| Risk | Residual | Accepted by |
|---|---|---|
| IndexedDB unavailable | `storage_unavailable`; no outbox durability; memory-only is explicit and warned | Documented limitation |
| Two tabs both send without Web Locks | Server serialises; loser gets conflict; duplicate mutation id returns stored response | Bounded, stated |
| Draft regression across tabs (display-only) | N-01 accepted; queued payloads immutable | Accepted (N-01) |
| Old client changes an allergy | Detected and suppressed; not prevented until stage 9 | Documented limitation |
| Unknown allergen | Permanent suppression until resolved (if D-V05 = a) | Product decision (open) |
| Registry rename | Mass suppression until re-confirm; no tooling | Operational decision (open) |
| Push delivered after a preference change | Cannot be recalled | Documented limitation |
| Marker with no row, user confirms values omitting legacy | V-09 failure mode; corrected by requiring legacy values in draft | Corrected, with residual if implementation allows omission |
| `authoredAt` diagnostic omitted | Rule still holds via `authored`/`origin` | Non-blocking |
| Illustrative hash value confused with real digest | Labelled illustrative; validator accepts any 64-hex | Non-blocking |

---

## 7. Remaining operational decisions

Same list as B0.8.2/B0.8.5: O1, O2, O3, O4, S1, A1, C1, C2, C4, N-03, D-V05. These are not design defects and are not resolved by B0.8.6.

Recommendation unchanged from B0.8.5 gate: D-V05 = option (a) for B0.9, with (b) as a separately reviewed product change once registry coverage is known. Do not weaken the allergy gate inside this phase.

---

## 8. What still requires independent review

1. **P1 selection** — confirm that IndexedDB-only outbox, with no localStorage outbox, matches the project's actual storage capabilities and the rollout's stage 6 commitment. The rejected nonce correction must not be revived.
2. **P2 deferral logic** — confirm that case E deferral is the intended product behaviour and that the deferred UI copy is acceptable.
3. **P3 authored-reset rule** — confirm that deep equality of diet, allergies, review, schemaVersion, confirm is the intended trigger, and that `authoredAt` is acceptable as diagnostic-only.
4. **P4 illustrative values** — confirm that the contract's "illustrative" labelling is sufficient for the team and that no example is expected to be a real digest.
5. **V-12 no-row recovery path** — confirm whether the team prefers Path A (creation clears marker) or Path B (reconciliation returns `no_current_document`), and that the mirror-clear-in-creation is acceptable given the "values must supersede" constraint.
6. **Thirteen operational/product decisions** — these are not resolved by B0.8.6; each needs an owner's decision before its named stage.

---

## 9. Limitations

1. No SQL executed; every function, trigger, constraint, and outcome discussed is referenced from B0.8.2–B0.8.4 and is specified, not executed.
2. No test executed; the matrices are specifications.
3. No live Supabase; RLS, trigger-through-PostgREST, CAS under load, and the no-row reconciliation path are UNVERIFIED.
4. No browser; storage, locking, and multi-tab behaviour are assessed from documented semantics.
5. Same-author risk: the corrections and this closure share an author. The rejected nonce correction and the P2/P3/V-12 corrected designs should be independently re-derived before sign-off.
6. UI composition is specified behaviourally, not visually.

Final condition remediation is documentation-only and is not implementation approval.

---

## 10. Original finding traceability

All 18 original B0.8.1 findings retain their identity, their earlier report references and their status. B0.8.6 changes the standing of exactly two:

| Change | Finding | Why |
|---|---|---|
| PARTIAL → **RESOLVED IN DESIGN** | F-07 (outbox clobbered by a stale tab) | Its residual was the localStorage fallback. B0.8.6 removes the fallback rather than repairing it (P1), so the partial no longer exists. |
| RESOLVED → **reinforced** | F-03, F-04, F-08, F-12, F-15, F-17 | Each is strengthened, not re-opened: F-03 by V-12, F-04 and F-08 by P4, F-12 by P1, F-15 by P3, F-17 by P2/V-09. |

F-09 remains **PARTIALLY RESOLVED**: registry materiality is operator-driven and no B0.8.6 deliverable addresses it.

Corrected counts for the original population: **17 resolved in design, 1 partial (F-09), 0 not resolved, 0 accepted risk.** B0.8.5 reported 16 and 2; the difference is F-07 and is explained above. The per-finding table with references is in `RUCHI_PHASE_B0_8_6_FINDINGS_DISPOSITION.md` §10.

The V-series and B0.8.2-introduced populations are unchanged in count: V-04 is now RESOLVED IN DESIGN via the P1 replacement, V-05 remains ACCEPTED (product decision), N-01 and N-03 remain ACCEPTED RISK, N-02 remains resolved via V-01.

---

## 11. Cross-document consistency

P1–P4 and V-09–V-12 are each specified authoritatively in exactly one document and applied or referenced elsewhere; no item is specified twice with differing content. The coverage matrix is in `RUCHI_PHASE_B0_8_6_FINDINGS_DISPOSITION.md` §11.

| Item | Authoritative document | Section |
|---|---|---|
| P1 / V-04 | `OUTBOX_AND_DEGRADED_MODE` | §1 (rejection and replacement), §4 (sending), §6 (acknowledgement), §9 (degraded mode) |
| P2 / V-09 | `ADOPTION_AND_AUTHORED_LIFECYCLE` | §3.3 (case E), §3.4 (deferred states), §5 (unknown IDs), §6 (isolation) |
| P3 / V-10 | `ADOPTION_AND_AUTHORED_LIFECYCLE` | §2.2 rule 5, §10 (timeline, edge cases) |
| P4 / V-11 | `HASH_AND_RECONCILIATION_CORRECTIONS` | §1 (specification), §2 (example) |
| V-12 | `HASH_AND_RECONCILIATION_CORRECTIONS` | §3 (recovery path), §3.6 (values must supersede) |

`FINAL_CONDITION_REMEDIATION` states all five in summary form and is the entry point; it is not a second authority. `UPDATED_TEST_MATRIX` §9 maps each to the tests that would fail without it, including three negative controls that catch over-correction.

---

## 12. Statement required by the brief

The four conditions (P1–P4) and the four findings (V-04, V-09, V-10, V-11, V-12) are remediated in design only. No SQL was executed, no migration was authored, no test was run, and no browser, database or live Supabase project was used. Nothing in this phase demonstrates that any behaviour works.

The gate for B0.8.6 is conditional and remains so until the migration exists and its tests have actually run at the stages the gate names.

Final condition remediation is not implementation approval.
