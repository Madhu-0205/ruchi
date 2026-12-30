# STAGE P6 — DUPLICATE AND VARIANT REGISTER

Date: 2026-12-29
Scope: comparison of all 35 supplied candidates against the current 230-recipe catalog (`src/lib/data/recipes-*.ts`). No catalog change.

## 1. Method

Each candidate was compared on:
- canonical title and aliases;
- main protein and other canonical ingredients;
- cooking method and equipment;
- meal role and serving basis;
- existing variants and near names.

All 230 existing recipes include the 20 Stage P3 recipes from `recipes-m.ts` (#21–#40). All 35 proposed ids were checked against the 230 existing ids: **0 id clashes**.

## 2. Summary

| Classification | Count | Cand. numbers |
|---|---|---|
| Genuinely new recipe | 17 | 3, 7, 8, 9, 11, 15, 16, 17, 21, 22, 24, 26, 29, 30, 31, 32, 35 |
| Meaningfully distinct variant (own new record recommended) | 18 | 1, 2, 4, 5, 6, 10, 12, 13, 14, 18, 19, 20, 23, 25, 27, 28, 33, 34 |
| Exact or near duplicate (REJECT recommended) | 0 | — |
| Requires owner clarification (HOLD for other reasons) | 11 | 8, 10, 15, 17, 18, 19, 22, 24, 31, 32, 33 |

No candidate is an exact or near duplicate that must be rejected. Several are close variants of existing recipes; the owner may still decline any close variant. No catalog count target is assumed.

## 3. Focus checks requested

| Existing recipe | Existing id | Candidate check |
|---|---|---|
| Paneer Tikka Masala | **No recipe with this name.** Existing: `paneer-tikka-pan` (snack, no gravy), `paneer-butter-masala` (cream/butter/cashew), `paneer-masala`, `paneer-curry`, `kadai-paneer`, `shahi-paneer` | #26 is a yogurt-based tikka masala gravy with no cream/butter/cashew. **New recipe** (not a duplicate). #12 is a close variant of `kadai-paneer`. |
| Egg Bhurji | `egg-bhurji`; also `egg-toast`, `masala-egg-sandwich`, `paneer-egg-bhurji`, `egg-paneer-wrap`, `masala-omelette`, `tomato-omelette` | #25 uses 2 whole eggs + 2 whites, pav bhaji masala and 2 slices whole-wheat toast as a breakfast plate. **Meaningful variant** (engine protein 29.6 g vs existing recipe role/format differs). |
| Khichdi | `moong-khichdi` (rice + moong dal), `maharashtrian-masala-khichdi`, `vrat-sabudana-khichdi` | #4 uses cooked rajma + quinoa + moong dal (no rice). #14 uses moong dal + rice + paneer + spinach/carrot (no tomato/onion). Both are **meaningful distinct variants**; neither matches an existing record. |
| Chicken stir-fry | `chicken-stir-fry` (capsicum, onion, garlic, soy, vinegar, chili powder); also `chicken-pepper-fry`, `garlic-chilli-chicken` (P3), `chicken-rice-bowl`, `chicken-keema` | #27 uses cabbage + carrot, ginger-garlic, soy, vinegar, spring onion, mince or strips. **Meaningful variant.** #13 (zero-oil keema matar with mince) is a close variant of `chicken-keema` (which already contains peas). #34 (honey + sesame + capsicum) is a close variant of `garlic-chilli-chicken`/`chicken-stir-fry`. |
| Tofu bhurji | **No tofu recipe exists.** Tofu appears only as a substitution target (`paneer>tofu`) | #29 is a tofu + peas + tomato bhurji. **Genuinely new recipe.** #3, #16 are also first tofu-based recipes. |
| Pulao | `veg-pulao`, `chicken-pulao`, `soya-chunk-pulao`, `chana-rice`, `one-pot-veg-rice`, `aloo-rice` | #10 uses cooked black chickpeas (kala chana) + soaked basmati rice + biryani masala. **Meaningful distinct variant** of `chana-rice`/pulao; held for rice-state clarification. |
| Oats recipes | `oats-veg-bowl` (masala oats), `curd-oats-bowl`, `banana-oats-smoothie`, `oat-omelette`, `high-fiber-oats-chilla`, `banana-oat-pancakes` | #8 (soya granules + oats upma) is a new combination. #23 (powdered oats + egg white dosa) is a variant of oats chilla/omelette. #31 (peanut butter + whey overnight oats) is new (no overnight oats in catalog). |

## 4. Per-candidate register

| # | Candidate (proposed id) | Closest existing recipe(s) | Key similarities | Key differences / evidence | Classification | Recommendation |
|---|---|---|---|---|---|---|
| 1 | High-Protein Soya Keema Bhurji (`soya-keema-bhurji`) | `soya-fry`, `soya-chunks-curry` | Soya + onion + tomato + ginger-garlic + spices | Soya **granules** (new identity) dry-sautéed as keema; green chilli/cumin/turmeric; no chili powder; 45 g dry soya single serving | Meaningfully distinct variant | PASS (new `soya-granules`) |
| 2 | Besan & Egg White Omelette Wrap (`besan-egg-white-omelette-wrap`) | `besan-chilla`, `egg-paneer-wrap`, `masala-omelette` | Besan + egg + onion/tomato + wrap format | 4 egg whites + 1 whole egg, besan batter cooked on tawa with whole-wheat chapati pressed on top; new chapati identity | Meaningfully distinct variant | PASS |
| 3 | Tofu & Broccoli Teriyaki Skillet (`tofu-broccoli-teriyaki`) | None (tofu only as swap); `chicken-stir-fry` for sauce style | Soy sauce + garlic/ginger stir-fry | First tofu + broccoli recipe; honey, sesame, teriyaki glaze | Genuinely new recipe | PASS |
| 4 | 1-Pot Rajma & Quinoa Khichdi (`rajma-quinoa-khichdi`) | `moong-khichdi`, `maharashtrian-masala-khichdi` | One-pot dal/grain khichdi | Cooked rajma + quinoa + moong dal, no rice; pressure cooker; new `rajma-cooked`, `quinoa` | Meaningfully distinct variant | PASS |
| 5 | Air-Fried Tandoori Chicken Tikka Bowl (`tandoori-chicken-tikka-bowl`) | `tandoori-chicken-pan`, `chicken-rice-bowl`, `chicken-tikka-masala` | Tandoori chicken + curd/spices | Bowl with charred onion/capsicum and chaat masala; no rice; air-fry/pan-sear | Meaningfully distinct variant | PASS |
| 6 | Curd & Paneer Protein Rice (Dahi Rice) (`curd-paneer-protein-rice`) | `curd-rice`, `paneer-rice`, `paneer-bhurji-rice-raita` | Rice + curd + tempering | Adds crumbled low-fat paneer + grated cucumber; new `paneer-low-fat`; 1 bowl | Meaningfully distinct variant | PASS |
| 7 | Lemon Coriander Egg Drop Soup (`lemon-coriander-egg-drop-soup`) | `pepper-chicken-soup`, `sweet-corn-soup` | Clear soup with egg/veg | First egg-drop soup; egg whites + whole egg ribbons, cornflour, lemon | Genuinely new recipe | PASS |
| 8 | Soya Granules & Oats Upma (`soya-oats-upma`) | `upma` (rava), `oats-veg-bowl` | Upma tempering + oats/veg | Soya granules + oats instead of rava; new soya-granules; state ambiguity | Genuinely new recipe | HOLD (soya state) |
| 9 | 1-Pan Peri-Peri Chicken & Sweet Potato (`peri-peri-chicken-sweet-potato`) | `chicken-pepper-fry`, `livezy-pepper-chicken-potato` | Chicken + pan-sear + spice | Sweet potato instead of potato; peri-peri seasoning; one-pan | Genuinely new recipe | PASS |
| 10 | Kala Chana Pulao (`kala-chana-pulao`) | `chana-rice`, `veg-pulao`, `soya-chunk-pulao` | Rice + chickpea + spices | Black chickpeas (new cooked identity), soaked rice, biryani masala, ghee | Meaningfully distinct variant | HOLD (rice state + new composite) |
| 11 | Spinach & Egg White Shakshuka (`spinach-egg-white-shakshuka`) | `tomato-egg-curry`, `masala-omelette`, `egg-bhurji` | Eggs + tomato/spinach | Shakshuka method (sauce wells, covered) with egg whites + whole egg; no existing shakshuka | Genuinely new recipe | PASS |
| 12 | Paneer & Capsicum Kadhai Stir-Fry (`paneer-capsicum-kadhai`) | `kadai-paneer` — **close** | Paneer + capsicum + onion + tomato + coriander/chili | Single serving, low-fat paneer, crushed coriander seeds + cumin + kasuri methi, no ginger-garlic/garam masala | Meaningfully distinct variant | PASS (close; owner may decline) |
| 13 | Zero-Oil Chicken Keema Matar (`zero-oil-chicken-keema-matar`) | `chicken-keema` — **close** | Chicken mince/keema + peas + onion/tomato + garam masala | Zero oil, chicken mince, cumin, 1 tbsp ginger-garlic, no chili powder | Meaningfully distinct variant | PASS (close; owner may decline) |
| 14 | Moong Dal & Paneer Khichdi (`moong-dal-paneer-khichdi`) | `moong-khichdi` — **close** | Moong dal + rice + cumin/turmeric/ghee | Adds paneer 75 g + spinach/carrot + hing; single serving; pressure cooker | Meaningfully distinct variant | PASS |
| 15 | Garlic Herb Fish & Zucchini Skillet (`garlic-herb-fish-zucchini`) | `fish-fry`, `fish-curry` | Fish + herbs + pan-sear | Zucchini + garlic + mixed herbs; no existing white-fish/zucchini skillet; species alternative + new fish identities | Genuinely new recipe | HOLD (species default) |
| 16 | Tofu & Sweet Corn Pepper Fry (`tofu-sweet-corn-pepper-fry`) | `masala-corn`, `chilli-paneer` (style) | Corn + pepper + stir-fry | First tofu + sweet corn pepper fry; 130 g tofu, curry leaves, soy | Genuinely new recipe | PASS |
| 17 | 1-Pot Creamy Mushroom & Chicken Rice (`mushroom-chicken-rice`) | `chicken-rice`, `chicken-rice-bowl`, `mushroom-masala` | Chicken + rice; mushroom | One-pot mushroom + chicken + rice, hung curd off-heat; new combination | Genuinely new recipe | HOLD (soaked rice state) |
| 18 | Besan & Paneer Chilla Pizza (`besan-paneer-chilla-pizza`) | `besan-paneer-chilla`, `besan-chilla` | Besan chilla + paneer | Pizza-style toppings: tomato sauce, onion/capsicum/corn, mozzarella, oregano, chilli flakes | Meaningfully distinct variant | HOLD (sauce/cheese/veg amounts) |
| 19 | Spicy Egg & Soya Fried Rice (`spicy-egg-soya-fried-rice`) | `egg-fried-rice` — **close** | Rice + egg + soy + veg | Adds soya granules + schezwan/chilli sauce; 2 whole eggs; no capsicum | Meaningfully distinct variant | HOLD (soya state) |
| 20 | Andhra Pepper Prawn Fry (`andhra-pepper-prawn-fry`) | `prawn-fry` — **close** | Prawn + pepper + curry leaves + oil | Fennel powder + onion; no chili/coriander powder; freshly crushed pepper | Meaningfully distinct variant | PASS (close; owner may decline) |
| 21 | Masoor Dal & Spinach Curry (`masoor-dal-spinach-curry`) | `dal-palak` — **close** | Dal + spinach + tomato + spices | Red masoor dal (new identity) instead of toor; no onion/garlic; oil not ghee | Genuinely new recipe | PASS (close; owner may decline) |
| 22 | Grilled Chicken & Hung Curd Shawarma Bowl (`chicken-hung-curd-shawarma-bowl`) | `chicken-rice-bowl`, `chicken-stir-fry` | Chicken + salad/bowl | Pita bread + lettuce + cucumber/tomato + garlic hung-curd dressing; no rice; new pita/lettuce | Genuinely new recipe | HOLD (pita/roti + salad amounts) |
| 23 | Oats & Egg White Dosa (source: High-Protein) (`oats-egg-white-dosa`) | `high-fiber-oats-chilla`, `oat-omelette`, `egg-dosa` | Oats + egg + dosa/chilla | Powdered oats + egg whites + rice flour, thin dosa; high-protein title unsupported by engine (17.1 g) | Meaningfully distinct variant | PASS (rename required) |
| 24 | Soya & Broccoli Garlic Stir-Fry (`soya-broccoli-garlic-stir-fry`) | `soya-fry`, `gobi-65` (broccoli absent) | Soya chunks + garlic + soy | First broccoli recipe; boiled/squeezed soya chunks stir-fried with garlic/soy/pepper | Genuinely new recipe | HOLD (soya state) |
| 25 | 1-Pan Egg Bhurji & Whole-Wheat Toast (`egg-bhurji-whole-wheat-toast`) | `egg-bhurji`, `egg-toast`, `masala-egg-sandwich` — **close** | Egg + onion/tomato + toast | 2 whole eggs + 2 whites, pav bhaji masala, 2 whole-wheat slices as part of breakfast plate | Meaningfully distinct variant | PASS (close; owner may decline) |
| 26 | Paneer Tikka Masala (No-Cream Yogurt Base) (`paneer-tikka-masala`) | None exact; `paneer-tikka-pan` is snack; `paneer-butter-masala` has butter/cashew/cream | Paneer + tomato + spices | No-cream hung-curd gravy, tandoori masala, kasuri methi; new dish | Genuinely new recipe | PASS |
| 27 | Chicken & Cabbage Stir-Fry (Deconstructed Egg Roll Bowl) (`chicken-cabbage-stir-fry`) | `chicken-stir-fry` — **close** | Chicken + soy + vinegar stir-fry | Cabbage + carrot, mince or strips, ginger-garlic, spring onion, no capsicum/onion/chili powder | Meaningfully distinct variant | PASS (close; owner may decline) |
| 28 | Foxtail Millet & Dal Pongal (source: High-Protein) (`foxtail-millet-dal-pongal`) | `ven-pongal` — **close** | Dal + pepper/cumin/ginger/curry leaves + ghee tempering | Foxtail millet (new identity) instead of rice; no cashew; hing; high-protein title unsupported (18.1 g) | Meaningfully distinct variant | PASS (rename required) |
| 29 | Tofu Bhurji With Peas & Tomatoes (`tofu-bhurji-peas-tomatoes`) | `paneer-bhurji`, `paneer-egg-bhurji` | Bhurji format | Tofu base (no existing tofu recipe); peas + tomato; veg | Genuinely new recipe | PASS |
| 30 | Chicken & Lentil (Dal) Stew (`chicken-lentil-dal-stew`) | `dal-rice`, `quick-chicken-curry`, `dal-tadka` | Chicken + dal + spices | First one-pot chicken + lentil stew; masoor/moong dal alternative; pressure cooker | Genuinely new recipe | PASS |
| 31 | Peanut Butter & Whey Overnight Oats (`peanut-butter-whey-overnight-oats`) | `curd-oats-bowl`, `oats-veg-bowl` | Oats + milk/curd + peanut butter | Overnight chilling, whey protein, chia, cinnamon; no existing overnight oats | Genuinely new recipe | HOLD (schema + scoop weight) |
| 32 | Paneer & Cocoa Mousse (`paneer-cocoa-mousse`) | None (no paneer dessert) | Paneer + cocoa + sweetener | Blended low-fat paneer mousse, chilled; new dessert | Genuinely new recipe | HOLD (equipment enum + profiles) |
| 33 | Roasted Chana & Peanut Chaat Bowl (`roasted-chana-peanut-chaat`) | `peanut-chaat` — **close** | Peanut + onion/tomato + chaat masala + lemon | Adds whole roasted chana (new identity), cucumber, green chilli, roasted cumin; peanut 15 g vs 100 g | Meaningfully distinct variant | HOLD (new identity + missing amounts) |
| 34 | Honey Chilli Chicken & Capsicum (`honey-chilli-chicken-capsicum`) | `garlic-chilli-chicken` (P3), `chicken-stir-fry` — **close** | Chicken + capsicum/onion + soy/chilli sauce | Honey glaze + sesame seeds; no green chilli/black pepper; single serving | Meaningfully distinct variant | PASS (close; owner may decline) |
| 35 | Banana Whey Mug Cake (`banana-whey-mug-cake`) | `banana-oat-pancakes`, `chocolate-protein-porridge`, `choco-nut-energy-balls` | Banana + oats + whey/chocolate | Microwave mug cake with oat flour + banana + whey + chocolate chips; new format/dessert | Genuinely new recipe | PASS |

## 5. Duplicate decision

No candidate is recommended for REJECT as an exact/near duplicate. Close variants (#12, #13, #20, #21, #25, #27, #28, #34) are recorded so the owner can decline any of them without affecting the rest. The catalog is not forced to 265.
