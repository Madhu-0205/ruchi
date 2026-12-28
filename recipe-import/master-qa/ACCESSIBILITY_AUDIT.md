# RUCHI Master QA — Accessibility Audit

Date: 2026-12-28. Production build at `http://127.0.0.1:3100/`.
Evidence: `evidence/a11y/a11y-results.json` (16 checks, 0 failed), `evidence/a11y/01-ask-focus.png`, `evidence/a11y/02-help-focus.png`.

## Confirmed defects fixed

1. **Modal focus management (MQA-06).** Added shared `useFocusTrap` in `src/lib/nav/focus-trap.ts`. It moves focus into a dialog, keeps Tab/Shift+Tab inside, closes on Escape when allowed, and returns focus to the opener. It also handles an opener node that is replaced while the dialog is open.
2. **Applied to all dialog surfaces.** Wired the hook into Ask RUCHI, Profile account-delete dialog, Cooking Mode Stop/Substitution/Help overlays, and HouseholdImportPrompt.
3. **Cooking Help and Substitution dialog semantics.** Both sheets lacked dialog semantics. They now use `role="dialog"`, `aria-modal="true"` and `aria-labelledby`. Escape closes all three cooking overlays.
4. **Ask RUCHI focus return and full reload (MQA-07).** Closing Ask closed the sheet but Next.js reloaded the whole page because `stateFor()` overwrote Next history internals (`__NA`, router tree) with `{ ruchi }`. The reload reset focus to `<body>` and replayed the intro. `stateFor()` now merges the existing history state before setting `ruchi`. Ask now closes in place and returns focus to its Home trigger.

## Keyboard and dialog browser checks

Environment: real browser, real CDP key events (`Input.dispatchKeyEvent` for Tab, Shift+Tab, Enter, Escape), 390×844, reduced motion. Source: `/tmp/ruchi-a11y-audit.mjs`.

| Criterion | Status | Evidence |
|-----------|--------|----------|
| Home Tab order reaches visible controls | PASS | HOME, DISCOVER, SCAN, KITCHEN, PROFILE, Home question input |
| Keyboard focus shows a visible outline | PASS | `:focus-visible` outline `solid 2px rgb(201, 86, 43)` on all sampled controls |
| Ask RUCHI initial focus | PASS | Enter opens sheet; focus moves to `Ask RUCHI a question` |
| Ask RUCHI Tab containment | PASS | 12 Tab presses + Shift+Tab remain inside |
| Ask RUCHI Escape close and focus return | PASS | Sheet closes in place; focus returns to Home `Ask RUCHI` button with visible outline |
| Stop dialog initial focus and Tab containment | PASS | Enter opens; focus on `Keep cooking`; 4 Tab presses stay inside |
| Stop dialog Escape close and focus return | PASS | Focus returns to `Stop cooking` button |
| Help sheet dialog semantics and initial focus | PASS | `role="dialog" aria-modal="true" aria-labelledby="cook-help-title"`; focus on `Close help` |
| Help sheet Tab containment | PASS | 10 Tab presses stay inside |
| Help sheet Escape close and focus return | PASS | Focus returns to `How do I know it's ready?` button |
| Substitution sheet dialog semantics and initial focus | PASS | `role="dialog" aria-modal="true" aria-labelledby="cook-sub-title"`; focus on `Close substitutions` |
| Substitution sheet Tab containment | PASS | Tab and Shift+Tab stay inside |
| Substitution Escape close and focus return | PASS | Focus returns to `I don't have this…` button |
| Runtime exceptions during audit | PASS | 0 |
| Profile delete dialog keyboard path | NOT VERIFIED | Hook wired in source; owner sign-in required for browser path |
| HouseholdImportPrompt keyboard path | NOT VERIFIED | Hook wired in source; import prompt not exercised in browser |

## Earlier source/snapshot checks (unchanged)

| Criterion | Status | Evidence |
|-----------|--------|----------|
| Button/link accessible names | PASS (sampled) | Home, Discover, Scan, Kitchen, Profile, Back, Start cooking, Review allergy preferences all named |
| Icon-only controls named | PASS (sampled) | Bottom nav tabs and Scan have `aria-label` |
| Disabled control explanation | PASS | Start cooking disabled with `aria-describedby="cook-blocked-reason"` and visible banner |
| Status/error announcements | PASS (source/snapshot) | Banner uses `role="status"`; status text present in accessibility tree |
| Touch target size ~44px | PASS (source/sampled) | Buttons use min-h-[44px] / py sizing |
| Reduced-motion support | PASS (source) | `useReducedMotion` used for intro, nav underline, chips, PageTransition |
| Invisible overlays not intercepting | PASS | Hidden Ask FAB has `pointer-events-none` when invisible |
| Image alt text | PASS (sampled) | Recipe image has descriptive alt text |
| Contrast | NOT VERIFIED | No automated contrast audit in this pass |
| Loading announcements | NOT VERIFIED | Not checked screen-by-screen |
| Full WCAG / screen-reader audit | NOT VERIFIED | Only the checks above were exercised |

## Regression notes

- `npx tsc --noEmit`: exit 0.
- `npm run lint`: exit 0.
- `npx vitest run`: 121 files passed + 1 skipped; 1,756 tests passed + 1 skipped.
- `npm run build`: exit 0.
- Browser journey rerun: 39/39 checks passed (`evidence/journeys/journeys-results.json`).
- Browser cooking rerun: 30/30 checks passed (`evidence/cooking/cooking-results.json`).

## Notes

- No recipe, ingredient, image, nutrition, diet, allergy, auth, API, dependency, env or migration change.
- Owner-dependent Profile delete dialog remains NOT VERIFIED in the browser.
