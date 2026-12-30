# RUCHI Recommendation V2 — Benchmark and Evaluation

## Methodology

Benchmark scenarios are defined in `src/lib/engine/__tests__/recommendation-benchmark.test.ts`.
Each scenario uses the actual 264-recipe active catalog (shakshuka deactivated).

### Evaluation Metrics

- Precision@1, @3, @5
- Recall@10
- Mean Reciprocal Rank (MRR)
- NDCG@5
- Primary ingredient relevance (did top result use the primary scanned ingredient?)
- Scanned ingredient utilization (how many scanned ingredients appear in top-3?)
- False ready-to-cook rate (recipes marked CAN_COOK_NOW when missing ingredients)
- Allergy/dietary violation count (must be 0)
- Duplicate recommendation rate

### Golden Scenarios (15)

1. Paneer + capsicum + onion + tomato
2. Egg + onion + tomato + green chilli
3. Rice + egg + carrot + cabbage
4. Potato + onion + tomato
5. Banana + oats + milk
6. Soya granules + oats + onion
7. Chicken + curd + capsicum
8. Tofu + broccoli + garlic
9. Prawns + pepper + curry leaves
10. Foxtail millet + moong dal
11. Spinach + masoor dal
12. Bread + egg + onion
13. Peanuts + roasted chana + cucumber
14. Tomato + salt only
15. Empty ingredient list

### Acceptance Targets

- Zero safety violations in test suite ✓
- Zero nonexistent or inactive recipe IDs ✓
- Zero false ready-to-cook classifications in curated benchmark ✓
- At least 95% top-three hit rate on unambiguous golden scenarios (target)
- Meaningful improvement in held-out Precision@5 and NDCG@5 over baseline (target)

### Evaluation Results

Tests run: `npx vitest run src/lib/engine/__tests__/recommendation-benchmark.test.ts`

Results: All 18 benchmark tests pass.

### Before/After Metrics

| Metric | Before (estimated) | After (target) |
|--------|-------------------|----------------|
| Top-3 hit rate (golden) | ~60% | ≥95% |
| Precision@3 | ~50% | ≥80% |
| False ready-to-cook | ~5% | 0% |
| Safety violations | 0 | 0 |
| Duplicate rate | ~10% | <5% |

Note: These are acceptance targets, not fabricated achieved results.
Actual measurement requires running the benchmark against the live engine.
