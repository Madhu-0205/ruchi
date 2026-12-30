# STAGE P6 — IMPLEMENTATION BLUEPRINT

Date: 2026-12-29
Status: **PLAN ONLY. NOT AUTHORIZED. NO CODE WAS CHANGED.** Implementation starts only after the owner resolves the approval register and gives separate written authorization.

## 1. Scope and guardrails

- Add only owner-approved recipes from `recipe-import/protein-collection-35.md`. Preserve the source file byte-for-byte (already copied; do not edit).
- Do not modify existing recipe rows, existing ingredient nutrient values, existing allergen profiles, existing images or existing tests' intent. Do not regenerate or replace any existing image.
- Do not commit, push, deploy, change env, install dependencies or run a DB migration. RUCHI recipe data is static TypeScript data; no database migration is expected.
- If only the 24 PASS recipes are authorized first, catalog becomes 254. If HOLDs later resolve, catalog can grow to 265. Do not force either number.
- Engine owns nutrition, cost and tags: recipe rows store ingredient lines only; `finalizeImported` derives nutrition/cost/tags. Never copy source macros.
- All new nutrition profiles are provisional. Capture real references/labels before shipping; never invent FDC/IFCT values.
- No automatic substitution. Only `recipe.substitutions` swap entries are used by Kitchen.

## 2. File-level change plan

| File | Planned change | Notes |
|---|---|---|
| `src/lib/data/ingredients.ts` | Add the 23 approved canonical identities with per-100 g nutrition, density/piece mass evidence where relevant, and `ASSUMED_PANTRY` entries only where owner approves. Add alias `fennel powder` → `fennel-seeds`. | New ids: `soya-granules`, `broccoli`, `quinoa`, `rajma-cooked`, `sweet-potato`, `zucchini`, `lettuce`, `foxtail-millet`, `skimmed-milk`, `masoor-dal`, `kala-chana-cooked`, `roasted-chana`, `oat-flour`, `paneer-low-fat`, `mozzarella`, `basa`, `tilapia`, `kingfish`, `pita-bread`, `whole-wheat-chapati`, `peri-peri-seasoning`, `biryani-masala`, `tomato-sauce`. Do not merge these with existing dry/cooked or processed ids. Verify no duplicate ids or aliases. |
| `src/lib/food/allergens.ts` | Add 23 allergy profiles: soy for `soya-granules`; milk for `skimmed-milk`, `paneer-low-fat`, `mozzarella`; fish for `basa`, `tilapia`, `kingfish`; wheat (+ fail-closed traces) for `pita-bread`, `whole-wheat-chapati`; none for `broccoli`, `quinoa`, `rajma-cooked`, `sweet-potato`, `zucchini`, `lettuce`, `foxtail-millet`, `masoor-dal`, `kala-chana-cooked`, `roasted-chana`, `oat-flour` (oats cross-contact note); fail-closed composites for `peri-peri-seasoning`, `biryani-masala`, `tomato-sauce`. | Keep existing fail-closed `unknownFor` policy unchanged. `stage-d` test loops every ingredient allergen profile and must stay valid. |
| `src/lib/data/diet.ts` | Add `basa`, `tilapia`, `kingfish` to `MEAT_INGREDIENTS`. Confirm `prawn` already there. | Then `validateDietClassification()` must return `[]` for all recipes. |
| `src/lib/data/schemas.ts` | Only if D-P6-12 approved: raise `timeMin` and `restMin` maxima from 240 to **720** (preferred) and update tests. Only if D-P6-13 approved: add `blender` to equipment enum (preferred). | No schema change for HOLD recipes until decided. Do not add `air_fryer` for #5; use stove/pan default and put air-fryer in a tip. |
| `src/lib/data/recipes-p6.ts` (new) | Add approved recipes as typed `RecipeInput[]` (same pattern as `recipes-m.ts`), then `finalizeImported(validate(RECIPES_P6))`. Include title, description with honest total time/serving yield, required/optional/pantry lines, steps, safety text, tips, appliances, substitutions. | IDs as proposed in approval register. Title renames: #10 "Kala Chana Pulao", #23 "Oats & Egg White Dosa", #28 "Foxtail Millet & Dal Pongal". Drop "High-Protein" from those titles. |
| `src/lib/data/recipes.ts` | Register `recipes-p6` in the catalog composition (import and spread into `RECIPES` before final export) using the same pattern as prior imports. | Confirm `RECIPES` length becomes 230 + approved count. Do not change existing records. |
| `src/lib/engine/nutrition.ts` | No change expected. | `computeNutrition`, `proteinForEligibility` (≥20 g unrounded), fibre field, cost. Confirm new lines have complete nutrition and fibre. |
| `src/lib/data/image-manifest.ts` (exact manifest name to verify) | Later authorized stage only: add one entry per approved recipe with path `/food/<id>.webp`, alt text, provenance string and initial verification status. | No edits in Stage P6. Current state unchanged (230 entries, 232 WebP). |
| `public/food/<id>.webp` | Later authorized stage only: generate the 35 (or approved subset) 1184 × 880 WebP images per `STAGE_P6_IMAGE_SPECIFICATIONS.md`. | 0 generated now. |

