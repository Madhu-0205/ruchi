# STAGE P2 — IMPLEMENTATION BLUEPRINT (file-level plan, not executed)

Date: 2026-12-24
Status: **Plan only. No application source file has changed in Stage P2. Implementation requires separate explicit
authorization (D-29) after owner decisions D-15 to D-28.**

## 1. Target counts

| Item | Before | After (proposed) |
|---|---|---|
| Recipes (`RECIPES.length`) | 210 | **230** (+20) |
| Canonical ingredients (`INGREDIENTS.length`) | 144 | **162** (+18) |
| Recipe image manifest entries | 210 | **230** (+20) |
| WebP files in `public/food/` | 212 (2 unreferenced preserved) | **232** |
| Stage D.3 acceptance | pending / unaccepted | **pending / unaccepted (unchanged)** |
| Legacy 57-record nutrition correction register | unchanged | **unchanged** |
| Existing 173 legacy recipe snapshots | unchanged | **unchanged** |
| Existing 37 Stage D recipes | unchanged | **unchanged** |

## 2. File-level change list

### 2.1 `src/lib/data/ingredients.ts` — add 18 entries
- Append 18 objects to `RAW_INGREDIENTS` (exact ids in `STAGE_P2_CANONICAL_INGREDIENT_REGISTER.md`):
  `egg-white`, `chicken-mince`, `honey`, `moringa-leaves`, `walnuts`, `italian-herb-mix`, `chilli-sauce`,
  `whole-wheat-pasta`, `whole-wheat-noodles`, `salmon`, `mustard-sauce`, `pav-bhaji-masala`, `tandoori-masala`,
  `chickpeas-cooked`, `whey-protein`, `chia-seeds`, `vanilla-extract`, `dark-chocolate-chips`.
- Each entry carries: `id`, `name`, `aliases`, `category`, `nutritionPer100` (incl. `fiber`), `nutritionSource`
  (USDA reference or "Provisional estimate; product label required"), `costPer100` (estimated), `tags` (enum only:
  `high-protein`, `expires-fast`, `pantry-stable`).
- **Do not edit the existing 144 entries.** No alias is added that turns a new name into an existing id.
- `DENSITY_EVIDENCE` (only if spoon lines are preferred; recipe rows store grams/ml so this is optional):
  honey 1.42 g/ml (USDA 1 tbsp 21 g), chia-seeds ~0.8 g/ml (USDA 1 tbsp 12 g), mustard-sauce ~1.0,
  chilli-sauce ~1.3, vanilla-extract ~0.96, italian-herb-mix ~0.2, pav-bhaji-masala ~0.5, tandoori-masala ~0.5 —
  all `confidence: "estimated"` with named basis. Not required if all lines stay in grams.
- `PIECE_MASS_EVIDENCE`: optional `egg-white` 33 g (USDA large white) only if count lines are used.
- Keep `ASSUMED_PANTRY` unchanged (salt, oil, water, basic spices).

### 2.2 `src/lib/data/diet.ts` — add 2 meat ids
- `MEAT_INGREDIENTS`: add `"chicken-mince"` and `"salmon"`. Without this, `validateDietClassification()` fails
  for #21, #27 and #33 and the vegetarian gate would leak them.
- No change to `dietAllows` or binary view logic.
- `egg-white` is **not** meat (it is egg), and no veg-only recipe uses it.

### 2.3 `src/lib/food/allergens.ts` — add 18 profiles
- Append the 18 `INGREDIENT_ALLERGENS` entries from the register, including the `unknownFor` sets and `note`
  strings for the 8 label-dependent composites.
- Do not change the existing 144 profiles. Do not add a claim that a blend is safe from its name.
- `ALLERGENS` vocabulary is unchanged (10 allergens).

### 2.4 `src/lib/data/recipes-m.ts` (new file) — 20 recipe records
- Follow the existing Stage D pattern (`recipes-l.ts`): header comment, import `Recipe` type, local `s(...)` step
  helper, export `RECIPES_M: Recipe[]`.
- 20 recipes with proposed ids (all new, none reused):

