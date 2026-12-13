# RUCHI — M0 Regression Test Report

All commands below were executed in the repository root on 2026-11-27, on branch `main` at
`9bb67bd0226d3d258589e26681e07a724ae04eb1`.

---

## 1. Commands and actual results

| # | Command | Exit | Result |
|---|---|---|---|
| 1 | `npx tsc --noEmit` | 0 | No type errors (project-wide, including tests) |
| 2 | `npx vitest run` | 0 | **94 test files passed, 1 skipped (95)** · **1445 tests passed, 1 skipped (1446)** |
| 3 | `npx next lint` | 0 | `✔ No ESLint warnings or errors` |
| 4 | `npx next build` | 0 | Production build succeeded; 13 routes compiled |

Notes:

- Commands 1–2 were re-run after the runner restart; the worktree is unchanged.
- Command 3 (`next lint`) prints a deprecation notice for Next 16 but reports no findings.
- Command 4 was run before the last test-only edit (a Vitest timeout bump in the new test file);
  application code was not touched afterwards. Build is therefore valid for the shipped code, and
  `tsc` re-validated the test file.

### Baseline comparison

| | Before M0 | After M0 |
|---|---|---|
| Test files | 93 passed, 1 skipped | 94 passed, 1 skipped |
| Tests | 1406 passed, 1 skipped | 1445 passed, 1 skipped |
| Typecheck | exit 0 | exit 0 |

Net: **+39 tests, 0 failures, 0 skips added**.

---

## 2. Tests added

`src/lib/food/__tests__/m0-safety.test.ts` — 37 tests.

| Block | Tests | What is exercised |
|---|---|---|
| M0-A allergy safety | 11 | recommend / nearRecipes / chooseForMe / filterRecipes / searchRecipes / browseCatalog / evaluateRecipe / evaluateCooking / unsafeRecipeReason / generateOpportunities / bestRecipeFor / preferenceStatusOf, including omitted-status and all four blocked preference reads |
| M0-B dosakaya | 6 | distinct record; cucumber aliases preserved; no cross-resolution; cucumber recipe references valid; no nutrition provenance; zero alias collisions |
| M0-C measurement | 7 | mass↔mass, volume↔volume, water density, spice/oil unresolved, no 1/5/15/100/200 g fallback, count-with and count-without piece mass, preparation-state non-borrowing, unresolved nutrition honesty and serving scaling |
| M0-D identity | 9 | canonical id, English alias, Telugu script alias, case/spacing/punctuation/NFC, transliteration variants, explicit ambiguity, unknown → unresolved, compatibility path equivalence, free-text scanning |
| M0-E nutrition | 3 | unavailable ≠ 0, single-counting of resolved lines, per-serving derived from batch |

---

## 3. Existing tests updated (contract changes, not weakened assertions)

| File | Reason |
|---|---|
| `dataset.test.ts` | Exempts `dataStatus: "unavailable"` food from positive-value assertions; declared-nutrition parity now asserted only where the engine can resolve every line, otherwise asserts unresolved lines exist; tag derivation checks protein/cost only for complete recipes; kcal/cost ranges keep upper bounds for all recipes. |
| `nutrition.test.ts` | Range floors apply to complete recipes; partial recipes must report ≥ 0 and at least one unresolved line (previously the floors silently encoded invented conversions). |
| `phase1a2-contract.test.ts` | `complete` now asserted to equal "no unresolved lines"; batch-sum test skips unresolved lines on both sides; oil tbsp assertions changed to `null` + reason. |
| `units.test.ts` | tbsp/tsp no longer convert for a density-less ingredient; new positive case for water's SI density; countable expectation uses the catalog piece mass (single source of truth). |
| `measurement.test.ts` | Default catalog now ships exactly one density (water) instead of none. |
| `measurement-evidence.test.ts` | Expected counts updated to the measured post-M0 dataset (162 unresolved-line recipes, 1 complete, 1 unavailable nutrition); the five count foods remain the only unresolved *measurement requests*. |
| `catalog-migration.test.ts` | `dosakaya` is `unavailable` with 0 records; `summary.unavailableNutrition` is 1. |
| `nutrition-integration.test.ts`, `nutrition-records.test.ts` | Catalog coverage excludes foods with no composition data and asserts they are absent (not zero-filled). |
| `allergen-policy.test.ts` | The unavailable food is deliberately unclassified; Discover gate test supplies an explicit confirmed selection. |
| `match*.test.ts`, `core-experience.test.ts`, `ai.test.ts`, `allergy-*.test.ts` | Supply the now-required `allergyStatus` (`confirmed_none` for neutral fixtures, `confirmed_selection` where allergens are asserted). |

No assertion was deleted to make a failure disappear; each change either states a review state that
was previously implicit or replaces an assertion that encoded the removed unsafe conversion.

---

## 4. Existing failures

None at completion. During implementation, 24 tests failed and each was traced to one of the four
intended contract changes; after the updates above the suite is green.

One transient failure occurred in the new suite under full-suite parallelism (a free-text scan test
exceeded Vitest's 5 s default because it compiles Unicode alias regexes for 94 ingredients). It
passes in isolation and was fixed by giving that test an explicit 20 s timeout; no product code was
slowed or bypassed.

---

## 5. Unverified scenarios (explicitly not tested)

1. **Rendered UI**: Kitchen's review note and Home's lists are not render-tested (no React Testing
   Library installed). They are covered by their engine calls plus source review.
2. **Real browser flows**: sign-in, scan upload, cooking timer, push notifications — untouched by M0
   and not exercised here.
3. **Database/persistence migration**: none was written or run; dosakaya historical rows are a
   documented design, not an executed change.
4. **Density-dependent conversions**: everything except water is unresolved by design, so no
   positive volume→mass case exists for real foods yet.
5. `next build` was not re-run after the final test-only timeout edit (application code unchanged).
