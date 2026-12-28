# RUCHI Master QA — Real Browser Journey Report

Environment: production build at `http://127.0.0.1:3100/`, guest Chrome profile (no account), 390×844 mobile viewport, real DOM clicks. Evidence: `evidence/journeys/` (6 screenshots + `journeys-results.json`, 39 checks) and `evidence/cooking/` (10 screenshots + `cooking-results.json`, 30 checks).

## Journeys

| Journey | Steps | Status | Evidence |
|---------|-------|--------|----------|
| A: Discover search → Recipe → Back | Discover → search `egg` → first card → Back | PASS | 25 results; query, heading and scrollY 500 restored. Also verified zero results, time filter 48→21→48, chapter Dinner 42, Shelves active category survives Back. |
| B: Kitchen → ingredients → Recipe → Back | Kitchen empty → Add item Paneer 200 g → quick-add 8 items → quantity +/− → reload → filter → Profile confirm no allergies → Home “Cook with what you have” → Paneer Bhurji → Back → delete Onion | PASS | 9 items added, reload persisted 9, delete left 8, Home recommendation opened recipe and Back returned Home. Kitchen has no direct recipe link; the recipe comes from the Home recommendation after allergy confirmation. |
| C: Scan → live Gemini → Confirm → Recipe → Cooking | — | NOT VERIFIED | No owner image; live inference not run. |
| D: Recipe → Allergy review → Same recipe → Start Cooking | Recipe `paneer-bhurji` serving 2 → Review → I have no allergies → Return → Start cooking | PASS | Entered Step 1 of 6 (`evidence/cooking/`). |
| E: Cooking → previous/next → Exit → same recipe | Steps 1↔2↔3; timer; Exit; restart resumed Step 3 | PASS | `evidence/cooking/cooking-results.json`. |
| F: Cooking → Complete → destination → Back/Forward | Advance to Step 6 → I made it → Back to home → Back → Forward | PASS | Home; Back = recipe; Forward = Home, never cooking. |
| G: Planner journey | Home “Plan the week” → Build plan → Replace → servings + → lock/unlock → remove → Today/7 days → Open in calculator → browser Back → refresh | PASS (adapted path) | 28 meals / ₹359 / 12 dishes; Replace, servings, lock, remove, range, Grocery Back and refresh persistence all pass. The original “Planner → recipe” step has no UI path: planner meal labels are not links. |
| H: Profile → sign-in → prefs → logout | — | NOT VERIFIED | Owner dependent. |
| I: Direct recipe URL → Refresh → Start/Recovery → Back | Stale state forced to Profile on recipe URL, then reload | PASS after MQA-01 fix | Rendered recipe; rebuilt stack. |
| J: Rapid navigation / overlays / Back/Forward | Rapid tab switching; rapid tab sequence then Back/Forward; repeated tab tap; Ask overlay close + immediate tab switch; browser Back on Ask overlay | PASS | 39/39 checks in `evidence/journeys/journeys-results.json`; 0 exceptions. |

## Defects found and fixed in this pass

- None in the Kitchen, Planner, Discover and rapid navigation browser pass itself.
- Earlier fixes remain: MQA-01 (stale history over URL), MQA-03 (owner-change memory reset), MQA-05 (confirmed Stop returns to recipe).
- Later keyboard/focus pass (2026-12-28) found and fixed MQA-06 (dialog focus trap, Escape close, focus return, cooking dialog semantics) and MQA-07 (Ask close reloaded the page). Browser keyboard audit passed 16/16 (`evidence/a11y/a11y-results.json`). Journeys 39/39 and cooking 30/30 were rerun after the fixes and passed.

## Notes and coverage gaps

- Home personalized recommendations stay off while allergy status is `needs_review`. They appeared after Profile → “I have no allergies”. This is intended policy, not a defect.
- Planner meal rows show recipe names but are not clickable. “Planner → recipe → Back” cannot be exercised until a recipe link exists.
- Desktop TopNav tabs were not re-run in this mobile pass.
- Owner sign-in/session/logout/account switching, live Gemini scan, native Android/iOS back and installed PWA behavior remain NOT VERIFIED.
- Profile delete dialog and HouseholdImportPrompt keyboard paths remain NOT VERIFIED in the browser (owner/flow gated); the shared focus hook is wired in source.
