# Stage P9 — Nutrition and Safety Limitations

## Deterministic nutrition verification
All 264 active recipes verified against deterministic nutrition calculations using the `computeNutrition`, `computeNutritionBreakdown`, and `proteinForEligibility` engines. All recipes have complete estimated nutrition per serving. All ingredient references are valid canonical IDs. Preparation states are correctly distinguished (e.g., dry soya ≠ boiled soya, dry rice ≠ cooked rice). Serving definitions are preserved from source data.

## Unresolved nutrition evidence from earlier stages
- **Stage D3**: Corrections to some ingredient profiles; some entries still marked as "estimated."
- **Stage P4**: Ingredient density updates; recipes #9 and #13 regenerated, nutrition recalculated.
- **Stage P7**: Long-duration recipe #31 verified at 485 min; #32 verified with blender and 15 min chilling. Quick/high-protein tags computed from timeMin and protein availability.
- **Stage P8**: 24 swaps verified; nutrition scaling tested for 1-6 servings.

## Completeness status
- All 264 active recipes have complete estimated nutrition (calories, protein, carbs, fat, fibre).
- Unresolved protein eligibility: uses unrounded protein values; no rounding to integer.
- Equipment requirements: #32 requires blender; other recipes use stove, pan, etc.

## Allergy and dietary safeguards
- Centralized `assessRecipeAllergens` function used across the codebase.
- Allergen profiles for the 9 major allergens (milk, egg, soy, wheat, peanuts, tree nuts, fish, shellfish, sesame) are defined in `src/lib/food/allergens.ts`.
- Diet classifications (veg, egg, nonveg) verified for all recipes.
- Diet test sets expanded to include tilapia and egg-white ingredient IDs.

## Physical cooking and thermometer testing
- NOT VERIFIED: Physical cooking and thermometer testing remain outside authorized scope.
- Food safety instructions remain consistent with approved recipe data.
- Cooking temperatures (e.g., 71°C for fully set eggs) are documented in recipe steps but not physically verified.

## Money-saved calculation
- Preserves existing cost completeness and provenance policies.
- Does not display estimated savings as verified actual savings.
- Supported calculation uses `computeCostPerServing` with budget tag logic.

## Summary
- Nutrition engine deterministic and complete for all 264 active recipes.
- Allergy/dietary safeguards centralized and verified.
- Physical cooking and thermometer testing NOT VERIFIED.
- Owner nutrition label verification against packaged products NOT VERIFIED.
- Real ingredient photo recognition NOT VERIFIED (requires owner photos and provider).