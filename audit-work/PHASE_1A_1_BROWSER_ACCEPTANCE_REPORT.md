# RUCHI — Phase 1A.1 Browser Acceptance Report

**Date:** 11 November 2026
**Scope:** Browser acceptance verification only
**Branch / HEAD:** `main` / `9bb67bd0226d3d258589e26681e07a724ae04eb1`
**Overall decision:** **FAIL — critical correctness defects confirmed**

---

## 1. Executive summary

The Phase 1A engine fixes are present and several behaviours work in the real browser:

- Recipe detail shows optional ingredients with visible Included/Skipped controls.
- Optional choices and serving count are carried into cooking.
- Completion records the selected servings and whole-batch totals.
- Early exit does not create a completion.
- Partial nutrition warnings name the unresolved count ingredients.

However, the browser acceptance gate fails for two core user-visible reasons:

1. **The recipe-detail hero nutrition/cost card goes stale after optional and serving changes.** The prose and batch-cost lines update, but the prominent protein, kcal and ₹/serving summary can remain on the previous state for multiple transitions.
2. **Per-serving calories decrease when the batch is increased.** This directly violates the Phase 1A serving contract. Masala Omelette displays 285 kcal at 1 serving, 217 kcal at 2–3, and 200 at 4; Paneer Curry drops from 681 to 517; Dal Rice from 744 to 660; Cheese Maggi from 707 to 641.

A third acceptance gap is that ingredient quantities are not visible for missing ingredients, even while the section says “exact amounts”. That prevents browser verification of quantity scaling and the documented 1×/1.5× non-scalable rule.

The browser-control layer also failed to deliver real pointer and keyboard events; this is recorded separately as an environment limitation, not as an app pass.

---

## 2. Environment and browser details

| Item | Value |
|---|---|
| Repository | `/Users/madhu/Documents/ruchi` |
| Branch | `main` |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| Dev server | Started from the existing project: `npm run dev -- --port 3000` |
| Next.js | 15.5.28 |
| URL | `http://localhost:3000` |
| HTTP readiness | 200 before testing |
| Browser | Existing Chromium, incognito test context |
| Viewport | 1281 × 720 CSS px |
| Authentication | Guest session; no account required and none used |
| Guest data isolation | New incognito partition; no real account or production record touched |
| Server process | Started by this audit, stopped after testing |

The app was already available in old cached tabs on ports 3100/3210, but those ports refused new connections. A fresh dev server on 3000 was used instead.

### Browser input limitation

- `preview_click` reported successful coordinate clicks, but the page received **zero** `pointerdown`, `mousedown`, `mouseup` or `click` events, verified with a capture-phase DOM listener.
- `preview_press("Tab")` also delivered no `keydown`; focus stayed on `<body>`.
- React rendering and hydration were healthy, and programmatic DOM `.click()` activation reached the app handlers and changed screen state.
- Therefore physical mouse/keyboard acceptance is **BLOCKED by the browser-control tooling**. DOM activation was used to inspect the application’s rendered behaviour, and this limitation is called out in every relevant result.
- `preview_screenshot` could not capture because the tab was not drawn while the Freebuff window was minimized/covered. No screenshot file was fabricated.

---

## 3. Git baseline and final reconciliation

### Baseline

- Branch: `main`
- HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`
- Porcelain lines: 147
- Tracked modifications/deletions: 66
- Untracked files: 107
- Phase 1A report present: `audit-work/PHASE_1A_IMPLEMENTATION_REPORT.md`
- Phase 1A tests present: `src/lib/engine/__tests__/phase1a-nutrition.test.ts`, `src/lib/engine/__tests__/nutrition-reference.test.ts`

### Final

- Branch: `main`
- HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`
- Porcelain lines before the audit report: 147
- Tracked modifications/deletions: 66
- Untracked files before the audit report: 107
- Only new repository file: `audit-work/PHASE_1A_1_BROWSER_ACCEPTANCE_REPORT.md`
- `git diff --check` for Phase 1A source files: exit 0
- No source, test, configuration, dependency, database, environment, SEO or account file was modified by this audit.

The pre-existing uncommitted work remains untouched. The audit introduced guest browser-local test data only, in an incognito context.

---

## 4. Acceptance Test A — Optional ingredients

### A1. Cheese Maggi (`cheese-maggi`)

**Recipe:** Cheese Maggi
**Optional ingredients:** Onion, Tomato, Green chili
**Initial state:** all three visibly **Included**; 1 serving.
**Initial displayed summary:** 17 g protein · 707 kcal · ₹47 / serving.
**Initial prose:** 17 g protein · ₹47 / serving.
**Initial delivery line:** ₹47 per person · ₹47 whole batch.

