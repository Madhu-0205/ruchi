# RUCHI — Phase M0 Implementation Report

**Phase:** M0 — Critical Safety & Food-Data Integrity Remediation
**Branch:** `main` (unchanged) · **HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1` (unchanged)
**Status:** implemented, verified, **not committed** (per instruction)
**Date of record:** 2026-11-27

---

## 1. Scope actually implemented

M0 changed four foundations and nothing else:

1. **Allergy review state cannot be bypassed** by a recommendation caller (M0-A).
2. **Dosakaya is a distinct canonical food** (M0-B).
3. **No universal volume→mass conversion**; one measurement resolver (M0-C).
4. **One ingredient identity resolver** (M0-D), plus nutrition honesty for foods with no composition data (M0-E).

No visual redesign, no new catalogue, no new packages, no schema migration run, no environment,
auth or deployment change, no database write, no B0.8 synchronization change.

---

## 2. Files changed

### 2.1 Production code (15 files)

| File | Change |
|---|---|
| `src/lib/types/index.ts` | `Ingredient` gains optional `density { gramsPerMl, source, confidence }` and `dataStatus: "unavailable"`. |
| `src/lib/data/ingredients.ts` | Shared normalizer is now Unicode-aware (letters, digits **and combining marks**); `cucumber` aliases reduced to genuine cucumber names (`cucumber`, `keera`, `kheera`); new `dosakaya` record (`dataStatus: "unavailable"`, explicit zero placeholders, no density/piece mass); `water` gets the only density in the catalog (SI definition); romanised Telugu variants added for curry leaves and green chilli (pre-existing Telugu script aliases preserved). |
| `src/lib/data/schemas.ts` | Ingredient schema extended with `density` and `dataStatus`. |
| `src/lib/engine/units.ts` | `resolveGrams` no longer contains conversion factors. It maps the recipe unit to a measurement request and **delegates to `resolveMeasurement`**; `explicitGrams` override preserved. |
| `src/lib/food/measurement-resolver.ts` | `createMeasurementCatalog` now carries catalogued densities (`Ingredient.density`) — previously always empty. |
| `src/lib/engine/nutrition.ts` | `computeNutritionBreakdown`, `resolveRecipeLines`, `computeCostBreakdown` treat `dataStatus: "unavailable"` as an **unresolved line with a reason**, never as zero grams. |
| `src/lib/food/nutrition-provenance.ts` | Foods with `dataStatus: "unavailable"` produce **no nutrition records** (previously their placeholder zeros would have become "estimated 0"). |
| `src/lib/food/canonical-food.ts` | Owns identity: added `isValidIngredientId`, `registerAlias`; existing exact/ambiguous/not-found behaviour unchanged. |
| `src/lib/food/identity-map.ts` | Reduced to a **re-export shim** over `canonical-food.ts` (was a second, divergent resolver). Historical names preserved. |
| `src/lib/engine/parse.ts` | Free-text scanning uses the shared normalizer, delegates the match decision to `resolveCanonicalTerm`, uses Unicode word boundaries (Telugu text now matchable), and keeps only deterministic English-plural tolerance. No second alias table. |
| `src/lib/engine/match.ts` | `MatchFilters.allergyStatus` is **required**; `matchRecipes` routes diet + allergens + review state through **one** `evaluateRecipe` call; runtime default `"needs_review"`. |
| `src/lib/engine/search.ts` | Discover/search gate defaults an absent status to `"needs_review"` (fail closed) instead of legacy-confirmed. |
| `src/lib/notifications/opportunities.ts` | New `preferenceStatusOf(signals)` derives the review state from the server preference read; `preferenceSliceFor` is the one slice builders may evaluate; `bestRecipeFor` takes an explicit review state (default `needs_review`); every builder and the engine feed now pass it. |
| `src/components/screens/HomeScreen.tsx` | Forwards `prefs.allergyStatus ?? "needs_review"` in the primary and demo filters. |
| `src/components/screens/KitchenScreen.tsx` | Passes the review state to `recommend`, hides personalised picks while review is pending, and shows an explicit note (pantry and recipe pages remain available). |

### 2.2 Tests updated — contract changes only (19 files)

`dataset.test.ts`, `ai.test.ts`, `core-experience.test.ts`, `match.test.ts`, `match-product-flow.test.ts`,
`match-substitutions.test.ts`, `match-grounding.test.ts`, `units.test.ts`, `nutrition.test.ts`,
`phase1a2-contract.test.ts`, `allergen-policy.test.ts`, `allergy-preferences.test.ts`,
`allergy-confirmation.test.ts`, `catalog-migration.test.ts`, `measurement.test.ts`,
`measurement-evidence.test.ts`, `nutrition-integration.test.ts`, `nutrition-records.test.ts`,
`opportunities.test.ts`.

Every change does one of three things: (a) supply the now-required `allergyStatus`, (b) stop
asserting the removed 5 g/tsp / 15 g/tbsp / 200 g/cup conversions, (c) exempt the new explicitly
unavailable food from catalog-completeness assertions.

### 2.3 Tests added (1 file, 37 tests)

`src/lib/food/__tests__/m0-safety.test.ts` — drives the real call paths: `recommend`,
`nearRecipes`, `chooseForMe`, `filterRecipes`, `searchRecipes`, `browseCatalog`,
`evaluateRecipe`, `evaluateCooking`, `unsafeRecipeReason`, `generateOpportunities`,
`bestRecipeFor`, `resolveGrams`, `resolveMeasurement`, `computeNutritionBreakdown`,
`computeCostBreakdown`, `resolveCanonicalTerm`, `resolveAgainstCatalog`, `parseIngredientText`.

---

## 3. Architecture decisions

1. **One policy, one call site shape.** `MatchFilters.allergyStatus` is required at the type
   level, and the engine still defaults to `needs_review` at runtime. A caller cannot widen
   eligibility by omission, and forgetting the field is a compile error rather than a silent
   safety hole.
2. **One measurement engine.** `resolveGrams` keeps its public shape (callers untouched) but now
   delegates to `resolveMeasurement`. A newly sourced density or piece mass applies everywhere
   without a second implementation drifting.
3. **One identity resolver.** `canonical-food.ts` decides; `identity-map.ts` only re-exports;
   `parse.ts` delegates per token. Alias collisions across the catalog are zero, so ambiguity is
   only reachable through an explicitly supplied catalog (`resolveAgainstCatalog`), which the
   resolver reports honestly.
4. **Uncertainty is data, not zero.** Foods and measurements without evidence are represented as
   `unavailable` / `unresolved` with a human-readable reason, and excluded from totals.

---

## 4. Behaviour changes a user will notice

| Situation | Before | After |
|---|---|---|
| New user (`allergyStatus: needs_review`) opens Kitchen | Personalised dish picks shown | Picks paused with an explanatory note; pantry and recipes still available |
| New user views Home / Discover personalised lists | Already gated | Unchanged gating, now also enforced when a filter omits the status |
| Recipe with oil/spices measured in tsp/tbsp | Nutrition/cost counted them at 5 g/15 g | Those lines are `unresolved`; totals are partial and flagged |
| Water measured in ml/tbsp | Same as any food (5 g/tsp assumption) | Exact 1 g/ml (SI definition) |
| Dosakaya searched/scanned | Resolved to generic cucumber | Resolves to its own record; no nutrition, not asserted allergen-safe |
| Dosakaya in a recipe | Would contribute cucumber nutrition | Contributes nothing and is reported as unresolved |
| Recipe protein/cost-based ranking | Included invented volume masses | Uses only resolved lines |

---

## 5. Deferred work (documented, not implemented)

1. **Sourced density / household-measure dataset.** The catalog now contains exactly one density
   (water). Consequence measured on the real dataset: of 163 recipes, **162 contain at least one
   unresolved line** and only **1** is nutrition-complete. This is the honest state without
   evidence, and it is the single dependency that restores full recipe nutrition. Recommended as
   the first task of the next phase, with the same provenance bar as `measurement-evidence.ts`.
2. **Dosakaya composition data.** No kcal/protein/fibre, no piece mass, no allergen
   classification (it therefore fails closed for allergy users). Needs a sourced reference.
3. **Declared `nutritionPerServing` values** in the recipe dataset were authored under the old
   conversion assumptions and are no longer reproducible for volume recipes. They are not read by
   the UI (only the engine is), so nothing false is displayed, but they should be regenerated
   once densities exist.
4. **Policy-level legacy default.** `allergyPreferenceState` in `allergens.ts` still treats a
   missing `allergyStatus` as confirmed. Every application call site now supplies an explicit
   state and the engine defaults fail closed, but a future direct caller of `evaluateRecipe`
   that omits the field would still be treated as confirmed. A runtime harden there is a small,
   separate change with its own test impact.
5. **No component-render tests** (no React Testing Library in the project). Home and Kitchen were
   verified through the engine/policy calls they make and by code review, not by rendering them.

---

## 6. Git safety

- Branch and HEAD unchanged; **no commit, push, reset, clean, stash or checkout** was performed.
- Pre-existing modified/untracked work (including the eight Phase A audits and all unrelated
  tracked modifications) was left untouched.
- Only the files listed in §2 were written. No audit report from Phase A was overwritten.
