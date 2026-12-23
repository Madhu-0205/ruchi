# RUCHI — Stage D.3 Live Recommendation Report

Date: 2026-12-23
Application URL: **http://127.0.0.1:3100/** (HTTP 200 after loopback restart)
Report scope: live authenticated scan journey + controlled failure handling + automated recommendation-quality verification

## 1. Live authenticated journey — NOT VERIFIED

No real owner sign-in, authenticated browser session, real owner ingredient photograph or live Scan submission occurred in this Stage D.3 session. No mock, synthetic fixture or test relay is counted as live success. In the 2026-12-23 owner acceptance session, the normal inline Profile sign-in form opened, but direct checks after the owner reported sign-in still showed the sign-in form, `activeOwner: local:unowned`, and the unreviewed allergy prompt. No credentials were entered by the agent. No owner photos were supplied, so **0 of 4** real photo journeys were observed. The public Home page was viewable in the preview browser, but that is not an authenticated session and does not satisfy the journey.

| # | Journey step | Live status | Evidence / gap |
|---:|---|---|---|
| 1 | Normal authentication | **NOT VERIFIED** | Normal sign-in form opened; owner reported completion, but page remained signed out (`local:unowned`); no credentials entered; no auth bypass. |
| 2 | Open Scan | **NOT VERIFIED** | Not exercised in an authenticated owner session. |
| 3 | Select/capture owner ingredient photograph | **NOT VERIFIED** | No owner photos supplied (0 of 4 combos); `tmp/paneer-curry.json` is a pre-existing recipe JSON fixture, not a photo or scan result, and was not used as evidence. |
| 4 | Submit through existing Gemini integration | **NOT VERIFIED** | No live API call submitted. |
| 5 | Inspect actual API result | **NOT VERIFIED** | No live API response. |
| 6 | Verify detected ingredient identities | **NOT VERIFIED** | No live detections; expected/detected/correct/incorrect/missed counts cannot be recorded honestly. |
| 7 | Verify canonical mapping | **NOT VERIFIED** | Only automated mapping tests run; no live mapping. |
| 8 | Review uncertain detections | **NOT VERIFIED** | Automated uncertainty tests pass; no live detections. |
| 9 | Confirm ingredients | **NOT VERIFIED** | No owner confirmations. |
| 10 | Inspect recipe recommendations | **NOT VERIFIED** | Engine audit below is automated, not live. |
| 11 | Inspect missing ingredients | **NOT VERIFIED** | Automated audit below only. |
| 12 | Open a recommended recipe | **NOT VERIFIED** | Not exercised in live session. |
| 13 | Verify corresponding image | **NOT VERIFIED** | Image coverage verified automatically; no live journey. |
| 14 | Inspect nutrition and estimated-value labeling | **NOT VERIFIED (live journey)** | Code/source and public Home browser checks pass; live recipe detail/serving/cooking path not exercised. |
| 15 | Adjust serving size | **NOT VERIFIED (live journey)** | Existing serving/nutrition tests pass; live adjustment not performed. |
| 16 | Start cooking | **NOT VERIFIED** | No cooking session started. |
| 17 | Complete cooking normally | **NOT VERIFIED** | No cooking completion performed; must not claim completion. |
| 18 | Verify expected completion state | **NOT VERIFIED** | No owner completion observed. |

**Journey fields:** Expected ingredients: not recorded — no live session. Detected ingredients: none observed. Correct/incorrect detections, missed ingredients, unresolved identities, user corrections, API failures, recommendation relevance, missing-ingredient accuracy, meal-role eligibility and allergy/diet eligibility in a live session: **all NOT VERIFIED**.

## 2. Automated / browser verification completed (not live proof)

### 2.1 Browser and UI estimated-nutrition communication

- **Browser (Home, fresh preview profile):** recipe cards rendered `est. protein` / `est. kcal` labels and `Est.` cost label (for example 24g EST. PROTEIN, 406 EST. KCAL, ₹52 EST.); the hero panel showed “Nutrition and cost are estimates.”; the footer showed “Nutrition and cost are estimates, not medical or financial advice.”
- **Source review / code changes:** `RecipeCard` labels nutrition `est. protein` / `est. kcal`; `MealDetailScreen` retains “Nutrition is an estimate, not a lab report.” and serving scaler now says “Quantities and estimated nutrition update instantly”; `CookingMode` completion shows “Nutrition figures are estimates, not lab-verified values.”; `MealPlannerScreen` says all nutrition and cost figures are estimates; `RecipeStory` labels protein `(estimate)`; `ThaliBuilderScreen` labels protein `(est.)`; recommendation `whyThis` protein reasons now say `(estimate)`.
- **Limit:** these were source-inspected and (for Home cards/hero/footer) browser-viewed; cooking mode and serving scaler were not exercised in an authenticated browser session. Real authenticated live verification remains **NOT VERIFIED**.

