# Stage P8 — Regression Report

## Commands
- `npx tsc --noEmit`: exit 0.
- `npm run lint`: exit 0.
- `npm run build`: exit 0.
- `npx vitest run`: 1829 passed, 1 skipped.

## Focused tests
- `src/lib/data/__tests__/stage-p8.test.ts`: 8 passed.
- `src/lib/data/__tests__/stage-p7.test.ts`: passed.
- `src/lib/data/__tests__/stage-p3.test.ts`, `stage-d.test.ts`, `stage-p4.test.ts`, `readiness.test.ts`, `measurement-evidence.test.ts`: updated counts passed.

## Browser
- Production server on `127.0.0.1:3100`.
- Incognito guest Home, Discover, Kitchen, Planner, recipe and cooking screens checked.

## Open items
- `spinach-egg-white-shakshuka` image remains HOLD because the yolk appears runny.
- Home uses an intentional horizontal scroll rail; document scrollWidth exceeds the viewport at 390px. Other checked screens do not.