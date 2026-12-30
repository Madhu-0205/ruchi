# V3.2.6 Phase K — Personalization and Ranking

## Personalization signals used

- Completed recipe IDs (cooking history)
- Saved recipe IDs
- Preferred cuisines
- Current meal period (via mealContext)

## Ranking features

- Defining scanned ingredient coverage
- Primary scanned ingredient coverage
- Total relevant scanned ingredient usage
- Weighted core ingredient coverage (ingredient importance)
- Missing defining ingredient penalty
- Number of missing ingredients
- Quantity sufficiency
- Approved replacement feasibility
- Existing kitchen availability
- Meal type, time preference, user preferences
- Cooking history, saved dishes, recent repetition penalty

## Safety

- Personalization is additive, capped at 15 points.
- Never overrides scan relevance or safety.
- Allergy/diet conflicts never promoted.