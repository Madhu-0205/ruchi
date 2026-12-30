# STAGE P6.1 — FINAL ACCEPTANCE

Date: 2026-12-29
Status: **STAGE P6.1 COMPLETE — STOPPED FOR OWNER REVIEW AND EXPLICIT IMPLEMENTATION AUTHORIZATION.** No application source, live catalog, ingredient, image, schema, test, dependency, env, migration, commit or push was changed in this stage. Only the nine Stage P6.1 reports were created under `recipe-import/`.

## 1. Final disposition of all 35 candidates

| Measure | Count |
|---|---|
| Source candidates | 35 |
| **Approved (34)** — includes conditional approvals requiring new ids/schema/labels | **34** |
| **Held** | **1** (#8 soya-oats-upma: soya weight state ambiguous) |
| **Rejected** | **0** |
| Renamed titles approved | 3 (#10 Kala Chana Pulao; #23 Oats & Egg White Dosa; #28 Foxtail Millet & Dal Pongal) |
| High-protein eligible among approved (unrounded ≥20 g) | 28 of 34; total 29 of 35 including #8 dry reference; global threshold unchanged |
| Quick eligible among approved (total ≤20 min) | 24 of 34; #31 not quick; #32 quick with 20 min including chill; global threshold unchanged |

### Final disposition summary table

| # | Source title | Proposed id (final title where renamed) | Status | Time (quick) | Per serving kcal / P / fibre | HP tag | Primary condition / note |
|---|---|---|---|---|---|---|---|
| 1 | High-Protein Soya Keema Bhurji | `soya-keema-bhurji` — High-Protein Soya Keema Bhurji | APPROVED (conditional) | 21 (no) | 286 / 27 / 10.4 | yes | New soya-granules; dry weight. Swaps. |
| 2 | Besan & Egg White Omelette Wrap | `besan-egg-white-omelette-wrap` — Besan & Egg White Omelette Wrap | APPROVED (conditional) | 12 (quick) | 381 / 31 / 4.5 | yes | New whole-wheat-chapati; new chapati profile proxy. |
| 3 | Tofu & Broccoli Teriyaki Skillet | `tofu-broccoli-teriyaki` — Tofu & Broccoli Teriyaki Skillet | APPROVED (conditional) | 15 (quick) | 331 / 27 / 2.8 | yes | New broccoli; tofu→paneer swap. |
| 4 | 1-Pot Rajma & Quinoa Khichdi | `rajma-quinoa-khichdi` — 1-Pot Rajma & Quinoa Khichdi | APPROVED (conditional) | 25 (no) | 521 / 27 / 18.9 | yes | New rajma-cooked, quinoa; pressure cooker; ghee→oil swap. |
| 5 | Air-Fried Tandoori Chicken Tikka Bowl | `tandoori-chicken-tikka-bowl` — Air-Fried Tandoori Chicken Tikka Bowl | APPROVED (conditional) | 29 (no) | 412 / 60 / 2.6 | yes | All ids existing; pan default, air-fryer in tip; 74 °C. |
| 6 | Curd & Paneer Protein Rice (Dahi Rice) | `curd-paneer-protein-rice` — Curd & Paneer Protein Rice (Dahi Rice) | APPROVED (conditional) | 10 (quick) | 461 / 26 / 2.4 | yes | New paneer-low-fat label profile; 71 °C/cooked-rice safety. |
| 7 | Lemon Coriander Egg Drop Soup | `lemon-coriander-egg-drop-soup` — Lemon Coriander Egg Drop Soup | APPROVED (conditional) | 12 (quick) | 156 / 18 / 1.1 | no | All ids existing; egg 71 °C; not HP. |
| 8 | Soya Granules & Oats Upma | `soya-oats-upma` — Soya Granules & Oats Upma | HOLD | 21 (no) | 362 / 24 / 11.6 | yes (dry reference only) | HOLD: soya weight state ambiguous (dry vs soaked 30 g); no catalog entry. |
| 9 | 1-Pan Peri-Peri Chicken & Sweet Potato | `peri-peri-chicken-sweet-potato` — 1-Pan Peri-Peri Chicken & Sweet Potato | APPROVED (conditional) | 20 (quick) | 425 / 52 / 4.5 | yes | New sweet-potato, peri-peri composite label. |
| 10 | High-Protein Kala Chana Pulao | `kala-chana-pulao` — Kala Chana Pulao | APPROVED (conditional) | 42 (no) | 475 / 16 / 12.5 | no | Rename; new kala-chana-cooked (boiled), biryani-masala; 50 g dry rice soaked 20 min; 42 min total. |
| 11 | Spinach & Egg White Shakshuka | `spinach-egg-white-shakshuka` — Spinach & Egg White Shakshuka | APPROVED (conditional) | 15 (quick) | 273 / 25 / 5.2 | yes | All ids existing; yolks fully set 71 °C correction. |
| 12 | Paneer & Capsicum Kadhai Stir-Fry | `paneer-capsicum-kadhai` — Paneer & Capsicum Kadhai Stir-Fry | APPROVED (conditional) | 15 (quick) | 281 / 21 / 5.4 | yes | New paneer-low-fat; 21.1 g P still HP. |
| 13 | Zero-Oil Chicken Keema Matar | `zero-oil-chicken-keema-matar` — Zero-Oil Chicken Keema Matar | APPROVED (conditional) | 20 (quick) | 382 / 37 / 6.8 | yes | All ids existing; chicken mince 74 °C. |
| 14 | High-Protein Moong Dal & Paneer Khichdi | `moong-dal-paneer-khichdi` — High-Protein Moong Dal & Paneer Khichdi | APPROVED (conditional) | 23 (no) | 632 / 32 / 10.3 | yes | All ids existing; pressure cooker; large bowl; swaps. |
| 15 | Garlic Herb Fish & Zucchini Skillet | `garlic-herb-fish-zucchini` — Garlic Herb Fish & Zucchini Skillet | APPROVED (conditional) | 15 (quick) | 233 / 34 / 1.8 | yes | New tilapia default (USDA raw); new zucchini; basa/kingfish not added; fish 63 °C. |
| 16 | Tofu & Sweet Corn Pepper Fry | `tofu-sweet-corn-pepper-fry` — Tofu & Sweet Corn Pepper Fry | APPROVED (conditional) | 15 (quick) | 311 / 23 / 2.5 | yes | All ids existing; tofu→paneer swap. |
| 17 | 1-Pot Creamy Mushroom & Chicken Rice | `mushroom-chicken-rice` — 1-Pot Creamy Mushroom & Chicken Rice | APPROVED (conditional) | 44 (no) | 509 / 55 / 1.7 | yes | All ids existing; 50 g dry rice soaked 20 min; 44 min total; swaps. |
| 18 | High-Protein Besan & Paneer Chilla Pizza | `besan-paneer-chilla-pizza` — High-Protein Besan & Paneer Chilla Pizza | APPROVED (conditional) | 15 (quick) | 458 / 27 / 5.2 | yes | New mozzarella, tomato-sauce; estimated veg 20 g each, sauce 30 g; cheese 15 g; no egg (veg). |
| 19 | Spicy Egg & Soya Fried Rice | `spicy-egg-soya-fried-rice` — Spicy Egg & Soya Fried Rice | APPROVED (conditional) | 21 (no) | 430 / 25 / 3.7 | yes | 30 g boiled & squeezed soya = new soya-boiled; 24.7 g P HP; 21 min includes boil if starting dry. |
| 20 | Andhra-Style Pepper Prawn Fry | `andhra-pepper-prawn-fry` — Andhra-Style Pepper Prawn Fry | APPROVED (conditional) | 15 (quick) | 283 / 45 / 2.8 | yes | All ids existing; fennel powder alias; prawn 63 °C. |
| 21 | 1-Pot Masoor Dal & Spinach Curry | `masoor-dal-spinach-curry` — 1-Pot Masoor Dal & Spinach Curry | APPROVED (conditional) | 20 (quick) | 434 / 28 / 13.6 | yes | New masoor-dal dry; moong swap. |
| 22 | Grilled Chicken & Hung Curd Shawarma Bowl | `chicken-hung-curd-shawarma-bowl` — Grilled Chicken & Hung Curd Shawarma Bowl | APPROVED (conditional) | 20 (quick) | 550 / 63 / 3.4 | yes | New pita-bread, lettuce; pita 60 g default, chapati 45 g swap; cucumber/tomato 50 g estimated. |
| 23 | High-Protein Oats & Egg White Dosa | `oats-egg-white-dosa` — Oats & Egg White Dosa | APPROVED (conditional) | 12 (quick) | 268 / 17 / 4.5 | no | Rename; all ids existing; 17.1 g P not HP. |
| 24 | Soya & Broccoli Garlic Stir-Fry | `soya-broccoli-garlic-stir-fry` — Soya & Broccoli Garlic Stir-Fry | APPROVED (conditional) | 20 (quick) | 152 / 13 / 4.8 | no | 40 g boiled & squeezed soya = new soya-boiled; 13.0 g P not HP; 20 min includes boil. |
| 25 | 1-Pan Egg Bhurji & Whole-Wheat Toast | `egg-bhurji-whole-wheat-toast` — 1-Pan Egg Bhurji & Whole-Wheat Toast | APPROVED (conditional) | 10 (quick) | 437 / 30 / 6.9 | yes | All ids existing; eggs fully set 71 °C correction. |
| 26 | Paneer Tikka Masala (No-Cream Yogurt Base) | `paneer-tikka-masala` — Paneer Tikka Masala (No-Cream Yogurt Base) | APPROVED (conditional) | 20 (quick) | 514 / 31 / 3.9 | yes | All ids existing; tandoori default; swaps paneer→tofu, tandoori→garam. |
| 27 | Chicken & Cabbage Stir-Fry (Deconstructed Egg Roll Bowl) | `chicken-cabbage-stir-fry` — Chicken & Cabbage Stir-Fry (Deconstructed Egg Roll Bowl) | APPROVED (conditional) | 18 (quick) | 352 / 32 / 5.8 | yes | All ids existing; chicken-mince default; breast strips swap. |
| 28 | High-Protein Foxtail Millet & Dal Pongal | `foxtail-millet-dal-pongal` — Foxtail Millet & Dal Pongal | APPROVED (conditional) | 24 (no) | 384 / 18 / 11.9 | no | Rename; new foxtail-millet; pressure cooker; 18.1 g P not HP. |
| 29 | Tofu Bhurji With Peas & Tomatoes | `tofu-bhurji-peas-tomatoes` — Tofu Bhurji With Peas & Tomatoes | APPROVED (conditional) | 13 (quick) | 357 / 27 / 5.9 | yes | All ids existing; tofu→paneer swap. |
| 30 | 1-Pot Chicken & Lentil (Dal) Stew | `chicken-lentil-dal-stew` — 1-Pot Chicken & Lentil (Dal) Stew | APPROVED (conditional) | 25 (no) | 535 / 61 / 9.8 | yes | New masoor-dal; masoor default; moong swap; pressure cooker; chicken 74 °C. |
| 31 | Peanut Butter & Whey Overnight Oats | `peanut-butter-whey-overnight-oats` — Peanut Butter & Whey Overnight Oats | APPROVED (conditional) | 485 (no) | 442 / 39 / 6.7 | yes | New skimmed-milk; 480 rest; schema max 240→720 required; whey 30 g provisional label gap; not quick. |
| 32 | High-Protein Paneer & Cocoa Mousse | `paneer-cocoa-mousse` — High-Protein Paneer & Cocoa Mousse | APPROVED (conditional) | 20 (quick) | 295 / 24 / 1.8 | yes | New paneer-low-fat; blender enum required; milk 38 g estimated; 20 min incl 15 min chill; quick under existing rule; HP. |
| 33 | Roasted Chana & Peanut Chaat Bowl | `roasted-chana-peanut-chaat` — Roasted Chana & Peanut Chaat Bowl | APPROVED (conditional) | 8 (quick) | 350 / 17 / 13.8 | no | New roasted-chana; estimated onion 40 g, tomato/cucumber 50 g; not HP. |
| 34 | 1-Pan Honey Chilli Chicken & Capsicum | `honey-chilli-chicken-capsicum` — 1-Pan Honey Chilli Chicken & Capsicum | APPROVED (conditional) | 15 (quick) | 425 / 52 / 1.9 | yes | All ids existing; chicken 74 °C; chilli sauce fail-closed. |
| 35 | High-Protein Banana Whey Mug Cake | `banana-whey-mug-cake` — High-Protein Banana Whey Mug Cake | APPROVED (conditional) | 5 (quick) | 273 / 28 / 2.7 | yes | New oat-flour; whey 30 g provisional label gap; 5 min; microwave safety; HP. |
## 2. Actual proposed catalog and ingredient additions

| Item | Proposed actual addition |
|---|---|
| Approved recipes if authorized | **34** (all source recipes except #8) |
| Potential final catalog size if 34 implemented | **264** (230 + 34), not forced to 265 |
| If #8 is later approved | 265 recipes |
| New ingredient identities proposed | **22**: `soya-granules`, `soya-boiled`, `broccoli`, `quinoa`, `rajma-cooked`, `sweet-potato`, `peri-peri-seasoning`, `paneer-low-fat`, `zucchini`, `tilapia`, `lettuce`, `pita-bread`, `foxtail-millet`, `skimmed-milk`, `masoor-dal`, `kala-chana-cooked`, `biryani-masala`, `roasted-chana`, `tomato-sauce`, `mozzarella`, `whole-wheat-chapati`, `oat-flour` |
| Potential ingredient count | **184** (preserve 162 + add 22), not forced to 185 |
| Rejected/not added identities | `basa`, `kingfish` (optional fish variants only; no required approved default; exact species evidence not established); no new fennel id |
| Alias additions | `fennel powder` on `fennel-seeds`; `korralu` on `foxtail-millet` (source-supplied Telugu) |
| Alias correction | Remove `mozzarella` from existing `cheese` aliases; add new `mozzarella` |
| Pantry changes | None; existing pantry assumptions unchanged; no new id assumed pantry |
| Existing recipes/ingredients/nutrition | Preserved unchanged |
| Images generated/registered | **0**; existing 230 manifest entries and 232 WebP files preserved |
| Source file | Unchanged, 18,403 bytes, sha256 `7aadb5b6318c3731ce29fafc219059492b223ec693d7935a541e8813425b5ca1` |

## 3. Remaining nutrition evidence gaps and label requirements

| Category | Items | Honest status |
|---|---|---|
| Reference-based profiles with caveats | `tilapia` (USDA raw), `broccoli` (USDA), `whole-wheat-chapati` (USDA commercial plain chapati proxy), `paneer-low-fat` (Desi Fresh Foods label, brand-specific), `kala-chana-cooked` (USDA boiled chickpea proxy, not black-chana-specific) | Documented in canonical evidence; proxies/brand need owner acceptance before calling verified |
| Provisional new profiles needing exact source or label | `soya-granules` (brand label), `soya-boiled` (published boiled estimate; hydration varies), `quinoa`, `rajma-cooked`, `sweet-potato`, `zucchini`, `lettuce`, `foxtail-millet`, `skimmed-milk` (plus density 1.03 g/ml estimated), `masoor-dal`, `roasted-chana`, `oat-flour`, `pita-bread`, `mozzarella` | Values documented as provisional; do not call independently verified; capture source/label before shipping |
| Composite/label-required products | `peri-peri-seasoning`, `biryani-masala`, `tomato-sauce`, `paneer-low-fat`, `mozzarella`, `pita-bread`, `whole-wheat-chapati`, `roasted-chana` | Product labels required; allergen fail-closed profiles remain; no invented labels or FDC IDs |
| Existing product profile with label gap | `whey-protein` (existing provisional 400/80/10/5; 30 g scoop reference) | Used by #31/#35; actual product label and scoop weight must be checked; do not assume every scoop is 30 g |
| Source macro discrepancies | Large gaps for #5, #14, #21, #22, #24, #26; smaller gaps throughout | Explained in nutrition report; engine values not adjusted to match source; source macros never copied |
| Physical validation | All 35 recipes; cooking temperatures, yields and times; label values | **Not physically tested**; `testStatus: "estimated"`; no thermometer/cooking claims made |

## 4. Required schema changes (not implemented)

| Change | Exact proposal | Reason |
|---|---|---|
| `timeMin` and `restMin` maxima | Raise from 240 to **720 min** (12 h) in `src/lib/data/schemas.ts`; absolute minimum needed is `timeMin` 485 and `restMin` 480 for #31 | 5 min prep + 480 min refrigeration = 485 min total; current schema rejects >240. Backward-compatible upper-bound expansion; no DB migration; filters/sort/display consumers audited; quick threshold stays 20. `ThaliHero` derived time display and raw "485 min" formatting need UI attention. |
| Equipment enum | Add `"blender"` to `Equipment` in `src/lib/types/index.ts` and to equipment enum in `src/lib/data/schemas.ts`; recipe #32 uses `equipment: ["blender"]` | Source explicitly requires mixer/blender; current enum has no blender and recipe must not claim equipment-free. Existing UI text renders `blender` via replace("_", " "). |
| No change | Global quick threshold (≤20 min), global high-protein threshold (≥20 g unrounded), existing macro thresholds, DB/auth architecture | Owner condition: do not change global thresholds or restrictions. |

## 5. Cooking-first integration dependencies

1. Add the 22 ingredient identities, both aliases, mozzarella alias correction, 22 allergen profiles and `tilapia` to `MEAT_INGREDIENTS` before any recipe can resolve fully. Existing canonical matching, readiness, inline allergy review, Start Cooking, guided mode and return context are already implemented and reused.
2. Add 34 recipes (`recipes-p6.ts` registered through `finalizeImported(validate(...))`) with line grams from the nutrition report, 25 approved substitutions, safety text and estimated yield labels. Keep #8 out.
3. Add the two schema changes above. Handle long-time display in MealDetail/RecipeStory/ThaliHero; Kitchen quantity tracking remains presence-only (existing known limitation; no new engine).
4. **Image/manifest gate:** the current `stage-p4.test.ts` requires every recipe in `RECIPES` to have a manifest entry and every manifest entry to have a real 1184×880 WebP. Recipe activation and the 34 image/manifest entries must be coordinated in a separately authorized release, or the owner must explicitly approve a pending-image contract change. No image was generated or registered in this stage.
5. Update hardcoded test baselines when implemented: stage-p3 (recipes/ingredients/manifest; fix `INGREDIENTS.slice(144)`), stage-p4 (recipes/manifest count 264, WebP 266, existing P4 assets intact), stage-d (264/184), measurement-evidence (264/complete 264), readiness (264); add `stage-p6_1.test.ts`. Baseline observed before work: 1797 passed/1 skipped, tsc 0, lint 0.
6. No parallel matcher, nutrition or cooking engine; no DB migration; no auth/DB change.

## 6. Final acceptance statement

Stage P6.1 is complete as a validation and planning stage. **34 recipes are approved with stated conditions, 1 recipe (#8) remains on HOLD, 0 are rejected.** All independently resolvable requirements were completed: baseline verified, owner decisions reconciled, canonical evidence recorded, nutrition and scaling verified for all 35, food safety and timing audited (including schema/gap analysis), cooking-first compatibility checked, substitutions reviewed, image handoff prepared for 34, and implementation blueprint updated. No implementation or image generation is authorized by this stage. Work stops here and waits for explicit implementation authorization.

Required owner answers before implementation can include all 34 recipes:
- Confirm #8 soya state (dry 30 g vs soaked/squeezed 30 g) if the 35th recipe is wanted.
- Approve the two schema changes (#31 time/rest max, #32 blender enum).
- Accept the provisional profile/label gap plan and the 25 substitutions.
- Give separate written implementation authorization (and later image authorization).

**No changes were made to application source, live recipes/ingredients, images, env, migrations or git history. No commit, push or deploy occurred.**
