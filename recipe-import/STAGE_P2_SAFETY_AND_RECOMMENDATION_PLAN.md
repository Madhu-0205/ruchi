# STAGE P2 — FOOD SAFETY, TIMING AND RECOMMENDATION INTEGRATION PLAN

Date: 2026-12-24
Status: **Plan only. No recipe published, no policy code changed. No parallel recommendation engine.**
All existing callers use `src/lib/food/recommendation-policy.ts` and `src/lib/engine/match.ts`; new recipes join
the same `RECIPES` list and inherit the same gates.

## 1. Safe internal temperature rules (applied to all 20)

| Food | Required internal temperature | How it must be checked |
|---|---|---|
| Poultry (chicken breast, tenders, cubes, strips, mince) | **74°C** | Instant-read thermometer in the thickest part; browning, elapsed time, oil separation and "tender" are not doneness tests |
| Fish (salmon) | **63°C** | Instant-read thermometer in the thickest part |
| Egg dishes (egg cups, boiled/coated eggs) | **71°C** | Centre of egg cup; boiled eggs in shell at a full boil for 10–12 minutes |

## 2. Per-recipe safety review and required corrections

| # | Recipe | Required correction before publication | Safety class |
|---|---|---|---|
| 21 | Meaty Egg Cups | Add explicit step: cook chicken mince to **74°C** before it goes into the cups; bake until egg centre reaches **71°C** and chicken **74°C**; wash hands/board after raw mince; no cross-contact between raw mince and ready-to-eat veg/egg; total time 32 min | **Mandatory** (temperature + missing step) |
| 22 | Butter Garlic Herb Chicken | Add "thickest part of the breast reaches **74°C**"; golden colour is not proof; raw-poultry board/hand hygiene | **Mandatory** |
| 23 | Lemon Fried Chicken | Chicken centre reaches **74°C**; crisp crust is not a doneness test; marinate in the fridge, discard leftover marinade | **Mandatory** |
| 24 | Coconut Fried Chicken | Centre reaches **74°C**; wash hands after egg-white coating; keep raw chicken separate from cooked | **Mandatory** |
| 25 | Walnut Honey Chicken | Chicken reaches **74°C** before adding honey/soy sauce; soy sauce carries soy + wheat allergens | **Mandatory** |
| 26 | Chicken Breast With Drumstick Leaves | Chicken reaches **74°C**; "tender" and time alone are not proof; wash moringa leaves | **Mandatory** |
| 27 | Chicken Mince Carrot Balls | Centre of the thickest meatball reaches **74°C**; turn balls so all sides heat; raw-mince hand/utensil hygiene (mince has a higher surface contamination risk than whole muscle) | **Mandatory** |
| 28 | Easy Garlic Chilli Chicken | High-heat browning does not cook the centre: cook until every cube reaches **74°C** before serving; use medium-high rather than scorching; add the sauce after the chicken is cooked | **Mandatory** (highest undercooking risk in the set) |
| 29 | Chicken Bhuna Masala | Chicken reaches **74°C** before serving; "oil separates" is not a doneness test; state boneless pieces (bone-in needs longer) | **Mandatory** |
| 30 | Tandoori Chicken Pasta | Marinate in the fridge at least 10 min; sear until chicken centre reaches **74°C** (char marks are not proof); handle raw chicken and curd marinade separately; boil pasta in a separate pot | **Mandatory** |
| 31 | One-Pot Chicken Noodle Soup | Chicken reaches **74°C** before serving; keep a gentle simmer; boiling time alone is not proof for thick pieces | **Mandatory** |
| 32 | Peanut Dhaniya Anda Masala | Boil eggs 10–12 minutes (fully set, centre > 71°C), cool in cold water; no soft-boiled eggs; reheat in masala until steaming | Minor / required cue |
| 33 | Fried Salmon With Potato Salad | Salmon centre reaches **63°C**; prepare the potato salad first or use separate bowls/boards so raw salmon never touches it; wash hands; mustard allergen | **Mandatory** |
| 34 | Soya Potato Patties | Boil soya 8 min; pan-roast until hot; serve hot; cool leftovers within 2 hours and refrigerate; no raw meat/egg | Minor / storage cue |
| 35 | Soya Pav Bhaji | Boil soya 8 min; cook until thick and steaming; cool within 2 hours and refrigerate; reheat until steaming; masala label | Minor / storage cue |
| 36 | Chickpea Masala Rice | Cooked-rice rules: cool within 1 hour, refrigerate within 2 hours, never leave at room temperature > 2 hours, reheat until steaming (≥ 74°C), do not reheat more than once; use cooked rice + boiled chickpeas, never a mixed cooked/soaked-raw base | Minor / required storage cue |
| 37 | Paneer Cheese Grill Sandwich | Cook on the tawa until the filling is steaming and the cheese melts; serve hot; milk/wheat allergens | Minor / hot-serving cue |
| 38 | Chocolate Protein Porridge | Cool porridge 1 minute before whisking in whey (prevents clumping); whey is a milk allergen; use the product label | Minor / handling cue |
| 39 | Chocolate Chia Seed Pudding | Chill **at least 2 hours** (up to overnight); do not present as ready in 5 minutes; keep refrigerated and serve cold | Minor / required chilling cue |
| 40 | Peanut Butter & Chocolate Chip Energy Balls | Refrigerate **20 minutes** to firm; no-bake — do not imply cooking; wash hands/utensils after peanut; chips may contain milk/soy | Minor / required chilling + allergen cue |

