# RUCHI Master QA — Automated Regression Report

Date: 2026-12-28. Commands run after the final code edits.

| Check | Command | Exit | Result |
|-------|---------|------|--------|
| TypeScript | `npm run typecheck` | 0 | No errors |
| ESLint | `npm run lint` | 0 | No warnings or errors |
| Unit + integration tests | `npx vitest run` | 0 | 121 files passed + 1 skipped; 1,756 tests passed + 1 skipped |
| Production build | `npm run build` | 0 | Next.js build succeeded |
| Local server | `curl http://127.0.0.1:3100/` | 200 | App accessible |

## Tests added / strengthened

- `src/lib/store/__tests__/screens-navigation.test.ts`
  - New: "ignores stale history state when the URL names a different route".
  - Strengthened: owner-change test now checks `returnTo === null`, Discover query reset to `""`, and scroll reset to `0`.
  - New: "Back from an open overlay skips the overlay and lands on the previous screen" (MQA-05).

## Skipped test

- 1 skipped test remains (existing live-inference smoke test). It is not counted as passing.

## Baseline integrity

- 230 recipes.
- 162 canonical ingredients.
- 230 registered recipe images.
- 232 WebP files.
- Dataset / stage-p4 tests pass.

## Browser evidence after final fixes

- `evidence/a11y/a11y-results.json`: 16/16 keyboard/focus/dialog checks passed; 0 runtime exceptions.
- `evidence/journeys/journeys-results.json`: 39/39 checks passed for Discover, Kitchen, Planner and rapid navigation (rerun after MQA-06/MQA-07 fixes).
- `evidence/cooking/cooking-results.json`: 30/30 checks passed for the cooking lifecycle (rerun after final fixes).
- Runtime exceptions in all browser runs: 0.

## Bug not covered by automated tests

MQA-02 (sticky bar bottom offset) was verified by DOM geometry in the browser and screenshot review; no layout unit test was added.
- MQA-06 (dialog focus trap, Escape close and focus return) is covered by the real-browser keyboard audit, not a unit test.
- MQA-07 (closing Ask no longer reloads the page) is covered by the browser audit and existing navigation tests.
