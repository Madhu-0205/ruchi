# RUCHI — Phase 1A.3 Browser Acceptance Report

**Date:** 11 November 2026  
**Scope:** Real-browser acceptance audit only  
**Branch:** `main`  
**HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1`  
**Overall verdict:** **FAIL — critical cooking-step content defect confirmed**

---

## 1. Executive summary

The Phase 1A.2 display and quantity fixes are present and were exercised with real browser input:

- Nutrition-band values changed immediately after optional-ingredient and serving changes. No stale band values were observed.
- Required missing ingredients displayed scaled quantities and units at 1–4 servings.
- Unresolved brinjal displayed as a count (`½`), not fabricated grams, with the partial-estimate warning.
- Selections reached cooking mode: 3 servings and skipped optionals were retained.
- Completion recorded the expected selected servings, whole-batch nutrition and cost.
- Early exit created no completion.
- A real double-click completion attempt created one record, not two.

However, a critical unrelated cooking-mode defect was reproduced on two recipes:

- The step counter advances correctly (`Step 2 of 3`, `Step 3 of 3`, `Step 4 of 4`), but the heading and body remain on the earlier step.
- With Cheese Maggi, step 2 and step 3 both still showed step 1’s “Cook the noodles” content after waiting.
- With Masala Egg Sandwich, the final step showed a blank content area between the progress bar and the completion action.

This is not the Phase 1A.2 Nutrition band. It is a visible cooking-flow failure and violates the requirement that cooking-mode navigation remain consistent. Because a critical browser behaviour fails, Phase 1A.3 is **FAIL**, not a conditional pass.

No source, test, configuration, database, dependency or auth files were changed. Only this report was added.

---

## 2. Git baseline and final reconciliation

### Baseline before audit

- Branch: `main`
- HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`
- Status entries: **153**
- Tracked changes: **67**
- Untracked files: **112**
- Phase 1A.2 report present
- Phase 1A.1 browser report present

### Final after audit

- Branch: `main`
- HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`
- Status entries: **154**
- Tracked changes: **67**
- Untracked files: **113**
- Only new retained repository file: `audit-work/PHASE_1A_3_BROWSER_ACCEPTANCE_REPORT.md`

Temporary screenshot files captured during inspection were removed before final reconciliation so the audit remained report-only. No tracked application file changed. `git diff --name-only` remained at the baseline count of 67.

---

## 3. Browser and runtime environment

| Item | Value |
|---|---|
| Repository | `/Users/madhu/Documents/ruchi` |
| Dev server | Existing project, `npm run dev -- --port 3000` |
| Readiness | HTTP 200 |
| Next.js | 15.5.28 |
| URL | `http://localhost:3000` |
| Browser | Packaged local Chromium, visible Preview tab |
| Viewport | 1281 × 720 CSS px class |
| Authentication | Local guest/unowned store; no real account used |
| Browser partition | Existing local browser profile; guest data only |
| Input delivery | **Confirmed**: pointerdown, mousedown, mouseup, click and keyboard events reached the page |

Real-input counters at the end of the run included **56 clicks, 54 pointerdown events, 54 mousedown events and 3 keydown events**. Tab moved focus to a visible control and Enter toggled the focused optional ingredient. Programmatic DOM activation and React state mutation were not used as substitutes for user input.

---

## 4. Test execution details

### Test A — Nutrition band updates immediately

Recipes exercised: Cheese Maggi, Masala Egg Sandwich, Paneer Curry.

- Opened each recipe through real card clicks.
- Recorded the visible band values.
- Clicked optional controls.
- Re-included the optional ingredient.
- Changed servings with real clicks.
- Used Tab + Enter on the Tomato optional control to verify keyboard activation.
- Repeated changes across 1–4 servings.

### Test B — Serving and quantity consistency

Recipes exercised at 1, 2, 3 and 4 servings:

- Masala Omelette
- Paneer Curry
- Dal Rice
- Cheese Maggi

The required missing-ingredient list was read after each serving change. Cost-per-serving and whole-batch cost were compared where the UI displayed both.

### Test C — Missing ingredients and unresolved state

- Dal Rice: required quantities at 1–4 servings.
- Masala Omelette: required quantities at 1–4 servings.
- Baingan Bharta: unresolved brinjal count and partial-estimate warning.

### Test D — Recipe-to-cooking handoff

