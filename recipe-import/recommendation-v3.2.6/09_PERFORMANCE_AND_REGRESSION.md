# V3.2.6 Phase P/Q — Performance and Regression

## Performance

- Median ranking: not independently measured in this phase.
- Performance measurement script: to be added.
- Memoization: `useMemo` used in HomeScreen for matchFilters, recommendations, groups.
- Ingredient frequency index computed once at module load.

## Regression tests

- recommendation-groups-v321.test.ts: 4 tests (groups, quantity-short, scanned, no duplicates).
- recommendation-benchmark-v21.test.ts: 154 tests (golden scenarios).
- Full suite: 2305 passed + 1 skipped.

## Verification commands

- npm run typecheck: exit 0
- npm run lint: exit 0
- npx vitest run: 2305 passed + 1 skipped
- npm run build: exit 0
- git diff --check: exit 0