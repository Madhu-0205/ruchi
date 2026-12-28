# RUCHI — STAGE UX-1.1: Final Acceptance

Date: 2026-12-26. This stage independently verified the UX-1 repair and corrected the completion-button label mismatch. Stage P5 remains paused; this report does not mark Stage P5 or Stage D.3 accepted.

## Acceptance criteria

| # | Criterion | Status | Evidence / note |
|---|-----------|--------|-----------------|
| 1 | Correct destination for every tested navigation action | PASS | Route & Interaction Matrix + browser checks |
| 2 | Correct previous-screen restoration | PASS | Discover query/scroll and recipe/servings restored |
| 3 | No unintended Home redirection | PASS | Home used only as fallback for direct entry |
| 4 | Search and filter preservation | PASS | Discover context in `useScreenMemory` |
| 5 | Scroll restoration where applicable | PASS | Discover scroll restored after Back |
| 6 | Correct browser history behavior | PASS | Push/Back/Forward/refresh/direct URL/overlay Back verified |
| 7 | Start Cooking works for eligible users | PASS | Guest review flow enables Start Cooking |
| 8 | Restricted cooking states explain reason and recovery action | PASS | Needs-review, conflict, alternative, inventory wording verified |
| 9 | Allergy safeguards remain intact | PASS | Policy untouched; blocks preserved |
| 10 | Authentication return destinations work | NOT VERIFIED | Owner-dependent; no real sign-in observed |
| 11 | Correct cooking-mode lifecycle | PASS | Steps, Back, completion, Exit, completion destination verified |
| 12 | No duplicate cooking completion | PASS | Guard unchanged; completion recorded once |
| 13 | No unhandled browser errors in tested journeys | PASS | Console empty; no failed requests in captured journeys |
| 14 | No catalog/image/nutrition regressions | PASS | Counts preserved; dataset/stage-p4 tests pass |
| 15 | Passing automated tests | PASS | 121 files passed + 1 skipped; 1,754 passed + 1 skipped |
| 16 | Passing production build | PASS | typecheck 0, lint 0, build 0 |
| 17 | Completion button label matches destination | PASS | Button now reads “Back to home” and routes Home |

## Remaining limitations / not verified

- Owner-dependent authentication and allergy review: signed-in owner flows, session expiry, preference-save failure, logout/account switching NOT VERIFIED.
- Native Android/iOS system back, iOS gestures, installed PWA navigation NOT VERIFIED.
- Cooking Stop/Help/Substitution dialogs use the shared `useBackClose` hook verified on Ask RUCHI; not each clicked in the browser.
- Viewport depth: journeys clicked at 390px; 430/768/1440 checked for layout overflow and broken images only.
- Screenshots not saved as files; evidence is live URL/DOM observations and console/network logs.
- Direct recipe URLs are query URLs on `/`; path routes were not added.

## Stage status

- UX-1.1 verification is complete and the local app is running at `http://127.0.0.1:3100/`.
- Stage P5 remains paused and not fully accepted.
- Stage D.3 remains unaccepted.
- Stage P4 records are unchanged.
- No commit, push or deployment was performed.