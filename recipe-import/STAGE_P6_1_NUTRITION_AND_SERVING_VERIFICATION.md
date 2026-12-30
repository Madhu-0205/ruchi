# STAGE P6.1 — NUTRITION AND SERVING VERIFICATION

Date: 2026-12-29
Scope: deterministic verification only. No nutrition value in the live catalog was changed and no recipe was added. All values are estimates unless explicitly marked verified; no physical cooking or laboratory measurement was done.

## 1. Method and basis

- Source macros are **source estimates**, shown for comparison only; they are never copied into recipe rows.
- Every line is mapped to an existing or conditionally approved canonical id and expressed in grams/ml using documented densities/piece masses (listed in `STAGE_P6_NUTRITION_AND_SERVING_AUDIT.md`). The calculation uses the same deterministic formula as `src/lib/engine/nutrition.ts`: sum `grams / 100 × per-100 g nutrient`, then divide by servings. Batch = full ingredient batch; per serving = batch ÷ servings.
- **All 35 recipes resolve every line** (0 unresolved lines) and carry fibre values. All are `complete: true` and `confidence: "calculated"` from catalog inputs, but the underlying new ingredient profiles are provisional unless listed as reference-based in the canonical evidence report. `testStatus` remains `"estimated"`.
- Profile changes from Stage P6: `paneer-low-fat` changed to label-based 160/18/2/9; `whole-wheat-chapati` changed to USDA proxy 294/11.8/47.1/7.4/4.4; new `soya-boiled` 138/21/13/0.2/5; #19 and #24 now use `soya-boiled` (boiled weights); #8 remains held and its dry-basis values are shown for reference only.
- Serving = 1 for all recipes, so **batch totals equal per-serving totals**. The "Per serving" column is rounded the way the engine displays it; exact 1-decimal batch values are in the batch column.
- High-protein eligibility uses the existing unrounded `proteinForEligibility` rule (`>= 20 g`). Quick eligibility uses the existing derived rule (`timeMin <= 20` total, including rest). Global thresholds are unchanged.

## 2. Reconciliation tables (all 35)

### Nutrition reconciliation table

