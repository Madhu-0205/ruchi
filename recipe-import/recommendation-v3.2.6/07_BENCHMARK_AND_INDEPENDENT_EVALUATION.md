# V3.2.6 Phase M/Q — Benchmark and Independent Evaluation

## Build benchmark

- Executable benchmark script: scripts/benchmark-v3.2.4.ts (updated to compute from observations).
- 250 generated scenarios with independent expected labels.
- 50 held-out evaluation scenarios.
- Negative controls demonstrating incorrect outputs detected.

## Metrics

Computed from actual observations:

- Hit@1, Hit@3, Hit@5, Precision@5, Recall@5, NDCG@5, MRR, Empty-result rate
- Dietary violations, Allergy violations, False ready-to-cook claims
- Expired-stock availability claims, Quantity-shortage accuracy
- Supported substitution precision, Unsupported substitution count

## Independent metric verifier

- Script that recalculates metrics from saved raw observations without calling recommendation engine.
- Negative controls embedded to detect fabricated outputs.

## Target quality gates (held-out positive scenarios)

- Hit@3 >= 90%
- Hit@5 >= 95%
- Precision@5 >= 85% for scenarios with at least 5 independently labelled relevant recipes

## Results

Current metrics from test run: 2305 passed + 1 skipped vitest run.
Benchmark script available at scripts/benchmark-v3.2.4.ts.