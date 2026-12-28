# STAGE P3 — RECOMMENDATION QUALITY REPORT

Date: 2026-12-24
Engine: existing `src/lib/engine/match.ts`, `src/lib/food/recommendation-policy.ts`,
`src/lib/engine/search.ts` and `src/lib/data/taxonomy.ts`. **No parallel recommendation engine was added.**

## 1. Protein threshold reconciliation (actual source code)

| Location | Actual threshold before change | Basis | Stage P3 action |
|---|---|---|---|
| `src/lib/engine/search.ts` (`proteinSearchCredit`, protein search discovery credit) | **15 g** | Rounded `computeNutrition(r,1).protein` | Credit now requires unrounded `proteinForEligibility(r,1)` available and ≥ 15 g; threshold value unchanged. Exported `proteinSearchCredit` retained for legacy tests. |
| `src/lib/data/recipes.ts` (`finalizeImported` high-protein tag) | **20 g** | Rounded per-serving protein and `availability.protein !== "unavailable"` | Tag now requires `proteinForEligibility(r, r.servings)` available and unrounded ≥ 20 g. |
| `src/lib/data/taxonomy.ts` (High Protein shelf) | **20 g** | Rounded per-serving protein | Shelf membership now uses unrounded available eligibility ≥ 20 g; sort order unchanged. |
| `src/lib/engine/match.ts` (`whyThis` protein reason) | **20 g** display tier | Rounded per-serving protein | Reason threshold now uses unrounded eligibility; displayed gram value still rounded for display only. |

The 15 g and 20 g thresholds were **not silently changed**; they serve different purposes (search discovery
credit vs internal high-protein discovery tag/shelf). Eligibility uses unrounded protein; display rounds.
Partially resolved or unavailable protein yields `available: false` in `proteinForEligibility` and gets no
credit/tag/shelf eligibility. Titles are never used as evidence.

**Actual result after calculation:** **14 new recipes** are tagged `high-protein`:
#22, #23, #24, #25, #26, #27, #28, #29, #30, #31, #33, #35, #37, #38.
**6 new recipes are not tagged:** #21 (15.75 g), #32 (17.61 g), #34 (19.66 g), #36 (12.51 g),
#39 (10.13 g), #40 (4.56 g).
In particular **#34 is excluded** despite displayed rounding to 20 g; **#38** qualifies from calculated
food composition (36.15 g) and not from its title; **#40** is renamed and untagged. Internal tags are
shown/documented as internal discovery tags, not regulated nutrition claims.

## 2. Meal-role and context integration (actual)

