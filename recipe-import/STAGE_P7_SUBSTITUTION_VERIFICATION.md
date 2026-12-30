# STAGE P7 — SUBSTITUTION VERIFICATION

Date: 2026-12-29
Scope: individual verification of the 25 swaps conditionally approved in Stage P6.1 (D-P6-15). No automatic replacement was added. The existing `SubstitutionRule` schema and cooking-plan model were used unchanged.

## 1. Outcome

| Measure | Count |
|---|---|
| Proposed in P6.1 conditional register | 25 |
| **Implemented and verified in staged recipes** | **24** |
| **Unsupported / not implemented** | **1** |
| Prior unsupported categories still excluded | #15 basa/kingfish; #19/#24 boiled-to-dry soya; #8 swaps |

Unsupported swap: **#1 `garam-masala` → `pav-bhaji-masala` (2.5 g)**. `garam-masala` is in `ASSUMED_PANTRY`. Actual `evaluateIngredientReadiness` and `sanitizeReplacements` exclude assumed-pantry lines from selectable replacements, so a user cannot select this rule and the plan cannot apply it. The recipe keeps garam-masala as its default; adding a workaround would create recipe-specific logic outside the shared model. This is reported, not hidden.

## 2. Implemented substitutions

| # | Recipe id | Missing → replacement | Qty / unit | Status | Note |
|---|---|---|---|---|---|
| 1 | `soya-keema-bhurji` | `soya-granules` → `soya-chunks` | 45 g | **SUPPORTED / IMPLEMENTED** | Soya chunks work instead of granules: boil 45 g dry chunks for 8 minutes, drain, squeeze hard and mince before stir-frying. Soy remains; texture is coarser. |
| 2 | `tofu-broccoli-teriyaki` | `tofu` → `paneer` | 150 g | **SUPPORTED / IMPLEMENTED** | Paneer works instead of tofu: cube and sear until golden, then toss in the same sauce. Replaces soy with milk; adds fat and calories. Vegetarian. |
| 3 | `rajma-quinoa-khichdi` | `ghee` → `oil` | 4.5 g | **SUPPORTED / IMPLEMENTED** | Temper in oil instead of ghee; the dish is less rich and loses the milk allergen. Use the same 4.5 g quantity. |
| 4 | `curd-paneer-protein-rice` | `paneer-low-fat` → `paneer` | 60 g | **SUPPORTED / IMPLEMENTED** | Regular paneer works instead of low-fat paneer. Crumble as written; it adds about 82 kcal, 1.2 g protein and 7.8 g fat. Milk remains; vegetarian. |
| 5 | `kala-chana-pulao` | `ghee` → `oil` | 4.5 g | **SUPPORTED / IMPLEMENTED** | Temper in oil instead of ghee. The dish is less rich, loses the milk allergen, and uses the same 4.5 g quantity. |
| 6 | `paneer-capsicum-kadhai` | `paneer-low-fat` → `paneer` | 100 g | **SUPPORTED / IMPLEMENTED** | Regular paneer works instead of low-fat paneer. Sear as written; it adds about 136 kcal, 2 g protein and 13 g fat. Milk remains; vegetarian. |
| 7 | `moong-dal-paneer-khichdi` | `paneer` → `tofu` | 75 g | **SUPPORTED / IMPLEMENTED** | Tofu works instead of paneer. Pan-sear tofu cubes and fold in at the end; replaces milk from paneer with soy and lowers fat and calories. Ghee still contains milk unless also swapped. |
| 8 | `moong-dal-paneer-khichdi` | `ghee` → `oil` | 4.5 g | **SUPPORTED / IMPLEMENTED** | Temper in oil instead of ghee. Same 4.5 g quantity; loses milk from ghee and is less rich. Paneer still contains milk unless also swapped. |
| 9 | `tofu-sweet-corn-pepper-fry` | `tofu` → `paneer` | 130 g | **SUPPORTED / IMPLEMENTED** | Paneer works instead of tofu. Sear until golden and toss in the same spices; replaces soy with milk and adds fat and calories. Vegetarian. |
| 10 | `mushroom-chicken-rice` | `hung-curd` → `milk` | 30 g | **SUPPORTED / IMPLEMENTED** | Stir in milk instead of hung curd off the heat; do not boil after adding. The finish is thinner and less tangy, with slightly lower protein. Milk remains. |
| 11 | `mushroom-chicken-rice` | `butter` → `oil` | 4.7 g | **SUPPORTED / IMPLEMENTED** | Use the same 4.7 g oil instead of butter for searing. Loses milk and butter flavour; the dish remains milk-free from this fat. |
| 12 | `besan-paneer-chilla-pizza` | `paneer` → `tofu` | 60 g | **SUPPORTED / IMPLEMENTED** | Tofu works instead of paneer. Crumble tofu and warm it through on the chilla; replaces milk from paneer with soy and lowers fat and calories. Mozzarella still contains milk unless also swapped. |
| 13 | `besan-paneer-chilla-pizza` | `mozzarella` → `cheese` | 15 g | **SUPPORTED / IMPLEMENTED** | Grate processed cheese instead of mozzarella; it melts, but the flavour and fat differ. Milk remains; check the label for additives and allergens. |
| 14 | `masoor-dal-spinach-curry` | `masoor-dal` → `moong-dal` | 100 g | **SUPPORTED / IMPLEMENTED** | Moong dal works instead of masoor dal. Use the same 100 g and simmer until soft; the dal is slightly lighter in colour and protein. Both are vegetarian and free of the ten declared allergens. |
| 15 | `chicken-hung-curd-shawarma-bowl` | `pita-bread` → `whole-wheat-chapati` | 45 g | **SUPPORTED / IMPLEMENTED** | A 45 g whole-wheat chapati works instead of pita. Toast until crisp and cut into triangles; this is the source roti option. Wheat remains, with different fat and fibre. |
| 16 | `paneer-tikka-masala` | `paneer` → `tofu` | 120 g | **SUPPORTED / IMPLEMENTED** | Tofu works instead of paneer. Sear tofu and simmer gently so it does not break; replaces milk from paneer with soy and lowers fat and calories. Hung curd still contains milk. |
| 17 | `paneer-tikka-masala` | `tandoori-masala` → `garam-masala` | 2 g | **SUPPORTED / IMPLEMENTED** | Garam masala is a source alternative for tandoori masala. Use 2 g; the flavour is warmer and less smoky, and this avoids the composite blend's label risk. |
| 18 | `chicken-cabbage-stir-fry` | `chicken-mince` → `chicken-breast` | 160 g | **SUPPORTED / IMPLEMENTED** | Cut chicken breast into thin strips instead of using mince; this is a source-listed option. Sear strips until the centre reaches 74°C. Wheat, soy and other dish allergens are unchanged. |
| 19 | `foxtail-millet-dal-pongal` | `ghee` → `oil` | 4.5 g | **SUPPORTED / IMPLEMENTED** | Temper in oil instead of ghee. Use the same 4.5 g quantity; the pongal is less rich and loses the milk allergen. |
| 20 | `tofu-bhurji-peas-tomatoes` | `tofu` → `paneer` | 150 g | **SUPPORTED / IMPLEMENTED** | Crumble paneer instead of tofu and warm it through; replaces soy with milk and adds about 228 kcal, 7.5 g protein and 21 g fat. Vegetarian. |
| 21 | `chicken-lentil-dal-stew` | `masoor-dal` → `moong-dal` | 50 g | **SUPPORTED / IMPLEMENTED** | Moong dal is a source-listed alternative. Use the same 50 g and simmer until soft; the stew is slightly lighter. Both dals are vegetarian and free of the ten declared allergens. |
| 22 | `peanut-butter-whey-overnight-oats` | `skimmed-milk` → `milk` | 150 ml | **SUPPORTED / IMPLEMENTED** | Use the same 150 ml of regular milk instead of skimmed milk. The oats are creamier and add about 42 kcal and 5.4 g fat; milk remains an allergen. Still needs the full 8-hour chill. |
| 23 | `paneer-cocoa-mousse` | `paneer-low-fat` → `paneer` | 120 g | **SUPPORTED / IMPLEMENTED** | Blend regular paneer instead of low-fat paneer; the mousse is denser and richer, adding about 163 kcal, 2.4 g protein and 15.6 g fat. Milk remains; vegetarian. |
| 24 | `banana-whey-mug-cake` | `oat-flour` → `oats` | 12 g | **SUPPORTED / IMPLEMENTED** | Grind 12 g oats to a fine flour before mixing. The cake is slightly more fibrous; oats may carry wheat cross-contact. The recipe is still not vegan because whey and milk remain. |

