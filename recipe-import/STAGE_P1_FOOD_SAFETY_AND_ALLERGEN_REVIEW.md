# STAGE P1 — FOOD SAFETY AND ALLERGEN REVIEW

Date: 2026-12-24 (with the source document)
Status: **ASSESSMENT — no recipe published. All 20 source instructions were reviewed against the existing policy.
Food-safety corrections are required before publication. Awaiting owner approval.**

## 1. Existing central policy (verified in source)

- Diet gate: `dietAllows()` in `src/lib/food/recommendation-policy.ts`. Vegetarian users never see `egg` or
  `nonveg` recipes; eggetarian users see `veg` and `egg`; `nonveg` only for non-vegetarian users.
- Meat set: `MEAT_INGREDIENTS` in `src/lib/data/diet.ts` = {`chicken-breast`, `mutton`, `fish`, `prawn`}.
  **New meat ids `chicken-mince` and `salmon` must be added at implementation, or the validator fails and the
  vegetarian gate leaks.**
- Allergen gate: `ALLERGENS` + `INGREDIENT_ALLERGENS` in `src/lib/food/allergens.ts`. Unknown id = UNKNOWN =
  excluded for every selected allergy. No safety is inferred from photos.
- Role guard: `mealRoleAllowsContext()`: `complete`/`breakfast` are eligible for `meal`/`breakfast`; lunch and
  dinner contexts accept `complete` only; `snack`, `dessert`, `side`, `condiment`, `premix`, `beverage` are
  never standalone meal picks.
- The app uses one policy module. Stage P1 adds no recommendation engine.

## 2. Safe internal temperature rules applied

| Food | Required internal temperature |
|---|---|
| Poultry (chicken breast, mince, tenders, cubes, strips) | 74°C |
| Fish (salmon) | 63°C |
| Egg dishes (egg cups, boiled/coated eggs) | 71°C |

## 3. Per-recipe instruction review

