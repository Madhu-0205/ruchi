# RUCHI — STAGE UX-1.1: Independent Navigation and Interaction Verification

Date: 2026-12-26. This verification re-checks the UX-1 repair after the completion-button label correction. No architecture rewrite, no data change, no commit/push/deploy/install/migration/env change.

## Baseline

| Item | Status | Evidence |
|------|--------|----------|
| 230 recipes preserved | PASS | Dataset tests pass; no recipe data edited by UX-1/UX-1.1 |
| 162 canonical ingredients preserved | PASS | Dataset tests pass; no ingredient data edited |
| 230 registered recipe images preserved | PASS | Manifest count 230; dataset/stage-p4 tests pass |
| 232 WebP files preserved | PASS | `public/food/*.webp` count 232 |
| 1,753 passing tests + 1 skipped baseline | PASS | Final run: 121 files passed + 1 skipped, 1,754 tests passed + 1 skipped (1 new regression test added) |
| Existing UX-1 navigation implementation present | PASS | `src/lib/store/screens.ts`, `screen-memory.ts`, `nav/overlay.ts` present and used |

## Criterion results (PASS / FAIL / NOT VERIFIED)

| # | Criterion | Status | Evidence |
|---|-----------|--------|----------|
| 1 | Correct destination for every tested navigation action | PASS | Route & Interaction Matrix + browser checks at 390px |
| 2 | Correct previous-screen restoration | PASS | Discover → recipe → Back restored query and scroll; Cooking Exit → same recipe/servings |
| 3 | No unintended Home redirection | PASS | Home only used as fallback for direct entry with no internal previous destination |
| 4 | Search and filter preservation | PASS | Discover query/results restored; filter fields in `useScreenMemory` |
| 5 | Scroll restoration where applicable | PASS | Discover scroll restored after recipe detail → Back |
| 6 | Correct browser history behavior | PASS | Push/Back/Forward/refresh/direct URL/overlay Back verified |
| 7 | Start Cooking works for eligible users | PASS | Guest allergy review → enabled → Cooking mode with chosen servings |
| 8 | Restricted cooking states explain reason and recovery action | PASS | Needs-review, conflict, alternative, and unconfirmed-inventory wording verified |
| 9 | Allergy safeguards remain intact | PASS | Policy untouched; blocks preserved in tests and browser |
| 10 | Authentication return destinations work | NOT VERIFIED | Owner-dependent; no real sign-in observed |
| 11 | Correct cooking-mode lifecycle | PASS | Steps, Back, completion, Exit, completion destination verified |
| 12 | No duplicate cooking completion | PASS | Guard unchanged; completion recorded once |
| 13 | No unhandled browser errors in tested journeys | PASS | Console empty; no failed requests in captured journeys |
| 14 | No catalog/image/nutrition regressions | PASS | Counts preserved; dataset/stage-p4 tests pass |
| 15 | Passing automated tests | PASS | 121 files passed + 1 skipped; 1,754 passed + 1 skipped |
| 16 | Passing production build | PASS | typecheck 0, lint 0, build 0 |

## Notes

- Start Cooking remains disabled for `needs_review` and conflict states by design. The review path is available and preserves recipe + servings.
- The completion button now reads **Back to home** and routes Home (`go("home", { replace: true })`), matching its label.
- Native device back gestures, installed PWA navigation, owner sign-in flows, and device screenshots remain NOT VERIFIED.