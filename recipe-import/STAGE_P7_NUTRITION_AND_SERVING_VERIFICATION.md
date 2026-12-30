# STAGE P7 — NUTRITION AND SERVING VERIFICATION

Date: 2026-12-29
Scope: deterministic nutrition and serving checks for the 35 staged recipes. No value was claimed as physically measured or verified. Existing engine thresholds were not changed: quick uses `timeMin <= 20`; high-protein uses unrounded protein >= 20 g. Search-credit and display policy in current code were not changed.

## 1. Method and results

- Engine: existing `src/lib/engine/nutrition.ts`, through `prepareImportedRecipes()` / `finalizeImported()`. No second nutrition engine.
- All 35 staged recipes: `complete: true`, `unresolved: []`, calories/protein/carbs/fat availability `estimated`; no missing nutrient shown as a known zero.
- Servings: **1** for all 35; all ingredient lines `scalable: true`; yield is an estimated 1-serving label.
- Scaling checked at 1, 2, 3, 4 and 6 servings: per-serving calories/protein remain equal; cost per serving changes by at most rounding (<=1); times do not scale.
- Quick count: **24 of 35**. Not quick: #1, #4, #5, #8, #10, #14, #17, #19, #28, #30, #31.
- High-protein count: **29 of 35**. Not high-protein (unrounded < 20 g): #7 (17.96), #10 (16.1), #23 (17.1), #24 (13.0), #28 (18.1), #33 (17.2).
- #32 is quick under the existing total <=20 rule because 5 prep + 15 chill = 20; the chill is disclosed in steps and time. #31 at 485 is not quick. #35 at 5 minutes meets the schema minimum.
- #19 stays high-protein at 24.7 g using 30 g boiled soya; #24 drops to 13.0 g using 40 g boiled soya and has no high-protein claim. #19 has no High-Protein title.
- #8 under the owner dry default: 362 kcal, 23.79 g unrounded protein (high-protein), 49 g carbs, 8.1 g fat, 11.6 g fibre, 21 min (not quick).

## 2. Key owner-modified values

| Recipe | Basis | Per serving |
|---|---|---|
| #8 `soya-oats-upma` | 30 g dry soya granules, soaked and squeezed; no hydration ratio | 362 kcal / 23.8 g P / 49.0 g C / 8.1 g F / 11.6 g fibre |
| #10 `kala-chana-pulao` | 50 g dry rice soaked 20 min; 120 g boiled kala chana | 475 kcal / 16.1 g P / 85.5 g C / 8.8 g F / 12.5 g fibre; not high-protein; 42 min |
| #15 `garlic-herb-fish-zucchini` | 160 g raw tilapia (USDA 175176) | 233 kcal / 34.4 g P / 8.2 g C / 7.7 g F / 1.8 g fibre |
| #17 `mushroom-chicken-rice` | 50 g dry rice soaked 20 min; chicken 150 g; hung curd 30 g | 509 kcal / 55.5 g P / 44.9 g C / 11.4 g F / 1.7 g fibre |
| #18 `besan-paneer-chilla-pizza` | egg-free; estimated veg 20 g each; sauce 30 g; mozzarella 15 g | 458 kcal / 27.1 g P / 38.7 g C / 21.3 g F / 5.2 g fibre |
| #19 `spicy-egg-soya-fried-rice` | 30 g boiled squeezed soya; cooked rice 120 g | 430 kcal / 24.7 g P / 46.2 g C / 16.1 g F / 3.7 g fibre |
| #24 `soya-broccoli-garlic-stir-fry` | 40 g boiled squeezed soya; no high-protein tag | 152 kcal / 13.0 g P / 15.9 g C / 5.2 g F / 4.8 g fibre |
| #31 `peanut-butter-whey-overnight-oats` | 30 g whey reference scoop; 154.5 g skimmed milk; 480 min chill | 442 kcal / 39.3 g P / 42.7 g C / 13.5 g F / 6.7 g fibre |
| #32 `paneer-cocoa-mousse` | 120 g low-fat paneer label profile; 38 g milk estimated midpoint | 295 kcal / 24.0 g P / 24.8 g C / 12.9 g F / 1.8 g fibre |
| #35 `banana-whey-mug-cake` | 30 g whey reference scoop; 12 g oat flour; 38 g milk | 274 kcal / 28.0 g P / 29.8 g C / 5.6 g F / 2.7 g fibre |

## 3. Full staged nutrition table

