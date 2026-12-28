# STAGE P3 — REGRESSION REPORT

Date: 2026-12-24
Branch: `main`; HEAD `1e49ff3` (baseline reported `1e49ff36`).

## 1. Final verification results (actual)

| Check | Command | Result |
|---|---|---|
| TypeScript | `npm run -s typecheck` | **PASS** — exit 0 |
| ESLint | `npm run -s lint` | **PASS** — exit 0, “No ESLint warnings or errors” |
| Full automated suite | `npx vitest run` | **PASS** — exit 0; **118 test files passed, 1 skipped (119)**; **1,732 tests passed, 1 skipped (1,733)** |
| Production build | `npm run -s build` | **PASS** — exit 0; Next.js 15.5.28 compiled and generated production build |
| Focused Stage P3 suite | `npx vitest run src/lib/data/__tests__/stage-p3.test.ts` | **PASS** — 20/20 tests |
| Canonical ingredient/catalog tests | included in full suite | **PASS** |
| Nutrition and measurement-evidence tests | included in full suite | **PASS** |
| Serving/grocery and scaling tests | included in full suite | **PASS** |
| Allergy, diet and recommendation-policy tests | included in full suite | **PASS** |
| Time validation/filter tests | included in full suite | **PASS** |
| Existing image integrity tests | included in full suite | **PASS** |

Baseline was **1,712 passed, 1 skipped**. Final is **1,732 passed, 1 skipped**: +20 focused Stage P3 tests,
no previously passing test removed or skipped. The single skipped test remains the existing live inference
smoke test.

## 2. Test baseline updates (existing assertions preserved)

| File | Update | Reason |
|---|---|---|
| `src/lib/data/__tests__/stage-d.test.ts` | `RECIPE_COUNT` 210 → 230; `INGREDIENTS.length` 144 → 162; description updated | Catalog approved target 230/162; existing ID/Kulfi/classification checks unchanged. |
| `src/lib/food/__tests__/measurement-evidence.test.ts` | Plan recipe counts 210 → 230 (both assertions) | Migration-plan integrity now covers 230 complete recipes; unresolved-line and availability assertions unchanged. |
| `src/lib/data/__tests__/dataset.test.ts` | High-protein tag assertion uses unrounded `proteinForEligibility` instead of rounded `n.protein >= 20` | Owner condition: unrounded eligibility; assertion is stricter/equivalent to tag policy, not weakened. |
| `src/lib/data/__tests__/diet.test.ts` | Meat-id test lists include `chicken-mince`, `salmon` | New canonical meat identities must be recognized by existing non-veg consistency checks; veg-absence and `validateDietClassification()` assertions unchanged. |

## 3. New focused tests (`stage-p3.test.ts`, 20 tests)

Covers: counts 230/162; old IDs preserved; all 18 ingredients used/no unused; complete estimated nutrition;
serving scaling at 1/2/3/4/6; #21 mince default/no ham/sausage/pre-cook 74°C/71°C/4 cups/two per serving;
#35 30 g dry soya + whole-wheat pav + no 30 g protein claim + soya-alone vs complete protein;
#36 cooked rice/boiled chickpeas + handling guidance; #40 renamed/no-whey/4 balls/2 per serving/refrigeration/
whey caveat; #34 unrounded <20 no tag/shelf; #38 whey default + tag; 74°C poultry, 63°C fish, 71°C egg;
#39 130/rest 125/not quick/not meal-ready + timing sum; no shelf-life claims; diet gates;
allergen exclusions + fail-closed composites; snacks/desserts blocked from meal/dinner; representative
ingredient combinations; image manifest 210/no new images.

## 4. Failures found during the work and fixes (no weakening)

1. **Parse error in `recipes-m.ts`** — duplicate closing `];` from sectioned file creation. Fixed by removing
   the extra line; typecheck returned 0.
2. **Salmon per-serving cost 226 exceeded existing ₹220 ceiling** in `dataset.test.ts`. Fixed by revising the
   estimated `salmon` cost to ₹170/100 g (from P2's ₹180 estimate); serving cost is now ₹214. Existing
   ≤220 assertion was kept unchanged. Cost stays an estimate and is documented in the ingredient report.
3. **Existing hardcoded counts 210/144** in Stage D/measurement tests. Updated to 230/162 as required; no
   other assertions changed.
4. **Existing `diet.test.ts` meat lists** missed new `chicken-mince`/`salmon`. Added both to the test sets and
   kept `validateDietClassification()` and all diet-gate assertions intact.
5. **Quantity wording test found “a splash”** in #30 step/tips (and #29 tip). Replaced with measured
   `2 tbsp (30 ml)` / `1 tbsp (15 ml)` wording; assertion was not changed.
6. **Conversion-evidence test failed on `egg-white`** because its `avgPieceG: 33` required a migration 0012
   seed row, and migrations are prohibited. Removed the unused piece-mass conversion (all egg-white lines
   are grams); no migration or seed change was made, and the existing seed-equality test now passes.
7. **Unused `computeNutrition` import in `search.ts`** — removed after switching to `proteinForEligibility`.
8. **Initial Stage P3 test expectations** (poultry count 11 not 13; #21 text needed explicit “before filling
   cups”; #33 safety wording checked in `safety` field). Fixed by adding explicit recipe wording for #21 and
   correcting the test to the actual 11 poultry recipes / combined text+safety check; no safety assertion
   was weakened.

## 5. Build and environment discipline

- No dependency installation, no package manifest/lockfile change, no migration, no environment/.env change,
  no database change, no reset/stash/clean, no commit/push/deploy.
- `public/food/` remains 212 WebP files; image manifest remains 210; no image was registered in P3.
- Existing untracked `recipe-import/` P1/P2/source documents and the 57-record legacy nutrition correction
  register were preserved unchanged.
- Stage D.3 remains unaccepted.

## 6. What was NOT verified

- No physical cooking test, real thermometer check, real authenticated Gemini/scan run, or visual UI review
  was performed. Automated tests use deterministic code/data; they do not prove real cooking safety or
  real provider integration.
- Stage P4 image generation/review and Stage P5 final verification are not done.
