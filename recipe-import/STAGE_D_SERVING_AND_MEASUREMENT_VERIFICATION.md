# RUCHI — Stage D Serving and Measurement Verification

Date: 2026-12-22
Status: **PASS for backward-compatible serving/scaling support; measurement additions limited by no-migration constraint**

## 1. Implementation changes

- `Recipe` schema and type now allow numeric `servings` (1–100), optional `yield` (`amount` + `servings|pieces|ml|g` + optional label) and optional `mealRole`.
- `src/lib/engine/units.ts`:
  - `servingFactor(ri, servings, baselineServings = 2)`
  - `scaledQuantity(ri, servings, baselineServings = 2)`
  - `formatQuantity(ri, servings, ing, baselineServings = 2)`
  - `resolveGrams(ri, servings, ing, explicitGrams, baselineServings = 2)`
  - `quantityForGrams` and `scaleForServings` accept baseline
  - `scaleStepTextForRecipe` reads `recipe.servings` as baseline
- `src/lib/engine/nutrition.ts`: all three gram-resolution paths pass `recipe.servings`.
- `src/lib/household/grocery.ts`: `recipeRequirement` passes `recipe.servings`.
- UI callers pass `recipe.servings`: `MealDetailScreen`, `MissingIngredientList`, `CookingMode` (PantryConfirm).
- MealDetail displays recipe basis and estimated yield.
- Non-scalable items retain the existing 1.5× cap above the recipe baseline; temperatures, timers and pressure-cooker whistles are not ingredient quantities and were not scaled.

## 2. Baseline behavior

- All 173 existing recipes remain at `servings: 2`; existing recipe ingredient/nutrition behavior unchanged.
- No new recipe uses a fixed two-serving assumption; examples:
  - `quick-homemade-kimchi`: 8 servings / about 500 g
  - `no-maida-no-yeast-bread`: 8 slices from 8-serving baseline
  - `whole-green-moong-dhokla`: 4 servings / 12 pieces
  - `instant-sambhar-premix`: 10 servings / about 250 g premix
  - `dahi-tadka`: 4 side servings
  - `maharashtrian-thecha`: 8 condiment servings / about 100 g
  - `badam-milk`: 2 servings / 500 ml
- Every yield is explicitly labelled as an estimate in recipe data.

## 3. Automated verification

Focused Stage D tests pass:
- `whole-green-moong-dhokla` at baseline 4: `scaledQuantity(line, 4, 4) === qty`; at 8 servings doubles; per-serving calories remain constant within rounding.
- Nutrition computes positive per-serving values for target servings 1, 2, 3, 4 and 6 on the new baseline recipes.
- Existing recipes remain at 2 servings (`palak-paneer`, `masala-chaas` checked).
- Declared nutrition matches engine output on all resolved recipes; full suite confirms 210 complete recipes.
- Grocery/planner unit tests in the full suite pass with the new baseline signature.

## 4. Measurement accuracy

- No universal cup/tsp/tbsp-to-gram default was introduced.
- All 37 new recipes use direct `g`/`ml` lines or existing catalog `count` conversions. No new recipe contains unresolved `cup`/`tsp`/`tbsp` lines.
- `DEFAULT_MEASUREMENT_CATALOG.householdCapacities` remains empty; unresolved volume measurements stay unresolved for ingredients without evidence.
- Ingredient-specific densities/piece masses for new ingredients were **not** added to `INGREDIENTS` because the existing `conversion-evidence.test.ts` requires the catalog to match migration `0012_ingredient_conversions.sql`; DB migrations were not authorised. This preserves the existing server/client conversion agreement and avoids unsourced or migration-desynced conversions.
- Sabudana preparation in `vrat-sabudana-khichdi` is documented as an estimated 3–4 hour soak and drain, not a verified yield.
- Dry/raw/cooked distinctions are recorded in new ingredient `nutritionSource` strings (e.g., `cooked-rice` uses cooked-rice composition; dry pulses use dry/raw basis).
- Edible portion vs whole ingredient: new recipes use edible gram weights (e.g., peeled potato, chopped vegetables); no whole-ingredient waste conversion is claimed.

## 5. Verification status

- Typecheck: PASS
- Lint: PASS
- Serving/scaling tests: PASS
- Full regression: PASS
- Browser detail display: new recipe shows “Recipe basis: 2 servings · Estimated yield: 2 servings — Two rice plates (estimated)” and scales ingredient quantities from recipe baseline.
- No unresolved issue in serving/scaling found. Remaining measurement evidence work would require an authorised migration and sourced density/piece data for new ingredients.
