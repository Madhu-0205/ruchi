# Recommendation Quality — V3.2.1

## Metrics (from V3.1 benchmark suite, post-fix)

| Metric | Value |
|---|---|
| Hit Rate@3 | 1.000 |
| Hit Rate@5 | 1.000 |
| Precision@5 | 0.965 |
| NDCG@5 | 0.937 |
| Scanned ingredient coverage | 1.000 |
| Missing ingredient accuracy | 1.000 |
| Empty result rate | 0.000 |
| Duplicate result rate | 0.000 |
| False ready-to-cook rate | 0.000 |
| Dietary violations | 0 |
| Allergy violations | 0 |
| Stale scan context rate | 0.000 |
| Median ranking time | 0.446 ms |
| p95 ranking time | 0.906 ms |

## Group separation

`recommendationGroups()` now returns 6 clearly labelled groups:

- `readyToCook` — ready to cook now
- `readyAfterCheckingQuantities` — confirm quantities before cooking
- `cookWithReplacement` — cook with an available replacement
- `oneIngredientMissing` — just one ingredient away
- `twoIngredientsMissing` — two ingredients away
- `moreUsingScannedIngredients` — more dishes using scanned ingredients

No recipe appears in more than one group.
No incomplete recipe is presented as “ready to cook”.
No useful dish is hidden solely because it needs a purchase or quantity confirmation.
