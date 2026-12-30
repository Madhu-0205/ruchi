# STAGE P6 — APPROVAL REGISTER

Date: 2026-12-29
Status: **STOPPED FOR OWNER REVIEW.** No recipe, ingredient, image, schema, test, env, migration or commit was changed. Implementation needs separate written authorization after the owner decides each item below.

## 1. Owner decision list

| ID | Decision requested | Recommendation / default | Blocking? |
|---|---|---|---|
| D-P6-01 | Accept the 35-recipe source and the duplicate classification (17 genuinely new, 18 meaningful variants, 0 rejected). | Accept as evidence; no source recipe is discarded. | No — review basis |
| D-P6-02 | Approve the **23 new canonical ingredient identities** (list in canonical ingredient register) and the `fennel powder` alias on `fennel-seeds`. | Approve 23 new ids; do not merge distinct foods. | **Yes** — blocks all implementation |
| D-P6-03 | Accept that all new nutrition profiles are provisional and need real references/labels before shipping; confirm no invented FDC/IFCT values are required for Stage P6. | Accept provisional; capture references in implementation review. | **Yes** for nutrition accuracy |
| D-P6-04 | Confirm **servings = 1** for all 35 recipes and the proposed yield labels. | Confirm 1 serving. | **Yes** |
| D-P6-05 | Approve title renames to remove unsupported "High-Protein" claims: #10 "Kala Chana Pulao", #23 "Oats & Egg White Dosa", #28 "Foxtail Millet & Dal Pongal". Keep the six supported High-Protein titles (#1, #6, #14, #18, #32, #35). | Rename the three; keep the six. | **Yes** for #10, #23, #28 |
| D-P6-06 | Confirm dry-weight default for soya granules in #8 (30 g), #19 (30 g), #24 (40 g soya chunks). #1 already states dry weight. | Dry weight before soaking/boiling. | **Yes** — blocks #8, #19, #24 |
| D-P6-07 | Confirm soaked rice in #10 and #17 = 50 g dry-rice equivalent per ½ cup soaked (drained). | 50 g dry equivalent. | **Yes** — blocks #10, #17 |
| D-P6-08 | Confirm fish species default in #15: tilapia, with basa and kingfish swaps; or choose another default. | Tilapia. | **Yes** — blocks #15 |
| D-P6-09 | Confirm #18 amounts for tomato sauce, mozzarella and vegetables, and composite handling of tomato sauce. | Proposed defaults in canonical register; or provide exact amounts. | **Yes** — blocks #18 |
| D-P6-10 | Confirm #22 pita amount (60 g) and the roti/chapati alternative, plus salad amounts. | Pita default; roti unresolved. | **Yes** — blocks #22 |
| D-P6-11 | Confirm #33 bhuna chana (roasted split chana) identity and fresh salad amounts. | New `roasted-chana` identity; proposed amounts. | **Yes** — blocks #33 |
| D-P6-12 | Confirm #31 overnight oats timing: raise `timeMin`/`restMin` max from 240 to **720 min** (485 total honest), or approve a 4 h minimum (245 total) with "best overnight" wording. Also confirm whey scoop = 30 g. | Raise max to 720 min; scoop 30 g (label needed). | **Yes** — blocks #31 |
| D-P6-13 | Confirm #32 blender/mixer equipment: add `blender` to the equipment enum (preferred), or use `none` plus explicit text; confirm milk range default 2.5 tbsp (38 g); confirm quick tag with 20 min total including 15 min chill. | Add `blender`; 38 g; decide quick policy. | **Yes** — blocks #32 |
| D-P6-14 | Confirm #26 default tandoori masala, #27 default chicken-mince (breast strips swap), #30 default masoor-dal (moong swap), #32/#35 milk range 2.5 tbsp (38 g), whey scoop 30 g, #35 oat flour new identity (oats swap). | As listed. | **Yes** for affected recipes |
| D-P6-15 | Approve or edit the 30 proposed substitutions (readiness report) and confirm no substitution is auto-applied. | Approve list; keep no-auto-swap. | No for PASS recipes; affects future swaps |
| D-P6-16 | Accept image specifications and provenance workflow; approve image generation only in a later authorized stage. | Accept specs; generate after recipe approval. | No — later stage |
| D-P6-17 | Approve the implementation scope in the blueprint (code, tests, no DB migration, no commit yet). | Separate authorization after decisions. | **Yes** — implementation gate |

