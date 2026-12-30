# RUCHI — V3.1 IMPLEMENTATION AND INDEPENDENT VERIFICATION

Date: 2026-12-30
Branch: `main`
HEAD: `944bc1377919ab9d7d26b5fd4a50b08b60a537ba`

## Verdict: NOT ACCEPTED (partial implementation)

Per the V3.1 acceptance rule, this is not PASS WITH CONDITIONS. Major
independently verifiable defects were implemented and verified, but the full
required matrix (7 viewports × 15 screens, complete navigation matrix,
Start/Confirm-allergy prep sheet browser flow, full ~200 separate regression
cases) is not complete. Details are listed under "Remaining defects and
unverified items".

---

## 1. What actually changed — V3 vs V3.1

| Area | Before V3.1 | Actual V3.1 change |
|---|---|---|
| V3 work | 10 documents under `recipe-import/kitchen-intelligence-v3/`; production V3 change was only one regex fix in `adaptInstructionForPlan` (`readiness.ts`). `MealDetailScreen` used presence-only `inventory.map(i => i.ingredientId)`. | Quantity-aware readiness implemented and wired to the real household pantry. |
| Recipe-to-kitchen | Presence-only IDs; no quantities, expiry, or deficits. | Required vs available vs shortfall, expired exclusion, quantity-unknown confirmation, multiple batches, unit conversion, grocery deficits. |
| Replacements | Selecting any valid rule marked the item "replaced" even if not in Kitchen. | Replacement must be in pantry, unexpired, policy-allowed, and sufficient when the recipe authors an amount. Stale legacy presence cannot invent stock. |
| Scan recommendation | `spinach+paneer` and `potato+peas` returned empty; unrelated chicken dishes appeared in scan top-5. | Relevance/ranking fixed; 180-scenario held-out benchmark added and passing. |
| Tests | 2,000 passing (V3 added 0 tests). | 2,033 passing, 1 skipped (33 new Vitest tests + 180 held-out scenario evaluations inside the benchmark). |

### Requirement table

| Requirement | Existing implementation | Actual V3.1 modification | Remaining defect | Verification evidence |
|---|---|---|---|---|
| Correct recipe fetch | Existing | No change | None found | Rendered Paneer Bhurji at 390×844 |
| Fetch owner Kitchen inventory | Legacy presence only in MealDetail | Reads `useHousehold().pantry` and passes it to readiness | None in pantry path | Browser + unit tests |
| Required quantity comparison | Absent | `compareRequiredToPantry`, `requiredQuantity` | Incompatible units need confirmation (honest) | 28 new kitchen tests |
| Insufficient / missing / expired | Absent | New statuses + UI rows | None | Browser: 150 g vs 200 g = short 50 g; zero = out of stock; expired excluded |
| Replacements validation | Presence-only, could falsely ready | `evaluateReplacementUsability`, `sanitizeReplacementsForKitchen` | Unquantified swaps assess presence only (no invented ratio) | Unit tests: absent/short/expired/allergy/diet rejected |
| Grocery deficit | Flat missing list by presence | `buildGroceryDeficits`; browser writes 50 g paneer shortfall | None found | Browser persisted `Shortfall for Paneer Bhurji` [paneer 50 g] |
| Scan relevance/ranking | Relevance gate 0.5, no missing penalty | `usesAllScanned` for scans; missing penalty; scan coverage weighting | Only-tomato / only-onion honestly empty (no such dish) | Held-out metrics below; top-5 printed |
| Cooking consumption | `consumeOnce` idempotent existed | Re-verified via tests | No end-to-end completion dedup browser run | Unit tests |
| Mobile responsive matrix | Not tested in V3 | Only 390×844 MealDetail captured | 6 other viewports and 14 other screens not verified | Screenshot |
| ~200 new regression tests | 0 added by V3 | 28 direct tests + 5 benchmark tests covering 180 held-out scenarios | Not 200 separate Vitest cases | 2,033 passed |

---

## 2. Exact files changed in V3.1