| # | Recipe | What the source says | Food-safety finding / required correction | Status |
|---|---|---|---|---|
| 21 | Meaty Egg Cups | Grease tray, "line with cooked chicken mince", bake 180°C 15–18 min until set | **Correction required:** (1) no step cooks the mince — add "cook the chicken mince fully to 74°C, cool slightly"; (2) set is not a doneness test — add "centre registers 71°C for the egg and 74°C for the chicken"; (3) raw mince handling: separate board, wash hands, no cross-contact with cooked veg/egg; (4) total time must include the mince cook (raise from 20 to ~25–28 min). | Corrections required |
| 22 | Butter Garlic Herb Chicken | Sear 4–5 min per side until golden and cooked through | **Correction:** add "thickest part registers 74°C"; do not rely on golden colour. Raw poultry handling note (wash board/hands, raw chicken away from cooked). | Correction required |
| 23 | Lemon Fried Chicken | Marinate 10 min; dust with flour; pan-fry until crisp and golden | **Correction:** add "chicken reaches 74°C at the centre; crisp golden crust is not a doneness test." Keep the 10 min marination in the fridge, not on the counter; discard leftover marinade. | Correction required |
| 24 | Coconut Fried Chicken | Dip in egg white, coat, pan-sear or air-fry 190°C 12–14 min until golden and crunchy | **Correction:** add 74°C internal temperature. Raw egg-white handling (wash hands after coating); raw chicken → cooked cross-contact. | Correction required |
| 25 | Walnut Honey Chicken | Sear cubes until cooked through; add sauce and simmer 2 min | **Correction:** add 74°C before the sauce goes in. Soy sauce declares soy + wheat (`soy-sauce` entry). | Correction required |
| 26 | Chicken Breast With Drumstick Leaves | Sauté 6–7 min, then cover 3–4 min until leaves wilt and chicken is tender | **Correction:** add 74°C check; "tender" and time alone are not proof. Wash moringa leaves. | Correction required |
| 27 | Chicken Mince Carrot Balls | Mix, roll 6–8 balls, pan-sear or air-fry 180°C 12–15 min until cooked through | **Correction:** add "centre of the thickest ball reaches 74°C"; mince has a higher surface contamination risk than whole muscle — do not undercook; turn balls so all sides reach temperature; wash hands/utensils after handling raw mince. | Correction required |
| 28 | Easy Garlic Chilli Chicken | Sear on high heat until browned; add veg 2 min; deglaze with sauces | **Major correction:** browning on high heat does not cook the centre. Add "cook until every cube reaches 74°C before serving; keep heat medium-high rather than scorching." This is the highest undercooking risk in the set. | Correction required |
| 29 | Chicken Bhuna Masala | Cover and slow-cook 12–15 min in its own juices until oil separates | **Correction:** add "chicken reaches 74°C before serving; oil separation is not a doneness test." Also confirm boneless pieces; bone-in pieces need longer. | Correction required |
| 30 | Tandoori Chicken Pasta | Marinate in curd/tandoori masala; sear "until charred"; boil pasta al dente | **Correction:** add "sear until the chicken reaches 74°C at the centre; char marks are not a doneness test." Add marination time (min 10 min, fridge). Raw chicken and curd marinade handling. | Correction required |
| 31 | One-Pot Chicken Noodle Soup | Simmer chicken and vegetables 10 min; add noodles 4–5 min | **Correction:** add "chicken reaches 74°C before serving; boiling time alone is not proof for thick pieces." Keep to a gentle simmer. | Correction required |
| 32 | Peanut Dhaniya Anda Masala | 2 boiled eggs (halved); sauté, simmer 3–4 min, add boiled eggs | Eggs are boiled whole (shell-on, ≥ 10 min at boiling = centre above 71°C). **Correction:** state "boil eggs 10–12 minutes, cool in cold water"; do not use soft-boiled eggs; no raw egg remains. No raw meat. | Minor correction |
| 33 | Fried Salmon With Potato Salad | Pan-sear salmon 3–4 min per side until crisp; toss boiled potatoes with yogurt, mustard, herbs | **Correction:** add "salmon centre reaches 63°C". Raw fish handling: the potato salad is ready-to-eat — make it first or use separate bowls/boards; do not let raw salmon contact the salad; wash hands. Mustard declares `mustard`. | Correction required |
| 34 | Soya Potato Patties | Boil soya 8 min, rinse cold; grind; pan-roast 5 min | Soya chunks are a dry protein food, not raw meat; 8 min boil rehydrates them and 5 min pan-roast heats through. No meat, fish or egg. **Minor:** state "serve hot; cool leftovers within 2 hours and refrigerate". | No safety blocker; storage note |
| 35 | Soya Pav Bhaji | Boil soya, sauté vegetables, mash, cook until thick, serve with toasted pav | No meat/fish/egg. **Minor:** state soya is cooked through (boiled 8 min) and the bhaji is served hot; toast pav until hot throughout. | No safety blocker |
| 36 | Chickpea Masala Rice | Sauté, add boiled chickpeas and cooked rice (or soaked rice + 1 cup water, simmer 12–15 min covered) | No meat/fish/egg. **Correction (rice):** add "cooked rice must be hot and leftovers cooled quickly and refrigerated within 2 hours; reheat until steaming hot". The soaked-rice alternative must simmer until the rice is fully tender. | Correction required (rice handling) |
| 37 | Paneer Cheese Grill Sandwich | Mix filling, spread between bread, grill until crisp and melted | No meat, fish or egg. **Minor:** grill until the filling is hot throughout; consume promptly. | No safety blocker |
| 38 | High-Protein Chocolate Porridge | Simmer oats 5–6 min, cool 1 minute, whisk in whey protein | No meat/fish/egg. Whey is a milk protein (dairy); use pasteurised milk. **Minor:** do not add protein powder to boiling liquid (clumps); consume promptly. | No safety blocker |
| 39 | Chocolate Chia Seed Pudding | Whisk, rest 5 min, stir again, refrigerate 2–4 hours or overnight until thick | **Good:** source already states chilling time and refrigeration. **Correction:** state "keep in a covered bowl at 0–4°C; do not leave at room temperature; eat within 2 days". No unsupported shelf-life claim beyond that. | Minor correction |
| 40 | High-Protein Peanut Butter & Chocolate Chip Balls | Mix, roll, refrigerate 20 min to firm up | **Good:** refrigeration is stated. **Correction:** add "store in the fridge; take out only to serve". No shelf-life claim in the source — do not add one. | Minor correction |

## 4. Timing review (source time vs steps)

| # | Source time | Finding |
|---|---|---|
| 21 | ~20 min | Too short: mince must be cooked first (add ~5–8 min) → ~25–28 min. |
| 22 | ~15 min | OK (sear 8–10 min + prep). |
| 23 | ~20 min | Tight: 10 min marinate + pan-fry 8–10 min + prep → 23–25 min suggested. |
| 24 | ~20 min | OK (air-fry 12–14 min + coating). |
| 25 | ~20 min | OK. |
| 26 | ~15 min | OK. |
| 27 | ~20 min | OK (air-fry 12–15 min + mixing/rolling). |
| 28 | ~15 min | Short: add a 74°C cook-through before the vegetable toss → ~20 min. |
| 29 | ~25 min | Tight: onion + bhuna + 12–15 min slow cook → 30 min suggested. |
| 30 | ~20 min | Too short: add 10 min marination and pasta boil → ~30 min. |
| 31 | ~20 min | Tight: simmer 10 + noodles 4–5 + prep → 25 min suggested. |
| 32 | ~15 min | OK with pre-boiled eggs (plus 10–12 min if boiling fresh). |
| 33 | ~20 min | Tight: baby potatoes need 10–15 min boiling before the sear → 25 min suggested. |
| 34 | ~15 min | Tight: 8 min boil + grind + 5 min roast → 18–20 min. |
| 35 | ~20 min | OK. |
| 36 | ~20 min | OK for cooked rice; the soaked-rice alternative needs 25–30 min. |
| 37 | ~12 min | OK. |
| 38 | ~10 min | OK. |
| 39 | ~5 min prep + chill | **Total time must include chilling:** minimum 2 hours (rest 2–4 h; up to overnight). `timeMin` cannot be 5. |
| 40 | ~10 min | **Total time must include refrigeration:** ~30 min total. |