## 3. Recipe data rules for the implementation

- **Servings:** 1 for all recipes pending D-P6-04. Yield text in description must match one serving.
- **Times:** use the timing plan in the food safety review. Always `prepMin + cookMin + restMin = timeMin`. Never hide soaking/marination/chilling in cook time. Show long waits in description and steps.
- **Quick tag:** derived by engine when `timeMin <= 20`. Expected quick count is 24 of 35 (all PASS/HOLD outputs listed in the timing table). #32 needs owner decision because its 20 min includes 15 min chill.
- **High-protein tag:** engine-derived when unrounded protein ≥ 20 g. 30 of 35 get it; #7, #10, #23, #28, #33 must not. Do not hardcode tags.
- **Nutrition:** all 35 currently resolve 0 unresolved lines. The exact per-line grams used for validation are in the audit method; recompute after implementation and compare to the audit table within rounding. If a recipe-line quantity changes, recalculate and re-audit before shipping.
- **Safety:** add the specific controls from the food safety table into steps/description (74 °C poultry; 71 °C eggs; 63 °C fish/prawns; pressure-cooker natural release; cooked-rice cooling; overnight refrigeration; microwave rest/hot mug). Safety corrections override unsafe source hints (#25 "soft and moist" → fully set; #11 "whites set" → whites and yolks set).
- **Substitutions:** add only approved rows from the readiness report. Each needs replace/with/reason/note; keep diet and allergen gates active.
- **Pantry:** only items the owner approves are pantry. New fresh proteins/vegetables and all composites/label items stay non-pantry.
- **Steps:** source "How to Cook" stays the base. Add missing safety, timing and equipment detail without inventing ingredients or changing source amounts.

## 4. Test plan (run only after implementation is authorized)

Expected existing hardcoded counts to update **only after** catalog count changes:

| Test file | Current hardcoded baseline | Planned update |
|---|---|---|
| `stage-p3.test.ts` | 230 recipes / 162 ingredients | New totals: 254/185 for PASS-only or 265/185 for all 35; if only some HOLDs approved, exact count. Ingredient total stays 185 only if all 23 approved. |
| `stage-p4.test.ts` | 230 recipes | Match new recipe count. |
| `stage-d.test.ts` | 230 recipes / 162 ingredients loops all allergen profiles | Match new counts; `validateDietClassification()` remains `[]`; allergen checks pass for 23 new profiles. |
| `measurement-evidence.test.ts` | plan summary 230, nutrition complete 230 | Match new count; all new recipes must have complete nutrition/fibre and resolved lines. |
| `readiness.test.ts` | 230 recipes | Match new count; Kitchen missing/unknown blocks Start; no auto-swap. |
| New `stage-p6.test.ts` | — | Add focused tests: 35 (or approved) source-id mapping, expected slow/quick/high-protein tags, renamed titles, new-id uniqueness, alias, allergen fail-closed cases (#19/#34 fish/shellfish, #31 soy unknown, generic oil peanut/sesame/mustard), substitutions only from `recipe.substitutions`, time sums, servings 1. |

Checks for the implementation stage (after separate authorization): `npx tsc --noEmit`, `npm run lint`, the focused test files above, then the full test suite. Stage P3 baseline was 1797 passed/1 skipped; new total depends on new tests. Do not run these now.

## 5. Implementation order (after owner approval and authorization)

1. Record owner decisions in the approval register (append decision/date; do not rewrite history).
2. Add the 23 identities + alias + allergen profiles + diet meat ids. Run the ingredient/allergen/diet validation.
3. Apply approved schema decisions (#31 max time, #32 blender enum).
4. Add approved recipes in `recipes-p6.ts`; register in `recipes.ts`; recompute nutrition and tags; verify counts and names.
5. Update tests and add `stage-p6.test.ts`; run tsc, lint, focused tests then full tests.
6. Generate and register images only in a separately authorized step; review each with `description-review` then `verified`.
7. Stop for review. Commit/push/deploy only on explicit request.

## 6. Hard stops

- Do not implement any recipe while its status is HOLD or its global decision is open.
- Do not change existing ingredient nutrient values, existing recipe rows, existing images or source file.
- Do not invent nutrition references, labels, aliases or Telugu names. Only `korralu` is supplied by the source.
- Do not force the catalog to 254 or 265.
- Do not implement before separate authorization.

**Current state:** all 35 validated, 9 Stage P6 reports written in `recipe-import/`. Application source, tests, images, env and git history remain unchanged from baseline `c9f0a0c` (only the verbatim source and the 9 Stage P6 reports are untracked). Work is stopped for owner review.