Production files modified:
- `src/lib/cooking/readiness.ts` — quantity-aware model, replacement usability, kitchen-aware sanitize, grocery deficits, cooking-plan stock guard.
- `src/components/cooking/IngredientReadiness.tsx` — quantity/expiry/shortfall display, "I have enough", "Add X to groceries", disabled unusable replacements.
- `src/components/screens/MealDetailScreen.tsx` — wires household pantry, confirmed IDs, kitchen-aware replacement sanitize, deficits to groceries.
- `src/lib/engine/match.ts` — scan relevance (`usesAllScanned`), missing-item penalty, scan coverage ranking.

Tests modified (defect-encoding assertions updated and documented):
- `src/lib/cooking/__tests__/readiness.test.ts` — selected replacement test now stocks tofu (old assertion encoded the "unavailable swap makes ready" defect).
- `src/components/cooking/__tests__/cooking-readiness-render.test.ts` — same: tofu added to Kitchen for the selected-replacement render.
- `src/lib/engine/__tests__/recommendation-benchmark-v21.test.ts` — chicken scenario kept empty under eggetarian pref (comment added); no assertion weakened.

New tests:
- `src/lib/cooking/__tests__/kitchen-quantity-v31.test.ts` — 28 tests.
- `src/lib/engine/__tests__/recommendation-quality-v31.test.ts` — 5 tests, including 180 distinct held-out scenarios and 14 owner scenarios.

New evidence:
- `recipe-import/kitchen-intelligence-v3.1/evidence/paneer-bhurji-quantity-shortfall.png`
- `recipe-import/kitchen-intelligence-v3.1/EVIDENCE_REPORT.md`

No new production source files. No commit, push, deploy, migration, or environment change.

---

## 3. Root causes found

1. `MealDetailScreen` passed only `inventory.map(i => i.ingredientId)`. It never read `useHousehold().pantry`, so quantities, expiry, batches and shortfalls were invisible.
2. `evaluateIngredientReadiness` marked any policy-valid selected replacement as "replaced", even when the replacement was absent from the Kitchen.
3. `buildCookingPlan`/`sanitizeReplacements` had no stock check, so an unavailable swap could appear in the cooking plan.
4. Recommendation relevance gate required coverage ≥ 0.5, dropping real dishes like Palak Paneer for spinach+paneer. Ranking had no missing-item penalty, allowing a 4/8 chicken dish into the tomato+onion+potato scan top-5.
5. Scan mode did not treat "uses all scanned ingredients" as relevant, so eligible dishes were hidden.

---

## 4. Before/after application behaviour

| Scenario | Before V3.1 | After V3.1 (verified) |
|---|---|---|
| Paneer Bhurji, 200 g required, 150 g paneer | "Available" (presence only) | `Available: 150 g. Required: 200 g. Short by: 50 g.` + `Add 50 g to groceries` |
| Servings 2 → 4 | Text quantities changed only | `Required: 400 g. Short by: 250 g.` (browser verified) |
| Paneer quantity 0 | Still "available" via presence | `Out of stock in your Kitchen. Required: 200 g.` (browser verified) |
| Paneer batch expired | Still "available" | `Expired stock in your Kitchen is excluded. Required: 200 g.` (browser verified) |
| Tofu removed from pantry, stale legacy id present | Tofu offered/ready | Tofu not usable; recipe not ready (unit verified) |
| Quantity-unknown record | Treated as available | Requires confirmation; confirming resolves (unit verified) |
| I have enough | Presence add | Readiness becomes `You're ready to cook.` 3/3 (browser verified) |
| Add 50 g to groceries | Added full 200 g by presence | Saved list `Shortfall for Paneer Bhurji` with paneer 50 g (browser verified) |
| Grocery math | — | 500−300 g = 200 g; 1 L−750 ml = 250 ml; 4−2 eggs = 2 (unit verified) |
| Consumption | Idempotent model existed | Same-key repeat deducts once; no negative stock (unit verified) |

---

## 5. Recommendation quality measurements (held-out, independent labels)

Engine: `src/lib/engine/match.ts` (`matchRecipes`), scan context.
Evaluation: 180 distinct scenarios built from recipe core pairs; labels
independently computed from the catalog (recipe is policy-allowed and contains
both scanned ingredients), not from the ranking engine.

