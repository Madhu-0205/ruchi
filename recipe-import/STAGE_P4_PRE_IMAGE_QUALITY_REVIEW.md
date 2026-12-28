# STAGE P4 — PRE-IMAGE QUALITY REVIEW

Date: 2026-12-26
Scope: pre-image checks requested before any Stage P4 image generation.
Status: **Complete.** No recipe, ingredient, policy, migration or legacy nutrition data was changed.

## A. #21 Meaty Egg Cups — food-safety text and mince instruction

| Check | Actual | Status |
|---|---|---|
| Raw mince cook instruction | Step 1 `s1`: "cook until no pink remains and the centre reaches 74°C on an instant-read thermometer" + safety note "Raw chicken mince must be cooked to 74°C at the centre before it enters the cups" | PASS |
| Cooling before filling | Step 1: "Cool for 5 minutes before filling the cups." Step 2 whiskes the eggs/egg whites and vegetables separately; the mince enters the cups after cooling | PASS |
| Finish doneness | Step 4 checks the egg centre at 71°C and the chicken mince at 74°C | PASS |
| Consistency | Mince reaches 74°C before it goes into the cups, and the finished cup is re-checked at 74°C; egg is checked at 71°C | PASS |
| Edit needed | **None.** No text change made to `meaty-egg-cups` | PASS |

Limitation: this is a text-consistency review, not a cooking test. No physical cooking took place.

## B. Nutrition evidence (summary; full register in `STAGE_P4_NUTRITION_EVIDENCE_REGISTER.md`)

- 10 USDA/standard-reference records are in the P3 evidence register: `egg-white`, `chicken-mince`, `honey`, `moringa-leaves`, `walnuts`, `whole-wheat-pasta`, `salmon`, `chickpeas-cooked`, `chia-seeds`, `vanilla-extract`.
- FDC database IDs were looked up live from the USDA FoodData Central search API. 9 IDs match the catalog values. One mismatch was found: `whole-wheat-pasta` (FDC 169738, SR Legacy: 352 kcal / 13.87 P / 73.37 C / 2.93 F / 9.2 fiber) against the catalog 348 / 14.6 / 71.4 / 2.5 / 8.3.
- The mismatch is recorded as **NOT VERIFIED**; the catalog value was **not** replaced silently.
- 8 provisional records (`italian-herb-mix`, `chilli-sauce`, `whole-wheat-noodles`, `mustard-sauce`, `pav-bhaji-masala`, `tandoori-masala`, `whey-protein`, `dark-chocolate-chips`) stay estimate-grade and fail-closed for allergens until labels are supplied. No label was invented.
- No FDC nutrient detail was fetched for `egg-white` (172183), `chicken-mince` (171116) and `mustard-sauce` reference (172234) because the detail endpoint returned HTTP 429; the IDs and descriptions are established from the search API and the catalog numbers match the published SR Legacy values.

## C. Protein thresholds and eligibility audit

Actual code thresholds (unchanged in Stage P3 and P4):

| Threshold | Where | Value |
|---|---|---|
| High-protein tag | `src/lib/data/recipes.ts` | 20 g |
| High Protein shelf | `src/lib/data/taxonomy.ts` | 20 g |
| "Why" tier | `src/lib/engine/match.ts` | 20 g |
| Search protein credit | `src/lib/engine/search.ts` | 15 g |

`proteinForEligibility` uses **unrounded** protein.

Audit of all 230 recipes (rounded vs unrounded):

| Threshold | Effect of unrounded rule | Recipes |
|---|---|---|
| 20 g | One difference: `soya-potato-patties` raw 19.66 g (rounds to 20 g) is **not** tagged or shelved as high-protein | 1 new recipe |
| 15 g search credit | Two legacy recipes qualify for search credit only with unrounded values: `garlic-egg-rice` (14.69 g) and `veg-biryani-pot` (14.80 g) | 2 legacy recipes |

High-protein tag counts: **66 legacy + 14 new**; no legacy high-protein tag changed. This is a policy consequence of the existing unrounded rule. The policy was **not** changed. Status: PASS (audited and recorded).

## D. Files changed in Stage P4 by this review

None. This review is read-only. No data, policy, migration, dependency or environment change was made.
