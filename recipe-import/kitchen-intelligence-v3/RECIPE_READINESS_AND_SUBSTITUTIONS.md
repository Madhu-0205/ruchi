# RECIPE READINESS AND SUBSTITUTIONS — KITCHEN INTELLIGENCE V3

## Automatic Ingredient Check

Every recipe click opens MealDetailScreen which calls `evaluateIngredientReadiness()` automatically.
No manual ingredient check required.

## Readiness Model

`evaluateIngredientReadiness(input)` in `src/lib/cooking/readiness.ts`:
- Compares recipe ingredients against `inventoryIds` (legacy + pantry)
- Separates: available, replaced, unknown, missing, pantry, optional
- `readyForCooking = unknownCount === 0 && missingCount === 0`
- Updates on serving change, inventory change, replacement selection

## Substitution System

`buildReplacementOptions()`:
1. Searches recipe's own `substitutions` array
2. Validates replacement identity (exists in catalog)
3. Validates diet (no meat for vegetarian)
4. Validates allergy preferences (allergen safety)
5. Checks kitchen availability (in_kitchen → pantry_assumed → not_recorded)
6. Authored quantity scaled by servings
7. Priority ordering by availability

`sanitizeReplacements()`:
- Keeps only valid, allowed replacements
- Removes stale entries when recipe/prefs change

## Selected Replacement Updates

`buildCookingPlan()` produces ActiveCookingPlan with:
- `lines`: effective ingredient list (replacement name + quantity)
- `swaps`: swap details with authored message
- `nutritionOptions`: substitutions + quantities for nutrition calc
- `adaptInstructionForPlan()`: replaces original ingredient names in steps

## Start Cooking Decision

`decideStartAction()`:
1. Allergy review needed → inline review
2. Diet/allergy conflict → blocked, offer alternatives
3. Unknown/missing ingredients → review ingredients
4. All clear → cook

## Files
- src/lib/cooking/readiness.ts: evaluateIngredientReadiness, buildReplacementOptions, sanitizeReplacements, buildCookingPlan, decideStartAction, adaptInstructionForPlan
- src/components/screens/MealDetailScreen.tsx: recipe detail UI
- src/lib/food/recommendation-policy.ts: evaluateRecipe, recipeSafety, substitutionAllowed
- src/lib/food/allergens.ts: allergenLabel, allergyPreferenceState