Before V3.1 (observed on the owner scenarios):
- `spinach+paneer`: 0 results (honest-empty defect).
- `potato+peas`: 1 result (samosa only).
- `tomato+onion+potato+green-chili` top-3 included `livezy-pepper-chicken-potato` (matched 4/8, missing chicken/ginger/garlic/coriander).

After V3.1 (measured):

| Metric | Value |
|---|---|
| Scenarios | 180 |
| Hit@3 | 1.000 |
| Hit@5 | 1.000 |
| Precision@5 | 0.965 |
| NDCG@5 | 0.937 |
| Scanned ingredient coverage | 1.000 |
| Missing ingredient accuracy | 1.000 |
| Empty-result rate (positive) | 0.000 |
| Duplicate-result rate | 0.000 |
| False ready-to-cook rate | 0.000 |
| Dietary violations | 0 |
| Allergy violations | 0 |
| Stale scan-context rate | 0.000 |
| Median execution time | 0.371 ms |
| p95 execution time | 0.798 ms |
| Quantity shortage accuracy | 100% (all checks) |
| Invalid usable replacements | 0 |

Owner top-5 after fix (id, category, missing):
- tomato+onion+potato+green-chili: aloo-curry (CAN), tomato-rice (1 away: rice), dum-aloo (curd), aloo-posto (poppy-seeds), paneer-masala (paneer)
- paneer+onion+tomato: paneer-masala, paneer-bhurji, paneer-curry (CAN), paneer-egg-bhurji (ADAPTABLE: egg), kadai-paneer (ADAPTABLE: capsicum)
- egg+onion+tomato: tomato-egg-curry, egg-masala, egg-bhurji, masala-omelette, egg-curry (all CAN)
- rice+curd: curd-rice (CAN), masala-chaas (CAN)
- spinach+paneer: palak-paneer (missing onion/garlic/green-chili), moong-dal-paneer-khichdi (missing moong-dal/rice/carrot/hing/ghee)
- oats+banana+milk: banana-oats-smoothie (CAN), curd-oats-bowl, banana-oat-pancakes, chocolate-protein-porridge
- chicken+curd+spices (non-veg): tandoori-chicken-pan, chicken-tikka-masala, butter-chicken, chicken-65-pan
- potato+peas: samosa, veg-pulao, one-pot-veg-rice, pav-bhaji, veg-biryani-pot
- bread+egg: egg-toast (CAN), masala-egg-sandwich, bread-omelette, egg-sandwich, french-toast
- rice+dal: dal-rice, bisibele-bath, sambar-rice
- only-tomato / only-onion / empty / pantry-only: empty (no eligible single-ingredient dish in catalog).

---

## 6. Verification commands

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0, no warnings/errors |
| `npx vitest run` | 132 files passed + 1 skipped; 2,033 passed, 1 skipped |
| `npm run build` | exit 0 |
| `git diff --check` | exit 0 |

Previous test count: 2,000 passing, 1 skipped.
Current test count: 2,033 passing, 1 skipped.

---

## 7. Browser verification (dev server, 127.0.0.1:53123, 390×844)

Verified in the real rendered page with a seeded guest pantry:
- Paneer Bhurji shows `Available: 150 g. Required: 200 g. Short by: 50 g.`
- `Add 50 g to groceries` persists `Shortfall for Paneer Bhurji` with paneer 50 g.
- Changing servings 2 → 4 updates to `Required: 400 g. Short by: 250 g.`
- `I have enough` changes readiness to `You're ready to cook.` 3/3.
- Paneer quantity 0 shows `Out of stock in your Kitchen. Required: 200 g.` and not ready.
- Expired paneer shows `Expired stock in your Kitchen is excluded. Required: 200 g.` and not ready.
- Screenshot: `recipe-import/kitchen-intelligence-v3.1/evidence/paneer-bhurji-quantity-shortfall.png`

Not verified in browser:
- Tofu `[Use tofu]` button while allergy preferences are confirmed (guest profile was `needs_review`, so tofu was correctly blocked by the policy; unit tests cover the confirmed-preference path).
- Stop Cooking / completion / navigation matrix and other screens.

