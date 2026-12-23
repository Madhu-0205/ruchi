# RUCHI — Stage D.1 Independent Implementation Review

Date: 2026-12-22  
Scope: Stage D recipe expansion closure and independent verification.  
Status: **INCOMPLETE — mandatory image and authenticated browser gates are not met.**

## 1. Preserved baseline

| Item | Actual value |
|---|---|
| Branch | `main` |
| HEAD | `7432b34635655ce651e32c48f9f84ba2965be529` |
| Working tree | Uncommitted Stage D work plus Stage D.1 edits and 14 new image files; no commit, push, reset, stash, clean, migration, dependency install or deploy was performed |
| Recipe count | 210 |
| Canonical ingredient count | 144 |
| Existing recipes | 173 (`mealRole === undefined`; all keep `servings === 2`) |
| New active recipes | 37 (all have `mealRole`) |
| Reused existing recipes | 2: `palak-paneer`, `masala-chaas` |
| Held Kulfi recipes | 5: `kulfi-saffron-pistachio`, `kulfi-rose`, `kulfi-mango`, `kulfi-paan`, `kulfi-chocolate` |
| Existing recipe images | 173 manifest entries and files preserved |
| New images present and registered | 14 of 37 |
| Image manifest entries | 187 (173 preserved + 14 new) |
| WebP files under `public/food/` | 189 (175 pre-existing, including `andhra-thali.webp` and `chapati.webp`, plus 14 new) |
| Automated tests | 117 files / 1712 tests passed, 1 skipped (live inference smoke), 1 test file skipped — total 118 files, 1713 tests |
| TypeScript / ESLint / production build | PASS (typecheck 0, lint 0, build 0) |

Expected Stage D values differed from actuals as follows: image manifest is 187, not 173, because 14 verified new images were added in D1; WebP files are 189, not 175; tests are 1712 passed, not 1710, because D1 added regression coverage; and 23 of 37 new images remain missing.

## 2. Code reviewed

Reviewed actual source, not only reports:

- `src/lib/data/recipes-l.ts`, `src/lib/data/recipes.ts`, `src/lib/data/ingredients.ts`, `src/lib/data/schemas.ts`, `src/lib/types/index.ts`
- `src/lib/food/allergens.ts`, `src/lib/food/recommendation-policy.ts`, `src/lib/food/canonical-food.ts`
- `src/lib/engine/units.ts`, `src/lib/engine/nutrition.ts`, `src/lib/engine/match.ts`
- `src/lib/household/grocery.ts`, `src/lib/household/planner.ts`, `src/lib/household/pantry.ts`
- `src/components/screens/HomeScreen.tsx`, `MealPlannerScreen.tsx`, `MealDetailScreen.tsx`, `CookingMode.tsx`, `DiscoverScreen.tsx`, `ThaliBuilderScreen.tsx`
- `src/components/RecipeCard.tsx`, `FoodVisual.tsx`, `MissingIngredientList.tsx`, `cooking/StepInstruction.tsx`
- `src/lib/data/image-manifest.ts`, `src/lib/data/food-images.ts`
- `src/lib/data/__tests__/stage-d.test.ts`, `dataset.test.ts`, `src/lib/engine/__tests__/nutrition.test.ts`

## 3. Concrete defects found and fixed in Stage D.1

