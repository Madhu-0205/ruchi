# Stage P8 — Cooking-First Browser Report

## Environment
- Production build: `npm run build` then `npm run start -- --hostname 127.0.0.1 --port 3100`.
- Browser: incognito guest tab. The default profile is an authenticated user and was not used for mutations.

## Verified
- Home loads at 390px.
- Recipe detail `soya-oats-upma` loads at 320, 390, 430, 768 and 1440px with no page-level horizontal overflow on the recipe screen.
- Discover, Kitchen, Planner and cooking screens load at 390px with no page-level horizontal overflow.
- Start cooking opens the allergy review sheet in production.
- Confirming no allergies opens the ingredient check sheet.
- Marking all six ingredients as available enables Start cooking.
- Cooking mode opens and Stop cooking returns to recipe detail.
- Equipment display works; `prefs.equipment` is stored and displayed but is not used as a matching gate.

## Not verified
- Authenticated owner workflow.
- Physical cooking.
- Owner visual approval.