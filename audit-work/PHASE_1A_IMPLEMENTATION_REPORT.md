# RUCHI — Phase 1A Implementation Report

**Date:** 11 November 2026
**Scope:** Critical nutrition correctness only
**Branch / HEAD:** `main` / `9bb67bd0226d3d258589e26681e07a724ae04eb1`
**Status:** Complete. Phase 1B was not started.

---

## 1. Repository protection

The repository already contained uncommitted user work at the start of Phase 1A:

- Baseline: 125 porcelain entries, 47 tracked modifications, 104 untracked files, 0 staged, 0 stashes.
- No reset, clean, stash, branch checkout, commit, push, migration, deployment, secret change, or dependency install was performed.
- Existing owner-partitioned persistence, authentication boundaries, Gemini recognition, Zustand store, cooking flow, and user files were preserved.
- The only deletion in the worktree remains the pre-existing `audit-work/` deletion set; Phase 1A did not delete source or user files.

The new implementation files are:

- `audit-work/PHASE_1A_IMPLEMENTATION_REPORT.md` (this report)
- `src/lib/engine/__tests__/phase1a-nutrition.test.ts`
- `src/lib/engine/__tests__/nutrition-reference.test.ts`

---

## 2. Root causes confirmed

### A. Count foods silently became one gram

`quantityForGrams()` in `src/lib/engine/units.ts` ended with `return qty` for a `count` line without `avgPieceG`. That made four bread slices 4 g, two cheese slices 2 g, one brinjal 1 g, and so on.

### B. Display and nutrition used different serving rules

`formatQuantity()` applied a non-scalable cap of 1.5× above two servings, but `quantityForGrams()` used a fixed 1× for non-scalable lines. The screen and the calculation could therefore describe different batches.

### C. Optional ingredients were always included

`computeNutrition()` iterated every recipe line. There was no selection input, so skipping an optional ingredient did not change the nutrition figure.

### D. Completion hard-coded one serving

`CookingMode` initialized `servings` to 1, always calculated at 1, and logged `servings: 1` and one-serving nutrition/cost, even when the detail screen showed another portion count.

### E. Snapshots were engine-derived, not independent

All 163 declared values matched `computeNutrition(recipe, 2)`. That proves consistency, not food-composition correctness.

---

## 3. Implementation

### A. Count-to-gram conversion

Files:

- `src/lib/engine/units.ts` — `resolveGrams()`, `quantityForGrams()`, `servingFactor()`
- `src/lib/types/index.ts` — `PieceMass`
- `src/lib/data/ingredients.ts` — verified piece masses
- `src/lib/data/schemas.ts` — piece-mass validation

Behaviour:

- A `count` line resolves through `pieceMass` first, then legacy `avgPieceG`.
- If neither exists, it returns `grams: null` with a reason. There is no 1-gram fallback.
- Nutrition and cost skip unresolved lines and mark the result `complete: false`.
- Explicit user-entered edible grams are supported through `explicitGrams` / `gramOverrides` and override the catalog conversion.
- Ingredient IDs and recipe IDs were preserved.

Verified piece masses added:

| Food | Grams per piece | Source |
|---|---:|---|
| Egg | 50 | USDA FoodData Central, large egg, edible portion |
| Bread | 28 | USDA FoodData Central, commercially prepared bread, one slice |
| Cheese | 28 | USDA FoodData Central, cheddar cheese, one slice |
| Spring onion | 15 | USDA FoodData Central, scallion, medium |

Deliberately unresolved (no reliable piece mass asserted):

- `brinjal`
- `chaat-papdi`
- `pani-puri-shells`
- `drumstick`
- `curry-leaves`

These currently affect **37 recipes**, which are shown as partial estimates rather than exact totals.

### B. Serving scaling

`servingFactor()` is now the single multiplier used by formatting, nutrition and cost:

- Scalable lines: `servings / 2`.
- Non-scalable lines (oil/spices): `1×` at one or two servings, capped at `1.5×` above two.
- Total nutrition grows with the batch; per-serving drift is limited to the documented non-scalable cap.
- Display, `quantityForGrams()`, `scaleForServings()`, nutrition and cost all use the same factor.

This also fixed the old mismatch where four servings could show 1.5× oil but calculate 1× oil.

### C. Optional ingredients

`src/lib/engine/nutrition.ts` now accepts:

```ts
{
  includedOptionalIds?: readonly string[];
  gramOverrides?: Readonly<Record<string, number>>;
  substitutions?: Readonly<Record<string, string>>;
}
```

- Undefined `includedOptionalIds` keeps the existing all-included default.
- An explicit list includes only selected optional lines.
- Missing/required lines are always included.
- Cost and nutrition use the same selection.
- Recipe detail now renders every optional line as an explicit Included/Skipped toggle. The selected list is passed into cooking mode.
- Substitution lookup is supported in the engine without adding a duplicate ingredient line.

### D. Cooking completion

Files:

- `src/components/screens/CookingMode.tsx`
- `src/lib/store/screens.ts`
- `src/lib/engine/nutrition.ts` — `computeCookedMealTotals()`

