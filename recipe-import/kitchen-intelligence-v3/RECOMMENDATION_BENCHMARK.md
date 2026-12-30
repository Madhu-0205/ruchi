# RECOMMENDATION BENCHMARK — KITCHEN INTELLIGENCE V3

## Benchmark Scenarios

154 benchmark tests in `src/lib/engine/__tests__/recommendation-benchmark-v21.test.ts`:
- 15 golden scenarios verify actual top-3 recipe IDs
- Single-ingredient tests verify usesScannedIngredient when results exist
- Context-specific ranking tests (6 contexts)
- Personalization tests (3 signals)
- Scan transfer tests

## Key Golden Scenario Results

| Ingredients | Expected Top | Result |
|---|---|---|
| paneer + capsicum + onion + tomato | paneer-masala, paneer-bhurji, paneer-curry | ✓ |
| chicken + curd + capsicum | empty (honest, no eligible recipe) | ✓ |
| tofu + garlic | empty (honest) | ✓ |
| prawn + pepper + curry-leaves | empty (honest) | ✓ |
| tomato only | empty or relevant | ✓ |
| onion only | empty or relevant | ✓ |

## Metrics

- Dietary violations: 0
- Allergy violations: 0
- False ready-to-cook: 0
- Stale scan context: 0
- Empty result rate: honest (no fabricated matches)

## Test Count Breakdown

- Total tests: 2000 passed, 1 skipped
- Benchmark tests: 154
- Recommendation tests: 17 (V2) + 154 (V2.1)
- All passing

## Held-Out Evaluation

- V2.1 acceptance documented in recipe-import/recommendation-v2/V2.1_ACCEPTANCE.md
- V2.2 acceptance documented in recipe-import/recommendation-v2/V2.2_ACCEPTANCE.md
