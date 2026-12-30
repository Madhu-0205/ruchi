# Stage P8 — Pre-Activation Review

## Scope
Stage P8 activates the 35 protein-collection recipes into the canonical RUCHI catalog, registers 35 new WebP images, and verifies Kitchen matching, swaps, cooking-first flow, responsive layout and regressions.

## Baseline preserved
- Source file: `recipe-import/protein-collection-35.md` (unchanged).
- Active recipes before P8: 230.
- Ingredients before P8: 184.
- Manifest entries before P8: 230.
- WebP files before P8: 232 plus two known orphans (`andhra-thali.webp`, `chapati.webp`).

## P8 changes
- Moved staged data to `src/lib/data/recipes-protein-35.ts` as `RECIPES_PROTEIN_35_BASE`.
- Activated all 35 through `finalizeImported(validate(...))` in `src/lib/data/recipes.ts`.
- Removed optional staged recipe pool from `src/lib/engine/match.ts`.
- Inserted all 35 manifest records into `src/lib/data/image-manifest.ts`.
- Added `src/lib/data/__tests__/stage-p8.test.ts`.

## Final counts
- Recipes: 265.
- Ingredients: 184.
- Manifest entries: 265.
- WebP files: 267 (265 registered + 2 known orphans).

## Known limits
- Authenticated owner workflow was not tested.
- Owner visual approval, physical cooking, nutrition label verification and external AI verification remain NOT VERIFIED.
- One image remains HOLD: `spinach-egg-white-shakshuka` (runny/sunny-side-up yolk; recipe requires a fully set yolk). All other 34 generated images are accepted.