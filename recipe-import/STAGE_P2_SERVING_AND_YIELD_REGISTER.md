# STAGE P2 — SERVING AND YIELD REGISTER (all 20 recipes assessed individually)

Date: 2026-12-24
Status: **Proposed model only. No recipe row written. Owner approval D-15 required.**
The Stage P1 universal two-serving assumption is **rejected**. Each source batch is assessed on its own
evidence. Recipe rows store grams (or ml for water/milk) so the engine resolves every line; cups cannot be
resolved by the engine (`householdCapacities` is empty).

## 1. Model rules used

1. `recipe.servings` is the **scaling baseline** (existing RUCHI model; ingredients are written for
   `recipe.servings` and `computeNutrition` divides by servings). No parallel serving system is introduced.
2. `servings` = the number of portions the **source batch** makes. The source states no serving count for any
   recipe; the only explicit portion clue is #40 "(per 2 balls)".
3. For 18 recipes the source list matches its stated macros as **one portion** → `servings: 1`, quantities kept
   as written (converted to grams/ml). No division by two anywhere.
4. #21 makes 4 egg cups → proposed **2 servings of 2 cups** → `servings: 2`, quantities = source list.
5. #40 makes 4 balls → **2 servings of 2 balls** → `servings: 2`, quantities = source list.
6. Cooking temperatures, cooking times and refrigeration times are never scaled by servings.
7. Every estimated quantity is marked **(est.)**.

## 2. Per-recipe serving, yield, mass and nutrition table

Nutrition: batch totals and per-serving values with fiber, computed with the proposed 18 ingredient profiles
(one arithmetic per line: grams/100 × per-100 g value). Engine snapshots round kcal/P/C/F to whole numbers and
fiber to 1 decimal; values here show the unrounded totals (1 decimal) used in the reconciliation.