## 2. Per-recipe approval table

PASS = no recipe-level blocker found; still subject to global decisions D-P6-02/03/04 and any noted condition. HOLD = material ambiguity or schema gap must be resolved first. REJECT = none.

| # | Source title | Proposed id | Status | Conditions / blockers / notes |
|---|---|---|---|---|
| 1 | High-Protein Soya Keema Bhurji | soya-keema-bhurji | **PASS** | New `soya-granules`; dry weight stated in source; High-Protein title supported (26.6 g). Swaps authored. |
| 2 | Besan Egg White Omelette Wrap | besan-egg-white-omelette-wrap | **PASS** | New `whole-wheat-chapati`; cook egg fully (71 °C). |
| 3 | Tofu Broccoli Teriyaki | tofu-broccoli-teriyaki | **PASS** | New `broccoli`; tofu → paneer swap proposed. |
| 4 | Rajma Quinoa Khichdi | rajma-quinoa-khichdi | **PASS** | New `rajma-cooked`, `quinoa`; pressure-cooker safety; ghee → oil swap. |
| 5 | Tandoori Chicken Tikka Bowl | tandoori-chicken-tikka-bowl | **PASS** | Air-fryer is source alternative; default pan/stove method, air-fryer in tip. All ids existing. |
| 6 | High-Protein Curd Paneer Protein Rice | curd-paneer-protein-rice | **PASS** | New `paneer-low-fat`; High-Protein supported (29.7 g); assumes cooked rice ready; safety: cooked rice handling. |
| 7 | Lemon Coriander Egg Drop Soup | lemon-coriander-egg-drop-soup | **PASS** | All ids existing; no High-Protein claim; not tagged high-protein (18.0 g). |
| 8 | Soya Oats Upma | soya-oats-upma | **HOLD** | D-P6-06 dry vs soaked soya weight (30 g). Title/time corrected (+8 min soak). |
| 9 | Peri-Peri Chicken Sweet Potato | peri-peri-chicken-sweet-potato | **PASS** | New `sweet-potato`, `peri-peri-seasoning`; composite fail-closed label note. |
| 10 | High-Protein Kala Chana Pulao | kala-chana-pulao | **HOLD** | D-P6-07 soaked rice 50 g dry equivalent; D-P6-05 rename drop High-Protein (calc 16.1 g). New `kala-chana-cooked`, `biryani-masala`. |
| 11 | Spinach Egg White Shakshuka | spinach-egg-white-shakshuka | **PASS** | All ids existing; safety correction: yolks fully set (71 °C). |
| 12 | Paneer Capsicum Kadhai | paneer-capsicum-kadhai | **PASS** | New `paneer-low-fat`; swap to regular paneer. |
| 13 | Zero-Oil Chicken Keema Matar | zero-oil-chicken-keema-matar | **PASS** | All ids existing; mince 74 °C. |
| 14 | High-Protein Moong Dal Paneer Khichdi | moong-dal-paneer-khichdi | **PASS** | All ids existing; High-Protein supported (31.8 g); pressure cooker; swaps paneer→tofu, ghee→oil. |
| 15 | Garlic Herb Fish with Zucchini | garlic-herb-fish-zucchini | **HOLD** | D-P6-08 fish default (tilapia vs basa/kingfish); new `tilapia`/`zucchini`; fish 63 °C. |
| 16 | Tofu Sweet Corn Pepper Fry | tofu-sweet-corn-pepper-fry | **PASS** | All ids existing; tofu → paneer swap. |
| 17 | Mushroom Chicken Rice | mushroom-chicken-rice | **HOLD** | D-P6-07 soaked rice 50 g dry equivalent; all other ids existing; swaps hung curd→milk, butter→oil. |
| 18 | High-Protein Besan Paneer Chilla Pizza | besan-paneer-chilla-pizza | **HOLD** | D-P6-09 amounts for sauce/cheese/veg and composite sauce; new `tomato-sauce`, `mozzarella`; High-Protein supported (27.1 g). |
| 19 | Spicy Egg Soya Fried Rice | spicy-egg-soya-fried-rice | **HOLD** | D-P6-06 dry vs boiled soya weight (30 g); cooked-rice safety; new `soya-granules`. |
| 20 | Andhra Pepper Prawn Fry | andhra-pepper-prawn-fry | **PASS** | All ids existing; prawn 63 °C/opaque. |
| 21 | Masoor Dal Spinach Curry | masoor-dal-spinach-curry | **PASS** | New `masoor-dal`; source kcal understates dry dal; moong swap proposed. |
| 22 | Chicken Hung Curd Shawarma Bowl | chicken-hung-curd-shawarma-bowl | **HOLD** | D-P6-10 pita/roti alternative and salad amounts; new `lettuce`, `pita-bread`; chicken 74 °C. |
| 23 | High-Protein Oats & Egg White Dosa | oats-egg-white-dosa | **PASS** | All ids existing; condition D-P6-05 rename drop High-Protein (calc 17.1 g). |
| 24 | Soya Broccoli Garlic Stir Fry | soya-broccoli-garlic-stir-fry | **HOLD** | D-P6-06 dry vs boiled soya-chunk weight (40 g); new `broccoli`. |
| 25 | Egg Bhurji Whole Wheat Toast | egg-bhurji-whole-wheat-toast | **PASS** | All ids existing; safety correction: eggs fully set. |
| 26 | Paneer Tikka Masala | paneer-tikka-masala | **PASS** | All ids existing; D-P6-14 tandoori default; swaps paneer→tofu, tandoori→garam. |
| 27 | Chicken Cabbage Stir Fry | chicken-cabbage-stir-fry | **PASS** | All ids existing; D-P6-14 chicken-mince default; breast strips swap from source. |
| 28 | High-Protein Foxtail Millet Dal Pongal | foxtail-millet-dal-pongal | **PASS** | New `foxtail-millet`; condition D-P6-05 rename drop High-Protein (calc 18.1 g); pressure cooker. |
| 29 | Tofu Bhurji with Peas & Tomatoes | tofu-bhurji-peas-tomatoes | **PASS** | All ids existing; tofu → paneer swap. |
| 30 | Chicken Lentil Dal Stew | chicken-lentil-dal-stew | **PASS** | New `masoor-dal`; D-P6-14 masoor default, moong swap; pressure cooker; chicken 74 °C. |
| 31 | Peanut Butter Whey Overnight Oats | peanut-butter-whey-overnight-oats | **HOLD** | D-P6-12 schema max 240 vs 480 rest (485 total) and whey scoop 30 g; new `skimmed-milk`. |
| 32 | High-Protein Paneer Cocoa Mousse | paneer-cocoa-mousse | **HOLD** | D-P6-13 blender equipment gap, milk range 38 g, quick tag with chill; new `paneer-low-fat`. |
| 33 | Roasted Chana Peanut Chaat | roasted-chana-peanut-chaat | **HOLD** | D-P6-11 bhuna chana (`roasted-chana`) identity and salad amounts. |
| 34 | Honey Chilli Chicken Capsicum | honey-chilli-chicken-capsicum | **PASS** | All ids existing; chicken 74 °C; chilli sauce fail-closed fish/shellfish. |
| 35 | High-Protein Banana Whey Mug Cake | banana-whey-mug-cake | **PASS** | New `oat-flour`; High-Protein supported (28.0 g); D-P6-14 whey scoop/milk range; time 5 min; microwave safety. |