**Counts:** 12 mandatory temperature/method corrections (#21–#31, #33); 8 minor handling/storage/chilling cues
(#32, #34–#40). All 20 recipes require a corrected step or note.

## 3. Timing: active prep, cooking, resting and total elapsed time

Cooking temperatures, times and refrigeration times are **not** scaled by servings. Fields use the existing
recipe schema (`prepMin`, `cookMin`, `restMin`, `timeMin`); `timeMin` is the sum for consistency.

| # | Recipe | Prep | Cook | Rest / chill | Total elapsed | Source said | Changed? | Quick tag (≤ 20) |
|---|---|---|---|---|---|---|---|---|
| 21 | Meaty Egg Cups | 8 | 22 (mince + bake) | 2 | **32** | ~20 | Yes | No |
| 22 | Butter Garlic Herb Chicken | 6 | 10 | 0 | **16** | ~15 | No (close) | Yes |
| 23 | Lemon Fried Chicken | 5 | 8 | 10 (fridge marinate) | **23** | ~20 | Yes | No |
| 24 | Coconut Fried Chicken | 6 | 14 | 0 | **20** | ~20 | No | Yes |
| 25 | Walnut Honey Chicken | 8 | 12 | 0 | **20** | ~20 | No | Yes |
| 26 | Chicken Breast With Drumstick Leaves | 5 | 10 | 0 | **15** | ~15 | No | Yes |
| 27 | Chicken Mince Carrot Balls | 8 | 12 | 0 | **20** | ~20 | No | Yes |
| 28 | Easy Garlic Chilli Chicken | 6 | 14 | 0 | **20** | ~15 | Yes | Yes |
| 29 | Chicken Bhuna Masala | 8 | 22 | 0 | **30** | ~25 | Yes | No |
| 30 | Tandoori Chicken Pasta | 6 | 14 | 10 (fridge marinate) | **30** | ~20 | Yes | No |
| 31 | One-Pot Chicken Noodle Soup | 7 | 18 | 0 | **25** | ~20 | Yes | No |
| 32 | Peanut Dhaniya Anda Masala | 8 | 12 (boil 10–12 + assemble) | 0 | **20** | ~15 | Yes | Yes |
| 33 | Fried Salmon With Potato Salad | 8 | 17 (potatoes + salmon) | 0 | **25** | ~20 | Yes | No |
| 34 | Soya Potato Patties | 8 | 10 | 0 | **18** | ~15 | Yes | Yes |
| 35 | Soya Pav Bhaji | 10 | 15 | 0 | **25** | ~20 | Yes | No |
| 36 | Chickpea Masala Rice | 8 | 12 | 0 | **20** | ~20 | No | Yes |
| 37 | Paneer Cheese Grill Sandwich | 6 | 6 | 0 | **12** | ~12 | No | Yes |
| 38 | Chocolate Protein Porridge | 3 | 6 | 1 (cool 1 min) | **10** | ~10 | No | Yes |
| 39 | Chocolate Chia Seed Pudding | 5 | 0 | **125** (5 min rest + 120 min chill) | **130** | ~5 min prep + chill | **Yes** | No |
| 40 | Peanut Butter & Chocolate Chip Energy Balls | 10 | 0 | 20 (refrigerate) | **30** | ~10 | Yes | No |

- **Timing corrections (12):** #21, #23, #28, #29, #30, #31, #32, #33, #34, #35, #39, #40.
- **#39 needs a schema change:** `timeMin` and `restMin` are currently capped at 120 in `src/lib/data/schemas.ts`.
  #39's honest minimum is 130 min (5 prep + 5 rest + 120 chill). Proposed: raise both maxima to 240 (D-25). If the
  owner rejects the schema change, the alternative is `timeMin: 120` with text "chill at least 2 hours" — less
  exact and not recommended.
- **Quick tag** is derived by the engine (`timeMin <= 20`): 11 recipes qualify (#22, #24, #25, #26, #27, #28, #32,
  #34, #36, #37, #38); 9 do not.
- Step `durationMin` values must each be ≤ `timeMin` (existing test). No step advertises the full chilling time
  as active duration; #39's chime/rest is in optional `restMin` and illustrated in step text.

## 4. Recommendation integration plan (existing engine and policy only)

### 4.1 Per-recipe classification table (all 20)

Core primary ingredients = recipe lines that are required and **not** in `ASSUMED_PANTRY`
(`salt, oil, water, turmeric, chili-powder, cumin, mustard-seeds, garam-masala, coriander-powder,
ginger-garlic, black-pepper, sugar, tea, vinegar, curry-leaves`). The match engine counts only these for
coverage and the relevance gate.

| # | Recipe | Meal role | Eligible contexts via `mealRoleAllowsContext` | Category | Diet | Required primary (core) ingredients | Optional ingredients | Equipment |
|---|---|---|---|---|---|---|---|---|
| 21 | Meaty Egg Cups | `breakfast` | meal, breakfast | breakfast | nonveg | egg, egg-white, chicken-mince, spinach, capsicum, oregano (6) | none | oven, stove, pan |
| 22 | Butter Garlic Herb Chicken | `complete` | meal, breakfast, lunch, dinner | dinner | nonveg | chicken-breast, butter, garlic, italian-herb-mix, coriander-leaves, lemon (6) | none | stove, pan |
| 23 | Lemon Fried Chicken | `complete` | meal, breakfast, lunch, dinner | dinner | nonveg | chicken-breast, lemon, corn-flour (3) | none | stove, pan |
| 24 | Coconut Fried Chicken | `complete` | meal, breakfast, lunch, dinner | dinner | nonveg | chicken-breast, egg-white, dry-coconut, oats (4) | none | stove, pan |
| 25 | Walnut Honey Chicken | `complete` | meal, breakfast, lunch, dinner | dinner | nonveg | chicken-breast, walnuts, honey, soy-sauce, garlic, chilli-flakes, spring-onion (7) | none | stove, pan |
| 26 | Chicken Breast With Drumstick Leaves | `complete` | meal, breakfast, lunch, dinner | lunch | nonveg | chicken-breast, moringa-leaves (2) | none | stove, pan |
| 27 | Chicken Mince Carrot Balls | `snack` | snack | snack | nonveg | chicken-mince, carrot, onion, besan, coriander-leaves (5) | none | stove, pan |
| 28 | Easy Garlic Chilli Chicken | `complete` | meal, breakfast, lunch, dinner | dinner | nonveg | chicken-breast, garlic, green-chili, capsicum, onion, soy-sauce, chilli-sauce (7) | none | stove, pan |
| 29 | Chicken Bhuna Masala | `complete` | meal, breakfast, lunch, dinner | dinner | nonveg | chicken-breast, onion, tomato, kasuri-methi (4) | none | stove, pan |
| 30 | Tandoori Chicken Pasta | `complete` | meal, breakfast, lunch, dinner | dinner | nonveg | chicken-breast, whole-wheat-pasta, curd, tandoori-masala, tomato, garlic, oregano, chilli-flakes (8) | none | stove, pan, pot |
| 31 | One-Pot Chicken Noodle Soup | `complete` | meal, breakfast, lunch, dinner | lunch | nonveg | chicken-breast, whole-wheat-noodles, carrot, cabbage, soy-sauce, spring-onion (6) | none | stove, pot |
| 32 | Peanut Dhaniya Anda Masala | `complete` | meal, breakfast, lunch, dinner | lunch | egg | egg, peanut, coriander-leaves, green-chili, ginger, onion, tomato (7) | none | stove, pan, pot |
| 33 | Fried Salmon With Potato Salad | `complete` | meal, breakfast, lunch, dinner | dinner | nonveg | salmon, potato, hung-curd, mustard-sauce, coriander-leaves, lemon (6) | none | stove, pan, pot |
| 34 | Soya Potato Patties | `snack` | snack | snack | veg | soya-chunks, potato, onion, garlic, green-chili, ghee (6) | none | stove, pan, pot |
| 35 | Soya Pav Bhaji | `snack` | snack | snack | veg | soya-chunks, tomato, onion, cauliflower, carrot, capsicum, peas, pav-bhaji-masala, lemon, whole-wheat-bread (10) | none | stove, pan, pot |
| 36 | Chickpea Masala Rice | `complete` | meal, breakfast, lunch, dinner | lunch | veg | cooked-rice, chickpeas-cooked, onion, tomato, coriander-leaves (5) | none | stove, pot |
| 37 | Paneer Cheese Grill Sandwich | `breakfast` | meal, breakfast | breakfast | veg | whole-wheat-bread, paneer, cheese, onion, capsicum, oregano, chilli-flakes, butter (8) | none | stove, pan |
| 38 | Chocolate Protein Porridge | `breakfast` | meal, breakfast | breakfast | veg | oats, milk, whey-protein, honey (4) | none | stove, pot |
| 39 | Chocolate Chia Seed Pudding | `dessert` | dessert | snack | veg | chia-seeds, milk, cocoa-powder, honey, vanilla-extract (5) | none | none |
| 40 | Peanut Butter & Chocolate Chip Energy Balls | `snack` | snack | snack | veg | peanut-butter, oats, honey, dark-chocolate-chips, milk (5) | **whey-protein 15 g as a tip only, not a recipe line** | none |

Note: `ginger-garlic`, `turmeric`, `cumin`, `coriander-powder`, `garam-masala`, `chili-powder`, `black-pepper`,
`oil`, `salt`, `water` are assumed pantry and never block a match (existing catalog rule). Non-pantry spices and
garnishes (`oregano`, `chilli-flakes`, `kasuri-methi`, `coriander-leaves`, `spring-onion`, etc.) count as core
for missing-ingredient behaviour.

### 4.2 Required behaviours established

| Behaviour | How the existing engine/policy handles it | Plan for the 20 recipes |
|---|---|---|
| Chicken and fish excluded from vegetarian recommendations | `dietAllows`: vegetarian sees only `diet === "veg"`; eggetarian sees `veg` + `egg` | All 15 chicken/salmon recipes are `nonveg`; #32 is `egg`; #34–#40 are `veg`. **Add `chicken-mince`, `salmon` to `MEAT_INGREDIENTS`**; otherwise `validateDietClassification()` fails and the veg gate leaks |
| Egg eligibility follows existing semantics | `diet = "egg"` allowed for eggetarian, excluded for vegetarian; binary view shows egg as non-veg | #32 only is `egg`; #21 uses egg white + chicken → `nonveg` (correct) |
| Snacks and desserts never standalone dinner picks | `mealRoleAllowsContext`: lunch/dinner accept `complete` only | #27, #34, #35, #40 (`snack`) and #39 (`dessert`) are blocked from meal/lunch/dinner contexts; #37/#38/#21 (`breakfast`) do not appear in lunch/dinner |
| Side dishes remain eligible in legitimate contexts | `mealRoleAllowsContext(r, "side")` accepts `side`; no new side recipe added | Existing side semantics unchanged (`dahi-tadka`, `quick-homemade-kimchi` tests stay green) |
| Missing primary ingredients prevent ready-to-cook claims | `matchRecipes`: relevance gate (≥ 2 owned cores or full coverage; optional/pantry do not count); `CAN_COOK_NOW` only when `effectiveMissing === 0`; missing items are listed | All 20 have ≥ 2 core ingredients (minimum #26 = 2). No claim of "ready to cook" unless all core lines are owned |
| Unconfirmed scan detections remain unconfirmed | `src/lib/scan/confirm.ts`: a row must map to a real catalog id AND be confirmed/corrected/removed by the user; unconfirmed rows block cooking | No change. New ingredient aliases only let canonical lookup recognise names; **no automatic confirmation** is added |
| Ingredient presence is not confirmed sufficient quantity | Matching uses ids only (no quantity); nutrition/cost use recipe quantities; "You have everything" refers to presence | No new code interprets presence as quantity. Recipe rows carry fixed amounts; copy must not claim "enough for 2 servings" from a scan |
| Allergy exclusion, fail closed | `evaluateRecipe` → `recipeSafety` → `assessRecipeAllergens`; unknown id = UNKNOWN excluded for any selected allergy; `unknownFor` fails closed only for its listed allergens | Every new id has an explicit `INGREDIENT_ALLERGENS` entry; composite products keep `unknownFor` until labels are supplied. No dish is called allergy-safe from names or photos |
| Nutrition ranking eligibility | `matchRecipes` adds protein points only when `isNutrientAvailable(availability, "protein")`; score uses per-serving values; `high-protein` tag from `finalizeImported` | All 20 resolve fully (estimated availability), so all are rankable with estimate-grade protein; #40 gets a small protein contribution (5 g); no ranking uses an unavailable value |
| Allergen exclusion behaviour per recipe | Files with `INGREDIENT_ALLERGENS` + `unknownFor` | See 4.3 |

### 4.3 Allergen exclusion summary per recipe (proposed profiles applied)

| # | Declared allergens | Fail-closed unknowns (`unknownFor` / oil) | Diet gate note |
|---|---|---|---|
| 21 | egg | oil: peanut, sesame, mustard | chicken-mince meat id |
| 22 | milk (butter) | italian-herb-mix: wheat, milk, soy, sesame, mustard | nonveg |
| 23 | none declared | oil: peanut, sesame, mustard | corn flour no wheat; nonveg |
| 24 | egg, tree_nut (dry-coconut) | oil: peanut, sesame, mustard | nonveg |
| 25 | tree_nut (walnuts), soy + wheat (soy-sauce) | oil: peanut, sesame, mustard | nonveg |
| 26 | none declared | oil: peanut, sesame, mustard | nonveg |
| 27 | none declared | oil: peanut, sesame, mustard | chicken-mince meat id |
| 28 | soy + wheat (soy-sauce), soy + wheat + unknowns from chilli-sauce | chilli-sauce: fish, shellfish, sesame, mustard; oil: peanut, sesame, mustard | nonveg; chilli-sauce may be non-veg if fish extract (label) |
| 29 | none declared | oil: peanut, sesame, mustard | nonveg |
| 30 | wheat (pasta), milk (curd) | tandoori-masala: wheat, milk, mustard, sesame; oil: peanut, sesame, mustard | nonveg |
| 31 | wheat (noodles), soy + wheat (soy-sauce) | whole-wheat-noodles: egg, soy | nonveg |
| 32 | egg, peanut | oil: peanut, sesame, mustard | egg |
| 33 | fish, milk (hung-curd), mustard (mustard-sauce) | mustard-sauce: wheat, milk, egg; oil: peanut, sesame, mustard | nonveg |
| 34 | soy (soya-chunks), milk (ghee) | none | veg |
| 35 | soy (soya-chunks), wheat (whole-wheat-bread) | pav-bhaji-masala: wheat, mustard, sesame, milk; oil: peanut, sesame, mustard | veg |
| 36 | none declared | oil: peanut, sesame, mustard | veg |
| 37 | milk (paneer, cheese, butter), wheat (bread) | none | veg |
| 38 | milk (whey-protein, milk) | whey-protein: soy | veg |
| 39 | milk | none | veg |
| 40 | peanut, milk (chips, milk), soy (chips) | dark-chocolate-chips: tree_nut, peanut, wheat | veg |

### 4.4 Missing-ingredient behaviour details

- No recipe gets a substitution rule in the default plan (`substitutions: []` for all 20); source alternatives
  (rice flour, breadcrumbs, oats vs besan, ghee vs oil, stock vs water, Greek yogurt, dill/parsley, ham/sausage,
  stevia, maple) stay as text notes only. Therefore no recipe becomes `ADAPTABLE` through swaps.
- A missing core ingredient keeps the recipe at `ONE_OR_FEW_AWAY` (never `CAN_COOK_NOW`).
- #40 must not be recommended as a full meal in any context (`mealRole: snack`). #39 (`dessert`) appears only in
  dessert context. #27/#34/#35 (`snack`) appear in snack/planner snack slot only.
- `/api/ask-ruchi` and planner callers need no change: they read `RECIPES` and the same policy. The planner's
  `isPlannerPoolRole` admits `snack` for the snacks slot and primary roles for meals; desserts stay out of meal
  slots (existing rule).
- Scan ingestion: new ingredient aliases let a scan row map to a real id; `confirm.ts` still requires explicit
  user confirmation before the id counts as owned. Unconfirmed rows never count as coverage.
- Quantity semantics: `matchRecipes` coverage is id-based; no string or badge may claim that an owned
  ingredient covers the recipe's required quantity. Nutrition per serving uses the recipe amounts, not inventory.

## 5. Summary

| Metric | Value |
|---|---|
| Recipes reviewed for safety | 20 |
| Mandatory temperature/method corrections | 12 (#21–#31, #33) |
| Minor handling/storage/chilling cues | 8 (#32, #34–#40) |
| Recipes with an explicit temperature cue | 14 (#21–#31, #33: poultry 74°C; #33 fish 63°C; #21 egg 71°C; #32 boil cue) |
| Timing corrections | 12 |
| Recipes with quick tag (derived, timeMin ≤ 20) | 11 |
| Recipe role counts | breakfast: #21, #37, #38 = 3; complete: #22, #23, #24, #25, #26, #28, #29, #30, #31, #32, #33, #36 = 12; snack: #27, #34, #35, #40 = 4; dessert: #39 = 1; total = 20 |
| New diet ids required in `diet.ts` | chicken-mince, salmon |
| New allergen profiles | 18 |
| Recommendation engine changes | None (existing policy and engine reused) |
| Policy violations expected if implemented correctly | 0 |