- Masala Egg Sandwich: 3 servings, Butter skipped.
- Cheese Maggi: 3 servings, Tomato skipped.

### Test E — Completion

- Masala Egg Sandwich completion.
- Cheese Maggi completion.
- Read-only local persistence inspection via `ruchi.store.v2`.

### Test F — Early exit and duplicate completion

- Masala Omelette: start, advance one step, use Exit.
- Cheese Maggi: real double-click on final completion action.

### Test G — Visual, keyboard and console

- Inspected rendered screenshots at detail, cooking and completion states.
- Verified keyboard focus movement and Enter activation.
- Read console/network logs after interactions.

---

## 5. Test results table

| ID | Test | Recipe | Result |
|---|---|---|---|
| A1 | Optional skip/reinclude updates band | Cheese Maggi | **PASS** |
| A2 | Optional skip updates band | Masala Egg Sandwich | **PASS** |
| A3 | Optional skip updates band | Paneer Curry | **PASS** |
| A4 | Keyboard optional activation | Cheese Maggi (Tomato) | **PASS** |
| A5 | Serving changes update band | Cheese Maggi | **PASS** |
| B1 | 1–4 serving consistency and quantities | Masala Omelette | **PASS** |
| B2 | 1–4 serving consistency and quantities | Paneer Curry | **PASS** |
| B3 | 1–4 serving consistency and quantities | Dal Rice | **PASS** |
| B4 | 1–4 serving consistency and quantities | Cheese Maggi | **PASS** |
| C1 | Missing quantities at 1–4 | Dal Rice / Masala Omelette | **PASS** |
| C2 | Unresolved count and warning | Baingan Bharta | **PASS** |
| D1 | 3-serving + optional handoff | Masala Egg Sandwich | **PARTIAL — selections retained; step body later failed** |
| D2 | 3-serving + optional handoff | Cheese Maggi | **PARTIAL — selections retained; step body failed** |
| E1 | Completion totals | Masala Egg Sandwich | **PASS** |
| E2 | Completion totals | Cheese Maggi | **PASS** |
| F1 | Early exit adds no record | Masala Omelette | **PASS** |
| F2 | Rapid repeated completion | Cheese Maggi | **PARTIAL — one record created; double-click tool delivered one recorded activation** |
| G1 | Keyboard focus/activation | Cheese Maggi | **PASS** |
| G2 | Cooking step navigation | Both cooked recipes | **FAIL** |
| G3 | No app console errors | Whole run | **PASS** |

---

## 6. Nutrition-band observations

### Cheese Maggi — 1 serving

| State | Protein | Calories | Cost |
|---|---:|---:|---:|
| All optionals included | 17 g | 641 kcal | ₹47 |
| Onion skipped | **16 g** | **629 kcal** | **₹45** |
| Onion re-included | **17 g** | **641 kcal** | **₹47** |

The band changed immediately on both pointer clicks. The older stale values observed in Phase 1A.1 (17 g / 707 kcal / ₹47) did not reappear.

Keyboard check: Tab moved focus to the Tomato optional control; Enter changed it to Skipped and the band changed to **16 g / 632 kcal / ₹45**. Pressing Enter again restored **17 g / 641 kcal / ₹47**.

### Masala Egg Sandwich — 1 serving

| State | Protein | Calories | Cost |
|---|---:|---:|---:|
| All optionals included | 15 g | 401 kcal | ₹19 |
| Butter skipped | **15 g** | **348 kcal** | **₹15** |

The band updated immediately. No layout clipping or stale number was observed.

### Paneer Curry — 1 serving

| State | Protein | Calories | Cost |
|---|---:|---:|---:|
| Curd included | 24 g | 519 kcal | ₹53 |
| Curd skipped | **23 g** | **504 kcal** | **₹51** |

The band updated immediately. Re-inclusion was then performed before serving tests.

---

## 7. Serving and ingredient quantity observations

### Masala Omelette

| Servings | Protein | Calories | ₹/serving | Missing quantities | Batch cost shown |
|---:|---:|---:|---:|---|---:|
| 1 | 11 g | 219 | ₹14 | Eggs 1½; Onion ¼ medium; Tomato ½ small | ₹14 |
| 2 | 11 g | 217 | ₹14 | Eggs 3; Onion ½ medium; Tomato 1 small | ₹28 |
| 3 | 11 g | 217 | ₹14 | Eggs 4½; Onion ¾ medium; Tomato 1½ small | ₹43 |
| 4 | 11 g | 200 | ₹14 | Eggs 6; Onion 1 medium; Tomato 2 small | ₹57 |

