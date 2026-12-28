# STAGE P5 — NUTRITION EVIDENCE REPORT

Date: 2026-12-26
Scope: the 10 USDA-associated ingredient records and the 8 provisional product-dependent records added in Stage P3; the `whole-wheat-pasta` FDC check; no stored value changed.

## 1. Method and source version

- Live USDA FoodData Central (FDC) API was queried from this machine. The detail endpoint returned **HTTP 200** for all four records retried in Stage P5 (the three previously rate-limited IDs plus `whole-wheat-pasta`).
- All four detail records report `dataType: "SR Legacy"` and `publicationDate: "4/1/2019"`.
- FDC IDs for the other six were established in Stage P4 from the FDC search API (SR Legacy results). Their catalog values were compared with the search-result nutrient values.
- No ID, value or label was invented. No stored ingredient value was changed.

## 2. Ten USDA / standard-reference records

| # | Canonical ID | Exact food identity | Preparation state | Nutrient basis | FDC reference | Source version / date | Current catalog values (kcal / P / C / F / fiber, per 100 g) | Evidence-backed proposed values | Affected recipes | Status | Remaining uncertainty |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `egg-white` | Egg, white, raw, fresh | Raw fresh albumen | per 100 g edible | FDC 172183 (NDB 1124) | SR Legacy, published 4/1/2019 (detail fetched) | 52 / 10.9 / 0.73 / 0.17 / 0 | 52 / 10.9 / 0.73 / 0.17 / 0 — **matches exactly** | #21 66 g; #24 33 g | Verified against FDC detail | None for macros (other micronutrients not stored) |
| 2 | `chicken-mince` | Chicken, ground, raw | Raw ground chicken | per 100 g edible | FDC 171116 (NDB 5332) | SR Legacy, 4/1/2019 (detail fetched) | 143 / 17.4 / 0 / 8.1 / 0 | FDC: 143 / 17.44 / 0.04 / 8.1 / 0. Catalog rounds protein to 17.4 and carbs to 0 (0.04 g). Optional precision update; no material effect | #21 60 g; #27 150 g | Verified (minor rounding only) | Carbs 0.04 g not stored; no material effect |
| 3 | `honey` | Honey | Liquid, ready to use | per 100 g | FDC 169640 | SR Legacy (search) | 304 / 0.3 / 82.4 / 0 / 0.2 | Matches FDC search values | #25 21 g; #38 7 g; #39 21 g; #40 21 g | Verified | None for stored macros |
| 4 | `moringa-leaves` | Drumstick leaves, raw | Fresh leaves (not pods) | per 100 g | FDC 168416 | SR Legacy (search) | 64 / 9.4 / 8.28 / 1.4 / 2 | Matches FDC search values | #26 35 g | Verified | Leaves as eaten; recipe wilts them |
| 5 | `walnuts` | Nuts, walnuts, english | Raw kernel | per 100 g | FDC 170187 | SR Legacy (search) | 654 / 15.23 / 13.71 / 65.21 / 6.7 | Matches FDC search values | #25 15 g | Verified | None |
| 6 | `whole-wheat-pasta` | Pasta, whole-wheat, dry (Includes foods for USDA's Food Distribution Program) | **Dry** (matches recipe dry 50 g) | per 100 g | **FDC 169738** (NDB 20124) | SR Legacy, 4/1/2019 (detail fetched) | 348 / 14.6 / 71.4 / 2.5 / 8.3 | Proposed: 352 / 13.87 / 73.37 / 2.93 / 9.2. **Owner decision 2026-12-26: keep current estimated values for now** | #30 50 g dry (only recipe) | **MISMATCH retained by explicit owner decision** | Catalog source unknown (does not match FDC 169738); identity and dry state match |
| 7 | `salmon` | Fish, salmon, Atlantic, farmed, raw | Raw fillet | per 100 g | FDC 175167 | SR Legacy (search) | 208 / 20.42 / 0 / 13.42 / 0 | Matches FDC search values | #33 120 g | Verified | Cooked yield not measured; nutrition uses raw input mass |
| 8 | `chickpeas-cooked` | Chickpeas, mature seeds, cooked, boiled, without salt | Boiled, drained | per 100 g | FDC 173757 | SR Legacy (search) | 164 / 8.86 / 27.42 / 2.59 / 7.6 | Matches FDC search values | #36 82 g | Verified | None |
| 9 | `chia-seeds` | Seeds, chia seeds, dried | Dried | per 100 g | FDC 170554 | SR Legacy (search) | 486 / 16.54 / 42.12 / 30.74 / 34.4 | Matches FDC search values | #39 24 g | Verified | None |
| 10 | `vanilla-extract` | Vanilla extract | Liquid extract | per 100 g | FDC 173471 | SR Legacy (search) | 288 / 0.06 / 12.65 / 0.06 / 0 | Matches FDC search values | #39 1.2 g | Verified | None |

Related provisional item: `mustard-sauce` (see section 3) references FDC **172234** "Mustard, prepared, yellow" (SR Legacy, 4/1/2019). Detail fetched: 60 kcal / 3.74 P / 5.83 C / 3.34 F / **4 fiber**. Catalog stores 60 / 3.7 / 5.8 / 3.4 / **3.3**. The fibre difference (4 vs 3.3) and small rounding differences remain; the ingredient is still provisional because it is a brand-variable bottled condiment.

## 3. Eight provisional product-dependent records — exact missing information

These remain estimate-grade and fail-closed for their `unknownFor` allergens. No label was fabricated.

| Canonical ID | Exact food identity | Prep state | Nutrient basis | Current catalog values (kcal / P / C / F / fiber) | Required from owner (exact product info) | Affected recipes | Status | Remaining uncertainty |
|---|---|---|---|---|---|---|---|---|
| `italian-herb-mix` | Dried mixed herb blend | Dry | per 100 g | 260 / 11 / 55 / 6 / 30 **provisional** | Brand + nutrition label per 100 g, ingredient list (for cross-contact: wheat, milk, soy, sesame, mustard) | #22 0.5 g | Estimated / label required | Blend composition varies |
| `chilli-sauce` | Bottled composite chilli sauce | Ready to use | per 100 g | 150 / 1 / 35 / 0.5 / 0 **provisional** | Brand + label per 100 g and ingredient list (soy, wheat, fish, shellfish, sesame, mustard); confirm sugar/salt content | #28 6.5 g | Estimated / label required | Brand-dependent |
| `whole-wheat-noodles` | Dry non-instant whole-wheat noodles | Dry | per 100 g | 350 / 13 / 70 / 2.5 / 8 **provisional** | Brand + label per 100 g; confirm whole-wheat content and egg/soy absence | #31 35 g | Estimated / label required | Currently a whole-wheat-pasta analogue |
| `mustard-sauce` | Prepared yellow mustard condiment, bottled | Ready to use | per 100 g | 60 / 3.7 / 5.8 / 3.4 / 3.3 (USDA base) | Brand + label per 100 g; confirm added sugar/sodium and wheat/milk/egg absence | #33 2.5 g | Estimated / label required | USDA base differs slightly in fibre (4 vs 3.3) |
| `pav-bhaji-masala` | Composite dry spice blend | Dry | per 100 g | 300 / 10 / 55 / 8 / 15 **provisional** | Brand + label per 100 g; ingredient list (wheat, mustard, sesame, milk cross-contact) | #35 7.5 g | Estimated / label required | Brand-dependent blend |
| `tandoori-masala` | Composite dry spice blend | Dry | per 100 g | 300 / 12 / 50 / 10 / 12 **provisional** | Brand + label per 100 g; ingredient list (wheat, milk, mustard, sesame) | #30 2.3 g | Estimated / label required | Brand-dependent blend |
| `whey-protein` | Chocolate-flavoured dairy whey protein powder | Dry powder | per 100 g | 400 / 80 / 10 / 5 / 0 **provisional** | Product name + nutrition label per 100 g and scoop mass (30 g default is not universal); label for soy and other allergens | #38 30 g; #40 optional tip only (not a line) | Estimated / label required | Protein and carbs vary by brand |
| `dark-chocolate-chips` | Composite dark chocolate drops | Ready to use | per 100 g | 550 / 6 / 60 / 30 / 7 **provisional** | Brand + label per 100 g; ingredient list (milk, soy, tree nut, peanut, wheat cross-contact) | #40 14 g | Estimated / label required | Cocoa % and emulsifiers vary |

## 4. `whole-wheat-pasta` (FDC 169738) — full profile check and effect

Record inspected via FDC detail (HTTP 200):

- Description: "Pasta, whole-wheat, dry (Includes foods for USDA's Food Distribution Program)"; FDC 169738; NDB 20124; dataType SR Legacy; publicationDate 4/1/2019.
- Preparation state: **dry** — matches the recipe's 50 g dry pasta line. Food identity matches (whole-wheat pasta, dry).

| Nutrient (per 100 g) | Current catalog | FDC 169738 | Difference |
|---|---|---|---|
| Energy | 348 kcal | 352 kcal | +4 |
| Protein | 14.6 g | 13.87 g | −0.73 |
| Carbohydrate, by difference | 71.4 g | 73.37 g | +1.97 |
| Total lipid (fat) | 2.5 g | 2.93 g | +0.43 |
| Fiber, total dietary | 8.3 g | 9.2 g | +0.9 |
| Other FDC data (not stored in catalog) | — | Calcium 29 mg; iron 3.62 mg; potassium 434 mg; sodium 6 mg; folate 69 µg; saturated fat 0.428 g; cholesterol 0 mg | — |

Affected recipes: **1 of 230** — `tandoori-chicken-pasta` (#30), 50 g dry pasta, 1 serving.

Effect if the FDC values were adopted (computed in memory by the existing engine; not applied):

| Measure (per serving of #30) | Current | With FDC 169738 | Change |
|---|---|---|---|
| Calories | 471 | 473 | +2 |
| Protein (displayed / unrounded) | 47 g / 47.2455 g | 47 g / 46.8805 g | 0 g displayed / −0.365 g raw |
| Carbohydrate | 45 g | 46 g | +1 |
| Fat | 12 g | 12 g | 0 |
| Fiber | 6.3 g | 6.8 g | +0.5 |
| `high-protein` tag | yes | yes (46.88 g still ≥ 20 g) | unchanged |

Owner decision (2026-12-26): **"Keep current estimated values for now."** The proposal (352 / 13.87 / 73.37 / 2.93 / 9.2) is documented above and was not applied; no stored value was changed.

## 5. Legacy nutrition register

The Stage D.3 57-record legacy nutrition correction register (`STAGE_D3_NUTRITION_CORRECTION_REGISTER.md`) is preserved unchanged. No legacy value was changed. Its 9 unresolved legacy ingredients and pending owner decisions remain as recorded in Stage D.3.

## 6. Status summary

| Item | Status |
|---|---|
| 9 of 10 USDA records match stored catalog values (3 confirmed by detail fetch in P5, 6 by search in P4) | PASS |
| `chicken-mince` and `mustard-sauce` minor rounding differences | PASS (recorded) |
| `whole-wheat-pasta` full-profile mismatch | **Documented limitation — owner decided to keep current estimated values (2026-12-26)** |
| 8 provisional records kept estimated and fail-closed | PASS |
| Exact product labels for the 8 provisional records | **NOT VERIFIED — no labels supplied; values remain estimated and fail-closed** |
| Stage D.3 legacy 57-record register preserved | PASS |
| Any stored nutrition value changed | No |
