# STAGE P4 — REGRESSION REPORT

Date: 2026-12-26
Baseline: Stage P3 working tree (uncommitted, preserved): 230 recipes, 162 ingredients, manifest 210, `public/food/` 212 WebP, 118 test files passed + 1 skipped, 1732 tests passed + 1 skipped.

## 1. Checks run (actual results)

| Check | Command | Result | Exit |
|---|---|---|---|
| Typecheck | `npm run typecheck` | No errors | 0 |
| Lint | `npm run lint` | `✔ No ESLint warnings or errors` (only the `next lint` deprecation notice) | 0 |
| Focused tests | `npx vitest run src/lib/data/__tests__/stage-p4.test.ts src/lib/data/__tests__/stage-p3.test.ts src/lib/data/__tests__/one-pan-kitchen.test.ts` | 3 files passed, 32 tests passed (stage-p4 4, stage-p3 20, one-pan-kitchen 8) | 0 |
| Full test suite | `npx vitest run` | **119 test files passed, 1 skipped (120); 1736 tests passed, 1 skipped (1737)** — baseline was 118 passed + 1 skipped files and 1732 passed + 1 skipped tests. Delta: +1 file and +4 tests from the new `stage-p4.test.ts`. No test was removed or skipped. | 0 |
| Production build | `npm run build` | Next.js 15.5.28 build completed; all routes generated | 0 |

## 2. Catalog and asset counts

| Item | Before | After | Change |
|---|---|---|---|
| Recipes | 230 | 230 | 0 |
| Ingredients | 162 | 162 | 0 |
| Manifest entries | 210 | 230 | +20 |
| WebP files in `public/food/` | 212 | 232 | +20 |
| Unreferenced pre-existing WebP | 2 | 2 | 0 |
| Recipes with an image | 210 | 230 | +20 |
| Manifest entries with a missing file | 0 | 0 | 0 |
| New WebP files not in the manifest | 0 | 0 | 0 |

## 3. Files changed in Stage P4

| File | Change |
|---|---|
| `src/lib/data/image-manifest.ts` | +220 lines: 20 new entries appended; 0 existing lines changed (`git diff`: 220 insertions, 0 deletions) |
| `src/lib/data/__tests__/stage-p3.test.ts` | the old P3 placeholder test ("manifest 210, no P3 images") replaced with the Stage P4 final-state assertion (manifest 230, each P3 id registered at `/food/<id>.webp`). No other assertion changed |
| `src/lib/data/__tests__/stage-p4.test.ts` | **new** file with 4 focused image integrity tests |
| `public/food/<id>.webp` × 20 | **new** files for recipes #21–#40; no existing file modified |
| `recipe-import/STAGE_P4_*.md` (8 files) and `recipe-import/STAGE_P4_CONTACT_SHEET.jpg` | new reports and contact sheet |
| `.p4-tmp/` | temporary previews; deleted after work |

No change to: recipes data, ingredients data, engine (nutrition, search, match), allergens, diet, taxonomy, schemas, migrations, conversion seeds, legacy 57-record nutrition register, dependencies, env files.

The 13 tracked files modified before Stage P4 (`recipes.ts`, `ingredients.ts`, `nutrition.ts`, `search.ts`, `match.ts`, `diet.ts`, `allergens.ts`, `taxonomy.ts`, `schemas.ts`, and 4 test files) are the Stage P3 changes that were already in the working tree at P4 start. They were preserved and not edited in Stage P4.

## 4. Nutrition, safety and policy regression notes

- No ingredient nutrition value changed in Stage P4. The `whole-wheat-pasta` FDC mismatch is recorded as **NOT VERIFIED** and the catalog value is retained.
- The 8 provisional profiles still fail closed for their unknown allergens.
- #21 safety text is consistent and was not edited (see `STAGE_P4_PRE_IMAGE_QUALITY_REVIEW.md`).
- Protein threshold policy unchanged (20 g high-protein tag/shelf/why tier; 15 g search credit; unrounded `proteinForEligibility`). Audited difference: `soya-potato-patties` (19.66 g unrounded) stays untagged; legacy `garlic-egg-rice` (14.69 g) and `veg-biryani-pot` (14.80 g) qualify for search credit only with unrounded values. High-protein tag counts: 66 legacy + 14 new. Reported, not changed.
- No legacy recipe was re-tagged and no existing test assertion was weakened.

## 5. Result

Regression checks: **PASS**. No regression found in typecheck, lint, focused tests, the full suite or the production build.