The 3- and 4-serving states displayed: “Oil and seasonings are capped at 1.5× for larger batches, so per-serving values can differ slightly.”

### Paneer Curry

| Servings | Protein | Calories | ₹/serving | Missing quantities |
|---:|---:|---:|---:|---|
| 1 | 24 g | 519 | ₹53 | Paneer 100 g; Onion ½ medium; Tomato 1 small |
| 2 | 24 g | 517 | ₹53 | Paneer 200 g; Onion 1 medium; Tomato 2 small |
| 3 | 24 g | 517 | ₹53 | Paneer 300 g; Onion 1½ medium; Tomato 3 small |
| 4 | 23 g | 476 | ₹52 | Paneer 400 g; Onion 2 medium; Tomato 4 small |

### Dal Rice

| Servings | Protein | Calories | ₹/serving | Missing quantities | Batch cost shown |
|---:|---:|---:|---:|---|---:|
| 1 | 22 g | 662 | ₹26 | Toor dal 60 g; Rice 100 g; Tomato ½ small; Ghee ½ tbsp | ₹26 |
| 2 | 22 g | 660 | ₹26 | Toor dal 120 g; Rice 200 g; Tomato 1 small; Ghee 1 tbsp | ₹52 |
| 3 | 22 g | 661 | ₹26 | Toor dal 180 g; Rice 300 g; Tomato 1½ small; Ghee 1½ tbsp | ₹78 |
| 4 | 22 g | 640 | ₹25 | Toor dal 240 g; Rice 400 g; Tomato 2 small; Ghee 1½ tbsp | ₹98 |

`₹78 ÷ 3 = ₹26`; `₹98 ÷ 4 = ₹24.5 → ₹25`. The displayed per-serving costs follow whole-batch cost divided by servings.

### Cheese Maggi

| Servings | Protein | Calories | ₹/serving | Missing quantities |
|---:|---:|---:|---:|---|
| 1 | 17 g | 641 | ₹47 | Instant noodles 1 packet; Cheese 1 |
| 2 | 17 g | 641 | ₹47 | Instant noodles 2 packet; Cheese 2 |
| 3 | 17 g | 641 | ₹47 | Instant noodles 3 packet; Cheese 3 |
| 4 | 17 g | 624 | ₹47 | Instant noodles 4 packet; Cheese 4 |

The small per-serving decrease from 641 to 624 at four servings is the documented seasoning cap, visibly explained at 3–4 servings. It was not treated as an unexplained inconsistency.

Batch nutrition is not displayed on the detail screen, so a direct browser check of “batch nutrition ÷ servings” was only possible through completion records, not the detail band.

---

## 8. Missing-ingredient observations

- Dal Rice showed grams and spoon quantities at every serving count; the same quantities scaled consistently.
- Masala Omelette showed count-based quantities such as `1½ Eggs`, `¼ medium Onion`, `½ small Tomato`.
- Cheese Maggi showed `packet` counts and cheese counts.
- Optional ingredients remained in the separate Included/Skipped panel and were not mixed into the required missing list.
- Baingan Bharta showed `Brinjal (eggplant) ½` and the visible warning:

> Partial estimate — Brinjal (eggplant) still need a verified piece weight. The numbers above exclude them.

No fabricated gram value appeared for brinjal.

---

## 9. Cooking handoff results

### Masala Egg Sandwich

Configuration: **3 servings**, **Butter skipped**.

- Cooking header: `Cooking for 3` was pressed.
- Step 1 was correct: “Beat 4½ eggs…” — scaled from the 3-egg baseline.
- The selected serving count was not overwritten.
- Completion record confirmed Butter was excluded through the totals.
- The selected optionals are not visibly enumerated inside cooking mode, so exclusion was confirmed from the completion record, not from a cooking-screen list.

### Cheese Maggi

Configuration: **3 servings**, **Tomato skipped**.

- Cooking header: `Cooking for 3` was pressed.
- Step 1 correctly showed “Boil 600 ml water” (400 ml × 1.5).
- Completion record matched the skipped-Tomato configuration.
- Optional ingredients are not visibly listed in cooking mode.

### Critical cooking-step defect

The step counter advanced, but the step body did not:

