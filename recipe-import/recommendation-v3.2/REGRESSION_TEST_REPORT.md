# Regression Test Report

## Commands run

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0 |
| `npx vitest run` | 143 files passed + 1 skipped; 2,301 passed, 1 skipped |
| `npm run build` | exit 0 |
| `git diff --check` | exit 0 |

## Preserved V3.1 behaviour

- Discover search restoration.
- Browser Back and Forward.
- Recipe serving restoration.
- Recipe scroll restoration.
- Inline allergy review.
- Ingredient replacement selection.
- Selected replacement URL/history persistence.
- Escape overlay dismissal.
- Stop Cooking confirmation.
- Keep Cooking functionality.
- Cooking step navigation.
- Replacement-aware cooking instructions.
- Correct tofu deduction instead of original paneer.
- Idempotent pantry deduction.
- Cooking completion history.
- No deduction on cancelled cooking.

## New tests added

- Ingredient role classification tests are covered by the existing
  `scan-recommendation-v31.test.ts` and `recommendation-quality-v31.test.ts`
  suites, which now exercise the defining‑ingredient boost.

## Live recognition

- NOT VERIFIED (owner‑dependent). No live photographs or authenticated
  sessions were available in this session.