---

## 8. Remaining reproducible defects and unverified items

Reproducible defect found during browser verification (NOT fixed):
- Clicking `Confirm allergies` or `Start cooking` on the Paneer Bhurji dev page
  did not open the prep sheet in the browser (`role=dialog` remained absent,
  history length unchanged), although `Ask RUCHI` opened its dialog and
  `I have enough` / `Add 50 g to groceries` / servings updated state. Cause not
  identified; existing tests only check static markup. This blocks the
  allergy-review and ingredient-check sheet journey.

Not implemented / not verified:
- Full responsive matrix: only 390×844 on MealDetail was checked. 320×568,
  360×800, 430×932, 768×1024, 1024×1366, 1440×900 and the other 14 screens are
  NOT VERIFIED.
- Complete navigation/back/forward/scroll/search/overlay matrix NOT VERIFIED.
- Real photo scan validation and authenticated end-to-end scan journey are
  OWNER-DEPENDENT and NOT VERIFIED.
- ~200 separate regression tests were not added; 28 direct tests + 180
  benchmark scenario evaluations were added.
- Ingredient-check sheet interaction and replacement selection in the browser
  not verified due to the prep-sheet defect above.

## 9. Final Git change inventory (V3.1)

Modified tracked source:
- `src/lib/cooking/readiness.ts`
- `src/components/cooking/IngredientReadiness.tsx`
- `src/components/screens/MealDetailScreen.tsx`
- `src/lib/engine/match.ts`
- `src/lib/cooking/__tests__/readiness.test.ts`
- `src/components/cooking/__tests__/cooking-readiness-render.test.ts`
- `src/lib/engine/__tests__/recommendation-benchmark-v21.test.ts`

New untracked files from V3.1:
- `src/lib/cooking/__tests__/kitchen-quantity-v31.test.ts`
- `src/lib/engine/__tests__/recommendation-quality-v31.test.ts`
- `recipe-import/kitchen-intelligence-v3.1/EVIDENCE_REPORT.md`
- `recipe-import/kitchen-intelligence-v3.1/evidence/paneer-bhurji-quantity-shortfall.png`

All pre-existing uncommitted work was preserved. No commit, push, or deploy.

---

## 10. Post-report update — behavioural regression suite and prep-sheet fix

This section supersedes the stale counts and status items in sections 6 and 8.
Earlier V3 documents were not changed.

### 10.1 Defects fixed after section 8

- **Prep sheet did not open (`Confirm allergies` / `Start cooking`)**:
  `useBackClose` in `src/lib/nav/overlay.ts` removed the overlay history entry
  in a cleanup that ran during React StrictMode remounts; the entry was removed
  before user interaction, so later Back/close no longer matched. Fixed by
  deferring removal through a module-level pending-close timeout that a remount
  cancels, and by skipping a duplicate `pushOverlay` when already active.
  Also `syncRoute` in `src/lib/store/screens.ts` now preserves the `overlay`
  marker on the current history entry.
- **Grocery note loss**: `computeGroceryLine` overwrote the unknown-stock note
  with the no-price note. Both notes are now joined and preserved.

### 10.2 Browser verification (headless Chrome via CDP, dev server 127.0.0.1:53123)

Seeded guest pantry, Paneer Bhurji flow, 9/9 checks passed:
- `Start cooking` opens the prep sheet.
- `Confirm allergies` opens allergy review; confirming no allergies returns to
  the prep sheet.
- Tofu replacement offered and selected; readiness shows 3/3 ready.
- URL contains `swap=paneer%3Atofu`; cooking mode opens.
- Browser Back closes the sheet and keeps the recipe page.

Not verified in browser: full responsive matrix, all 15 screens, complete
navigation/search/scroll matrix, real photo scan validation and authenticated
scan journey (OWNER-DEPENDENT).

### 10.3 Behavioural regression tests added (10 files, 264 tests)

Every case exercises production logic; assertions check computed quantities,
statuses, reasons, routing state, safety decisions or ranking order — no
array-only filler. Parameterized cases are separate tests.