**Action:** activated the visible Onion control from Included to Skipped.

**Actual:**
- Onion changed to `○ Skipped · not in kitchen` with `aria-pressed=false`.
- Prose changed to 16 g protein · ₹46 / serving.
- Prominent hero **did not change**: still 17 g · 707 kcal · ₹47 / serving.
- The page therefore showed two different answers for the same selection.

**Action:** re-included Onion.

**Actual:** all three optional controls returned to Included; prose returned to 17 g / ₹47. This part is consistent.

**Result:** **FAIL** for acceptance points 4 and 5 (nutrition and cost update everywhere). Points 1, 2, 3 and 6 pass; point 7 is covered by the handoff/completion evidence below.

### A2. Masala Egg Sandwich (`masala-egg-sandwich`)

**Recipe:** Masala Egg Sandwich
**Optional ingredients:** Green chili, Butter, Chaat masala
**Initial state:** all three visibly Included; 1 serving.
**Initial displayed summary:** 15 g protein · 521 kcal · ₹24 / serving.

**Action:** skipped Butter.

**Actual:**
- Butter changed to `○ Skipped` with `aria-pressed=false`.
- Delivery prose changed to ₹15 per person / ₹15 whole batch.
- Hero remained at **15 g · 521 kcal · ₹24 / serving**.

**Result:** **FAIL** for the same stale-summary reason. The second recipe confirms this is not a one-off.

**Observed screenshot evidence:** not persisted because only the report may be added; the DOM text above is the evidence.

---

## 5. Acceptance Test B — Serving scaling

### B1. Masala Omelette (`masala-omelette`)

| Servings | Hero kcal | Hero protein | Hero ₹/serving | Batch cost line | Exact-amount label |
|---:|---:|---:|---:|---:|---|
| 1 | 285 | 11 g | ₹15 | ₹15 total | 1 person |
| 2 | 285 (stale) | 11 g | ₹15 (stale) | ₹28 total | 2 people |
| 3 | 217 | 11 g | ₹14 | ₹43 total | 3 people |
| 4 | 217 (stale) | 11 g | ₹14 | ₹57 total | 4 people |

Per-serving calories fall **285 → 217 → 217 → 200** across the four states. The 2-serving and 4-serving hero states are also visibly stale.

### B2. Everyday Paneer Curry (`paneer-curry`)

| Servings | Hero kcal | Hero protein | Hero ₹/serving | Batch cost line |
|---:|---:|---:|---:|---|
| 1 | 681 | 25 g | ₹57 | ₹57 total |
| 2 | 681 (stale) | 25 g | ₹57 (stale) | ₹106 total |
| 3 | 517 | 24 g | ₹53 | ₹159 total |
| 4 | 517 | 24 g | ₹53 | ₹208 total |

The prose at 4 servings says 23 g protein while the hero still says 24 g. Per-serving calories fall from 681 to 517.

### B3. Dal Rice (`dal-rice`)

| Servings | Hero kcal | Hero protein | Hero ₹/serving | Batch cost line |
|---:|---:|---:|---:|---|
| 1 | 744 | 23 g | ₹32 | ₹32 total |
| 2 | 744 (stale) | 23 g | ₹32 (stale) | ₹52 total |
| 3 | 662 | 22 g | ₹26 | ₹78 total |
| 4 | 660 | 22 g | ₹26 | ₹98 total |

Per-serving calories fall from 744 to 660. The 2-serving hero is stale.

### B4. Cheese Maggi (`cheese-maggi`)

| Servings | Hero kcal | Hero protein | Hero ₹/serving | Batch cost line |
|---:|---:|---:|---:|---|
| 1 | 707 | 17 g | ₹47 | ₹47 total |
| 2 | 707 (stale) | 17 g | ₹47 | ₹93 total |
| 3 | 641 | 17 g | ₹47 | ₹140 total |
| 4 | 641 | 17 g | ₹47 | ₹187 total |

Per-serving calories fall from 707 to 641. At 2 servings the batch cost line reports ₹47 per person / ₹93 total while the hero still reports the 1-serving 707 kcal value.

### B results

| Check | Result | Evidence |
|---|---|---|
| Serving count visible | **PASS** | 1/2/3/4+ selector; selected state visible |
| Ingredient quantities update | **NOT VERIFIED / FAIL** | Only “exact amounts” label is visible; missing-ingredient rows show names, not quantities |
| Gram conversions consistent | **NOT VERIFIED** | No ingredient gram amounts visible in detail |
| Total calories/protein scale | **PARTIAL** | Batch cost scales; nutrition hero is stale and per-serving calories decrease |
| Cost uses same contract | **PARTIAL** | Prose batch cost updates; hero ₹/serving can remain stale |
| Per-serving values do not decrease | **FAIL** | 285→217→200; 681→517; 744→660; 707→641 |
| Non-scalable 1×/1.5× rule | **NOT VERIFIED** | Fixed quantities are not displayed to the user |

