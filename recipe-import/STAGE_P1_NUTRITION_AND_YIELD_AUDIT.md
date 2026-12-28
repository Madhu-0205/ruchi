# STAGE P1 — NUTRITION AND YIELD AUDIT

Date: 2026-12-24 (with the source document)
Status: **ASSESSMENT CALCULATIONS — source macros kept only as reference. No value is written to the app.**
Serving basis: the source gives no servings. Each source ingredient list is one portion (the source macros match
one portion within the discrepancies below). Proposed recipe rows are written for **2 servings** = twice the
source list, to match the catalog baseline `servings: 2`. All values below are **per one source portion**.

Method: the engine's own resolver and arithmetic were used (`resolveGrams` → `resolveMeasurement` for the
catalogued lines, and the same `grams/100 × nutritionPer100` per-line math as `computeNutritionBreakdown`),
with the 18 proposed ingredient entries from the canonical ingredient register. Household measures were converted
with USDA household weights (listed in section 4). Fiber is included where the evidence carries it.

## 1. Calculated vs source-reported nutrition (per source portion)

| # | Recipe | Calculated kcal / P / C / F / fiber | Source kcal / P / C / F | Delta kcal / P / C / F | Main cause of discrepancy |
|---|---|---|---|---|---|
| 21 | Meaty Egg Cups | 308 / 32 / 4 / 18 / 1.1 | 240 / 22 / 3 / 15 | +68 / +10 / +1 / +3 | **Source estimate omits the 60 g chicken mince** (counted: eggs + whites + veg + oil ≈ 240 kcal). With mince: 308 kcal / 32 g P. Material. |
| 22 | Butter Garlic Herb Chicken | 374 / 48 / 6 / 17 / 1.2 | 310 / 36 / 4 / 16 | +64 / +12 / +2 / +1 | 150 g breast gives ~46 g P; source 36 g P is closer to ~110 g breast. Material. |
| 23 | Lemon Fried Chicken | 335 / 47 / 12 / 10 / 0.9 | 330 / 35 / 12 / 15 | +5 / +12 / 0 / −5 | Protein under-stated in source; fat over-stated (1 tsp oil counted as more). Energy agrees. |
| 24 | Coconut Fried Chicken | 406 / 52 / 7 / 18 / 2.8 | 370 / 33 / 14 / 20 | +36 / +19 / −7 / −2 | 150 g breast alone is 46 g P; source 33 g P again implies ~100 g chicken. Material protein gap. |
| 25 | Walnut Honey Chicken | 470 / 51 / 23 / 20 / 2.0 | 395 / 32 / 22 / 20 | +75 / +19 / +1 / 0 | 150 g breast + 15 g walnuts + 1 tbsp honey; source protein again low. Material energy gap. |
| 26 | Chicken Breast With Drumstick Leaves | 323 / 50 / 6 / 10 / 1.1 | 260 / 36 / 6 / 9 | +63 / +14 / 0 / +1 | 150 g breast; source P matches ~100 g. Material energy gap. |
| 27 | Chicken Mince Carrot Balls | 317 / 29 / 12 / 17 / 2.7 | 285 / 32 / 10 / 13 | +32 / −3 / +2 / +4 | Close. Source fat is lower than ground chicken + oil; assumed mince 10% fat would fit. |
| 28 | Easy Garlic Chilli Chicken | 351 / 50 / 14 / 10 / 2.0 | 325 / 35 / 11 / 15 | +26 / +15 / +3 / −5 | Protein low in source; sauce-based fat lower than source. |
| 29 | Chicken Bhuna Masala | 381 / 50 / 20 / 11 / 5.4 | 350 / 36 / 12 / 17 | +31 / +14 / +8 / −6 | Source protein assumes ~110 g chicken; onion and tomato amounts add carbs. Moderate. |
| 30 | Tandoori Chicken Pasta | 467 / 47 / 45 / 12 / 6.3 | 460 / 38 / 48 / 12 | +7 / +9 / −3 / 0 | Good energy agreement; protein higher with 120 g chicken + pasta. |
| 31 | One-Pot Chicken Noodle Soup | 362 / 44 / 34 / 5 / 5.4 | 310 / 30 / 32 / 7 | +52 / +14 / +2 / −2 | Water default adds no energy; protein still high from 120 g chicken. |
| 32 | Peanut Dhaniya Anda Masala | 305 / 18 / 17 / 20 / 4.4 | 320 / 16 / 12 / 23 | −15 / +2 / +5 / −3 | Close. Source carbs higher (likely larger onion/tomato); fat slightly higher (more oil/peanut). |
| 33 | Fried Salmon With Potato Salad | 390 / 28 / 20 / 22 / 2.8 | 410 / 31 / 26 / 20 | −20 / −3 / −6 / +2 | Close. Source potato salad carbs higher (larger potato or dressing). |
| 34 | Soya Potato Patties | 288 / 20 / 41 / 6 / 9.1 | 280 / 17 / 34 / 8 | +8 / +3 / +7 / −2 | Good energy agreement. 120 g onion adds carbs; source assumed smaller onion. |
| 35 | Soya Pav Bhaji | 471 / 30 / 75 / 8 / 19.3 | 365 / 18 / 52 / 9 | +106 / +12 / +23 / −1 | **Material.** 30 g uncooked soya chunks give 15.6 g P alone; plus 50 g pav and mixed vegetables. Source macros match a smaller portion or cooked-soya weight. Needs owner decision on portion size. |
| 36 | Chickpea Masala Rice | 366 / 13 / 64 / 8 / 10.8 | 390 / 13 / 66 / 8 | −24 / 0 / −2 / 0 | Good agreement. Small energy gap from rice/chickpea cup conversions. |
| 37 | Paneer Cheese Grill Sandwich | 430 / 23 / 30 / 24 / 4.5 | 385 / 20 / 32 / 19 | +45 / +3 / −2 / +5 | 56 g bread + 60 g paneer + 15 g cheese + 1 tsp butter; source likely used less butter/cheese. Material energy gap. |
| 38 | High-Protein Chocolate Porridge | 423 / 36 / 45 / 11 / 4.3 | 340 / 26 / 42 / 8 | +83 / +10 / +3 / +3 | **Default variant = milk + chocolate whey (30 g).** Source is between water and milk variants. Whey label needed. Material. |
| 39 | Chocolate Chia Seed Pudding | 291 / 10 / 38 / 14 / 10.1 | 260 / 10 / 28 / 12 | +31 / 0 / +10 / +2 | Carbs higher: 24 g chia (12 g C) + 21 g honey (17 g C) + milk. Source may have counted smaller chia/honey. Moderate. |
| 40 | High-Protein Peanut Butter & Chocolate Chip Balls | 415 / 21 / 51 / 15 / 5.2 **per full batch** (= 208 / 10.5 / 25.5 / 7.5 per 2 balls, 2 servings) | 210 / 8 / 18 / 12 **per 2 balls** | Per 2 balls: −2 / +2.5 / +7.5 / −4.5 | Batch assumed 4 balls = 2 × "2 balls". Source kcal matches the half-batch with whey; carbs higher (oats/chips), fat lower (no nuts). Protein per 2 balls is 8–10.5 g, **not high-protein**. |

