# RUCHI — Stage D Recommendation Quality Report

Date: 2026-12-22
Status: **PASS for role, ingredient and safety policy checks; live image-to-recommendation journey NOT VERIFIED**

## 1. Role classification

All 37 new recipes have an explicit `mealRole`:

| Role | Count | Recipes |
|---|---:|---|
| snack | 12 | `ragda-chaat`, `choco-nut-energy-balls`, `instant-amla-candy`, `layered-matar-kachori`, `crispy-corn-chaat`, `masala-peanuts`, `poha-cutlets`, `sprouted-kala-chana-chaat`, `sprouted-matki-usal`, `poha-chivda`, `corn-cheese-tikki`, `masala-makhana` |
| breakfast | 10 | `whole-green-moong-dhokla`, `paneer-sprouts-sandwich`, `no-maida-no-yeast-bread`, `vrat-sabudana-khichdi`, `high-fiber-oats-chilla`, `amritsari-paneer-bhurji`, `paneer-stuffed-moong-dal-chilla`, `besan-toast`, `ragi-vegetable-dosa`, `banana-oat-pancakes` |
| complete | 6 | `paneer-bhurji-rice-raita`, `malai-chole`, `aloo-tikka-masala`, `maharashtrian-masala-khichdi`, `bharli-vangi`, `soya-chunk-pulao` |
| condiment | 3 | `maharashtrian-thecha`, `raw-mango-mint-chutney`, `flaxseed-garlic-chutney` |
| side | 2 | `quick-homemade-kimchi`, `dahi-tadka` |
| dessert | 2 | `shahi-tukda-rolls`, `dates-dry-fruit-barfi` |
| premix | 1 | `instant-sambhar-premix` |
| beverage | 1 | `badam-milk` |

Counts are illustrative by role; the authoritative classification is `mealRole` in `src/lib/data/recipes-l.ts`. In particular:
- Kimchi is classified `side` per the Stage D instruction (“Kimchi is a side dish”).
- Thecha and the two chutneys are condiments, not complete meals.
- Sambhar premix is a preparation component, not a complete meal.
- Amla candy, energy balls and other snacks are not complete meals even when protein is high.
- Shahi Tukda Rolls and Dates & Dry Fruit Barfi are desserts.
- Badam Milk is a beverage.

## 2. Filtering and eligibility implementation

- Added `isPrimaryMealRole()` in `src/lib/food/recommendation-policy.ts`: excludes `condiment`, `premix`, `side`.
- `src/lib/engine/match.ts` skips non-primary roles before scoring (primary and near-match recommendations).
- `src/lib/household/planner.ts` filters pool and fallback to primary roles.
- `MealPlannerScreen` filters its safe pool to primary roles.
- `HomeScreen` meal shelves filter to primary roles (condiments, premixes, sides no longer appear under “Meals under ₹100” or other meal shelves); Cookbook search/detail remains accessible.
- `ThaliBuilderScreen` excludes condiments/premixes from category options but keeps side dishes available for thali/accompaniment contexts.
- `browseCatalog` and recipe detail/search are unchanged, so all roles remain inspectable.
- Allergy/diet policy still runs before role filtering via `evaluateRecipe`/`filterForUser`; role filtering never widens eligibility.

## 3. Verification results

- Focused `stage-d.test.ts`: PASS
  - 210 catalog recipes; all 37 active IDs exist; held Kulfi IDs absent.
  - All new ingredients (except documented legacy fail-closed `dosakaya`) have explicit allergen profiles; `hing` → wheat; `goda-masala` → sesame + wheat.
  - Aliases: `eno`/`fruit salt` → `fruit-salt`; `baking soda` → `baking-soda`; `makhana` does not alias lotus seeds.
  - `matchRecipes` with full ingredient set returns only primary-role recipes; thecha, sambhar premix, dahi tadka, kimchi excluded from primary results.
  - Serving baseline and scaling tests pass.
- Full regression suite: 1710 tests passed, 1 skipped (live-inference smoke test); 117 files passed, 1 skipped.
- Existing allergy and diet tests in the full suite pass; fail-closed behavior for unconfirmed allergy status is preserved.

## 4. Browser verification (actual rendered environment)

- Opened `http://127.0.0.1:3100/` in the local Chromium browser.
- Cookbook search for “Paneer Bhurji Rice” returned `Paneer Bhurji Rice & Cucumber Raita` with 29 g protein, 637 kcal, ₹64 estimated cost.
- Opening the recipe rendered the detail screen with name, Lunch category, 30 min total, Prep/Cook split, protein/kcal/cost, serving selector, recipe basis “2 servings”, estimated yield, ingredients with scaled gram amounts, equipment and safety tip.
- The allergy status was `needs_review`; the UI showed the fail-closed notice and disabled “Start cooking” as expected. No attempt was made to bypass it.
- The new recipe detail fell back to the existing FoodVisual placeholder because its image is missing; no broken image control or incorrect image was shown.
- No signed-in normal-auth cooking completion or real Gemini image scan was performed; those remain NOT VERIFIED.

## 5. Missing ingredients and pantry behavior

- New recipes use the existing ingredient-resolution and missing-list engine; no parallel recommendation engine was added.
- Existing canonical ingredient resolution applies; new aliases and allergen files were added.
- `ASSUMED_PANTRY` is unchanged. Basic spices not in the pantry remain visible as missing needs rather than silently assumed.
- Inventory presence is not treated as quantity sufficiency; existing quantity rules are unchanged.
- No uncertain image detections were invented or treated as confirmed.

## 6. Not verified / limitations

- Live image-to-recommendation journey from a real uploaded food image using normal authentication and real Gemini analysis: **NOT VERIFIED** (no images for the 37 new recipes, and the live authenticated scan journey was not exercised).
- Authenticated end-to-end cooking completion: **NOT VERIFIED** (browser profile needs allergy review; cooking blocked by design).
- No mock or relay result is reported as authenticated E2E.
