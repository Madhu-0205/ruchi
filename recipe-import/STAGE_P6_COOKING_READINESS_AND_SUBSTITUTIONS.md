# STAGE P6 — COOKING READINESS AND SUBSTITUTIONS

Date: 2026-12-29
Scope: planning and validation only. No recipe row, ingredient, substitution or Kitchen rule was changed.

## 1. How cooking readiness works (verified existing behavior)

- Each recipe stores: **required** ingredients (must be present), optional pantry items (assumed in a normal kitchen), optional ingredients (not required), and authored substitutions.
- Kitchen readiness compares required ingredient ids with the user's Kitchen. Missing required or unknown required ingredients block Start. No automatic replacement happens.
- Substitutions are used **only** from `recipe.substitutions`. Each authored swap must name a real replacement ingredient, a replaceable switch, a valid reason and a `note` that states the change. Allergy and diet gates still apply after a swap. Unknown or missing replacements never make a recipe cookable.
- Pantry items are not shown as shopping requirements. New ingredients and every composite/label-dependent item are not pantry by default unless the owner approves. Existing pantry assumptions stay unchanged.
- For this collection, no ingredient is silently marked optional. Source alternatives are handled either as explicit authored swaps or as a cooking tip, never as an invisible requirement.

## 2. Per-recipe readiness

`req` = required ingredient count; `pantry` = required ids already in `ASSUMED_PANTRY`; `new` = required ids not yet in the catalog.

| # | id | req | pantry | new required ids | Readiness note / candidate swaps |
|---|---|---|---|---|---|
| 1 | soya-keema-bhurji | 6 | 6 | soya-granules | New soya-granules needed. Swaps: garam-masala → pav-bhaji-masala; soya-granules → soya-chunks. |
| 2 | besan-egg-white-omelette-wrap | 7 | 4 | whole-wheat-chapati | New chapati needed; egg/egg-white/besan existing. No reliable swap for chapati. |
| 3 | tofu-broccoli-teriyaki | 7 | 2 | broccoli | New broccoli needed. Swap: tofu → paneer. |
| 4 | rajma-quinoa-khichdi | 5 | 5 | rajma-cooked, quinoa | Both new; moong/tomato/ghee existing. Swap: ghee → oil. |
| 5 | tandoori-chicken-tikka-bowl | 7 | 4 | — | All ids existing and pantry-rich. No swap authored. |
| 6 | curd-paneer-protein-rice | 6 | 4 | paneer-low-fat | New low-fat paneer; swap low-fat paneer → paneer. Needs cooked rice ready. |
| 7 | lemon-coriander-egg-drop-soup | 9 | 3 | — | All existing; many fresh items. No swap. |
| 8 | soya-oats-upma | 6 | 6 | soya-granules | New soya-granules; swap soya-granules → soya-chunks (boil + mince). |
| 9 | peri-peri-chicken-sweet-potato | 5 | 3 | sweet-potato, peri-peri-seasoning | New sweet potato and seasoning. |
| 10 | kala-chana-pulao | 5 | 5 | kala-chana-cooked, biryani-masala | New boiled kala chana and biryani masala; swap ghee → oil. |
| 11 | spinach-egg-white-shakshuka | 7 | 3 | — | All existing. No swap. |
| 12 | paneer-capsicum-kadhai | 6 | 4 | paneer-low-fat | New low-fat paneer; swap low-fat paneer → paneer. |
| 13 | zero-oil-chicken-keema-matar | 4 | 7 | — | All existing. No swap. |
| 14 | moong-dal-paneer-khichdi | 7 | 4 | — | All existing. Swaps: paneer → tofu; ghee → oil. |
| 15 | garlic-herb-fish-zucchini | 5 | 3 | tilapia, zucchini | New fish and zucchini; source-provided fish swaps. |
| 16 | tofu-sweet-corn-pepper-fry | 3 | 5 | — | All existing. Swap: tofu → paneer. |
| 17 | mushroom-chicken-rice | 7 | 3 | — | All existing. Swaps: hung-curd → milk; butter → oil. |
| 18 | besan-paneer-chilla-pizza | 9 | 2 | tomato-sauce, mozzarella | New sauce and mozzarella. Swaps: paneer → tofu; mozzarella → cheese. |
| 19 | spicy-egg-soya-fried-rice | 8 | 2 | soya-granules | New soya-granules; swap soya-granules → soya-chunks (boil + mince). Needs cold cooked rice. |
| 20 | andhra-pepper-prawn-fry | 4 | 6 | — | All existing. No swap. |
| 21 | masoor-dal-spinach-curry | 3 | 7 | masoor-dal | New masoor dal; swap masoor-dal → moong-dal (common). |
| 22 | chicken-hung-curd-shawarma-bowl | 8 | 3 | lettuce, pita-bread | New lettuce and pita. No reliable swap for pita. |
| 23 | oats-egg-white-dosa | 5 | 4 | — | All existing. No swap. |
| 24 | soya-broccoli-garlic-stir-fry | 5 | 4 | broccoli | New broccoli; soya chunks already exist. No swap. |
| 25 | egg-bhurji-whole-wheat-toast | 8 | 3 | — | All existing. No swap. |
| 26 | paneer-tikka-masala | 6 | 4 | — | All existing. Swaps: paneer → tofu; tandoori-masala → garam-masala (source alternative). |
| 27 | chicken-cabbage-stir-fry | 5 | 5 | — | All existing. Swap: chicken-mince → chicken-breast strips (source alternative). |
| 28 | foxtail-millet-dal-pongal | 5 | 5 | foxtail-millet | New foxtail millet; swap ghee → oil. |
| 29 | tofu-bhurji-peas-tomatoes | 5 | 5 | — | All existing. Swap: tofu → paneer. |
| 30 | chicken-lentil-dal-stew | 4 | 7 | masoor-dal | New masoor dal; swap masoor-dal → moong-dal (source alternative). |
| 31 | peanut-butter-whey-overnight-oats | 6 | 0 | skimmed-milk | New skimmed milk; whey/peanut butter/chia/cinnamon/oats are non-pantry fresh or specialty items. Swap: skimmed-milk → milk (nutrition changes). |
| 32 | paneer-cocoa-mousse | 5 | 1 | paneer-low-fat | New low-fat paneer; swap low-fat paneer → paneer (richer, more calories). |
| 33 | roasted-chana-peanut-chaat | 9 | 2 | roasted-chana | New roasted chana; no reliable swap for bhuna chana. |
| 34 | honey-chilli-chicken-capsicum | 8 | 2 | — | All existing. No swap. |
| 35 | banana-whey-mug-cake | 6 | 0 | oat-flour | New oat flour; swap oat-flour → oats (grind). |