| # | Recipe (id) | Original source quantities | Batch yield | Servings | Serving definition | Serving mass | Pieces / serving | Nutrition per batch (kcal / P / C / F / fiber) | Nutrition per serving | Yield field (proposed) |
|---|---|---|---|---|---|---|---|---|---|---|
| 21 | Meaty Egg Cups (`meaty-egg-cups`) | 2 eggs, 2 whites, 60 g mince, spinach/capsicum (no amounts), salt/pepper/oregano, ½ tsp oil | 4 egg cups, source list | **2** | 2 egg cups | 136.5 g input (est.; ~120 g cooked) | **2 cups** | 331.7 / 31.5 / 4.2 / 21.2 / 1.1 | 165.9 / 15.8 / 2.1 / 10.6 / 0.6 | `{amount:4, unit:"pieces", label:"Four egg cups (two servings of two cups, estimated)"}` |
| 22 | Butter Garlic Herb Chicken (`butter-garlic-herb-chicken`) | 150 g breast, 1 tbsp butter, 1 tbsp garlic, ½ tsp herbs, pepper/salt, parsley/coriander, squeeze lemon | 1 plate, source list | **1** | 1 plate | 205.7 g | — | 374.9 / 47.7 / 6.5 / 17.1 / 1.2 | 374.9 / 47.7 / 6.5 / 17.1 / 1.2 | `{amount:1, unit:"servings", label:"One plate (estimated)"}` |
| 23 | Lemon Fried Chicken (`lemon-fried-chicken`) | 150 g strips, 1 tbsp lemon juice + zest, 1 tbsp cornflour, 1 tsp ginger-garlic, ½ tsp pepper, salt, 1 tsp oil | 1 plate, source list | **1** | 1 plate | 184 g | — | 333.6 / 46.9 / 10.3 / 10.5 / 0.5 | 333.6 / 46.9 / 10.3 / 10.5 / 0.5 | `{amount:1, unit:"servings", label:"One plate (estimated)"}` |
| 24 | Coconut Fried Chicken (`coconut-fried-chicken`) | 150 g tenders, 1 egg white, 2 tbsp desiccated coconut + 1 tbsp oats, ½ tsp chilli, salt, 1 tsp oil | 1 plate, source list | **1** | 1 plate | 207 g | — | 410.3 / 51.7 / 6.9 / 18.7 / 2.8 | 410.3 / 51.7 / 6.9 / 18.7 / 2.8 | `{amount:1, unit:"servings", label:"One plate (estimated)"}` |
| 25 | Walnut Honey Chicken (`walnut-honey-chicken`) | 150 g cubes, 15 g walnuts, 1 tbsp honey, 1 tbsp soy, 1 tsp garlic, 1 tsp oil, chilli flakes, spring onion | 1 bowl, source list | **1** | 1 bowl | 226 g | — | 474.2 / 50.7 / 22.7 / 20.5 / 2.0 | 474.2 / 50.7 / 22.7 / 20.5 / 2.0 | `{amount:1, unit:"servings", label:"One bowl (estimated)"}` |
| 26 | Chicken Breast With Drumstick Leaves (`chicken-breast-drumstick-leaves`) | 150 g breast, 1 cup moringa leaves, 1 tsp ginger-garlic, ½ tsp turmeric, 1 tsp pepper/chilli, 1 tsp oil, salt | 1 plate, source list | **1** | 1 plate | 198.5 g | — | 328.6 / 50.3 / 6.2 / 11.0 / 1.1 | 328.6 / 50.3 / 6.2 / 11.0 / 1.1 | `{amount:1, unit:"servings", label:"One plate (estimated)"}` |
| 27 | Chicken Mince Carrot Balls (`chicken-mince-carrot-balls`) | 150 g mince, ½ cup carrot, 1 tbsp onion, 1 tsp ginger-garlic, 1 tbsp oats/besan, ½ tsp garam masala, salt, coriander | 6–8 meatballs (proposed 8), source list | **1** | 1 plate of meatballs | 238 g | 8 meatballs (est.) | 319.9 / 28.6 / 11.6 / 17.8 / 2.7 | 319.9 / 28.6 / 11.6 / 17.8 / 2.7 | `{amount:8, unit:"pieces", label:"About eight small meatballs (estimated)"}` |
| 28 | Easy Garlic Chilli Chicken (`garlic-chilli-chicken`) | 150 g cubes, 1 tbsp garlic, 2 green chillies, ½ cup capsicum+onion, 1 tbsp soy, 1 tsp chilli sauce, ½ tsp pepper, 1 tsp oil, salt | 1 plate, source list | **1** | 1 plate | 278.5 g | — | 356.3 / 49.6 / 13.7 / 10.8 / 2.0 | 356.3 / 49.6 / 13.7 / 10.8 / 2.0 | `{amount:1, unit:"servings", label:"One plate (estimated)"}` |
| 29 | Chicken Bhuna Masala (`chicken-bhuna-masala`) | 150 g chicken pieces, 1 onion, 1 tomato pureed, 1 tsp ginger-garlic, 1 tsp coriander powder, ½ tsp turmeric, 1 tsp Kashmiri chilli, ½ tsp garam masala, kasuri methi, 1 tsp oil/ghee, salt | 1 bowl, source list | **1** | 1 bowl | 386.9 g | — | 383.9 / 49.8 / 19.8 / 11.5 / 5.4 | 383.9 / 49.8 / 19.8 / 11.5 / 5.4 | `{amount:1, unit:"servings", label:"One bowl (estimated)"}` |
| 30 | Tandoori Chicken Pasta (`tandoori-chicken-pasta`) | 120 g chicken breast, 50 g pasta, 2 tbsp curd, 1 tsp tandoori masala, ½ cup tomato puree, 1 tsp garlic, 1 tsp oil, oregano, chilli flakes, salt | 1 bowl, source list | **1** | 1 bowl | 333.3 g | — | 470.5 / 47.2 / 44.6 / 12.2 / 6.3 | 470.5 / 47.2 / 44.6 / 12.2 / 6.3 | `{amount:1, unit:"servings", label:"One bowl (estimated)"}` |
| 31 | One-Pot Chicken Noodle Soup (`chicken-noodle-soup`) | 120 g chicken breast, 35 g noodles, 2.5 cups water/stock, ½ cup carrot+cabbage, 1 tsp ginger-garlic, 1 tsp soy, pepper, spring onion, salt | 1 large bowl, source list | **1** | 1 large bowl | 860.8 g (incl. 600 ml water) | — | 360.6 / 43.5 / 33.3 / 5.4 / 5.4 | 360.6 / 43.5 / 33.3 / 5.4 / 5.4 | `{amount:1, unit:"servings", label:"One large bowl (estimated)"}` |
| 32 | Peanut Dhaniya Anda Masala (`peanut-dhaniya-anda-masala`) | 2 boiled eggs, 1 tbsp roasted peanut powder, 2 tbsp coriander paste, 1 small onion, 1 tomato, ½ tsp turmeric, 1 tsp oil, salt | 1 plate (2 eggs in masala), source list | **1** | 1 plate | 445.5 g (incl. 120 ml water) | 1 egg? no — 2 egg halves × 2 = 4 halves = 2 eggs | 309.8 / 17.6 / 16.8 / 20.4 / 4.4 | 309.8 / 17.6 / 16.8 / 20.4 / 4.4 | `{amount:1, unit:"servings", label:"One plate with two eggs (estimated)"}` |
| 33 | Fried Salmon With Potato Salad (`fried-salmon-potato-salad`) | 120 g salmon, 100 g boiled potatoes, 1 tbsp hung curd/Greek yogurt, ½ tsp mustard, dill/coriander, lemon, pepper, salt, 1 tsp olive oil | 1 plate, source list | **1** | 1 plate | 264 g | 1 salmon fillet + potatoes | 393.6 / 28.2 / 20.1 / 22.1 / 2.9 | 393.6 / 28.2 / 20.1 / 22.1 / 2.9 | `{amount:1, unit:"servings", label:"One plate (estimated)"}` |
| 34 | Soya Potato Patties (`soya-potato-patties`) | 30 g soya chunks, 100 g boiled potato, 1 onion, 1 tsp garlic, 1 tsp green chilli, 1 tsp coriander powder, 1 tsp garam masala, 5 g ghee, salt | 4 patties, source list | **1** | 4 patties (one snack portion) | 267.4 g listed; ~327 g cooked (est.) | 4 patties (est.) | 291.6 / 19.7 / 41.8 / 5.9 / 9.3 | 291.6 / 19.7 / 41.8 / 5.9 / 9.3 | `{amount:4, unit:"pieces", label:"Four pan-roasted patties (estimated)"}` |
| 35 | Soya Pav Bhaji (`soya-pav-bhaji`) | 30 g soya chunks, 2 tomatoes, 1 onion, ½ cup cauliflower+carrot+capsicum, ¼ cup peas, ginger-garlic, 1 tbsp pav bhaji masala, 1 tsp oil, lemon, 50 g whole-wheat pav | 1 plate (bhaji + 2 small pav), source list | **1** | whole batch | 717.5 g listed; ~780 g cooked (est.) | 2 small pav (50 g) | 467.2 / 30.0 / 72.9 / 8.6 / 18.6 | 467.2 / 30.0 / 72.9 / 8.6 / 18.6 | `{amount:1, unit:"servings", label:"One plate with two small whole-wheat pav (estimated)"}` |
| 36 | Chickpea Masala Rice (`chickpea-masala-rice`) | ½ cup cooked rice, ½ cup boiled chickpeas, 1 onion & tomato, 1 tsp ginger-garlic, 1 tsp cumin, ½ tsp turmeric, 1 tsp chole/garam masala, 1 tsp oil, salt, coriander | 1 bowl, source list | **1** | 1 bowl | 382.6 g | — | 366.8 / 12.5 / 62.2 / 8.5 / 10.7 | 366.8 / 12.5 / 62.2 / 8.5 / 10.7 | `{amount:380, unit:"g", label:"One bowl, about 380 g (estimated)"}` |
| 37 | Paneer Cheese Grill Sandwich (`paneer-cheese-grill-sandwich`) | 2 bread slices, 60 g paneer, 15 g cheese, onion & capsicum, ½ tsp oregano, chilli flakes, pepper, 1 tsp butter, salt | 1 sandwich, source list | **1** | 1 whole sandwich | 177.8 g | 1 sandwich (2 slices) | 430.3 / 23.4 / 30.3 / 24.1 / 4.5 | 430.3 / 23.4 / 30.3 / 24.1 / 4.5 | `{amount:1, unit:"servings", label:"One grilled sandwich (estimated)"}` |
| 38 | High-Protein Chocolate Porridge (`chocolate-protein-porridge`) | 40 g oats, 200 ml milk, 1 scoop chocolate whey, 1 tsp honey, salt | 1 bowl, source list | **1** | 1 bowl | 281.2 g | — | 423.4 / 36.2 / 45.4 / 11.4 / 4.3 | 423.4 / 36.2 / 45.4 / 11.4 / 4.3 | `{amount:1, unit:"servings", label:"One bowl (estimated)"}` |
| 39 | Chocolate Chia Seed Pudding (`chocolate-chia-pudding`) | 2 tbsp chia, 150 ml milk, 1 tbsp cocoa, 1 tbsp honey, ¼ tsp vanilla | 1 pudding jar, source list | **1** | 1 jar/bowl | 204.6 g | — | 291.1 / 10.1 / 38.0 / 13.6 / 10.1 | 291.1 / 10.1 / 38.0 / 13.6 / 10.1 | `{amount:1, unit:"servings", label:"One pudding jar (estimated)"}` |
| 40 | Peanut Butter & Chocolate Chip Energy Balls (`peanut-butter-choc-chip-balls`) | 1 tbsp peanut butter, 30 g oats, 1 tbsp honey, 1 tbsp dark chocolate chips, optional ½ scoop whey, splash milk | 4 balls (no whey), source list | **2** | 2 balls | 43 g (21.5 g per ball) | **2 balls** | 354.7 / 9.1 / 49.2 / 14.3 / 5.2 | 177.4 / 4.6 / 24.6 / 7.2 / 2.6 | `{amount:4, unit:"pieces", label:"Four energy balls (two servings of two balls)"}` |