| # | id | servings | mealRole | category | diet | timeMin / prep / cook / rest | yield |
|---|---|---|---|---|---|---|---|
| 21 | `meaty-egg-cups` | 2 | breakfast | breakfast | nonveg | 32 / 8 / 22 / 2 | 4 pieces (2 servings of 2 cups) |
| 22 | `butter-garlic-herb-chicken` | 1 | complete | dinner | nonveg | 16 / 6 / 10 / 0 | 1 serving |
| 23 | `lemon-fried-chicken` | 1 | complete | dinner | nonveg | 23 / 5 / 8 / 10 | 1 serving |
| 24 | `coconut-fried-chicken` | 1 | complete | dinner | nonveg | 20 / 6 / 14 / 0 | 1 serving |
| 25 | `walnut-honey-chicken` | 1 | complete | dinner | nonveg | 20 / 8 / 12 / 0 | 1 serving |
| 26 | `chicken-breast-drumstick-leaves` | 1 | complete | lunch | nonveg | 15 / 5 / 10 / 0 | 1 serving |
| 27 | `chicken-mince-carrot-balls` | 1 | snack | snack | nonveg | 20 / 8 / 12 / 0 | 8 pieces (estimated) |
| 28 | `garlic-chilli-chicken` | 1 | complete | dinner | nonveg | 20 / 6 / 14 / 0 | 1 serving |
| 29 | `chicken-bhuna-masala` | 1 | complete | dinner | nonveg | 30 / 8 / 22 / 0 | 1 serving |
| 30 | `tandoori-chicken-pasta` | 1 | complete | dinner | nonveg | 30 / 6 / 14 / 10 | 1 serving |
| 31 | `chicken-noodle-soup` | 1 | complete | lunch | nonveg | 25 / 7 / 18 / 0 | 1 serving |
| 32 | `peanut-dhaniya-anda-masala` | 1 | complete | lunch | egg | 20 / 8 / 12 / 0 | 1 serving |
| 33 | `fried-salmon-potato-salad` | 1 | complete | dinner | nonveg | 25 / 8 / 17 / 0 | 1 serving |
| 34 | `soya-potato-patties` | 1 | snack | snack | veg | 18 / 8 / 10 / 0 | 4 pieces |
| 35 | `soya-pav-bhaji` | 1 | snack | snack | veg | 25 / 10 / 15 / 0 | 1 serving (2 small pav) |
| 36 | `chickpea-masala-rice` | 1 | complete | lunch | veg | 20 / 8 / 12 / 0 | 380 g |
| 37 | `paneer-cheese-grill-sandwich` | 1 | breakfast | breakfast | veg | 12 / 6 / 6 / 0 | 1 sandwich |
| 38 | `chocolate-protein-porridge` | 1 | breakfast | breakfast | veg | 10 / 3 / 6 / 1 | 1 serving |
| 39 | `chocolate-chia-pudding` | 1 | dessert | snack | veg | **130 / 5 / 0 / 125** | 1 serving |
| 40 | `peanut-butter-choc-chip-balls` | 2 | snack | snack | veg | 30 / 10 / 0 / 20 | 4 pieces (2 servings of 2 balls) |

- **Ingredient lines:** exactly those in `STAGE_P2_SERVING_AND_YIELD_REGISTER.md` section 3 (grams; ml for water
  and milk). Every required line `scalable: true` unless the owner decides otherwise; no `optional: true` lines
  (optional whey for #40 goes in `beginnerTips`, because the engine includes optional lines in the declared
  nutrition snapshot by default).
- **Steps:** minimum 3 steps each (schema requires 3–14), each with `title` (≤ 80 chars), `text`, `lookFor`, and
  `safety` where a temperature/handling cue applies (required text in the safety plan). Keep `durationMin` for
  active steps only and never above `timeMin`; do not put the 2-hour chill into a step `durationMin` (use
  `restMin` and step text); #39 step text must say chill at least 2 hours (up to overnight).
- **Default nutrition placeholder:** `{ calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, complete: false }`
  (as in `recipes-l.ts`), then `finalizeImported` derives real values, tags and delivery comparison.
- **Tags:** seed only additive tags (e.g. `["healthy"]` or `["comfort"]`); `quick`, `high-protein`, `budget` are
  stripped and re-derived by `finalizeImported`. Do not seed `high-protein` for #40; #40 must not carry it.
- **Substitutions:** `substitutions: []` for all 20 (source alternatives are tips/notes only).
- **Equipment:** use only the enum values (`stove`, `kadai`, `pan`, `pot`, `pressure_cooker`, `oven`,
  `microwave`, `none`) as listed in the recommendation plan; air-fryer/muffin tray are step text.
- **Titles/description:** #40 renamed "Peanut Butter & Chocolate Chip Energy Balls" and description must not claim
  high protein; #38 keeps its descriptive title; #35/#36 names as proposed.

### 2.5 `src/lib/data/recipes.ts` — register the new file
- `import { RECIPES_M } from "./recipes-m";`
- Add `...finalizeImported(validate(RECIPES_M))` to `RECIPES` after `RECIPES_L` (so the 20 new recipes get
  engine-derived nutrition, cost, tags and delivery comparison through the existing pipeline).
