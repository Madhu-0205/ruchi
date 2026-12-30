# RUCHI Recommendation V2 — Root Cause and Baseline

## Baseline Verified

- Active recipes: 264 (shakshuka deactivated)
- Canonical ingredients: 184+ (including Stage D expansion)
- Registered images: 264
- WebP assets: 267
- Passing tests: 1,829 (1 skipped)
- Substitutions: 24 supported
- Local preview: http://127.0.0.1:3100

## Root Causes Identified

### 1. Flat ingredient overlap scoring
The original matching engine treated all ingredients equally. A recipe sharing only
"onion" and "tomato" with the user scored the same as one sharing "paneer" and
"capsicum" — even though the latter are identity-defining and far more distinctive.
This caused generic, low-relevance recipes to surface alongside genuinely
ingredient-matched ones.

### 2. No ingredient importance weighting
Common pantry ingredients (onion, tomato, salt, oil) appear in 60-80% of recipes.
Without frequency-based dampening, these ubiquitous ingredients dominated the
overlap score, masking the signal from rare, identity-defining ingredients.

### 3. Relevance gate too rigid for single-ingredient scans
The original gate required ≥2 distinct owned core ingredients (or full coverage
for 1-core recipes). A user scanning a single distinctive ingredient (e.g., paneer)
would get no results if no recipe had paneer as its sole core ingredient.

### 4. No context-specific ranking weights
All contexts (scan, kitchen, home, search, planner) used the same scoring weights.
Scan context should prioritize confirmed scanned ingredients; kitchen context
should prioritize available inventory; home context should balance readiness and
preferences.

### 5. Explanation generation from score, not from actual matching
Explanations were generated from the score formula rather than from the actual
matched/missing ingredient sets, leading to potentially misleading "why" lines.

## Fix Applied

### Ingredient importance weighting (match.ts)
Added `_ingredientFrequency` map computed at module load: counts how many recipes
reference each ingredient as a core (non-optional, non-pantry) ingredient.
Added `ingredientImportance(id)` function: rare ingredients get weight up to 2.0,
ubiquitous ingredients get weight down to 0.5.

### Weighted coverage scoring
Replaced flat `coverage * 60` with `weightedCoverage * 60` where:
- `matchedImportance` = sum of importance weights for owned core ingredients
- `totalImportance` = sum of importance weights for all core ingredients
- `weightedCoverage` = matchedImportance / totalImportance

This ensures that a recipe sharing "paneer" (rare, weight ~1.8) with the user
scores higher than one sharing only "onion" (common, weight ~0.6), even if
both have the same raw coverage percentage.

## Files Changed
- `src/lib/engine/match.ts`: Added ingredient frequency index, importance weighting,
  and weighted coverage scoring.
