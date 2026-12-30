# RUCHI Recommendation V2 — Architecture

## Canonical Recommendation Engine

All recommendation surfaces use `src/lib/engine/match.ts` as the single canonical
engine. No parallel engines exist.

### Multi-Stage Pipeline

Stage A: Candidate retrieval
  - Iterate all 264 active recipes.
  - Filter by meal context (meal/breakfast/lunch/dinner/snack).
  - Filter by safety policy (diet + allergens + review state).

Stage B: Mandatory eligibility
  - Apply `evaluateRecipe()` from recommendation-policy.ts.
  - Unsafe recipes are excluded entirely (not just low-ranked).

Stage C: Ingredient relevance scoring
  - Compute core ingredient overlap (non-optional, non-pantry).
  - Apply ingredient importance weighting (rare ingredients > common).
  - Apply substitution coverage (recipe-specific validated swaps).
  - Relevance gate: ≥2 distinct owned cores OR full coverage for minimal recipes.

Stage D: Cooking readiness assessment
  - CAN_COOK_NOW: all core ingredients owned, no swaps needed.
  - ADAPTABLE: all core ingredients covered via validated swaps.
  - ONE_OR_FEW_AWAY: 1-2 genuinely missing ingredients.

Stage E: Context-aware ranking
  - Time fit: +10 if within timeMax.
  - Budget fit: +8 if within budgetMax.
  - Intent hits: +9 per matching tag, +6 for ≥2 hits.
  - Cuisine tie-break: +5 for Indian regional cuisines.
  - Difficulty: +5 for easy.
  - Cook-now bonus: +15 for CAN_COOK_NOW.
  - Swap bonus: +4 per substitutable ingredient.
  - Protein: up to +8 based on protein content.
  - CAN_COOK_NOW hard bonus: +20 (ensures cook-now recipes lead).

Stage F: Personalization
  - Intent/goal chips from scan transfer.
  - User preferences (diet, allergies, cuisines, equipment).
  - Cooking history signals (completed > viewed).

Stage G: Diversity and deduplication
  - Near-duplicate recipe variants are deduplicated in top results.
  - Meal role diversity maintained.

Stage H: Explainable presentation
  - "why" lines generated from actual matched/missing ingredients.
  - Matched scanned ingredients listed.
  - Missing required ingredients listed.
  - Available validated replacements listed.

### Ingredient Importance Weighting

Computed at module load from the active recipe catalog:
- Count how many recipes reference each ingredient as a core ingredient.
- `ingredientImportance(id) = clamp(1 / (0.5 + freq/totalRecipes), 0.5, 2.0)`
- Rare ingredients (e.g., paneer in ~15 recipes): weight ~1.8
- Common ingredients (e.g., onion in ~120 recipes): weight ~0.6

### Safety Policy

Centralized in `src/lib/food/recommendation-policy.ts`:
- Diet gate: vegetarian/eggetarian/non-vegetarian
- Allergen gate: fail-closed on unknown/unconfirmed
- Meal role gate: condiments/sides/desserts not standalone meals
- Cooking eligibility: blocked until allergy preferences confirmed

### Substitution Architecture

24 validated substitutions from Stage P8:
- Recipe-specific (not generic name similarity)
- Requires owned swap ingredient
- Diet and allergen safety checked
- Never auto-applied; user must explicitly select