| # | Defect | File / location | Fix and verification |
|---:|---|---|---|
| 1 | Imported recipes had silently lost required Stage C ingredients. Examples: `hing` missing from dhokla, sambhar, usal and thecha; `ajwain` missing from oats chilla and besan toast; `bay-leaf` and `cloves` missing from soya pulao; `fennel-seeds` and `amchur` missing from kachori; `amchur` missing from cutlets and chivda; `dry-ginger-powder` and `black-salt` missing from amla candy; `black-salt` missing from kala chana chaat, raw mango chutney and makhana; `almonds` missing from shahi tukda; `tamarind-powder` missing from sambhar premix; `sesame-seeds` missing from bharli vangi and corn tikki; `flaxseeds`, `oregano` and `chilli-flakes` missing from corn tikki; `roasted-chana-dal`, `raisins`, `dry-coconut` and `amchur` missing from poha chivda; `pumpkin-seeds` and `sunflower-seeds` missing from dates barfi | `src/lib/data/recipes-l.ts` (37-recipe block; examples around lines 22–1488) | Restored each required line using canonical Stage D ingredients. Required-mapping regression test added in `stage-d.test.ts`; focused and full suite pass. |
| 2 | Missing or wrong canonical identities in recipe lines: `salt` → `rock-salt` in kimchi; `salt` → `black-salt` in kala chana chaat, raw mango chutney and makhana; `green-chili` + `ginger` → `ginger-chilli-paste` in kachori; `green-chili` → `ginger-chilli-paste` in cutlets; `sugar` → `jaggery` in badam milk | `src/lib/data/recipes-l.ts` | Corrected to canonical identities with matching allergen/nutrition basis. Documented in `STAGE_D1_INGREDIENT_RECONCILIATION.md`. |
| 3 | Stage D left 11 added ingredients unused | `src/lib/data/recipes-l.ts` | After restoring required records and fixing variant spices, all 49 proposed added ingredients are used. Only legacy `tofu`, `dosakaya` and `moth-beans` remain unused catalog records. |
| 4 | `isPrimaryMealRole` excluded only condiment, premix and side. New snacks, desserts and beverages could appear as standalone meal recommendations; for example `badam-milk` and `instant-amla-candy` could appear in dinner pick / Home shelves | `src/lib/food/recommendation-policy.ts` (new `MealContext`, `mealRoleAllowsContext`, `isPrimaryMealRole`, `isPlannerPoolRole`); `src/lib/engine/match.ts` (`MatchFilters.mealContext`, role filter); `src/components/screens/HomeScreen.tsx` uses the corrected primary gate | Added context-aware role policy. Default meal context allows existing recipes (no `mealRole`) and `complete`/`breakfast`; lunch/dinner allow `complete`; snack, dessert, beverage, side, condiment and premix allow only their matching role. Match engine accepts optional `mealContext`; no parallel ranker was created. Context regression test added. |
| 5 | Planner pool excluded new snacks from the dedicated snacks slot after role tightening | `src/lib/household/planner.ts`; `src/components/screens/MealPlannerScreen.tsx` | Added `isPlannerPoolRole` and slot eligibility: snack role is allowed only for the snacks slot; main slots still require primary meal roles. Planner tests pass. |
| 6 | Thali “Salad / side” category matched only names containing `salad`, `chutney` or `pickle`, so new side dishes (`dahi-tadka`, `quick-homemade-kimchi`) could not be selected even though the Thali pool allowed sides | `src/components/screens/ThaliBuilderScreen.tsx` (`CATEGORY_FILTERS` salad entry, around lines 70–80) | Side-role recipes now match “Salad / side / accompaniment”. Condiment/premix exclusions were not changed, so sides remain eligible for Thali and condiments remain excluded. |
| 7 | `choco-nut-energy-balls` ingredient list used `cashew` while its method said pistachios and Stage D provenance said the cashew-free default uses almonds + pistachios | `src/lib/data/recipes-l.ts` around lines 275–286 | Changed the line to `pistachios`; method and image now agree. Regression assertion checks pistachios present and cashew absent. |
| 8 | `badam-milk` method said “sugar” after the ingredient line was corrected to `jaggery` | `src/lib/data/recipes-l.ts` around lines 1477–1480 | Method now says jaggery. Regression assertion rejects sugar mention. |
| 9 | `banana-oat-pancakes` used `cardamom` and method said cardamom, while Stage C image/recipe specification requires cinnamon | `src/lib/data/recipes-l.ts` around lines 1398–1407 | Changed line and method to `cinnamon`, making the previously unused added `cinnamon` record active. Regression assertion added. |
| 10 | Historical protections for existing 173 recipes had been relaxed in Stage D tests | `src/lib/data/__tests__/dataset.test.ts`, `src/lib/engine/__tests__/nutrition.test.ts` | Restored baseline serving/cost/nutrition floors for recipes with no `mealRole`; relaxed floors apply only to new roles. Tests pass. |

