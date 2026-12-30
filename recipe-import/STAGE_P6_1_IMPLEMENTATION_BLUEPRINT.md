# STAGE P6.1 — IMPLEMENTATION BLUEPRINT

Date: 2026-12-29
Status: **PLAN ONLY. NOT AUTHORIZED. NO APPLICATION SOURCE WAS CHANGED.** Implementation starts only after the owner gives separate written authorization and resolves the remaining condition (#8 weight state).

## 1. Authorized scope if approved

- Implement **34 approved recipes** from `recipe-import/protein-collection-35.md`; keep #8 `soya-oats-upma` out (HOLD).
- Potential catalog: **230 + 34 = 264 recipes** (not forced to 265). If #8 is later approved, catalog would be 265.
- Potential ingredients: **162 + 22 = 184 ingredients** (not forced to 185). Preserve all 162 existing entries and their nutrition values.
- **No DB migration** is expected: recipe/ingredient data is static TypeScript. Preserve auth, guest, household and database architecture.
- Do not edit the source file. Do not regenerate existing images or change existing recipes/tests' original intent.
- Do not commit, push, deploy, install dependencies or change env.

## 2. File-level change plan

| File | Change | Details / guardrails |
|---|---|---|
| `src/lib/data/ingredients.ts` | Add 22 new identities after existing 162; add 2 aliases; remove `mozzarella` alias from `cheese`; keep `ASSUMED_PANTRY` unchanged. | Ids and values per canonical evidence report. Values: `soya-granules` 345/52/33/0.5/13; `soya-boiled` 138/21/13/0.2/5; `broccoli` 34/2.8/6.6/0.4/2.6; `quinoa` 368/14.1/64.2/6.1/7; `rajma-cooked` 127/8.7/22.8/0.5/6.4; `sweet-potato` 86/1.6/20.1/0.1/3; `peri-peri-seasoning` 280/10/55/6/15; `paneer-low-fat` 160/18/2/9/0; `zucchini` 17/1.2/3.1/0.3/1; `tilapia` 96/20.1/0/1.7/0; `lettuce` 15/1.4/2.9/0.2/1.3; `pita-bread` 275/9.1/55.7/1.2/2.2; `foxtail-millet` 351/12.3/60.1/4.3/8; `skimmed-milk` 34/3.4/5/0.1/0 (density 1.03 g/ml estimated if ml lines used; lines stored in grams); `masoor-dal` 352/25/63/1.1/10.7; `kala-chana-cooked` 164/8.9/27.4/2.6/7.6; `biryani-masala` 300/10/55/8/15; `roasted-chana` 364/19/61/6/17; `tomato-sauce` 70/1.5/15/1/1; `mozzarella` 280/22/2.2/17/0; `whole-wheat-chapati` 294/11.8/47.1/7.4/4.4; `oat-flour` 404/14.7/65.7/9.1/6.5. Set category, aliases, `costPer100` estimates, tags, `nutritionSource` text that states reference vs provisional/label-required. Do not add Basa/Kingfish. All recipe lines use grams/ml, so no new density/pieceMass is required for lines; add only documented density for skim milk if used. |
| `src/lib/food/allergens.ts` | Add 22 profiles exactly as in canonical evidence; keep fail-closed `unknownFor` policy unchanged. | Declared: soy for `soya-granules`, `soya-boiled`; milk for `paneer-low-fat`, `skimmed-milk`, `mozzarella`; fish for `tilapia`; wheat + fail-closed milk/soy/sesame for `pita-bread`, `whole-wheat-chapati`. Fail-closed: `peri-peri-seasoning`, `biryani-masala`, `tomato-sauce` (wheat/milk/soy/mustard/sesame). Others none (oat-flour label cross-contact note). `stage-d` profile loop must pass. |
| `src/lib/data/diet.ts` | Add `tilapia` to `MEAT_INGREDIENTS`. | `prawn` already present. Confirm #15/#20 nonveg and all other 32 approved recipes veg/egg correctly classified; `validateDietClassification()` returns `[]`. |
| `src/lib/types/index.ts` | Add `"blender"` to `Equipment` union. | Required for #32; no other recipe uses it. Update any other Equipment references found by typecheck. |
| `src/lib/data/schemas.ts` | Raise `timeMin` and `restMin` maxima from 240 to **720**; add `"blender"` to equipment enum. | Minimum needed for #31 is `timeMin` 485 / `restMin` 480; 720 is the proposed round 12 h ceiling and only expands bounds. Keep quick threshold unchanged (derived `timeMin <=20`), high-protein threshold unchanged. |
| `src/lib/data/recipes-p6.ts` (new) | Add 34 approved `Recipe` records, then `finalizeImported(validate(...))` in `recipes.ts` (same pattern as `recipes-m.ts`). | Use ids/filenames from final acceptance and grams from nutrition report line lists. `servings: 1`, `testStatus: "estimated"`, estimated `yield`, appropriate `category`/`mealRole` (e.g. #31 breakfast, #32/#35 dessert/snack, #33 snack, rest complete/breakfast as appropriate). Titles: #10 "Kala Chana Pulao", #23 "Oats & Egg White Dosa", #28 "Foxtail Millet & Dal Pongal"; keep six supported High-Protein titles; #19/#24 no High-Protein title. Include safety text and corrections. Include the 25 approved substitutions with `message` notes; no unsupported swaps. Do not include #8. |
| `src/lib/data/recipes.ts` | Import `RECIPES_P6` and spread `...finalizeImported(validate(RECIPES_P6))` into `RECIPES`. | Expected `RECIPE_COUNT` = 264; engine derives nutrition, cost, quick/high-protein/budget tags. No changes to existing recipe records. |
| `src/lib/data/image-manifest.ts` | **Later, separately authorized image stage:** add 34 entries from the image handoff register. | Current file unchanged (230 entries). New entries: `src /food/<id>.webp`, alt text, `telugu: ""`, `focal "50% 50%"`, 1184×880, aspect 1.3455, exact provenance string, verification workflow. |
| `public/food/<id>.webp` | **Later, separately authorized image stage:** generate 34 WebP files. | 0 generated now; existing 232 unchanged. |

## 3. Recipe data rules

- Servings 1; batch = per-serving; estimated yield labels only. All 34 line lists are in `STAGE_P6_1_NUTRITION_AND_SERVING_VERIFICATION.md` Section 2.
- Times from the food safety/timing report: prep + cook + rest = `timeMin`; long waits stay in `restMin`. #31 5/0/480 = 485; #32 5/0/15 = 20; #10 6/16/20 = 42; #17 6/18/20 = 44; #19 5/16/0 = 21 (includes 8 min boil if dry soya); #24 5/15/0 = 20 (includes 8 min boil if dry soya).
- **Soya state:** #1/#8 dry `soya-granules` (only #1 implemented); #19 30 g `soya-boiled`; #24 40 g `soya-boiled`. Never substitute dry `soya-chunks` 40 g as equivalent. Steps: if starting from dry, boil until tender, squeeze, then weigh the required boiled amount.
- **Rice:** #10/#17 line uses `rice` 50 g dry weight; steps say soak 20 min and drain (~100 g soaked). #6/#19 use existing `cooked-rice` 160 g/120 g.
- **Kala chana:** #10 uses `kala-chana-cooked` 120 g; description/tip says it must be boiled first; starting from dry requires separate soak/boil.
- **Missing amounts:** implement estimated clarifications with text in recipe description/steps (do not hide them): #18 onion 20 g, capsicum 20 g, sweet corn 20 g; #22 cucumber 50 g, tomato 50 g; #33 onion 40 g, tomato 50 g, cucumber 50 g; #31/#32/#35 milk 38 g where range; #10/#17 rice as above; #19/#24 boiled soya weights. #22 pita 60 g default.
- **Titles/tags:** engine-derived tags only. Expected 24 quick among 35/34 approved (all quick list); #31 not quick; #32 quick with 20 min including chill. Expected 28 high-protein among 34 approved; not high-protein: #7, #10, #23, #24, #28, #33. Do not hardcode tags or change thresholds.
- **Safety text:** include the specific controls from the food safety report in steps (`safety`/lookFor) and correct unsafe source hints (#11 yolks set, #25 fully set, #19/#24 boiled weight, #10 boiled chana, #31 refrigeration, #32 blender/chill, #35 microwave rest/hot mug).
- **Allergens/diet:** preserve fail-closed composite handling and diet/allergen gates; no restriction removal.
- **Substitutions:** only 25 approved swaps; no automatic replacement; each has qty/unit and message note. Unsupported swaps (#15 basa/kingfish; #19/#24 soya-boiled dry swaps; #8) are not added.

## 4. Test and schema impact (implementation stage only)

Expected existing hardcoded values to update **when recipes/images are added**:
| Test file | Current | Planned |
|---|---|---|
| `src/lib/data/__tests__/stage-p3.test.ts` | RECIPE_COUNT 230; RECIPES 230; INGREDIENTS 162; manifest 230; `INGREDIENTS.slice(144)` equals P3 list | 264 recipes; 184 ingredients; manifest 264 after images; change slice to `(144, 162)` or explicit P3+new expectation; P3 recipe slice(0,210) still valid |
| `src/lib/data/__tests__/stage-p4.test.ts` | RECIPE_COUNT 230; keys 230; WebP files 232; P4 hashes 20 | 264 recipes/manifest after images; 266 WebP files (232 + 34; keep existing P4 hash test); add P6.1 image tests in new test or extend |
| `src/lib/data/__tests__/stage-d.test.ts` | RECIPE_COUNT 230; INGREDIENTS 162; loops every ingredient profile | 264 recipes/184 ingredients; all 22 new allergen profiles present; `validateDietClassification()` stays `[]` |
| `src/lib/food/__tests__/measurement-evidence.test.ts` | plan.summary.recipes 230; recipesNutritionComplete 230 | 264 recipes; complete 264; unresolved 0; all new lines are grams/ml (no new volume/count conversion needed); verify dry-run checks |
| `src/lib/cooking/__tests__/readiness.test.ts` | `RECIPES.length` 230 at line 419 | 264 recipes; existing readiness tests unchanged |
| New `src/lib/data/__tests__/stage-p6_1.test.ts` | — | 34 ids present, #8 absent; 22 new ids unique; aliases; renamed titles; expected quick/HP tags; time sums + #31 485 accepted / >720 rejected if changed; `blender` equipment accepted; all 25 swaps valid/unsupported absent; allergen fail-closed cases; servings 1; line quantities resolve; 34 manifest entries only after images |

Other checks for implementation stage: `npx tsc --noEmit`, `npm run lint`, focused tests above, then full `npx vitest run`. Baseline is 1797 passed/1 skipped; new total depends on new tests. **No tests were changed or run for code in this stage** (baseline tests only were observed green).

## 5. Integration dependencies and ordering

1. Owner resolves #8 state (not required to implement 34, but needed for full 35) and approves the two schema changes.
2. Add ingredients/aliases/allergen/diet profiles; run catalog validation.
3. Add `blender` to `Equipment`/schema and raise time/rest max to 720 (if approved).
4. Add 34 recipes in `recipes-p6.ts`, register in `recipes.ts`; verify nutrition/tags/titles/time sums.
5. Update existing count tests; add `stage-p6_1.test.ts`; run tsc/lint/focused/full tests.
6. **Image/manifest gate:** `stage-p4.test.ts` currently requires every recipe in `RECIPES` to have a manifest entry and every manifest entry to have a real WebP. Therefore recipe activation cannot pass the suite while the manifest remains at 230. Recommended: perform the separately authorized image generation/registration in the same implementation release (generate 34 images, add manifest entries, review `description-review` then `verified`), or obtain explicit owner approval to change the manifest test contract for pending images. Do not silently weaken the test.
7. Cooking-first dependencies after data exists: verify `evaluateIngredientReadiness` and `buildCookingPlan` for representative new recipes; verify `blender` display; audit long-time display (`ThaliHero` derived times and raw "485 min" rendering); no new engine needed. Kitchen quantity tracking remains a known existing limitation (presence only).
8. Stop for review. Commit/push/deploy only on explicit owner request.

## 6. Hard stops

- Do not implement #8 while HOLD; do not force catalog to 265 or ingredients to 185.
- Do not change existing ingredient nutrition, existing recipe records, existing images or the source file.
- Do not invent nutrition references, labels, aliases or product scoop weights; keep provisional flags and label requirements visible.
- Do not add unsupported swaps or auto-replacement.
- Do not generate/register images or change code before separate implementation authorization.
