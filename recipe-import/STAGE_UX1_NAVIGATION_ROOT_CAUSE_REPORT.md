# RUCHI — STAGE UX-1: Navigation Root-Cause Report

Date: 2026-12-26. Scope: navigation, Back, Start Cooking, cooking lifecycle, allergy-review return, overlays, screen state.

## Reproduced defects (before any code edit)

The application was running at `http://127.0.0.1:3100/` and was inspected in a fresh Chromium tab (390×844). Store state was read with DOM evaluation.

| # | Defect | Severity | Starting screen | Action | Expected | Actual (before) | Root cause | Files / functions |
|---|--------|----------|-----------------|--------|----------|------------------|------------|-------------------|
| D1 | Browser Back / Forward not supported | Critical | Any in-app screen | Browser Back | Return to previous app screen | `history.length` stayed 1; browser left the app | Screen routing was pure in-memory Zustand state; no `pushState`, URL sync or `popstate` | `src/lib/store/screens.ts` (`useScreen`, `go`, `back`) |
| D2 | Refresh / direct recipe URL lost the recipe | Critical | Recipe detail | Reload page | Same recipe | Home | Route existed only in memory; URL was always `/` | `src/lib/store/screens.ts`, `src/components/SafeArea.tsx` |
| D3 | Back lost recipe data and could return wrong screen | High | Recipe A → Recipe B (or list → recipe → other screen) | Open another recipe, press Back | Recipe A with its data | History stored only screen names; `back()` special-cased only `"meal"` and reused the current `recipeId` | `screens.ts` `history: Screen[]`, `back()` |
| D4 | Discover search and filters lost after opening a recipe | High | Discover, search `paneer` (29 dishes) | Open Paneer Bhurji, press Back | Same 29 results, query `paneer` | Search box cleared, 48 dishes (default chapter) | Discover screen unmounts on navigation; all state was component-local `useState` | `src/components/screens/DiscoverScreen.tsx` |
| D5 | Duplicate history entries and repeated transitions | Medium | Any screen | Tap the active tab again | No change | State pushed the same screen again into the stack | `go()` always pushed `st.screen` | `screens.ts` `go()` |
| D6 | Start Cooking disabled for a new/guest user with no recovery action | Critical | Recipe detail, default prefs (`allergyStatus: "needs_review"`) | Inspect Start Cooking | Enabled for eligible user, or explanation + recovery action | Both Start Cooking buttons disabled; banner had text only; the only fix was a manual trip to Profile | Default preferences are `needs_review`; `evaluateCooking` blocks correctly; recipe detail offered no action and no return path | `MealDetailScreen.tsx`, `recommendation-policy.ts` (policy kept), `defaults.ts` |
| D7 | Allergy-review entry lost the recipe and never returned | High | Recipe detail or blocked Cooking overlay | Tap allergy review, confirm preferences | Return to same recipe with same servings; Start Cooking enabled | Navigated to Profile with no return control; previous entry had no carried servings | `go("profile")` in both screens; no `returnTo` state; MealDetail did not read route servings | `MealDetailScreen.tsx`, `CookingMode.tsx`, `ProfileScreen.tsx`, `screens.ts` |
| D8 | Sign-in reset the screen to Home | High | Profile (or another non-Home screen) | Sign-in completes | Stay on intended screen | `resetScreenToHome()` cleared the screen stack and forced Home | Sign-in path called `resetScreenToHome` | `src/lib/store/index.ts` |
| D9 | Cooking completion pushed Home on top of Cooking | Medium | Completion screen | Tap “Back to kitchen” | Home; Back does not reopen a finished cook | `go("home")` pushed a new entry; Back could re-enter Cooking | `CookingMode.tsx` `onHome` | `CookingMode.tsx` |
| D10 | Direct cooking entry exited to Home | Medium | `?screen=cooking` direct entry | Tap Exit | Recipe detail | Home (no internal previous destination) | `back()` had no recipe fallback | `CookingMode.tsx` `back()`, `screens.ts` |
| D11 | Invalid recipe URL rendered a blank screen then bounced | Medium | `?screen=meal&id=does-not-exist` | Open URL | Clear not-found message with Back/Home | `null` render plus effect calling `back()` | `MealDetailScreen.tsx` early `return null` + auto-back effect; `CookingMode.tsx` `return null` | `MealDetailScreen.tsx`, `CookingMode.tsx` |
| D12 | Browser Back left the screen behind an open sheet | Medium | Any screen with Ask sheet open | Browser Back | Close the sheet, keep screen | Sheet stayed open; browser navigated away from the screen | Overlays were local state only; no history entry | `AskRuchi.tsx`, `CookingMode.tsx` dialogs, `ProfileScreen.tsx` delete dialog |
| D13 | Ingredients absent from an empty kitchen labelled “Missing” | Medium | Recipe detail with empty kitchen | Read ingredient list | Distinguish unconfirmed inventory from known absence | “Missing N ingredients” | Wording treated absent-from-kitchen as certainly missing | `MissingIngredientList.tsx` |
| D14 | Profile → Privacy → Back returned via Home URL | Medium | Profile → Privacy page | Tap “Back to RUCHI” | Profile with URL `?screen=profile` | URL `/` (screen stayed Profile only because memory kept it; refresh would go Home) | Privacy back was a plain `<Link href="/">` | `src/app/privacy/page.tsx`, new `PrivacyBack.tsx` |

## Reproduction evidence (before)

- Discover → `paneer` → 29 dishes → Paneer Bhurji (`h1` = “Paneer Bhurji”, `history.length` = 1) → Back → search input `""`, 48 dishes.
- Recipe detail with default guest prefs: both Start cooking buttons had `disabled`; banner text began “Allergy compatibility hasn't been established…”; no review button; URL remained `/`.
- Direct `/?screen=meal&id=…` did not exist as an application URL.

## What was not a defect (preserved)

- Allergy, diet and unknown-allergen hard blocks in `evaluateCooking` / `evaluateRecipe` are intentional safety gates and were not weakened or removed.
- Completion idempotency (`createCompletionGuard`), exit-never-completes (`exitOutcome`), pause/resume rules stayed unchanged.
- Recipe, ingredient, image and nutrition data were not edited.

## Correction summary

One router authority now keeps Zustand and browser history in sync (see Architecture report). Discover/Kitchen/Planner context and scroll are kept in an in-memory session store. Recipe detail and cooking overlay expose explicit recovery actions that preserve the recipe and servings and return after allergy review. Overlays push one history entry so Back dismisses them first.
