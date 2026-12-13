# RUCHI — Phase B0.8.3 Closure Report

## Independent Verification of the B0.8.2 Remediation

Date: 2026-11-15<br>
Phase: B0.8.3<br>
Mode: read-only verification<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`

---

## 1. Outcome

The B0.8.2 remediation was verified finding by finding against the B0.8.1 register.

**Result: NOT APPROVED.**

Of the 18 original findings: **14 RESOLVED IN DESIGN**, **4 PARTIALLY RESOLVED** (F-03, F-04, F-07, F-09), **0 NOT RESOLVED**, **0 ACCEPTED RISK**.

Three defects in the corrections themselves block implementation:

| ID | Severity | Defect |
|---|---|---|
| V-01 | CRITICAL | `preference_exists` adopts and discards a dirty guest draft, contradicting B0.8's own C31 criterion |
| V-02 | HIGH | The conflict payload returns `conflictBlocked: true` with `conflictBlockedAt: null`, violating the table `CHECK`, the API serialisation rule and the client validator |
| V-03 | HIGH | `use_server` resolution clears the legacy-write marker, discarding an allergy entered on an old client and resuming notifications |

Five further risks were recorded (V-04…V-08), and the accepted-risk accounting from B0.8.2 was corrected.

No implementation, migration, SQL, database change or application edit was made. No test was executed.

---

## 2. Deliverables

| # | Document | Content |
|---|---|---|
| 1 | `RUCHI_PHASE_B0_8_3_INDEPENDENT_REVIEW.md` | Mandate, adversarial method, what held up, the three blocking defects with evidence, partial resolutions, design risks, reporting discrepancy, limitations |
| 2 | `RUCHI_PHASE_B0_8_3_FINDINGS_VERIFICATION.md` | All 18 findings verified individually against their contracts, plus 8 findings raised by this phase |
| 3 | `RUCHI_PHASE_B0_8_3_IMPLEMENTATION_GATE.md` | Blocking corrections, conditions, three category lists, accepted-risk accounting, path to approval, verdict |
| 4 | `RUCHI_PHASE_B0_8_3_CLOSURE_REPORT.md` | This document |

---

## 3. How each blocker was established

### V-01 — dirty guest draft discarded (CRITICAL)

The evidence is a direct contradiction between two acceptance criteria:

- B0.8 test matrix line 238: `| C31 | guest → created, server rev 4 | conflict, no overwrite |`
- B0.8.2 test matrix line 315: `| C36 | guest → created, server rev 4 | preference_exists, adopt, no guard |`

and a client mapping that says, for `preference_exists`, "adopt `current`, discard the empty-base draft, **no** conflict UI" (API §3.3, §7.4). "Empty-base" means base revision 0, which is exactly the state a guest adoption creates before its first send — with real edits in the draft.

### V-02 — self-invalidating conflict payload (HIGH)

`REVISED_DATABASE_DESIGN.md` §6.4 instructs the builder to construct `current` from `v_current` — the `%rowtype` copy read *before* the guard update — while overriding `conflictBlocked` to true. `v_current.conflict_blocked_at` is therefore `null`, so the payload is `true` + `null`. Three rules forbid that state: the table `CHECK` (§3.2), API serialisation rule 5 (§4.2), validator case U45.

### V-03 — legacy marker cleared by resolution (HIGH)

`REVISED_DATABASE_DESIGN.md` §7 line 664 states `use_server` "Clears the guard", and §6.4 step 3 sets `food_preferences_legacy_written_at = null` on every commit. Combined, a resolution against a row with a pending legacy write discards that write and makes the account eligible again — the F-03 scenario reached through a new path.

All three were established from the documents' text. None required execution.

---

## 4. What this phase verified positively

Recorded so the review is not read as purely negative.

- The null-revision bypass is genuinely closed: rejected before the read, and the comparison uses `IS DISTINCT FROM`.
- Creation, update, stale, missing-row and overflow cases all have distinct, documented outcomes, and the revision is never client-supplied.
- The claim revalidates array shape, element type, status/array invariant, per-id registry membership, confirmation state, conflict state, diet and revision **in one transaction**, before the ledger insert.
- Rejections write no ledger row, so suppression is recoverable rather than sticky.
- The legacy-write trigger fires for every writer, compares the food keys inside `extras`, and overwrites a client-supplied `NULL`.
- Conflict resolution shares the commit core, is revision-checked, idempotent, and preserves generation on `use_server`.
- The outbox left the rewritten blob; per-mutation records with atomic IDB transactions genuinely fix the clobber class of bug on the primary path.
- Serialisation, hash algorithm, fingerprint canonicalisation, dedup-key validation, backfill counting, quota behaviour, suppression counters and the type/diagram consistency are all specified concretely, with tests.
- Registry versioning exists with a stamped row and an operator flag; the safety property holds through membership checking even without automatic materiality.

---

## 5. Repository verification

| Check | Result |
|---|---|
| Branch unchanged | `main` |
| HEAD unchanged | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| Source code modified by this phase | No |
| Existing SQL migration modified | No |
| SQL migration created | No |
| SQL executed | No |
| Supabase / RLS / auth changed | No |
| Dependencies installed | No |
| Docker started | No |
| Existing B0.8 documents modified | No |
| Existing B0.8.1 documents modified | No |
| Existing B0.8.2 documents modified | No |
| New documents created by this phase | Exactly 4 |
| Commit / push / reset / stash / clean / rebase / deploy | None |
| Pre-existing dirty worktree | Preserved |
| `git diff --check` | Run; result recorded in the phase summary |
| Trailing whitespace in new documents | Checked; none |
| Tests executed | **None** |

---

## 6. Findings raised by this phase

| ID | Severity | Status | One-line |
|---|---|---|---|
| V-01 | CRITICAL | NOT RESOLVED | guest draft discarded on `preference_exists` |
| V-02 | HIGH | NOT RESOLVED | conflict payload `true` + `null` |
| V-03 | HIGH | NOT RESOLVED | `use_server` clears the legacy marker |
| V-04 | MEDIUM | NOT RESOLVED (bounded) | localStorage fallback lacks CAS |
| V-05 | MEDIUM | ACCEPTED RISK | only-unknown allergens ⇒ permanent ineligibility |
| V-06 | LOW | ACCEPTED RISK | `|` joining with unconstrained id charset |
| V-07 | LOW | ACCEPTED RISK | audit proves counts, not classification |
| V-08 | LOW | ACCEPTED RISK | `revision < 1` enforced transitively |

The B0.8.2 accounting (`Accepted risk: 0`) was corrected to count all three populations separately: 18 original findings (14/4/0/0), 3 remediation-introduced findings (0/0/0/3), 8 findings from this phase (0/5/3/0).

---

## 7. What remains unproven

1. No SQL was executed; the schema, trigger, claim and RPCs are unexecuted sketches.
2. No test was run; the ~180 specified ids are a plan.
3. No live Supabase was available, so RLS, PostgREST-triggered behaviour and CAS under load are UNVERIFIED.
4. No browser was driven; storage and locking behaviour is assessed from documented semantics.
5. The B0.8.2 documents and this review share an author, which is a structural weakness of the review itself. A second reviewer should independently re-derive V-01, V-02 and V-03.

---

## 8. Stop condition

This phase stops here.

- No source, migration, database, RLS, authentication or configuration change was made.
- No existing document was edited.
- No implementation was started.
- B0.9 has not begun.

**Architecture remediation is not implementation approval.** The B0.8.2 remediation is close to implementable but fails verification on three localised defects. Correct V-01, V-02 and V-03 in the documents, add the three combination tests that would have caught them, and re-verify before authoring migration 0008 or any client code.
