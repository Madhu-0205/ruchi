# Stage P9 — Regression and Build Results

## Commands and exit codes

### TypeScript
- Command: `npx tsc --noEmit`
- Result: PASS (exit 0)

### ESLint
- Command: `npm run lint`
- Result: PASS (exit 0, no warnings or errors)

### Production build
- Command: `npm run build`
- Result: PASS (exit 0)

### Full test suite
- Command: `npx vitest run`
- Result: PASS (exit 0)
- Tests: 1829 passed, 1 skipped.
- Test files: 128 passed, 1 skipped (129 total).

## Focused regression tests
- stage-p8.test.ts: 8 passed (activation, manifest, WebP integrity, ingredients, nutrition, #31/#32, Kitchen matching, 24 swaps).
- stage-p7.test.ts: 24 passed (catalog preservation, validation, swaps, safety text).
- stage-p3.test.ts: 20 passed.
- stage-p4.test.ts: 4 passed.
- stage-d.test.ts: passed.
- readiness.test.ts: 21 passed.
- measurement-evidence.test.ts: 24 passed.

## Verified invariants
- Existing recipe preservation: 230 original recipes untouched.
- Canonical ingredient integrity: 184 ingredients, all references valid.
- Image manifest integrity: 264 entries, all active recipes.
- Image file integrity: 267 WebP files (264 registered + 3 orphans).
- Allergy safety: centralized assessRecipeAllergens verified.
- Dietary safety: validateDietClassification returns empty for all recipes.
- Nutrition integrity: all 264 active recipes have complete estimated nutrition.
- Recommendation behavior: mealRoleAllowsContext gates verified.
- Kitchen matching: automatic readiness verified for all recipes.
- Substitution behavior: 24 swaps verified with adapted instructions.
- Navigation: screen router and history bridge tested.
- Cooking lifecycle: readiness, buildCookingPlan, decideStartAction tested.
- Owner isolation: not verified (requires authenticated session).

## Test count change from P8
- P8: 1829 passed, 1 skipped.
- P9: 1829 passed, 1 skipped (no change in count; only expectation values updated for deactivated recipe).

## Local preview URL
http://127.0.0.1:3100