Note on #32 "pieces per serving": the source lists 2 boiled eggs, halved → 4 halves = 2 whole eggs per serving.

## 3. Proposed implementation line quantities (grams / ml)

These are the exact lines proposed for `recipes-m.ts`. All lines resolve in the engine (grams exact; ml for
water/milk resolves through the catalog densities: water 1.00, milk 1.02). No cup/tbsp/tsp lines are used.

| # | Proposed recipe lines (`ingredientId: qty unit`) |
|---|---|
| 21 | egg 100 g (2 count equivalent); egg-white 66 g; chicken-mince 60 g; spinach 20 g; capsicum 20 g; oil 5 g; salt 1 g; black-pepper 0.5 g; oregano 0.5 g |
| 22 | chicken-breast 150 g; butter 14.2 g; garlic 9 g; italian-herb-mix 0.5 g; black-pepper 1 g; salt 1 g; coriander-leaves 5 g; lemon 25 g |
| 23 | chicken-breast 150 g; lemon 15 g; corn-flour 7.95 g; ginger-garlic 4 g; black-pepper 1 g; salt 1 g; oil 5 g |
| 24 | chicken-breast 150 g; egg-white 33 g; dry-coconut 12 g; oats 5 g; chili-powder 1 g; salt 1 g; oil 5 g |
| 25 | chicken-breast 150 g; walnuts 15 g; honey 21 g; soy-sauce 16 g; garlic 3 g; oil 5 g; chilli-flakes 1 g; spring-onion 15 g |
| 26 | chicken-breast 150 g; moringa-leaves 35 g; ginger-garlic 4 g; turmeric 1.5 g; black-pepper 2 g; oil 5 g; salt 1 g |
| 27 | chicken-mince 150 g; carrot 55 g; onion 10 g; ginger-garlic 4 g; besan 7 g; garam-masala 1 g; salt 1 g; coriander-leaves 5 g; oil 5 g |
| 28 | chicken-breast 150 g; garlic 9 g; green-chili 10 g; capsicum 40 g; onion 40 g; soy-sauce 16 g; chilli-sauce 6.5 g; black-pepper 1 g; oil 5 g; salt 1 g |
| 29 | chicken-breast 150 g; onion 120 g; tomato 100 g; ginger-garlic 4 g; coriander-powder 1.4 g; turmeric 1.5 g; chili-powder 2 g; garam-masala 1 g; kasuri-methi 1 g; oil 5 g; salt 1 g |
| 30 | chicken-breast 120 g; whole-wheat-pasta 50 g; curd 31 g; tandoori-masala 2.3 g; tomato 120 g; garlic 3 g; oil 5 g; oregano 0.5 g; chilli-flakes 0.5 g; salt 1 g |
| 31 | chicken-breast 120 g; whole-wheat-noodles 35 g; water 600 ml; carrot 40 g; cabbage 40 g; ginger-garlic 4 g; soy-sauce 5.3 g; black-pepper 0.5 g; spring-onion 15 g; salt 1 g |
| 32 | egg 100 g (2 count equivalent); peanut 8 g; coriander-leaves 20 g; green-chili 5 g; ginger 5 g; onion 80 g; tomato 100 g; turmeric 1.5 g; oil 5 g; salt 1 g; water 120 ml |
| 33 | salmon 120 g; potato 100 g; hung-curd 15 g; mustard-sauce 2.5 g; coriander-leaves 5 g; lemon 15 g; black-pepper 0.5 g; salt 1 g; oil 5 g |
| 34 | soya-chunks 30 g; potato 100 g; onion 120 g; garlic 3 g; green-chili 5 g; coriander-powder 1.4 g; garam-masala 2 g; ghee 5 g; salt 1 g |
| 35 | soya-chunks 30 g; tomato 200 g; onion 120 g; cauliflower 50 g; carrot 55 g; capsicum 40 g; peas 40 g; ginger-garlic 4 g; pav-bhaji-masala 7.5 g; oil 5 g; lemon 15 g; whole-wheat-bread 50 g; water 100 ml; salt 1 g |
| 36 | cooked-rice 80 g; chickpeas-cooked 82 g; onion 100 g; tomato 100 g; ginger-garlic 4 g; cumin 2.1 g; turmeric 1.5 g; garam-masala 2 g; oil 5 g; salt 1 g; coriander-leaves 5 g |
| 37 | whole-wheat-bread 56 g; paneer 60 g; cheese 15 g; onion 20 g; capsicum 20 g; oregano 0.5 g; chilli-flakes 0.5 g; black-pepper 0.5 g; butter 4.75 g; salt 0.5 g |
| 38 | oats 40 g; milk 200 ml; whey-protein 30 g; honey 7 g; salt 0.2 g |
| 39 | chia-seeds 24 g; milk 150 ml; cocoa-powder 5.4 g; honey 21 g; vanilla-extract 1.2 g |
| 40 | peanut-butter 16 g; oats 30 g; honey 21 g; dark-chocolate-chips 14 g; milk 5 g |

