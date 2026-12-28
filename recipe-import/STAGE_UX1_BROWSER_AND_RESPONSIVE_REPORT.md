# RUCHI — STAGE UX-1: Browser and Responsive Report

## Environment

- Production build served by `next start` at `http://127.0.0.1:3100/` (Next.js 15.5.28), checked with `curl` HTTP 200 for `/` and `/privacy`.
- Real Chromium tab through the Desktop Local browser, fresh incognito partition (guest data), separate from the owner's saved tab.
- Functional journeys exercised at 390×844 mobile viewport with real clicks/typing and browser Back/Forward.

## Browser evidence (after repair)

| Check | Result |
|-------|--------|
| Discover search `paneer` → Paneer Bhurji → Back | Search input restored to `paneer`, 29 dishes restored; URL `?screen=discover` |
| Same journey with `egg` + scroll 420 | After Back: query `egg` restored, `scrollY` = 420 (after animation frame) |
| URL update on every screen change | `/`, `?screen=discover`, `?screen=meal&id=…&servings=…`, `?screen=cooking…`, `?screen=profile&section=allergies` |
| Browser Back/Forward | In-page `history.back()` → Profile; `history.forward()` → Discover with query `egg` and scroll ~420 |
| Page refresh on recipe URL | `?screen=meal&id=paneer-bhurji&servings=4` reload stayed on Paneer Bhurji with serving 4 selected |
| Browser Back from direct recipe URL after refresh | Returned to Home `/` (Home entry placed underneath) |
| Invalid recipe URL | `?screen=meal&id=does-not-exist` → “We couldn't find that recipe.” with Back and Go to Home |
| Start Cooking recovery flow | Review → Profile allergies focused (`#allergies`, top 96px) → confirm → Return to Paneer Bhurji → enabled → Cooking mode |
| Allergy conflict flow | Milk selected → blocked + “Try Egg Bhurji instead” → Egg Bhurji enabled → Back returns to Paneer Bhurji |
| Cooking lifecycle | Step 1/6 → 6/6 → completion → Back to kitchen; Exit → same recipe detail |
| Overlay Back dismissal | Ask RUCHI dialog open → browser Back → dialog closed, screen and URL unchanged |
| Profile → Privacy → Back | `/privacy` → “Back to RUCHI” → `?screen=profile`, Profile restored |
| Console errors | `console: []` after the inspected journeys |
| Failed network requests | None observed in captured log; images returned 200/304 |
| Recipe images / nutrition | Rendered normally during journeys (P ≤ 6, C = 0 images broken) |

## Responsive checks

Measured `document.documentElement.scrollWidth - innerWidth` (horizontal overflow) and broken images:

| Viewport | Screen checked | Overflow | Broken images |
|----------|----------------|----------|---------------|
| 390×844 | Home, Discover, Recipe detail, Cooking, Profile (through journeys) | 0 | 0 |
| 430×932 | Discover | 0 | 0 |
| 768×1024 | Discover | 0 | 0 |
| 1440×900 | Discover, Recipe detail (desktop layout) | 0 | 0 |

Functional journey clicks were performed at 390px. At 430/768/1440 only layout/overflow was measured; full click-through journeys were not repeated at those widths.

## Limitations

- Before/after screenshots were not saved as files. The before state was reproduced and recorded as URL/DOM/browser observations (see Root-Cause report); after states were verified with live DOM/URL evaluation, real clicks and console/network logs.
- Native Android system Back, iOS browser history gestures and mobile PWA shell navigation were not run on a device or emulator. The browser-history implementation follows standard `history.pushState`/`popstate`, which those shells use, but this is not a device claim.
- Visual identity, layout and copy outside the repaired states were not redesigned; existing design system components were used.
- Audit of all existing controls was partly by source (Home/Discover/Kitchen/Planner/Grocery entries) as listed in the Route and Interaction Matrix.
