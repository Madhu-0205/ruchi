# STAGE P1 — APPROVAL REGISTER (protein-focused expansion, recipes 21–40)

Date: 2026-12-24 (source document received and assessed)
Phase: assessment only. Nothing implemented. Stage D.3 is NOT marked accepted.

## 1. Overall status

**ASSESSMENT COMPLETE — awaiting explicit owner approval.** The source document was verified (20 of 20 recipes).
All seven Stage P1 reports are complete. No application source file, recipe data, ingredient, image or legacy
record was changed.

## 2. Required report numbers

| Metric | Value |
|---|---|
| Total recipes assessed | **20** |
| Exact duplicates | **0** |
| Near duplicates checked in depth (not duplicates) | **5** (#32, #34, #35, #36, #40) |
| Distinct variants (own new record, no existing id reused) | **5** (#32, #34, #35, #36, #40) |
| Genuinely new recipes | **15** (#21–31, #33, #37, #38, #39) |
| Total new recipe records proposed | **20** |
| Held recipes | **4** (#21 Meaty Egg Cups, #35 Soya Pav Bhaji, #36 Chickpea Masala Rice, #40 Peanut Butter & Chocolate Chip Balls) |
| Ready for approval with stated defaults | **16** |
| Required new canonical ingredients | **18** (registry 144 → 162) |
| Nutrition discrepancies (material, > 20%) | **8** (#21, #22, #24, #25, #26, #35, #38, #40); good agreement: #23, #30, #32, #34, #36 |
| Food safety corrections | **20** total: 12 mandatory temperature/method corrections (#21–31, #33) + 8 minor storage/boil/rice cues (#32, #34–#40) |
| Timing corrections | **10** (#21, #23, #28, #29, #30, #31, #33, #34, #39, #40) |
| Required new images | **20** (16 ready + 4 held) |
| Proposed final catalog count | **230** (210 + 20); first step 226 if the 16 ready recipes are approved first |

## 3. Baseline preservation (verified)

| Item | Value |
|---|---|
| Recipes | 210 |
| Canonical ingredients | 144 |
| Registered images | 210 manifest entries (212 WebP, 2 pre-existing unreferenced) |
| Tests | 1,712 passed, 1 skipped (full suite run in this Stage P1 work) |
| Typecheck | exit 0 |
| Application source files | Unchanged |
| Existing modified/untracked files | Preserved |
| Commits / pushes / deploys / dependency installs / env changes / migrations | None |
| Stage D.3 acceptance | Not changed; still NOT FULLY ACCEPTED |
| Legacy 57-record nutrition correction register | Unchanged |
| Existing 210 images | Unchanged |

## 4. Numbered owner approval decisions

| # | Decision required | Recommendation |
|---|---|---|
| D-01 | Accept the ingredient-level duplicate and variant decisions: 0 exact duplicates; #32, #34, #35, #36, #40 are distinct variants with their own new records; all 20 candidates become new recipe ids | Approve |
| D-02 | Approve the 16 ready recipes for implementation with the stated default variants and assumptions (see validation report section 3 and nutrition audit section 5) | Approve |
| D-03 | Clear or keep the 4 holds: #21 (veg quantity + add mince-cooking step), #35 (ginger-garlic/water amounts + masala blend label + portion size), #36 (cooked vs soaked rice + onion/tomato count), #40 (batch yield in balls + whey default + "High-Protein" title) | Resolve all 4 holds; their defaults are proposed in the reports |
| D-04 | Approve the 18 new canonical ingredient identities (egg-white, chicken-mince, honey, moringa-leaves, walnuts, italian-herb-mix, chilli-sauce, whole-wheat-pasta, whole-wheat-noodles, salmon, mustard-sauce, pav-bhaji-masala, tandoori-masala, chickpeas-cooked, whey-protein, chia-seeds, vanilla-extract, dark-chocolate-chips) | Approve; registry 144 → 162 |
| D-05 | Do NOT add the source alternatives: ham, chicken sausage, stevia, maple syrup, dill, parsley, paprika, Kashmiri chilli, chicken stock, olive oil — keep them as substitution notes only | Approve (default recipes stay simpler and safer) |
| D-06 | Composite-product evidence: `chilli-sauce`, `pav-bhaji-masala`, `tandoori-masala`, `italian-herb-mix`, `mustard-sauce`, `dark-chocolate-chips`, `whey-protein`, `whole-wheat-noodles` use provisional values until a named label is recorded. Provisional entries fail closed for soy/wheat/milk until the label is checked | Approve with provisional values; owner supplies labels or accepts the fail-closed allergen states |
| D-07 | Serving and yield basis: each source list is one portion; write recipe rows for 2 servings (twice the list) to keep the `servings: 2` baseline; #40 = 4 balls = 2 servings ("per 2 balls") | Approve |
| D-08 | Nutrition values: use the engine-calculated per-serving values as application values; keep the source macros only as reference; do not copy source macros. #38 qualifies for `high-protein` (36 g P); #40 does not (8–10.5 g P per 2 balls) | Approve; rename #40 to drop the unsupported "High-Protein" claim, or keep the title and accept that it cannot be tagged high-protein |
| D-09 | Default variant choices: #23 corn flour (not rice flour), #24 oats + chilli powder (not breadcrumbs + paprika), #27 besan, #29 oil, #30 whole-wheat pasta, #31 water, #33 hung curd + coriander, #34 ghee, #35 oil + whole-wheat bread, #37 butter, #38 milk + chocolate whey, #39 honey, #40 whey included | Approve |
| D-10 | Greek yogurt: keep `hung-curd` as default for #33 with a recipe-line note; do not add a separate `greek-yogurt` identity unless a named low-fat product is chosen | Approve |
| D-11 | Food safety corrections: add the temperature cues (poultry 74°C, fish 63°C, egg 71°C), raw-handling notes, mince-cooking step for #21, cook-through cue for #28, rice handling for #36, chilling time for #39, refrigeration for #40, and the 10 timing corrections | Approve |
| D-12 | Meal roles: #21 breakfast; #22–#26 complete; #27 snack; #28–#29 complete; #30–#31 complete; #32–#33 complete; #34–#35 snack; #36 complete; #37–#38 breakfast; #39 dessert; #40 snack (never a standalone dinner) | Approve |
| D-13 | Image specifications: 20 new images, 1184 × 880 WebP, AI-ED provenance; generate only after recipe approval; held recipes not generated until cleared | Approve |
| D-14 | Implementation of the expansion (recipe data, 18 ingredient entries + `diet.ts` meat ids, allergens, images) | Required after approval; NOT started |

## 5. Assessment documents

| Document | Status |
|---|---|
| `STAGE_P1_RECIPE_VALIDATION.md` | Complete (source verified, 20 candidates) |
| `STAGE_P1_DUPLICATE_AND_VARIANT_REGISTER.md` | Complete (ingredient-level comparisons) |
| `STAGE_P1_CANONICAL_INGREDIENT_REGISTER.md` | Complete (18 new identities proposed) |
| `STAGE_P1_NUTRITION_AND_YIELD_AUDIT.md` | Complete (calculated vs source, variants, conversions) |
| `STAGE_P1_FOOD_SAFETY_AND_ALLERGEN_REVIEW.md` | Complete (all 20 instructions reviewed) |
| `STAGE_P1_IMAGE_SPECIFICATIONS.md` | Complete (20 specifications) |
| `STAGE_P1_APPROVAL_REGISTER.md` | Complete (this file) |
