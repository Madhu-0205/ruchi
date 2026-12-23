# RUCHI — Stage C Implementation Plan

Status: **Plan only. Implementation is blocked until explicit owner approval.**
This plan follows the six Stage C registers and does not authorize any source change, install, commit, deploy, env change or migration.

## 1. Non-negotiable constraints

- Start only after explicit owner approval of D-01 to D-24 (or written amendments).
- Preserve all existing modified/untracked files and the existing 173 recipes, 95 ingredients, images, pantry/allergy settings, auth, savings, navigation, branding, notifications and unrelated screens.
- Do not introduce a parallel recipe catalog, ingredient registry, nutrition engine or recommendation engine.
- Do not resume M0.3.1, M1 or roadmap work.
- Do not fabricate ingredient quantities, yields, nutrition values or images. Estimated yields/oil quantities must be flagged estimated and owner-approved.
- Keep allergy/diet hard gates and fail-closed review behavior.
- Do not recommend condiments, premixes or sides as complete meals.
- Do not publish or tag Kulfi variants until #17 quantities/yield are approved.
- No installs or new dependencies are planned.

## 2. Pre-implementation gate

| Gate | Required evidence before coding |
|---|---|
| G1 — Decisions | Owner records approval/decline for each D-01..D-24; unresolved items remain out of scope |
| G2 — Baseline | Re-record `git status`, branch and HEAD; confirm same 19 modified files and 2 untracked tests; do not revert existing changes |
| G3 — Ingredient list | Final required/optional list; baking-soda alias correction approved; composite allergen policy approved |
| G4 — Nutrition sources | FDC IDs/release date, labels, and state/basis captured for new ingredients; unavailable list confirmed; IFCT permission status confirmed |
| G5 — Measurement evidence | Approved densities/cup capacities/piece masses; unresolved conversions explicitly accepted |
| G6 — Yields | Approved yield estimates for 37 ready recipes; #17 remains held or has approved quantities/yield |
| G7 — Roles | `mealRole` classification approved for condiments/premixes/sides/desserts |
| G8 — Images | Image plan approved; no new assets generated before recipe data is final |

## 3. Work breakdown after approval

### Phase 1 — Data foundations (ingredients, aliases, allergens, evidence)

1. Update `src/lib/data/ingredients.ts`:
   - Add approved records from `STAGE_C_CANONICAL_INGREDIENT_REGISTER.md` (53 required + approved optional; do not add declined optionals).
   - Apply D-02: remove `eno` and `fruit salt` from `baking-soda`; add `fruit-salt` aliases `fruit salt`, `eno`, `eno fruit salt`.
   - Add aliases exactly as approved; keep existing `moong`/`green gram`, `grated coconut`, `matki` ownership unchanged; never add `lotus seeds` to `makhana`.
   - Add only sourced density/piece-mass/edible-portion evidence approved under D-16; keep missing evidence absent so resolver returns unresolved.
   - Nutrition fields for new ingredients only where D-09 source is verified; otherwise leave composition unavailable/null as schema allows (check existing Ingredient interface; do not invent placeholder values).
2. Update `src/lib/food/allergens.ts` mappings for all new IDs; composites fail closed where approved (hing wheat; goda masala potential sesame/mustard/coconut; chocolate milk/soy/tree nut; baking powder label check).
3. Update `src/lib/food/measurement-evidence.ts` or currently approved evidence location only if a sourced conversion is approved; do not create a second resolver.
4. Do not alter existing recipe IDs, existing ingredient IDs or existing nutrition values.
5. Tests: alias uniqueness, canonical resolution, allergen mapping, resolver behavior for known/unknown/estimated evidence, baking-soda/fruit-salt regression.

### Phase 2 — Minimal schema and type changes

1. `src/lib/types/index.ts`:
   - `Recipe.servings: number` (existing records remain 2).
   - Add optional `yield?: { amount: number; unit: "servings" | "pieces" | "ml" | "g"; label?: string }`.
   - Add optional `mealRole` union as defined in `STAGE_C_RECOMMENDATION_INTEGRATION_PLAN.md`.
   - Add no extra nutrient fields unless D-18 is separately approved.
