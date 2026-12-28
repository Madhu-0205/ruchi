# RUCHI — STAGE UX-1: Final Acceptance

Date: 2026-12-26. This stage repaired the owner-reported navigation, cooking-flow and interaction defects. Stage P5 remains paused; this report does not mark Stage P5 or Stage D.3 accepted and does not change Stage P4 image acceptance records.

## Acceptance criteria

| # | Criterion | Status | Evidence / note |
|---|-----------|--------|-----------------|
| 1 | Correct destination for every tested navigation action | PASS | Route & Interaction Matrix; browser-tested Home/Discover/Profile/Recipe/Cooking/Privacy/Scan tab/Ask sheet; remaining controls source-audited |
| 2 | Correct previous-screen restoration | PASS | Recipe detail Back restored Discover (and Home from Home); recipe + servings restored from Cooking; Privacy Back restored Profile |
| 3 | No unintended Home redirection | PASS | Back uses route stack; Home only as fallback for direct entry with no previous destination; sign-in keeps safe current screen |
| 4 | Search and filter preservation | PASS | Discover query + results restored after Back; filters/chapters/shelves in screen memory store (unit-tested); Kitchen/Planner memory added |
| 5 | Scroll restoration where applicable | PASS | Discover scroll 420 restored after Recipe detail → Back; browser Back/Forward restored query + scroll |
| 6 | Correct browser history behavior | PASS | Push/Back/Forward/refresh/direct URL/duplicate-entry guard verified; invalid entry and overlay Back verified. Native device back gestures NOT VERIFIED. |
| 7 | Start Cooking works for eligible users | PASS | Guest tab after allergy review: both Start buttons enabled; single tap opened Paneer Bhurji Cooking mode with 4 servings |
| 8 | Restricted cooking states explain the reason and recovery action | PASS | Needs-review: reason + Review action + return; conflict: reason + eligible alternative; unconfirmed inventory wording fixed |
| 9 | Allergy safeguards remain intact | PASS | `evaluateCooking`/allergen policy untouched; conflict and needs-review blocks preserved in browser and tests |
| 10 | Authentication return destinations work | NOT VERIFIED | Owner-dependent: real owner sign-in could not be observed in the inspected app. Source change keeps the current safe screen on owner change; no credentials used, no session faked |
| 11 | Correct cooking-mode lifecycle | PASS | Step 1 no Previous; step Back; 6/6 steps; completion; Exit to same recipe; Back to kitchen replaces cooking entry |
| 12 | No duplicate cooking completion | PASS | Completion guard unchanged and covered by existing tests; browser completion recorded meal number 1 once |
| 13 | No observed unhandled browser errors in tested journeys | PASS | Console log empty `[]`; no failed requests in captured journeys |
| 14 | No catalog, image or nutrition regressions | PASS | 230 recipes, 162 ingredients, 230 manifest entries, 232 WebP; dataset and stage-p4 tests pass; no data edits |
| 15 | Passing automated tests | PASS | 121 files passed + 1 skipped; 1,753 passed + 1 skipped; exit 0 |
| 16 | Passing production build | PASS | `npm run typecheck` 0, `npm run lint` 0, `npm run build` 0 |

## Remaining limitations / not verified

- **Owner-dependent authentication and allergy review**: signed-in owner flows, session expiry and Clerk/Supabase sign-in return paths are NOT VERIFIED in the real signed-in account. Allergy review return was verified with guest test data in an isolated incognito tab.
- **Native/PWA history**: Android system Back, iOS gestures and installed mobile PWA navigation were not tested on a device or emulator.
- **Cooking dialogs**: Stop, help and substitution sheets use the same overlay Back hook verified on Ask RUCHI, but were not each clicked in the browser.
- **Viewport depth**: journeys were clicked at 390px; 430/768/1440 were checked for layout overflow and broken images only.
- **Screenshots**: no before/after screenshot files were saved; evidence is live URL/DOM observations, real clicks and console/network logs.
- **Direct URLs**: direct recipe URLs are query URLs on `/` (`/?screen=meal&id=<id>`); path routes were not added.
- **Unchanged product surfaces**: the Kitchen screen is not a recommendations screen, the meal planner does not open recipe detail from a plan slot, and those journeys were mapped to the actual existing surfaces rather than invented.

## Stage status

- Stage UX-1 repairs are implemented, tested and left running locally at `http://127.0.0.1:3100/`.
- Stage P5 remains paused and **not fully accepted**.
- Stage D.3 remains unaccepted.
- Stage P4 records are unchanged by UX-1.
- No commit, push or deployment was performed.