- No change to `finalizeImported` logic.

### 2.6 `src/lib/data/schemas.ts` — one small optional change (D-25)
- #39 needs honest `timeMin: 130` and `restMin: 125`. Current schema caps both at 120. Proposed: raise
  `timeMin` maximum from 120 to 240 and `restMin` maximum from 120 to 240. No other schema change.
- Alternative if D-25 is rejected: use `timeMin: 120` with descriptive text (not recommended; understates elapsed
  time by 10 minutes).

### 2.7 `src/lib/data/image-manifest.ts` and `public/food/`
- Add 20 manifest entries with the 20 new ids, `src: "/food/<id>.webp"`, approved alt text, owner-supplied
  `telugu` (or empty string), `focal: "50% 50%"`, 1184 × 880, `aspectRatio: "1.3455"`, AI-ED provenance string,
  `verification: "description-review"` after alt review (then `"verified"` after pixel review).
- Generate the 20 WebP files only after recipe approval; do not overwrite or delete the 210 existing assets.
  `food-images.ts` needs no change: `foodImageFor` reads the manifest; recipes without a photo keep the text-led
  fallback.
- No image is generated during Stage P2.

### 2.8 Existing recipe detail, cooking and recommendation UI
- **No redesign or code change expected.** New recipes automatically appear through `RECIPES`,
  `foodImageFor`, `computeNutrition`, `computeCostPerServing`, `matchRecipes`, `searchRecipes`,
  `evaluateRecipe`, `evaluateCooking` and `mealRoleAllowsContext`.
- Verify during implementation (no edit planned):
  - `MealDetailScreen` shows "Recipe basis: 1 serving" for the 18 single-serving recipes and scales cleanly at
    people = 1, 2, 3, 4, 6 (scaling below baseline is proportional; above baseline non-scalable lines cap at
    1.5×).
  - Cooking navigation accepts `servings: 1` (`[1, 2, 3, 4, 6]` list already includes 1).
  - Recipe cards handle long #35 ingredient list and #39 130-minute time.
  - `equipment` values are all enum-supported; no new equipment id needed.
- No change to `/api/ask-ruchi`, notifications, planner, scanning or household code. No parallel recommendation
  engine.

### 2.9 Tests to update (required for the build to stay green)
Hardcoded baseline counts will fail after the expansion; update them with the same intent (no weakened
assertions):

| Test file | Current assertion | Required update |
|---|---|---|
| `src/lib/data/__tests__/stage-d.test.ts` | `RECIPE_COUNT === 210` | Update to 230 (or move the catalog-size check to a new Stage P2 test and keep Stage D assertions scoped) |
| `src/lib/data/__tests__/stage-d.test.ts` | `INGREDIENTS.length === 144` | Update to 162; extend the "every ingredient has an allergen profile" loop to the 18 new ids |
| `src/lib/food/__tests__/measurement-evidence.test.ts` | `plan.summary.recipes === 210`; `recipesNutritionComplete === 210` | Update to 230 / 230 (all new lines resolve); keep `unavailableNutrition === 1` (dosakaya only); keep the determinism, dry-run and source-text tests |
| `src/lib/data/__tests__/dataset.test.ts` | no hardcoded 210; existing serving-baseline check applies only to `mealRole === undefined` recipes | No change needed; confirm the 20 new recipes pass ranges, tag derivation, step-duration and high-protein assertions |

New test file proposed: `src/lib/data/__tests__/stage-p2.test.ts` covering:
- All 20 new ids exist; `RECIPE_COUNT === 230`; `INGREDIENTS.length === 162`.
- All 18 new ingredients are used by at least one recipe (no unused identity).
- Every ingredient has an explicit allergen profile (except the documented legacy `dosakaya`).
- `validateDietClassification()` returns `[]`; `chicken-mince` and `salmon` are meat; vegetarian/eggetarian
  recommendation filters exclude #21–#31 and #33; #32 appears only for eggetarian/non-vegetarian; #34–#40 appear
  for vegetarian.
- Serving/yield semantics: #21 `servings === 2`, yield 4 pieces; #40 `servings === 2`, yield 4 pieces, name has
  no "High-Protein"; 18 recipes `servings === 1`; #40 default protein per serving < 20 and no high-protein tag.
- Meal-role gating: #39 dessert and #27/#34/#35/#40 snack are never allowed in `meal`/`lunch`/`dinner`; #37/#38/
  #21 breakfast allowed in breakfast only; #35 is allowed in `snack`; existing side recipes still allowed in
  `side`.
