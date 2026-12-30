# STAGE P7 — REGRESSION REPORT

Date: 2026-12-29
Scope: actual checks run in Stage P7 after implementation. No skipped test is counted as passing. No existing test assertion was weakened to hide a failure.

## 1. Commands and actual exit codes

| Check | Command | Result | Exit code |
|---|---|---|---|
| Focused P7 tests | `npx vitest run src/lib/data/__tests__/stage-p7.test.ts` | 24 passed / 24 | **0** |
| TypeScript | `npx tsc --noEmit` | no errors | **0** |
| ESLint | `npm run lint` | no warnings or errors (`next lint` only prints its deprecation warning) | **0** |
| Full automated suite | `npx vitest run` | **127 files passed, 1 skipped (128)**; **1821 tests passed, 1 skipped (1822)** | **0** |
| Production build | `npm run build` | compiled successfully; 11/11 static pages generated; routes built | **0** |
| Focused Stage P3 / Stage D / Stage P4 after update | run during work | passed with updated ingredient count 184 / slice check | 0 |

Baseline before P7: 1797 passed, 1 skipped (126 files passed, 1 skipped). Added 24 tests in one new file = 1821 passed, 1 skipped (127 files passed, 1 skipped). The one skipped file is the existing live-inference smoke test, unchanged; it is not counted as passing.

## 2. Issue found and fixed during regression

Adding an estimated density for `skimmed-milk` initially failed `src/lib/household/__tests__/conversion-evidence.test.ts`: that existing test requires any density/piece mass in the ingredient catalog to match migration 0012 seed rows. Editing the migration was not warranted (and DB migrations are out of scope), and recipe lines for #31 are stored in grams, so the unneeded density was removed. No migration or seed was changed. After removal, the focused test and full suite passed.

This was a real test failure; it is reported rather than hidden.

## 3. Existing tests changed

- `src/lib/data/__tests__/stage-p3.test.ts`: ingredient catalog expectation 162 → **184** because 22 real ingredients were added; `INGREDIENTS.slice(144)` exact list check changed to `slice(144, 162)` so the Stage P3 18 entries are still checked exactly and Stage P7 entries follow. Recipe count, manifest count and all recipe behavior assertions stay the same (230 active).
- `src/lib/data/__tests__/stage-d.test.ts`: ingredient catalog expectation 162 → **184**; all allergen-profile, recipe, diet and behavior assertions unchanged.

No active recipe count, manifest count, WebP count, image hash, nutrition threshold, allergy gate or matching assertion was weakened.

## 4. Stage P7 focused test coverage (24 tests)

1. **Staging and catalog preservation:** 35 staged ids, active 230, no active id collision, all 65 ids unique across active+staged, manifest 230 with no staged entries, 232 WebP files and no staged WebP files.
2. **Schema validation:** every staged recipe validates through `recipeSchema`; estimated status, servings 1, scalable lines, time sums.
3. **Canonical ingredients:** 184 total, 162 preserved, exact 22 new ids unique, no basa/kingfish, all allergen profiles present, diet validation empty for active and staged, new ids not pantry.
4. **Aliases:** `fennel powder` → fennel seeds, `korralu` → foxtail millet, `mozzarella` → new mozzarella, processed cheese resolves to cheese; no old alias conflict.
5. **References and usage:** every new ingredient used by staged recipes; all recipe lines and substitution ids resolve.
6. **Authenticity:** approved renames; only supported High-Protein titles; #8 dry 30 g default and texts; dry rice 50 g in #10/#17; boiled kala chana 120 g; #19 30 g / #24 40 g boiled soya; tilapia default and no basa/kingfish swap; #18 egg-free and estimated amounts; #31 485/480, #32 blender/20 min/38 g milk, #35 microwave safety.
7. **Nutrition:** complete for all 35; availability estimated; key recalculated values; quick count 24; high-protein count 29; threshold-equivalent tag derivation using unrounded protein; scaling at 1/2/3/4/6 servings; 720-minute and blender schema acceptance/rejection.
8. **Food safety:** poultry 74°C (8 recipes), eggs 71°C, fish/prawn 63°C, pressure-cooker natural release/never force valve, kidney beans, cooked-rice handling, shakshuka yolks, egg bhurji fully set, overnight 4°C, microwave 10-second steps/mitts/rest.
9. **Allergens and diet:** declared new allergens; soy/fish/milk unsafe; four composite fail-closed unknown cases; milk unsafe for dairy recipes; egg-free #18; all recipes allowed with confirmed-none suitable diet, blocked when allergy review missing; vegetarian/eggetarian/nonveg gates.
10. **Substitutions:** exactly 24 implemented; unsupported swaps absent; all rules valid, non-pantry missing ids, authored quantities, notes; readiness/plan/replacement/adapted step text/nutrition recomputation verified for every rule; adapter shows replacement and removes original name; low-fat paneer swap recalculates.
11. **Kitchen matching:** all-core available → ready/cook; empty → review_ingredients; explicit missing → false with missing count; dry soya does not satisfy boiled soya; boiled soya does not satisfy dry granules; replacement option prioritizes ingredient in Kitchen and requires explicit selection.
12. **Start/recommendation:** allergy needs_review → review_allergy; hard soy conflict → blocked_conflict; dessert/snack roles excluded from complete meal; staged matcher works with optional pool; #31 not quick/not 15-min; dessert appears only in dessert context; active matcher still returns only active recipes.

## 5. Checks not performed / not verified

- No physical cooking, thermometer or appliance test.
- No real authenticated browser walkthrough, screenshot or device UI check.
- No real Gemini/AI call; external services were not tested.
- No image generation, image review or manifest activation (out of P7 scope).
- No database migration was run; no database state was changed.
