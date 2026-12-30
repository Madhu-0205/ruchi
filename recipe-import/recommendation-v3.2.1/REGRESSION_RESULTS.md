# Regression Results — V3.2.1

## Commands run (final)

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0 |
| `npx vitest run` | 144 files passed + 1 skipped; 2,306 passed, 1 skipped |
| `npm run build` | exit 0 |
| `git diff --check` | exit 0 |

## Tests

- 143 test files passed, 1 skipped (live-inference smoke, environment-gated).
- 2,306 tests passed, 1 skipped.
- 4 new tests added in `recommendation-groups-v321.test.ts`.

## Preserved V3.1 behaviour

- Discover search restoration, browser Back/Forward, recipe serving restoration, recipe scroll restoration.
- Inline allergy review, ingredient replacement selection, selected replacement URL/history persistence.
- Escape overlay dismissal, Stop Cooking confirmation, Keep Cooking functionality.
- Cooking step navigation, replacement-aware cooking instructions.
- Correct tofu deduction instead of original paneer, idempotent pantry deduction.
- Cooking completion history, no deduction on cancelled cooking.
- Discover, search, navigation, shopping, cooking, inventory, grocery, profile, planner, thali, notifications — all unchanged except where noted.