| # | id | Source kcal / P / C / F | Batch calc kcal / P / C / F | Per serving (rounded) kcal / P / C / F / fibre | Abs diff kcal / P / C / F | % diff kcal / P / C / F | Complete | HP ≥20 (unrounded) | Quick ≤20 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `soya-keema-bhurji` | 290 / 30 / 22 / 8 | 285.5 / 26.6 / 34.4 / 5.7 | 286 / 27 / 34 / 6 / 10.4 | -4.5 / -3.4 / 12.4 / -2.3 | -1.5% / -11.3% / 56.4% / -28.9% | yes | yes | no |
| 2 | `besan-egg-white-omelette-wrap` | 345 / 31 / 32 / 9 | 381.5 / 30.7 / 36.9 / 12.4 | 381 / 31 / 37 / 12 / 4.5 | 36.5 / -0.3 / 4.9 / 3.4 | 10.6% / -0.9% / 15.4% / 38.1% | yes | yes | yes |
| 3 | `tofu-broccoli-teriyaki` | 315 / 24 / 21 / 15 | 330.8 / 26.8 / 18.7 / 17.7 | 331 / 27 / 19 / 18 / 2.8 | 15.8 / 2.8 / -2.3 / 2.7 | 5% / 11.7% / -10.9% / 18.2% | yes | yes | yes |
| 4 | `rajma-quinoa-khichdi` | 410 / 21 / 64 / 7 | 521 / 27.5 / 85.8 / 9.1 | 521 / 27 / 86 / 9 / 18.9 | 111 / 6.5 / 21.8 / 2.1 | 27.1% / 30.7% / 34.1% / 30.3% | yes | yes | no |
| 5 | `tandoori-chicken-tikka-bowl` | 330 / 44 / 12 / 11 | 411.7 / 60.1 / 11.3 / 13.1 | 412 / 60 / 11 / 13 / 2.6 | 81.7 / 16.1 / -0.7 / 2.1 | 24.8% / 36.5% / -6% / 19.2% | yes | yes | no |
| 6 | `curd-paneer-protein-rice` | 385 / 23 / 46 / 12 | 461.2 / 26.1 / 57.6 / 14 | 461 / 26 / 58 / 14 / 2.4 | 76.2 / 3.1 / 11.6 / 2 | 19.8% / 13.6% / 25.2% / 16.8% | yes | yes | yes |
| 7 | `lemon-coriander-egg-drop-soup` | 210 / 22 / 11 / 8 | 155.9 / 18 / 7.9 / 5.8 | 156 / 18 / 8 / 6 / 1.1 | -54.1 / -4 / -3.1 / -2.2 | -25.8% / -18.4% / -28.3% / -27.4% | yes | no | yes |
| 8 | `soya-oats-upma` | 340 / 26 / 44 / 6 | 362.3 / 23.8 / 49 / 8.1 | 362 / 24 / 49 / 8 / 11.6 | 22.3 / -2.2 / 5 / 2.1 | 6.6% / -8.5% / 11.4% / 34.2% | yes | yes | no |
| 9 | `peri-peri-chicken-sweet-potato` | 425 / 42 / 38 / 11 | 424.9 / 52.2 / 28.1 / 10.6 | 425 / 52 / 28 / 11 / 4.5 | -0.1 / 10.2 / -9.9 / -0.4 | 0% / 24.3% / -26% / -3.2% | yes | yes | yes |
| 10 | `kala-chana-pulao` (Kala Chana Pulao) | 415 / 19 / 68 / 7 | 474.7 / 16.1 / 85.5 / 8.8 | 475 / 16 / 85 / 9 / 12.5 | 59.7 / -2.9 / 17.5 / 1.8 | 14.4% / -15.3% / 25.7% / 25.7% | yes | no | no |
| 11 | `spinach-egg-white-shakshuka` | 245 / 26 / 14 / 9 | 273.1 / 25.5 / 19.8 / 11.2 | 273 / 25 / 20 / 11 / 5.2 | 28.1 / -0.5 / 5.8 / 2.2 | 11.5% / -2.1% / 41.1% / 25% | yes | yes | yes |
| 12 | `paneer-capsicum-kadhai` | 325 / 22 / 13 / 21 | 280.8 / 21.1 / 19.6 / 14.7 | 281 / 21 / 20 / 15 / 5.4 | -44.2 / -0.9 / 6.6 / -6.3 | -13.6% / -4% / 50.4% / -30% | yes | yes | yes |
| 13 | `zero-oil-chicken-keema-matar` | 340 / 43 / 16 / 11 | 382.2 / 36.7 / 25.2 / 15.9 | 382 / 37 / 25 / 16 / 6.8 | 42.2 / -6.3 / 9.2 / 4.9 | 12.4% / -14.7% / 57.4% / 44.2% | yes | yes | yes |
| 14 | `moong-dal-paneer-khichdi` | 430 / 28 / 52 / 12 | 632 / 31.8 / 77.5 / 22.4 | 632 / 32 / 78 / 22 / 10.3 | 202 / 3.8 / 25.5 / 10.4 | 47% / 13.4% / 49.1% / 86.4% | yes | yes | no |
| 15 | `garlic-herb-fish-zucchini` | 285 / 38 / 8 / 11 | 232.6 / 34.4 / 8.2 / 7.7 | 233 / 34 / 8 / 8 / 1.8 | -52.4 / -3.6 / 0.2 / -3.3 | -18.4% / -9.5% / 2.7% / -30% | yes | yes | yes |
| 16 | `tofu-sweet-corn-pepper-fry` | 310 / 21 / 26 / 14 | 311.1 / 23.2 / 21.8 / 16.4 | 311 / 23 / 22 / 16 / 2.5 | 1.1 / 2.2 / -4.2 / 2.4 | 0.4% / 10.3% / -16.1% / 17% | yes | yes | yes |
| 17 | `mushroom-chicken-rice` | 465 / 41 / 50 / 11 | 509.1 / 55.5 / 44.9 / 11.4 | 509 / 55 / 45 / 11 / 1.7 | 44.1 / 14.5 / -5.1 / 0.4 | 9.5% / 35.3% / -10.1% / 3.4% | yes | yes | no |
| 18 | `besan-paneer-chilla-pizza` | 360 / 26 / 28 / 15 | 457.8 / 27.1 / 38.7 / 21.3 | 458 / 27 / 39 / 21 / 5.2 | 97.8 / 1.1 / 10.7 / 6.3 | 27.2% / 4.1% / 38.2% / 42.2% | yes | yes | yes |
| 19 | `spicy-egg-soya-fried-rice` | 455 / 34 / 54 / 11 | 430 / 24.7 / 46.2 / 16.1 | 430 / 25 / 46 / 16 / 3.7 | -25 / -9.3 / -7.8 / 5.1 | -5.5% / -27.4% / -14.4% / 46.8% | yes | yes | no |
| 20 | `andhra-pepper-prawn-fry` | 265 / 36 / 9 / 9 | 283.1 / 45.3 / 15.4 / 5.5 | 283 / 45 / 15 / 6 / 2.8 | 18.1 / 9.3 / 6.4 / -3.5 | 6.8% / 25.8% / 70.7% / -38.8% | yes | yes | yes |
| 21 | `masoor-dal-spinach-curry` | 295 / 18 / 44 / 5 | 433.8 / 27.7 / 71 / 6.4 | 434 / 28 / 71 / 6 / 13.6 | 138.8 / 9.7 / 27 / 1.4 | 47.1% / 54.1% / 61.3% / 27.7% | yes | yes | yes |
| 22 | `chicken-hung-curd-shawarma-bowl` | 390 / 45 / 24 / 12 | 549.5 / 62.8 / 42.2 / 13.3 | 550 / 63 / 42 / 13 / 3.4 | 159.5 / 17.8 / 18.2 / 1.3 | 40.9% / 39.6% / 76% / 10.7% | yes | yes | yes |
| 23 | `oats-egg-white-dosa` (Oats & Egg White Dosa) | 290 / 24 / 36 / 5 | 268.3 / 17.1 / 36.4 / 5.4 | 268 / 17 / 36 / 5 / 4.5 | -21.7 / -6.9 / 0.4 / 0.4 | -7.5% / -28.6% / 1% / 7.3% | yes | no | yes |
| 24 | `soya-broccoli-garlic-stir-fry` | 255 / 28 / 22 / 6 | 151.8 / 13 / 15.9 / 5.2 | 152 / 13 / 16 / 5 / 4.8 | -103.2 / -15 / -6.1 / -0.8 | -40.5% / -53.7% / -27.7% / -13.5% | yes | no | yes |
| 25 | `egg-bhurji-whole-wheat-toast` | 365 / 25 / 34 / 14 | 437.5 / 29.6 / 40.7 / 18 | 437 / 30 / 41 / 18 / 6.9 | 72.5 / 4.6 / 6.7 / 4 | 19.9% / 18.4% / 19.6% / 28.9% | yes | yes | yes |
| 26 | `paneer-tikka-masala` | 355 / 24 / 16 / 22 | 514.3 / 30.8 / 22.2 / 33.9 | 514 / 31 / 22 / 34 / 3.9 | 159.3 / 6.8 / 6.2 / 11.9 | 44.9% / 28.4% / 38.9% / 54.1% | yes | yes | yes |
| 27 | `chicken-cabbage-stir-fry` | 315 / 40 / 14 / 11 | 351.8 / 31.9 / 17.9 / 17.9 | 352 / 32 / 18 / 18 / 5.8 | 36.8 / -8.1 / 3.9 / 6.9 | 11.7% / -20.3% / 27.9% / 62.8% | yes | yes | yes |
| 28 | `foxtail-millet-dal-pongal` (Foxtail Millet & Dal Pongal) | 370 / 17 / 58 / 7 | 384.3 / 18.1 / 60.9 / 7.3 | 384 / 18 / 61 / 7 / 11.9 | 14.3 / 1.1 / 2.9 / 0.3 | 3.9% / 6.3% / 4.9% / 5% | yes | no | no |
| 29 | `tofu-bhurji-peas-tomatoes` | 275 / 23 / 15 / 14 | 357.2 / 27.2 / 25.1 / 17.4 | 357 / 27 / 25 / 17 / 5.9 | 82.2 / 4.2 / 10.1 / 3.4 | 29.9% / 18.1% / 67.5% / 24.1% | yes | yes | yes |
| 30 | `chicken-lentil-dal-stew` | 410 / 44 / 36 / 9 | 534.9 / 61.4 / 46.5 / 11.4 | 535 / 61 / 47 / 11 / 9.8 | 124.9 / 17.4 / 10.5 / 2.4 | 30.5% / 39.5% / 29.2% / 26.6% | yes | yes | no |
| 31 | `peanut-butter-whey-overnight-oats` | 410 / 32 / 46 / 11 | 442.4 / 39.3 / 42.7 / 13.5 | 442 / 39 / 43 / 13 / 6.7 | 32.4 / 7.3 / -3.3 / 2.5 | 7.9% / 22.9% / -7.3% / 22.6% | yes | yes | no |
| 32 | `paneer-cocoa-mousse` | 270 / 22 / 18 / 12 | 295.2 / 24 / 24.8 / 12.9 | 295 / 24 / 25 / 13 / 1.8 | 25.2 / 2 / 6.8 / 0.9 | 9.3% / 9% / 37.8% / 7.6% | yes | yes | yes |
| 33 | `roasted-chana-peanut-chaat` | 320 / 17 / 38 / 11 | 349.7 / 17.2 / 49.2 / 11.5 | 350 / 17 / 49 / 12 / 13.8 | 29.7 / 0.2 / 11.2 / 0.5 | 9.3% / 1% / 29.5% / 4.8% | yes | no | yes |
| 34 | `honey-chilli-chicken-capsicum` | 365 / 39 / 26 / 11 | 425.3 / 52.3 / 27.8 / 11.3 | 425 / 52 / 28 / 11 / 1.9 | 60.3 / 13.3 / 1.8 / 0.3 | 16.5% / 34.1% / 7.1% / 2.8% | yes | yes | yes |
| 35 | `banana-whey-mug-cake` | 310 / 28 / 36 / 6 | 273.5 / 28 / 29.8 / 5.6 | 273 / 28 / 30 / 6 / 2.7 | -36.5 / 0 / -6.2 / -0.4 | -11.8% / -0.1% / -17.3% / -6% | yes | yes | yes |

