# RUCHI — Stage D Implementation Report

Date: 2026-12-22
Scope: controlled implementation of the approved recipe expansion (D1–D8).
Status: **IMPLEMENTATION PARTIAL / ACCEPTANCE GATE NOT MET** — data, serving, roles, nutrition, UI integration and regression checks passed; image generation was unavailable, so D6 and the image-dependent and live-API parts of D7/D8 are not verified.

## 1. Git baseline and final comparison

- Baseline branch: `main`
- Baseline and final HEAD: `7432b34635655ce651e32c48f9f84ba2965be529` (no commits, pushes or deployments)
- Baseline catalog: 173 recipes, 95 ingredients, 173 image manifest entries, 175 WebP files in `public/food` (173 recipe images + 2 extra)
- Baseline working tree: 19 modified files, 2 untracked test files, existing `recipe-import/` documents
- Final working tree: **32 modified files, 5 untracked paths**
  - Pre-existing uncommitted changes were preserved; nothing was reset, stashed, cleaned, discarded or overwritten.
  - New untracked source/test files from Stage D: `src/lib/data/recipes-l.ts`, `src/lib/data/__tests__/stage-d.test.ts`
  - Existing untracked paths retained: `recipe-import/`, `src/lib/food/__tests__/substitution-safety.test.ts`, `src/lib/household/__tests__/presence-sync.test.ts`

## 2. Final catalog numbers

| Measure | Result |
|---|---|
| Recipes imported | 37 |
| Recipes reused | 2 (`palak-paneer`, `masala-chaas`) |
| Recipes held | 5 (all Kulfi variants; no data or image published) |
| Final catalog | **210 recipes** |
| Ingredients added | **49** (47 required active + 2 justified optional: `hung-curd`, `whole-wheat-bread`) |
| Final ingredients | 144 |
| New recipe nutrition calculations | 37 complete, 0 partial, 0 unavailable |
| Images created for new recipes | 0 (generator unavailable — see Image Asset Register) |
| Images visually reviewed | 0 |
| Images rendered in browser | 0 new images; existing images unchanged |

Excluded optional candidates: `walnuts`, `honey`, `almond-milk`, `dried-rose-petals` (not used by active default variants). Excluded #17-only records: `milk-powder`, `rose-syrup`, `mango-pulp`, `betel-leaf`, `gulkand`, `chocolate`.

## 3. Controlled order checkpoints

### D1 — Canonical ingredients and alias validation — PASS
- Added 49 ingredient records with unique IDs, aliases, nutrition source strings, costs and allergen profiles.
- Moved `eno`, `fruit salt`, `eno fruit salt` aliases from `baking-soda` to `fruit-salt`; `baking soda`, `soda`, `meetha soda` remain on `baking-soda`.
- Existing recipes `appam` and `dhokla` still reference `baking-soda` by ID.
- All new ingredients have explicit allergen profiles; `hing` declares wheat carrier; `goda-masala` declares sesame and wheat; `peanut-butter` declares peanut; `almonds`/`pistachios`/`dry-coconut` declare tree nut; `sesame-seeds` declares sesame; `hung-curd` declares milk; `whole-wheat-bread` declares wheat.
- `ASSUMED_PANTRY` unchanged. No existing ingredient nutrition values were overwritten.

### D2 — Measurement evidence and serving-baseline compatibility — PASS
- `Recipe` and schema now support numeric `servings`, optional `yield` and optional `mealRole`.
- `units.ts` accepts a baseline argument; `nutrition.ts`, `grocery.ts`, `MealDetailScreen`, `MissingIngredientList` and `CookingMode` pass `recipe.servings`.
- Existing 173 recipes remain at 2-serving baseline.
- All new recipe lines use direct grams/millilitres or existing count conversions, so new calculations resolve without universal cup/tsp/tbsp defaults.
- No new density/piece-mass rows were added to the ingredient catalog because doing so would desynchronise the existing `0012_ingredient_conversions.sql` seed, and database migrations were not authorised.
- Sabudana soaking is documented as an estimate, not a measured yield.

### D3 — Recipe-role classification and recommendation eligibility — PASS
- Added `mealRole` support and `isPrimaryMealRole()` policy helper.
- Classified all 37 new recipes: 12 snack, 10 breakfast, 6 complete, 3 condiment, 2 side, 2 dessert, 1 premix, 1 beverage.
- `quick-homemade-kimchi` is `side` (per implementation instruction); `dahi-tadka` is `side`; `maharashtrian-thecha`, `raw-mango-mint-chutney`, `flaxseed-garlic-chutney` are `condiment`; `instant-sambhar-premix` is `premix`.
- Excluded condiment/premix/side from `matchRecipes`, near-match results, planner pool, MealPlanner pool, Thali picker (condiment/premix only; sides remain available) and Home meal shelves.
- Search and recipe detail remain accessible for all roles.