Counts: 35 recipes; **23 recipes need at least one new required ingredient**, 12 need none (ids existing). New required ids total: 23 proposed identities. Kitchen can add these only after catalog approval. No recipe becomes cookable in the current app until implementation.

## 3. Proposed authored substitutions

Every row below is a proposal. Each must be stored in the recipe's `substitutions` array and pass the existing substitution schema. The note is required and user-visible. Diet/allergen gates still apply: for example tofu → paneer changes a vegan/soy dish to dairy.

| # | Recipe id | Replace | With | Reason | Note (user-visible) |
|---|---|---|---|---|---|
| 1 | soya-keema-bhurji | soya-granules | soya-chunks | Texture/availability | Use 45 g soya chunks; boil 8 min, drain, squeeze and mince for keema texture. |
| 1 | soya-keema-bhurji | garam-masala | pav-bhaji-masala | Spice swap | Source alternative: use pav-bhaji masala (about 2.5 g) for a stronger flavour; check label for allergens. |
| 3 | tofu-broccoli-teriyaki | tofu | paneer | Protein swap | Use 150 g paneer cubes; sear until golden. Adds dairy, fat and calories. |
| 4 | rajma-quinoa-khichdi | ghee | oil | Dairy-free | Use 4.5 g oil for tempering; taste is slightly less rich. |
| 6 | curd-paneer-protein-rice | paneer-low-fat | paneer | Availability | Regular paneer increases fat and calories. |
| 8 | soya-oats-upma | soya-granules | soya-chunks | Availability | Use 30 g soya chunks; boil 8 min, drain, squeeze and mince or grind coarse. |
| 10 | kala-chana-pulao | ghee | oil | Dairy-free | Use 4.5 g oil for tempering; flavour is slightly less rich. |
| 12 | paneer-capsicum-kadhai | paneer-low-fat | paneer | Availability | Regular paneer is richer and higher in fat and calories. |
| 14 | moong-dal-paneer-khichdi | paneer | tofu | Dairy-free/vegan | Use 75 g firm tofu; add at the end and warm gently. |
| 14 | moong-dal-paneer-khichdi | ghee | oil | Dairy-free | Use 4.5 g oil for tempering. |
| 15 | garlic-herb-fish-zucchini | tilapia | basa | Source alternative | Use 160 g basa; fish reaches 63 °C and flakes opaque. |
| 15 | garlic-herb-fish-zucchini | tilapia | kingfish | Source alternative | Use 160 g kingfish; fish reaches 63 °C and flakes opaque. |
| 16 | tofu-sweet-corn-pepper-fry | tofu | paneer | Protein swap | Use 130 g paneer cubes; sear until golden. Adds dairy, fat and calories. |
| 17 | mushroom-chicken-rice | hung-curd | milk | Availability | Use 30 g milk off the heat. Do not boil after adding. |
| 17 | mushroom-chicken-rice | butter | oil | Dairy-free | Use 4.7 g oil instead of butter. |
| 18 | besan-paneer-chilla-pizza | paneer | tofu | Dairy-free/soy | Use 60 g firm tofu crumble; the topping becomes soy and lower in fat. |
| 18 | besan-paneer-chilla-pizza | mozzarella | cheese | Availability | Use 15 g grated cheese; check the label for allergens. |
| 19 | spicy-egg-soya-fried-rice | soya-granules | soya-chunks | Availability | Use 30 g soya chunks; boil 8 min, drain, squeeze and mince. |
| 21 | masoor-dal-spinach-curry | masoor-dal | moong-dal | Common swap | Use 100 g moong dal; cooking time and texture change slightly. |
| 26 | paneer-tikka-masala | paneer | tofu | Dairy-free/vegan | Use 120 g firm tofu; simmer gently so it does not break. |
| 26 | paneer-tikka-masala | tandoori-masala | garam-masala | Source alternative | Use 2 g garam masala if tandoori masala is not available. |
| 27 | chicken-cabbage-stir-fry | chicken-mince | chicken-breast | Source alternative | Cut 160 g chicken breast into thin strips; cook until 74 °C. |
| 28 | foxtail-millet-dal-pongal | ghee | oil | Dairy-free | Use 4.5 g oil for tempering. |
| 29 | tofu-bhurji-peas-tomatoes | tofu | paneer | Protein swap | Use 150 g paneer crumble; adds dairy, fat and calories. |
| 30 | chicken-lentil-dal-stew | masoor-dal | moong-dal | Source alternative | Use 50 g moong dal as listed in the source. |
| 31 | peanut-butter-whey-overnight-oats | skimmed-milk | milk | Availability | Regular milk adds about 44 kcal and 5.4 g fat per 150 ml. |
| 32 | paneer-cocoa-mousse | paneer-low-fat | paneer | Availability | Regular paneer makes a denser mousse and adds about 115 kcal and 10.8 g fat per 120 g. |
| 35 | banana-whey-mug-cake | oat-flour | oats | Availability | Grind 12 g oats to flour before mixing. |

No authored swap exists for: chapati (#2), broccoli (#3, #24), sweet potato/peri-peri (#9), kala chana/biryani masala (#10), zucchini/fish species beyond source (#15), tomato sauce (#18), lettuce/pita (#22), foxtail millet (#28), whey/peanut butter (#31), roasted chana (#33), and all other existing-only recipes. These are availability gaps, not claims of replacement.

## 4. Open readiness questions for owner

- Are the 23 new identities and their pantry treatment approved?
- Should any proposed swap be removed or added? Swaps only work if authored in the recipe.
- For #32, the 15-minute chill gives total 20 minutes, so the existing rule would tag it quick. Confirm if that is acceptable or if quick should require active time.
- #6, #10, #17, #19 assume cooked/boiled staples are already ready; prep/cook times start from that point.
