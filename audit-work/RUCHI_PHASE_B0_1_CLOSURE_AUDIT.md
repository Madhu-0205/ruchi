# RUCHI — Phase B0.1 Closure Audit
## Allergy Safety Closure and Independent Verification

Date: 2026-11-14
Audited against: the Phase B0.1 brief (items 1–8).
Implementation report: `audit-work/RUCHI_PHASE_B0_1_IMPLEMENTATION_REPORT.md`
Classification audit: `audit-work/RUCHI_PHASE_B0_1_CLASSIFICATION_AUDIT.md`

Verdict: **PASS with documented limitations.** Every scoped item is implemented and evidenced; the remaining items are evidence/data-quality tasks, not enforcement gaps.

---

## 1. Scope items

| # | Requirement | Evidence | Verdict |
|---|---|---|---|
| 1 | Generic oil ambiguity | `allergens.ts`: `oil` is `{ allergens: [], unknownFor: ["peanut","sesame","mustard"] }`; `assessRecipeAllergens` intersects `unknownFor` with selected allergens. Tests: 4 new oil tests (unknown for peanut/sesame/mustard, safe for milk, registry marked unknownFor not unknown). Browser: masala-omelette with peanut allergy shows the "can't confirm" banner. | PASS |
| 2 | Audit all 93 classifications | `RUCHI_PHASE_B0_1_CLASSIFICATION_AUDIT.md` contains the full 93-row matrix with all required fields plus an ambiguous-ingredient review table. No classification upgraded to verified without evidence. | PASS |
| 3 | Composite ingredients and cross-contact | Profile copy added ("filter, not a guarantee"); classification audit documents unmodelled may-contain/cross-contact; MealDetail banners per recipe. App does not claim a guarantee. | PASS |
| 4 | Direct recipe access verification | Browser: unsafe (milk) banner + disabled cook; unknown (oil) banner + disabled cook; safe (no banner, cook enabled); attempted cook from excluded recipe did not navigate; back navigation; refresh reset to Home without crash. | PASS |
| 5 | Notification verification | Pipeline audited: `fetchAllergies` reads `profiles.extras.allergies`, ownership via `.eq("id", userId)`, policy applied in engine + explicitFollowup + contextualMeal + discover + bestRecipeFor; missing prefs/errors fail closed; resume/cook_again/explicit_followup/best now policy-gated (no unfiltered fallback). Live Supabase marked unverified. | PASS (live DB unverified, documented) |
| 6 | Regression testing | B0's 35 tests retained and extended to 40; focused, all recommendation, complete suite, typecheck, ESLint, build, diff check run. | PASS |
| 7 | Deliverables | All three B0.1 files created. | PASS |
| 8 | Restrictions | No nutrition/quantity changes, no migrations, no auth/cloud changes, no installs, no Docker, no commit/push/deploy, no B1. Uncommitted work preserved. | PASS |

---

## 2. Requirement-to-evidence matrix (notifications)

| Check | Evidence | Verdict |
|---|---|---|
| Correct allergy preference retrieval | `fetchAllergies` selects `extras` where `id = userId`; filters to strings; returns `[]` when missing/malformed. | PASS (code) |
| Correct user ownership | All queries use `.eq("id", userId)` / `.eq("user_id", userId)`; signals carry `userId`. | PASS (code) |
| Correct policy application | `buildFromEngine` passes `allergies` into `MatchFilters`; `bestRecipeFor` and `discoverCategories` receive prefs; new guards on resume/cook_again/explicit_followup/best. | PASS (code + tests) |
| Safe handling of missing preferences | `fetchAllergies` → `[]`; `fetchDiet` → `"eggetarian"` default; `bestRecipeFor` defaults `[]`. | PASS (code) |
| Safe handling of DB/network errors | Destructured `data` only; errors leave `data` undefined → `[]`/default; `fetchHistory` falls back to legacy then `[]`. No throw. | PASS (code) |
| No unfiltered recommendation fallback | Every `getRecipe`-based opportunity now calls `evaluateRecipe` and returns `null` on failure; engine path uses the gated `recommend`. | PASS (code) |
| Live Supabase verification | Not available in this environment. Marked unverified; fetch functions fail closed. | UNVERIFIED (documented, not counted as pass) |

---

## 3. Verification results

| Check | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| Focused allergen suite | 40 passed |
| Focused notification/data/engine suites | 676 passed |
| Complete suite | **90 files passed, 1 skipped; 1306 passed, 1 skipped (1307)** |
| ESLint (changed files) | exit 0, 0 problems |
| `npm run build` | exit 0, "Compiled successfully" |
| `git diff --check` | exit 0 |

Skipped: `src/lib/ai/__tests__/live-inference.smoke.test.ts` (1 test, environment-gated). Not counted as passing.

---

## 4. Browser evidence (summary)

- Unsafe (milk): paneer-butter-masala opened with `allergies=["milk"]` → banner "Contains milk & dairy. We've hidden this dish from your recommendations."; both cook buttons disabled; clicking them did not open cooking.
- Unknown (oil): masala-omelette opened with `allergies=["peanut"]` → banner "We can't confirm this dish is free of your allergens yet. We've hidden this dish from your recommendations."; cook buttons disabled.
- Safe: masala-omelette opened with `allergies=[]` → no banner; cook buttons enabled.
- Back navigation: `useScreen.back()` returned to Home.
- Refresh: reload reset to Home without crash; prefs preserved in `ruchi.store.v2`.

The temporary dev-only `window.__ruchiScreen` handle was removed afterwards and typecheck re-run (exit 0).

---

## 5. Known limitations

1. Generic oil remains unknown, not identified; supplier evidence needed to upgrade.
2. Live Supabase notification path unverified (fetch functions fail closed).
3. Composite ingredients and cross-contact unmodelled; app states this explicitly and makes no guarantee.
4. Coconut, sambar powder, soy sauce, bread, papdi, pani puri shells, noodles, vinegar, oats, green chutney remain Medium (conservative).
5. Vegan diet unsupported.
6. No proactive "contains:" badges on cards/detail.
7. Production build overwrote `.next`; dev server was restarted and preview re-registered.

None of these permits a recipe with a selected allergen, a diet conflict, an unknown-for-that-allergy ingredient, or an unconfirmed recipe to reach a recommendation or cooking flow.

---

## 6. Exit criteria

- [x] Generic oil ambiguity closed (conditional unknown, fail-closed).
- [x] 93-ingredient classification matrix with all required fields.
- [x] Cross-contact/uncertainty wording added; no guarantee claimed.
- [x] Direct recipe access verified in a real browser (unsafe, unknown, safe, cook attempt, back, refresh).
- [x] Notification pipeline audited and hardened; missing prefs/errors fail closed; no unfiltered fallback.
- [x] Live DB marked unverified rather than counted as pass.
- [x] All B0 tests retained + 5 new; focused/all recommendation/complete/typecheck/lint/build/diff pass.
- [x] All three deliverables written.
- [x] B1 not started.

**Closure decision:** Phase B0.1 is complete locally and ready for review. No commit, migration, deployment or phase transition was performed.
EOF
echo done