## 2. Discrepancy summary

| Finding | Recipes |
|---|---|
| Source kcal lower than calculated by > 20% | 21 (+28%), 22 (+21%), 24, 25 (+19%), 26 (+24%), 35 (+29%), 38 (+24%), 40 (per-serving basis unclear) |
| Protein under-stated in source by ≥ 10 g | 21, 22, 24, 25, 26, 28, 29, 31, 35, 38 |
| Good agreement (≤ 25 kcal) | 23, 30, 32, 34, 36 |
| Likely cause: source assumed ~100–110 g chicken where the list says 150 g | 21, 22, 24, 25, 26, 28, 29, 31 |
| Likely cause: unclear serving or batch basis | 35, 40 |
| Likely cause: missing optional ingredient in source estimate | 21 (chicken mince omitted) |

## 3. Variant calculations (mutually exclusive alternatives, never combined)

| Recipe | Default variant | Alternative variant | Difference |
|---|---|---|---|
| 23 Lemon Fried Chicken | `corn-flour` 1 tbsp (7.95 g) | `rice-flour` 1 tbsp (7.95 g) | ~0 kcal; corn flour 0.0 P / 7.2 C vs rice flour 0.5 P / 6.4 C. Default corn flour (gluten-free, neutral). |
| 24 Coconut Fried Chicken | `oats` 1 tbsp (5 g) + `chili-powder` | `bread-crumbs` 5 g + `paprika` 1 g | ~+1 kcal, +0.6 P; breadcrumbs add `wheat`. Default oats (no wheat), chilli powder. |
| 25 Walnut Honey Chicken | `honey` 21 g | (no alternative named) | — |
| 27 Chicken Mince Carrot Balls | `besan` 1 tbsp (7 g) + `oil` 5 g | `oats` 1 tbsp (5 g); ghee | besan adds ~0.5 P; default besan (gluten-free). |
| 29 Chicken Bhuna Masala | `oil` 1 tsp (4.5 g) | `ghee` 5 g | 40 vs 45 kcal; ghee adds `milk`. |
| 30 Tandoori Chicken Pasta | `whole-wheat-pasta` 50 g dry | durum/refined pasta 50 g dry | 174 vs ~185 kcal; fiber 4.2 g vs ~0.8 g. Default whole-wheat. |
| 31 Chicken Noodle Soup | `water` 600 ml | `chicken-stock` 600 ml | water 0 kcal; low-sodium stock ~30–90 kcal and added sodium (label). Default water (as allowed by source). |
| 32 Peanut Dhaniya Anda Masala | decomposed coriander 20 g + green chilli 5 g + ginger 5 g | (paste ratio) | composition assumption; ~20 kcal total, low risk. |
| 33 Fried Salmon With Potato Salad | `hung-curd` 15 g + `coriander` 5 g | low-fat Greek yogurt 15 g + `dill` 5 g | ~−4 kcal and −0.5 g fat with 2% yogurt; dill ~+2 kcal. Default hung-curd. |
| 34 Soya Potato Patties | `ghee` 5 g | `oil` 5 g | 45 vs 44 kcal; ghee adds `milk`. |
| 35 Soya Pav Bhaji | `oil` + `whole-wheat-bread` 50 g | `ghee` + `atta` roti 50 g | ghee adds `milk`; roti similar energy, more fiber. |
| 37 Paneer Cheese Grill Sandwich | `butter` 1 tsp (4.75 g) | `ghee` 4.75 g | 34 vs 43 kcal; both `milk`. |
| 38 High-Protein Chocolate Porridge | `whey-protein` 30 g + `milk` 204 g + `honey` 7 g: **423 kcal / 36 P / 45 C / 11 F** | `cocoa-powder` 5.4 g + `hung-curd` 100 g: **412 kcal / 22 P / 49.5 C / 15.7 F**; water variant: 297 kcal / 29 P | Default whey variant is the only fully specified option; cocoa+hung-curd needs an owner-defined curd quantity. Protein differs 36 vs 22 g. |
| 39 Chocolate Chia Seed Pudding | `honey` 21 g | `maple-syrup` 21 g | 64 vs 54.6 kcal, −9 kcal; maple not added. |
| 40 Peanut Butter & Chocolate Chip Balls | with `whey-protein` 15 g (default): **415 kcal / 21 P / 51 C / 15 F per batch** | without whey: **355 kcal / 9.1 P / 49 C / 14 F per batch** (178 kcal / 4.5 P per 2 balls) | Protein halves without whey; "High-Protein" title only holds with whey and only at ~10.5 g per 2 balls, below the engine's 20 g high-protein tag. |

