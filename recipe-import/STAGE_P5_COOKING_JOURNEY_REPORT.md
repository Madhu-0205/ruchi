# STAGE P5 — COOKING JOURNEY REPORT

Date: 2026-12-26
App served at `http://127.0.0.1:3100/` from the production build.
**Physical cooking was not performed.** Nothing in this report is physical recipe validation.

## 1. Journey status

| Step | What was verified | Status |
|---|---|---|
| Ingredient photograph upload | Not exercised — no owner photographs supplied; Scan is gated by the unconfirmed-allergy state | **NOT VERIFIED** |
| Actual Gemini analysis | Not run — same reason; no fake or mocked result is counted as live | **NOT VERIFIED** |
| Ingredient confirmation | Not exercised (needs a real detection result) | **NOT VERIFIED** |
| Recipe recommendations | Automated audit of the existing engine: PASS (see `STAGE_P5_RECOMMENDATION_QUALITY_REPORT.md`). In-browser "Ask RUCHI what to cook" surface present; not exercised with a live AI call | PASS (automated) / **NOT VERIFIED (live)** |
| Missing ingredient details | Card and detail pages show "3 missing" / "MISSING n INGREDIENTS"; engine `missingCount` is 0 only for `CAN_COOK_NOW` | PASS (engine + UI) |
| Recipe detail | Browser verified at 1440 and 390 (Paneer Bhurji, Masala Omelette, Soya Pav Bhaji): hero image 4:3, title, description, total time, protein/kcal/cost estimates, cuisine/diet tags, ingredient list, sections, estimate disclaimer | PASS (browser, signed-out browsing) |
| Nutrition and serving adjustment | Browser: Paneer Bhurji servings 1 → 4 kept protein 22 g, changed kcal 438 → 412, kept time 15 m and cost ₹49/serving, selected pill updated. Text states "Quantities and estimated nutrition update instantly" and estimate disclaimer | PASS (browser, public reading) |
| Cooking mode | `Start cooking` button is disabled on every recipe detail page while allergy review is pending; banner explains why. Engine `evaluateCooking` block is covered by automated tests | **NOT VERIFIED (browser)** — blocked by unconfirmed allergy state; not bypassed |
| Step progression | Same block as cooking mode | **NOT VERIFIED** |
| Cooking completion | Same block | **NOT VERIFIED** |
| Actual completion history and statistics | Profile shows "Nothing marked cooked yet — your first meal will appear here." and local confirmed spend ₹0 of ₹8,000 budget | PASS (honest empty state) / **NOT VERIFIED (with real completions)** |

## 2. No fabricated activity

- No completion was recorded and no synthetic cooking activity was created.
- No savings, spend or nutrition value was fabricated. Profile figures are the existing empty-state values (budget ₹8,000, confirmed ₹0, remaining ₹8,000, projected ₹0, cost/meal "—").
- The "Start cooking" block is the application's honest state for unconfirmed allergies, not an error and not bypassed.

## 3. What is needed to finish the journey check

1. Owner signs in normally at `http://127.0.0.1:3100/` and completes the allergy review in Profile → Allergies.
2. Owner supplies real ingredient photographs (or the owner performs the journey in the open browser tab).
3. Then the agent can record: upload → live Gemini analysis → confirmation → recommendations → missing ingredients → recipe detail → serving change → cooking mode → step progression → completion → history/statistics.

## 4. Result

| Item | Status |
|---|---|
| Public browsing, recipe detail, estimates, serving adjustment | PASS |
| Recommended recipes, missing primaries, honest empty profile | PASS |
| Live upload → Gemini → confirmation → cooking → completion → history | **NOT VERIFIED** (blocked on owner sign-in, allergy review and photos) |
| Physical cooking validation | **NOT VERIFIED** (no cooking occurred) |
