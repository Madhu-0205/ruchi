# RUCHI Master QA — Application Inventory

Date: 2026-12-27. Branch `main`, HEAD `1e49ff3`. Existing owner changes preserved. No commit, push, deploy, reset, stash, clean, install, migration or env change.

## Architecture

- Next.js 16 App Router, React, TypeScript.
- Screen render authority: Zustand `src/lib/store/screens.ts` (`useScreen`), bridged to browser history via `history.state.ruchi` and query URLs (`?screen=&id=&servings=&section=`).
- Screen context memory: `src/lib/store/screen-memory.ts` (Discover, Kitchen, Planner, scroll).
- App data: `src/lib/store/index.ts` (prefs, inventory, history, auth/account) and `src/lib/store/household.ts` (saved recipes, meal plan, grocery lists).
- Overlay Back: `src/lib/nav/overlay.ts` (`useBackClose`).
- Auth: `src/lib/auth/supabase-auth.ts`; optional Clerk shell; guest-first.
- API routes: 11 `route.ts` files under `src/app/api/` (account delete, analyze-ingredients, ask-ruchi, auth identity, notifications, timers).
- Tests: Vitest, 122 files (121 pass + 1 skipped), 1,757 tests (1,756 pass + 1 skipped) after repairs.

## In-app screens (10)

| Screen | Component | Entry points | Guard / note |
|--------|-----------|--------------|--------------|
| Home | `HomeScreen.tsx` | start URL, nav, logo | Guest + signed-in |
| Discover / Cookbook | `DiscoverScreen.tsx` | nav, category links, deep links | Guest + signed-in |
| Kitchen | `KitchenScreen.tsx` | nav, Home add-ingredient | Guest + signed-in |
| Profile | `ProfileScreen.tsx` | nav, allergy review return | Guest + signed-in; allergy focus section |
| Meal detail | `MealDetailScreen.tsx` | recipe cards, direct URL, planner, Home, Cooking exit | Recipe ID required; invalid shows recoverable state |
| Cooking mode | `CookingMode.tsx` | Start cooking, resume | Full-screen; allergy/diet policy gate |
| Scan | `ScanScreen.tsx` | Bottom/Top nav Scan | Image flow; API analyze-ingredients |
| Grocery | `GroceryScreen.tsx` | TopNav, "Add groceries" | Guest + signed-in |
| Meal planner | `MealPlannerScreen.tsx` | TopNav Plan | Guest + signed-in |
| Thali builder | `ThaliBuilderScreen.tsx` | app navigation | Guest + signed-in |

## Public / system routes (4 page files)

`/privacy`, `/cookbook`, `/sso-callback`, plus `error.tsx` / `global-error.tsx` / `not-found.tsx`.

## Interactive control count (source scan)

- `<button>` / `<Button>` occurrences: 207.
- `<input>` occurrences: 42.
- `<Chip>` occurrences: 2.
- `<Link>` / `<a>` occurrences: 4.
- API route files: 11.

All 207 buttons were not individually clicked in a browser. The interaction matrix covers primary controls and all confirmed defect areas.

## Baseline data (verified by dataset/stage tests)

- 230 recipes.
- 162 canonical ingredients.
- 230 registered recipe images.
- 232 WebP files.
