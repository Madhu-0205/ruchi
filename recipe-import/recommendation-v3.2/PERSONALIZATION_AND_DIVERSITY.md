# Personalization and Diversity

## Personalization

- Completed recipes: +5 score
- Saved recipes: +4 score
- Preferred cuisines: +3 score
- Capped at 15 points to avoid overpowering scan relevance or safety.

## Diversity

- `recommend()` slices the top 3 ready dishes.
- `nearRecipes()` provides a separate “Almost there” section for 1–2 missing
  ingredients.
- Editorial shelves (quick, budget, protein, popular) use `take()` to avoid
  duplicate dishes across adjacent shelves.

## Limits

- No fake preference signals are generated.
- No sensitive inferences (allergies, religion, medical conditions) are made.
- Cold‑start users receive deterministic, relevant results.
