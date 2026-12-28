# STAGE P1 — RECIPE VALIDATION (recipes 21–40)

Date: 2026-12-24 (resumed after the source document arrived)
Scope: assessment only. No application source code, recipe data, ingredient data or images were changed.

## Determination

**ASSESSMENT COMPLETE — 20 candidates reviewed at ingredient level. 20 genuinely new recipes (5 of them distinct
variants with their own new record), 0 exact duplicates, 4 held for owner decision, 18 new canonical ingredient
identities required, 20 new images required. Waiting for explicit owner approval. Not implemented.**

## 1. Source document verification

Source file: `recipe-import/protein-recipes-21-40.md` (122 lines, supplied by the owner on 2026-12-24; kept
verbatim, not edited).

| Check | Result |
|---|---|
| Recipes present | 20 of 20 (numbers 21–40) |
| Time / prep time | Present for all 20 |
| Source macros (kcal, P, C, F) | Present for all 20 |
| Ingredient lists with quantities | Present for all 20 (some quantities are vague — see section 4) |
| Cooking instructions | Present for all 20 |
| Serving count stated | **NOT stated for any recipe** (inferred: each ingredient list is one portion) |
| Allergen declarations in source | Not present; assessed separately |

## 2. Baseline preserved (verified this session)

| Item | Value |
|---|---|
| Recipes in catalog | 210 |
| Canonical ingredients | 144 |
| Registered images | 210 manifest entries (212 WebP files, 2 pre-existing unreferenced) |
| Automated tests | 1,712 passed, 1 skipped (`npx vitest run`, run during the earlier P1 session) |
| Application source files | Unchanged; `npm run typecheck` exit 0 |
| Stage D.3 | Still NOT FULLY ACCEPTED; not touched |
| Legacy nutrition records | Unchanged |

## 3. Candidate validation (ingredient-level)