## 4. Measurement evidence and conversion table

| Conversion | Assumed | Basis / confidence |
|---|---|---|
| 1 whole egg | 50 g | catalog piece mass (USDA) |
| 1 egg white | 33 g | USDA large egg white |
| 1 tbsp butter | 14.2 g | catalog butter density 0.95 g/ml (USDA) |
| 1 tsp butter | 4.75 g | same |
| 1 tbsp minced garlic | 9 g | USDA household weight; catalog has no garlic density |
| 1 tsp minced garlic | 3 g | same |
| 1 tsp ginger-garlic paste | 4 g | catalog density 0.8 g/ml (Government of India recipe book) |
| 1 tsp oil | 5 g | catalog oil density 0.91 g/ml, rounded for a 5 ml tsp |
| 1 tbsp soy sauce | 16 g | catalog density 1.07 g/ml (USDA) |
| 1 tsp soy sauce | 5.3 g | same |
| 1 tbsp lemon juice | 15 g | USDA; whole lemon piece 50 g used for 25 g juice |
| 1 tbsp corn flour | 7.95 g | catalog density 0.53 g/ml |
| 1 tbsp desiccated coconut | 6 g | USDA dried coconut (~1 cup 93 g) |
| 1 tbsp oats | 5 g | USDA oats (~1 cup 81 g) |
| 1 tbsp besan | 7 g | USDA gram flour household weight |
| ½ cup grated carrot | 55 g | USDA (1 cup grated 110 g) |
| 1 tbsp chopped onion | 10 g | USDA |
| 2 tbsp curd | 31 g | USDA yogurt (1 tbsp 15.6 g) |
| ½ cup tomato puree | 120 g | USDA puree (1 cup ~245 g); mapped to `tomato` |
| 1 tsp chilli sauce | 6.5 g | **estimate**, density ~1.3 g/ml |
| ½ cup cooked rice | 80 g | USDA (1 cup 158 g) |
| ½ cup boiled chickpeas | 82 g | USDA (1 cup 164 g) |
| 2 slices whole-wheat bread | 56 g | common 28 g slice |
| 1 tbsp cocoa powder | 5.4 g | USDA (1 cup 86 g) |
| 1 tbsp peanut butter | 16 g | USDA |
| 2 tbsp chia seeds | 24 g | USDA (1 tbsp 12 g) |
| 1 tbsp honey | 21 g | USDA; 1 tsp 7 g |
| 1 tbsp dark chocolate chips | 14 g | **estimate**, label serving check |
| ¼ tsp vanilla extract | 1.2 g | **estimate**, density ~0.96 |
| 1 tsp pav bhaji masala | 2.3 g; 1 tbsp 7.5 g | **estimate**, density ~0.5 g/ml |
| 1 tsp tandoori masala | 2.3 g | **estimate**, density ~0.5 g/ml |
| ½ tsp Italian herb mix | 0.5 g | **estimate** |
| ½ tsp mustard sauce | 2.5 g | **estimate**, density ~1.0 |
| 1 cup fresh moringa leaves | 35 g | **estimate** from leafy-green cup weights |
| 1 scoop whey protein | 30 g | **provisional label**; not universal |
| 1 medium onion / tomato / potato | 120 / 100 / 130 g | catalog piece masses; #36 uses onion 100 g as a chopped medium (est.) |
| 1 medium green chilli | 5 g | catalog piece mass |
| 1 garlic clove | 3 g | catalog piece mass |
| 1 tsp black pepper | ~1–2 g | catalog density 0.46 g/ml; recipes store 0.5–2 g |
| 1 cup = 240 ml | water 600 ml = 2.5 cups | standard cup; water density 1.0 |

