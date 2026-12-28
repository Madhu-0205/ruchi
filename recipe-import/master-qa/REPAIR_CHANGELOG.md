# RUCHI Master QA — Repair Changelog

## MQA-01 — URL is authoritative on reload/direct link

- File: `src/lib/store/screens.ts`
- Change: `hydrate()` now parses the URL first. It reuses `history.state.ruchi` only when screen, recipe ID, servings and profile section match the URL. If they differ, it rebuilds the stack from the URL (Home → parsed route) and replaces the stale entry.
- Why: stale browser/Next.js state could make the rendered screen disagree with the address bar after reload or a direct link.
- Test: `src/lib/store/__tests__/screens-navigation.test.ts` — new test "ignores stale history state when the URL names a different route".

## MQA-02 — Recipe sticky CTA aligned to viewport bottom

- Files: `src/components/screens/MealDetailScreen.tsx`, `src/components/SafeArea.tsx`
- Change:
  - Sticky bar: `bottom-0`, safe-area bottom padding inside the bar.
  - Recipe wrapper: `pb-0 lg:pb-16`.
  - App shell `main`: `pb-0 lg:pb-16` when `screen === "meal"`.
- Why: recipe hides the bottom nav, but the CTA reserved 86px for it, leaving an empty strip and extra page padding.

## MQA-03 — Owner change clears private navigation state

- File: `src/lib/store/screens.ts`
- Change: `onOwnerChange()` sets `returnTo: null` and calls `useScreenMemory.getState().reset()`.
- Test: owner-change test now asserts `returnTo` is null and Discover query/scroll are reset.

## MQA-04 — Floating Ask RUCHI no longer covers content at page top

- File: `src/components/SafeArea.tsx`
- Change: removed Discover from `fabScreen` (it already has a labelled Ask entry); added a `ResizeObserver` on `document.body` and `main` so FAB visibility is recomputed when page height changes after the splash/intro or async data.
- Verified with 110 before/after screenshots (11 widths × 10 screens) and metrics JSON; before images showed overlap at 320/390/1024, after images show the FAB hidden.

## MQA-05 — Confirming Stop returns to the recipe, not step 1

- Files: `src/lib/store/screens.ts`, `src/lib/store/__tests__/screens-navigation.test.ts`
- Change: when the current history entry is an overlay entry (opened by `pushOverlay`), `back()` now calls `history.go(-2)` instead of `history.back()`. This skips both the overlay entry and the underlying route entry, so the app lands on the previous valid screen. The browser history adapter gained optional `go(delta)`.
- Evidence: browser run before fix: confirm Stop landed on `?screen=cooking` step 1 (Crumble the paneer) instead of `?screen=meal&id=paneer-bhurji&servings=2`. After fix: it returns to the recipe, and a fresh Start begins at step 1 as expected.
- Test: new navigation test for Back from an open overlay skipping to the previous screen.

## Kitchen / Planner / Discover / rapid navigation browser pass

- No source code change. 39/39 browser checks passed; no new defect.
- Evidence: `recipe-import/master-qa/evidence/journeys/` (6 screenshots + `journeys-results.json`).
- Reports updated: `REAL_BROWSER_JOURNEY_REPORT.md`, `NAVIGATION_AND_HISTORY_AUDIT.md`, `COMPLETE_INTERACTION_MATRIX.md`, `DEFECT_REGISTER.md`, `FINAL_APPLICATION_ACCEPTANCE.md`, `AUTOMATED_REGRESSION_REPORT.md`.

## MQA-06 — Modal keyboard behaviour and dialog semantics

- Files: `src/lib/nav/focus-trap.ts` (new), `src/components/AskRuchi.tsx`, `src/components/screens/CookingMode.tsx`, `src/components/screens/ProfileScreen.tsx`, `src/components/HouseholdImportPrompt.tsx`.
- Change:
  - Added shared `useFocusTrap` hook: initial focus, Tab/Shift+Tab containment, Escape callback, and focus return to the opener (with control-identity fallback when the opener node is replaced).
  - Wired it into Ask RUCHI, Profile account-delete dialog, all three Cooking Mode overlays (Stop, Substitution, Help), and HouseholdImportPrompt.
  - Added `role="dialog" aria-modal="true" aria-labelledby` to the Cooking Help and Substitution sheets; Escape now closes all three cooking overlays.
- Evidence: browser keyboard audit `evidence/a11y/a11y-results.json`, 16/16 checks passed; screenshots `01-ask-focus.png`, `02-help-focus.png`.
- Remaining not verified in browser: Profile delete dialog (owner-gated) and HouseholdImportPrompt path.

## MQA-07 — Closing Ask RUCHI no longer reloads the page

- File: `src/lib/store/screens.ts`
- Change: `stateFor()` now spreads the current plain-object `history.state` before adding `ruchi`, keeping Next.js `__NA` and router tree fields. Dropping them made Next treat the popstate from closing an overlay as a foreign entry and call `location.reload()`.
- Evidence: before fix, closing Ask from Home fired `Page.frameRequestedNavigation` with reason `reload`, replayed intro and left focus on BODY. After fix, Ask closes in place and focus returns to the Home `Ask RUCHI` button.
- Regression: navigation unit tests 13/13; a11y browser audit 16/16; browser journeys 39/39; browser cooking 30/30.

## No changes made

- No recipe, ingredient, image, nutrition, diet, allergy, auth architecture, API route, dependency, env or migration change.
- No commit, push, deploy, reset, stash, clean.
- No test assertion weakened or skipped test counted as passing.
- Accessibility pass did not change recipes, ingredients, images, nutrition, auth architecture, API routes, dependencies, env or migrations.