### 2.2 Recommendation quality audit — real engine, automated inputs (not owner photos)

These runs call the existing deterministic engine/policy directly with confirmed canonical ingredient IDs. They are automated verification of recommendation behavior, not live scan proof.

| Case | Confirmed ingredient IDs | Observed result | Assessment |
|---|---|---|---|
| A. Paneer staples | paneer, onion, tomato, green-chili, coriander-leaves, ginger-garlic, turmeric, chili-powder, garam-masala, curd, oil, salt, cumin | 3 primary results: `paneer-bhurji` (CAN_COOK_NOW, core 3/3), `masala-chaas` (CAN_COOK_NOW, core 1/1), `paneer-masala` (CAN_COOK_NOW, core 3/3); no missing primary ingredients on returned results | Relevant; confirmed ingredients only; no assumed quantities. |
| B. Bharli Vangi full set | brinjal, dry-coconut, sesame-seeds, onion, tomato, peanut, goda-masala, turmeric, chili-powder, tamarind, jaggery, oil, salt, water, coriander-leaves | `bharli-vangi` returned first: CAN_COOK_NOW, complete, core 10/10; `baingan-bharta` second | Correctly uses tamarind as confirmed canonical ingredient; no missing items. |
| B2. Bharli Vangi missing tamarind | same set minus tamarind | `bharli-vangi` is excluded from primary recommendations; `matchRecipes` marks it ONE_OR_FEW_AWAY, core 9/10, missing `tamarind`; `nearRecipes` lists `bharli-vangi:tamarind` | Missing primary ingredient reported accurately; no unsupported inventory quantity assumed. |
| C. Flaxseed Garlic Chutney contexts | flaxseeds, garlic, sesame-seeds, cumin, chili-powder, salt | `meal` context: 0 recommendations; `condiment` context: 1 (`flaxseed-garlic-chutney`, CAN_COOK_NOW, condiment); `side` context: 0 | Correct role distinction; condiment is not pushed as a meal. |
| D. Zero/limited kitchen | salt, oil | 0 recommendations | Honest no-eligible result; no filler. |
| E. Allergy hard exclusions | direct `evaluateRecipe` checks | bharli + sesame → excluded `allergen` (“Contains sesame.”); flax + sesame → excluded; bharli + peanut → excluded (“Contains peanut.”); paneer bhurji + milk → excluded (“Contains milk & dairy.”); flax vegetarian no allergies → allowed | Allergen hard gate preserved after recipe corrections. |
| F. Preference/diet gates | direct `evaluateRecipe` checks | `soya-chunk-pulao` with `needs_review` → excluded `preferences_review_required`; chicken with vegetarian → excluded `diet`; broad milk-allergy recommendation top 3 contained no dairy recipes (`veggie-loaded-maggi`, `maggi-masala`, `chilli-garlic-maggi`) | Fail-closed review and diet/allergy exclusions hold. |
| G. Meal roles | role-context checks | flax condiment: meal false / condiment true; thecha condiment: meal false / condiment true; sambhar premix: meal false / premix true; dahi tadka side: meal false / side true; barfi dessert: meal false / dessert true; badam milk beverage: meal false / beverage true | Complete meals distinguished from snacks, sides, condiments, desserts, beverages and premixes. |
| H. Nutrition uncertainty | engine `computeNutritionBreakdown` | `bharli-vangi` complete, availability all `estimated`, per serving 241 kcal/P5/C24/F16/fiber8.9; `flaxseed-garlic-chutney` complete, all `estimated`, 54 kcal/P2/C4/F4/fiber2.4; `paneer-bhurji-rice-raita` complete, all `estimated`, 637 kcal/P29/C62/F30/fiber3.7 | Engine preserves estimated classification; UI labels above communicate it. |

Automated recommendation-quality test run: **9 files, 165 tests passed** (`match.test`, `match-grounding`, `match-product-flow`, `match-substitutions`, `core-experience`, `allergen-policy`, `allergy-preferences`, `nutrition-availability`, `stage-d`). No parallel recommendation engine was added and no reproducible expansion-related defect required an engine change; only nutrition-estimate wording in `whyThis` was updated.

