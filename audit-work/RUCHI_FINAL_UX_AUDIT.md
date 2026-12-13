# RUCHI — Final UX Audit

Date: 2026-12-09
Method: live app on `http://127.0.0.1:3000` (dev build), 1440x900 and 390x844 browser viewports, DOM measurement for overflow, accessibility-tree snapshot for structure, plus the screenshots listed at the end.

## 1. What was fixed in this pass

### 1.1 Critical — recipe cards overlapped their own stats (desktop)
In the desktop row layout, the title, description and the stats block drew on top of each other in 3–4 column shelves, and long titles were clipped. `RecipeCard` now always uses the vertical layout: image, badges + time, title, description, stats, evidence note. Titles wrap instead of clipping.
Verified: `audit-work/final-1440-home-final.png` shows "Paneer Egg Bhurji" with `~34g PROTEIN ~486 KCAL ₹57 EST.` on separate lines, no overlap.

### 1.2 High — second intent badge could hide under the time pill
Badges and the time pill were absolutely positioned at opposite corners, so a dish with two labels (`HIGH PROTEIN` + `QUICK`) lost part of the second label. Both now sit in one flow row above the title.
Verified in the same screenshot: both labels are fully readable on every card.

### 1.3 High — cooking progress was lost on reload
Step progress was written only when the user tapped Exit. It now persists on every step change, so a refresh, an app switch or a killed tab returns to the same step.
Verified: reload during a cook returns to the same step and the same recipe.

### 1.4 High — timers restarted from zero after a reload
A running step timer now stores its deadline (`ruchi.timer.v1:<recipe>:<step>`), and on reload the remaining time is computed from the deadline, not from a stale seconds value. A paused timer restores its paused remainder.
Verified end to end: start timer, reload, resume — the countdown continues from the correct value.

### 1.5 Medium — partial nutrition looked exact
Cards that miss an ingredient's density showed a flat number that was in fact a floor value. The number now carries `~` when `nutritionGap` is set, next to an explanatory line that names the excluded ingredients.
Verified text: "Partial estimate — excluded: Mustard seeds, Cumin seeds +3 more (no density on record)."

### 1.6 Medium — Telugu "what should I cook" phrasings got no answer offline
The offline fallback did not recognise `dinner idea`, `i want dinner`, `i want lunch`, `em cook cheyachu`, `em vandali`, `cook cheyachu`, `వండాలి`, `ఏం చేయచ్చు`. All are now answered from the real kitchen state, with tests added in `src/lib/ai/__tests__/ask-ruchi.test.ts`.

### 1.7 Medium — one lint/type regression introduced by the timer fix, then corrected
The first version of the timer restore wrote state from the render phase and read `Date.now()` there. It is now a single effect guarded by a ref. `tsc` and `next lint` are both clean.

### 1.8 High — a reload showed the right time but left the timer stopped
`remaining` was restored from the stored deadline, but `running` was hardcoded to `false` on mount. The timer read correctly and did not count. Both pieces of state now come from one pure rule (`src/lib/cooking/timer.ts`): a running timer resumes from its deadline, a paused timer keeps its remainder, and an expired timer opens at 0:00 and stays stopped.
Verified through the real UI on Egg Rice, step 1 (2:00):
- start → reload → reopen: step 1, 1:36, counting, Pause visible.
- pause at 1:33 → reload → reopen: 1:33, Start visible (still paused), stored `{remaining:93, endsAt:null}`.
- deadline set in the past (expired while the tab was closed) → reload → reopen: 0:00, "time's up" state, stored key cleared, no completion recorded.
- step 2 timer started → reload → reopen: STEP 2 returned, 0:49 and counting (closed-tab time counted, no restart).
A focused unit test now covers the restore rule (`src/lib/cooking/__tests__/timer.test.ts`). Completion stays guarded by the per-session token and the once-per-day meal key, so a remount cannot log the same cook twice.

### 1.9 High — a confirmed grocery purchase could record ₹0
Tracing one purchase through the real UI (Grocery → Quick bill → Confirm) showed the ticket at ₹240 while the pantry and expense ledger recorded ₹0. Two causes:
- the confirm handler used the bill total, which is `null` when ANY listed line is unpriced — including a line left at quantity 0 — and `null` was written as 0;
- after confirmation the same trip was counted twice in the budget line (once as confirmed spend, once as the still-planned list).
Fixed with `confirmedTotalPaise` in `src/lib/household/grocery.ts`: only lines with quantity > 0 count; an unpriced line being bought blocks the confirmation with a message instead of undercounting it. The post-confirm ticket shows spend only.
Verified end to end from an empty ledger: 2 kg rice at ₹60/kg → ticket Total ₹120, Remaining budget ₹7,880 of ₹8,000, pantry 2 kg, one ₹120 expense, one ₹120 purchase record. Regression test: `src/lib/household/__tests__/confirmed-total.test.ts`.

### 1.10 Medium — "Protein unavailable" vs a meaningful partial value
Partial estimates now follow one rule on Home cards, recipe details and the planner summary:
- no substantiated value → the words **Protein unavailable** (never `0g` or a bare `—`);
- a meaningful partial value → `~14g` labelled **Protein (partial)**, with "covers only the measured ingredients" and the existing list of excluded ingredients;
- a complete value → the plain number.
Verified on the Home shelf: Maggi reads `~1g` / `PROTEIN (PARTIAL)` plus the coverage sentence; Egg Rice reads `~17g` / `PROTEIN (PARTIAL)`. A Maggi-style regression test is in `src/lib/food/__tests__/nutrition-display.test.ts`.

## 2. What was checked and found correct

- **No horizontal overflow** at 320, 360, 375, 390, 768 and 1440 px on Home, Discover, Kitchen, Profile, Grocery, Planner and Ask. Measured `documentElement.scrollWidth` equals `window.innerWidth` at 390 and 320.
- **Mobile navigation** is Home / Discover / Scan / Kitchen / Profile. Grocery and Planner are reached from Home links. This is intentional, not a dead end.
- **First run** with an empty kitchen: Home shows the starter shelf and the Ask entry, not an empty grid.
- **Allergy gate**: Start cooking blocks until the user confirms allergies in Profile. This matches the safety requirement.
- **Ask greeting after reload** reflects the stored kitchen. An earlier report of an "empty kitchen" greeting was a stale dialog left open before the ingredients were added; it is not a defect.
- **Resume after finish**: completing a cook clears the resume card, so Home does not offer a cook that is already done.

## 3. Remaining UX gaps

| Severity | Gap | Note |
|---|---|---|
| Medium | "~0g / ~14 kcal / ₹2" on Maggi-style dishes | Correct per recorded evidence, but reads as broken. Needs the density/piece-weight data work described in `RUCHI_REQUIREMENTS_AUDIT.md` F1. |
| Low | Ask fallback points to Home instead of ranking in the dialog | Users who stay in the dialog get a sentence, not a shortlist. |
| Low | No visible sync state for household data | Data is local only; a second device looks empty with no explanation. |
| Low | Timers do not ring when the tab is closed | The deadline is restored, but there is no notification while the tab is shut. |

## 4. Evidence
- `audit-work/final-1440-home-final.png` — Home, 1440x900, fixed cards and badges.
- `audit-work/final-1440-groceries.png` — Grocery calculator, 1440x900.
- `audit-work/final-1440-plan.png` — Meal planner, 1440x900.
- `audit-work/final-home-390.png` — Home at 390 px (earlier capture in this pass).
- `audit-work/final-home-1440-shelf-fixed.png` — "Cook with what you have" shelf after the card fix.