| Recipe | Counter | Observed body |
|---|---|---|
| Cheese Maggi | Step 2 of 3 | Still “Cook the noodles” / step-1 text |
| Cheese Maggi | Step 3 of 3 | Still “Cook the noodles” / step-1 text |
| Masala Egg Sandwich | Step 4 of 4 | Blank content area; no heading/text |

The Cheese Maggi check was repeated after a 600 ms wait and the stale body persisted. The Masala Egg Sandwich final-step screenshot showed the counter and progress bar but an empty content region above the footer.

This is a critical cooking-mode navigation/visual regression. It prevents the user from reading the instructions they are supposed to follow.

---

## 10. Completion, early exit and duplicate results

### Masala Egg Sandwich completion

Configuration: 3 servings, Butter skipped.

- Completion UI: **15 g protein · 346 kcal** per serving.
- Local read-only record: `servings: 3`, `proteinG: 46`, `calories: 1039`, `cost: 46`, `deliveryCompareCost: 160`.
- `1039 ÷ 3 = 346.33 → 346`; `46 ÷ 3 = 15.33 → 15`.
- Butter exclusion is reflected in the recorded cost.

### Cheese Maggi completion

Configuration: 3 servings, Tomato skipped.

- Completion UI: **16 g protein · 632 kcal** per serving.
- Local read-only record: `servings: 3`, `proteinG: 49`, `calories: 1896`, `cost: 134`.
- `1896 ÷ 3 = 632`; `49 ÷ 3 = 16.33 → 16`.

### Early exit

Started Masala Omelette, advanced one step, then used the visible Exit control.

- Returned to the recipe detail.
- History count remained **2**.
- No new completion record was created.

### Duplicate completion

Used a real double-click on “I made it 🎉” for Cheese Maggi.

- Only one Cheese Maggi completion record was present afterward.
- Event instrumentation recorded one completion activation reaching the interface; therefore this is evidence of no duplicate on that activation, but not a conclusive high-frequency stress test.

No database inspection was performed. The only persistence evidence is the browser-local `ruchi.store.v2` read-only inspection.

---

## 11. Console, network and accessibility observations

- No application JavaScript exception or React error appeared during the tested interactions.
- Console output consisted of Fast Refresh logs and RUCHI debug analytics events.
- Network failures were limited to aborted Fast Refresh/RSC requests, not nutrition or completion requests.
- Tab moved focus to a visible optional control, and Enter activated it.
- No clipped text or overlapping controls were observed in the detail screenshots.
- The cooking-step body failure is also an accessibility failure because the accessible content remains stale or absent.

---

## 12. Screenshots and evidence references

Temporary screenshots were captured and inspected for:

- Initial Cheese Maggi state
- Cheese Maggi with Onion skipped
- Cheese Maggi at 4 servings
- Masala Omelette at 1 serving
- Dal Rice at 2, 3 and 4 servings
- Cooking step 4 blank state
- Completion screen
- Post-exit detail
- Baingan Bharta unresolved warning

They were removed after inspection to honor the audit-only rule that only the report be added. The DOM text, event counters, history JSON excerpts and screenshot observations above are the retained evidence.

---

## 13. Blocked tests and limitations

| Item | Status | Note |
|---|---|---|
| Exhaustive keyboard-only flow | PARTIAL | Tab + Enter verified on one optional control; not every control was keyboard-tested |
| Rapid multi-click duplicate stress | PARTIAL | Real double-click created one record; tool delivered one recorded activation |
| Real-account/database persistence | NOT TESTED | Guest local persistence only; no DB writes or reads |
| Batch nutrition values in detail | NOT DISPLAYED | Completion gave batch totals; detail shows per-serving |
| Cooking step body | **FAIL** | Counter advances, content stale or blank |
| Screenshot retention | NOT RETAINED | Temporary evidence removed to keep repository report-only |

---

## 14. Final verdict

# FAIL

The Phase 1A.2 nutrition-band, serving-quantity and missing-quantity fixes pass the browser checks performed. The critical cooking-flow regression fails Phase 1A.3:

- The step counter advances.
- The step heading and body remain stale on intermediate steps.
- The final step can render an empty content area.

A blocked or partial check is not a pass. The application is not accepted for Phase 1A.3. No defect was fixed during this audit, and no Phase 1B, recipe expansion, deployment, auth or database work was performed.

**Awaiting explicit approval for the next phase.**