| Category | Requested | Added | File |
|---|---:|---:|---|
| Kitchen quantity/unit | 30 | 35 | `src/lib/cooking/__tests__/kitchen-units-v31.test.ts` |
| Ingredient readiness | 25 | 25 | `src/lib/cooking/__tests__/ingredient-readiness-v31.test.ts` |
| Substitution | 25 | 37 | `src/lib/cooking/__tests__/substitutions-v31.test.ts` |
| Scan-to-recommendation | 25 | 25 | `src/lib/engine/__tests__/scan-recommendation-v31.test.ts` |
| Ranking | 25 | 31 | `src/lib/engine/__tests__/ranking-v31.test.ts` |
| Diet / allergy | 20 | 30 | `src/lib/food/__tests__/diet-allergy-v31.test.ts` |
| Grocery | 15 | 24 | `src/lib/household/__tests__/grocery-v31.test.ts` |
| Inventory consumption | 15 | 19 | `src/lib/household/__tests__/inventory-consumption-v31.test.ts` |
| Navigation | 10 | 13 | `src/lib/store/__tests__/navigation-v31.test.ts` |
| Failure recovery | 10 | 25 | `src/lib/__tests__/failure-recovery-v31.test.ts` |
| **Total** | **200** | **264** | |

Additional regression test: `src/lib/store/__tests__/screens-navigation.test.ts`
now also covers `syncRoute` preserving the overlay marker.

Highlighted coverage:
- **Navigation**: hydration, push/replace dedupe, back/forward with recipe,
  servings, optional items and swaps, direct URL refresh with home underneath,
  invalid route sanitization, overlay open/Back/close, overlay marker
  preservation, `navigateReturn`, home Back no-op.
- **Failure recovery**: scan-failed and manual-entry fallback phases, unmapped
  confirmations refused/corrected, uncertain rows excluded from kitchen
  selection, model look-alikes preserved as uncertain, provider timeout/auth/
  quota/unavailable/safety/upstream classification, image type/size rejection
  before decode, corrupt persistence envelope repair preserving partitions.
- **Diet / allergy**: gate blocking on needs-review and unrecognized allergies,
  confirmed selections, hidden-dish copy, swap safety, cooking gate.
- **Inventory consumption**: idempotent cook keys, empty-key no-op, clamping at
  zero, unknown quantity stays unknown, incompatible unit not guessed, kg/g
  conversion, multi-ingredient deduction, purchases, expiry boundaries,
  legacy presence sync and migration.

### 10.4 Final verification

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0, no warnings/errors |
| `npx vitest run` | 142 files passed + 1 skipped; **2,298 passed**, 1 skipped |
| `npm run build` | exit 0 |
| `git diff --check` | exit 0 |

Baseline before this batch: 2,033 passed / 1 skipped across 132 files + 1 skipped.
New tests run in isolation first: 10 files, 264/264 passed.

---

## 11. Responsive browser verification (production build)

Date: 2026-12-30. This completes the responsive matrix previously left open in
sections 6, 8 and 10.

### 11.1 Environment

- `npm run build` exit 0; production server `next start` on `127.0.0.1:53125`
  (stopped after verification).
- Headless Google Chrome driven by CDP, reduced-motion emulation used so the
  intro settled before each measurement.
- Seeded guest state: 11 pantry items with quantities, 2 cooked-history entries,
  saved recipes paneer-bhurji / dal-rice, confirmed no allergies, eggetarian.
- Viewports (7): **320×568, 360×800, 390×844, 430×932, 768×1024, 1024×1366,
  1440×900**.
- Screens/states (19): home, discover, meal (Paneer Bhurji), cooking, scan,
  scan-text, scan-confirm, scan-results, cooking-completion, kitchen, grocery,
  planner, builder, profile, profile-allergies, prep-sheet, ask-ruchi, cookbook,
  privacy.
- Checks: **7 × 19 = 133** page checks plus **7 × 3 = 21** interaction checks.

### 11.2 Final results (all after fixes, production build)

