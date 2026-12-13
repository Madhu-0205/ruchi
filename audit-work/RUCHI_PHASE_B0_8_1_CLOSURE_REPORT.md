# RUCHI — Phase B0.8.1 Closure Report

## Independent Architecture Review & Implementation Readiness Audit

Date: 2026-11-15<br>
Phase: B0.8.1<br>
Mode: read-only review<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`

---

## 1. Outcome

The independent review of the eight Phase B0.8 documents is complete.

**Result: NOT APPROVED.**

The architecture is directionally sound — server-assigned revisions, compare-and-swap, an idempotent mutation ledger, an owner-scoped durable outbox, explicit conflict resolution and fail-closed notification eligibility are the correct choices — but the specification is not implementation-ready. Seven findings must be corrected in the documents before B0.9 may begin. Three are safety defects that would ship unsafe allergy notifications.

No implementation was performed. No SQL was executed. No database, dependency, configuration, migration or source file was changed. No test was run and none is claimed to have passed.

---

## 2. Documents produced

Only these four review documents were created by this phase:

| # | Document | Purpose |
|---|---|---|
| 1 | `audit-work/RUCHI_PHASE_B0_8_1_INDEPENDENT_REVIEW.md` | Full architecture, database, security and distributed-systems review; consistency matrix; pass/fail scenario assessment; limitations |
| 2 | `audit-work/RUCHI_PHASE_B0_8_1_FINDINGS_REGISTER.md` | 18 classified findings with document/section, evidence, scenario, consequence, correction and blocking status |
| 3 | `audit-work/RUCHI_PHASE_B0_8_1_IMPLEMENTATION_READINESS.md` | Readiness by area, blocking corrections, evidence status, approval conditions; verdict |
| 4 | `audit-work/RUCHI_PHASE_B0_8_1_CLOSURE_REPORT.md` | This document — scope, verification, limitations, stop condition |

No existing report was overwritten.

---

## 3. What was reviewed

### 3.1 Specification documents (all eight, read completely)

1. `RUCHI_PHASE_B0_8_IMPLEMENTATION_SPEC.md`
2. `RUCHI_PHASE_B0_8_DATABASE_MIGRATION_DESIGN.md`
3. `RUCHI_PHASE_B0_8_API_AND_OUTBOX_CONTRACT.md`
4. `RUCHI_PHASE_B0_8_CONFLICT_AND_RECOVERY_DESIGN.md`
5. `RUCHI_PHASE_B0_8_SECURITY_AND_NOTIFICATION_DESIGN.md`
6. `RUCHI_PHASE_B0_8_TEST_ACCEPTANCE_MATRIX.md`
7. `RUCHI_PHASE_B0_8_ROLLOUT_AND_ROLLBACK_PLAN.md`
8. `RUCHI_PHASE_B0_8_CLOSURE_REPORT.md`

The B0.8 closure report's claims were treated as claims, not evidence, and were checked against the other seven documents and the actual repository.

### 3.2 Source and schema inspected

**Database**

- `supabase/migrations/0001_ruchi_init.sql` — `profiles`, `extras`, client update RLS/grants, client-written timestamps
- `supabase/migrations/0006_notification_ledger.sql` — ledger dedup and service-role posture
- Remaining migrations `0002`–`0007` for schema evolution and function style
- `supabase/tests/local_emulation.sql`, `verify-0006.sh`, `verify-local.sh` — harness inspected, not run

**Application**

- `src/lib/types/index.ts`, `src/lib/food/allergens.ts`, `src/lib/food/recommendation-policy.ts`
- `src/lib/auth/supabase-data.ts` — `fetchProfile` ignores any generation marker; `upsertProfile` is a full-row upsert
- `src/lib/store/index.ts` — `setPrefs`, `scheduleProfilePush`, sign-in reconciliation
- `src/lib/store/persistence/envelope.ts`, `storage.ts`, `adoption.ts` — envelope revision guard; `writeEnvelope` writes the whole active partition
- `src/lib/notifications/pipeline.ts`, `opportunities.ts`, `ledger.ts` — current two-read path and ledger claim
- `src/app/api/notifications/run/route.ts`, `check-now/route.ts` — both call `processUser`
- `src/components/screens/ProfileScreen.tsx` — confirmation controls exist only for the unconfirmed state (lines 473–484); confirmed states render text only (lines 527–535)

---

## 4. Findings summary

| Severity | Count | IDs |
|---|---|---|
| CRITICAL | 3 | F-01, F-02, F-03 |
| HIGH | 4 | F-04, F-05, F-06, F-07 |
| MEDIUM | 7 | F-08 … F-14 |
| LOW | 4 | F-15 … F-18 |

### The three critical findings

1. **F-01 — Null expected revision bypasses the claim check.** `if v_pref.revision <> p_expected_preference_revision then` evaluates to `NULL` when the parameter is null, so the `IF` body is skipped and the claim proceeds. The notification-safety guarantee is not enforced by the function that is supposed to enforce it.
2. **F-02 — The claim does not revalidate allergen IDs or array shape.** The eligibility table forbids unknown IDs and status/array mismatches; the proposed function checks only status and generation. A registry change or a privileged malformed row can produce an unsafe allergy notification.
3. **F-03 — An old client can change a real allergy while the user stays notification-eligible.** The authority row is protected, but the user's change is invisible and the generation-2 row keeps claiming. The rollout plan lists the guard as an open decision rather than an enforced mechanic.

### The four high findings

4. **F-04** — Conflict `current` omits `createdAt`, `lastMutationId`, `conflictBlockedAt`, so it is not the `FoodPreferenceDocument` the API declares.
5. **F-05** — Generation-1 users have no promotion path or UI; they can be permanently and invisibly notification-ineligible.
6. **F-06** — “Use account” has no server operation to clear `conflict_blocked`, so resolution does not restore notifications.
7. **F-07** — The outbox lives inside the owner partition; a second tab's stale full-partition write can erase an in-flight mutation.

Full detail, evidence and required corrections are in the findings register.

---

## 5. Scenario assessment result

All 18 required scenarios were assessed. No scenario was tested; results are design inspection.

- **PASS (design):** 1, 2, 3, 4, 5, 6, 7, 10, 12, 16, 18
- **FAIL:** 8, 9, 11, 13
- **PARTIAL:** 14, 15, 17

The FAILs map directly to F-01, F-02, F-03 and F-07. No PASS is offered as executed evidence.

---

## 6. Repository verification

Verified at completion of the review:

| Check | Result |
|---|---|
| Branch is `main` | Yes |
| HEAD is `9bb67bd0226d3d258589e26681e07a724ae04eb1` | Yes |
| All eight B0.8 documents present and unmodified by this phase | Yes |
| Only the four requested review documents newly created | Yes |
| No application source file modified by this phase | Yes |
| No SQL migration created or modified by this phase | Yes |
| No executable SQL file created | Yes |
| No dependency installed, no Docker started | Yes |
| No environment or configuration change | Yes |
| No commit, push, rebase, reset, checkout, stash, clean or deploy | Yes |
| Pre-existing uncommitted changes preserved | Yes — the working tree was already extensively dirty before B0.8.1; nothing was reverted |
| `git diff --check` | Run without modifying files; reported in the review summary |

The working tree is dirty from prior phases. That condition predates this review and was preserved deliberately; `git status` was used for observation only.

---

## 7. Limitations

1. No live Supabase project or PostgreSQL instance was available. All database behavior is inspected design plus inferred SQL semantics.
2. The proposed SQL is a sketch. Its syntax and semantics were reviewed by reading, not execution.
3. No test was executed; the B0.8 test matrix is a plan.
4. No browser session was opened; local multi-tab behavior is inferred from `storage.ts`, not observed.
5. Backfill volume and duration are unknown; no production data distribution was available.
6. Push-provider delivery timing was not observed; the post-claim race is assessed from the documents only.

These limitations do not change the blocking findings: F-01 and F-02 follow from the SQL text itself, and F-03, F-04, F-05, F-06 and F-07 follow from contradictions between documents that are visible without execution.

---

## 8. Restrictions honoured

- No B0.8 document was edited.
- No application source or migration was edited.
- No SQL was executed and no database was changed.
- No dependency was installed and no Docker container was started.
- No commit, push, rebase, reset, checkout, stash, clean or deploy was performed.
- No B0.9 work was started.
- No finding was resolved by silently changing the design; every correction is stated as a recommendation for the document owners.

---

## 9. Stop condition

This phase stops here.

The four review documents exist. The verdict is **NOT APPROVED**. No fix has been implemented, no migration written, no database touched and B0.9 has not started.

The next action belongs to the document owners: correct F-01 through F-07 in the B0.8 documents, add the matching test rows, and request a re-review. Implementation should not begin before that re-review approves the corrected specification.