| # | Recipe id | Final title | kcal | Protein g | Carbs g | Fat g | Fibre g | Prep / cook / rest / total min | Quick | High-protein |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `soya-keema-bhurji` | High-Protein Soya Keema Bhurji | 286 | 27 (26.60 unrounded) | 34 | 6 | 10.4 | 5 / 8 / 8 / 21 | no | yes |
| 2 | `besan-egg-white-omelette-wrap` | Besan & Egg White Omelette Wrap | 381 | 31 (30.73 unrounded) | 37 | 12 | 4.5 | 5 / 7 / 0 / 12 | yes | yes |
| 3 | `tofu-broccoli-teriyaki` | Tofu & Broccoli Teriyaki Skillet | 331 | 27 (26.81 unrounded) | 19 | 18 | 2.8 | 5 / 10 / 0 / 15 | yes | yes |
| 4 | `rajma-quinoa-khichdi` | 1-Pot Rajma & Quinoa Khichdi | 521 | 27 (27.46 unrounded) | 86 | 9 | 18.9 | 5 / 12 / 8 / 25 | no | yes |
| 5 | `tandoori-chicken-tikka-bowl` | Air-Fried Tandoori Chicken Tikka Bowl | 412 | 60 (60.07 unrounded) | 11 | 13 | 2.6 | 5 / 14 / 10 / 29 | no | yes |
| 6 | `curd-paneer-protein-rice` | High-Protein Curd & Paneer Protein Rice | 461 | 26 (26.13 unrounded) | 58 | 14 | 2.4 | 6 / 4 / 0 / 10 | yes | yes |
| 7 | `lemon-coriander-egg-drop-soup` | Lemon Coriander Egg Drop Soup | 156 | 18 (17.96 unrounded) | 8 | 6 | 1.1 | 5 / 7 / 0 / 12 | yes | no |
| 8 | `soya-oats-upma` | Soya Granules & Oats Upma | 362 | 24 (23.79 unrounded) | 49 | 8 | 11.6 | 5 / 8 / 8 / 21 | no | yes |
| 9 | `peri-peri-chicken-sweet-potato` | 1-Pan Peri-Peri Chicken & Sweet Potato | 425 | 52 (52.20 unrounded) | 28 | 11 | 4.5 | 5 / 15 / 0 / 20 | yes | yes |
| 10 | `kala-chana-pulao` | Kala Chana Pulao | 475 | 16 (16.09 unrounded) | 85 | 9 | 12.5 | 6 / 16 / 20 / 42 | no | no |
| 11 | `spinach-egg-white-shakshuka` | Spinach & Egg White Shakshuka | 273 | 25 (25.45 unrounded) | 20 | 11 | 5.2 | 5 / 10 / 0 / 15 | yes | yes |
| 12 | `paneer-capsicum-kadhai` | Paneer & Capsicum Kadhai Stir-Fry | 281 | 21 (21.12 unrounded) | 20 | 15 | 5.4 | 5 / 10 / 0 / 15 | yes | yes |
| 13 | `zero-oil-chicken-keema-matar` | Zero-Oil Chicken Keema Matar | 382 | 37 (36.67 unrounded) | 25 | 16 | 6.8 | 5 / 15 / 0 / 20 | yes | yes |
| 14 | `moong-dal-paneer-khichdi` | High-Protein Moong Dal & Paneer Khichdi | 632 | 32 (31.75 unrounded) | 78 | 22 | 10.3 | 6 / 9 / 8 / 23 | no | yes |
| 15 | `garlic-herb-fish-zucchini` | Garlic & Herb Fish with Zucchini | 233 | 34 (34.39 unrounded) | 8 | 8 | 1.8 | 6 / 9 / 0 / 15 | yes | yes |
| 16 | `tofu-sweet-corn-pepper-fry` | Tofu & Sweet Corn Pepper Fry | 311 | 23 (23.15 unrounded) | 22 | 16 | 2.5 | 5 / 10 / 0 / 15 | yes | yes |
| 17 | `mushroom-chicken-rice` | 1-Pot Creamy Mushroom & Chicken Rice | 509 | 55 (55.47 unrounded) | 45 | 11 | 1.7 | 6 / 18 / 20 / 44 | no | yes |
| 18 | `besan-paneer-chilla-pizza` | High-Protein Besan & Paneer Chilla Pizza | 458 | 27 (27.06 unrounded) | 39 | 21 | 5.2 | 6 / 9 / 0 / 15 | yes | yes |
| 19 | `spicy-egg-soya-fried-rice` | Spicy Egg & Soya Fried Rice | 430 | 25 (24.69 unrounded) | 46 | 16 | 3.7 | 5 / 16 / 0 / 21 | no | yes |
| 20 | `andhra-pepper-prawn-fry` | Andhra-Style Pepper Prawn Fry | 283 | 45 (45.31 unrounded) | 15 | 6 | 2.8 | 5 / 10 / 0 / 15 | yes | yes |
| 21 | `masoor-dal-spinach-curry` | 1-Pot Masoor Dal & Spinach Curry | 434 | 28 (27.73 unrounded) | 71 | 6 | 13.6 | 5 / 15 / 0 / 20 | yes | yes |
| 22 | `chicken-hung-curd-shawarma-bowl` | Grilled Chicken & Hung Curd Shawarma Bowl | 550 | 63 (62.80 unrounded) | 42 | 13 | 3.4 | 7 / 13 / 0 / 20 | yes | yes |
| 23 | `oats-egg-white-dosa` | Oats & Egg White Dosa | 268 | 17 (17.13 unrounded) | 36 | 5 | 4.5 | 5 / 7 / 0 / 12 | yes | no |
| 24 | `soya-broccoli-garlic-stir-fry` | Soya & Broccoli Garlic Stir-Fry | 152 | 13 (12.96 unrounded) | 16 | 5 | 4.8 | 5 / 15 / 0 / 20 | yes | no |
| 25 | `egg-bhurji-whole-wheat-toast` | 1-Pan Egg Bhurji & Whole-Wheat Toast | 437 | 30 (29.59 unrounded) | 41 | 18 | 6.9 | 5 / 5 / 0 / 10 | yes | yes |
| 26 | `paneer-tikka-masala` | Paneer Tikka Masala (No-Cream Yogurt Base) | 514 | 31 (30.82 unrounded) | 22 | 34 | 3.9 | 6 / 14 / 0 / 20 | yes | yes |
| 27 | `chicken-cabbage-stir-fry` | Chicken & Cabbage Stir-Fry (Deconstructed Egg Roll Bowl) | 352 | 32 (31.86 unrounded) | 18 | 18 | 5.8 | 6 / 12 / 0 / 18 | yes | yes |
| 28 | `foxtail-millet-dal-pongal` | Foxtail Millet & Dal Pongal | 384 | 18 (18.07 unrounded) | 61 | 7 | 11.9 | 6 / 10 / 8 / 24 | no | no |
| 29 | `tofu-bhurji-peas-tomatoes` | Tofu Bhurji With Peas & Tomatoes | 357 | 27 (27.16 unrounded) | 25 | 17 | 5.9 | 5 / 8 / 0 / 13 | yes | yes |
| 30 | `chicken-lentil-dal-stew` | 1-Pot Chicken & Lentil (Dal) Stew | 535 | 61 (61.37 unrounded) | 47 | 11 | 9.8 | 7 / 10 / 8 / 25 | no | yes |
| 31 | `peanut-butter-whey-overnight-oats` | Peanut Butter & Whey Overnight Oats | 442 | 39 (39.32 unrounded) | 43 | 13 | 6.7 | 5 / 0 / 480 / 485 | no | yes |
| 32 | `paneer-cocoa-mousse` | High-Protein Paneer & Cocoa Mousse | 295 | 24 (23.98 unrounded) | 25 | 13 | 1.8 | 5 / 0 / 15 / 20 | yes | yes |
| 33 | `roasted-chana-peanut-chaat` | Roasted Chana & Peanut Chaat Bowl | 350 | 17 (17.17 unrounded) | 49 | 12 | 13.8 | 8 / 0 / 0 / 8 | yes | no |
| 34 | `honey-chilli-chicken-capsicum` | 1-Pan Honey Chilli Chicken & Capsicum | 425 | 52 (52.31 unrounded) | 28 | 11 | 1.9 | 5 / 10 / 0 / 15 | yes | yes |
| 35 | `banana-whey-mug-cake` | High-Protein Banana Whey Mug Cake | 273 | 28 (27.98 unrounded) | 30 | 6 | 2.7 | 3 / 2 / 0 / 5 | yes | yes |

## 4. Honest status and limitations

- All values are **estimated**, not verified. The engine returns complete results because every line and profile resolves; this does not mean ingredient labels were verified.
- New profiles lacking labels/references remain provisional: quinoa, rajma-cooked, sweet-potato, peri-peri-seasoning, zucchini, lettuce, pita-bread, foxtail-millet, skimmed-milk, masoor-dal, biryani-masala, roasted-chana, tomato-sauce, mozzarella, oat-flour; existing whey remains provisional too.
- `paneer-low-fat` is label-based for one brand; `broccoli`, `tilapia`, `whole-wheat-chapati` and `kala-chana-cooked` name captured references/proxies in the ingredient table. `soya-boiled` and `soya-granules` are provisional.
- The source document's macros differ from engine estimates for many recipes because source estimates use different brands, oil amounts and household measures; recipe quantities are preserved, except approved clarifications. No value was tuned to match source claims.
- No physical weighing, portion measurement or lab testing was done.
