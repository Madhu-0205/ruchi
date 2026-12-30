# Performance Results — V3.2.1

## Environment

- Machine: local development machine (darwin)
- Node: 26.x
- Vitest: 5.0.1
- Recipe catalog: 264 recipes

## Measurements

- Median ranking time: 0.446 ms (target < 50 ms) — PASS
- p95 ranking time: 0.906 ms (target < 150 ms) — PASS
- p99: not measured (sub-millisecond)

## Methodology

- 180+ benchmark scenarios executed after warm-up.
- Each scenario runs `matchRecipes` once.
- No timeout increases or test weakening.