## 4. Household conversions used (assessment assumptions)

| Measure | Assumed grams | Basis |
|---|---|---|
| 1 tbsp butter | 14.2 g | catalog butter density 0.95 g/ml (USDA) |
| 1 tbsp minced garlic | 9 g | USDA minced garlic household weight; catalog has no garlic density |
| 1 tbsp corn flour | 7.95 g | catalog density 0.53 g/ml |
| 1 tbsp desiccated coconut | 6 g | USDA dried coconut (1 cup 93 g) |
| 1 tbsp oats | 5 g | USDA oats (1 cup 81 g) |
| 1 tbsp besan | 7 g | USDA gram flour household weight |
| ½ cup grated carrot | 55 g | USDA (1 cup grated 110 g) |
| 1 tbsp chopped onion | 10 g | USDA |
| 2 tbsp curd | 31 g | USDA yogurt (1 tbsp 15.6 g) |
| ½ cup tomato puree | 120 g | USDA tomato puree (1 cup 245 g) |
| 1 tsp chilli sauce | 6.5 g | estimated density 1.3 g/ml |
| ½ cup cooked rice | 80 g | USDA (1 cup 158 g) |
| ½ cup boiled chickpeas | 82 g | USDA (1 cup 164 g) |
| 2 slices whole-wheat bread | 56 g | common 28 g slice |
| 1 tbsp cocoa powder | 5.4 g | USDA (1 cup 86 g) |
| 1 tbsp peanut butter | 16 g | USDA |
| 2 tbsp chia seeds | 24 g | USDA (1 tbsp 12 g) |
| 1 tbsp honey | 21 g | USDA |
| 1 tbsp dark chocolate chips | 14 g | label-style serving; needs label confirmation |
| ¼ tsp vanilla extract | 1.2 g | estimated density |
| 1 tsp pav bhaji masala | 2.3 g; 1 tbsp 7.5 g | estimated density 0.5 g/ml |
| 1 cup fresh moringa leaves | 35 g | leafy-green cup estimate |
| 1 scoop whey protein | 30 g | provisional label |