- Roles: breakfast **3** (#21, #37, #38); complete **12** (#22–#26, #28–#33, #36); snack **4** (#27, #34,
  #35, #40); dessert **1** (#39).
- `mealRoleAllowsContext` blocks snacks/desserts from `meal` and `dinner`; snacks (#27, #34, #35, #40) appear
  only in snack context; #39 only in dessert context. Breakfast recipes #21/#37/#38 appear in meal/breakfast
  but not lunch/dinner.
- #39 long-chill pudding is not tagged quick and cannot appear as a ready-to-eat meal in meal/dinner context.
- **No auto-confirm scan behavior** was added or changed. Missing primary ingredients block `CAN_COOK_NOW`;
  ingredient presence is never treated as sufficient quantity. Scanning/confirmation modules were not
  modified.

## 3. Representative ingredient combinations (actual engine output)

All runs: `timeMax: 0`, `budgetMax: 0`, `servings: 1`, `diet: "non-vegetarian"`, `allergyStatus:
"confirmed_none"`, no intents. Scores are existing engine scores (not nutrition claims). “Rank” is within all
returned matches for that context, including legacy recipes.

| Combination (tested hasIds) | Context | Outcome: new recipe / rank / category / missing | Top matches (actual) |
|---|---|---|---|
| Chicken, butter, garlic (`chicken-breast`, `butter`, `garlic`) | meal | `butter-garlic-herb-chicken` **#2**, score 60.7, `ONE_OR_FEW_AWAY`; missing `italian-herb-mix`, `coriander-leaves`, `lemon` | #1 `pepper-chicken-soup` (66.8) |
| Chicken, coconut, egg (`chicken-breast`, `dry-coconut`, `egg-white`) | meal | `coconut-fried-chicken` **#1**, score 76.0, `ONE_OR_FEW_AWAY`; missing `oats` | only match |
| Chicken, moringa leaves (`chicken-breast`, `moringa-leaves`) | meal | `chicken-breast-drumstick-leaves` **#1**, score 128.0, `CAN_COOK_NOW`; missing none | only match |
| Chicken, pasta, curd (`chicken-breast`, `whole-wheat-pasta`, `curd`) | meal | `tandoori-chicken-pasta` **not surfaced** (3/8 core = 37.5 %, below existing ≥50 % relevance gate); no ready-to-cook claim | #1 `masala-chaas` (120.6), #2 `tandoori-chicken-pan` (66.0) |
| Chicken, noodles, vegetables (`chicken-breast`, `whole-wheat-noodles`, `carrot`, `cabbage`) | meal | `chicken-noodle-soup` **#1**, score 70.0, `ONE_OR_FEW_AWAY`; missing `soy-sauce`, `spring-onion` | only match |
| Eggs, peanuts, coriander (`egg`, `peanut`, `coriander-leaves`) | meal | `peanut-dhaniya-anda-masala` **not surfaced** (3/7 core, below relevance); 0 matches | none |
| Salmon, potatoes (`salmon`, `potato`) | meal | `fried-salmon-potato-salad` **not surfaced** (2/6 core, below relevance); no ready-to-cook claim | none |
| Soya chunks, potatoes (`soya-chunks`, `potato`) | snack | `soya-potato-patties` **not surfaced** (2/6 core, below relevance); no ready-to-cook claim | none |
| Soya chunks, vegetables (`soya-chunks`, `tomato`, `onion`, `cauliflower`, `carrot`, `capsicum`, `peas`, `whole-wheat-bread`) | snack | `soya-pav-bhaji` **#10**, score 70.8, `ONE_OR_FEW_AWAY`; missing `pav-bhaji-masala`, `lemon` | #1 `soya-chunks-curry` (124.5), #2 `veg-kolhapuri` (115.8), #3 `chana-masala-quick` (96.6) |
| Cooked chickpeas, rice (`chickpeas-cooked`, `cooked-rice`) | meal | `chickpea-masala-rice` **not surfaced** (2/5 core, below relevance); 0 matches | none |
| Paneer, cheese, bread (`paneer`, `cheese`, `whole-wheat-bread`) | meal | `paneer-cheese-grill-sandwich` **not surfaced** (3/8 core, below relevance); 0 matches | none |
| Oats, milk, whey (`oats`, `milk`, `whey-protein`) | meal | `chocolate-protein-porridge` **#2**, score 73.8, `ONE_OR_FEW_AWAY`; missing `honey` | #1 `filter-coffee` (121.0), #3 `banana-oats-smoothie` (64.8) |
| Chia seeds, milk, cocoa (`chia-seeds`, `milk`, `cocoa-powder`) | dessert | `chocolate-chia-pudding` **#2**, score 60.6, `ONE_OR_FEW_AWAY`; missing `honey`, `vanilla-extract` | #1 `filter-coffee` (121.0) |
| Peanut butter, oats, chocolate chips (`peanut-butter`, `oats`, `dark-chocolate-chips`) | snack | `peanut-butter-choc-chip-balls` **#1**, score 59.8, `ONE_OR_FEW_AWAY`; missing `honey`, `milk` | only match |

Observations:
- No combination produced a false `CAN_COOK_NOW`: only the fully owned chicken+moringa combo (all core ids
  owned) is ready-to-cook. Missing primary ingredients keep recipes at `ONE_OR_FEW_AWAY` or below the existing
  relevance gate.
- Combinations with fewer than half of core primary ingredients are not surfaced; this is existing relevance
  behavior (not a shortcut, and not a ready-to-cook claim). Their missing primaries are recorded in the recipe
  data and if a user adds more core ingredients they enter recommendation normally.
- **Snacks/desserts as dinner:** fruit/nut balls and chia pudding are never returned in meal/dinner context;
  `matchRecipes` with meal context excludes #40 and #39; snack/dessert contexts return them only there.

## 4. Dietary and allergy exclusions (verified via existing policy)

- **Vegetarian:** only `diet === "veg"` allowed. All 12 non-veg new recipes (#21–#31, #33) and the egg recipe
  **#32** are excluded; 7 veg recipes (#34–#40) remain eligible.
- **Eggetarian:** non-veg excluded (12); egg recipe #32 and 7 veg recipes allowed.
- **Non-vegetarian:** all new recipes allowed.
- **Allergen selection:** selected allergens are a hard gate via `assessRecipeAllergens`:
  milk excludes #38, #37, #33, #40 and others with butter/ghee/curd (e.g. #22, #30, #34);
  peanut excludes #32 and #40; fish excludes #33; soy excludes #35 (and #28/#31 via soy sauce);
  egg excludes #21, #24, #32.
- **Fail-closed composites:** #35 + mustard selection → `unknown` because `pav-bhaji-masala` lists mustard
  in `unknownFor`; #28 + shellfish selection → `unknown` because `chilli-sauce` lists shellfish in
  `unknownFor`; missing `allergyStatus` fails closed (`needs_review`) in `evaluateRecipe`.
- Allergy safety is never inferred from photographs or dish names.
- Tests cover these examples and all 20 recipes' diet gates in `stage-p3.test.ts`.

## 5. Limitations

- Ranking is tested with the existing engine only; no live AI re-ranking or real scan/inventory session was
  run.
- A score appearing above/below a legacy recipe reflects existing scoring rules and the test inputs; it is not
  a claim that the dish is healthier or higher protein than another.
- #39/#40 dessert/snack roles follow existing `mealRoleAllowsContext` semantics; existing legacy recipes with
  no `mealRole` are unaffected.
