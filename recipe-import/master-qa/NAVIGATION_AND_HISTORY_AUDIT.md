# RUCHI Master QA — Navigation and History Audit

## Architecture inspected

- `src/lib/store/screens.ts`
- `src/lib/store/screen-memory.ts`
- `src/lib/nav/overlay.ts`
- `src/components/SafeArea.tsx`
- Navigation consumers: BottomNav, TopNav, MealDetailScreen, CookingMode, ProfileScreen, DiscoverScreen, KitchenScreen, MealPlannerScreen, AskRuchi.

## Findings

### MQA-01 (P1, fixed): stale history state overrode the URL

- Reproduced by setting `history.state.ruchi` to Profile on a recipe URL, then reloading.
- The app rendered Profile while the address bar said `?screen=meal&id=paneer-bhurji&servings=2`.
- Cause: `hydrate()` accepted `history.state.ruchi` without checking the current URL.
- Fix: on first hydrate, parse the URL and compare screen, recipe ID, servings, and section. If they differ, ignore the stored entry and rebuild from URL. When they match, keep the stored entry so `optionalIds` survives refresh.
- Evidence: after fix, forced stale state + reload on the recipe URL rendered Paneer Bhurji, servings 2, with rebuilt stack `[home, meal]` and URL unchanged.
- Test: `src/lib/store/__tests__/screens-navigation.test.ts` → "ignores stale history state when the URL names a different route".

### MQA-05 (P1, fixed): confirming Stop while the Stop overlay was open re-entered Cooking Mode

- Reproduced in browser: at Step 3, open Stop cooking, confirm Stop cooking.
- Actual before fix: URL stayed `?screen=cooking` and Cooking Mode re-rendered at Step 1 of 6 (“Crumble the paneer”).
- Cause: `pushOverlay` adds one browser-history entry. `back()` popped only that overlay entry, so the browser popstate landed on the cooking entry and re-rendered Cooking Mode after the paused cook was cleared.
- Fix: `back()` now detects an overlay entry and calls `history.go(-2)` (when available) to skip both the overlay entry and the underlying route entry. Browser-history adapter gained optional `go(delta)`.
- After fix: confirmed Stop returns to `?screen=meal&id=paneer-bhurji&servings=2`; a fresh Start then begins at Step 1.
- Regression test: new navigation test "Back from an open overlay skips the overlay and lands on the previous screen".

### MQA-07 (P1, fixed): closing Ask overlay reloaded the whole page

- Reproduced in browser: open Ask from Home, close with Escape or Close. Focus could not return because the document reloaded, replayed the intro and left focus on `<body>`.
- Cause: `stateFor()` wrote only `{ ruchi }`, dropping Next.js history internals (`__NA`, `__PRIVATE_NEXTJS_INTERNALS_TREE`) from the initial entry. On the overlay popstate, Next `onPopState` sees `!state.__NA` and calls `location.reload()`.
- Fix: `stateFor()` merges the current plain-object history state before setting `ruchi`, so Next internals survive on every entry.
- After fix: closing Ask closes in place; focus returns to the Home trigger. A11y browser audit 16/16, journeys 39/39 and cooking 30/30 all passed on the final build.

### Other behavior verified or reviewed

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Back returns to previous valid screen | PASS | Discover → recipe → Back; in-app and browser tests |
| Browser Back/Forward sync | PASS | Unit tests + browser history back/forward |
| Search/query/scroll restoration | PASS | Discover query `egg` and scroll restored; memory tests |
| Direct recipe URL | PASS | Recipe opens; Home placed underneath |
| Invalid recipe/serving URL | PASS | Recoverable not-found / sanitized servings |
| Repeated tab tap does not duplicate history | PASS | Unit test |
| Overlay Back closes only overlay | PASS after MQA-07 fix | Ask RUCHI in browser; shared hook for 5 overlays; closing Ask no longer reloads |
| Account switch clears private nav state | PASS (unit) | `onOwnerChange` clears `returnTo`, stack, screen memory |
| Completed cook not reopened by Back | PASS | Browser Back after completion returned to recipe; Forward returned Home, not cooking |
| Browser Back closes every cooking overlay | PASS | Help, Substitution and Stop overlays all closed without leaving Step 3 |
| Confirmed Stop returns to recipe | PASS after MQA-05 fix | `?screen=meal&id=paneer-bhurji&servings=2` |
| Refresh during cooking restores step and timer | PASS | Step 3 of 6 and running timer 2:59 restored |
| Discover search / chapter / Shelves / scroll survive recipe Back | PASS | `egg` query, 25 cards, scrollY 500; Shelves + active chip restored |
| Kitchen pantry persists across refresh | PASS | 9 items restored after reload; search filter works |
| Planner Grocery Back restores plan and range | PASS | 27 entries, 7-day range and grocery section restored |
| Planner plan persists across refresh | PASS | 27 entries after reload |
| Rapid tab switching keeps last tab, URL and screen aligned | PASS | rapid Discover/Kitchen/Profile/Discover/Home run |
| Rapid tab sequence follows browser Back/Forward order | PASS | Profile → Kitchen → Discover → Home → Discover → Kitchen → Profile |
| Repeated tab tap does not add history entry | PASS | history.length stayed 20; Back returned Home |
| Ask overlay close + immediate tab switch | PASS | 30 ms gap; Discover opened; 0 exceptions |
| Browser Back closes Ask overlay without leaving Discover | PASS | Stayed on Discover; dialog closed |
| Native Android/iOS back and installed PWA | NOT VERIFIED | Not tested |

## Coverage gap

- Planner meal rows are display-only labels, not links. The journey step “Planner → recipe → Back” has no UI path. Planner → Grocery calculator → Back works and restores plan/range.

## Known limitation

The preview tool clips the bottom of the 844px viewport in its panel, so real pointer clicks near `y > 760` did not dispatch to the page in this environment. Programmatic React clicks and keyboard/Store tests confirm the handler path. This is a test-tool limitation, not an app failure.
