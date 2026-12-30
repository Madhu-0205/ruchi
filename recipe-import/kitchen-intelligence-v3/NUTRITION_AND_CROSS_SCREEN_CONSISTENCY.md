# NUTRITION AND CROSS-SCREEN CONSISTENCY — KITCHEN INTELLIGENCE V3

## Nutrition Calculation

- Uses ActiveCookingPlan (selected replacements, included optionals)
- computeNutrition() from src/lib/engine/nutrition.ts
- Nutrient availability tracked (available/unavailable)
- Never substitutes unknown values with zero
- Never invents missing ingredient composition
- Preserves evidence provenance

## Cross-Screen Consistency

Same recipe + same kitchen + same servings + same substitutions must produce identical calculations across:
- Home (recommendations, why lines)
- Scan results (scan context)
- Discover (search, filters)
- Kitchen (suggested recipes)
- Recipe detail (readiness, nutrition, cost)
- Cooking readiness sheet
- Cooking mode (active plan)
- Grocery list (deficit)
- Meal planner
- Saved recipes
- Recently cooked

All derived from shared pure functions:
- matchRecipes() / recommend() for recommendations
- evaluateIngredientReadiness() for readiness
- buildCookingPlan() for active plan
- computeNutrition() for nutrition
- computeGroceryLine() for grocery

No independent recalculation in UI components.

## Files
- src/lib/engine/nutrition.ts: computeNutrition, computeCostPerServing
- src/lib/cooking/readiness.ts: buildCookingPlan, ActiveCookingPlan
- src/lib/engine/match.ts: matchRecipes, whyThis
- src/lib/household/grocery.ts: computeGroceryLine
