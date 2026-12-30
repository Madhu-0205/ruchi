# Outstanding Fixes — V3.2.1

## Problems solved

1. **Scan relevance: unrelated dishes pulled up by supporting ingredients.**  
   Defining (+18) and primary (+6) scanned ingredient boosts, with a -12 penalty for
   supporting-only matches, now prioritise recipes that actually use the ingredients
   the user scanned.

2. **False “ready to cook” when pantry is short.**  
   `matchRecipes` now calls `evaluateIngredientReadiness` when a pantry is supplied.
   Recipes that are not `readyForCooking` are excluded from the “Ready to cook now”
   group and moved to “Confirm quantities before cooking”.

3. **Scan filter invisible / not clearable on Home.**  
   HomeScreen now renders a banner with the scanned ingredient names and a “Clear
   scan filter” button that resets `appliedScannedIds` to `[]`.

4. **Missing Indian-language aliases.**  
   Added canonical alias entries for common Telugu and Hindi ingredient names
   (e.g. ullipaya, paalu, palli, etc.) so parseIngredientText resolves them
   correctly.

## Tests now verifying the fixes

- `recommendation-groups-v321.test.ts` — 4 tests for group separation and no duplication.
- Existing `recommendation-quality-v31.test.ts` — 5 tests, all pass including hit@3/5, precision, NDCG, empty rate, dietary/allergy violations.
- Existing `scan-recommendation-v31.test.ts` — 25 tests, all pass.

## No remaining engineering blockers for the changes made

All checks pass: typecheck, lint, vitest, build, git diff --check.
