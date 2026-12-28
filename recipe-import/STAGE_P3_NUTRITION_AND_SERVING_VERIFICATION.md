# STAGE P3 — NUTRITION AND SERVING VERIFICATION

Date: 2026-12-24
Method: existing deterministic engine (`computeNutrition`, `computeNutritionBreakdown`,
`proteinForEligibility`) on the implemented recipe lines and ingredient catalog. Source macros are reference
only and are never stored in application values. All nutrition is **estimated** (`testStatus: "estimated"`,
availability `estimated`); no value is claimed as verified laboratory or label data.

## 1. Actual engine nutrition and source discrepancy (all 20)

Engine batch = `computeNutritionBreakdown(recipe, recipe.servings).total` (stored rounded total);
engine serving = `.perServing` (stored rounded per-serving values). Δ compares the comparable basis
(batch for #21 and #22–#39; **per serving (2 balls)** for #40) and is calculated from the stored engine values:
`(engine − source) / source × 100`.

| # | Recipe id | Source kcal / P / C / F | Source basis | Engine batch kcal / P / C / F | Engine per serving kcal / P / C / F | Fiber per serving | Δ kcal (% ) | Δ P g (% ) | Δ C g (% ) | Δ F g (% ) |
|---|---|---|---|---|---|---|---|---|---|---|
| 21 | meaty-egg-cups | 240 / 22 / 3 / 15 | listed batch omits mince; default 2 servings | 332 / 32 / 4 / 21 | 166 / 16 / 2 / 11 | 0.5 g | +92 (+38.3 %) | +10 (+45.5 %) | +1 (+33.3 %) | +6 (+40.0 %) |
| 22 | butter-garlic-herb-chicken | 310 / 36 / 4 / 16 | 1 serving | 375 / 48 / 6 / 17 | 375 / 48 / 6 / 17 | 1.2 g | +65 (+21.0 %) | +12 (+33.3 %) | +2 (+50.0 %) | +1 (+6.3 %) |
| 23 | lemon-fried-chicken | 330 / 35 / 12 / 15 | 1 serving | 334 / 47 / 10 / 11 | 334 / 47 / 10 / 11 | 0.5 g | +4 (+1.2 %) | +12 (+34.3 %) | −2 (−16.7 %) | −4 (−26.7 %) |
| 24 | coconut-fried-chicken | 370 / 33 / 14 / 20 | 1 serving | 410 / 52 / 7 / 19 | 410 / 52 / 7 / 19 | 2.8 g | +40 (+10.8 %) | +19 (+57.6 %) | −7 (−50.0 %) | −1 (−5.0 %) |
| 25 | walnut-honey-chicken | 395 / 32 / 22 / 20 | 1 serving | 474 / 51 / 23 / 20 | 474 / 51 / 23 / 20 | 2.0 g | +79 (+20.0 %) | +19 (+59.4 %) | +1 (+4.5 %) | 0 (0 %) |
| 26 | chicken-breast-drumstick-leaves | 260 / 36 / 6 / 9 | 1 serving | 329 / 50 / 6 / 11 | 329 / 50 / 6 / 11 | 1.1 g | +69 (+26.5 %) | +14 (+38.9 %) | 0 (0 %) | +2 (+22.2 %) |
| 27 | chicken-mince-carrot-balls | 285 / 32 / 10 / 13 | 1 serving | 320 / 29 / 12 / 18 | 320 / 29 / 12 / 18 | 2.7 g | +35 (+12.3 %) | −3 (−9.4 %) | +2 (+20.0 %) | +5 (+38.5 %) |
| 28 | garlic-chilli-chicken | 325 / 35 / 11 / 15 | 1 serving | 356 / 50 / 14 / 11 | 356 / 50 / 14 / 11 | 2.0 g | +31 (+9.5 %) | +15 (+42.9 %) | +3 (+27.3 %) | −4 (−26.7 %) |
| 29 | chicken-bhuna-masala | 350 / 36 / 12 / 17 | 1 serving | 384 / 50 / 20 / 11 | 384 / 50 / 20 / 11 | 5.4 g | +34 (+9.7 %) | +14 (+38.9 %) | +8 (+66.7 %) | −6 (−35.3 %) |
| 30 | tandoori-chicken-pasta | 460 / 38 / 48 / 12 | 1 serving | 471 / 47 / 45 / 12 | 471 / 47 / 45 / 12 | 6.3 g | +11 (+2.4 %) | +9 (+23.7 %) | −3 (−6.3 %) | 0 (0 %) |
| 31 | chicken-noodle-soup | 310 / 30 / 32 / 7 | 1 serving | 361 / 44 / 33 / 5 | 361 / 44 / 33 / 5 | 5.4 g | +51 (+16.5 %) | +14 (+46.7 %) | +1 (+3.1 %) | −2 (−28.6 %) |
| 32 | peanut-dhaniya-anda-masala | 320 / 16 / 12 / 23 | 1 serving | 310 / 18 / 17 / 20 | 310 / 18 / 17 / 20 | 4.4 g | −10 (−3.1 %) | +2 (+12.5 %) | +5 (+41.7 %) | −3 (−13.0 %) |
| 33 | fried-salmon-potato-salad | 410 / 31 / 26 / 20 | 1 serving | 394 / 28 / 20 / 22 | 394 / 28 / 20 / 22 | 2.9 g | −16 (−3.9 %) | −3 (−9.7 %) | −6 (−23.1 %) | +2 (+10.0 %) |
| 34 | soya-potato-patties | 280 / 17 / 34 / 8 | 1 serving | 292 / 20 / 42 / 6 | 292 / 20 / 42 / 6 | 9.3 g | +12 (+4.3 %) | +3 (+17.6 %) | +8 (+23.5 %) | −2 (−25.0 %) |
| 35 | soya-pav-bhaji | 365 / 18 / 52 / 9 | 1 serving (whole batch) | 467 / 30 / 73 / 9 | 467 / 30 / 73 / 9 | 18.6 g | +102 (+27.9 %) | +12 (+66.7 %) | +21 (+40.4 %) | 0 (0 %) |
| 36 | chickpea-masala-rice | 390 / 13 / 66 / 8 | 1 serving | 367 / 13 / 62 / 9 | 367 / 13 / 62 / 9 | 10.7 g | −23 (−5.9 %) | 0 (0 %) | −4 (−6.1 %) | +1 (+12.5 %) |
| 37 | paneer-cheese-grill-sandwich | 385 / 20 / 32 / 19 | 1 serving | 430 / 23 / 30 / 24 | 430 / 23 / 30 / 24 | 4.5 g | +45 (+11.7 %) | +3 (+15.0 %) | −2 (−6.3 %) | +5 (+26.3 %) |
| 38 | chocolate-protein-porridge | 340 / 26 / 42 / 8 | 1 serving | 423 / 36 / 45 / 11 | 423 / 36 / 45 / 11 | 4.3 g | +83 (+24.4 %) | +10 (+38.5 %) | +3 (+7.1 %) | +3 (+37.5 %) |
| 39 | chocolate-chia-pudding | 260 / 10 / 28 / 12 | 1 serving | 291 / 10 / 38 / 14 | 291 / 10 / 38 / 14 | 10.1 g | +31 (+11.9 %) | 0 (0 %) | +10 (+35.7 %) | +2 (+16.7 %) |
| 40 | peanut-butter-choc-chip-balls | 210 / 8 / 18 / 12 | per 2 balls (1 serving); 2 servings/batch | 355 / 9 / 49 / 14 | 177 / 5 / 25 / 7 | 2.6 g | −33 (−15.7 %) | −3 (−37.5 %) | +7 (+38.9 %) | −5 (−41.7 %) |

**Measurement completeness:** 20/20 recipes resolve every line; 0 unresolved lines. All 20 have
`complete: true`, `confidence: "calculated"` and availability `estimated` for calories, protein, carbs, fat
and fiber. Line counts: 9,8,7,7,8,7,9,10,11,10,10,11,9,9,14,11,10,5,5,5. Fiber presence: every recipe includes
at least one fiber-carrying ingredient; fiber availability is `estimated`, not unavailable or zero-filled.

**Nutritional source coverage:** 100 % of lines resolve to catalog values; 10 new ingredients are USDA-backed
and 8 are provisional/label-required. Composite ingredients are estimate-grade until labels are recorded.
No source-reported macro is hardcoded into recipe records; placeholders are zeroed and `finalizeImported`
recomputes values from lines.

## 2. Resolution of the eight material discrepancies

Material defined as >20 % energy/protein difference on comparable basis or a serving-basis conflict.

| # | Discrepancy | Cause and resolution |
|---|---|---|
| 21 | +38 % kcal / +45 % P (stored) vs source | Source 240/22 matches eggs + whites + vegetables + oil and **omits the 60 g chicken mince**. Engine includes mince and explicit 20 g + 20 g vegetables. Engine 332/32 batch; 166/16 per 2-cup serving used. |
| 22 | +21 % kcal / +33 % P | 150 g chicken breast alone gives ~46.5 g P; source 36 g fits ~115 g chicken. Engine published values used. |
| 24 | +58 % P, +11 % kcal | 150 g chicken + 33 g egg white gives ~50 g P; source 33 g assumes ~100 g chicken/less coating. Source carbs 14 g exceed oat+coconut coating; engine 7 g C. |
| 25 | +20 % kcal / +59 % P | 150 g chicken + 15 g walnuts + 21 g honey yield 51 g P / 474 kcal; source 32 g P does not match the listed chicken. Engine values used. |
| 26 | +27 % kcal / +39 % P | 150 g chicken (46.5 g P) + 35 g moringa (3.3 g P); source 36 g fits ~105 g chicken. Engine values used. |
| 35 | +28 % kcal / +67 % P | **Dry vs cooked soya basis.** 30 g dry soya = 15.6 g P; source 18 g P fits ~30 g cooked soya (~10 g dry). Default retains 30 g uncooked soya + 50 g whole-wheat bread = 30.03 g complete protein. Source 18 g not accepted on default basis. |
| 38 | +24 % kcal / +39 % P | Default includes 200 ml milk and 30 g whey (423 kcal / 36 g P); source sits between water+whey and full milk+whey. Engine default used; whey label required. |
| 40 | −16 % kcal / −38 % P per 2 balls | Source “per 2 balls” includes whey; default is **no-whey** (177 kcal / 5 g rounded; raw 4.56 g P per 2 balls). Optional 15 g whey would raise batch (+60 kcal / +12 g P) but is excluded from default. |

All 20 discrepancies (including non-material) are tracked in `STAGE_P2_NUTRITION_RECONCILIATION.md`; the
implemented stored values match the deterministic engine output. The legacy 57-record correction register and
shared legacy values were not modified.

## 3. Serving, batch mass and yield integrity

All 20 use the existing `servings` scaling baseline. **18 recipes are single-serving** (#22–#39);
**#21 and #40 are two-serving batches**. No source quantity was divided. Batch mass below is an estimate from
the listed line quantities (including water where listed), **not a measured cooked yield**.

| # | id | Servings | Portion / yield definition | Estimated batch input mass | Piece count |
|---|---|---|---|---|---|
| 21 | meaty-egg-cups | 2 | 2 cups per serving; 4 cups/batch | ~273 g raw input; ~240 g cooked (est.) | 4 cups |
| 22 | butter-garlic-herb-chicken | 1 | 1 plate | 205.7 g | — |
| 23 | lemon-fried-chicken | 1 | 1 plate | 184 g | — |
| 24 | coconut-fried-chicken | 1 | 1 plate | 207 g | — |
| 25 | walnut-honey-chicken | 1 | 1 bowl | 226 g | — |
| 26 | chicken-breast-drumstick-leaves | 1 | 1 plate | 198.5 g | — |
| 27 | chicken-mince-carrot-balls | 1 | 1 snack plate | 238 g | 8 meatballs (est.) |
| 28 | garlic-chilli-chicken | 1 | 1 plate | 278.5 g | — |
| 29 | chicken-bhuna-masala | 1 | 1 bowl | 386.9 g | — |
| 30 | tandoori-chicken-pasta | 1 | 1 bowl | 333.3 g | — |
| 31 | chicken-noodle-soup | 1 | 1 large bowl | 860.8 g incl. 600 ml water | — |
| 32 | peanut-dhaniya-anda-masala | 1 | 1 plate, 2 eggs (4 halves) | 445.5 g incl. 120 ml water | 4 halves |
| 33 | fried-salmon-potato-salad | 1 | 1 plate, 1 fillet + potatoes | 264 g | 1 fillet |
| 34 | soya-potato-patties | 1 | 1 snack portion | 267.4 g listed; ~327 g cooked (est.) | 4 patties (est.) |
| 35 | soya-pav-bhaji | 1 | whole bhaji batch + 2 small pav | 717.5 g listed; ~780 g cooked (est.) | 2 pav |
| 36 | chickpea-masala-rice | 1 | 1 bowl (~380 g) | 382.6 g | — |
| 37 | paneer-cheese-grill-sandwich | 1 | 1 whole sandwich | 177.8 g | 1 sandwich |
| 38 | chocolate-protein-porridge | 1 | 1 bowl | 281.2 g | — |
| 39 | chocolate-chia-pudding | 1 | 1 jar | 204.6 g | — |
| 40 | peanut-butter-choc-chip-balls | 2 | 2 balls per serving; 4 balls/batch | 86 g (21.5 g/ball, est.) | 4 balls |

`STAGE_P3` tests call `computeNutrition`/`computeNutritionBreakdown` at **1, 2, 3, 4 and 6 servings** for
every new recipe: all complete, per-serving protein/calories invariant, and positive cost. Ingredient
quantities remain written for `recipe.servings`; scaling uses existing engine rules. Cooking temperature,
cooking time, marination time and chilling time are **not** scaled by serving count (all are fixed step text).

## 4. #35 Soya Pav Bhaji protein by ingredient (actual)

| Ingredient | Quantity | Protein (g) | Calories (kcal) |
|---|---|---|---|---|
| soya-chunks (dry) | 30 g | 15.60 | 103.5 |
| tomato | 200 g | 1.80 | 36.0 |
| onion | 120 g | 1.32 | 48.0 |
| cauliflower | 50 g | 0.95 | 12.5 |
| carrot | 55 g | 0.50 | 22.6 |
| capsicum | 40 g | 0.40 | 10.4 |
| peas | 40 g | 2.16 | 32.4 |
| ginger-garlic | 4 g | 0.14 | 4.8 |
| pav-bhaji-masala | 7.5 g | 0.75 | 22.5 |
| oil | 5 g | 0.00 | 44.2 |
| lemon | 15 g | 0.17 | 4.3 |
| whole-wheat-bread (pav) | 50 g | 6.25 | 126.0 |
| water | 100 ml | 0.00 | 0.0 |
| salt | 1 g | 0.00 | 0.0 |
| **Total (complete dish)** | — | **30.03** (engine raw) | **467** |

- Soya alone: **15.60 g** (not 18 g and not 30 g). Bread contributes **6.25 g**; all non-soya ingredients
  contribute **14.43 g**; complete dish retains **30.03 g** estimated protein.
- Source 18 g: **+12.03 g (+66.8 %)** above source on the complete-dish basis; matches a cooked-soya basis
  (~30 g cooked soya ≈ 10 g dry), not the required 30 g uncooked quantity. Engine complete-dish values are
  stored; the source 18 g is not claimed. No text states that 30 g dry soya has 30 g protein.

## 5. #34 borderline protein and recipe titles

- #34 raw unrounded protein **19.66 g < 20 g**; displayed rounded value is 20 g. It is **not tagged**
  `high-protein`, not on the High Protein shelf, and fails the default-eligible tag test. This resolves the P2
  borderline by using unrounded eligibility, as required.
- #35 complete dish raw **30.03 g**, tagged; #38 raw **36.15 g**, tagged, title retained as descriptive food
  name and calculated food composition supports it. #40 raw **4.56 g** per 2 balls, untagged and renamed.
- Actual new-recipe high-protein tags: **14** (#22–#31, #33, #35, #37, #38); not tagged: **6** (#21, #32,
  #34, #36, #39, #40).

## 6. Remaining uncertainty

- All 20 nutrition values are estimates: 8 new provisional ingredient profiles and existing legacy catalog
  values carry uncertainty; labels/FDC IDs are not available (see canonical evidence report).
- All cooked yields and per-ball/per-cup masses are estimates, not measured.
- No physical cooking test or nutrition-lab verification was performed.
