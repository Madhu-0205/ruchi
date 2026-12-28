# RUCHI — STAGE UX-1.1: Regression Report

Date: 2026-12-26. No reset, stash, clean, commit, push, deploy, dependency install, migration or environment change.

## Commands and actual results (after final edits)

| Check | Command | Exit | Result |
|-------|---------|------|--------|
| TypeScript | `npm run typecheck` | 0 | No errors |
| ESLint | `npm run lint` | 0 | “✔ No ESLint warnings or errors” |
| Full tests | `npx vitest run` | 0 | **121 files passed + 1 skipped; 1,754 tests passed + 1 skipped** |
| Production build | `npm run build` | 0 | Next.js build succeeded |
| Local server | `curl http://127.0.0.1:3100/` | 200 | App accessible |

## Test changes

- Added one regression test in `src/lib/engine/__tests__/cooking-session.test.ts` for `COMPLETION_EXIT_LABEL = "Back to home"`.
- Existing assertions were not weakened.
- Existing skipped test remains the live-inference smoke test.

## Catalog and image integrity

- 230 recipes preserved.
- 162 canonical ingredients preserved.
- 230 registered recipe images preserved.
- 232 WebP files preserved.
- Dataset and stage-p4 tests pass.

## Files changed in UX-1.1

- `src/lib/engine/cooking-session.ts` — added `COMPLETION_EXIT_LABEL`.
- `src/components/screens/CookingMode.tsx` — completion button uses `COMPLETION_EXIT_LABEL`.
- `src/app/error.tsx` — “Back to kitchen” link relabeled “Back to home”.
- `src/lib/engine/__tests__/cooking-session.test.ts` — regression test for the label.
- Five new `STAGE_UX1_1_*.md` reports in `recipe-import/`.

## Local server

The production build is running at `http://127.0.0.1:3100/` (background process started this session).