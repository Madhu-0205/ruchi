# STAGE P6 — NUTRITION AND SERVING AUDIT

Date: 2026-12-29
Scope: assessment only. No recipe row, ingredient profile, schema or nutrition value in the app was edited.

## 1. Method

- Every source ingredient list is a single-portion list; the source does **not** state a serving count for any recipe. **All 35 candidates are assessed at 1 serving** (one plate, bowl, wrap, chilla, mug cake or jar). Owner confirmation is still required.
- Source macros are treated as **source estimates, not verified facts**. They are never copied into recipe rows.
- Every line was mapped to an existing canonical id or a proposed new id (see canonical ingredient register) and converted to grams/ml using the existing catalog densities/piece masses where available. Household conversions without catalog evidence are marked as estimates below.
- The deterministic RUCHI formula was applied: sum of `gram weight / 100 × per-100 g nutrient`; per serving = batch ÷ servings. All lines resolved: **0 unresolved lines**. All 35 have fibre data.
- The engine displays rounded integers; values below are rounded to 1 decimal for audit. High-protein eligibility uses the **unrounded** protein value against the existing 20 g rule, with all lines resolved. Source titles are checked against this rule.

### Key household-measure estimates used in this assessment

| Measure | Estimate used | Basis |
|---|---|---|
| 1 tsp oil / ghee | 4.5 g | Catalog density (`oil` 0.91 g/ml; `ghee` 0.9 g/ml) × 5 ml |
| 1 tsp butter | 4.7 g | Catalog butter density 0.95 g/ml × 5 ml |
| 1 tbsp butter | 14.2 g | Existing catalog density evidence |
| 1 tsp honey | 7 g | Honey density estimate (~1.42 g/ml) |
| 1 tbsp honey | 21 g | Stage P3 convention |
| 1 tsp soy sauce | 5.3 g | Catalog density 1.07 g/ml × 5 ml |
| 1 tbsp soy sauce | 16 g | Catalog density evidence |
| 1 tsp chilli sauce | 6.5 g | Stage P3 convention (thick sauce) |
| 1 tsp cumin | 2.1 g | Catalog density 0.42 g/ml × 5 ml |
| 1 tsp turmeric | 3 g (½ = 1.5 g; ¼ = 0.75 g) | Catalog density 0.6 g/ml × 5 ml |
| 1 tsp chili powder | 2 g (½ = 1 g) | Catalog density 0.4 g/ml × 5 ml |
| 1 tsp coriander powder | 1.35 g | Catalog density 0.27 g/ml × 5 ml |
| 1 tsp garam masala | 2 g (½ = 1 g) | Catalog density 0.4 g/ml × 5 ml |
| 1 tsp chaat masala | 1.35 g | Catalog density 0.27 g/ml × 5 ml |
| 1 tsp black pepper | 2.3 g (½ = 1.15 g; 1.5 = 3.45 g) | Catalog density 0.46 g/ml × 5 ml |
| 1 tsp ginger-garlic paste | 4 g (1 tbsp = 12 g) | Catalog density 0.8 g/ml × 5 ml |
| 1 tsp minced garlic | 3 g (1 tbsp = 9 g) | Clove/piece evidence and cooking measure estimate |
| 1 tsp ginger | 2 g | Catalog density 0.4 g/ml × 5 ml |
| 1 tsp cornflour | 2.7 g | Catalog density 0.53 g/ml × 5 ml |
| 1 tbsp besan | 8 g | Estimated gram-flour spoon weight (16 g for 2 tbsp) |
| 1 tbsp rice flour | 10 g | Catalog density 0.66 g/ml × 15 ml |
| 1 tsp sesame seeds | 1.5 g (½ tsp) | Estimated seed spoon weight |
| 1 tsp kasuri methi | 1 g | Catalog density 0.2 g/ml × 5 ml |
| 1 tsp pav-bhaji masala | 2.5 g | Estimated composite spice spoon weight (Stage P3 convention) |
| 1 tsp tandoori masala | 2.3 g | Stage P3 convention |
| 1 tsp biryani masala | 2.5 g | Estimated composite spice spoon weight |
| 1 tsp peri-peri seasoning | 2.5 g | Estimated composite spice spoon weight |
| 1 tsp fennel powder | 1 g | Estimated ground-seed spoon weight |
| 1 tsp crushed coriander seeds | 1.8 g | Estimated seed spoon weight |
| 1 tsp baking powder | 1 g for ¼ tsp | Estimated leavening spoon weight (¼ tsp ≈ 1 g) |
| 1 tsp chaat/coriander/roasted cumin | 1–2 g | Catalog/estimated densities |
| Pinch | 0.1 g for hing; 0.3 g for salt/cinnamon | Estimated |
| 1 green chilli | 5 g | Catalog avgPieceG |
| 1 lemon | 50 g; juice of ½ lemon ≈ 15 g; squeeze ≈ 10 g | Catalog avgPieceG + estimate |
| 1 onion | 100–120 g | Catalog avgPieceG (120 g); 100 g used for small/chopped source portions |
| 1 tomato | 100 g | Catalog avgPieceG |
| ½ cucumber (grated) | 150 g | Catalog avgPieceG 300 g |
| ½ banana | 60 g | Catalog avgPieceG 120 g |
| 1 cup cooked rice | 160 g; ½ cup ≈ 120→ use per source (¾ cup = 120 g) | Standard cooked-rice cup weight |
| ½ cup soaked rice (drained) | **50 g dry-rice equivalent** | Proposed estimate; held for owner confirmation (#10, #17) |
| 1 cup chopped spinach | 30 g; 1.5 cups = 45 g | Standard raw leafy measure |
| 1 cup crushed tomato | 240 g | Standard cup measure |
| 1 cup broccoli florets | 90 g | Standard cup measure |
| 1 cup sliced zucchini | 120 g | Standard cup measure |
| 1 cup shredded lettuce | 50 g | Standard cup measure |
| ½ cup boiled rajma / chickpeas | 90 g | Standard cup measure |
| ¾ cup boiled kala chana | 120 g | Standard cup measure |
| ½ cup roasted whole chana | 60 g | Estimated cup weight |
| ¼ cup dry quinoa | 42 g | Standard cup weight |
| ¼ cup dry moong/masoor dal | 50 g | Standard cup weight |
| ½ cup dry masoor dal | 100 g | Standard cup weight |
| ¼ cup dry foxtail millet | 45 g | Standard cup weight |
| 2 slices whole-wheat bread | 56 g | Catalog piece mass 28 g/slice |
| 2 tbsp besan / ½ cup besan | 16 g / 46 g | Estimated cup weight (92 g/cup) |
| 1 whole egg / 1 egg white | 50 g / 33 g | Catalog/Stage P3 evidence |
| 1 scoop whey | 30 g | Existing whey profile assumption; product label required |
| 150 ml skimmed milk | 154.5 g | Proposed density ~1.03 g/ml |
| 1 tbsp milk | 15.3 g; 2.5 tbsp = 38 g | Catalog milk density 1.02 g/ml |
| 2–3 tbsp milk (range) | 38 g (2.5 tbsp average) | Proposed midpoint estimate |
| 2 tbsp water | 30 g; ¼ cup = 60 g; 1 cup = 240 g; 1.5 cups = 360 g; 1.75 cups = 420 g | Water density 1 g/ml |
| 1 medium whole-wheat chapati | 45 g | Estimated piece weight |
| 1 small pita | 60 g | Estimated piece weight |
| 1 tbsp peanut butter | 16 g | Stage P3 convention |
| 1 tbsp cocoa powder | 5.4 g | Stage P3 convention |
| 1 tsp chia seeds | 4 g | Estimated seed spoon weight |
| 1 tsp dark chocolate chips | 5 g | Estimated spoon weight (Stage P3 used 14 g/tbsp) |
| ½ tsp mixed herbs / oregano / chilli flakes | 0.5 g | Stage P3 convention |
| 2 tbsp oat flour | 12 g | Estimated spoon weight |

## 2. Per-recipe nutrition reconciliation (per serving)

| # | Proposed id | Serving / yield | Source (kcal / P / C / F) | Calculated (kcal / P / C / F / fibre) | Protein ≥ 20 g? | Title claim check |
|---|---|---|---|---|---|---|
| 1 | `soya-keema-bhurji` | 1 bowl/plate | 290 / 30 / 22 / 8 | 285.5 / 26.6 / 34.4 / 5.7 / 10.4 | YES (26.6) | "High-Protein" supported |
| 2 | `besan-egg-white-omelette-wrap` | 1 wrap | 345 / 31 / 32 / 9 | 382.8 / 30.5 / 37.6 / 11.9 / 7.0 | YES (30.5) | no claim |
| 3 | `tofu-broccoli-teriyaki` | 1 skillet plate | 315 / 24 / 21 / 15 | 330.8 / 26.8 / 18.7 / 17.7 / 2.8 | YES (26.8) | no claim |
| 4 | `rajma-quinoa-khichdi` | 1 bowl | 410 / 21 / 64 / 7 | 521.0 / 27.5 / 85.8 / 9.1 / 18.9 | YES (27.5) | no claim |
| 5 | `tandoori-chicken-tikka-bowl` | 1 bowl | 330 / 44 / 12 / 11 | 411.7 / 60.1 / 11.3 / 13.1 / 2.6 | YES (60.1) | no claim |
| 6 | `curd-paneer-protein-rice` | 1 bowl | 385 / 23 / 46 / 12 | 485.2 / 29.7 / 58.4 / 16.4 / 2.4 | YES (29.7) | "High-Protein" supported |
| 7 | `lemon-coriander-egg-drop-soup` | 1 bowl | 210 / 22 / 11 / 8 | 155.9 / 18.0 / 7.9 / 5.8 / 1.1 | NO (18.0) | no claim; not high-protein |
| 8 | `soya-oats-upma` | 1 bowl | 340 / 26 / 44 / 6 | 362.3 / 23.8 / 49.0 / 8.1 / 11.6 | YES (23.8) | no claim |
| 9 | `peri-peri-chicken-sweet-potato` | 1 plate | 425 / 42 / 38 / 11 | 424.9 / 52.2 / 28.1 / 10.6 / 4.5 | YES (52.2) | no claim |
| 10 | `kala-chana-pulao` | 1 bowl | 415 / 19 / 68 / 7 | 474.7 / 16.1 / 85.5 / 8.8 / 12.5 | NO (16.1) | **RENAME:** drop "High-Protein" |
| 11 | `spinach-egg-white-shakshuka` | 1 pan/plate | 245 / 26 / 14 / 9 | 273.1 / 25.5 / 19.8 / 11.2 / 5.2 | YES (25.5) | no claim |
| 12 | `paneer-capsicum-kadhai` | 1 plate | 325 / 22 / 13 / 21 | 320.8 / 27.1 / 21.0 / 18.7 / 5.4 | YES (27.1) | no claim |
| 13 | `zero-oil-chicken-keema-matar` | 1 bowl | 340 / 43 / 16 / 11 | 382.2 / 36.7 / 25.2 / 15.9 / 6.8 | YES (36.7) | no claim |
| 14 | `moong-dal-paneer-khichdi` | 1 bowl | 430 / 28 / 52 / 12 | 632.0 / 31.8 / 77.5 / 22.4 / 10.3 | YES (31.8) | "High-Protein" supported |
| 15 | `garlic-herb-fish-zucchini` | 1 plate | 285 / 38 / 8 / 11 | 232.6 / 34.4 / 8.2 / 7.7 / 1.8 | YES (34.4) | no claim |
| 16 | `tofu-sweet-corn-pepper-fry` | 1 plate | 310 / 21 / 26 / 14 | 311.1 / 23.2 / 21.8 / 16.4 / 2.5 | YES (23.2) | no claim |
| 17 | `mushroom-chicken-rice` | 1 bowl | 465 / 41 / 50 / 11 | 509.1 / 55.5 / 44.9 / 11.4 / 1.7 | YES (55.5) | no claim |
| 18 | `besan-paneer-chilla-pizza` | 1 chilla | 360 / 26 / 28 / 15 | 457.8 / 27.1 / 38.7 / 21.3 / 5.2 | YES (27.1) | "High-Protein" supported |
| 19 | `spicy-egg-soya-fried-rice` | 1 bowl | 455 / 34 / 54 / 11 | 492.1 / 34.0 / 52.2 / 16.2 / 6.1 | YES (34.0) | no claim |
| 20 | `andhra-pepper-prawn-fry` | 1 plate | 265 / 36 / 9 / 9 | 283.1 / 45.3 / 15.4 / 5.5 / 2.8 | YES (45.3) | no claim |
| 21 | `masoor-dal-spinach-curry` | 1 bowl | 295 / 18 / 44 / 5 | 433.8 / 27.7 / 71.0 / 6.4 / 13.6 | YES (27.7) | no claim |
| 22 | `chicken-hung-curd-shawarma-bowl` | 1 bowl | 390 / 45 / 24 / 12 | 549.5 / 62.8 / 42.2 / 13.3 / 3.4 | YES (62.8) | no claim |
| 23 | `oats-egg-white-dosa` | 1 dosa | 290 / 24 / 36 / 5 | 268.3 / 17.1 / 36.4 / 5.4 / 4.5 | NO (17.1) | **RENAME:** drop "High-Protein" |
| 24 | `soya-broccoli-garlic-stir-fry` | 1 plate | 255 / 28 / 22 / 6 | 234.6 / 25.4 / 23.9 / 5.3 / 8.0 | YES (25.4) | no claim |
| 25 | `egg-bhurji-whole-wheat-toast` | 1 plate | 365 / 25 / 34 / 14 | 437.5 / 29.6 / 40.7 / 18.0 / 6.9 | YES (29.6) | no claim |
| 26 | `paneer-tikka-masala` | 1 bowl | 355 / 24 / 16 / 22 | 514.3 / 30.8 / 22.2 / 33.9 / 3.9 | YES (30.8) | no claim |
| 27 | `chicken-cabbage-stir-fry` | 1 bowl | 315 / 40 / 14 / 11 | 351.8 / 31.9 / 17.9 / 17.9 / 5.8 | YES (31.9) | no claim |
| 28 | `foxtail-millet-dal-pongal` | 1 bowl | 370 / 17 / 58 / 7 | 384.3 / 18.1 / 60.9 / 7.3 / 11.9 | NO (18.1) | **RENAME:** drop "High-Protein" |
| 29 | `tofu-bhurji-peas-tomatoes` | 1 plate | 275 / 23 / 15 / 14 | 357.2 / 27.2 / 25.1 / 17.4 / 5.9 | YES (27.2) | no claim |
| 30 | `chicken-lentil-dal-stew` | 1 bowl | 410 / 44 / 36 / 9 | 534.9 / 61.4 / 46.5 / 11.4 / 9.8 | YES (61.4) | no claim |
| 31 | `peanut-butter-whey-overnight-oats` | 1 jar | 410 / 32 / 46 / 11 | 442.4 / 39.3 / 42.7 / 13.5 / 6.7 | YES (39.3) | no claim |
| 32 | `paneer-cocoa-mousse` | 1 bowl | 270 / 22 / 18 / 12 | 343.2 / 31.2 / 26.5 / 17.7 / 1.8 | YES (31.2) | "High-Protein" supported |
| 33 | `roasted-chana-peanut-chaat` | 1 bowl | 320 / 17 / 38 / 11 | 349.7 / 17.2 / 49.2 / 11.5 / 13.8 | NO (17.2) | no claim |
| 34 | `honey-chilli-chicken-capsicum` | 1 plate | 365 / 39 / 26 / 11 | 425.3 / 52.3 / 27.8 / 11.3 / 1.9 | YES (52.3) | no claim |
| 35 | `banana-whey-mug-cake` | 1 mug cake | 310 / 28 / 36 / 6 | 273.5 / 28.0 / 29.8 / 5.6 / 2.7 | YES (28.0) | "High-Protein" supported |

### High-protein policy result

- High-protein tag would be derived by `finalizeImported` for **30 recipes** (unrounded protein ≥ 20 g, all lines resolved).
- **5 recipes stay untagged:** #7 (18.0 g), #10 (16.1 g), #23 (17.1 g), #28 (18.1 g), #33 (17.2 g).
- **3 titles must be renamed** because "High-Protein" is not supported: #10 → "Kala Chana Pulao"; #23 → "Oats & Egg White Dosa"; #28 → "Foxtail Millet & Dal Pongal".
- **6 "High-Protein" titles are supported and may stay:** #1 (26.6 g), #6 (29.7 g), #14 (31.8 g), #18 (27.1 g), #32 (31.2 g), #35 (28.0 g).
- #7 has no high-protein title claim.

### Large source-vs-calculated differences (source estimates not used)

| # | Main reason for difference |
|---|---|
| 4 | Source 410 kcal vs calc 521: standard ½ cup rajma + ¼ cup quinoa + ¼ cup moong weights give more energy than the source estimate. |
| 5 | Source 44 g P vs calc 60.1 g: 180 g chicken breast + 30 g hung curd is higher than the source estimate. |
| 6 | Source 23 g P vs calc 29.7 g: low-fat paneer profile + hung curd + 160 g cooked rice. Source fat also differs (12 vs 16.4). |
| 10 | Source 19 g P vs calc 16.1 g: black chickpeas + 50 g dry-equivalent rice; high-protein claim is not supported. |
| 14 | Source 430 kcal vs calc 632: 50 g moong + 50 g rice + 75 g regular paneer + 1 tsp ghee alone exceed 600 kcal. |
| 15 | Source 38 g P vs calc 34.4 g; source kcal 285 vs calc 233 for tilapia default. Species choice changes this. |
| 18 | Source 360 kcal vs calc 458: 46 g besan + 60 g paneer + 15 g mozzarella + oil. |
| 21 | Source 295 kcal vs calc 434: 100 g dry masoor dal (352 kcal) + oil + vegetables; source appears to understate dry dal. |
| 22 | Source 390 kcal vs calc 550: 170 g chicken breast + 60 g pita + oil + hung curd; source estimate is lower. |
| 25 | Source 365 kcal vs calc 438: 3 eggs equivalent + 2 whole-wheat slices + oil. |
| 26 | Source 355 kcal vs calc 514: 120 g regular paneer (355 kcal alone) + hung curd + oil. |
| 29 | Source 275 kcal vs calc 357: 150 g tofu + 40 g peas + oil. |
| 30 | Source 410 kcal vs calc 535: 150 g chicken + 50 g dry masoor + oil + veg. |
| 32 | Source 270 kcal vs calc 343: low-fat paneer profile + honey + cocoa + milk. |
| 27 | Source 40 g P vs calc 31.9 g (chicken-mince default). Using chicken breast strips (source alternative) would raise protein substantially; default choice recorded. |
| 7 | Source 210 kcal / 22 g P vs calc 156 / 18.0: 3 egg whites + 1 egg + cornflour + veg. |

## 3. Special checks requested

| Check | Result |
|---|---|
| Soya weights #8, #19, #24 (and #1) | #1 states 45 g **dry** soya granules. #8 says 30 g "soaked & squeezed" and #19 says 30 g "boiled & squeezed"; #24 says 40 g "boiled & squeezed" soya chunks. Calculated values using **dry** weight match source protein (e.g., #19 calc 34.0 g vs source 34 g; #24 calc 25.4 g vs source 28 g). Using cooked weight would roughly cut soya protein by two-thirds. **Proposed default: dry weight before soaking/boiling; HOLD for owner confirmation for #8, #19, #24.** |
| Low-fat vs regular paneer | #6, #12, #32 use a new `paneer-low-fat` profile (provisional 200 kcal / 24 g P / 13 g F per 100 g). #12 and #26 source macros look closer to regular paneer. Regular paneer is used in #26 (120 g) and #14/#18 (75/60 g). Profiles are not merged. Label verification open. |
| Fish species | #15 alternatives: basa (proposed 90/15/0/3), tilapia (96/20.1/0/1.7), kingfish (105/20/0/2.5). Proposed default tilapia; calculated 233 kcal / 34.4 g P. Basa would give lower protein; kingfish slightly higher. **HOLD for species default.** |
| Whey protein scoop weight | Assumed 30 g per scoop (existing `whey-protein` profile 400 kcal / 80 g P per 100 g; label required). Used in #31 and #35. If the owner's product scoop differs, values change. |
| Skimmed milk | New `skimmed-milk` profile (34 kcal / 3.4 g P / 5 g C / 0.1 g F per 100 g; density ~1.03 g/ml estimated). Used only in #31. |
| Cooked vs dry rice | #6 uses 1 cup **cooked** rice (160 g, existing `cooked-rice`). #19 uses ¾ cup cooked cold rice (120 g `cooked-rice`). #10 and #17 say ½ cup **soaked** rice; proposed 50 g dry-rice equivalent (drained soaked ≈ 100 g), consistent with source macros. HOLD for #10, #17. |
| Cooked kidney beans / chickpeas | #4 uses `rajma-cooked` 90 g (boiled weight), not dry rajma. #10 uses `kala-chana-cooked` 120 g (boiled black chickpeas), not dried chana. Neither is merged with dry legumes. |
| Recipe-specific household measures | All cup/tbsp/tsp lines are converted to grams using the table in Section 1; estimates are explicit; no quantity was silently invented for a main ingredient. |
| Exact nutrition references | **NOT RECORDED / NOT VERIFIED.** No FDC ID, IFCT entry or product label was retrieved or invented. All new profiles are provisional and need evidence capture before implementation. Existing ingredient profiles keep their current references unchanged. |

## 4. Serving and yield validation

| # | id | servings | Proposed yield label |
|---|---|---|---|
| 1 | soya-keema-bhurji | 1 | 1 bowl/plate (estimated) |
| 2 | besan-egg-white-omelette-wrap | 1 | 1 wrap (estimated) |
| 3 | tofu-broccoli-teriyaki | 1 | 1 skillet plate (estimated) |
| 4 | rajma-quinoa-khichdi | 1 | 1 bowl (estimated) |
| 5 | tandoori-chicken-tikka-bowl | 1 | 1 bowl (estimated) |
| 6 | curd-paneer-protein-rice | 1 | 1 bowl (estimated) |
| 7 | lemon-coriander-egg-drop-soup | 1 | 1 bowl (estimated) |
| 8 | soya-oats-upma | 1 | 1 bowl (estimated) |
| 9 | peri-peri-chicken-sweet-potato | 1 | 1 plate (estimated) |
| 10 | kala-chana-pulao | 1 | 1 bowl (estimated) |
| 11 | spinach-egg-white-shakshuka | 1 | 1 pan/plate (estimated) |
| 12 | paneer-capsicum-kadhai | 1 | 1 plate (estimated) |
| 13 | zero-oil-chicken-keema-matar | 1 | 1 bowl (estimated) |
| 14 | moong-dal-paneer-khichdi | 1 | 1 bowl (estimated) |
| 15 | garlic-herb-fish-zucchini | 1 | 1 plate (estimated) |
| 16 | tofu-sweet-corn-pepper-fry | 1 | 1 plate (estimated) |
| 17 | mushroom-chicken-rice | 1 | 1 bowl (estimated) |
| 18 | besan-paneer-chilla-pizza | 1 | 1 chilla (estimated) |
| 19 | spicy-egg-soya-fried-rice | 1 | 1 bowl (estimated) |
| 20 | andhra-pepper-prawn-fry | 1 | 1 plate (estimated) |
| 21 | masoor-dal-spinach-curry | 1 | 1 bowl (estimated) |
| 22 | chicken-hung-curd-shawarma-bowl | 1 | 1 bowl (estimated) |
| 23 | oats-egg-white-dosa | 1 | 1 dosa (estimated) |
| 24 | soya-broccoli-garlic-stir-fry | 1 | 1 plate (estimated) |
| 25 | egg-bhurji-whole-wheat-toast | 1 | 1 plate (estimated) |
| 26 | paneer-tikka-masala | 1 | 1 bowl (estimated) |
| 27 | chicken-cabbage-stir-fry | 1 | 1 bowl (estimated) |
| 28 | foxtail-millet-dal-pongal | 1 | 1 bowl (estimated) |
| 29 | tofu-bhurji-peas-tomatoes | 1 | 1 plate (estimated) |
| 30 | chicken-lentil-dal-stew | 1 | 1 bowl (estimated) |
| 31 | peanut-butter-whey-overnight-oats | 1 | 1 jar/bowl (estimated) |
| 32 | paneer-cocoa-mousse | 1 | 1 bowl (estimated) |
| 33 | roasted-chana-peanut-chaat | 1 | 1 bowl (estimated) |
| 34 | honey-chilli-chicken-capsicum | 1 | 1 plate (estimated) |
| 35 | banana-whey-mug-cake | 1 | 1 mug cake (estimated) |

Serving basis: source ingredient lists are single-portion; no source recipe states a serving count. No source quantity was divided. All are proposed at `servings: 1`, which the existing scaling model supports (`1,2,3,4,6`). Owner confirmation is required before implementation.
