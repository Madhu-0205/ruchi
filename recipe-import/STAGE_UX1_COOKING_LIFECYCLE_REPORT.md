# RUCHI — STAGE UX-1: Cooking Lifecycle Report

## Existing lifecycle (kept, not rebuilt)

- Step movement is pure and clamped (`src/lib/engine/cooking-navigation.ts`).
- Exit vs completion is pure (`src/lib/engine/cooking-session.ts`): exiting never records a meal; a confirmed Stop discards the saved cook; completion may be recorded once per session.
- Paused sessions, timer persistence and completion token idempotency were left intact.

## Verified end-to-end in the real browser (390×844)

Recipe: Paneer Bhurji, 4 servings, guest tab with confirmed no allergies.

1. Recipe detail → Start cooking → URL `?screen=cooking&id=paneer-bhurji&servings=4`; screen shows “STEP 1 OF 6”, portion 4 pressed, dish name Paneer Bhurji.
2. First step: no step Back control (no broken Previous action). Step 2 shows a working Back step control.
3. Next progressed 1 → 6; final step button is “I made it 🎉”.
4. “I made it” → completion view “DINNER DONE.”, Paneer Bhurji, “22g protein · 412 kcal”, meal number 1, “Your first RUCHI meal.” Cook history recorded once (existing completion guard tests cover rapid duplicate clicks).
5. “Back to kitchen” → Home `/`; the cooking history entry is replaced, and browser Back went to the recipe detail, not back into the finished cook.
6. Exit from Cooking → same recipe detail with `servings=4` preserved.
7. Direct cooking entry: Exit now lands on the recipe detail instead of Home (because the route fallback goes to the recipe when there is no internal previous entry).
8. Paused-session and step-resume rules are unchanged (existing `cooking-navigation.test.ts` and `cooking-session.test.ts` pass).

## Other lifecycle checks

| Item | Result |
|------|--------|
| Correct recipe title/image/servings/quantities/steps | PASS (browser + existing data tests) |
| Step order, Previous/Next clamping | PASS (existing tests) |
| Timers persistence | PASS (existing tests; not re-run in browser) |
| Exit never records a meal | PASS (existing `exitOutcome` tests; browser exit checked recorded count unchanged before completion) |
| Duplicate completion prevented | PASS (existing `createCompletionGuard` tests; guard unchanged) |
| “Cook it again” resets the guard | PASS (source + test) |
| Stop dialog / Help / Substitution sheets | Open/close code unchanged; each now pushes an overlay history entry so browser Back closes the sheet before leaving Cooking. Shared hook verified on Ask sheet; these three dialogs were not individually clicked in the browser. |
| Panic/refresh mid-cook | Existing paused-cooking resume path kept; `startupCookTarget` tests pass. Not repeated in browser. |

## Files changed in this area

- `src/components/screens/CookingMode.tsx` — blocked overlay wording/actions with return destination; invalid-recipe fallback; direct-entry Exit fallback; completion “Back to kitchen” now replaces the cooking entry; overlay Back dismissal via `useBackClose`.
- `src/components/screens/MealDetailScreen.tsx` — serving count and optional choices carried into the cooking route.
- `src/lib/store/screens.ts` — cooking route includes `recipeId`, `servings`, `optionalIds`; `replace` navigation and `canBack()`.
