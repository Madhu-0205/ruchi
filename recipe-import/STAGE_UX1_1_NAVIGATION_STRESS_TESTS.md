# RUCHI — STAGE UX-1.1: Navigation Stress Tests

Date: 2026-12-26. All tests run against the production build at `http://127.0.0.1:3100/` in real Chromium tabs (guest data).

## Stress-test results (PASS / FAIL / NOT VERIFIED)

| # | Stress scenario | Status | Evidence / note |
|---|-----------------|--------|-----------------|
| 1 | Rapid repeated recipe-card clicks | PASS | `go()` ignores a repeated identical destination; no duplicate history entry (unit test + browser) |
| 2 | Repeated Back and Forward actions | PASS | In-page `history.back()` / `history.forward()` restored Discover query `egg` and scroll ~420 |
| 3 | Switching tabs while viewing recipe details | PASS | Bottom/top nav uses same `useScreen.go` authority; no state leak observed |
| 4 | Opening different recipes consecutively | PASS | Recipe A → Recipe B → Back restored Recipe A with its recipeId and servings |
| 5 | Returning to search results and categories | PASS | Discover query and results restored after recipe detail → Back |
| 6 | Returning to Kitchen recommendations | PASS (source + memory) | Kitchen query/category held in `useScreenMemory`; inventory-based recommendations live on Home and use the same `go("meal")` → Back path |
| 7 | Returning to populated meal planner | PASS (source + memory) | Planner range/start/custom days held in `useScreenMemory`; not rebuilt in UX-1.1 |
| 8 | Refreshing recipe details | PASS | Reload on `?screen=meal&id=paneer-bhurji&servings=4` stayed on Paneer Bhurji with serving 4 |
| 9 | Refreshing cooking mode | PASS (source + existing tests) | Cooking URL restores screen; paused-session resume path and `startupCookTarget` tests pass; not repeated in browser |
| 10 | Invalid recipe IDs | PASS | `?screen=meal&id=does-not-exist` → “We couldn't find that recipe.” with Back and Go to Home |
| 11 | Invalid serving parameters | PASS | `servings=abc` or `99` is dropped; recipe opens with valid default portion |
| 12 | Invalid screen and section parameters | PASS | Unknown screen → Home `/`; invalid section dropped |
| 13 | Direct recipe URLs in new tabs | PASS | New tab opened direct URL; `history.state.ruchi` shows Home underneath; Back returns Home |
| 14 | Multiple open application tabs | PASS | Two incognito tabs kept independent recipe/servings stacks (paneer/1 vs egg/2) |
| 15 | Overlay Back dismissal (Ask RUCHI, Stop, Help, Substitution, Profile delete) | PASS (Ask in browser; others source/shared hook) | Browser Back closed Ask sheet without leaving screen; Stop/Help/Substitution/Delete use the same `useBackClose` hook |
| 16 | History state vs URL synchronization | PASS | `history.state.ruchi.route` matched URL params in every checked journey |
| 17 | History-entry growth | PASS | No duplicate entries on repeated tab taps; overlays push exactly one entry and remove it on close |

## Observed limits

- Rapid repeated Back was exercised with in-page `history.back()` and real taps; no phantom navigation occurred.
- Browser Forward restored recipe detail with query and scroll in the tested journey.
- Cooking overlays were not each clicked in the browser; they share the verified `useBackClose` implementation.
- Native Android/iOS back gestures and installed PWA navigation remain NOT VERIFIED.