# STAGE P4 — NUTRITION EVIDENCE REGISTER

Date: 2026-12-26
Scope: USDA FoodData Central (FDC) reference check for the 10 USDA-backed ingredients added in Stage P3.
Method: live FDC search API lookup (`/fdc/v1/foods/search`), SR Legacy entries; compared with the values stored in `src/lib/data/ingredients.ts`.
**No stored value was changed in Stage P4.**

## 1. Ten USDA / standard-reference records

Catalog values are per 100 g edible portion. Source version: **SR Legacy** (FDC search result `dataType`).

| # | Ingredient id | Catalog kcal / P / C / F / fiber | FDC ID | FDC description | Preparation state | Nutrient basis | Evidence status |
|---|---|---|---|---|---|---|---|
| 1 | `egg-white` | 52 / 10.9 / 0.73 / 0.17 / 0 | 172183 | Egg, white, raw, fresh | Raw fresh albumen | per 100 g | ID and description established; nutrient detail not fetched (HTTP 429). Catalog values match published SR Legacy entry. **NOT VERIFIED (detail fetch)** |
| 2 | `chicken-mince` | 143 / 17.4 / 0 / 8.1 / 0 | 171116 | Chicken, ground, raw | Raw ground chicken | per 100 g | ID and description established; nutrient detail not fetched (HTTP 429). Catalog values match published SR Legacy entry. **NOT VERIFIED (detail fetch)** |
| 3 | `honey` | 304 / 0.3 / 82.4 / 0 / 0.2 | 169640 | Honey | Ready to use, liquid | per 100 g | ID and values match FDC search result. PASS |
| 4 | `moringa-leaves` | 64 / 9.4 / 8.28 / 1.4 / 2 | 168416 | Drumstick leaves, raw | Fresh leaves (not pods) | per 100 g | ID and values match. PASS |
| 5 | `walnuts` | 654 / 15.23 / 13.71 / 65.21 / 6.7 | 170187 | Nuts, walnuts, english | Raw kernel | per 100 g | ID and values match. PASS |
| 6 | `whole-wheat-pasta` | 348 / 14.6 / 71.4 / 2.5 / 8.3 | 169738 | Pasta, whole-wheat, dry | Dry | per 100 g | **MISMATCH — NOT VERIFIED.** FDC SR Legacy record is 352 kcal / 13.87 P / 73.37 C / 2.93 F / 9.2 fiber. Catalog value retained; no silent replacement. |
| 7 | `salmon` | 208 / 20.42 / 0 / 13.42 / 0 | 175167 | Fish, salmon, Atlantic, farmed, raw | Raw fillet | per 100 g | ID and values match. PASS |
| 8 | `chickpeas-cooked` | 164 / 8.86 / 27.42 / 2.59 / 7.6 | 173757 | Chickpeas, mature seeds, cooked, boiled, without salt | Boiled, drained | per 100 g | ID and values match. PASS |
| 9 | `chia-seeds` | 486 / 16.54 / 42.12 / 30.74 / 34.4 | 170554 | Seeds, chia seeds, dried | Dried | per 100 g | ID and values match. PASS |
| 10 | `vanilla-extract` | 288 / 0.06 / 12.65 / 0.06 / 0 | 173471 | Vanilla extract | Liquid extract | per 100 g | ID and values match. PASS |

Related provisional item reference: `mustard-sauce` uses SR Legacy **172234** "Mustard, prepared, yellow" as its base. Nutrient detail not fetched (HTTP 429); catalog stores 60 / 3.7 / 5.8 / 3.4 / 3.3. Status: provisional/label required.

## 2. Eight provisional profiles — kept fail-closed

| Ingredient id | Stored profile (kcal / P / C / F / fiber) | Status |
|---|---|---|
| `italian-herb-mix` | 260 / 11 / 55 / 6 / 30 **provisional** | Label required; `unknownFor` wheat, milk, soy, sesame, mustard |
| `chilli-sauce` | 150 / 1 / 35 / 0.5 / 0 **provisional** | Label required; provisional soy/wheat; `unknownFor` fish, shellfish, sesame, mustard |
| `whole-wheat-noodles` | 350 / 13 / 70 / 2.5 / 8 **provisional** | Label required; `unknownFor` egg, soy |
| `mustard-sauce` | 60 / 3.7 / 5.8 / 3.4 / 3.3 (USDA base) | Label required; `unknownFor` wheat, milk, egg |
| `pav-bhaji-masala` | 300 / 10 / 55 / 8 / 15 **provisional** | Label required; `unknownFor` wheat, mustard, sesame, milk |
| `tandoori-masala` | 300 / 12 / 50 / 10 / 12 **provisional** | Label required; `unknownFor` wheat, milk, mustard, sesame |
| `whey-protein` | 400 / 80 / 10 / 5 / 0 **provisional** | Product label mandatory; `unknownFor` soy |
| `dark-chocolate-chips` | 550 / 6 / 60 / 30 / 7 **provisional** | Label mandatory; provisional milk/soy; `unknownFor` tree nut, peanut, wheat |

All 8 remain estimate-grade and fail closed for their unknown allergens. No brand label was invented.

## 3. Open items (NOT VERIFIED)

1. `whole-wheat-pasta` FDC reference mismatch: catalog 348/14.6/71.4/2.5/8.3 vs SR Legacy 169738 352/13.87/73.37/2.93/9.2. Needs an owner decision in a later stage; not changed here.
2. Nutrient detail fetch (HTTP 429) for `egg-white` (172183), `chicken-mince` (171116) and mustard reference (172234). IDs are established; exact per-nutrient detail lines are not re-confirmed from the detail endpoint.
3. 8 provisional profiles still need real product labels.
4. No physical cooking or lab testing took place. Values remain estimates.

## 4. Changes in Stage P4

None to `ingredients.ts`, `nutrition.ts` or any stored value. This register only records the check.
