# RUCHI — Stage D.2 Final Acceptance

Date: 2026-12-23
Overall status: **NOT COMPLETE — all image, recipe, recommendation and regression criteria pass, but the mandatory authenticated owner journey is NOT VERIFIED. Owner acceptance is pending.**

## 1. Acceptance criteria

| # | Criterion | Status | Evidence |
|---:|---|---|---|
| 1 | Baseline preserved (210 recipes, 144 ingredients, 187 registered images, 37 new recipes, 14 new images, 23 missing, 2 corrections, 1,712 passing tests, 1 skipped live smoke) | **PASS** | Verified at D.2 start; end state 210 recipes, 144 ingredients, 210 registered images, 37/37 new images, 0 missing, 1,712 passed / 1 skipped. No reset/stash/clean/commit/push/deploy/migration/dependency/env change. |
| 2 | Choco-nut-energy-balls source-supported ingredient restored; undocumented substitution removed | **PASS** | `pistachios` → source-allowed `cashew` 25 g; method updated; nutrition/allergen/tests checked; new image shows almonds/cashews, no pistachios. |
| 3 | Remaining 36 imported recipes reviewed for undocumented substitutions | **PASS** | All reviewed against Stage A/B/C evidence; restorations and method fixes listed in `STAGE_D2_RECIPE_AUTHENTICITY_REVIEW.md`; 0 known undocumented substitutions remain. Two source-text uncertainties are explicitly flagged below. |
| 4 | Nutrition evidence audit distinguishes completeness from verification, documents every legacy canonical ingredient, and audits zero unresolved measurements | **PASS** | `STAGE_D2_NUTRITION_EVIDENCE_AUDIT.md`: all 56 legacy ingredients (identity/state/per-100g/source/measurement/reference/status), 49 sourced records, FDC spot checks, 0 unresolved measurements, only g/count units, discrepancies with smallest corrections proposed. |
| 5 | Independently verified nutrition accuracy | **NOT VERIFIED / NOT ACHIEVED** | 309/407 lines use legacy values with no stored source; 56 legacy records untraceable except ghee FDC match and intrinsic zero water/salt; 0/105 imported ingredient records have `dataStatus: "verified"`; engine labels all 37 recipes `estimated`. No values overwritten; this limitation is preserved honestly. |
| 6 | All 23 specified missing images generated | **PASS** | 23/23 present: `ragda-chaat`, `whole-green-moong-dhokla`, `paneer-sprouts-sandwich`, `malai-chole`, `amritsari-paneer-bhurji`, `instant-sambhar-premix`, `poha-cutlets`, `besan-toast`, `ragi-vegetable-dosa`, `sprouted-kala-chana-chaat`, `bharli-vangi`, `sprouted-matki-usal`, `soya-chunk-pulao`, `dahi-tadka`, `maharashtrian-thecha`, `raw-mango-mint-chutney`, `flaxseed-garlic-chutney`, `poha-chivda`, `corn-cheese-tikki`, `masala-makhana`, `banana-oat-pancakes`, `dates-dry-fruit-barfi`, `badam-milk`. |
| 7 | Two incorrect images replaced (plus energy balls) and inspected | **PASS** | `paneer-bhurji-rice-raita` (crumbled bhurji + rice + cucumber raita), `instant-amla-candy` (glossy jaggery amla pieces, not grapes/citrus; first attempt rejected), `choco-nut-energy-balls` (almonds + cashews, no pistachios); all inspected before overwriting; manifests updated. |
| 8 | Image quality acceptance: existence, WebP decode, dimensions, recipe ID, manifest, provenance, visual correspondence, browser rendering, no duplicates | **PASS** | 37/37 files exist, decode as WebP, 1184×880, correct IDs/manifest/provenance; all 37 visually inspected; 37/37 HTTP 200 and Chromium-loaded at 1184×880; 0 duplicate hashes; final manifest **210** (matches expected 210). |
| 9 | Local contact sheet of all 37 new recipe images with names and IDs beneath | **PASS** | `recipe-import/STAGE_D2_CONTACT_SHEET.jpg` (1820×2772, 862 KB), all 37 thumbnails with name, ID and role beneath; owner visual review pending. |
| 10 | Recommendation quality verified for 8 representative combinations and role/allergy/diet rules | **PASS** | See `STAGE_D2_REGRESSION_REPORT.md` §3.2. Ready claims require primary ingredients; removing a primary ingredient drops target to ONE_OR_FEW_AWAY; condiments/snacks/desserts/beverages excluded from meal context; sides eligible for side slot; allergy/diet hard exclusions and `needs_review` fail-closed verified. |
| 11 | TypeScript, ESLint, focused Stage D/authenticity/nutrition/measurement/allergy/diet/recommendation/meal-role/serving/grocery/image tests, full suite, production build | **PASS** | Typecheck exit 0; ESLint exit 0; focused 33 files / 618 tests pass; full suite 117 passed files + 1 skipped, 1,712 passed tests + 1 skipped; production build exit 0. Assertions were only added/strengthened, not weakened. |
| 12 | Six Stage D.2 reports created | **PASS** | All six files exist in `recipe-import/`: authenticity review, nutrition evidence audit, image completion register, live user journey, regression report, this final acceptance. |
| 13 | Authenticated owner journey through production path (normal sign-in, allergy review, real photos, Gemini analysis, confirm, recommend, detail, nutrition, servings, cooking completion) | **NOT VERIFIED** | **Mandatory blocker.** Local URL http://127.0.0.1:3100/ is running, but owner sign-in/allergy review/photo upload not completed; no auth bypass, no programmatic allergy change, no mocks used. |

