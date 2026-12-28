# STAGE P5 — REGRESSION REPORT

Date: 2026-12-26
No application source file was changed in Stage P5. Only reports were added (`recipe-import/STAGE_P5_*.md`) and temporary audit scripts under `/tmp/ruchi-p5/`.

## 1. Commands and actual results

| Check | Command | Actual result | Exit code |
|---|---|---|---|
| TypeScript | `npm run typecheck` | No errors | 0 |
| ESLint | `npm run lint` | `✔ No ESLint warnings or errors` (only the `next lint` deprecation notice) | 0 |
| Focused failure/controlled tests | `npx vitest run` on 17 files | 17 files passed, 294 tests passed | 0 |
| Full automated suite | `npx vitest run` | **119 test files passed, 1 skipped (120); 1,736 tests passed, 1 skipped (1,737)** | 0 |
| Production build | `npm run build` | Next.js 15.5.28 build completed; all routes generated | 0 |

The skipped test is the existing live-inference smoke test (skipped, not passed). No assertion was removed or weakened.

## 2. Baseline vs Stage P5

| Item | Expected baseline | Actual | Status |
|---|---|---|---|
| Recipes | 230 | 230 | PASS |
| Canonical ingredients | 162 | 162 | PASS |
| Manifest image entries | 230 | 230 | PASS |
| WebP files in `public/food/` | 232 (incl. 2 pre-existing unreferenced) | 232 | PASS |
| Passing automated tests | 1,736 + 1 skipped | 1,736 + 1 skipped | PASS |
| TypeScript / ESLint / build | pass | exit 0 / 0 / 0 | PASS |
| Branch / HEAD | — | `main` / `1e49ff3` | PASS |

## 3. Files changed in Stage P5

- `recipe-import/STAGE_P5_*.md` (11 reports).
- No change to `src/`, `public/`, `package.json`, migrations, env files, seeds, tests or manifests.
- No commit, push, deploy, reset, stash, clean, dependency install or migration.

## 4. Cross-checks from the independent audits

- Recipe authenticity #21–#40: PASS; no silent ingredient change (`STAGE_P5_INDEPENDENT_RECIPE_AUDIT.md`).
- Nutrition engine audit over all 230 recipes (deterministic engine):
  - 0 recipes with unresolved ingredient lines; 0 missing calories/protein/carbs/fat at the default serving count and at 1, 2, 3, 4 and 6 servings (1,150 recipe/serving evaluations plus defaults).
  - 0 scaling inconsistencies between batch `total` and `perServing × servings` (tolerance for display rounding).
  - Availability at default servings: calories/protein/carbs/fat = `estimated` for all 230; fiber `estimated` for 228 and `unavailable` for 2 (`sweet-lassi`, `filter-coffee`). Missing fiber is omitted, never converted to zero.
  - Confidence: `calculated` for all 230; `testStatus: "estimated"` for the 30 imported recipes, legacy recipes keep their declared status.
- Image integrity: 230 manifest entries, 232 WebP files, all manifest files present, 0 existing assets changed.
- Stage D.3 legacy 57-record nutrition correction register: unchanged.

## 5. Result

Final regression: **PASS**. No regression found. Typecheck, lint, focused tests (294), full suite (1,736 passed, 1 skipped) and production build all exited 0.
