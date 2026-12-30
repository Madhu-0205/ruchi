# STAGE P6.1 — KITCHEN AND SUBSTITUTION REGISTER

Date: 2026-12-29
Scope: audit and planning only. No recipe, ingredient, substitution, Kitchen rule or cooking UI was changed. No parallel matching or cooking engine is proposed.

## 1. Actual cooking-first implementation audit

Inspected current code: `src/lib/cooking/readiness.ts`, `src/components/screens/MealDetailScreen.tsx`, `src/components/screens/CookingMode.tsx`, `src/components/cooking/StepInstruction.tsx`, `src/lib/engine/units.ts`, `src/lib/engine/nutrition.ts`, `src/lib/food/recommendation-policy.ts`, `src/lib/cooking/__tests__/readiness.test.ts`, plus types and schema.

| Capability | Actual state in current code | Compatibility with P6.1 candidates |
|---|---|---|
| Automatic Kitchen ingredient matching | **Implemented.** `evaluateIngredientReadiness` matches recipe lines by canonical `ingredientId` against `inventoryIds`; replaces selected swaps; no user text matching in the model. | Works unchanged after new ids are added to catalog. All recipes use canonical ids. |
| Canonical identity / aliases | **Implemented** in `ingredients.ts` (`findIngredient` by id; search/alias resolution helpers). New aliases need catalog registration. | New ids/aliases required before recipes can load. No alternate matching engine. |
| Required vs optional vs pantry | **Implemented.** Required non-pantry lines drive readiness; optional and pantry lines do not block Start. | All new recipes: only existing `ASSUMED_PANTRY` lines are pantry; new ids are not pantry and must be confirmed. |
| Confirmed availability | **Implemented** (`inventoryIds` present → `available`). | Works after implementation. |
| Unknown availability | **Implemented** (`unknown`); blocks Start (`readyForCooking=false`). | New recipes start as "almost ready" until user confirms or swaps. |
| Explicitly missing availability | **Implemented** (`markedMissingIds` → `missing`); blocks Start; no automatic replacement. | Works unchanged. |
| Known/unknown quantities | **Partially implemented.** Kitchen items track presence (`qtyKnown` field exists; comment says MVP presence, not quantity). Readiness shows formatted quantities but does not compare owned quantity with recipe quantity. | Integration dependency/known limitation. No new engine needed; recipe quantities still display and scale. |
| Existing pantry assumptions | **Implemented** via `ASSUMED_PANTRY`. No new id is added to it. | Existing 15 pantry ids stay; new ingredients block until confirmed. |
| Serving adjustments | **Implemented** (`servingFactor`, `scaledQuantity`, `formatQuantity`); `MealDetailScreen` uses `people` (`1,2,3,4,6`); quantities/nutrition/cost use same scaled values. | All lines scalable true → linear scaling. No change to time/temperatures. |
| Start Cooking behavior | **Implemented** via `decideStartAction`: allergy review → hard conflict (`blocked_conflict`) → ingredient review (`review_ingredients`) → `cook`. | Works for every approved recipe after ids/profiles exist. |
| Inline preference review | **Implemented** in `MealDetailScreen`: `prepSheet="allergy"` opens inline sheet; after save, readiness and decision are recomputed; invalid swaps are dropped. | Works unchanged. |
| Guided cooking mode | **Implemented** in `CookingMode`: one-step guidance, step adaption for plan swaps (`adaptInstructionForPlan`), timers/read-aloud exist, back closes sheets first. | Swaps that only replace names work; method changes rely on rule note. |
| Navigation and return context | **Implemented**: `go("cooking", { recipeId, servings, optionalIds, substitutions })`; CookingMode reads route values; paused sessions resume by recipe id. | Works unchanged. |
| Auth/guest persistence | Existing auth/guest store untouched; no new architecture. | No P6.1 dependency. |

**Conclusion:** the simplified cooking-first experience is present in code and tested, not merely authorized. It needs no parallel engine. Integration dependencies are: catalog entries/profiles, allergen/diet profiles, the two schema changes, image/manifest completion, and display handling for the 485-minute recipe.

## 2. Per-candidate Kitchen compatibility

`req` = required non-pantry ingredient lines; `pantry` = required lines already in `ASSUMED_PANTRY`; `new` = required ids not in current catalog. #8 is held and must not be implemented until resolved.

