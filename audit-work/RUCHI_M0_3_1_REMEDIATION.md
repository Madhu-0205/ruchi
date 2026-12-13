# RUCHI M0.3.1 — Remediation report

Date: 8 December 2026
Scope: Phases 1–14 of the premium transformation, verified against the working tree
HEAD `9bb67bd` plus uncommitted changes.
Status: **local gates pass; live AI and signed-in flows remain unverified.**

## What was remediated in this pass

| ID | Finding | Fix | Evidence |
| --- | --- | --- | --- |
| R-01 | New food photographs returned 307 → Next/Image 400, so every thali plate showed a broken image. The middleware treated `/food/*` as a deep app path because it was missing from the static passthrough list. | Added `/food` to `PASSTHROUGH` in `src/middleware.ts`. | `curl /food/biryani.jpg` → 200; `_next/image?...biryani.jpg` → 200; thali render inspected at 1440 px. |
| R-02 | Budget shelf listed drinks and instant noodles at “₹0” because an unpriced ingredient made the estimate 0. That presents missing prices as free food. | `HomeScreen` budget shelf now requires `cost > 0`; `RecipeCard` renders “—” instead of “₹0” when no defensible cost exists. | Home shelf re-inspected; budget shelf now shows only priced dishes. |
| R-03 | Confirming scanned ingredients added them to the kitchen presence list but not to the household pantry, so quantities never reached the inventory. | `ScanScreen.confirmAndRecommend` now also writes a pantry row per confirmed catalog ingredient. A blank/estimated quantity stays `null` (unknown), never 0. Photo input still never invents weight. | `npx tsc --noEmit` 0; scanner confirm path code-reviewed. |
| R-04 | Cooking mode had read-aloud but no voice commands, and the brief requires push-to-talk with touch alternatives. | Added a mic control using `SpeechRecognition`/`webkitSpeechRecognition`, with graceful “not available” copy. Commands: next, back, repeat, start timer, “how much water” (opens help). Telugu/Roman-Telugu tokens (`taruvata`, `malli cheppu`, `neellu`) are recognised; language switches to `te-IN` when the step contains Telugu script. All existing buttons remain. | Typecheck/lint pass. **Not exercised with a real microphone in this environment.** |
| R-05 | Profile had no household budget or expense view. | Added a “Spending this month” panel: editable budget, confirmed spend, remaining, projected month, average/day, cost/meal, cost/person/day, month comparison, category split, price-record count. All figures come from confirmed records; no AI numbers. | Rendered at 1440 px; values reconcile with an empty ledger. |
| R-06 | The household layer had no durable schema, so pantry, prices, plans, lists, purchases, budgets, expenses, cooking sessions and preferences were device-only. | Added `supabase/migrations/0009_household.sql` (10 tables, RLS on all, owner policies, grants to `authenticated`, zero grants to `anon`, idempotency uniques) and `supabase/tests/verify-0009.sh`. | Verification script: 41 PASS, 0 FAIL. |
| R-07 | The new palette no longer matched the branding test’s literals, and Home had replaced the logo component with an `<img>`. | Home again renders `RuchiLogo` at 28 px with priority; the palette test now asserts the shipped tokens (`#faf3e7`, `#fffaf2`, `#2f1d13`). No retired hex was reintroduced. | `branding.test.ts` 20/20 pass. |
| R-08 | The full suite was red because of R-07 (2 failures). | Same fix as R-07; no test was skipped or weakened. | Full suite: 100 files passed, 1 skipped; 1,551 tests passed, 1 skipped. |
| R-09 | Recipe-card titles had no `min-w-0`, so a long title pushed the top-right arrow ~22 px outside the card, where `overflow-hidden` clipped it. | Added `min-w-0` to the card title. | Card `scrollWidth` fell from 281 to 258 (client width); arrow now stays inside. |
| R-10 | Cooking Mode’s top bar (Exit + 4 serving buttons + mic/read/help) was wider than a 390 px phone; the help control was cut off at the right edge. | Header now wraps; serving buttons are 40 px on phones (44 px from `sm`); Help is hidden on phones because the same panel is reachable from “I don’t have this” and “How do I know it’s ready?”. | At 390 px all controls sit within 16–374 px; at 360 px the controls wrap to a second row, still fully visible. Captures: `before-cooking-390-clipped.png`, `after-cooking-390.png`. |

## Preserved behaviour (spot-checked)

- Ask RUCHI sheet opens, renders the kitchen context, shows suggestion chips, English/Telugu subtitle, and the “computed by RUCHI, not the assistant” note. Body scroll locks while open (`overflow: hidden`) and releases on close.
- Deterministic fallback copy and local answer path are unchanged.
- Allergy review gate still blocks cooking when preferences have not been confirmed; Recipe detail shows the reason and disables “Start cooking”.
- Guest mode still works for kitchen, recipes, planner and grocery calculator; the photo scanner remains account-only.
- Existing 53 Ask RUCHI tests remain part of the 1,551 passing tests.

## Not verified (explicit)

1. **Live Gemini answer/vision calls.** No legitimate API key/session was used in this pass. The deterministic fallback and request validation were exercised only through existing unit tests.
2. **Signed-in Supabase flows.** No staging session was available. Migration 0009 was verified against local Postgres with the project’s Supabase emulation, not a hosted project.
3. **Real microphone voice commands.** The control compiles and the unsupported-browser path exists; no audio device was driven.
4. **Print / PDF / native share / WhatsApp handoff.** Buttons exist and call browser APIs; the OS dialogs were not opened.
5. **Screen-reader traversal and hardware keyboards on Android.** DOM semantics were inspected through the accessibility tree, not with TalkBack.
6. **Lighthouse score.** Not run; no score is claimed.