**All spoon/cup conversions above are assessment values.** Recipe rows store the resulting grams/ml; the engine
never needs an unresolved household measure. If the owner prefers spoon lines in recipe data, the relevant new
densities must be added to `DENSITY_EVIDENCE` first (section 5 of the blueprint).

## 5. Remaining uncertainty by recipe

| # | Uncertainty |
|---|---|
| 21 | Cup count 4, 2 cups per serving, veg 20 g + 20 g (missing source quantities), cooked yield ~240 g |
| 22 | Lemon 25 g and coriander 5 g (unquantified squeeze/garnish); herb blend composition |
| 23 | Lemon juice 15 g; zest not counted; corn flour 8 g |
| 24 | Coconut/oats tbsp weights; chilli powder as paprika default; egg white 33 g |
| 25 | Chilli flakes 1 g, spring onion 15 g (unquantified) |
| 26 | 1 cup moringa = 35 g estimate |
| 27 | Carrot 55 g, besan 7 g, 8 meatball count (source says 6–8), oil spray 5 g |
| 28 | ½ cup capsicum + onion split 40 g + 40 g (unquantified split); chilli sauce composition |
| 29 | "Chicken pieces" assumed boneless breast; onion 120 g; Kashmiri chilli mapped to chili-powder |
| 30 | Pasta 50 g dry; tomato puree mapped to tomato; tandoori blend label; marination 10 min |
| 31 | Water default (stock alternative not counted); carrot/cabbage split 40 g + 40 g; noodles label |
| 32 | Coriander paste decomposed 20/5/5 g; small onion 80 g; roasted peanut powder 8 g |
| 33 | Salmon species/farm; hung curd vs Greek yogurt; dill replaced by coriander 5 g; lemon 15 g |
| 34 | Soya 30 g dry (cooked ~90 g); patty count 4 (source gives no count); onion 120 g |
| 35 | Dry vs cooked soya basis; masala label; water 100 ml; ginger-garlic 4 g; 1 serving vs 2; vegetable cup weights |
| 36 | Onion 100 g, tomato 100 g; 1 serving vs 2; cooked rice/chickpea cup weights |
| 37 | Bread slice 28 g each; butter 4.75 g; onion/capsicum 20 g each |
| 38 | Whey scoop 30 g/protein label; milk 200 ml = 204 g; honey 7 g |
| 39 | Chia 24 g; honey 21 g; vanilla 1.2 g; minimum chilling 2 hours |
| 40 | Ball count 4, 21.5 g per ball; milk 5 g conditional; chip label; whey excluded from default |

## 6. Summary

| Metric | Value |
|---|---|
| Recipes assessed individually | 20 |
| Recipes with `servings: 1` (source batch = 1 serving) | **18** (#22–#39) |
| Recipes with `servings: 2` on source quantities | **2** (#21: 2 × 2 cups; #40: 2 × 2 balls) |
| Recipes where source quantities were divided | **0** |
| Recipes with a pieces-per-serving definition | 5 (#21 2 cups, #27 8 meatballs, #34 4 patties, #35 2 pav, #40 2 balls) |
| Engine-unresolved lines in proposed rows | **0** (all grams/ml) |
| Estimated quantities requiring sign-off | listed in section 5; all resolved by D-15 to D-19 |