The user-facing “4+” label was observed for exactly four servings displayed as “4 people”; this is ambiguous but not the primary defect.

---

## 6. Acceptance Test C — Recipe-to-cooking handoff

**Recipe:** Cheese Maggi
**Configuration:** 3 servings; Tomato skipped; Onion and Green chili included.

**Browser actions:** selected 3 servings, skipped Tomato, activated Start cooking.

**Actual:**
- Cooking header showed **3** selected (`aria-pressed=true` for 3; 1/2/4 false).
- Cooking instruction showed **“Boil 600 ml water”**, scaling from the 400 ml two-serving baseline.
- The completion record later corresponded to the skipped-Tomato configuration (see Test D).
- The selected optional ingredients are not visibly listed in cooking mode, but their effect is present in the recorded totals.

**Repeat with a second serving count:** **NOT VERIFIED** in this audit. Time/tool input limits prevented a second full handoff run.

**Result:** **PASS for one 3-serving handoff**, with second-count repetition unverified.

---

## 7. Acceptance Test D — Cooking completion

**Recipe:** Cheese Maggi
**Configuration:** 3 servings; Tomato skipped.

**Action:** advanced to the final step and activated **I made it 🎉** once.

**UI confirmation:** “DINNER DONE” · Cheese Maggi · **16 g protein · 632 kcal** (per serving) · “Your first RUCHI meal.”

**Guest record read from the isolated incognito partition:**

```json
{
  "recipeId": "cheese-maggi",
  "servings": 3,
  "proteinG": 49,
  "calories": 1896,
  "cost": 134,
  "deliveryCompareCost": 120
}
```

**Independent expected calculation for 3 servings with Tomato excluded:**

- per serving: 632 kcal / 16 g protein
- whole batch: 1,896 kcal / 49 g protein
- whole-batch ingredient cost: ₹134

All values match exactly. All-optional-included would have been 1,923 kcal / 50 g, confirming the skipped Tomato was reflected. No real account was used. Only one guest record was created.

**Rapid double activation:** **NOT VERIFIED**. The final action was activated once; physical rapid-click testing was unavailable because pointer events were not delivered. This is not evidence of a guard failure.

**Result:** **PASS** for actual servings, whole-batch nutrition, cost, optional selection, and single-record creation. Duplicate activation remains unverified.

---

## 8. Acceptance Test E — Early exit

**Recipe:** Pani Puri (`pani-puri`)

**Actions:** Start cooking → advance to step 2 → activate Exit.

**Actual:**
- Cooking exited back to the Pani Puri detail screen.
- No celebration or “DINNER DONE” state appeared.
- Guest history remained at **one** record, the earlier Cheese Maggi completion.
- The recipe did not claim to have been completed.

**Result:** **PASS** for safe exit and no false completion. No new record was created.

---

## 9. Acceptance Test F — Partial nutrition estimates

### F1. Avial (`avial`)

**Visible warning:**

> “Partial estimate — Drumstick, Brinjal (eggplant), Curry leaves still need a verified piece weight. The numbers above exclude them.”

The warning appears directly below the hero nutrition/prose and before the serving selector. It names the unresolved ingredients and explicitly says the numbers exclude them. No unresolved count was presented as a gram weight. The hero remained at 350 kcal / 7 g protein at 1 serving.

**Result:** **PASS** for visibility, explanation, and no fabricated count weight.

### F2. Pani Puri (`pani-puri`)

**Visible warning:**

> “Partial estimate — Pani puri shells still need a verified piece weight. The numbers above exclude them.”

The warning is visible on the detail screen. The recipe also showed 5 g protein / 210 kcal at 1 serving; the unresolved shells are named rather than converted to one gram.

**Result:** **PASS** for detail-screen visibility and explanation.

### F limitations

- Partial-estimate messaging **inside cooking mode** was not verified because a partial recipe was not cooked through.
- Recipe-card partial labels were observed on the home/discover surfaces and are consistent with the detail warning.
- No screenshot could be captured because the browser tab was not drawn.

---

## 10. Defects

### D1 — Stale recipe-detail nutrition/cost summary

**Severity: Critical**
**Component:** Recipe detail hero/summary
**File:** `src/components/screens/MealDetailScreen.tsx`

**Reproduction (Cheese Maggi):**

1. Open Cheese Maggi at 1 serving.
2. Observe hero: 17 g / 707 kcal / ₹47.
3. Skip Onion.
4. Observe prose: 16 g / ₹46.
5. Observe hero unchanged: 17 g / 707 kcal / ₹47.