Cups cannot be resolved by the engine. Recipe rows must store grams (or ml for milk/water).

## 5. Missing measurements and ambiguities (owner confirmations)

| # | Missing item | Proposed default | Impact if different |
|---|---|---|---|
| 21 | Spinach/capsicum amount | 20 g each | small |
| 21 | Oil spray amount; chicken pre-cook | 5 g; mince cooked to 74°C first | +time, +8 kcal |
| 22 | Lemon squeeze; herb amount | 25 g; coriander 5 g | small |
| 25 | Chilli flakes; spring onion | 1 g; 15 g | small |
| 27 | Oil spray | 5 g | small |
| 28 | ½ cup capsicum & onion split | 40 g + 40 g | small |
| 29 | Chicken piece type; kasuri methi; oil vs ghee | boneless breast; 1 g; oil | bone-in lowers edible protein |
| 30 | Marination time; herbs; pasta type | 10 min; 0.5 g each; whole-wheat | time; fiber |
| 31 | Carrot/cabbage split; spring onion; stock or water | 40 g + 40 g; 15 g; water | water default adds 0 kcal |
| 32 | Coriander paste ratio | 20/5/5 g | small |
| 33 | Herb; lemon juice; yogurt | coriander 5 g; 15 g; hung curd | small |
| 35 | Ginger-garlic paste; water; pav bhaji masala blend; portion | 1 tsp; 100 ml; new blend; as listed | material (+106 kcal vs source) |
| 36 | Cooked or soaked rice; onion/tomato count | cooked rice; 1 onion + 1 tomato | raw soaked variant raises energy/portion |
| 37 | Onion/capsicum; chilli flakes | 20 g each; 0.5 g | small |
| 38 | Whey brand/scoop; hung-curd amount for alternative | 30 g scoop; 100 g curd | protein–fat balance |
| 39 | Chia and honey measures; milk fat | 24 g; 21 g; whole milk | moderate |
| 40 | Number of balls per batch; whey optional; milk splash | 4 balls (2 servings); whey included; 5 g milk | per-serving macros change |

## 6. Proposed recipe values (owner approval needed)

- Use the deterministic engine (as for Stage D recipes, `finalizeImported`) so tags (`high-protein`, `quick`,
  `budget`) are derived from the calculated values. **Do not** copy the source macros as application values.
- Nutrition per serving = the calculated per-portion values in section 1. #38 qualifies for `high-protein`
  (36 g P). #40 does **not** qualify as written (8–10.5 g P per 2 balls); do not tag it high-protein.
- Include fiber where evidence supports it (all rows above carry fiber except where a line lacks fiber data).
- Keep the 57-record legacy nutrition correction register unchanged.
- Source estimates remain in the assessment table only as reference.