- Allergen fail-closed behaviour: composite entries fail closed for their listed `unknownFor` allergens; #25/#28
  exclude soy/wheat; #33 excludes fish/milk/mustard; #40 excludes peanut/milk/soy; no new recipe is UNKNOWN for
  all allergies.
- Nutrition: engine-derived values match `computeNutrition`; all 20 have `complete === true`; #38 protein ≥ 20;
  #40 protein < 20; #34 borderline documented.
- Image manifest: 20 entries exist with `/food/<id>.webp`, 1184 × 880, provenance string, and no existing asset
  changed.

## 3. Implementation order (after authorization)

1. Apply D-15 to D-28 decisions and record the owner's answers.
2. Add 18 ingredients (`ingredients.ts`) and the `diet.ts` meat ids; add 18 allergen profiles (`allergens.ts`).
3. Add `recipes-m.ts` with the 20 recipes (lines, steps, safety, lookFor, mealRole, yield, partial declarations);
   register in `recipes.ts`.
4. Apply the optional schema maximum change (#39, if D-25 approved).
5. Update the three test expectations; add `stage-p2.test.ts`.
6. Run `npm run typecheck` and `npx vitest run`; confirm all existing tests still pass (baseline 1,712 + 1
   skipped, plus new tests) and no legacy nutrition snapshot changed.
7. Generate the 20 images after recipe approval; add manifest entries; review descriptions and full resolution;
   set `verification` per review. Do not touch the existing 210 assets.
8. Verify diet/allergen gates with the new recipes in the existing match/scan flows; keep Stage D.3 unaccepted.

## 4. Risks and controls

| Risk | Control |
|---|---|
| Missing `MEAT_INGREDIENTS` entry leaks chicken/fish to vegetarians | `validateDietClassification()` test + explicit diet tests; add both ids before recipes |
| Missing allergen entry fails closed for every allergy | Test every new ingredient has a profile; keep `unknownFor` for label-dependent composites |
| Optional whey line changes default nutrition | Keep whey out of #40 lines; document in tips; test #40 protein < 20 |
| Composite labels change nutrients/allergens | Provisional values flagged in `nutritionSource`; `unknownFor`; owner supplies labels |
| `timeMin` > 120 breaks schema | D-25 schema maximum change or fallback 120 with text |
| Forgetting hardcoded test counts (210/144) | Blueprint lists exact tests; run full suite before declaring done |
| #34 borderline protein rounding creates a high-protein tag | Flagged; owner may suppress; test records the rounded value |
| #21 cup count/veg estimates wrong | Marked estimates; D-16 sign-off; image spec requires visible mince |
| #35 dry vs cooked soya | Default dry 30 g documented; alternative quantified; D-17 sign-off |
| #36 raw vs cooked rice confusion | Default cooked weights; raw variant not combined; safety steps; D-18 |
| Image shows wrong variant (white pav, whey scoop, potato pav bhaji) | Per-recipe avoid lists in image specs; review before `verified` |
| Scope creep into unrelated UI/features | Only listed files; no redesign, no new engine, no dependency installs |

## 5. Explicitly out of scope

- No change to the existing 210 recipes, 144 ingredients, their allergens or images.
- No change to the legacy 57-record nutrition correction register.
- No Stage D.3 acceptance or owner verification.
- No new recommendation engine, serving system, scan confirmation logic, UI screens or dependencies.
- No image generation in Stage P2.
- No commit, push, deploy, migration or environment change in Stage P2.

## 6. Authorization checklist

- [ ] D-15 serving model chosen (per-recipe proposed, or 2-serving write basis)
- [ ] D-16 #21 resolution
- [ ] D-17 #35 dry/cooked basis and serving
- [ ] D-18 #36 resolution
- [ ] D-19 #40 resolution / rename / no-whey default
- [ ] D-20 ingredient additions and provisional status
- [ ] D-21 allergen profiles and `unknownFor` sets
- [ ] D-22 diet classification and `MEAT_INGREDIENTS`
- [ ] D-23 meal roles and contexts
- [ ] D-24 protein classification incl. #34 and #38 title
- [ ] D-25 #39 schema maximum change
- [ ] D-26 image plan
- [ ] D-27 blueprint and test updates
- [ ] D-28 Stage D.3 remains unaccepted
- [ ] D-29 **separate explicit implementation authorization**

**STOP. No application source code has changed. Awaiting explicit owner approval and separate implementation
authorization.**