## 3. Counts and catalog effect

| Measure | Count |
|---|---|
| Source recipes reviewed | 35 |
| **PASS** | **24** (#1, 2, 3, 4, 5, 6, 7, 9, 11, 12, 13, 14, 16, 20, 21, 23, 25, 26, 27, 28, 29, 30, 34, 35) |
| **HOLD** | **11** (#8, 10, 15, 17, 18, 19, 22, 24, 31, 32, 33) |
| **REJECT** | **0** |
| New ingredient identities proposed | 23 (existing 162 → potential 185) |
| Alias addition proposed | 1 (`fennel powder` on `fennel-seeds`) |
| Existing catalog recipes | 230 |
| Catalog if only PASS approved first | **254** (230 + 24) — not forced |
| Catalog if all 35 approved after HOLDs resolve | **265** (230 + 35) — not forced |
| Existing tests / baseline | 1797 passed, 1 skipped (126 files passed, 1 skipped); tsc 0; lint 0; branch `main`, HEAD `c9f0a0c` before Stage P6 |
| Images generated in Stage P6 | **0** (230 manifest entries, 232 WebP unchanged) |
| App source / env / migrations / commits changed | **0** |

The 230-recipe or 265-recipe target is **not** a goal. Only genuinely new recipes and meaningful variants are proposed. Recipe count stays at 230 until the owner approves and separately authorizes implementation.
