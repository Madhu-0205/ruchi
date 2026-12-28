# RUCHI Master QA — Cooking and Recipe Flow Audit

Date: 2026-12-27. Browser run: headless Chrome at 390×844 with a fresh guest profile, reduced motion, automated real DOM clicks on the production build. Evidence: `evidence/cooking/` (10 screenshots + `cooking-results.json`). All 30 checks pass after MQA-05.

## Recipe detail

| Criterion | Status | Evidence |
|-----------|--------|----------|
| Correct recipe ID/title/photo/description | PASS | Paneer Bhurji checked |
| Invalid recipe state | PASS | “We couldn't find that recipe” + Back / Go to Home |
| Servings selection 1–6 | PASS | 1 → 2 updated quantities, nutrition and URL |
| Start Cooking enabled when allergy status confirmed none | PASS | Guest confirmed “I have no allergies” |
| Start Cooking disabled when preferences need review | PASS | Banner + disabled button |
| Allergy review returns to same recipe/servings | PASS | Real click flow |
| Recipe sticky CTA aligned to viewport bottom | PASS | 320–768 confirmed in visual matrix |
| All 230 recipe records and image mappings | PASS (automated) | Dataset/manifest tests pass |

## Cooking lifecycle (all exercised in browser)

| Step | Status | Evidence |
|------|--------|----------|
| Start cooking enters step 1 of 6 | PASS | URL `?screen=cooking&id=paneer-bhurji&servings=2`; title “Crumble the paneer” |
| Next step | PASS | Step 1 → 2 (“Cumin sizzle”) → 3 (“Onion down”) → … → 6 (“Finish”) |
| Previous step | PASS | Step 2 → 1; Back returns correctly |
| Timer start / countdown | PASS | 3:00 → 2:59 |
| Timer pause | PASS | 2:59 remained 2:59 after 1.2s |
| Timer reset / cancel | PASS | Returned to 3:00 and Start button |
| Help overlay opens | PASS | “While you cook” sheet + Close help control |
| Help overlay dismissed by browser Back | PASS | Sheet closed, stayed on Step 3 |
| Help overlay closed by its X button | PASS | Closed, stayed on Step 3 |
| Substitution overlay opens | PASS | “Don't have it?” sheet with recipe swaps |
| Substitution dismissed by browser Back | PASS | Closed, stayed on Step 3 |
| Substitution closed by its X button | PASS | Closed, stayed on Step 3 |
| Stop confirmation opens | PASS | Dialog “Stop cooking?” with Keep cooking / Stop cooking |
| Stop dialog dismissed by browser Back | PASS | Dialog closed, stayed on Step 3 |
| Stop dialog Keep cooking | PASS | Closed, stayed on Step 3 |
| Refresh during cooking | PASS | Reload restored Step 3 of 6 and running timer (2:59) |
| Exit returns to same recipe and servings | PASS | `?screen=meal&id=paneer-bhurji&servings=2` |
| Start again after Exit resumes saved Step 3 | PASS | “Onion down” restored |
| Confirmed Stop returns to recipe (MQA-05) | PASS after fix | Before fix returned to Step 1; now returns to recipe |
| Start again after Stop begins fresh at Step 1 | PASS | Paused cook was cleared |
| Completion after last step | PASS | “I made it 🎉” shows completion view once |
| Duplicate completion guard | PASS | Double-click produced one completion view and one recorded meal |
| Completion button label | PASS | “Back to home” |
| Back to home destination | PASS | URL `/` |
| Browser Back after completion | PASS | Returned to recipe, not Cooking Mode |
| Browser Forward after completion | PASS | Returned to Home, not Cooking Mode |
| No runtime exceptions | PASS | 0 exceptions in 30 checks |

## Defect fixed

MQA-05: confirming Stop while the stop overlay was open popped only the overlay history entry, re-rendered Cooking Mode at step 1 and kept the user in cooking. Fixed in `back()` by skipping the overlay and route entry (`history.go(-2)`). See DEFECT_REGISTER.md and REPAIR_CHANGELOG.md.

## No data changes

Recipes, ingredients, nutrition, allergies, dietary policy and authentication architecture were not changed.