## 3. Failure handling — controlled tests vs live observation

Controlled test run: **8 files, 78 tests passed** (`vision-failures`, `vision-fallback`, `provider-errors`, `scan-auth-errors`, `analyze-ingredients route`, `scan/phase`, `scan/confirm`, `scan/photo-access`). Live failures were not reproduced because no authenticated live scan was run.

| Failure scenario | Controlled / simulated status | Evidence | Observed live status |
|---|---|---|---|
| Blurry photograph | **PASS (controlled contract)** | Vision prompt: only include reasonably identifiable foods; “If nothing is clearly identifiable, return an empty ingredients array”; route accepts empty list; UI renders nothing-found (vision-fallback tests). No blurry-image live run. | **NOT VERIFIED** |
| Non-food photograph | **PASS (controlled contract)** | Prompt excludes plates/utensils/non-food and returns empty if nothing identifiable; route treats empty as valid, not an error; screen maps empty to nothing-found. | **NOT VERIFIED** |
| Unknown ingredients | **PASS (controlled)** | `vision-failures`: “unmappable model names stay uncertain, never invent ids”; “the catalog fence cannot be bypassed by the model”; unmapped names become confirmable rows. | **NOT VERIFIED** |
| Ambiguous ingredients | **PASS (controlled)** | `visionAnalysisToRows preserves uncertain guesses`; all-uncertain analysis still yields confirmable rows, never dropped or invented. | **NOT VERIFIED** |
| Empty analysis results | **PASS (controlled)** | Route test “treats an empty ingredient list as a valid answer, not an error”; service records `no-ingredients-detected`; UI shows nothing-found, not scanner unavailable. | **NOT VERIFIED** |
| API timeout | **PASS (controlled)** | Route test returns 504 `timeout`; provider error classifier maps timeout/aborted operation; client maps 504 to provider-unavailable/busy. | **NOT VERIFIED** |
| API rate limit | **PASS (controlled)** | Route test returns 429 `rate-limited` without fallback retry; provider classifier maps quota/RESOURCE_EXHAUSTED to 429; client maps 429 to rate-limited / scanner-busy. | **NOT VERIFIED** |
| Expired authentication | **PASS (controlled)** | Route returns 401 without verified session; `scan-auth-errors` distinguishes signed-out prompt from signed-in `session-expired`; photo-access maps expired session to sign-in recovery. | **NOT VERIFIED** |
| No eligible recipes | **PASS (automated)** | `match-grounding` TEST 7: zero eligible recipes → empty primary results, never filler; audit with only salt/oil returned 0 recommendations. | **NOT VERIFIED** |
| Missing primary ingredients | **PASS (automated)** | `core-experience` nearRecipes surfaces honest missing list; `match-grounding` one-core-missing → ONE_OR_FEW_AWAY; audit bharli minus tamarind → missing `tamarind`, not in primary results. | **NOT VERIFIED** |

Additional controlled gates passed: route rejects unsupported MIME types, oversized uploads, non-multipart bodies and missing/invalid images before provider spend; invalid model JSON maps to invalid-response (not fake success); provider capacity failures retry/fallback as configured.

## 4. Status summary

| Area | Status |
|---|---|
| Real authenticated owner journey (18 steps, ≥4 real photo combinations) | **NOT VERIFIED** — owner sign-in, owner photos and completion have not occurred. |
| Automated recommendation engine quality | **PASS** — 165 focused tests + audit cases; confirmed canonical ingredients, honest missing primaries, no unsupported quantities, allergy/diet hard exclusions, meal-role/side contexts, nutrition uncertainty. |
| Controlled failure handling (10 scenarios) | **PASS (controlled)** — 78 tests; **observed live failures NOT VERIFIED**. |
| Browser Home estimated-nutrition communication | **PASS (public Home, fresh preview profile)** — not an authenticated journey. |
| Cooking completion | **NOT VERIFIED** — no owner workflow completed; no completion claimed. |

**Conclusion:** The existing engine behaved correctly in automated tests and controlled audits. The live image-to-recommendation acceptance requirement is **NOT VERIFIED** and must not be marked passed until the owner signs in normally and the app shows the signed-in account, completes normal allergy review, submits at least four real ingredient photo combinations through Scan, inspects the actual API results and recommendations, and (for the completion criterion) completes a cooking workflow normally. In the 2026-12-23 owner session, owner visual approval of all 37 images was obtained, but sign-in remained unverified and **0 of 4** live journeys were observed.
