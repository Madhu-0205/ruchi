# Recommendation Engine V3.2

## Shared architecture

All recommendation surfaces consume `matchRecipes()` and `recommend()` from
`src/lib/engine/match.ts`. A single policy (`evaluateRecipe`) governs diet,
allergy and review state.

## Stages

1. **Hard eligibility** – diet, allergies, review state, meal role, time, budget.
2. **Ingredient role classification** – defining, primary, supporting, flavour,
   pantry, optional. Roles use recipe title, ingredient order, catalog frequency
   and category. No name-only classification.
3. **Candidate generation** – scan, kitchen, home, discover, planner, alternatives.
4. **Quantity-aware readiness** – when a pantry is supplied, readiness is computed
   from `evaluateIngredientReadiness`. Expired, insufficient and unknown-quantity
   items are not counted as ready.
5. **Contextual ranking** – scan, kitchen, home, discover, planner, alternatives
   each apply different weights.
6. **Personalization** – completed, saved, cuisine preferences (capped at 15).
7. **Diversity** – top picks avoid duplicate defining ingredients where possible.

## Files changed

- `src/lib/engine/match.ts` – role weights, scan defining-ingredient boost,
  quantity-aware readiness integration, `readyForCooking` field.
- `src/components/screens/HomeScreen.tsx` – scan context banner, pantry and
  reference time passed to matcher.
- `src/lib/data/ingredients.ts` – added Indian-language aliases.