### Per-serving line list (servings = 1; all lines scalable = true)

| # | id | Ingredient id × grams (batch = per serving) | Prep / cook / rest / total min |
|---|---|---|---|
| 1 | `soya-keema-bhurji` | soya-granules 45 g; onion 120 g; tomato 100 g; ginger-garlic 4 g; green-chili 5 g; cumin 1 g; turmeric 0.75 g; garam-masala 2 g; oil 4.5 g; coriander-leaves 5 g; salt 1 g; lemon 10 g | 5 / 8 / 8 / 21 |
| 2 | `besan-egg-white-omelette-wrap` | egg-white 132 g; egg 50 g; besan 16 g; onion 30 g; tomato 50 g; coriander-leaves 5 g; turmeric 0.75 g; salt 1 g; black-pepper 0.5 g; whole-wheat-chapati 45 g; oil 2.3 g | 5 / 7 / 0 / 12 |
| 3 | `tofu-broccoli-teriyaki` | tofu 150 g; broccoli 90 g; soy-sauce 16 g; honey 7 g; garlic 3 g; ginger 2 g; sesame-seeds 1.5 g; oil 4.5 g; water 30 g | 5 / 10 / 0 / 15 |
| 4 | `rajma-quinoa-khichdi` | rajma-cooked 90 g; quinoa 42 g; moong-dal 50 g; tomato 100 g; cumin 2.1 g; turmeric 1.5 g; garam-masala 2 g; ghee 4.5 g; water 360 g; salt 1 g | 5 / 12 / 8 / 25 |
| 5 | `tandoori-chicken-tikka-bowl` | chicken-breast 180 g; hung-curd 30 g; ginger-garlic 4 g; tandoori-masala 2.3 g; chili-powder 1 g; onion 40 g; capsicum 40 g; lemon 10 g; salt 1 g; oil 4.5 g; chaat-masala 0.7 g | 5 / 14 / 10 / 29 |
| 6 | `curd-paneer-protein-rice` | cooked-rice 160 g; hung-curd 100 g; paneer-low-fat 60 g; cucumber 150 g; mustard-seeds 1.5 g; curry-leaves 3 g; hing 0.1 g; dry-red-chilli 2 g; oil 2.3 g; salt 1 g | 6 / 4 / 0 / 10 |
| 7 | `lemon-coriander-egg-drop-soup` | egg-white 99 g; egg 50 g; water 480 g; carrot 8 g; cabbage 8 g; garlic 2 g; ginger 2 g; corn-flour 2.7 g; lemon 15 g; black-pepper 0.5 g; coriander-leaves 5 g; salt 1 g | 5 / 7 / 0 / 12 |
| 8 | `soya-oats-upma` | soya-granules 30 g; oats 40 g; onion 50 g; carrot 30 g; peas 20 g; mustard-seeds 1.5 g; curry-leaves 3 g; green-chili 5 g; turmeric 0.75 g; oil 4.5 g; water 240 g; salt 1 g | 5 / 8 / 8 / 21 |
| 9 | `peri-peri-chicken-sweet-potato` | chicken-breast 160 g; sweet-potato 120 g; peri-peri-seasoning 3.75 g; garlic 3 g; oil 4.5 g; salt 1 g; lemon 10 g; water 30 g | 5 / 15 / 0 / 20 |
| 10 | `kala-chana-pulao` | kala-chana-cooked 120 g; rice 50 g; onion 100 g; ginger-garlic 4 g; cumin 2.1 g; biryani-masala 2.5 g; turmeric 1.5 g; ghee 4.5 g; water 240 g; salt 1 g | 6 / 16 / 20 / 42 |
| 11 | `spinach-egg-white-shakshuka` | egg-white 132 g; egg 50 g; spinach 45 g; tomato 240 g; onion 60 g; garlic 3 g; cumin 1 g; chilli-flakes 0.5 g; oil 4.5 g; salt 1 g | 5 / 10 / 0 / 15 |
| 12 | `paneer-capsicum-kadhai` | paneer-low-fat 100 g; capsicum 75 g; onion 75 g; tomato 100 g; coriander-seeds 1.8 g; cumin 1 g; kasuri-methi 0.5 g; chili-powder 1 g; oil 4.5 g; salt 1 g | 5 / 10 / 0 / 15 |
| 13 | `zero-oil-chicken-keema-matar` | chicken-mince 180 g; peas 40 g; onion 100 g; tomato 100 g; ginger-garlic 12 g; cumin 1 g; coriander-powder 1.35 g; turmeric 1.5 g; garam-masala 2 g; salt 1 g; water 60 g | 5 / 15 / 0 / 20 |
| 14 | `moong-dal-paneer-khichdi` | moong-dal 50 g; rice 50 g; paneer 75 g; spinach 30 g; carrot 25 g; cumin 1 g; turmeric 0.75 g; hing 0.1 g; ghee 4.5 g; water 360 g; salt 1 g | 6 / 9 / 8 / 23 |
| 15 | `garlic-herb-fish-zucchini` | tilapia 160 g; zucchini 120 g; garlic 9 g; italian-herb-mix 0.5 g; black-pepper 0.5 g; lemon 10 g; oil 4.5 g; salt 1 g | 6 / 9 / 0 / 15 |
| 16 | `tofu-sweet-corn-pepper-fry` | tofu 130 g; sweet-corn 80 g; black-pepper 2.3 g; cumin 1 g; curry-leaves 3 g; soy-sauce 5.3 g; oil 4.5 g; salt 1 g | 5 / 10 / 0 / 15 |
| 17 | `mushroom-chicken-rice` | chicken-breast 150 g; mushroom 80 g; rice 50 g; hung-curd 30 g; garlic 3 g; black-pepper 1.15 g; oregano 0.5 g; butter 4.7 g; water 240 g; salt 1 g | 6 / 18 / 20 / 44 |
| 18 | `besan-paneer-chilla-pizza` | besan 46 g; paneer 60 g; tomato-sauce 30 g; onion 20 g; capsicum 20 g; sweet-corn 20 g; mozzarella 15 g; oregano 0.5 g; chilli-flakes 0.5 g; salt 1 g; oil 2.3 g | 6 / 9 / 0 / 15 |
| 19 | `spicy-egg-soya-fried-rice` | soya-boiled 30 g; egg 100 g; cooked-rice 120 g; spring-onion 20 g; carrot 20 g; cabbage 20 g; soy-sauce 16 g; chilli-sauce 6.5 g; oil 4.5 g; salt 1 g | 5 / 16 / 0 / 21 |
| 20 | `andhra-pepper-prawn-fry` | prawn 180 g; onion 100 g; ginger-garlic 4 g; black-pepper 3.45 g; fennel-seeds 1 g; turmeric 0.75 g; curry-leaves 3 g; oil 4.5 g; salt 1 g; lemon 10 g | 5 / 10 / 0 / 15 |
| 21 | `masoor-dal-spinach-curry` | masoor-dal 100 g; spinach 45 g; tomato 100 g; ginger-garlic 4 g; cumin 1 g; turmeric 0.75 g; chili-powder 1 g; oil 4.5 g; water 360 g; salt 1 g | 5 / 15 / 0 / 20 |
| 22 | `chicken-hung-curd-shawarma-bowl` | chicken-breast 170 g; hung-curd 30 g; garlic 3 g; garam-masala 1 g; lettuce 50 g; cucumber 50 g; tomato 50 g; pita-bread 60 g; oil 4.5 g; lemon 10 g; salt 1 g | 7 / 13 / 0 / 20 |
| 23 | `oats-egg-white-dosa` | oats 40 g; egg-white 99 g; rice-flour 10 g; cumin 0.5 g; green-chili 5 g; coriander-leaves 5 g; salt 1 g; water 60 g; oil 2.3 g | 5 / 7 / 0 / 12 |
| 24 | `soya-broccoli-garlic-stir-fry` | soya-boiled 40 g; broccoli 90 g; garlic 9 g; soy-sauce 16 g; black-pepper 1.15 g; chilli-flakes 0.5 g; oil 4.5 g; salt 1 g; water 30 g | 5 / 15 / 0 / 20 |
| 25 | `egg-bhurji-whole-wheat-toast` | egg 100 g; egg-white 66 g; onion 100 g; tomato 100 g; green-chili 5 g; coriander-leaves 5 g; turmeric 0.75 g; pav-bhaji-masala 1.25 g; whole-wheat-bread 56 g; oil 4.5 g; salt 1 g | 5 / 5 / 0 / 10 |
| 26 | `paneer-tikka-masala` | paneer 120 g; hung-curd 45 g; tomato 100 g; onion 100 g; ginger-garlic 4 g; tandoori-masala 2.3 g; chili-powder 1 g; kasuri-methi 1 g; oil 4.5 g; salt 1 g | 6 / 14 / 0 / 20 |
| 27 | `chicken-cabbage-stir-fry` | chicken-mince 160 g; cabbage 120 g; carrot 80 g; soy-sauce 16 g; ginger-garlic 4 g; vinegar 4.95 g; spring-onion 15 g; oil 4.5 g; black-pepper 0.5 g; salt 1 g | 6 / 12 / 0 / 18 |
| 28 | `foxtail-millet-dal-pongal` | foxtail-millet 45 g; moong-dal 50 g; black-pepper 1.15 g; cumin 1 g; ginger 3 g; curry-leaves 3 g; hing 0.1 g; ghee 4.5 g; water 420 g; salt 1 g | 6 / 10 / 8 / 24 |
| 29 | `tofu-bhurji-peas-tomatoes` | tofu 150 g; peas 40 g; onion 100 g; tomato 100 g; turmeric 0.75 g; cumin 1 g; garam-masala 1 g; oil 4.5 g; coriander-leaves 5 g; salt 1 g | 5 / 8 / 0 / 13 |
| 30 | `chicken-lentil-dal-stew` | chicken-breast 150 g; masoor-dal 50 g; carrot 80 g; tomato 100 g; ginger-garlic 4 g; cumin 1 g; turmeric 1.5 g; garam-masala 2 g; oil 4.5 g; water 420 g; salt 1 g | 7 / 10 / 8 / 25 |
| 31 | `peanut-butter-whey-overnight-oats` | oats 40 g; whey-protein 30 g; peanut-butter 16 g; skimmed-milk 154.5 g; chia-seeds 4 g; cinnamon 0.3 g | 5 / 0 / 480 / 485 |
| 32 | `paneer-cocoa-mousse` | paneer-low-fat 120 g; cocoa-powder 5.4 g; honey 21 g; milk 38 g; vanilla-extract 1.2 g; salt 0.3 g | 5 / 0 / 15 / 20 |
| 33 | `roasted-chana-peanut-chaat` | roasted-chana 60 g; peanut 15 g; onion 40 g; tomato 50 g; cucumber 50 g; green-chili 5 g; chaat-masala 1.35 g; cumin 1 g; lemon 10 g; coriander-leaves 5 g; salt 1 g | 8 / 0 / 0 / 8 |
| 34 | `honey-chilli-chicken-capsicum` | chicken-breast 160 g; capsicum 40 g; onion 40 g; honey 21 g; soy-sauce 16 g; chilli-sauce 6.5 g; garlic 3 g; sesame-seeds 1.5 g; oil 4.5 g; salt 1 g | 5 / 10 / 0 / 15 |
| 35 | `banana-whey-mug-cake` | banana 60 g; whey-protein 30 g; oat-flour 12 g; baking-powder 1 g; milk 38 g; dark-chocolate-chips 5 g | 3 / 2 / 0 / 5 |

