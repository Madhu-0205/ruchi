# Stage P8 — Final Acceptance

## Status
P8 activation is complete in code and tests. 34 of 35 generated images are visually accepted. One image remains HOLD.

## Final counts
- Recipes: 265.
- Ingredients: 184.
- Manifest entries: 265.
- WebP files: 267 (265 registered + 2 known orphans).

## Verified
- `npx tsc --noEmit`, `npm run lint`, `npm run build` and `npx vitest run` pass.
- All 35 recipes activate and pass schema validation.
- Kitchen matching and 24 swaps pass automated tests.
- #31 remains 485 minutes and is not quick.
- #32 requires a blender and includes 15 minutes chilling.
- Production browser flow works in an incognito guest tab.

## Not accepted / not verified
- `spinach-egg-white-shakshuka` image is HOLD because the yolk appears runny.
- Authenticated owner workflow was not tested.
- Owner visual approval, physical cooking, nutrition label verification and external AI verification remain NOT VERIFIED.

## Handoff
Owner review is required before P9. If the HOLD image is accepted or regenerated, update `STAGE_P8_IMAGE_VISUAL_VERIFICATION.md` and the contact sheets.