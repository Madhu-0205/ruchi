# RUCHI — Phase B0.2 Closure Audit
## Notification Preference Failure Safety and Final B0 Closure

Date: 2026-11-14
Audited against: the Phase B0.2 brief (P0, P1 pipeline, P1 repository audit, P2 regression, deliverables, restrictions).
Implementation report: `audit-work/RUCHI_PHASE_B0_2_IMPLEMENTATION_REPORT.md`

Verdict: **PASS with documented limitations.** The notification preference-failure ambiguity is closed in code and tests; live Supabase/route integration remains unverified and is not counted as a pass.

---

## 1. Requirement-to-evidence matrix (P0)

| # | Requirement | Evidence | Verdict |
|---|---|---|---|
| 1 | Distinguish successful empty preferences from retrieval failure | `PreferenceRead<T>` in `pipeline.ts`; `fetchAllergies` returns `ok/[]` vs `unavailable/reason`; tests for both. | PASS |
| 2 | Represent retrieval state explicitly | `PreferenceFailureReason` + `PreferenceRead`; `ServerSignals.preferences` is required. | PASS |
| 3 | Suppress personalized recipe notifications on failure | `generateOpportunities` returns `[]` when `preferences.status !== "ok"`; `processUser` then returns `"skipped"` before ledger/delivery. Test `processUser` asserts adapter never called. | PASS |
| 4 | Never fall back to unfiltered recommendations | No builder runs on failure; readable-state builders re-check `evaluateRecipe`; `bestRecipeFor`/discover receive prefs. | PASS |
| 5 | Every opportunity path checks retrieval success | Central guard precedes `resume`, `explicit_followup`, `cook_again`, `contextual_meal`, `discover`, engine mapping and `personality`; tests cover all seven types. | PASS |
| 6 | Preserve correct ownership | `fetchAllergies`/`fetchDiet` use `.eq("id", userId)`; test asserts table/column/value; `check-now` derives uid from validated token. | PASS |
| 7 | Preserve diet and allergy policy behavior | `dietAllows`, `assessRecipeAllergens`, `evaluateRecipe` unchanged; existing diet/allergen tests pass. `fetchDiet` now returns a read result, but the policy gate is the same. | PASS |
| 8 | Do not silently change stored preferences | No write path touched; reads only; no migration. | PASS |

### Required test coverage

| Required test | Covering test | Verdict |
|---|---|---|
| Successful retrieval, no allergies | `returns ok with no allergies` | PASS |
| Successful retrieval, one allergy | `returns ok with one allergy` | PASS |
| Successful retrieval, multiple allergies | `returns ok with multiple allergies` | PASS |
| Missing profile | `treats a missing profile as unavailable, not empty`; diet equivalent | PASS |
| Missing allergy field | `treats a missing allergy field as a successful empty set` | PASS |
| Database error | `treats a database error as unavailable`; diet equivalent | PASS |
| Network error | `treats a network rejection as unavailable` | PASS |
| Malformed preference data | `rejects malformed allergy data instead of guessing` (4 shapes); diet malformed | PASS |
| Unknown allergen identifiers | `keeps unknown allergen identifiers but the policy ignores them` | PASS |
| Every notification opportunity type | `generateOpportunities — preference failure suppression` (7 types) + positive control | PASS |
| User changes preferences | `reads the current value after the user changes preferences` | PASS |

---

## 2. P1 — notification pipeline verification

| Entry point | Trace | Bypass? |
|---|---|---|
| `GET`/`POST /api/notifications/run` | `CRON_SECRET` → opted-in batch → `processUser` | No |
| `POST /api/notifications/check-now` | validated token → caller's row → `processUser` | No |
| `processUser` | history + diet read + allergy read → signals (`preferences` required) → `generateOpportunities` → winner → policy → copy → ledger → adapter | No |
| `generateOpportunities` | early return when unavailable; all builders gated; recipe picks use `evaluateRecipe` | No |
| `bestRecipeFor` / `discoverCategories` | receive diet + allergies; engine/taxonomy policy filters | No |
| Ledger/adapter | reached only after a winner and policy approval | No |

No other production caller of `processUser` or `generateOpportunities` exists.

**Live Supabase/route integration:** **UNVERIFIED.** No service-role credentials were available; tests use a fake Supabase client. The code trace is complete, but this is not claimed as live verification. Failure behavior is fail-closed by construction and by unit test.

---

## 3. P1 — repository audit

| Item | Observation |
|---|---|
| Branch | `main` |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` — `feat(brand): make the ingredient-first USP legible on Home and the scanner, refine the premium system` (2026-11-06) |
| Commits created by B0/B0.1/B0.2 | None; reflog unchanged |
| Worktree | 227 entries: 68 modified, 9 deleted, 150 untracked |
| Pre-existing tracked modifications | 73 at B0 start (per B0 report); current 77 tracked (68 M + 9 D) |
| New untracked files from B0/B0.1/B0.2 | 4 source/test files + reports |
| Pre-existing deletions | 9 `audit-work/*` files, untouched by this phase |
| Revert/reset/stash/clean | None run |

**Clarification:** earlier reports did not claim "no existing files changed"; they listed the modified files. The intended statement was "no files outside the listed set were changed." The exact set is listed in the implementation report §5.

**Overwrites:** no pre-existing change was intentionally removed or reverted; all edits were targeted replacements/additions. Because the tree was already dirty, per-hunk attribution between pre-existing work and this phase cannot be proven from git alone. This is a documented audit limitation, not a detected loss.

---

## 4. P2 — final regression

| Check | Result |
|---|---|
| Typecheck | exit 0 |
| Focused notification tests | 8 files, 147 passed |
| Focused new preference suite | 24 passed |
| Focused allergen suite | 40 passed |
| Full suite | **91 files passed, 1 skipped; 1330 passed, 1 skipped (1331)** |
| ESLint (changed files) | exit 0, 0 problems |
| Production build | exit 0, "Compiled successfully" |
| `git diff --check` | exit 0 |

Skipped: `src/lib/ai/__tests__/live-inference.smoke.test.ts` (1 test, environment-gated). Not counted as passing.

---

## 5. Remaining limitations

1. Live Supabase/route integration unverified (fake client only).
2. Legacy rows with no `extras.allergies` are treated as "no allergies" (successful empty), not as failure; "never set" and "cleared" are indistinguishable for legacy data.
3. `fetchDiet` suppresses notifications for a missing profile instead of defaulting to eggetarian — intentional fail-closed behavior change.
4. Unknown allergen ids are accepted and ignored by the policy, not surfaced.
5. Worktree was already dirty; per-hunk attribution is not provable from git.
6. Generic oil, composite/cross-contact uncertainty, vegan support and allergen badges remain as documented in B0.1.
7. The production build overwrote `.next`; the dev preview needs a restart before further browser work (not required by B0.2).

None of these permits a notification recipe to be built from a failed preference read or an unfiltered fallback.

---

## 6. Exit criteria

- [x] Retrieval state explicit; empty ≠ failure.
- [x] Preference failure suppresses notifications before recipe evaluation.
- [x] No unfiltered fallback; every opportunity type covered.
- [x] Ownership preserved; no preference writes.
- [x] Diet/allergy policy behavior preserved.
- [x] Pipeline traced through both route entry points.
- [x] Repository audit documented without mutation; earlier wording clarified.
- [x] Focused + full tests, typecheck, lint, build, diff check pass.
- [x] Skipped test disclosed separately.
- [x] Both deliverables written.
- [x] B1 not started.

**Closure decision:** Phase B0.2 is complete locally and ready for independent review. No commit, migration, deployment or phase transition was performed.