| Check | Result |
|---|---|
| Page checks | 133 / 133 passed, 0 problems |
| Horizontal page overflow (`scrollWidth - innerWidth`) | 0 on every check |
| Non-screen-reader clipped text | 0 |
| Broken images | 0 |
| Runtime exceptions / console errors | 0 |
| Prep-sheet / Ask RUCHI dialogs present and inside viewport | 14 / 14 |
| Bottom / top navigation inside viewport | 133 / 133 |
| Prep sheet: Start enabled → open → close → Start still enabled → reopen → Escape close | 7 / 7 viewports |
| Ask RUCHI: Ask opens → close → reopen → Escape close | 7 / 7 viewports |
| Scan text fallback: Type instead → textarea → submit disabled before typing, enabled after | 7 / 7 viewports |
| Screenshots saved | 133 JPEG files |

Evidence files under `evidence/responsive/`:
- `<viewport>/<screen>.jpg` for all 133 page checks
- `responsive-results.json` — per-check URL, overflow, clipped text, broken
  images, dialog/nav bounds, small targets, disabled buttons, errors
- `responsive-interactions.json` — 21 labelled interaction checks (all true)
- `responsive-problems.json` — `[]`

### 11.3 Defects found and fixed in this pass

1. **Home horizontal overflow / mobile zoom-out (all phone widths)** — Home’s
   horizontal recipe `Rail` was not a positioned ancestor, so screen-reader-only
   absolute labels inside cards escaped the rail’s clip and widened the document
   to 825 px on 320/360/430 width (Chrome shrank the page; bottom nav stretched
   to 825 px). Fix: add `relative` to the Rail container in
   `src/components/screens/HomeScreen.tsx`. Measured before/after at 320×568:
   innerWidth/scrollWidth 825 → 320.
2. **Recipe page runtime exception in reduced-motion mode** — `RecipeStory`
   called `useScroll` with a ref that is not attached in the reduced-motion
   branch, throwing `Target ref is defined but not hydrated`. Fix: move
   `useScroll` / `useMotionValueEvent` into `StoryScrollDriver`, mounted only with
   the animated track (`src/components/RecipeStory.tsx`). 0 runtime exceptions
   in the final matrix.
3. **Ask RUCHI intro clipped at 320×568** — goal chips wrapped into four rows and
   squeezed the scrollable conversation area, clipping the intro card. Fix:
   conversation and quick-action chips now share one scrollable body while the
   header and composer stay pinned (`src/components/AskRuchi.tsx`).
4. **Empty thali prompt covered by RUCHI badge** — on Builder, the centre badge
   sat on top of “Your plate is empty…”. Fix: show the centre badge only when at
   least one dish is selected (`src/components/screens/ThaliBuilderScreen.tsx`).
5. **Thali hero title squeezed at 1024 px desktop** — inside Home’s two-column
   layout, ThaliHero split into plate + details at `lg` (1024), leaving the recipe
   card narrow enough that “Tomato Pappu” broke to one syllable per line. Fix:
   split only at `xl` (1280+); at 1024 the plate and details stack cleanly
   (`src/components/ThaliHero.tsx`).
6. **Scan confirm sticky CTA covered goal chips at 320×568** — the sticky
   “Everything looks right” button overlapped the chip row. Fix: goal chips are
   a single-line horizontal rail with `shrink-0` at phone widths (wrap at
   `sm+`), and the CTA is sticky only from `sm` up so it never covers content on
   short phones (`src/components/screens/ScanScreen.tsx`).

All fixes keep the existing RUCHI visual identity (same typography, colors,
buttons, cards, copy and layout language); no recipe, nutrition, pantry,
auth, API or data changes.

### 11.4 Final static checks after these changes

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0, no warnings/errors |
| `npx vitest run` | 142 files passed + 1 skipped; **2,298 passed**, 1 skipped |
| `npm run build` | exit 0 |
| `git diff --check` | exit 0 |

### 11.5 Still not verified

- Real camera/photo scan and authenticated owner-synced journey
  (OWNER-DEPENDENT).
- Physical iOS/Android device browsers; verification used headless Chrome
  viewport emulation.
- The 390×844 recipe screen was also the earlier V3.1 screenshot baseline; the
  earlier state was not overwritten.

---

## 12. Navigation and recovery journeys — real browser verification

