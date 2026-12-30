# Stage P9 — Final Product Acceptance

## Status
P9 stabilization completed. All independently verifiable work is done. One image blocker remains (shakshuka). Owner approval, physical cooking, nutrition label verification and external AI verification remain NOT VERIFIED.

## Final counts
- Recipes: 264 active (230 original + 34 protein collection; 1 deactivated: spinach-egg-white-shakshuka).
- Ingredients: 184.
- Manifest entries: 264.
- WebP files: 267 (264 registered + 3 orphans: andhra-thali.webp, chapati.webp, spinach-egg-white-shakshuka.webp).
- Substitutions: 24.
- Tests: 1829 passed, 1 skipped.
- TypeScript: PASS (exit 0).
- ESLint: PASS (exit 0).
- Build: PASS (exit 0).

## Resolved in P9
- Deactivated spinach-egg-white-shakshuka because its generated image consistently shows a runny/sunny-side-up yolk, while the recipe requires fully set yolk and whites to 71°C.
- Removed its manifest entry so the catalog stays consistent.
- Preserved the image file as an orphan for future regeneration.
- Updated all affected tests to reflect 264 active recipes, 34 protein IDs, 264 manifest entries, 3 orphans, 23 quick, 28 high-protein.
- Regenerated the shakshuka image 5 more times; every variant still shows a runny yolk. Marked as blocker.

## Not verified (genuine external blockers)
- Owner visual approval of all images.
- Authenticated owner workflow (Google/Email sign-in).
- Physical cooking and thermometer testing.
- Nutrition label verification against packaged products.
- External AI/Gemini verification of ingredient photos.
- Real ingredient photo recognition with owner photos.

## Local preview
http://127.0.0.1:3100

## Owner actions still required
1. Review and approve or reject the 34 accepted images (contact sheets in recipe-import/).
2. Decide whether to accept the regenerated shakshuka images (all show runny yolk) or provide a replacement photo.
3. Sign in with Google or Email to verify owner-scoped data, Kitchen, Planner and cooking records.
4. Provide real ingredient photos for scan verification.
5. Perform physical cooking and thermometer verification of food-safety steps.
6. Verify nutrition labels against packaged products where applicable.

## Reports
All reports are under recipe-import/stage-p9/.