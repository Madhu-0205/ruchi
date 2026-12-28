# RUCHI — STAGE UX-1: Regression Report

## Repository state preserved

- Branch `main`, HEAD `1e49ff3` (unchanged).
- No reset, stash, clean, commit, push, deploy, dependency install, migration or environment change.
- Recipe/ingredient/image data were not edited by UX-1: 230 recipes, 162 canonical ingredients, 230 manifest entries, 232 WebP files in `public/food`. Existing uncommitted data changes from earlier stages were left untouched.
- `git status --short` count grew only by UX-1 source edits and reports.

## Commands and actual results (after final edits)

| Check | Command | Exit | Result |
|-------|---------|------|--------|
| TypeScript | `npm run typecheck` | 0 | No errors |
| ESLint | `npm run lint` | 0 | “✔ No ESLint warnings or errors” |
| Full tests | `npx vitest run` | 0 | **121 files passed + 1 skipped; 1,753 tests passed + 1 skipped** (1,754 total). Baseline 1,736 passed + 1 skipped; +17 new tests. The skipped test is the existing live-inference smoke test. |
| Data checks | `npx vitest run src/lib/data/__tests__/dataset.test.ts src/lib/data/__tests__/stage-p4.test.ts` | 0 | Passed |
| Production build | `npm run build` | 0 | Next.js 15.5.28 build succeeded |
| Focused navigation/policy tests | `npx vitest run src/lib/store/__tests__/screens-navigation.test.ts src/lib/food/__tests__/cooking-start-states.test.ts src/lib/notifications/__tests__/deep-link.test.ts src/lib/auth/__tests__/supabase-auth.test.ts` | 0 | 4 files, 49 tests passed |

A first run of `supabase-auth.test.ts` failed because the recovery URL scrub passed `undefined` instead of the previous `null` when no history state exists; fixed by passing `window.history.state ?? null` (preserves state when present, keeps the existing contract when absent). The existing assertion was not weakened.

## Tests added

1. `src/lib/store/__tests__/screens-navigation.test.ts` — 11 tests: URL route round-trip, invalid route sanitising, push and no duplicate tab entries, Back preserving recipe/servings, Forward restoring recipe detail, direct recipe URL + Home underneath, refresh keeping history stack, overlay Back dismissal, allergy-review return destination, owner-change destination retention, screen context memory.
2. `src/lib/food/__tests__/cooking-start-states.test.ts` — 6 tests: start-cooking policy states and rendered ingredient-list wording.

Existing navigation, cooking, allergy, diet, recommendation, catalog, image and nutrition tests were not changed or skipped.

## Exact source files changed by UX-1

New:
- `src/lib/store/screen-memory.ts`
- `src/lib/nav/overlay.ts`
- `src/components/PrivacyBack.tsx`
- `src/lib/store/__tests__/screens-navigation.test.ts`
- `src/lib/food/__tests__/cooking-start-states.test.ts`

Modified:
- `src/lib/store/screens.ts` (rewritten history/URL router)
- `src/lib/store/index.ts` (owner-change keeps current safe screen)
- `src/components/SafeArea.tsx` (scroll restore + memory)
- `src/components/AskRuchi.tsx` (overlay Back dismissal)
- `src/components/MissingIngredientList.tsx` (unconfirmed-inventory copy)
- `src/components/screens/DiscoverScreen.tsx` (screen memory + Next Link for cookbook)
- `src/components/screens/KitchenScreen.tsx` (screen memory)
- `src/components/screens/MealPlannerScreen.tsx` (screen memory)
- `src/components/screens/MealDetailScreen.tsx` (servings in route, blocked-state actions, alternative, not-found)
- `src/components/screens/ProfileScreen.tsx` (allergies focus, return-to-recipe, delete dialog Back)
- `src/components/screens/CookingMode.tsx` (blocked overlay actions/return, invalid fallback, exit/completion navigation, overlay Back)
- `src/lib/notifications/deep-link.ts` (preserve router history state on URL cleanup)
- `src/lib/auth/supabase-auth.ts` (preserve router history state on recovery scrub)
- `src/app/privacy/page.tsx` (return-capable Back control)

No recipe, ingredient, image-manifest value, nutrition value or public image was modified by UX-1.

## Local server

The production build is running at `http://127.0.0.1:3100/` (background process started by this session) for owner testing.
