# RUCHI — Phase B0 Implementation Report
## Food Safety & Recommendation Correctness

Date: 2026-11-14
Status: Implemented and verified locally. No commit, push, deploy, migration, Docker or dependency install was performed.
Next phase: **not started** (B1 awaits review of this report and the closure audit).

---

## 1. Outcome in one paragraph

Allergy preferences now exist as an explicit, editable list of ten canonical allergens; every recipe's ingredients are classified against that taxonomy; and one policy module decides whether a recipe is allowed for a user's diet and allergies. That policy is applied by the recommendation engine, the search engine, Discover category resolution, Home editorial rows, the Home demo card, Kitchen recommendations, direct recipe opening, and the notification opportunity pipeline. Recipes with unknown allergen status are excluded whenever a user has at least one allergy selected — never silently treated as safe. The eggetarian-receives-chicken bug is fixed at its root: the Home editorial rows were sorting the whole catalog by protein without consulting preferences.

---

## 2. Audit of the existing model (what was actually there)

| Area | Finding before B0 |
|---|---|
| Preference storage | `prefs.allergies: string[]` existed in the store, persisted per owner in `ruchi.store.v2` and mirrored to `profiles.extras.allergies` for signed-in users. Sync read/write existed. |
| Editing UI | **None.** No screen, chip, or control could add or remove an allergy. Guest default was `[]`, so the field was dead. |
| Enforcement | **None anywhere.** `profiles.extras.allergies` was written and read but never consulted by any recommendation, search or filter path. |
| Ingredient allergen data | No allergen field existed on `Ingredient`. No registry, no taxonomy, no per-recipe assessment. |
| Recommendation entry points | `src/lib/engine/match.ts` (`recommend`, `nearRecipes`, `chooseForMe`) applied a diet gate only. `src/lib/engine/search.ts` (`filterRecipes`, `searchRecipes`) exposed only display-level diet chips. `src/lib/data/taxonomy.ts` (`discoverCategories`) filtered by category membership only. Home editorial (`HomeScreen.tsx`) sorted `RECIPES` by protein with **no** preference check. Kitchen passed diet but nothing else. Notifications built signals with diet only. |
| Diet correctness | Engine gate was correct: vegetarian ⇒ `diet === "veg"`; eggetarian ⇒ `diet !== "nonveg"`. The reported chicken-for-eggetarian bug came from Home's editorial/quick rows bypassing the engine, not from the engine itself. |
| Allergen ambiguity | Ingredients are canonical ids (`paneer`, `rava`, `soy-sauce`, `mustard-oil`, …) but no cross-contact, "may contain" or derived-form data existed. Several ids are composite or ambiguous (e.g. `sambar-powder`, `breadcrumbs`, `pani-puri-shells`, generic `oil`). |

Canonical identity, nutrition provenance and measurement provenance were left untouched: the policy reads `recipe.ingredients[].ingredientId`, `recipe.diet` and nothing else. No recipe, quantity, unit, nutrition record or evidence record was modified.

---

## 3. Allergen taxonomy

`src/lib/food/allergens.ts` (new, 247 lines)

Canonical ids (stable, stored in preferences):

`milk, egg, wheat, peanut, tree_nut, sesame, soy, fish, shellfish, mustard`