**Expected:** every displayed nutrition and cost value uses the same selected optional set and serving count.
**Actual:** the hero stays on the previous state; the prose updates. The same stale state occurs for Masala Egg Sandwich (Butter), Paneer Curry at 2 servings, Masala Omelette at 2 and 4, and Dal Rice at 2.

**Recommended fix:** derive the entire hero from the same `nutrition` and `costPerServing` objects used by the prose, or key the hero to `computeNutrition`/`computeCost` with `nutritionOptions` and `servings`. Do not read a static recipe snapshot in the hero.

**Not implemented in this audit.**

### D2 — Per-serving calories decrease as servings increase

**Severity: Critical**
**Components:** Serving scaling and nutrition display
**Files:** `src/lib/engine/units.ts`, `src/lib/engine/nutrition.ts`, detail display

**Observed:**

- Masala Omelette: 285 kcal (1) → 217 (2) → 217 (3) → 200 (4)
- Paneer Curry: 681 (1) → 517 (2–4)
- Dal Rice: 744 (1) → 660 (4)
- Cheese Maggi: 707 (1) → 641 (2–4)

**Expected:** increasing the batch must not reduce the per-serving value shown to the user, or the UI must explicitly explain that the per-serving figure changed and why.
**Actual:** the cap on non-scalable oil/spices plus fixed quantities creates a lower per-serving figure as the batch grows; the UI presents this as authoritative per-serving nutrition.

**Recommended fix:** separate batch-total scaling from the per-serving display contract, or define and visibly explain a stable per-serving model. Add browser-level tests that assert the exact displayed per-serving values for 1–4 servings.

**Not implemented in this audit.**

### D3 — Missing-ingredient quantities are not shown

**Severity: High**
**Component:** Recipe detail ingredient section
**File:** `src/components/screens/MealDetailScreen.tsx`

**Reproduction:** open any recipe with an empty kitchen; the section says “exact amounts · 4 people” but missing ingredients are listed only by name (e.g. “Instant noodles”, “Cheese”), with no “4 packets” or gram amount.

**Expected:** quantities are visible and change with serving count.
**Actual:** quantities are absent for missing ingredients, so the user cannot verify scaling or the non-scalable rule. This directly blocks acceptance B2/B3/B7.

**Recommended fix:** render `formatQuantity(ri, servings, ing)` beside every required missing ingredient, not only owned ingredients.

**Not implemented in this audit.**

### D4 — “4+” label for an exact four-serving state

**Severity: Low**
**Component:** Recipe detail serving selector

The selector says “4+” while the app behaves exactly as four servings and labels the ingredient section “4 people”. This is ambiguous. It does not affect the calculation.

---

## 11. Console and network observations

- No JavaScript exception or React error appeared during the tested detail, optional, serving, cooking, completion, or early-exit flows.
- No failed nutrition/cost network request was involved; these calculations are client-side.
- The only prior console 401 in the cached old tab was unrelated to this acceptance run and was not reproduced on the fresh port-3000 session.
- Browser input delivery itself failed without console errors: zero pointer/keyboard events reached the document.

---

## 12. Blocked and unverified scenarios

| Scenario | Status | Reason |
|---|---|---|
| Real mouse/keyboard click acceptance | **BLOCKED** | Browser-control tool delivered no pointer or keyboard events |
| Second recipe-to-cooking handoff serving count | **NOT VERIFIED** | Only 3-serving handoff completed within the audit window |
| Rapid double activation of final completion | **NOT VERIFIED** | Physical rapid-clicking unavailable; one completion was verified |
| Ingredient quantity scaling and 1×/1.5× rule | **NOT VERIFIED / FAIL** | Quantities are not displayed in the detail UI |
| Partial warning inside cooking mode | **NOT VERIFIED** | Partial recipe was not cooked through |
| Screenshot evidence | **BLOCKED** | Preview tab was not drawn while the window was minimized/covered |
| Real-account completion writes | **NOT TESTED** | Correctly avoided; only an isolated guest record was created |

---

## 13. Overall acceptance decision

# FAIL

The Phase 1A browser experience does not meet the acceptance bar:

- Optional changes update the prose but leave the prominent nutrition/cost summary stale.
- Per-serving calories decrease when servings increase, violating the stated serving contract.
- Ingredient quantities are not visible, preventing verification of quantity scaling.

The handoff, completion payload, early exit, and partial-estimate messaging work as intended. The critical display/calculation defects are enough to fail the phase.

No defects were fixed, no source or test files were changed, and no Phase 1A.2 or Phase 1B work was started.

**Awaiting explicit approval for the next phase.**
