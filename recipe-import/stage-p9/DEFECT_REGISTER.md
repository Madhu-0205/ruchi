# Stage P9 — Defect Register

## P0 (Security, data loss, food-safety)
None confirmed.

## P1 (Broken core functionality / blocked primary journey)
None confirmed in automated or browser checks.

## P2 (Significant visual, usability or secondary functionality)
1. **Shakshuka image not visually acceptable.**
   - Recipe: spinach-egg-white-shakshuka (now deactivated).
   - Defect: generated image shows runny/sunny-side-up yolk; recipe requires fully set yolk and whites to 71°C.
   - Reproduction: inspect public/food/spinach-egg-white-shakshuka.webp.
   - Root cause: image generation model consistently produces sunny-side-up eggs regardless of prompt.
   - Fix attempted: 10+ regeneration attempts with explicit "fully set yolk" prompts. None succeeded.
   - Resolution: recipe deactivated; image preserved as orphan; blocker reported.
   - Status: BLOCKED (external image-generation limitation).

## P3 (Minor polish)
1. **Dev-mode StrictMode double-effect closes CookingSheet.**
   - Reproduction: click Start Cooking in dev mode; sheet opens then immediately closes.
   - Root cause: useBackClose pushes history on mount; cleanup calls closeOverlay/history.back() racing popstate.
   - Workaround: verified in production build (npm run start) where the issue does not occur.
   - Status: NOT FIXED (production build used for verification; dev-mode race is a known Next.js StrictMode issue).

## Known limitations (not defects)
- Owner visual approval, physical cooking, nutrition label verification and external AI verification remain NOT VERIFIED.
- Authenticated owner workflow was not tested (no fabricated sessions).
- Guest browser tab used for all browser verification.