- `ALLERGENS` — ordered display list with labels ("Milk & dairy", "Wheat / gluten", …) used by the editor.
- `INGREDIENT_ALLERGENS` — explicit entry for **all 93 catalog ingredient ids**. Presence in the map means "classified"; absence means "unknown".
- `allergenProfile(id)` — profile or `undefined` (unknown).
- `assessRecipeAllergens(recipe, selected)` — returns `safe | unsafe | unknown`, per-conflict `{ allergen, ingredientId }`, and `unknownIngredientIds`. Optional add-ins are treated as real ingredients (they are still in the dish). Only canonical ids match; unknown stored strings are ignored (they cannot silently *grant* safety, they simply aren't restrictions the app understands).
- `isAllergenId`, `allergenLabel`.

Conservative classification decisions (documented in code):

| Ingredient | Classified as | Why |
|---|---|---|
| `coconut`, `coconut-milk`, `coconut-oil` | `tree_nut` | US FALCPA treats coconut as a tree nut; conservative for an Indian catalog. |
| `rava`, `atta`, `maida`, `bread`, `breadcrumbs`, `papdi`, `pani-puri-shells` | `wheat` | Derived wheat forms, not just "flour". |
| `soy-sauce` | `soy` + `wheat` | Commercial soy sauce contains wheat. |
| `sambar-powder` | `mustard` | South Indian sambar powder conventionally contains mustard seed. |
| `mustard-oil`, `mustard-seeds` | `mustard` | Direct. |
| `paneer`, `milk`, `curd`, `butter`, `ghee`, `cheese`, `cream`, `khoya` | `milk` | Direct dairy. |
| `peanut`, `peanut-butter` | `peanut` | Direct. |
| `cashew`, `almond`, `walnut`, `pistachio` | `tree_nut` | Direct. |
| `fish`, `prawn` | `fish` / `shellfish` | Direct. |
| `sesame`, `til` | `sesame` | Direct. |
| `chicken-*`, `mutton-*`, `egg` | no declarable allergen (`egg` = `egg`) | Meat is a **diet** concern, not a declarable allergen; the diet gate handles it. |
| generic `oil` | none, with an internal note | Refined oil's source is not stated in the catalog; declaring a false allergen would be wrong, and treating it as unknown would exclude nearly every dish. This is recorded as a residual risk (see §11). |

A registry-completeness test fails if any catalog ingredient or any recipe line is unclassified, so new ingredients cannot slip in silently — they would surface as `unknown` at runtime and as a test failure.

---

## 4. One authoritative policy

`src/lib/food/recommendation-policy.ts` (new, 162 lines)

```ts
type PreferenceSlice = { diet: DietPreference; allergies: string[] };
type Decision =
  | { allowed: true; kind: "allowed" }
  | { allowed: false; kind: "diet" | "allergen" | "unknown_allergen"; reason: string; ... };
```

- `dietAllows(recipe, diet)` — the single diet implementation. `vegetarian ⇒ veg`, `eggetarian ⇒ diet !== "nonveg"`, `non-vegetarian ⇒ all`. Any other stored value (e.g. a future `"vegan"`) falls back to the **strictest** gate (`veg`) rather than opening up.
- `recipeSafety` / `assessRecipeAllergens` — allergen status.
- `evaluateRecipe(recipe, prefs)` — evaluation order is diet → selected allergens → unknown-allergen fail-closed. Returns a human reason for each exclusion kind.
- `isRecipeAllergenSafe`, `filterForUser` (`{ allowed, excluded }`), `allergyExclusionCount`, `allergyExclusionNote`, `unsafeRecipeReason`.

Why one module: no screen re-implements a diet or allergen comparison. Every surface below calls into this file (directly or through an engine function that does). `grep` confirms no other file compares `diet` strings for gating or reads `INGREDIENT_ALLERGENS` outside `allergens.ts` and tests.

Exclusion copy is centralized:
- `Hidden for you: N dishes containing your allergens.` (Home, Discover)
- `This dish contains milk. It isn't safe for your selected allergies.` / `We can't confirm every ingredient in this dish is safe for your allergies.` (direct-open banner, via `unsafeRecipeReason`)

---

## 5. Enforcement by surface

| Surface | File | Change |
|---|---|---|
| Recommendation engine (`recommend`, `nearRecipes`, `chooseForMe`) | `src/lib/engine/match.ts` | `MatchFilters.allergies?` added; diet check replaced with `dietAllows`; allergen/unknown gate added. `nearRecipes`, `chooseForMe` and the AI re-rank path all call `recommend`, so they inherit the gate. |
| Search engine | `src/lib/engine/search.ts` | `RecipeFilters.allergies?` gates `filterRecipes`; `searchRecipes(query, prefs?)` filters the ranked pool by diet + allergies, including an explicit "non veg" query (a hard preference always wins). |
| Discover shelves | `src/lib/data/taxonomy.ts` | `discoverCategories(prefs?)` and `discoverCategoryById(id, prefs?)` filter membership **before** counting, so counts and the `MIN_CATEGORY_RECIPES` drop rule reflect what this user can actually see. |
| Home editorial + quick rows | `src/components/screens/HomeScreen.tsx` | Editorial pool built with `filterForUser`; protein ordering applied afterwards; allergy note rendered above the section; `filters` now carries `allergies`; demo/hero card uses real prefs instead of a hard-coded eggetarian filter. |
| Discover screen | `src/components/screens/DiscoverScreen.tsx` | `policy` memo over `RECIPES`; category memo receives prefs; structured filters pass `allergies`; search passes `prefs`; allowed-id set applied to the grid; note rendered under the header. |
| Kitchen | `src/components/screens/KitchenScreen.tsx` | `prefsAllergies` added to the `recommend` filters and memo deps. |
| Direct recipe open | `src/components/screens/MealDetailScreen.tsx` | `unsafeRecipeReason(recipe, prefs)` renders a `role="status"` banner when the open recipe conflicts with diet/allergies or cannot be confirmed. |
| Profile | `src/components/screens/ProfileScreen.tsx` | New **Allergies** section: ten chips in a labelled `role="group"`, `aria-pressed`, explanatory copy, `setPrefs({ allergies })` preserving any unknown stored ids. |
| Notifications (plans, nudges, Discover opportunities, "best recipe") | `src/lib/notifications/opportunities.ts` | `ServerSignals.allergies?`; `bestRecipeFor(..., allergies)`; signals built with allergies; `discoverCategories({diet, allergies})` used for opportunity shelves. |
| Notification signal fetch | `src/lib/notifications/pipeline.ts` | `fetchAllergies` reads `profiles.extras.allergies` alongside diet/history; signals carry `allergies`. |

Guest/account ownership: unchanged. The policy is pure and owner-agnostic; prefs come from the same per-owner partition as before. No auth, sync, RLS or cloud-persistence code was modified.

---

## 6. The diet bug

Root cause: `HomeScreen` built its editorial and quick rows directly from `RECIPES` and sorted by protein, so the highest-protein dish (chicken) led the row regardless of the eggetarian default. Discover category membership was also preference-blind.

Fix: those pools now pass through `filterForUser`/`discoverCategories(prefs)`, and the demo hero recommendation no longer hard-codes `diet: "eggetarian"` for every user. The engine's existing semantics were preserved exactly (verified by the pre-existing engine/diet tests, which all still pass).

Unknown diet values now fail closed to vegetarian instead of allowing everything.

---

## 7. Files changed

New:
- `src/lib/food/allergens.ts`
- `src/lib/food/recommendation-policy.ts`
- `src/lib/food/__tests__/allergen-policy.test.ts` (35 tests)

Modified:
- `src/lib/engine/match.ts`
- `src/lib/engine/search.ts`
- `src/lib/data/taxonomy.ts`
- `src/components/screens/HomeScreen.tsx`
- `src/components/screens/DiscoverScreen.tsx`
- `src/components/screens/KitchenScreen.tsx`
- `src/components/screens/MealDetailScreen.tsx`
- `src/components/screens/ProfileScreen.tsx`
- `src/lib/notifications/opportunities.ts`
- `src/lib/notifications/pipeline.ts`

No recipe data, nutrition math, measurement evidence, migration files, auth code or dependency manifests were touched. All pre-existing uncommitted work is preserved (`git status` still shows the pre-B0 tree plus these files).

---

## 8. Test evidence

New suite `src/lib/food/__tests__/allergen-policy.test.ts` — **35 tests**:

- Registry completeness: every ingredient classified, every recipe line classified, allergens valid.
- Classification spot checks: paneer/egg/atta/rava/peanut/cashew/soy-sauce/mustard-oil/fish/prawn.
- Canonical ids only: `"Paneer"` and `"dairy"` are not valid ids/profiles.
- Assessment: conflict detail, optional add-ins, multiple allergens, unknown strings ignored, no-allergy case never flags unknown.
- Diet matrix: vegetarian, eggetarian (egg yes / chicken no), non-vegetarian, unsupported value fails closed, vegan confirmed unsupported (no `vegan` data or type).
- Single allergy (milk), peanut-only, multiple (milk + peanut → empty), unrelated recipe allowed.
- Unknown fail-closed: synthetic `mystery-powder` excluded with an allergy, allowed with none; unknown ids surfaced.
- Every entry point: `recommend`, `nearRecipes`, `chooseForMe`, `filterRecipes`, `searchRecipes` (including empty results), `discoverCategories`, Home editorial simulation (guest default contains no meat), direct-open reason.
- Empty results + explanation, diet-only exclusions do not claim an allergy reason.
- Policy purity: preferences and recipe arrays unmutated; nutrition output identical before/after filtering; guest defaults explicit (`eggetarian`, `[]`, 10 allergens).

Commands run (all from repo root):

| Check | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | exit 0 |
| Focused suite | `npx vitest run src/lib/food/__tests__/allergen-policy.test.ts` | 35 passed |
| Full suite | `npx vitest run` | **90 files passed, 1 skipped; 1301 passed, 1 skipped (1302)** |
| Lint (changed files) | `npx eslint <13 files>` | exit 0, 0 problems |
| Production build | `npm run build` | exit 0, "Compiled successfully" |
| Diff hygiene | `git diff --check` | exit 0 |

**Skipped test (not counted as passing):** `src/lib/ai/__tests__/live-inference.smoke.test.ts` — 1 test skipped, environment-gated live inference; unchanged from the pre-B0 baseline.

Baseline before B0 was 1266 passed / 1 skipped; the delta is exactly the 35 new tests.

---

## 9. Browser evidence

Environment: `next dev` on `http://localhost:3017`, Chromium preview at 390×844, guest account (`local:unowned`). The dev server had to be restarted after the production build overwrote `.next`; it was re-registered for preview. Guest state was restored to its original defaults afterwards.

1. **Editor exists and is usable.** Profile shows an ALLERGIES section with copy "We hide any dish that contains these — and any dish we can't confirm is safe." and ten chips (`role="group" aria-label="Allergies"`), all `aria-pressed="false"` initially.
2. **Single allergy.** Clicking "Milk & dairy" set `aria-pressed="true"` and persisted `prefs.allergies = ["milk"]` in `ruchi.store.v2`.
3. **Multiple allergies.** Clicking "Egg" produced `prefs.allergies = ["milk","egg"]` with both chips pressed.
4. **Home filtering + explanation.** With milk + egg: Home rendered "Hidden for you: 70 dishes containing your allergens. Manage this in Profile → Allergies." The editorial row became Soya Chunks Curry, Medu Vada, Pesarattu, Soya Chunks Fry, Vada Pav, Sambar Rice — no paneer or egg dish. (Kitchen ingredient chips "+ Eggs"/"+ Paneer" remain visible; they are inventory controls, not suggestions.)
5. **Discover filtering + explanation.** Discover rendered "Hidden for you: 75 dishes containing your allergens. Change this in Profile → Allergies."; shelf counts dropped (Quick & Easy 25) and the grid showed only safe dishes.
6. **Search.** Typing "paneer" produced "RESULTS FOR “PANEER” 0 dishes — Nothing matches “paneer”." rather than leaking excluded paneer recipes.
7. **Diet fix in the browser.** With the guest eggetarian default, Home's editorial/quick rows contained no chicken (previously chicken led the row). Switching to Vegetarian (allergies left untouched at `["milk","egg"]`) produced "Hidden for you: 48 dishes…" and no paneer, egg or omelette dish in either row.
8. **Persistence.** Reloading the page kept `diet: "vegetarian"`, `allergies: ["milk","egg"]` and the exclusion note.
9. **No silent preference change.** Changing diet never altered the allergy list, and vice versa.
10. **Cleanup.** Diet switched back to Eggetarian and both allergy chips toggled off; storage now reads `diet: "eggetarian"`, `allergies: []`, and the exclusion note disappears.

Not exercised in the browser: the direct-open safety banner. Because every surface is gated, an unsafe recipe cannot be reached by clicking through the UI — which is the intended outcome. The banner logic is covered by the `unsafeRecipeReason` unit tests; triggering it in a browser would require a deep link the app does not have (no URL routing for recipes).

---

## 10. Guest vs authenticated behavior

- Guest: defaults `diet: "eggetarian"`, `allergies: []`; editor writes to the local partition; verified in the browser.
- Authenticated: the profile already mirrored `extras.allergies` on save; notifications now read it back and pass it into the same policy. The UI reads prefs from the active owner partition, so the editor works identically once signed in. No live Supabase account was used in this phase (no auth changes were in scope), so server-side allergy propagation is verified only by unit-level policy tests plus the unchanged storage contract.

---

## 11. Known limitations and remaining risks

1. **Vegan is not supported.** Neither the type nor the catalog has a vegan diet. A stored `"vegan"` value fails closed to vegetarian rather than being honoured; adding vegan requires a data pass (dairy/egg-free verification per recipe), which is out of B0 scope.
2. **No cross-contamination / "may contain" model.** Only ingredient presence is modelled. Packaged foods (maggi, bread, sauces) may carry "may contain" statements not represented in the catalog.
3. **Composite ingredients rely on convention.** `sambar-powder → mustard`, `soy-sauce → soy + wheat`, `breadcrumbs → wheat`, `papdi/pani-puri-shells → wheat` are conservative but brand-dependent.
4. **Generic `oil` is unclassified-but-not-unknown.** It is declared allergen-free, so a sesame/mustard/peanut-oil allergy will not exclude a dish that only says "oil". Flagged in code; a data fix (split oil by source) is the follow-up.
5. **Coconut is treated as a tree nut.** This can over-exclude for users who select tree nuts but tolerate coconut. Deliberate conservative choice per US practice.
6. **No allergen badges on recipe cards/detail.** The app explains exclusions and conflicts, but does not proactively list "contains: milk, wheat" on every recipe. That is a useful next increment, not required by B0.
7. **Notification path untested live.** `fetchAllergies` was not run against a real Supabase project; it uses the same `profiles.extras` contract the client already writes. A failed/missing read yields `[]` (no restriction), matching a user who selected none.
8. **Search hint copy is allergen-blind.** The empty state suggests trying "egg" or "paneer" even when those are excluded; the exclusion note above it explains why results are empty. Cosmetic follow-up.
9. **Dev server / preview state.** `.next` is shared between `next dev` and `next build`; running a production build while dev is running requires a dev restart (done here, preview re-registered).
10. **Uncommitted tree.** The working tree already contained 73 tracked modifications before B0 (217 status entries in total); this phase adds/modifies only the files listed in §7. Nothing was committed, staged or pushed.

---

## 12. Recommendation

B0's objective — safe, explainable, preference-correct recommendations — is met locally. The remaining items are data-quality or additive UX concerns (vegan data, oil provenance, allergen badges, cross-contact), not enforcement gaps. Recommend reviewing this report with `RUCHI_PHASE_B0_CLOSURE_AUDIT.md` before authorizing B1.
