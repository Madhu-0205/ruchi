# STAGE P2 — APPROVAL REGISTER (conditional approval and implementation readiness)

Date: 2026-12-24
Phase: **planning and validation only. No application source code, recipe data, ingredient, image, legacy
nutrition record or configuration was changed in Stage P2. Implementation is NOT authorized.**
Stage D.3 authenticated owner verification remains **unaccepted** and is not marked complete.

## 1. Baseline preserved (verified at the start of Stage P2)

| Check | Result |
|---|---|
| Branch | `main` |
| HEAD | `1e49ff36ee087a97f31e2422f2f84bc2296bf32a` |
| Working tree | Only the untracked `recipe-import/` documents (P1 source, 7 P1 reports, 8 P2 reports). No tracked file changed. |
| Recipes in catalog | **210** (`RECIPES.length`) |
| Canonical ingredients | **144** (`INGREDIENTS.length`) |
| Registered recipe images | **210** manifest entries (212 WebP files in `public/food/`, 2 pre-existing unreferenced) |
| Served webp files | 212 |
| Regression baseline | **1,712 passed, 1 skipped** (`npx vitest run`: 117 test files passed, 1 skipped; 1 skipped live inference smoke test) |
| Stage D.3 | Not changed; still NOT FULLY ACCEPTED |
| Legacy 57-record nutrition correction register | Unchanged (`STAGE_D3_NUTRITION_CORRECTION_REGISTER.md`) |
| Resets / stashes / cleans / commits / pushes / deploys / dependency installs / migrations / env changes | None |

## 2. Conditional approval — what is accepted in principle

Accepted **in principle only**, subject to the numbered owner decisions in section 5 and 6:

- 15 genuinely new recipe candidates and 5 distinct variants with their own new records (20 new records).
- Zero exact duplicates, based on the ingredient-level comparison evidence in
  `STAGE_P1_DUPLICATE_AND_VARIANT_REGISTER.md` and confirmed in `STAGE_P2_CANONICAL_INGREDIENT_REGISTER.md`.
- 16 previously READY recipes for implementation planning, plus the 4 previously held recipes now resolved
  **by proposal** in `STAGE_P2_HELD_RECIPE_RESOLUTION.md` (each still needs owner sign-off; no hold is cleared
  silently).
- The required food-safety corrections (temperatures, handling, storage, timing).
- Context-aware meal-role classification through the existing policy.
- Deterministic nutrition calculations through the existing engine (source macros kept as reference only).
- Corresponding new recipe photography (20 specifications, 0 generated).

