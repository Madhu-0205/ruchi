# V3.2.6 Phase E/F — Recommendation Architecture

## Changes implemented

1. `recommendationGroups()` wired into HomeScreen.tsx — all six groups rendered without duplicates.
2. `inventory.length >= 2` gates removed — single-ingredient kitchens now get recommendations.
3. `substitutionCover()` refactored to use `buildReplacementOptions()` — validates policy, availability, quantity, expiry, form.
4. Defining-ingredient boost in scan mode (existing).
5. Ingredient importance weighting dampens ubiquitous ingredients (existing).

## Group precedence (deterministic, no duplicates)

1. readyToCook — missing=0 && readyForCooking
2. readyAfterCheckingQuantities — missing=0 && !readyForCooking
3. cookWithReplacement — missing>0 && substitutable>=missing
4. oneIngredientMissing — missing=1 && no quantity issues && not fully substitutable
5. twoIngredientsMissing — missing=2 && no quantity issues && not fully substitutable
6. moreUsingScannedIngredients — scannedIds present && matchedScannedIds>0

## Verified

- No duplicate recipe IDs across groups (test: recommendation-groups-v321.test.ts).
- Quantity-short dishes go to readyAfterCheckingQuantities (test).
- Scanned-ingredient group created when scannedIds supplied (test).