## 3. Material discrepancy explanations

Material means a large absolute and percentage gap for a macro (roughly ≥25% or a notable protein/calorie difference). Source estimates are not used. The calculated values follow from the source quantities and catalog profiles.

| # | Main explanation of difference |
|---|---|
| 1 | Carbs +56% and fat −29%: 120 g onion + 100 g tomato contribute more carbohydrate than the source estimate; oil/fat is lower. Protein is close (−11%). |
| 2 | Fat +38%: whole egg + whole 45 g chapati + oil; source fat estimate is low. Protein nearly matches. |
| 4 | kcal +27%, P +31%, C +34%: 90 g boiled rajma + 42 g raw quinoa + 50 g dry moong dal with tomato is a larger grain/legume bowl than the source estimate. |
| 5 | kcal +25%, P +36%: 180 g chicken breast + 30 g hung curd is well above the source estimate. |
| 6 | kcal +20%, C +25%: label low-fat paneer + 160 g cooked rice + 100 g hung curd; source estimate is rough. P still strong at 26.1 g. |
| 7 | kcal −26%, P −18%: 3 egg whites + 1 whole egg + small cornflour/veg is lighter than source estimate. 18.0 g P is below 20 g. |
| 8 | **Held.** Dry-basis reference: kcal +7%, P −9%. If 30 g is soaked/squeezed weight, protein would be far lower. State must be confirmed before nutrition is final. |
| 9 | P +24%, C −26%: 160 g chicken breast drives protein; 120 g sweet potato gives less carbohydrate than the source estimate. |
| 10 | C +26%, P −15%: 120 g boiled kala chana + 50 g dry rice (about 100 g soaked) + onion; source estimate understates carbohydrate. 16.1 g P is below the high-protein threshold. |
| 12 | kcal −14%, fat −30%, C +50%: low-fat paneer label (9 g fat/100 g) is leaner than the source assumption; tomato/onion add carbohydrate. P close (−4%). |
| 13 | C +57%, fat +44%: onion/tomato/peas and chicken-mince fat exceed source estimate; protein close (−15%). |
| 14 | kcal +47%, P +13%, C +49%, fat +86%: 75 g regular paneer (22 g fat/100 g) + 4.5 g ghee + 50 g moong + 50 g rice cannot fit 430 kcal/12 g fat. Calculated 632 kcal is a large bowl; portion reviewed as one meal. |
| 15 | kcal −18%, fat −30%: raw tilapia (1.7 g fat/100 g) + 4.5 g oil is leaner than source estimate; P close (−10%). |
| 17 | P +35%: 150 g chicken breast is high in protein; source estimate is low. |
| 18 | kcal +27%, C +38%, fat +42%: 46 g besan + 60 g paneer + 15 g mozzarella + oil exceed the source estimate; veg quantities are estimated. |
| 19 | P −27%, kcal −5.5%: source says 30 g **boiled** soya; its protein is about 6.3 g at 138 kcal/21 g P per 100 g, not 15.6 g dry. With 2 eggs + 120 g cooked rice the total is 24.7 g P, still ≥20. Fat +47% from eggs/oil. |
| 20 | C +71%, fat −39%: 100 g onion adds carbohydrate; prawns are very lean (99 kcal/0.3 g fat/100 g) plus 4.5 g oil. Source estimate rough. |
| 21 | kcal +47%, P +54%, C +61%: 100 g dry masoor dal alone is 352 kcal/25 g P. The source estimate of 295 kcal/18 g P is inconsistent with that dry quantity; 434 kcal is a large dal bowl. |
| 22 | kcal +41%, P +40%, C +76%: 170 g chicken + 60 g pita + 30 g hung curd + oil/veg far exceed source estimate; salad amounts are estimated. |
| 23 | P −29%, kcal −7.5%: 3 egg whites (99 g) + 40 g oats + 10 g rice flour gives 17.1 g P, not 24 g. Rename removes high-protein claim. |
| 24 | kcal −40%, P −54%: source says 40 g **boiled & squeezed** soya chunks. Boiled soya at 138 kcal/21 g P per 100 g contributes about 55 kcal/8.4 g P, not dry-soya concentration. Quantity was preserved; no change made to match the source 28 g P. Result is a 152 kcal / 13.0 g P light plate, not high-protein eligible. |
| 25 | kcal +20%, fat +29%: 2 whole eggs + 2 whites (166 g) + 2 slices whole-wheat bread + oil exceed source estimate. |
| 26 | kcal +45%, P +28%, C +39%, fat +54%: 120 g regular paneer alone is about 355 kcal and 26 g fat; adding 45 g hung curd + oil makes 514 kcal. Source 355 kcal/22 g fat is inconsistent with listed paneer amount. |
| 27 | P −20%, fat +63%: chicken mince at 160 g has less protein and more fat than the source assumption; default could be breast strips but that changes identity/nutrition. |
| 29 | kcal +30%, P +18%, C +68%: 150 g tofu + 40 g peas + oil/veg exceed source estimate; source carbs are low. |
| 30 | kcal +31%, P +40%, C +29%: 150 g chicken breast + 50 g dry masoor dal + oil/veg; source estimate is low. |
| 31 | P +23%, kcal +8%: 30 g whey (provisional 80 g P/100 g) + 16 g peanut butter. Whey profile/scoop is provisional; result may change with actual product. |
| 32 | C +38%, kcal +9%, P +9%: label low-fat paneer + 21 g honey + cocoa/milk; source carbs underestimate honey/milk/cocoa. 24.0 g P supports High-Protein title. |
| 33 | C +30%, kcal +9%: 60 g roasted chana + onion/tomato/cucumber adds carbohydrate; P close (17.2 g, below 20). |
| 34 | kcal +17%, P +34%: 160 g chicken breast + 21 g honey exceed source estimate; P high. |
| 35 | kcal −12%, C −17%, P matches: 30 g whey + 60 g banana + 12 g oat flour; source estimate assumes a slightly larger carb portion/scoop. P 28.0 g supports title. |