**This is NOT unconditional approval of every Stage P1 assumption.** Stage P1 proposed a universal two-serving
write basis for all 20 recipes; Stage P2 rejects that universal assumption and uses a per-recipe serving model
(section 4). Stage P2 also changes the #40 default from whey-included to the source-supported no-whey
preparation, and reclassifies source-basis conflicts for #21, #35, #36 and #40. Where a Stage P2 number differs
from Stage P1 (line items in #21, the #40 default), the Stage P2 value is the proposed final value and the
difference is stated.

## 3. Exact proposed final counts

| Metric | Count | Status |
|---|---|---|
| Candidates assessed | 20 (#21–#40) | assessed |
| Exact duplicates | 0 | approved in principle |
| Distinct variants with own record | 5 (#32, #34, #35, #36, #40) | approved in principle |
| Genuinely new recipes | 15 (#21–#31, #33, #37, #38, #39) | approved in principle |
| New recipe records proposed | **20** | conditional on D-15 to D-24 |
| Recipes ready for implementation planning | 16 previously READY + 4 resolved by proposal = **20** | conditional |
| Open holds after proposed resolutions | **0** (4 resolved by proposal, each needs owner sign-off) | conditional |
| Required new canonical ingredients | **18** (registry 144 → **162**) | conditional on D-20/D-21 |
| Unused new ingredients proposed | 0 | verified |
| Label-independent (USDA) new ingredients | 10 | evidence recorded |
| Provisional / label-required new ingredients | 8 | estimated; fail-closed profiles proposed |
| Reused existing ingredient identities | chicken-breast, egg, oil, butter, ghee, curd, hung-curd, dry-coconut, oats, besan, corn-flour, bread-crumbs, tomato, onion, potato, carrot, capsicum, peas, cauliflower, cabbage, peanut, peanut-butter, soya-chunks, cooked-rice, whole-wheat-bread, paneer, cheese, milk, cocoa-powder, water, salt and spices | no new id added |
| Material nutrition discrepancies (> 20 % on energy, protein or serving basis) | **8** (#21, #22, #24, #25, #26, #35, #38, #40) | explained; see reconciliation |
| Food-safety corrections | **20** total: 12 mandatory temperature/method (#21–#31, #33) + 8 minor handling/storage (#32, #34–#40) | required before publication |
| Timing corrections (source time not honest) | **12** (#21, #23, #28, #29, #30, #31, #32, #33, #34, #35, #39, #40) | proposed; see safety plan |
| Recipes qualifying for internal `high-protein` tag (≥ 20 g per serving, engine rule) | **15** (#22–#31, #33, #34, #35, #37, #38) | derived; #34 borderline (19.7 raw → 20 rounded) |
| Recipes NOT high-protein | **5** (#21 16 g, #32 18 g, #36 13 g, #39 10 g, #40 5 g) | derived |
| Required new images | **20** (1184 × 880 WebP, AI-ED provenance) | specs complete; 0 generated in P2 |
| Image manifest after implementation | 210 → **230** entries | conditional |
| WebP files after implementation | 212 → **232** (2 pre-existing unreferenced files preserved) | conditional |
| Proposed final catalog count | **230 recipes, 162 canonical ingredients, 230 registered images** | conditional on explicit implementation authorization |

## 4. Stage P1 assumption rejected or revised in Stage P2

| Stage P1 assumption | Stage P2 position |
|---|---|
| Universal two-serving write basis (every source list written as 2 servings, doubling quantities) | **Rejected as a blanket rule.** Each recipe assessed individually. The source batch is the serving basis for 18 recipes (`servings: 1`, source quantities kept); #21 and #40 are genuinely two-serving batches (`servings: 2` on the source quantities). Owner decision D-15 offers the alternative of writing all rows for 2 servings. |
| #40 default includes whey; title "High-Protein Peanut Butter & Chocolate Chip Balls" | **Revised.** Default is the source-supported no-whey preparation; proposed name "Peanut Butter & Chocolate Chip Energy Balls"; whey is an optional add-in documented separately, not a recipe line; no high-protein tag. |
| #21 macros 308 kcal per source list | **Revised line definition.** Explicit veg (20 g + 20 g), oil 5 g, mince 60 g, 2 eggs + 2 whites gives 331.7 kcal / 31.5 g P for the 4-cup batch (165.9 kcal / 15.8 g P per 2-cup serving). |
| #35 source macros compared as one portion | **Resolved as a basis conflict.** Source 18 g P is not reproducible from 30 g dry soya + 50 g bread; likely source counted 30 g cooked soya (~10 g dry). Default keeps 30 g dry (30.0 g P). Owner decision D-17. |
| #36 held for rice-state ambiguity | **Resolved by proposal.** Default = 80 g cooked rice + 82 g boiled chickpeas, one bowl; raw-soaked variant excluded and quantified separately. Owner decision D-18. |
| Food-safety correction count 20 (12 mandatory + 8 minor) | Confirmed; timing corrections raised from 10 to 12 because #32 and #35 now carry explicit boiling/prep time. |
| #39 "5 min prep + chill" | **Revised.** Total elapsed time 130 min (5 min prep + 125 min rest including 2 h chilling). Needs a small schema maximum increase (D-25). |
| Composite products "none pending label" for some spice blends | **Revised to fail-closed.** Every label-dependent composite carries a provisional profile with `unknownFor` for its plausible label allergens until a label is recorded. |

## 5. Stage P1 approval register reproduced exactly (D-01 to D-14)

Each decision text below is reproduced verbatim from `STAGE_P1_APPROVAL_REGISTER.md`. Evidence is added from
the Stage P2 review. Every item **still requires explicit owner approval**; none is granted by this document.

| # | Decision (exact Stage P1 text) | Proposed option / recommendation | Evidence (Stage P2 review) | Risks if not decided or if changed | Remaining owner approval required |
|---|---|---|---|---|---|
| D-01 | Accept the ingredient-level duplicate and variant decisions: 0 exact duplicates; #32, #34, #35, #36, #40 are distinct variants with their own new records; all 20 candidates become new recipe ids | Approve | Ingredient-by-ingredient comparison in P1 duplicate register and P2 canonical register; no existing id reused; #36/#40/#32/#34/#35 each differ in ingredient state, sweetener/base, flavour base or method | Reusing an existing id would mix two nutrition/method profiles under one record | **Yes** — owner sign-off |
| D-02 | Approve the 16 ready recipes for implementation with the stated default variants and assumptions (see validation report section 3 and nutrition audit section 5) | Approve | 16 READY recipes recomputed with explicit gram lines in P2; all options and estimates listed in the serving register | Publishing without resolving listed estimates hides assumptions | **Yes** — owner sign-off |
| D-03 | Clear or keep the 4 holds: #21 (veg quantity + add mince-cooking step), #35 (ginger-garlic/water amounts + masala blend label + portion size), #36 (cooked vs soaked rice + onion/tomato count), #40 (batch yield in balls + whey default + "High-Protein" title) | Resolve all 4 holds; their defaults are proposed in the reports | `STAGE_P2_HELD_RECIPE_RESOLUTION.md` gives explicit proposed quantities, yields, equipment and safety steps for all 4 | Unresolved holds block publication of 4 recipes and 4 images | **Yes** — owner sign-off on each resolution (D-16 to D-19) |
| D-04 | Approve the 18 new canonical ingredient identities (egg-white, chicken-mince, honey, moringa-leaves, walnuts, italian-herb-mix, chilli-sauce, whole-wheat-pasta, whole-wheat-noodles, salmon, mustard-sauce, pav-bhaji-masala, tandoori-masala, chickpeas-cooked, whey-protein, chia-seeds, vanilla-extract, dark-chocolate-chips) | Approve; registry 144 → 162 | Full register in `STAGE_P2_CANONICAL_INGREDIENT_REGISTER.md`; all 18 used; no unused identity | Missing identity fails closed for every allergy | **Yes** — owner sign-off |
| D-05 | Do NOT add the source alternatives: ham, chicken sausage, stevia, maple syrup, dill, parsley, paprika, Kashmiri chilli, chicken stock, olive oil — keep them as substitution notes only | Approve (default recipes stay simpler and safer) | Each alternative listed with its nutrient/allergen consequence in P2 register section 4; none is required for the default | Adding processed-meat alternatives changes allergens, nutrition and diet notes | **Yes** — owner sign-off |
| D-06 | Composite-product evidence: `chilli-sauce`, `pav-bhaji-masala`, `tandoori-masala`, `italian-herb-mix`, `mustard-sauce`, `dark-chocolate-chips`, `whey-protein`, `whole-wheat-noodles` use provisional values until a named label is recorded. Provisional entries fail closed for soy/wheat/milk until the label is checked | Approve with provisional values; owner supplies labels or accepts the fail-closed allergen states | P2 section 3 of the ingredient register gives the exact provisional nutrient basis and the `unknownFor` sets; labels remain required for final composition | Treating a blend as safe from its name alone can hide soy, wheat or milk allergens | **Yes** — owner sign-off and labels |
| D-07 | Serving and yield basis: each source list is one portion; write recipe rows for 2 servings (twice the list) to keep the `servings: 2` baseline; #40 = 4 balls = 2 servings ("per 2 balls") | Approve | **Revised by D-15.** Stage P2 uses a per-recipe serving model, not a universal two-serving assumption; 18 recipes are single-portion (`servings: 1`, quantities unchanged), #21 and #40 are two-serving batches (`servings: 2`). | If the owner prefers catalog baseline 2, double the 18 rows; per-serving nutrition does not change | **Yes** — owner must choose D-15 option |
| D-08 | Nutrition values: use the engine-calculated per-serving values as application values; keep the source macros only as reference; do not copy source macros. #38 qualifies for `high-protein` (36 g P); #40 does not (8–10.5 g P per 2 balls) | Approve; rename #40 to drop the unsupported "High-Protein" claim, or keep the title and accept that it cannot be tagged high-protein | P2 reconciliation recomputes all 20; #38 = 36.2 g P per serving; #40 default no-whey = 4.6 g P per 2 balls (10.6 g with optional whey); both below 20 g | Source macros are inconsistent with listed quantities (8 material cases); copying them would lie on screen | **Yes** — owner sign-off (with D-24) |
| D-09 | Default variant choices: #23 corn flour (not rice flour), #24 oats + chilli powder (not breadcrumbs + paprika), #27 besan, #29 oil, #30 whole-wheat pasta, #31 water, #33 hung curd + coriander, #34 ghee, #35 oil + whole-wheat bread, #37 butter, #38 milk + chocolate whey, #39 honey, #40 whey included | Approve | Variant deltas quantified in P2 reconciliation section 4; **#40 default changed to no-whey** per Stage P2 instruction; all others confirmed | Variant choice changes kcal by up to ~45 kcal (#35 roti) and allergen profile (ghee/butter = milk; soy sauce = soy + wheat) | **Yes** — owner sign-off on D-09 with the #40 change |
| D-10 | Greek yogurt: keep `hung-curd` as default for #33 with a recipe-line note; do not add a separate `greek-yogurt` identity unless a named low-fat product is chosen | Approve | `hung-curd` 97 kcal / 9 P / 4 C / 5 F per 100 g; 15 g used in #33; a 2 % Greek yogurt differs by about −3.6 kcal and −0.5 g fat at that quantity; composition note recorded, not equated | Treating all Greek yogurt as hung curd would misstate fat for low-fat products | **Yes** — owner sign-off |
| D-11 | Food safety corrections: add the temperature cues (poultry 74°C, fish 63°C, egg 71°C), raw-handling notes, mince-cooking step for #21, cook-through cue for #28, rice handling for #36, chilling time for #39, refrigeration for #40, and the 10 timing corrections | Approve | P2 safety plan lists all 20 recipes, temperatures, handling and the revised timing split; timing corrections are now 12 (#32 and #35 added) | Undercooked poultry, mince or egg is the highest-severity risk in the set; #28 and #21 are the two largest method gaps | **Yes** — owner sign-off |
| D-12 | Meal roles: #21 breakfast; #22–#26 complete; #27 snack; #28–#29 complete; #30–#31 complete; #32–#33 complete; #34–#35 snack; #36 complete; #37–#38 breakfast; #39 dessert; #40 snack (never a standalone dinner) | Approve | P2 recommendation plan shows contexts and policy behaviour for every recipe; existing `mealRoleAllowsContext` blocks snacks/desserts from lunch/dinner | Wrong role lets snacks or desserts appear as dinner candidates | **Yes** — owner sign-off |
| D-13 | Image specifications: 20 new images, 1184 × 880 WebP, AI-ED provenance; generate only after recipe approval; held recipes not generated until cleared | Approve | P2 image specifications refine all 20 to the approved default variants, including the renamed #40 and no-whey visible ingredients | Wrong variant, garnish or bread in a photo misrepresents the recipe | **Yes** — owner sign-off |
| D-14 | Implementation of the expansion (recipe data, 18 ingredient entries + `diet.ts` meat ids, allergens, images) | Required after approval; NOT started | P2 implementation blueprint gives the file-level plan; no code changed in P2 | Implementing before approval violates the stage gate | **Yes** — explicit implementation authorization required |

## 6. New Stage P2 owner decisions (D-15 to D-29)

| # | Decision required | Proposed option / recommendation | Evidence | Risks if changed | Remaining owner approval |
|---|---|---|---|---|---|
| D-15 | Adopt the per-recipe serving model: `servings: 1` with source-list quantities for 18 recipes (#22–#39); `servings: 2` for #21 (4 cups = 2 × 2 cups) and #40 (4 balls = 2 × 2 balls). Alternative: write all 20 rows for 2 servings (double the 18 single-portion lists). | Approve per-recipe model | Source states no servings; each source list matches its stated macros as one portion except #21/#40; engine supports `servings: 1` (schema min 1, scaling below baseline works) | Universal doubling hides which dishes are multi-portion; choosing `servings: 1` makes 18 recipes the first 1-serving rows in the catalog | **Yes** |
| D-16 | Accept #21 resolution: 2 eggs + 2 whites (66 g) + 60 g chicken mince; spinach 20 g + capsicum 20 g (missing source quantities, estimated); oil 5 g; 4 egg cups per batch; 2 cups per serving; 2 servings; oven 180°C or air-fryer; 6-cup muffin tray; stove/pan for mince; exclude ham and chicken sausage; add pre-cook mince step to 74°C; total 32 min. | Approve | `STAGE_P2_HELD_RECIPE_RESOLUTION.md` #21; 331.7 kcal / 31.5 g P per batch, 165.9 kcal / 15.8 g P per 2-cup serving | Soup-cup size or tray size changes cup count; estimates are explicitly marked | **Yes** |
| D-17 | Accept #35 resolution: soya chunks 30 g **dry** (~90 g rehydrated); tomato 200 g; onion 120 g; cauliflower 50 g; carrot 55 g; capsicum 40 g; peas 40 g; ginger-garlic 4 g; pav bhaji masala 7.5 g (label required); oil 5 g; lemon 15 g; whole-wheat bread 50 g; water 100 ml; 1 serving (whole batch, 467 kcal / 30 g P); reject source 18 g P as non-reproducible from the listed dry quantity. Alternative: count 30 g as cooked soya (~10 g dry) → 398 kcal / 19.6 g P. | Approve default 30 g dry, one serving | Source says "30 g uncooked"; 30 g dry soya alone gives 15.6 g P; source 18 g P matches ~10 g dry soya; see resolution report | Choosing cooked-soya weight lowers protein from 30 g to 19.6 g; serving split would give 15 g P per serving | **Yes** |
| D-18 | Accept #36 resolution: cooked rice 80 g (½ cup), boiled chickpeas 82 g (½ cup), onion 100 g, tomato 100 g, ginger-garlic 4 g, cumin 2.1 g, turmeric 1.5 g, garam masala 2 g, oil 5 g, salt 1 g, coriander 5 g; one serving (one bowl, 367 kcal / 12.5 g P); raw-soaked rice variant not combined, quantified separately (+137 to +241 kcal). | Approve | Resolution report; source "cooked/soaked rice" cannot share one nutrition basis; cooked-rice safety guidance included | Mixing cooked and soaked raw rice understates carbs by 32–56 g | **Yes** |
| D-19 | Accept #40 resolution: name "Peanut Butter & Chocolate Chip Energy Balls"; no-whey default (peanut butter 16 g, oats 30 g, honey 21 g, dark chocolate chips 14 g, milk 5 g); 4 balls, 2 servings of 2 balls, 21.5 g per ball; 177 kcal / 4.6 g P per serving; optional whey 15 g documented as a tip only (207 kcal / 10.6 g P per serving); refrigerate 20 min; no high-protein tag; total 30 min. | Approve | Resolution report; engine default includes all optional recipe lines in nutrition, so whey is a documented add-in, not an `optional: true` line | Whey as an optional line would make the default snapshot with-whey and mismatch the no-whey default | **Yes** |
| D-20 | Approve the 18 ingredient additions with their evidence statuses: 10 USDA/standard-reference values and 8 provisional/composite values (italian-herb-mix, chilli-sauce, whole-wheat-noodles, mustard-sauce, pav-bhaji-masala, tandoori-masala, whey-protein, dark-chocolate-chips). Owner supplies labels or accepts the recorded provisional basis. | Approve; request labels for whey and dark chocolate chips first | Ingredient register section 1 | Provisional values are labelled estimates and can differ from a named brand | **Yes** |
| D-21 | Approve the proposed allergen profiles for all 18 new ids, including fail-closed `unknownFor` sets for composites (no "none pending label" claims); add `chicken-mince` and `salmon` to `MEAT_INGREDIENTS`. | Approve | Ingredient register section 1 and 5; each profile states known allergens and label-dependent unknowns | Missing entries fail closed for every allergy; missing meat ids break the vegetarian gate | **Yes** |
| D-22 | Approve the dietary classification: #21–#31 and #33 `nonveg`; #32 `egg`; #34–#40 `veg`; ingredient-level: `chicken-mince` and `salmon` are meat; `egg-white` is egg (not meat); whey/milk are dairy (allowed veg). | Approve | Derived from recipe lines and `diet.ts` contract | Miscoding a chicken or fish recipe as veg violates the hard diet gate | **Yes** |
| D-23 | Approve meal roles and contexts: #21 breakfast; #22–#26 complete; #27 snack; #28–#31 complete; #32–#33 complete; #34–#35 snack; #36 complete; #37–#38 breakfast; #39 dessert; #40 snack; category mapping as listed in the recommendation plan. | Approve | Existing `mealRoleAllowsContext`; snacks/desserts never standalone meal picks | — | **Yes** |
| D-24 | Approve protein classification: 15 recipes receive the derived internal `high-protein` tag; #34 qualifies only after rounding (19.7 → 20 g) — owner may suppress the tag for #34; #38 title retained as a descriptive name supported by 36.2 g estimated protein (not a regulated claim); #40 renamed and not tagged. | Approve; owner decides #34 borderline tag | Engine rule in `recipes.ts`: tag when protein ≥ 20 and availability not unavailable; P2 reconciliation section 6 | Rounding a borderline value into a claim is a perception risk | **Yes** |
| D-25 | Approve the minimal schema change to allow `#39` honest time: raise `timeMin` and `restMin` maxima from 120 to 240 so #39 can be 130 min (5 prep + 125 rest, including 2–4 h chilling). Alternative: keep 120 and display "at least 2 hours" with a shorter numeric total (less exact). | Approve schema maximum increase to 240 | Schema currently caps `timeMin` and `restMin` at 120; #39 minimum elapsed = 5 + 5 + 120 = 130 min | Keeping the 120 cap forces an untrue "5-minute" or "2-hour" total for a chilled pudding | **Yes** |
| D-26 | Approve 20 image specifications (1184 × 880 WebP, AI-ED provenance) and the generation order: after recipe approval; preserve all 210 existing assets; 0 images generated in P2. | Approve | `STAGE_P2_IMAGE_SPECIFICATIONS.md` | — | **Yes** |
| D-27 | Approve the implementation blueprint: new `src/lib/data/recipes-m.ts`, ingredient/diet/allergen updates, image manifest update, optional schema maximum change (#39), and the listed test updates (`RECIPE_COUNT` 210 → 230, `INGREDIENTS.length` 144 → 162, measurement plan recipes 210 → 230; new Stage P2 tests). | Approve | `STAGE_P2_IMPLEMENTATION_BLUEPRINT.md` | Leaving hardcoded 210/144 test counts breaks the build at implementation | **Yes** |
| D-28 | Confirm Stage D.3 remains unaccepted and is not marked complete by Stage P2. | Approve statement | Stage D.3 owner verification is still pending | — | **Yes** (confirmation) |
| D-29 | Authorize implementation (recipe data, 18 ingredients, allergens, diet ids, images). | **NOT REQUESTED IN P2.** Required as a separate explicit authorization after decisions D-15 to D-27. | — | Implementing without explicit authorization violates the stage gate | **Yes** — separate future authorization |

## 7. Status classification of items

| Status | Items |
|---|---|
| **Approved in principle (conditional review, not final)** | 15 genuinely new + 5 distinct variants; 0 exact duplicates; the 7 food-safety principles; existing recommendation policy; deterministic engine use; 20 image specifications |
| **Estimated (numeric estimate requiring owner confirmation)** | #21 veg 20 g + 20 g, cup count 4, 2 cups/serving; #35 masala 7.5 g, water 100 ml, ginger-garlic 4 g, cooked mass ~90 g; #36 onion/tomato 100 g each; #40 ball count 4, milk 5 g; all 8 provisional composite ingredient nutrient profiles; all serving masses marked estimated; all conversion factors in the serving register |
| **Unresolved (needs owner or label input before publication)** | Product labels for whey-protein, dark-chocolate-chips, chilli-sauce, pav-bhaji-masala, tandoori-masala, italian-herb-mix, mustard-sauce, whole-wheat-noodles; #35 serving basis (1 vs 2); #36 onion/tomato weights; #34 borderline tag; #39 schema maximum choice |
| **Held** | 0 open holds after proposed resolutions; the 4 former holds (#21, #35, #36, #40) are **conditionally resolved by proposal** and stay unapproved until D-16 to D-19 are signed |

## 8. Stage P2 deliverables

| Document | Status |
|---|---|
| `STAGE_P2_APPROVAL_REGISTER.md` | Complete (this file) |
| `STAGE_P2_HELD_RECIPE_RESOLUTION.md` | Complete (#21, #35, #36, #40) |
| `STAGE_P2_CANONICAL_INGREDIENT_REGISTER.md` | Complete (18 additions, all fields) |
| `STAGE_P2_SERVING_AND_YIELD_REGISTER.md` | Complete (20 recipes individually) |
| `STAGE_P2_NUTRITION_RECONCILIATION.md` | Complete (20 recipes, 8 material discrepancies, variants) |
| `STAGE_P2_SAFETY_AND_RECOMMENDATION_PLAN.md` | Complete (20 recipes, timing, roles, policy behaviour) |
| `STAGE_P2_IMAGE_SPECIFICATIONS.md` | Complete (20 specifications) |
| `STAGE_P2_IMPLEMENTATION_BLUEPRINT.md` | Complete (file-level plan) |

**STOP. Awaiting explicit owner decisions D-15 to D-28 and a separate explicit implementation authorization (D-29).
No application source code has changed.**