## 5. Diet and allergen classification per recipe (default variants)

Allergens are from `INGREDIENT_ALLERGENS` (existing entries plus the proposed new entries in the ingredient
register). "Oil unknown" means the recipe contains generic `oil`, which already fails closed for peanut,
sesame and mustard allergies — existing catalogue behaviour.

| # | Recipe | Diet | Declared allergens | Other notes | Meal role (proposed) |
|---|---|---|---|---|---|
| 21 | Meaty Egg Cups | `nonveg` | `egg`, oil unknown | chicken mince is a new meat id (add to `MEAT_INGREDIENTS`); no milk | `breakfast` |
| 22 | Butter Garlic Herb Chicken | `nonveg` | `milk`, oil? no (butter) | herb blend label | `complete` |
| 23 | Lemon Fried Chicken | `nonveg` | oil unknown (corn flour has none) | no wheat in default variant | `complete` |
| 24 | Coconut Fried Chicken | `nonveg` | `egg`, `tree_nut`, oil unknown | oats have cross-contact note; no wheat in default | `complete` |
| 25 | Walnut Honey Chicken | `nonveg` | `tree_nut`, `soy`, `wheat`, oil unknown | soy sauce declares soy + wheat | `complete` |
| 26 | Chicken Breast With Drumstick Leaves | `nonveg` | oil unknown | moringa leaves no allergen | `complete` |
| 27 | Chicken Mince Carrot Balls | `nonveg` | oil unknown | chicken mince meat id; besan no wheat | `snack` |
| 28 | Easy Garlic Chilli Chicken | `nonveg` | `soy`, `wheat`, oil unknown | chilli sauce provisional soy/wheat | `complete` |
| 29 | Chicken Bhuna Masala | `nonveg` | oil unknown | ghee alternative adds `milk` | `complete` |
| 30 | Tandoori Chicken Pasta | `nonveg` | `wheat`, `milk`, oil unknown | whole-wheat pasta `wheat`; tandoori masala label | `complete` |
| 31 | Chicken Noodle Soup | `nonveg` | `wheat`, `soy` | whole-wheat noodles `wheat`; soy sauce soy + wheat; no oil | `complete` |
| 32 | Peanut Dhaniya Anda Masala | `egg` | `egg`, `peanut`, oil unknown | no meat | `complete` |
| 33 | Fried Salmon With Potato Salad | `nonveg` | `fish`, `milk`, `mustard`, oil unknown | salmon `fish`; hung curd `milk`; mustard `mustard` | `complete` |
| 34 | Soya Potato Patties | `veg` | `soy`, `milk` (ghee) | soya chunks `soy`; oil alternative drops milk | `snack` |
| 35 | Soya Pav Bhaji | `veg` | `soy`, `wheat`, oil unknown | soya + whole-wheat bread; pav bhaji masala label | `snack` |
| 36 | Chickpea Masala Rice | `veg` | oil unknown | no peanut (recipe 32 has peanut; 36 does not) | `complete` |
| 37 | Paneer Cheese Grill Sandwich | `veg` | `milk`, `wheat` | paneer, cheese, butter, bread | `breakfast` |
| 38 | High-Protein Chocolate Porridge | `veg` | `milk` | whey protein + milk; stevia alternative not counted | `breakfast` |
| 39 | Chocolate Chia Seed Pudding | `veg` | `milk` | milk; cocoa-powder has no allergen; honey none | `dessert` |
| 40 | Peanut Butter & Chocolate Chip Balls | `veg` | `peanut`, `milk` (whey, chips), `soy` (chips provisional) | not a dinner pick; title "High-Protein" not supported per serving | `snack` |

### Meal-role notes

- #39 is `dessert`, #40 is `snack`, #34 and #35 are `snack`, #27 is `snack` — none of them can become a
  `complete` lunch/dinner recommendation (`mealRoleAllowsContext` blocks it). This follows the rule that
  protein balls and chia pudding are not dinners.
- #38 is `breakfast` (breakfast context only), with 36 g protein per serving (supports the high-protein tag).
- #36 and #35 are `veg`, so vegetarian users can see them; no chicken or fish candidate can be recommended to a
  vegetarian user (hard diet gate).
- #32 is `egg`, visible to eggetarian users but not vegetarian users.

## 6. Summary

| Metric | Value |
|---|---|
| Recipes reviewed | 20 |
| Recipes with a mandatory safety correction (temperature cue or method) | 12 (#21–31, #33) |
| Recipes with a minor correction (storage/boil/rice cue) | 8 (#32, #34, #35, #36, #37, #38, #39, #40) |
| Source timing corrections | 10 (#21, #23, #28, #29, #30, #31, #33, #34, #39, #40) |
| Unsupported storage claims found | None in the source; do not add any unsupported shelf-life claim |
| Level-1 diet gate failures if implemented without `diet.ts` update | #21 and #27 (`chicken-mince`), #33 (`salmon`) — must be fixed in implementation |
| Allergen entries required for new identities | 18 (see ingredient register) |
