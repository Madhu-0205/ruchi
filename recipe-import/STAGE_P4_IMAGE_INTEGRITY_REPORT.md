# STAGE P4 — IMAGE INTEGRITY REPORT

Date: 2026-12-26
Scope: integrity of the 20 new Stage P4 image assets and the manifest.

## 1. Counts (actual, measured)

| Check | Before Stage P4 | After Stage P4 | Status |
|---|---|---|---|
| Recipes | 230 | 230 | PASS (unchanged) |
| Ingredients | 162 | 162 | PASS (unchanged) |
| Manifest entries (`RECIPE_IMAGE_MANIFEST`) | 210 | **230** | PASS |
| WebP files in `public/food/` | 212 (210 referenced + 2 pre-existing unreferenced) | **232** (230 referenced + same 2 unreferenced) | PASS |
| Recipes with a resolved image (`foodImageFor`) | 210 of 230 | **230 of 230** | PASS |
| Existing WebP files changed or deleted | — | **0** | PASS |
| Existing 210 manifest entries changed | — | **0** | PASS |
| New WebP files not referenced by the manifest | — | **0** | PASS |
| Manifest entries with a missing file | — | **0** | PASS |

## 2. Per-file integrity

| Check | Result | Status |
|---|---|---|
| `sharp` metadata: format = `webp` for all 20 | 20 / 20 | PASS |
| `sharp` metadata: width = 1184, height = 880 for all 20 | 20 / 20 | PASS |
| Header check (RIFF/WEBP + VP8 width/height decode) in the new test | 20 / 20 | PASS |
| Unique SHA-256 across the 20 new files | 20 unique hashes | PASS |
| File size range | 99,760 – 197,368 bytes | PASS |
| Manifest `aspectRatio` | `"1.3455"` on all 20 | PASS |
| Manifest `width` / `height` | 1184 / 880 on all 20 | PASS |
| Manifest `focal` | `"50% 50%"` on all 20 | PASS |
| Manifest `telugu` | `""` on all 20 (not guessed; owner-supplied only) | PASS |
| Manifest `alt` | exact handoff text, > 20 chars, no placeholder text | PASS |
| Manifest `provenance` | exact string on all 20: `AI-generated editorial photograph created for RUCHI. Not evidence that the recipe was physically cooked.` | PASS |
| Manifest `verification` | `"verified"` on all 20 after full-resolution review of the final WebP | PASS |
| Path | `/food/<recipe-id>.webp` → `public/food/<recipe-id>.webp` for all 20 | PASS |

## 3. Manifest diff check

`git diff src/lib/data/image-manifest.ts`: **220 insertions, 0 deletions** — only the 20 new entry blocks were appended before the closing brace. No existing entry was edited.

## 4. Automated checks added

- `src/lib/data/__tests__/stage-p4.test.ts` (new, 4 focused tests):
  1. manifest has 230 entries; every recipe id is registered; no extra manifest key exists;
  2. every new entry has the approved fields, exact provenance and `verification: "verified"`;
  3. every new file exists, decodes as 1184 × 880 WebP, and has a unique SHA-256;
  4. `public/food/` has 232 WebP files and every manifest `src` file exists.
- `src/lib/data/__tests__/stage-p3.test.ts`: the old "210 entries / no P3 images" assertion was replaced with the final Stage P4 state (230 entries, every P3 recipe registered at `/food/<id>.webp`). The change reflects the authorised Stage P4 scope; no unrelated assertion was weakened.

## 5. Contact sheet

`recipe-import/STAGE_P4_CONTACT_SHEET.jpg` — 1712 × 1272 JPEG, 451,546 bytes, 5 × 4 grid with the recipe number, recipe id and title under each of the 20 thumbnails. Visual check of the sheet: PASS (all 20 thumbnails and labels present, labels readable).

## 6. Result

Image integrity: **PASS**. No missing asset is registered; no existing asset was changed; no orphan new asset exists.
Owner approval of the images: **NOT GIVEN** (see `STAGE_P4_OWNER_IMAGE_REVIEW.md`).