| # | id | req | pantry | new required ids | Swaps authored (see register) | Compatibility note |
|---|---|---|---|---|---|---|
| 1 | soya-keema-bhurji | 6 | 6 | soya-granules | 2 | New dry soya id; swaps supported with notes. |
| 2 | besan-egg-white-omelette-wrap | 7 | 4 | whole-wheat-chapati | 0 | New flatbread id; egg/besan existing. |
| 3 | tofu-broccoli-teriyaki | 7 | 2 | broccoli | 1 | New vegetable; tofu→paneer swap. |
| 4 | rajma-quinoa-khichdi | 5 | 5 | rajma-cooked, quinoa | 1 | New boiled rajma and quinoa; ghee→oil. |
| 5 | tandoori-chicken-tikka-bowl | 7 | 4 | — | 0 | All existing ids; Kitchen works now once added. |
| 6 | curd-paneer-protein-rice | 6 | 4 | paneer-low-fat | 1 | New low-fat paneer; swap to regular paneer. |
| 7 | lemon-coriander-egg-drop-soup | 9 | 3 | — | 0 | All existing ids. |
| 8 | soya-oats-upma | 6 | 6 | soya-granules | 0 | **HOLD** — do not implement or author swaps yet. |
| 9 | peri-peri-chicken-sweet-potato | 5 | 3 | sweet-potato, peri-peri-seasoning | 0 | New vegetable + composite. |
| 10 | kala-chana-pulao | 5 | 5 | kala-chana-cooked, biryani-masala | 1 | New boiled chana + composite; ghee→oil. |
| 11 | spinach-egg-white-shakshuka | 7 | 3 | — | 0 | All existing ids. |
| 12 | paneer-capsicum-kadhai | 6 | 4 | paneer-low-fat | 1 | New low-fat paneer; swap to regular paneer. |
| 13 | zero-oil-chicken-keema-matar | 4 | 7 | — | 0 | All existing ids. |
| 14 | moong-dal-paneer-khichdi | 7 | 4 | — | 2 | All existing; paneer→tofu, ghee→oil. |
| 15 | garlic-herb-fish-zucchini | 5 | 3 | tilapia, zucchini | 0 | New tilapia default + zucchini; no basa/kingfish swaps. |
| 16 | tofu-sweet-corn-pepper-fry | 3 | 5 | — | 1 | All existing; tofu→paneer. |
| 17 | mushroom-chicken-rice | 7 | 3 | — | 2 | All existing; hung-curd→milk, butter→oil. |
| 18 | besan-paneer-chilla-pizza | 9 | 2 | tomato-sauce, mozzarella | 2 | New sauce/cheese; paneer→tofu, mozzarella→cheese. |
| 19 | spicy-egg-soya-fried-rice | 8 | 2 | soya-boiled | 0 | New prepared soya id; no dry-soya swap. |
| 20 | andhra-pepper-prawn-fry | 4 | 6 | — | 0 | All existing; fennel powder alias only. |
| 21 | masoor-dal-spinach-curry | 3 | 7 | masoor-dal | 1 | New dry dal; masoor→moong. |
| 22 | chicken-hung-curd-shawarma-bowl | 8 | 3 | lettuce, pita-bread | 1 | New lettuce/pita; pita→whole-wheat-chapati. |
| 23 | oats-egg-white-dosa | 5 | 4 | — | 0 | All existing ids. |
| 24 | soya-broccoli-garlic-stir-fry | 5 | 4 | broccoli, soya-boiled | 0 | New boiled soya + broccoli; no dry-soya swap. |
| 25 | egg-bhurji-whole-wheat-toast | 8 | 3 | — | 0 | All existing ids. |
| 26 | paneer-tikka-masala | 6 | 4 | — | 2 | All existing; paneer→tofu, tandoori→garam. |
| 27 | chicken-cabbage-stir-fry | 5 | 5 | — | 1 | All existing; chicken-mince→chicken-breast strips. |
| 28 | foxtail-millet-dal-pongal | 5 | 5 | foxtail-millet | 1 | New millet; ghee→oil. |
| 29 | tofu-bhurji-peas-tomatoes | 5 | 5 | — | 1 | All existing; tofu→paneer. |
| 30 | chicken-lentil-dal-stew | 4 | 7 | masoor-dal | 1 | New dry dal; masoor→moong. |
| 31 | peanut-butter-whey-overnight-oats | 6 | 0 | skimmed-milk | 1 | New skim milk; whey/peanut butter/oats/chia/cinnamon not pantry; whey provisional. |
| 32 | paneer-cocoa-mousse | 5 | 1 | paneer-low-fat | 1 | New low-fat paneer; requires `blender` equipment; low-fat→regular paneer swap. |
| 33 | roasted-chana-peanut-chaat | 9 | 2 | roasted-chana | 0 | New roasted chana; fresh veg/peanuts non-pantry. |
| 34 | honey-chilli-chicken-capsicum | 8 | 2 | — | 0 | All existing ids. |
| 35 | banana-whey-mug-cake | 6 | 0 | oat-flour | 1 | New oat flour; whey milk/soy provisional; oat-flour→oats grind. |

