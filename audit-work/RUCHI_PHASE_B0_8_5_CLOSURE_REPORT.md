# RUCHI — Phase B0.8.5 Closure Report

## Final Independent Review of the Food-Preference Architecture

Date: 2026-11-15<br>
Phase: B0.8.5<br>
Mode: read-only final review<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`

---

## 1. Outcome

The complete architecture was reviewed across five phases of documents (B0.8, B0.8.1, B0.8.2, B0.8.3, B0.8.4) and re-derived rather than summarised.

**Verdict: APPROVED WITH CONDITIONS.**

The three B0.8.3 blockers are genuinely closed:

- **V-01** — authorship classification plus an adoption conflict; no default discard; the guest partition is retained until acknowledgement.
- **V-02** — one serializer over `UPDATE ... RETURNING *`; the guard pair cannot contradict; the receipt stores the identical payload.
- **V-03** — the marker is cleared only by a token-checked reconciliation whose clear is atomic with the new revision; `use_server` is rejected while it is pending.

One B0.8.4 correction fails: the `localStorage` nonce "compare-and-set" is not atomic. Two tabs both conclude they won, and an acked record can be resurrected undetected. The consequence is bounded (a duplicate send absorbed by the server's receipt), but the guarantee is false and would be implemented as written.

Four findings were raised by this phase: V-04 (NOT RESOLVED), V-09 (adoption into a `legacy` account can create a row that omits account data), V-10 (`authored` never reset after a commit) and V-12 (reconciliation with no row undefined), plus V-11 (a 63-character hash example in a normative payload).

No source, migration, SQL, database, RLS, configuration or existing document was modified. No test was executed.

---

## 2. Deliverables

| # | Document | Content |
|---|---|---|
| 1 | `RUCHI_PHASE_B0_8_5_FINAL_INDEPENDENT_REVIEW.md` | Re-derivation of V-01/V-02/V-03, the V-04 interleaving proof, cross-path consistency, 14 end-to-end scenarios, limitations |
| 2 | `RUCHI_PHASE_B0_8_5_FINAL_FINDINGS_REGISTER.md` | Consolidated status of all findings across B0.8.1–B0.8.5, with the four new findings |
| 3 | `RUCHI_PHASE_B0_8_5_IMPLEMENTATION_GATE.md` | Four pre-implementation conditions, six stage conditions, eleven operational decisions with owners, staged approval, verdict |
| 4 | `RUCHI_PHASE_B0_8_5_CLOSURE_REPORT.md` | This document |

---

## 3. The V-04 proof, in brief

Two tabs, one record:

1. A reads `{nonce: A}`.
2. B reads `{nonce: A}`.
3. A writes `{nonce: B}`.
4. A re-reads, sees `B`, concludes it won.
5. B writes `{nonce: C}` — unconditionally, because `localStorage` has no conditional write.
6. B re-reads, sees `C`, concludes it won.

A's write is gone and nothing detects it. The nonce only catches a competing write that lands **between** one's own write and one's own re-read — a microsecond window. It is a detection heuristic, not compare-and-set, and no primitive in `localStorage` can turn it into one.

The same mechanism revives an acknowledged record: A acks and never looks again; B's stale write restores `queued`; the mutation is re-sent.

This is why the gate treats it as a pre-implementation condition rather than a bounded risk to note: an engineer following the document would build it and trust it.

---

## 4. What the review changed

| Phase verdict | B0.8.3 | B0.8.5 |
|---|---|---|
| Blocking defects | 3 (V-01, V-02, V-03) | 0 |
| Unresolved bounded risks | 1 (V-04) | 1 (V-04) |
| New low/medium gaps | 0 | 4 (V-09 … V-12) |
| Original findings resolved | 14 of 18 | 16 of 18 |
| Original findings partial | 4 | 2 (F-07 fallback, F-09 materiality) |

The trajectory is convergence: each phase's blockers were closed, and what remains is smaller and more local each time.

---

## 5. Repository verification

| Check | Result |
|---|---|
| Branch unchanged | `main` |
| HEAD unchanged | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| Source modified | No |
| Existing migration modified or created | No |
| SQL executed | No |
| Supabase / RLS / auth changed | No |
| Dependencies / Docker / env | No |
| B0.8, B0.8.1, B0.8.2, B0.8.3, B0.8.4 documents modified | No |
| New documents created | Exactly 4 |
| Commit / push / reset / stash / clean / rebase / deploy | None |
| Dirty worktree | Preserved |
| `git diff --check` | Run; result in the phase summary |
| Trailing whitespace in new documents | Checked; none |
| Tests executed | **None** |

---

## 6. What is still not proven

1. **No SQL executed.** Schema, trigger, claim, `commit_food_preferences`, `resolve_food_preference_conflict` and `reconcile_legacy_food_preferences` are unexecuted sketches. `RETURNING *` semantics, `coalesce` behaviour on the guard and the token-predicated update are reasoned, not observed.
2. **No test run.** The matrices specify roughly 300 assertions across eight categories; none has executed.
3. **No live Supabase.** RLS isolation, trigger behaviour through PostgREST, and CAS under real concurrency are UNVERIFIED.
4. **No browser.** IndexedDB transactions, Web Locks, lease behaviour and the `localStorage` fallback are assessed from documentation. The V-04 interleaving is an argument from the storage model, not an observed failure — though it requires only that two writes land inside one tab's write-then-read window, which the model permits.
5. **Same-author risk.** The B0.8.2–B0.8.4 corrections and this review share an author. The findings in §3 and §7 were found by attacking contracts, but an independent human reviewer should re-derive V-04, V-09 and V-10 before P1–P3 are signed off.
6. **Product and operations gaps.** D-V05 and the eleven operational decisions are unanswered; this phase does not invent approvals.

---

## 7. What remains before production

1. Apply P1–P4 (four localised document corrections).
2. Independent human sign-off on those four corrections and on the V-04 replacement mechanism.
3. Record D-V05 and O1–O4, S1, A1, C1, C2, C4, N-03.
4. Author migration 0008, run it against a throwaway Postgres, and satisfy the D/G matrices.
5. Implement in rollout order, stage by stage, with evidence at each gate — not on the strength of these documents.

---

## 8. Stop condition

This phase stops here.

- No source, migration, database, RLS, authentication or configuration change was made.
- No existing document was edited.
- B0.9 has not started.

**A documentation review is not proof of production readiness.** The architecture has converged to the point where controlled implementation can begin after four small corrections, but every guarantee in these documents is still an unexecuted claim until the migration and the tests exist.