Date: 2026-12-30. Headless Google Chrome (CDP) at 390×844, reduced motion,
production build (`next start` on `127.0.0.1:53125`, stopped after the run).

Seeded guest data: 11 pantry items including tofu 300 g, onion 4 pieces,
tomato 4 pieces; **no paneer**; 2 prior cooked meals on earlier days (so a new
completion is meal #3); confirmed no allergies, eggetarian.

### 12.1 Results

**40 / 40 checks passed, 0 failures, 0 runtime/console errors.** Evidence:
`evidence/navigation-recovery/navigation-results.json` and 24 numbered
screenshots in the same folder.

| Journey | What was verified | Result |
|---|---|---|
| Recipe back navigation | Discover search “egg” (30 results) → recipe → in-app Back and browser Back both return to Discover with query, result count and scroll 650 restored. Direct-loaded recipe Back falls back to Home. | Pass |
| Serving and scroll restoration | Paneer Bhurji: choose 2 servings → URL `servings=2`, pressed state and recipe reload restore 2 servings. Recipe scroll 680 is restored after closing the prep sheet (Back and Escape), after Stop cooking, and after the cooking journey. | Pass |
| Replacement selection | Missing paneer offers “Use tofu” with tofu in Kitchen; choosing it updates URL `swap=paneer%3Atofu`, flips readiness 2/3 → 3/3, keeps Start cooking enabled, survives prep-sheet dismissal and Stop cooking. | Pass |
| Cooking start | Start cooking with tofu selected enters Cooking Mode Step 1 of 6; route carries servings=2 and swap=paneer:tofu; step title and text use Tofu. | Pass |
| Keep cooking / overlay dismissal | Stop dialog: Keep cooking closes dialog and stays at Step 1 of 6. Browser Back closes the Stop dialog without leaving Cooking Mode. Browser Back and Escape close prep sheet and Ask RUCHI without changing the recipe route or overlay state. | Pass |
| Stop cooking | Confirmed Stop cooking returns to recipe with servings=2 and swap intact; history stays at 2 records (no completion); paused cooking is cleared; scroll 680 restored. | Pass |
| Completion | All 6 steps advance; “I made it” shows Dinner done / meal #3, adds exactly one history record (2 → 3) at 2 servings, offers pantry deduction, “Update pantry” deducts once (tofu 300 g → 100 g; 3 tracked ingredients; 1 applied key) and confirms; Back to home clears the completion screen and browser Back does not reopen the finished cook. | Pass |

### 12.2 Defects found and fixed

1. **Dismissing the prep sheet rolled back the chosen replacement.** If a
   replacement was selected while the sheet was open, pressing Escape or
   browser Back popped to the base history entry, which still held the old
   route without the swap. The swap disappeared from the URL and was absent on
   the recipe after Stop cooking. Fix in `src/lib/store/screens.ts`: route
   changes made while an overlay is open are remembered and written onto the
   base history entry when the overlay closes or is dismissed by browser Back.
   Added regression tests in `src/lib/store/__tests__/screens-navigation.test.ts`.
2. **Pantry deduction ignored a selected replacement.** On completion,
   `PantryConfirm` looped over the original recipe ingredients only, so a
   Paneer Bhurji cooked with tofu deducted onion and tomato and never deducted
   the tofu actually used (2 tracked ingredients). Fix: new pure
   `cookedPantryRequirements` in `src/lib/cooking/readiness.ts` maps each
   required line to its validated replacement and quantity (authored amount,
   or 1:1 original amount), used by `PantryConfirm` in
   `src/components/screens/CookingMode.tsx`. Added regression tests in
   `src/lib/cooking/__tests__/ingredient-readiness-v31.test.ts`.

### 12.3 Checks after these changes

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0, no warnings/errors |
| `npx vitest run` | 142 files passed + 1 skipped; **2,301 passed**, 1 skipped |
| `npm run build` | exit 0 |
| `git diff --check` | exit 0 |

### 12.4 Limits

- Real browser verification ran in headless Chrome at 390×844 only; no physical
  phone browser or touch hardware was used.
- Real camera/photo scan and authenticated account sync remain unverified.