New required ids used by approved recipes: 20 identities (all 22 except `soya-granules` which is required by approved #1, wait #1 uses it so included; let's count all 22: each of 22 is required by at least one approved recipe? `soya-boiled` #19/#24 yes; all 22 yes. The 20 vs 22 check: `soya-granules` #1, `whole-wheat-chapati` #2 (used also swap), pita #22, etc. All 22 are required by at least one approved recipe; `fennel-seeds` existing. Good; state all 22 approved ids are required by at least one approved recipe, so the "required by approved recipe" condition holds for each. Wait `whole-wheat-chapati` required #2 yes; okay.

## 3. Approved authored substitutions (25)

Schema reality: `SubstitutionRule` has `missingId`, `message`, optional `useId`, `qty`, `unit` (no separate `reason` field). Each row below must be stored with `missingId/useId/qty/unit/message`. The message carries the culinary reason + preparation adjustment + safety/allergen note. Existing engine shows it in the plan, gates by diet/allergy, recomputes nutrition from authored qty/unit, and replaces the ingredient name in steps (`adaptInstructionForPlan`). No automatic replacement is ever applied. All quantities are for the 1-serving baseline; rules use `qty`/`unit` and scale with servings.

| # | Recipe | Original → replacement | Qty / unit | Culinary function | Prep / cooking adjustment (must be in message) | Nutrition change (approx) | Allergy / diet | Identity effect | Support status |
|---|---|---|---|---|---|---|---|---|---|
| 1 | soya-keema-bhurji | soya-granules → soya-chunks | 45 g | Soy protein base | Boil 8 min, drain, squeeze hard, mince; then add as granules | Similar dry-soy profile (texture differs) | Soy both; veg | Still soya keema | **Supported** (step name swap + visible note) |
| 1 | soya-keema-bhurji | garam-masala → pav-bhaji-masala | 2.5 g | Spice blend | Use as source alternative; check label | Composite blend; small | Fail-closed wheat/milk/soy/mustard/sesame | Still pav-bhaji/garam variant | **Supported** |
| 3 | tofu-broccoli-teriyaki | tofu → paneer | 150 g | Protein cubes | Cube and sear until golden; same sauce | +228 kcal, +7.5 g P, +21 g fat | Soy → milk; veg | Paneer teriyaki; protein changes | **Supported** |
| 4 | rajma-quinoa-khichdi | ghee → oil | 4.5 g | Frying fat | Temper in oil; slightly less rich | Near same fat; ~-1 kcal | Milk → none (generic oil fail-closed peanut/sesame/mustard) | Still rajma khichdi | **Supported** |
| 6 | curd-paneer-protein-rice | paneer-low-fat → paneer | 60 g | Protein cubes | Crumble as written | +81.6 kcal, +1.2 g P, +7.8 g fat | Milk both; veg | Richer dahi rice | **Supported** |
| 10 | kala-chana-pulao | ghee → oil | 4.5 g | Tempering fat | Temper in oil | Near same | Milk → none (oil fail-closed) | Still kala chana pulao | **Supported** |
| 12 | paneer-capsicum-kadhai | paneer-low-fat → paneer | 100 g | Protein cubes | Sear as written | +136 kcal, +2 g P, +13 g fat | Milk both; veg | Richer kadhai | **Supported** |
| 14 | moong-dal-paneer-khichdi | paneer → tofu | 75 g | Protein cubes | Pan-sear tofu, fold in at end | −114 kcal, −3.75 g P, −10.5 g fat | Milk → soy; vegan | Tofu khichdi | **Supported** |
| 14 | moong-dal-paneer-khichdi | ghee → oil | 4.5 g | Tempering fat | Temper in oil | Near same | Milk → none (oil fail-closed) | Still khichdi | **Supported** |
| 16 | tofu-sweet-corn-pepper-fry | tofu → paneer | 130 g | Protein cubes | Sear until golden | +198 kcal, +6.5 g P, +18.2 g fat | Soy → milk; veg | Paneer pepper fry | **Supported** |
| 17 | mushroom-chicken-rice | hung-curd → milk | 30 g | Creamy finish | Stir in OFF heat; do not boil after adding | −10.5 kcal, −1.7 g P | Milk both; nonveg | Less tangy, thinner finish | **Supported** |
| 17 | mushroom-chicken-rice | butter → oil | 4.7 g | Searing fat | Use oil; lower butter flavour | Near same | Milk → none (oil fail-closed) | Still chicken rice | **Supported** |
| 18 | besan-paneer-chilla-pizza | paneer → tofu | 60 g | Topping protein | Crumble tofu; warm through | −91 kcal, −3 g P, −8.4 g fat | Milk → soy; vegan | Tofu chilla pizza | **Supported** |
| 18 | besan-paneer-chilla-pizza | mozzarella → cheese | 15 g | Melting cheese | Grate processed cheese; melts; check label | +18 kcal, +2.4 g fat | Milk both; label fail-closed | Processed-cheese variant | **Supported** |
| 21 | masoor-dal-spinach-curry | masoor-dal → moong-dal | 100 g | Dal body | Use moong dal; similar simmer time, check softness | Slight (~−5 kcal, −1 g P) | None both; veg | Yellow dal variant | **Supported** |
| 22 | chicken-hung-curd-shawarma-bowl | pita-bread → whole-wheat-chapati | 45 g | Bread/carb | Toast chapati until crisp; cut triangles; source allows roti | −33 kcal, −12 g C, +2.6 g fat, +0.7 g fibre | Wheat both; pita fail-closed vs chapati fail-closed | Roti shawarma bowl; source allows | **Supported** |
| 26 | paneer-tikka-masala | paneer → tofu | 120 g | Main protein cubes | Sear tofu; simmer gently so it does not break | −182 kcal, −6 g P, −16.8 g fat | Milk → soy; vegan | Tofu tikka masala | **Supported** |
| 26 | paneer-tikka-masala | tandoori-masala → garam-masala | 2 g | Spice blend | Use garam masala as source alternative | Slight composite difference | Composite → none declared | Still tikka masala | **Supported** |
| 27 | chicken-cabbage-stir-fry | chicken-mince → chicken-breast | 160 g | Main protein | Cut into thin strips; sear until centre **74 °C**; source allows strips | Higher protein, lower fat than mince | Chicken both; nonveg | Deconstructed roll bowl with strips | **Supported** |
| 28 | foxtail-millet-dal-pongal | ghee → oil | 4.5 g | Tempering fat | Temper in oil | Near same | Milk → none (oil fail-closed) | Still pongal | **Supported** |
| 29 | tofu-bhurji-peas-tomatoes | tofu → paneer | 150 g | Main protein crumble | Crumble paneer; warm through | +228 kcal, +7.5 g P, +21 g fat | Soy → milk; veg | Paneer bhurji variant | **Supported** |
| 30 | chicken-lentil-dal-stew | masoor-dal → moong-dal | 50 g | Dal body | Source explicitly allows moong; adjust simmer until soft | Slight | None both; nonveg | Still chicken dal stew | **Supported** |
| 31 | peanut-butter-whey-overnight-oats | skimmed-milk → milk | 150 ml | Liquid base | Same volume; regular milk | +42 kcal, +5.4 g fat | Milk both; veg | Creamier oats; not skim | **Supported** |
| 32 | paneer-cocoa-mousse | paneer-low-fat → paneer | 120 g | Mousse base | Blend as written; denser texture | +163 kcal, +2.4 g P, +15.6 g fat | Milk both; veg | Richer mousse | **Supported** |
| 35 | banana-whey-mug-cake | oat-flour → oats | 12 g | Dry flour | Grind oats to flour before mixing | Slight (more fibre, less fat) | Oat cross-contact note; veg | Same mug cake | **Supported** (note must say grind) |

### Unsupported or removed replacements

| Recipe | Proposed in P6 | Reason not supported |
|---|---|---|
| #15 | tilapia → basa, tilapia → kingfish | `basa` and `kingfish` identities are not added; exact species nutrition not established; source alternatives stay a tip only. |
| #19, #24 | soya-boiled → dry soya-granules/chunks | Would need a dry-to-boiled conversion; source gives only boiled weight; using a universal hydration ratio is forbidden, and quantity/instructions/nutrition cannot be reflected consistently. No swap authored. |
| #8 | soya-granules → soya-chunks | Recipe is HOLD; no swaps authored. |

All 25 supported swaps can be represented by the current substitution schema (`useId`, `qty`, `unit`, `message`), applied by `buildCookingPlan`, shown in readiness/cooking mode, gated by diet/allergy, and recalculated by `nutrition.ts`. **Limitation:** `adaptInstructionForPlan` replaces ingredient names only; the method/safety adjustment is shown through the visible `message`/plan adjustment, not rewritten step prose. Notes in the table are therefore mandatory, and any swap that would need hidden changes to time, temperature or a non-name ingredient conversion is marked unsupported.

## 4. Integration dependencies

1. Add the 22 ingredient identities, 2 aliases (`fennel powder`; `korralu`), and remove `mozzarella` from `cheese` aliases before any recipe can resolve fully.
2. Add 22 allergen profiles and `tilapia` to `MEAT_INGREDIENTS`; validate `validateDietClassification()` stays empty.
3. Add `blender` to `Equipment` and schema enum for #32; UI text already renders equipment with `replace("_", " ")` ("blender"), but type/preference defaults may need checking.
4. Raise time/rest schema maxima for #31; handle long-minute display; audit `ThaliHero` derived time display.
5. Image manifest contract: `stage-p4.test.ts` requires every recipe to have a manifest entry. Recipe activation and image/manifest completion must be coordinated (see blueprint).
6. No parallel matcher/cooking engine; extend existing catalog data only.
