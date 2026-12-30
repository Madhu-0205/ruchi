# Stage P8 — Image Integrity Report

## Automated checks
- `npx vitest run src/lib/data/__tests__/stage-p8.test.ts`: 8 tests passed.
- All 35 protein images exist as `public/food/<id>.webp`.
- All 35 images are 1184×880 WebP.
- No duplicate SHA-256 bytes among the 35 new images.
- No new image duplicates any of the previous 230 registered images or the two known orphans.
- Manifest has 265 unique keys and 265 entries.
- Registered image files all exist.
- Orphan WebP files remain exactly `andhra-thali.webp` and `chapati.webp`.

## Counts
- Recipes: 265.
- Ingredients: 184.
- Manifest entries: 265.
- WebP files: 267.

## Baseline preservation
- The 230 pre-existing manifest images and two orphans were not overwritten.
- Source file hash for `recipe-import/protein-collection-35.md` was not changed by P8.