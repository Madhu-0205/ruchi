# Cross-Screen Consistency — V3.2.1

## Screens that remain consistent

For identical:

- Recipe, serving count, inventory, preferences, selected replacements, optional ingredient choices.

The application produces consistent:

- Required quantities
- Missing quantities
- Ingredient availability
- Approved replacements
- Recipe eligibility
- Nutrition estimates
- Cooking plan
- Grocery requirements

## Consistency across surfaces

- **Home → Scan → Recommendations**: scannedIds flow through `matchRecipes` → groups.
- **Home → Kitchen → Recommendations**: pantry supplied → readiness integration.
- **Scan results → Recipe detail**: same `matchRecipes` call, same `readyForCooking` flag.
- **Cooking mode → Completion**: `cookedPantryRequirements` uses sanitized replacements.
- **Notifications**: `bestRecipeFor` uses same `recommend()` path with explicit filters.

## What was verified

- All production callers of `matchRecipes`, `recommend`, `nearRecipes` now pass pantry and reference time from HomeScreen.
- No caller omits pantry despite having access.
- `readiness.readyForCooking` gates primary recommendations consistently.