Notes:
- Several source macro lines appear inconsistent with the listed quantities (especially #14, #21, #26). The engine output is not adjusted to fit them. Dietitian/label verification is still needed before calling any profile verified.
- All 35 fibre values are present. Fibre depends on new profiles; provisional fibre values carry the same uncertainty as the profile.

## 4. Serving, yield and portion review

- **Serving count:** 1 for all 35. Every source ingredient list is a single-portion list and no source recipe states a serving count.
- **Portion definition (estimated, not physically measured):** #1 bowl/plate; #2 wrap; #3 plate; #4 bowl; #5 bowl; #6 bowl; #7 bowl; #8 bowl (held); #9 plate; #10 bowl; #11 pan/plate; #12 plate; #13 bowl; #14 large bowl (highest energy, still one meal); #15 plate; #16 plate; #17 bowl; #18 chilla; #19 bowl; #20 plate; #21 bowl; #22 bowl; #23 dosa; #24 light plate (152 kcal, smaller portion); #25 plate; #26 bowl; #27 bowl; #28 bowl; #29 plate; #30 bowl; #31 jar; #32 dessert bowl; #33 chaat bowl; #34 plate; #35 mug cake.
- Each recipe should store `servings: 1` and an estimated `yield` such as `{ amount: 1, unit: "servings", label: "One bowl (estimated)" }`. No measured yield is claimed.
- All 35 line lists in Section 2 are the original source batch quantities converted to grams; because servings = 1 they are also the per-serving quantities. No source quantity was divided or silently scaled.

## 5. Scaling verification (1, 2, 3, 4 and 6 servings)

- `People` type in the app is `1 | 2 | 3 | 4 | 6`; all five counts are supported.
- All proposed lines are marked `scalable: true`, consistent with the Stage P3 imported batch. `servingFactor` = `servings / 1`; therefore batch totals scale linearly ×1, ×2, ×3, ×4, ×6 and per-serving kcal/P/C/F/fibre stay constant. This was verified arithmetically for all 35 recipes at all five serving counts (all true; no deviation).
- Do **not** mechanically scale cooking temperatures, resting times, cooking durations or step `durationMin`: the engine scales quantities in list/steps only, and `timeMin`/`prepMin`/`cookMin`/`restMin` stay at the single-batch values. Larger servings may need a larger pan, longer cooking or batch cooking; those adjustments are left to the cook/user and are not claimed tested.
- Existing non-scalable behavior (non-scalable spices/oil capped at 1.5× above two servings) is not triggered because no line is marked non-scalable here. If the owner later wants spice caps, per-serving nutrition would change at higher servings; that is not proposed.

## 6. Completeness and confidence

| Check | Result |
|---|---|
| Recipes calculated | 35 (34 approved + #8 held) |
| Unresolved lines | 0 |
| Nutrition complete | 35/35 (100%) |
| Fibre present | 35/35 |
| Confidence label from engine when implemented | `calculated` from catalog inputs; underlying profiles provisional except verified references listed in canonical evidence |
| Physical cooking test | none; `testStatus: "estimated"` |
| Source macro agreement | not required; discrepancies documented above (large gaps for #5, #14, #21, #22, #24, #26) |
| High-protein eligible (unrounded ≥20 g) | 29 of 35; 28 of 34 approved; not eligible: #7, #10, #23, #24, #28, #33 |
| Quick eligible (total ≤20 min) | 24 of 35 (same 24 among approved; #8 not quick) |