### D4 — Approved recipe integration — PASS
- Created `src/lib/data/recipes-l.ts` with 37 recipes, corrections applied:
  - #5 renamed to Homemade Napa Cabbage Kimchi with 1–2 day fermentation and safety steps; no probiotic claim.
  - #9 standalone `vrat-sabudana-khichdi`; peanut-curd component removed.
  - #18 uses bread + sugar + paneer, not condensed milk/khoya.
  - #20 oil included and deep-fry option not used; pan-roasted method only.
  - #36 uses paneer as the cheese default with tawa method, no air-fryer-only claim.
  - #37 named Pan-Roasted Masala Makhana; pan method; makhana never called lotus seeds.
  - #38 adds oil and uses milk; no "3-ingredient" claim.
  - #39 named Dates & Dry Fruit Barfi (No Added Sugar); no zero-sugar or low-calorie claim.
  - #40 named Instant Badam Milk with 20-minute soak; dairy milk only.
  - Sprout recipes include steaming/safety instructions; fermentation and storage claims are qualified.
- `recipes.ts` validates and finalizes imported nutrition, tags and delivery comparison with the deterministic engine.

### D5 — Ingredient-level nutrition provenance and recipe calculations — PASS
- 49 new ingredient records carry source strings; values are rounded per-100 g estimates from USDA FDC/public-domain or documented IFCT/label-style bases, with food state recorded.
- New recipes compute calories, protein, carbohydrates, fat and fiber from resolved gram weights. No AI-generated recipe macros.
- Default variants are explicit: cashew in #7, dairy milk in #38/#40, jaggery in #40, no optional amla in #11, paneer in #36.
- D-18 deferred: no schema expansion for sugar, saturated fat or sodium.

### D6 — Corresponding food images — FAIL / BLOCKED
- Image generation attempts for the first six recipes returned: “Image generation is very busy” and “Image generation limit reached”.
- Per instruction, image creation stopped; no unrelated/reused assets were substituted and no manifest entries were invented.
- 0 of 37 images created; 37 assets are missing. Exact list is in `STAGE_D_IMAGE_ASSET_REGISTER.md`.

### D7 — Existing UI and cooking-flow verification — PARTIAL / FAIL for image completeness
- Existing recipe cards and detail screen render new recipes, names, meal category, times, nutrition, serving basis, estimated yield, ingredient quantities and instructions.
- Added recipe basis and estimated yield line on MealDetail; removed nested parentheses in that display.
- New recipes without images use the existing text/SVG fallback in FoodVisual; no broken image tag observed.
- Browser verified: Cookbook search for “Paneer Bhurji Rice” surfaced `Paneer Bhurji Rice & Cucumber Raita`; opening it showed 29 g protein, 637 kcal, ₹64, recipe basis 2 servings, estimated yield and scaled ingredients.
- Browser showed allergy-status fail-closed notice (`needs_review`) and blocked cooking; normal authenticated cooking completion and live image-to-recommendation journey were not tested.
- Home shelf role filter added to exclude condiments/premixes/sides from meal shelves. The pre-fix browser snapshot showed condiments under “Meals under ₹100”; after the fix this was covered by source review and the test suite, but the Home page was not re-snapshotted in the browser.

### D8 — Full regression and final quality assessment — PARTIAL
- TypeScript: PASS (`tsc --noEmit`)
- Lint: PASS (`next lint`)
- Focused Stage D tests: PASS (6 tests)
- Full regression: PASS (117 test files passed, 1 skipped; 1710 tests passed, 1 skipped)
- Production build: PASS (`next build`, 11/11 static pages generated)
- Browser: PASS for Cookbook search + new recipe detail rendering; NOT VERIFIED for authenticated cooking completion, real Gemini scan journey, or new image rendering (no images exist).

## 4. Files changed by Stage D (existing files)

- `src/lib/types/index.ts`, `src/lib/data/schemas.ts`
- `src/lib/data/ingredients.ts`, `src/lib/data/recipes.ts`, `src/lib/food/allergens.ts`
- `src/lib/engine/units.ts`, `src/lib/engine/nutrition.ts`, `src/lib/engine/match.ts`
- `src/lib/food/recommendation-policy.ts`, `src/lib/household/grocery.ts`, `src/lib/household/planner.ts`
- `src/components/MissingIngredientList.tsx`
- `src/components/screens/MealDetailScreen.tsx`, `CookingMode.tsx`, `MealPlannerScreen.tsx`, `ThaliBuilderScreen.tsx`, `HomeScreen.tsx`
- Tests updated for the approved baseline change: `src/lib/data/__tests__/dataset.test.ts`, `src/lib/engine/__tests__/nutrition.test.ts`, `src/lib/food/__tests__/measurement-evidence.test.ts`
- New: `src/lib/data/recipes-l.ts`, `src/lib/data/__tests__/stage-d.test.ts`

## 5. Remaining blockers

1. **37 missing recipe images** — image-generation service unavailable (busy/limit reached). D6 cannot pass until images are generated and reviewed.
2. **Live image-to-recommendation verification** — cannot be completed honestly without the 37 images and a signed-in normal-auth session with real Gemini analysis; no mock/relay claim is made.
3. **Authenticated cooking-flow completion** — current browser profile is in needs-review allergy state, so cooking is intentionally blocked; not overridden.
4. **No DB migration** — new recipe-specific density/piece-mass evidence was intentionally not added to avoid mismatching the seeded conversion table under the no-migration constraint.
