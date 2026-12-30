# Recommendation Quality Benchmark

## Scenarios

- V3.1 benchmark: 180 held‑out scenarios (pairs of real core ingredients).
- V3.2 additionally uses the same scenario families with quantity‑aware checks.

## Metrics (post‑fix, V3.1 suite)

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

## Performance

- Median ranking time: 0.446 ms
- p95 ranking time: 0.906 ms
- p99: not measured (sub‑millisecond)

## Machine-readable results

See `benchmark-results.json`.