| # | Supplied title | Proposed id | Verdict | Default variant used for assessment | Status |
|---|---|---|---|---|---|
| 21 | Meaty Egg Cups | `meaty-egg-cups` | New recipe | 2 eggs + 2 egg whites + 60 g chicken mince; spinach/capsicum 20 g each | **HELD** — veg quantity missing; method says "cooked chicken mince" but no mince-cooking step; ham/sausage option not added |
| 22 | Butter Garlic Herb Chicken | `butter-garlic-herb-chicken` | New recipe | Butter 1 tbsp, garlic 9 g, Italian herb mix ½ tsp, coriander 5 g (parsley absent), lemon 25 g | READY for approval |
| 23 | Lemon Fried Chicken | `lemon-fried-chicken` | New recipe | Corn flour 1 tbsp (rice flour alternative), lemon 1 tbsp juice, zest optional | READY for approval |
| 24 | Coconut Fried Chicken | `coconut-fried-chicken` | New recipe | Desiccated coconut 2 tbsp (`dry-coconut`), oats 1 tbsp (breadcrumbs alternative), chilli powder ½ tsp (paprika alternative), egg white 1 | READY for approval |
| 25 | Walnut Honey Chicken | `walnut-honey-chicken` | New recipe | Walnuts 15 g, honey 1 tbsp (21 g), soy sauce 1 tbsp, chilli flakes 1 g, spring onion 15 g | READY for approval |
| 26 | Chicken Breast With Drumstick Leaves | `chicken-breast-drumstick-leaves` | New recipe | Fresh moringa leaves 1 cup ≈ 35 g, black pepper 1 tsp | READY for approval |
| 27 | Chicken Mince Carrot Balls | `chicken-mince-carrot-balls` | New recipe | Chicken mince 150 g, besan 1 tbsp (oats alternative), carrot ½ cup ≈ 55 g, oil 5 g | READY for approval |
| 28 | Easy Garlic Chilli Chicken | `garlic-chilli-chicken` | New recipe | Chilli sauce 1 tsp (new composite identity), capsicum 40 g + onion 40 g (split of ½ cup) | READY for approval |
| 29 | Chicken Bhuna Masala | `chicken-bhuna-masala` | New recipe | Chicken breast 150 g (boneless assumed), oil 1 tsp (ghee alternative), Kashmiri chilli → `chili-powder` 1 tsp, kasuri methi 1 g | READY for approval |
| 30 | Tandoori Chicken Pasta | `tandoori-chicken-pasta` | New recipe | Whole-wheat pasta 50 g dry (first pasta in catalog), curd 2 tbsp, tandoori masala 1 tsp (new), tomato puree → `tomato` 120 g | READY for approval |
| 31 | One-Pot Chicken Noodle Soup | `chicken-noodle-soup` | New recipe | Whole-wheat noodles 35 g dry (new), stock/water → **water** 600 ml default (stock alternative), carrot 40 g + cabbage 40 g | READY for approval |
| 32 | Peanut Dhaniya Anda Masala | `peanut-dhaniya-anda-masala` | Distinct variant (own record) | 2 boiled eggs, roasted peanut 1 tbsp ≈ 8 g, coriander paste 2 tbsp decomposed to coriander 20 g + green chilli 5 g + ginger 5 g | READY for approval |
| 33 | Fried Salmon With Potato Salad | `fried-salmon-potato-salad` | New recipe | Salmon 120 g, potato 100 g, hung curd 1 tbsp, prepared mustard ½ tsp, herb → coriander 5 g default (dill alternative), oil 1 tsp | READY for approval |
| 34 | Soya Potato Patties | `soya-potato-patties` | Distinct variant (own record) | Soya chunks 30 g dry, potato 100 g, onion 1 medium (120 g), ghee 5 g (oil alternative) | READY for approval |
| 35 | Soya Pav Bhaji | `soya-pav-bhaji` | Distinct variant (own record) | Soya chunks 30 g dry, whole-wheat bread 50 g (pav), pav bhaji masala 1 tbsp (new), oil 1 tsp | **HELD** — ginger-garlic paste and water amounts missing; pav-bhaji masala blend needs a label; source macros overstate |
| 36 | Chickpea Masala Rice | `chickpea-masala-rice` | Distinct variant (own record) | Cooked rice ½ cup ≈ 80 g, boiled chickpeas ½ cup ≈ 82 g (new `chickpeas-cooked`), garam masala 1 tsp | **HELD** — "½ cup cooked/soaked rice" is ambiguous (cooked vs raw soaked changes carbs and water); "1 chopped onion & tomato" count ambiguous |
| 37 | Paneer Cheese Grill Sandwich | `paneer-cheese-grill-sandwich` | New recipe | Whole-wheat bread 2 slices ≈ 56 g, paneer 60 g, cheese 15 g, butter 1 tsp, onion 20 g + capsicum 20 g | READY for approval |
| 38 | High-Protein Chocolate Porridge | `chocolate-protein-porridge` | New recipe | Oats 40 g, milk 200 ml, chocolate whey 1 scoop ≈ 30 g (default; cocoa + hung curd alternative is under-specified), honey 1 tsp | READY for approval — title claim supported (36 g P with whey) |
| 39 | Chocolate Chia Seed Pudding | `chocolate-chia-pudding` | New recipe | Chia seeds 2 tbsp ≈ 24 g (new), milk 150 ml, cocoa 1 tbsp ≈ 5.4 g, honey 1 tbsp, vanilla ¼ tsp | READY for approval |
| 40 | High-Protein Peanut Butter & Chocolate Chip Balls | `peanut-butter-choc-chip-balls` | Distinct variant (own record) | Peanut butter 1 tbsp ≈ 16 g, oats 30 g, honey 1 tbsp, dark chocolate chips 1 tbsp ≈ 14 g, whey ½ scoop (optional) | **HELD** — batch yield (number of balls) not stated; whey optional changes protein; the "High-Protein" title is not supported per serving (8–10.5 g P per 2 balls) |

## 4. Source gaps and ambiguities (all kept in the reports)

