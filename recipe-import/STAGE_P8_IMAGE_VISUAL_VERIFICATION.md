# Stage P8 — Image Visual Verification

## Method
Every generated image was downloaded, converted to 1184×880 WebP, and inspected from contact sheets and individual review images. Contact sheets: `recipe-import/STAGE_P8_CONTACT_SHEET.jpg` plus grouped sheets.

## Result
- PASS: 34 of 35.
- HOLD: 1 of 35 (`spinach-egg-white-shakshuka`).

## P9 Update
- The shakshuka image was regenerated 5 more times in P9. Every variant still shows a runny/sunny-side-up yolk.
- The recipe has been **deactivated** from the active catalog (RECIPES) because its image does not meet the fully-set-yolk requirement.
- The image file is preserved as an orphan (`public/food/spinach-egg-white-shakshuka.webp`).
- The manifest entry was removed to keep the catalog consistent.
- The recipe data remains in `RECIPES_PROTEIN_35_BASE` for future reactivation once a suitable image is available.
- Blocker: image generation model cannot produce fully set yolks in a shakshuka context.

## Accepted notes
- #29 `tofu-bhurji-peas-tomatoes`: tofu is cubed rather than crumbled, accepted.
- #9 `peri-peri-chicken-sweet-potato`: chicken pieces are irregular and served with roasted potato cubes.
- #13 `zero-oil-chicken-keema-matar`: chicken appears as small crumbles in a dry masala.
- #34 `honey-chilli-chicken-capsicum`: bite-size chicken pieces with peppers and rice.

## HOLD
- #11 `spinach-egg-white-shakshuka`: every generated variant shows a runny/sunny-side-up yolk. The recipe requires fully set whites and yolk. The file is registered and tests pass, but the image is not visually accepted. Further regeneration or owner decision is required.

## Not verified
- Owner visual approval.
- Physical cooking.
- External AI/Gemini verification.