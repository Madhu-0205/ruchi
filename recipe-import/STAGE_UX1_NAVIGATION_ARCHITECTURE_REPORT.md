# RUCHI — STAGE UX-1: Navigation Architecture Report

## Existing architecture (audited)

- Next.js App Router with one application page at `/`; `SafeArea` renders the app shell for non-document routes. `/privacy`, `/cookbook`, `/sso-callback` are separate routes and are passed through by `middleware.ts`; every other deep path is redirected to `/` by middleware.
- Screen navigation used client-side Zustand state (`src/lib/store/screens.ts`) with an in-memory `history: Screen[]`, plus modal state in the Ask store and component state for dialogs.
- Deep links (`?recipe=`, `?resume=`, `?category=`, `?n=`) are translated once by `src/lib/notifications/deep-link.ts` and then stripped from the URL.
- There was no URL routing for screens, no `pushState`, no `popstate`, and no screen-state persistence. Navigation truth was Zustand only; browser history was a second, unsynchronised system.

## Chosen smallest compatible change

No framework rewrite. The existing `useScreen` Zustand store remains the single rendering authority, and it now owns the browser-history bridge:

- **Route model**: `RouteTarget { screen, recipeId?, servings?, optionalIds?, section? }`.
- **History state**: every app history entry stores `{ ruchi: { route, stack, index, overlay? } }`. The stack is serialisable, so Back, Forward and refresh restore the same screen with the same recipe and servings.
- **URL**: `routeToUrl()` writes `/` for Home and `/?screen=<screen>&id=<recipeId>&servings=<n>&section=allergies` for other screens. `parseRouteFromQuery()` reads it on load. The app route recipe param is `id` (not `recipe`) so notification deep-link cleanup never removes it.
- **Direct entry**: a direct in-app URL starts with a Home entry underneath, so both the in-app Back button and browser Back return to Home instead of leaving the app.
- **Back**: the in-app `back()` pops the stack and calls `history.back()`; with no internal previous entry it replaces the current entry with Home (in-app fallback only). Repeated taps on the active destination are ignored (no duplicate entries).
- **Overlays**: `useBackClose(active, id, close)` pushes one same-route history entry while a sheet/dialog is open; Back pops it and closes only the overlay. Closing from the UI removes that entry.
- **Screen context**: `src/lib/store/screen-memory.ts` is an in-memory Zustand store (not persisted to disk) that keeps Discover (query, view, chapter, wish/shelf, filters), Kitchen (query, category), Planner (range, start date, custom days), and per-screen scroll positions. Photos and account data are never stored there.
- **Scroll**: `SafeArea` records scroll per screen and restores it on back/pop; a new push starts at the top.
- **Owner change**: sign-in calls `onOwnerChange()` which keeps the current safe destination (Profile stays Profile) and drops the previous owner's stack; Cooking and Scan are retired to Home.
- **Deep links**: unchanged in behaviour; URL cleanup now preserves the router's `history.state` instead of overwriting it with `null`.
- **Document routes**: Profile → Privacy keeps the Profile history entry; the privacy page Back control uses `history.back()` when it came from the app and falls back to Home for a direct visit.
- **Invalid destinations**: invalid recipe IDs render an explicit “We couldn't find that recipe” state with Back and Go to Home; invalid cooking entries render a clear fallback with Go to Home.

## Sources of truth after repair

| Concern | Authority |
|---------|-----------|
| Current screen + route data | `useScreen` (Zustand) |
| Back/Forward stack | `window.history.state.ruchi` |
| Refresh / shared URL | query string (`?screen=&id=&servings=`) |
| Temporary screen context | `useScreenMemory` (memory only) |
| Scroll position | `useScreenMemory.scroll` |
| Open overlay | `useScreen.overlayId` + history overlay entry |

## Known limits

- Direct recipe URLs are query URLs on `/` (`/?screen=meal&id=<recipeId>`). Path routes such as `/recipe/<id>` were not added because middleware deliberately redirects all deep paths to `/`; changing that would be a larger routing change outside the smallest compatible repair.
- Screen context and scroll survive in-app navigation and Browser Back/Forward in the same page load. A full page refresh restores the screen, recipe and servings from the URL, but not transient search text/filters or scroll (they are intentionally memory-only).
- Native Android/iOS PWA back gestures were not run on a device or emulator.