## 3. Per-swap verification performed

For every implemented rule, focused tests verify:
- recipe id, `missingId` line exists in that recipe, `useId` resolves in catalog, `missingId` is not assumed-pantry;
- authored `qty`/`unit` are present and positive, and the rule has a visible note (message > 30 characters);
- replacement is allowed for the recipe's diet when allergy preferences are confirmed with none selected;
- explicit selection produces `replaced` readiness, `readyForCooking` is true when other required items are available, and `decideStartAction` returns `cook`;
- `buildCookingPlan()` contains one swap, authored quantity text, and the replaced line has the replacement `effectiveId`;
- nutrition recalculates with plan options and remains complete and finite;
- `adaptInstructionForPlan()` shows the replacement name in step text and removes the full original ingredient name from adapted steps.

Additional checked examples:
- `paneer-low-fat` → `paneer` (#6) increases calories and fat while complete; milk remains.
- Paneer→tofu messages state that other dairy (ghee/mozzarella/hung curd) remains unless also swapped; they do not claim the whole dish is vegan when it is not.
- Soya→soya-chunks (#1) is dry-to-dry and keeps soy; no hydration ratio. Boiled soya recipes #19/#24 have no dry-soya swap.
- Fish #15 has no basa/kingfish swap; tips only state they are not added.
- Bread swap #22 uses 45 g whole-wheat chapati and toasts crisp; wheat remains.
- Chicken mince→breast strips #27 requires 74°C; wheat/soy remain from sauce.
- Oat flour→oats #35 requires grinding oats and states the cake is still not vegan (whey/milk remain).
- Milk swap #31 uses 150 ml milk and keeps the full 8-hour chill.

## 4. Schema and cooking-note limits

`SubstitutionRule` has only `missingId`, `message`, `useId`, `qty`, `unit`; there is no `reason` field. Method/preparation/safety adjustments are carried in the visible `message` and plan adjustment, while `adaptInstructionForPlan()` replaces ingredient names only. All 24 implemented rules are name-and-quantity swaps whose method changes are visible in the note. Any swap needing a hidden method change, different vessel, or unstated conversion would be unsupported; none was forced.

## 5. Allergen and diet compatibility

Replacement eligibility uses the same `replacementBlockReason` policy: allergy review required, hard allergen conflicts blocked, unknown composite allergens fail closed, and meat replacements require non-vegetarian preference. Examples verified: dairy swaps on milk allergy remain blocked for milk conflict; soy replacements blocked for soy allergy; meat strip swap blocked for vegetarian. No safety gate was weakened to make a swap available.