2. `src/lib/data/schemas.ts`:
   - `servings: z.number().int().min(1)` (replaces literal 2).
   - Add optional `yield` and `mealRole` validation.
   - Keep equipment enum unchanged; map air-fryer recipes to existing methods unless D-19 changes.
3. Keep existing recipe files untouched except new recipe files/list registration; no bulk edits to existing records.

### Phase 3 — Recipe data import

1. Add the 37 ready recipes only, with stable IDs listed in `STAGE_C_APPROVAL_REGISTER.md`; do not add #26/#34 duplicates; do not add #17 variants until approved.
2. For each recipe:
   - Use canonical IDs only; no free-text ingredient IDs.
   - Mark optional ingredients per approved register; add explicit substitution rules only for source-allowed alternatives with `substitutionAllowed` safety review.
   - Apply all Section 3 corrections: corrected names, fermentation/sprouting/storage safety, missing oil estimates flagged estimated, no unverified health claims, no sugar-free/zero-sugar claims, no probiotic/digestion claims.
   - Set `category`, `mealRole`, `servings`, and `yield` from the approved registers; use estimated labels/notes where appropriate.
   - Do not set `high-protein`/`high-fibre` tags until calculated availability is verified; `high-protein` only if ≥15 g/serving calculated.
   - Keep dessert/snack roles; no low-calorie claims.
   - Steps must use quantities consistent with ingredient lines; if a source step lacks quantity, use the approved estimate everywhere.
3. Confirm recipe count: existing 173 + 37 = 210; no Kulfi records.
4. Tests: recipe schema validates all existing + new; unique IDs; no missing ingredient IDs; allergen/diet policy exclusions; role/yield values; no banned claim strings; high-protein tag audit.

### Phase 4 — Engine and UI integration

1. `src/lib/engine/units.ts`:
   - Add baseline-servings parameter to `servingFactor`, `scaledQuantity`, `formatQuantity`, `resolveGrams`, `quantityForGrams`, `scaleForServings`, `scaleStepTextForRecipe`; default to 2 so existing callers/tests keep current behavior.
   - Pass `recipe.servings` from callers so baseline is honored.
   - Preserve non-scalable cap relative to baseline and existing rounding rules.
   - Add yield formatting helper if needed; do not fork nutrition math.
2. `src/lib/engine/nutrition.ts`:
   - Pass recipe baseline servings through `computeNutritionBreakdown`/`computeNutrition`/`computeCostBreakdown`/`computeCostPerServing`/`computeCookedMealTotals`.
   - Preserve availability/partial-data contract; unavailable stays unavailable.
3. `src/lib/engine/match.ts`:
   - Add `mealRole` exclusion in `matchRecipes()` before scoring; preserve allergy/diet gate order.
   - Keep high-protein ranking availability-based.
4. `src/lib/household/grocery.ts`, `planner.ts`, `sync.ts`:
   - Pass recipe baseline servings where quantities are scaled; keep batches behavior.
   - Filter planner main pools to complete-meal roles.
5. UI callers:
   - `MealDetailScreen`, `CookingMode`, `GroceryScreen`, `MealPlannerScreen`, `ThaliBuilderScreen`, `HomeScreen`, `DiscoverScreen`, `RecipeCard`, `RecipeStory`, `StepInstruction`, `MissingIngredientList`, `ThaliHero`, `SafeArea`, `AskRuchi`, cookbook print, assistant/notifications contexts: pass `recipe.servings` baseline; display `yield.label` where provided; keep target people selector 1/2/3/4/6.
   - Do not edit unrelated screens/auth/branding/navigation.
6. Tests: existing recipe at 2 servings exactly unchanged (quantities, grams, nutrition, cost, step text); new recipes at 1/2/3/4/6; piece/batch/ml/g display; grocery/planner scaling; role filtering; allergy/diet gates; high-protein gating.

### Phase 5 — Images

1. Generate only the 37 approved new images (5 Kulfi held) with prompts from `STAGE_C_IMAGE_SPECIFICATIONS.md`; use exact dish/variant and avoid listed wrong substitutes.
2. Convert/resize to 1184×880 WebP, store under `public/food/<id>.webp`; keep existing 173 images untouched.
3. Register manifest entries with alt text, focal point, provenance, verification state; update food-images via existing derivation only.
4. Verify decode/dimensions/manifest coverage; mark `verified` only after review; do not claim assets exist before they do.
5. Tests/checks: image dimension/format/manifest consistency; no missing recipe image files; provenance string present.