## 4. Defects and observations not fixed

| # | Finding | Status / impact |
|---:|---|---|
| 1 | 23 of 37 new food images are missing. Image generation returned “Image generation limit reached” after 14 acceptable images were produced. | **FAIL** for mandatory image completion. Exact list is in `STAGE_D1_IMAGE_COMPLETION_REGISTER.md`. |
| 2 | One generated image for `instant-sambhar-premix` was rejected: it showed chicken drumsticks in a vegetarian sambhar and text on a jar label. It was deleted, was never registered in the manifest, and is counted among the 23 missing assets. | Remaining asset must be regenerated with a strict vegetarian, no-text prompt. |
| 3 | `paneer-bhurji-rice-raita` image shows paneer cubes rather than crumbled bhurji. It was registered as `description-review`, not `verified`. `instant-amla-candy` was also registered as `description-review` because the coated pieces visually resemble grapes. | Visual quality caveat; both images exist and render. |
| 4 | Explicit `nutritionSource` metadata exists for 49 of 144 ingredients, so only 97 of 395 resolved ingredient lines in the 37 new recipes (24.6%) carry an explicit source string. The other 298 lines depend on legacy `nutritionPer100` values without per-line source metadata. All 49 proposed new ingredients do carry sources where defined. | **PASS with evidence caveat** for calculation traceability; nutrient totals do resolve from ingredient records and are not fabricated. Report exact coverage in `STAGE_D1_NUTRITION_COMPLETENESS.md`. |
| 5 | `cinnamon` is an added catalog record outside the 59 Stage C proposals. Current ingredients = 144; git HEAD has 94 ingredient IDs; working tree delta is 50 = 49 proposed additions plus `cinnamon`, which is now used by `banana-oat-pancakes`. Stage D reports stating “95 before” count an earlier uncommitted addition, not HEAD. | Documented discrepancy; no silent unresolved Stage C record. |
| 6 | `RecipeImageRecord.verification` has a duplicated `"verified"` union member in `src/lib/data/image-manifest.ts` line 22 (pre-existing typo). | Minor type-quality observation; not changed to avoid unrelated churn. |
| 7 | Authenticated browser journey not run. Prior Stage D browser state had allergy preferences in `needs_review`, which blocks cooking and recommendations by design. No owner sign-in or normal allergy-preference review was available during D1. | **NOT VERIFIED**; details in `STAGE_D1_AUTHENTICATED_BROWSER_REPORT.md`. |

## 5. Checks run

| Check | Actual result |
|---|---|
| `npm run typecheck` | PASS |
| `npm run lint` | PASS, no warnings or errors |
| Focused Stage D test | PASS, 8 tests |
| Full `npx vitest run` | PASS, 117 files / 1712 tests passed, 1 skipped (live smoke), 1 skipped test file |
| `npm run build` | PASS |
| Dev server on `127.0.0.1:3100` | Started and returned HTTP 200 for `/`; all 14 new images returned HTTP 200; server then stopped |
| New image decode and dimensions | PASS for all 14 accepted images: valid WebP, 1184×880 |
| Existing image preservation | PASS: no existing manifest image was overwritten or deleted; all 173 existing recipes still resolve in manifest and every manifest file exists |
| Audited nutrition/scaling scripts | 37/37 new recipes complete, 0 unresolved lines, 0 unavailable records, macros invariant across 1/2/3/4/6 servings; grocery quantities match scaled quantities; 0 time/temperature/whistle scaling changes |