## 2. Remaining blockers

1. **Mandatory — owner-authenticated live journey (NOT VERIFIED).**
   - Owner must open **http://127.0.0.1:3100/** and sign in through the normal auth flow.
   - Owner must review/confirm allergy preferences normally (unreviewed status fails closed).
   - Owner must upload real ingredient photographs and let the existing Gemini analysis run through confirmation → recommendations → detail → nutrition → serving adjustment → cooking mode → completion.
   - Until this is observed, Stage D.2 cannot be declared complete. See `STAGE_D2_LIVE_USER_JOURNEY.md`.
2. **Owner review — contact sheet.** `recipe-import/STAGE_D2_CONTACT_SHEET.jpg` is ready for owner visual acceptance; not a missing asset and not a technical failure.
3. **Documented recipe-source uncertainties (not changed without owner authorization):**
   - `bharli-vangi` uses `tamarind-powder` 8 g; available source notes do not confirm powder vs existing `tamarind` paste.
   - `flaxseed-garlic-chutney` uses `tamarind-powder` 12 g and is a wet chutney in the recipe, while the Stage C image spec describes a dry powder. Owner must confirm source form.
4. **Documented nutrition verification gap (values not overwritten; separate authorization required):**
   - 56 legacy ingredients lack stored source citations; 309/407 imported recipe lines use legacy values.
   - FDC spot checks found discrepancies (proposed corrections only): `besan` (largest +9.3 kcal/serving in besan-toast), `atta` (largest +13.5 kcal/serving in layered-matar-kachori), `cream`, `curd`, `cashew`, `peanut`. `ghee` matches FDC 171314. See `STAGE_D2_NUTRITION_EVIDENCE_AUDIT.md` §7.

## 3. Images: remaining blockers

**None.** No missing image IDs, no rejected replacements and no `description-review` assets among the 37 new recipes. All 23 originally missing IDs and all 3 replacements are present, visually inspected, manifest-registered, browser-rendered and covered by the contact sheet.

## 4. Stage completeness statement

Stage D.2 is **not declared complete** because the authenticated owner journey remains unverified. All image completion, recipe authenticity corrections, nutrition evidence audit, recommendation verification, regression checks and deliverables are complete and recorded. The local application is left running at **http://127.0.0.1:3100/** and the work stops here for owner action and acceptance.
