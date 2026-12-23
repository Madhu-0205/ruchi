# RUCHI — Stage D.1 Final Acceptance Report

Date: 2026-12-22  
Overall status: **ACCEPTANCE NOT MET — mandatory image and authenticated browser requirements remain unmet.**

Stage D.1 stopped after the audit, fixes, regression checks, image attempts and reports. No deployment, commit, push, migration, dependency installation, environment change, reset, stash or clean was performed.

## 1. Acceptance criteria

| # | Mandatory / requested criterion | Status | Actual result |
|---:|---|---|---|
| 1 | All 173 existing recipes preserved | **PASS** | 173 recipes with no `mealRole`; all retain `servings === 2`; all 173 manifest images/files preserved; historical floors restored and passing. |
| 2 | All 37 imported recipes individually validated | **PASS** | 37 active recipes; all have `mealRole`, base servings, yield, canonical ingredients and complete engine nutrition; 5 Kulfi held; 2 existing recipes reused (`palak-paneer`, `masala-chaas`). |
| 3 | All 59 proposed ingredient records reconciled | **PASS** | 49 added (all used), 4 omitted optional, 6 omitted for held Kulfi, 0 unresolved. Extra `cinnamon` record outside the 59 is used by banana-oat-pancakes and documented. |
| 4 | Nutrition calculations traceable to evidence | **PASS with caveat** | 395/395 ingredient lines resolved from catalog records; 97/395 carry explicit `nutritionSource` metadata; 298 legacy lines use established catalog values without per-line source strings. No fabricated values. |
| 5 | Nutrition uncertainty accurately displayed | **PASS (code/test review)** | 37/37 recipes engine-complete; 0 partial, 0 unavailable; UI uses existing estimated/partial semantics; authenticated browser inspection not run. |
| 6 | Serving calculations consistent across all affected callers | **PASS** | Macros invariant across 1/2/3/4/6 servings for all 37 new recipes; grocery quantities equal scaled quantities; ingredient/cost/nutrition callers pass recipe baseline; 0 time/temperature/whistle scaling changes. |
| 7 | Correct meal-role recommendations | **PASS** | Context-aware role policy added; condiments, premixes, sides, snacks, desserts and beverages excluded from standalone meal context; matching contexts allow them; Thali keeps sides; planner snacks slot restored; existing recipes remain eligible. |
| 8 | Zero observed allergy and dietary eligibility violations | **PASS** | Full automated suite passes, including allergen-policy, allergy-confirmation, diet, m0-safety, substitution-safety and recommendation tests. No live authenticated allergy flow was run. |
| 9 | All 37 new images present and visually reviewed | **FAIL** | Only 14 of 37 present, inspected, registered and served HTTP 200; 23 missing. One `instant-sambhar-premix` attempt rejected and deleted. |
| 10 | All 210 recipe images render correctly | **FAIL** | 173 existing + 14 new = 187 recipe photographs present and registered; 23 new recipes have only the illustration fallback, not required food images. |
| 11 | Authenticated image-to-recommendation journey verified | **NOT VERIFIED** | Requires normal owner sign-in, normal allergy preference review and real ingredient photographs. No bypass or mock was used. |
| 12 | Authenticated cooking completion verified | **NOT VERIFIED** | Prior profile was in allergy `needs_review`; cooking gate blocked as designed. Owner interaction required. |
| 13 | TypeScript, lint, tests and build passing | **PASS** | TypeScript 0; ESLint 0; 117 files / 1712 tests passed, 1 skipped live smoke (118 files / 1713 tests total); production build successful. |
| 14 | No unrelated changes | **PASS** | Changes remain within Stage D and D1 recipe expansion, safety, recommendation role, tests, reports and 14 new images. No commit/push/deploy/migration/dependency/env change. |

## 2. Defects found and fixed in D1

- Restored required Stage C ingredients silently missing from imported recipes and corrected wrong identities (`rock-salt`, `black-salt`, `ginger-chilli-paste`, `jaggery`).
- Made all 49 proposed added ingredients used.
- Fixed role eligibility so snacks, desserts and beverages cannot appear as standalone dinner/meal recommendations; preserved Discover/search and matching contexts.
- Fixed planner pool for the snacks slot and Thali category matching for new side dishes.
- Fixed energy balls cashew/pistachio mismatch, badam milk sugar/jaggery method mismatch, and banana pancakes cardamom/cinnamon mismatch.
- Restored historical baseline tests for existing 173 recipes and added focused Stage D regression assertions.

## 3. Exact blockers and remaining work

1. **23 missing food images** must be generated, visually inspected, converted to 1184×880 WebP, registered with AI-ED illustrative provenance, and browser-checked when image generation becomes available again:
   `ragda-chaat`, `whole-green-moong-dhokla`, `paneer-sprouts-sandwich`, `malai-chole`, `amritsari-paneer-bhurji`, `instant-sambhar-premix` (vegetarian, no label text), `poha-cutlets`, `besan-toast`, `ragi-vegetable-dosa`, `sprouted-kala-chana-chaat`, `bharli-vangi`, `sprouted-matki-usal`, `soya-chunk-pulao`, `dahi-tadka`, `maharashtrian-thecha`, `raw-mango-mint-chutney`, `flaxseed-garlic-chutney`, `poha-chivda`, `corn-cheese-tikki`, `masala-makhana`, `banana-oat-pancakes`, `dates-dry-fruit-barfi`, `badam-milk`.
2. **Authenticated browser verification** requires the owner to sign in through the normal flow, complete normal allergy preference review, supply real ingredient photographs, and let the full Scan → recommendations → detail → serving change → cooking completion journey be verified.
3. Optional image quality replacements: `paneer-bhurji-rice-raita` currently has paneer cubes instead of crumbled bhurji (`description-review`); `instant-amla-candy` is `description-review` because pieces resemble grapes. Both are present but not fully verified.
4. Provenance metadata improvement (not a fabricated-value defect): 298/395 ingredient lines in new recipes use legacy catalog nutrition values without explicit per-line `nutritionSource` strings.

## 4. Final declaration

The implementation audit, ingredient reconciliation, nutrition audit, serving/measurement verification, recommendation policy verification, regression checks and 14 new images are complete. The Stage D.1 mandatory acceptance gate is **NOT MET** because 23 images are missing and authenticated image-to-recommendation/cooking completion are **NOT VERIFIED**. Completion is not declared.