### Phase 6 — Verification and handoff

- Run typecheck: `npx tsc --noEmit`.
- Run focused tests for changed logic: schema/ingredients/aliases/allergens/measurement/units/nutrition/recommendation/planner/grocery/image manifest.
- Run existing full suite only if the owner or project instructions ask, or if changed shared logic risks broad regression; at minimum verify earlier baseline tests still pass.
- Run production build if the changed UI/import surface requires it; report actual results.
- Check `git status`/`git diff --stat` to confirm only approved files changed; preserve pre-existing modifications/untracked tests.
- No commit/push/deploy unless separately requested.

## 4. Expected file-change map

| File/area | Expected change |
|---|---|
| `src/lib/data/ingredients.ts` | Approved additions, alias fix, evidence/nutrition data |
| `src/lib/food/allergens.ts` | New allergen mappings/composites |
| `src/lib/food/measurement-evidence.ts` | Only sourced approved evidence additions (if needed) |
| `src/lib/types/index.ts` | Numeric servings, optional yield, optional mealRole |
| `src/lib/data/schemas.ts` | Validation for above |
| Recipe data files | New 37 recipes; no edits to existing recipes |
| `src/lib/engine/units.ts` | Baseline servings support; yield formatting |
| `src/lib/engine/nutrition.ts` | Pass baseline; keep availability contract |
| `src/lib/engine/match.ts` | Role exclusion; keep gates/ranking |
| `src/lib/engine/search.ts` | Only if role label/alias handling needs update |
| `src/lib/data/taxonomy.ts` | Only if role labels needed; no new category enum |
| `src/lib/household/grocery.ts`, `planner.ts`, `sync.ts` | Baseline scaling; role-filtered planner pools |
| Recipe/cooking/planner/thali/grocery screens | Baseline/yield display and role filtering |
| `src/lib/data/image-manifest.ts`, `public/food/*.webp` | 37 new images only |
| Tests | Focused tests for changed logic; preserve pre-existing tests |
| `recipe-import/STAGE_C_*.md` | Already created; no source effect |

## 5. Risk register and rollback

| Risk | Mitigation | Rollback |
|---|---|---|
| Existing quantities/nutrition drift from baseline change | Default baseline 2; golden tests on existing recipes | Revert units/nutrition signature changes; existing data unchanged |
| Alias collision or wrong ENO mapping | Remove baking-soda aliases first; uniqueness test; parse/search tests | Revert alias change only; `fruit-salt` record can remain unused |
| Allergy misclassification | Explicit mapping + fail-closed composites + allergy gate tests | Remove/flag offending ingredient; recipe excluded fail-closed |
| Partial nutrition shown as complete | Keep availability contract; source metadata; unresolved stays null | Mark value unavailable |
| Condiment shown as meal | Central `mealRole` check + planner/Thali filters + tests | Filter additional surfaces; no data duplication |
| Images wrong/misleading | Specs + prompt review + provenance; no claims of physical cooking | Remove manifest/asset and regenerate; keep text-led fallback |
| Scope creep | Gate approvals and file-change map; no unrelated work | Stop and revert unapproved files only (preserve baseline changes) |

## 6. Definition of done

- D-01..D-24 approved decisions are implemented exactly; declined items remain out.
- 210 recipes (173 + 37) validate; #17 variants remain unpublished; #26/#34 not duplicated.
- All new ingredient records/aliases/allergens/evidence match the approved registers.
- Existing recipes remain behaviorally unchanged at 2 servings.
- Condiments/premixes/sides are excluded from complete-meal recommendations/planner; allergy/diet gates remain.
- New nutrition totals are available only where evidence allows; no fabricated values/claims.
- 37 new images exist only if generated and verified; held Kulfi images absent; existing images untouched.
- Checks run and reported honestly; no commit/push/deploy/install/env/migration unless separately authorized.

**STOP: Stage C ends here. Do not implement any phase until the project owner explicitly approves.**
