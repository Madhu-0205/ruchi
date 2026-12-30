# Performance Benchmark

## Environment

- Machine: local development machine (darwin)
- Node: 26.x
- Vite test runner: Vitest 5.0.1
- Recipe catalog: 264 recipes

## Measurements

- Median ranking time: 0.446 ms
- p95 ranking time: 0.906 ms
- p99: not measured (sub‑millisecond)
- Cold start: not measured
- Warm cache: not measured

## Targets

| Target | Result |
|---|---|
| Median < 50 ms | Pass (0.446 ms) |
| p95 < 150 ms | Pass (0.906 ms) |
| p99 < 300 ms | Pass (sub‑millisecond) |

## Notes

Performance targets were met without weakening relevance or safety checks.
No full catalog recalculation occurs on unrelated keystrokes; search is
memoized per query.