Behaviour:

- Recipe detail passes `servings` and selected optional ids to cooking mode.
- Direct-to-cook entry falls back to `prefs.defaultServings`.
- Cooking supports 1, 2, 3 and 4 portions.
- Completion logs the selected `servings`, whole-batch protein/calories and whole-batch cost.
- Completion display shows per-serving nutrition from the same breakdown.
- The synchronous completion guard and existing session-token idempotency are unchanged.
- Early exit still records nothing; a paused session is preserved only after step 0.

### E. Independent validation

`src/lib/engine/__tests__/nutrition-reference.test.ts` contains hard-coded reference fixtures for egg, bread and paneer, with source, identifier, preparation, edible grams, serving grams, nutrients, tolerance and method. Expected values are not produced by `computeNutrition()`.

Paneer remains explicitly marked as pending IFCT verification; Phase 1A does not claim it is a verified composition source.

---

## 4. Data updates

- **52 recipe nutrition snapshots** were recalculated because bread/cheese/spring-onion masses changed or an unresolved count line was removed from the total.
- **37 recipes** are now flagged as partial estimates because they contain one of the five unresolved count foods.
- Two derived tags were corrected:
  - `vada-pav` now carries `high-protein` (20 g protein after the bread correction).
  - `cheese-maggi` no longer carries `budget` (₹47 per serving, above the ₹35 threshold).
- No recipe quantities, IDs, steps or user-created data were rewritten.

---

## 5. Verification

All commands were run in the repository with exit status captured directly.

| Check | Command | Result |
|---|---|---|
| Full unit/integration suite | `npx vitest run` | **exit 0** — 75 passed / 1 skipped files; 953 passed / 1 skipped tests |
| TypeScript | `npx tsc --noEmit` | **exit 0** |
| ESLint | `npx eslint src` | **exit 0** |
| Store shape | `npm run verify:store` | **exit 0** — 66 state members, 201 consumers; no drift |
| Production build | `npm run build` | **exit 0** — compiled, type-checked, 9/9 static pages generated |
| Phase 1A test file after final test edit | `npx vitest run src/lib/engine/__tests__/phase1a-nutrition.test.ts` | **exit 0** — 14 tests |

The one skipped test is the existing `live-inference.smoke.test.ts`, which requires a live provider and was already skipped.

`git diff --check` is clean for every Phase 1A file. The repository-wide check still reports a pre-existing trailing-whitespace line at `src/lib/store/index.ts:396`; that file was already modified by the user before Phase 1A and was not edited by this work.

---

## 6. Changed Phase 1A files

Tracked source changes:

- `src/lib/types/index.ts`
- `src/lib/engine/units.ts`
- `src/lib/engine/nutrition.ts`
- `src/lib/data/ingredients.ts`
- `src/lib/data/schemas.ts`
- `src/lib/data/recipes-b.ts` through `recipes-j.ts` (nutrition snapshots; two tag corrections)
- `src/components/RecipeCard.tsx`
- `src/components/screens/DiscoverScreen.tsx`
- `src/components/screens/HomeScreen.tsx`
- `src/components/screens/KitchenScreen.tsx`
- `src/components/screens/MealDetailScreen.tsx`
- `src/components/screens/CookingMode.tsx`
- `src/lib/store/screens.ts`
- `src/lib/engine/__tests__/units.test.ts`

New tests:

- `src/lib/engine/__tests__/phase1a-nutrition.test.ts`
- `src/lib/engine/__tests__/nutrition-reference.test.ts`

`src/lib/store/index.ts` and `src/components/screens/ProfileScreen.tsx` remain modified from the pre-existing user work; Phase 1A did not alter their persistence or account logic.

---

## 7. Remaining limitations / Phase 1B inputs

1. **Five count foods remain unresolved.** Brinjal, chaat papdi, pani-puri shells, drumstick and curry leaves have no defensible piece mass yet. Their 37 recipes show a partial estimate; no exact total is claimed.
2. **Representative reference fixtures are arithmetic/source checks, not a full composition audit.** Egg and bread use USDA values; paneer is explicitly pending IFCT verification. Phase 1B must establish source-level provenance, raw/cooked state and edible portions for the whole catalog.
3. **Direct-to-cook defaults to all optional ingredients.** The detail screen exposes per-item optional toggles and carries them into cooking. A direct “Cook this” from a card has no selection step, so it uses the visible all-included default. If per-item selection during direct cooking is required, it should be an explicit Phase 1B/UX change.
4. **No browser interaction test was run.** The production build passed and the calculations are covered by tests; the new optional toggles and portion selector were not visually exercised in a browser during this phase.
5. **Stored recipe snapshots remain engine-consistent.** They are now correct under the new conversion rules, but consistency is not independent proof of food composition. That remains a data-foundation problem, not an arithmetic problem.
6. **No database, migration or account-data change was made.** The existing server/runtime checks were not run because Phase 1A did not alter them.

---

## 8. Stop condition

Phase 1A is complete and reviewable. Do not begin Phase 1B without explicit approval.
