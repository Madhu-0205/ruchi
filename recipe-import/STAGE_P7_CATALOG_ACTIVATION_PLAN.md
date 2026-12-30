# STAGE P7 — CATALOG ACTIVATION PLAN (P8 HANDOFF)

Date: 2026-12-29
Scope: plan only. No recipe is active yet. Active catalog remains **230** recipes, **230** manifest entries and **232** WebP files. **35** recipes are prepared in `src/lib/data/recipes-p7-staged.ts`; **0** images are generated.

## 1. Current staging design

- `src/lib/data/recipes-p7-staged.ts` exports `STAGED_RECIPES_P7` (35 finalized recipes) and `STAGED_RECIPE_P7_COUNT`. It imports `prepareImportedRecipes()` from `recipes.ts`; it is not imported by `recipes.ts` and does not enter active `RECIPES`, search, Home, Discover, planner or image manifest.
- Ingredients are active in the canonical catalog (184 total) for search, allergen classification, nutrition and Kitchen matching; no new ingredients are needed in P8.
- No feature flag or parallel catalog was created. Staging is one data file with one test entry point; P8 should remove the split by importing the prepared recipes into the active catalog.

## 2. Exact P8 activation changes

1. **Generate images:** using this stage's image handoff register, generate 35 WebP files at `public/food/<id>.webp`, 1184×880, and review each. Do not modify or delete the existing 232 WebP files (P4 hashes must stay valid).
2. **Add manifest entries:** add exactly 35 records (one per staged id) to `src/lib/data/image-manifest.ts` using the exact provenance string and `description-review` until reviewed, then `verified` after review. Manifest becomes **265** entries. No extra entries.
3. **Activate recipes:** in `src/lib/data/recipes.ts`, import the staged base/array and spread the finalized recipes into `RECIPES` (for example `...STAGED_RECIPES_P7`) or move the data into the active import chain. Do not re-finalize already prepared records in a way that doubles tags or shifts values; if moving raw data, use the existing `prepareImportedRecipes()` path once. `RECIPE_COUNT` becomes **265**.
4. **Keep recipe data unchanged:** source quantities, roles, times, equipment and substitutions stay as staged. Do not activate with altered nutrition or omitted ingredients.
5. **Update hardcoded test expectations:** active recipe count 230 → **265** in `stage-p3.test.ts`, `stage-d.test.ts`, `stage-p4.test.ts`, `readiness.test.ts` (line 419), `measurement-evidence.test.ts` (lines 269/281); ingredient count remains **184**. Manifest count 230 → **265** and WebP count 232 → **267** in `stage-p4.test.ts`; Stage P3 manifest test expects 230 → **265**. Update Stage D `NEW_IDS` only if test intent requires it; keep existing recipe records unchanged. Do not weaken image integrity assertions.
6. **Update staging tests:** `stage-p7.test.ts` currently asserts staged recipes are not active and manifest has 230 entries; after activation, change these assertions to verify 265 active recipes, 35 manifest entries/WebP files present, and preserve all behavior/nutrition/safety/substitution tests. Do not delete assertions without replacement coverage.
7. **Check active consumers:** run `tsc`, lint, focused tests (P3/P4/P7/readiness/measurement-evidence/dataset) and full suite, then production build. Check Home/Discover/planner counts, search aliases and card rendering for 485 minutes.
8. **Do not commit/push/deploy** unless the owner explicitly asks in P8.

## 3. Counts and integrity gates

| Item | Before P8 (now) | After P8 |
|---|---|---|
| Active recipes | 230 | 265 |
| Prepared/staged recipes | 35 | 0 (moved active) |
| Active ingredients | 184 | 184 |
| Manifest entries | 230 | 265 |
| WebP files in `public/food/` | 232 | 267 |
| Staged manifest entries | 0 | 0 |

Gate rule: do not activate any of the 35 without its real WebP and manifest entry. The current `stage-p4` test deliberately requires every active recipe to have a real image. There is no pending-image exception in P7.

## 4. Rollback / safety notes for P8

- Before activation, `git diff` must show only intended P8 image/manifest/recipe-index/test changes; do not touch environment, auth, migrations or unrelated screens.
- If one image fails review, hold that recipe and activation as a set, or obtain explicit approval for a reduced activation set; do not add fake manifest entries or skip image tests.
- Keep `recipe-import/protein-collection-35.md` unchanged.

## 5. Currently open before P8

- 35 images and manifest entries do not exist.
- Several nutrition profiles are provisional and need labels/references (listed in canonical evidence/final acceptance).
- One P6.1 swap (#1 garam masala → pav bhaji masala) remains unsupported by the pantry-swap model.
- 485-minute display may be reformatted in P8; current honest raw-minutes display is not a data blocker.
- No database migration is required for P8 recipe activation because ingredients and recipes are static TypeScript.