| # | Gap / ambiguity | Effect | Proposed resolution |
|---|---|---|---|
| 21 | No quantity for spinach/capsicum | Veg contribution small, unresolved | 20 g each; owner confirmation |
| 21 | Method says "cooked chicken mince" but no step cooks the mince | Food safety and time | Add a mince-cooking step to 74°C; total time 25–28 min |
| 21 | "or lean ham/chicken sausage" | Two extra processed-meat identities, nutrition and allergen change | Do not add ham/sausage; default = chicken mince; alternatives only as substitution notes |
| 22 | "squeeze of lemon", "chopped parsley/coriander" amounts missing | Minor | 25 g lemon; 5 g coriander; parsley not added |
| 23 | Zest amount missing | Negligible | Optional garnish, not counted |
| 25 | Chilli flakes and spring onion amounts missing | Minor | 1 g and 15 g |
| 27 | "spray of oil" amount missing | Minor | 5 g oil (1 tsp) |
| 28 | ½ cup sliced capsicum & onion split missing | Moderate | 40 g + 40 g |
| 29 | "chicken pieces" bone-in or boneless not stated | Protein per portion if bone-in | Boneless breast assumed; bone-in would lower edible protein |
| 30 | Marination time missing; oregano/chilli flakes unquantified | Total time 20 min is too short | Marinate 10 min minimum; add to time (30 min); herbs 0.5 g each |
| 31 | Carrot & cabbage split missing; spring onion unquantified; stock cube label unknown | Moderate | 40 g each; 15 g; default = water |
| 32 | "2 tbsp coriander paste (coriander + green chilli + ginger)" has no ratio | Moderate | Decompose to 20 g coriander + 5 g chilli + 5 g ginger |
| 33 | Dill/coriander and lemon juice amounts missing | Minor | Coriander 5 g default; lemon 15 g |
| 35 | Ginger-garlic paste and water amounts missing; pav-bhaji masala blend undefined | Material | 1 tsp paste, 100 ml water; new composite identity with label |
| 36 | Cooked vs soaked rice; onion/tomato count | Material | Cooked rice + cooked chickpeas default; 1 onion + 1 tomato |
| 37 | Chopped onion/capsicum and chilli flakes amounts missing | Minor | 20 g + 20 g; 0.5 g |
| 38 | Hypothesis alternative "1 tbsp cocoa + hung curd" has no hung curd amount | Material for the alternative only | Default = whey; alternative = 100 g hung curd (separate variant calculation) |
| 39 | Honey vs maple syrup; milk fat level | Minor | Honey default; whole milk (catalog `milk`) |
| 40 | Batch yield missing; whey optional; "splash of milk" unquantified | Material | Assume 4 balls = 2 servings ("per 2 balls"); milk 5 g; default whey included (see audit) |
| 36, 37, 38 | Source "High-Protein" titles for #38 and #40 | #38 supported (36 g), #40 not supported | #40 rename or keep as a snack title without the claim |

## 5. Engine / data constraints found (for later implementation, NOT done now)

1. `cups` are unresolved by the design engine: the measurement resolver has no household capacities. Every
   recipe row must store `g` or `ml`. Cup and household conversions in this assessment are assessment values.
2. New meat identities `chicken-mince` and `salmon` must be added to `MEAT_INGREDIENTS` in `src/lib/data/diet.ts`.
   Without that, `validateDietClassification()` fails and the diet gate would let vegetarian users see them.
3. Every new identity needs an entry in `INGREDIENT_ALLERGENS` or it fails closed for every allergy.
4. Several tbsp/tsp lines need catalog densities (garlic, oats, curd, dry coconut, peanut butter, cocoa, honey,
   chia, besan) — or the recipe rows must store grams directly.
5. The catalog pattern is baseline `servings: 2` on all 210 recipes (no recipe has `servings: 1`). Proposed recipe
   rows are written for **2 servings** = twice the source list, so `servings: 2` keeps the engine baseline.

## 6. Result

- Total candidates assessed: **20**
- Exact duplicates: **0**
- Distinct variants (own new record, no existing id reused): **5** (#32, #34, #35, #36, #40)
- Genuinely new recipes: **15** (#21–31, #33, #37, #38, #39) + the 5 distinct variants = **20 new records**
- Held: **4** (#21, #35, #36, #40)
- Ready for approval with stated defaults: **16**
- Proposed catalog count: **230** (210 + 20), first step 226 (16 ready) once approved
