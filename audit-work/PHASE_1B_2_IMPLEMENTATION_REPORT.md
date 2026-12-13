# RUCHI — Phase 1B.2 Implementation Report

**Phase:** 1B.2 — Unit Conversion and Edible Portion foundation
**Mode:** correctness-first implementation. No feature work, no UI change, no deploy.
**Date:** 2026-11-12

---

## 1. Initial repository state

Verified before any edit:

- Branch: `main`
- HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`
- Working tree: 185 entries in `git status --porcelain` (pre-existing tracked
  modifications and untracked files, none created by this phase).
- Pre-existing Phase 1B.1 modules present and importing cleanly:
  `src/lib/food/canonical-food.ts`, `src/lib/food/identity-map.ts`,
  `src/lib/food/__tests__/*` (48 tests, passing).
- Existing measurement path: `src/lib/engine/units.ts` (`resolveGrams`) and
  `src/lib/engine/nutrition.ts` (`computeNutritionBreakdown`,
  `computeCostBreakdown`, `computeCookedMealTotals`).

Pre-flight gate (Phase 1B.1 stability) passed: 1B.1 modules typecheck and their
48 tests pass, so 1B.2 was built on stable code.

### Existing conversion behaviour found

`resolveGrams` currently applies **universal** factors:

| Unit | Current behaviour |
| --- | --- |
| `g`, `ml` | 1:1 grams |
| `tbsp` | ×15 g |
| `tsp` | ×5 g |
| `cup` | ×200 g (catalog assumption) |
| `packet` | ×100 g (catalog assumption) |
| `clove` | piece mass or 3 g fallback |
| `count` | `pieceMass` / `avgPieceG`, else `null` |

These are exactly the silent universal-gram assumptions Phase 1B.2 must replace
with evidence-gated conversions. They are **left untouched** so that existing
recipes, nutrition snapshots, cost and completion payloads do not change (see
§12 Integration boundaries).

---

## 2. Architecture implemented

A new, independent, deterministic measurement layer under `src/lib/food/`:

```
Measurement request
   │
   ├─ unit-conversion.ts        pure math: mass→g, volume→ml (no food knowledge)
   ├─ edible-portion.ts         purchased → edible weight, provenance-gated
   └─ measurement-resolver.ts   single authoritative path → edible grams
          ▲
          └─ MeasurementCatalog   injected evidence (densities, piece masses,
                                  household capacities, edible portions)
```

Properties:

- **One authoritative path** — `resolveMeasurement()` is the only function that
  turns a measurement into grams.
- **Fully injectable catalog** — every conversion is testable with independent
  fixtures and no global mutable state.
- **No network, no AI, no randomness, no hidden defaults, no fuzzy matching.**
- **Four explicit outcomes** — `resolved`, `estimated`, `unresolved`,
  `invalid_input`.
- **Live catalog is conservative** — derived from existing ingredient data only;
  it ships *no* densities, *no* household capacities, *no* edible portions,
  because no source is approved yet.

---

## 3. Files created and modified

### Created (all new, none overwrite existing files)

| File | Purpose |
| --- | --- |
| `src/lib/food/measurement-types.ts` | Measurement vocabulary: units, preparation states, sizes, provenance, outcomes, catalog shapes |
| `src/lib/food/unit-conversion.ts` | Pure SI/volume factors and rounding |
| `src/lib/food/edible-portion.ts` | Edible-portion records and resolution |
| `src/lib/food/measurement-resolver.ts` | Authoritative resolver + catalog construction |
| `src/lib/food/__tests__/measurement.test.ts` | 47 unit tests |
| `audit-work/PHASE_1B_2_IMPLEMENTATION_REPORT.md` | This report |

### Modified

**None.** No existing source, test, config, data, migration, environment or
package file was changed. `src/lib/engine/units.ts`, `nutrition.ts`,
`src/lib/data/ingredients.ts` and `src/lib/types/index.ts` are untouched.

---

## 4. Measurement model

`MeasurementUnit`:

- Mass: `mg`, `g`, `kg`
- Volume: `ml`, `l`, `tsp`, `tbsp`, `cup`, `katori`, `glass`
- Count/household: `piece`, `clove`, `packet`

`Measurement` (request): `quantity`, `unit`, optional `ingredientId`,
`preparation`, `size`, `capacityMl`, `applyEdiblePortion`.

`MeasurementResult`: `outcome`, optional `grams`, `source`, `confidence`,
`reason`.

`MeasurementConfidence`: `verified` | `estimated` | `unknown`.

`MeasurementCatalog`: `densities`, `pieceMasses`, `householdCapacities`,
`ediblePortions` — all traceable entries carrying a `source` and `confidence`.

The legacy recipe `Unit` union (`count`, `g`, `ml`, `tbsp`, `tsp`, `cup`,
`clove`, `packet`) is intentionally **not extended or changed**. Mapping
(`count` ↔ `piece`) is documented as part of the Phase 1B.4 integration work.

---

## 5. Conversion rules (as implemented)

| Rule | Behaviour |
| --- | --- |
| Mass → grams | Exact: 1 kg = 1000 g, 1 mg = 0.001 g. Always `resolved`, confidence `verified` |
| Volume → millilitres | Exact: 1 l = 1000 ml, 1 tsp = 5 ml, 1 tbsp = 15 ml |
| Volume → grams | Requires an ingredient density entry. None → `unresolved` |
| cup / katori / glass → grams | Requires **explicit** capacity (caller `capacityMl` or catalog entry) **and** density. No implicit cup size |
| piece / clove / packet → grams | Requires an ingredient piece-mass entry for that unit. None → `unresolved` |
| Legacy `avgPieceG` | Carried as `estimated` (unverified), never `verified` |
| Quantity validation | Finite, non-negative. Negative/NaN/Infinity → `invalid_input`. Zero → `resolved` 0 |
| Rounding | Stable 0.001 g |

There is **no** universal `1 cup = 200 g`, no `1 tbsp = 15 g`, no
`1 clove = 3 g`, and no 1-gram fallback anywhere in the new layer.

---

## 6. Edible-portion rules (as implemented)

- Model: `purchasedWeightG`, `edibleFraction` (0–1 exclusive/inclusive) **or**
  `edibleWeightG`, optional `preparation`, `source`, `confidence`.
- Edible weight from fraction requires a purchased weight; otherwise
  `unresolved`.
- Invalid fraction (`0`, negative, `>1`) → `invalid_input`.
- Edible weight greater than purchased weight → `invalid_input`.
- Waste = purchased − edible (both rounded consistently; test asserts
  `edible + waste = purchased`).
- No record → `unresolved`. Never a hardcoded percentage.
- Applied by the resolver only when `applyEdiblePortion: true` is requested;
  unresolved evidence then makes the whole measurement `unresolved`.

---

## 7. Provenance and confidence handling

Every non-trivial conversion exposes:

- `source.name` (and optional `reference`, `version`) from the winning entry,
- `confidence` (`verified` | `estimated` | `unknown`),
- the outcome derived from confidence:
  - `verified` → `resolved`
  - `estimated` → `estimated`
  - `unknown` → `unresolved`

Compound conversions (e.g. cup → ml × density) take the **weaker** confidence.
Proof strings are returned in `result.source` (e.g.
`"Caller-supplied household capacity (240 ml) × Phase 1B.2 test fixture (independent) (0.85 g/ml)"`).

No IFCT, USDA or other database reference was invented. The only verified
provenance in the live catalog is what already existed in
`src/lib/data/ingredients.ts` (egg, bread, cheese) and it is passed through
verbatim.

---

## 8. Verified vs estimated vs unresolved — concrete examples

| Request | Catalog | Outcome | Grams | Why |
| --- | --- | --- | --- | --- |
| 1.5 piece egg | Live | `resolved` | 75 | Verified 50 g piece mass (USDA, existing data) |
| 2 piece onion | Live | `estimated` | 240 | Legacy `avgPieceG` 120 g, no provenance |
| 1 cup rice | Live | `unresolved` | — | No approved density evidence |
| 1 tbsp oil | Live | `unresolved` | — | No approved density evidence |
| 1 cup rice (240 ml) | Fixture 0.85 g/ml | `resolved` | 204 | 240 × 0.85 |
| 1 cup atta (200 ml) | Fixture 0.53 g/ml | `resolved` | 106 | 200 × 0.53 |
| 1 tbsp oil | Fixture 0.92 g/ml | `resolved` | 13.8 | 15 ml × 0.92 — **not** 15 g |
| 2 piece paneer | Live | `unresolved` | — | No piece mass |
| 1 piece banana + peel | Fixture edible 0.67 | `resolved` | 80.4 | 120 × 0.67 |
| 1 cup cooked rice when only raw density exists | Fixture | `unresolved` | — | No raw→cooked conversion |

---

## 9. Test cases and results

Command:

```
npx vitest run src/lib/food/__tests__/measurement.test.ts
```

Actual result:

```
 ✓ src/lib/food/__tests__/measurement.test.ts (47 tests) 14ms

 Test Files  1 passed (1)
      Tests  47 passed (47)
```

Coverage by required category:

| Area | Tests |
| --- | --- |
| Mass: g↔kg, mg→g, zero, negative, NaN/Infinity, very large, decimals | ✅ |
| Volume: ml↔l, tsp→ml, tbsp→ml, cup only with explicit capacity | ✅ |
| Ingredient-specific: rice/flour/oil volume→mass with verified fixtures; missing density → unresolved; live catalog has no hidden density | ✅ |
| Piece: verified egg; verified onion/tomato fixtures; small/medium/large separate; missing → unresolved; unlisted size → unresolved | ✅ |
| Edible portion: fraction, absolute figure, waste consistency, missing → unresolved, invalid fractions, edible > purchased | ✅ |
| Preparation: raw vs cooked distinct, no raw→cooked conversion, unspecified-preparation fallback only, unknown state rejected | ✅ |
| Regression: unique ids, alias resolution (`ulli` → onion), search, untouched piece data | ✅ |

Expected values are hand-computed from independent fixture numbers, not from
the implementation's own arithmetic.

---

## 10. Typecheck, lint and build results

### TypeScript (`npm run typecheck`)

Exit code: **2**. Errors reported:

```
src/components/screens/HomeScreen.tsx(1045,25): error TS2345: '"scan_from_home"' is not assignable to 'AnalyticsEventName'
src/lib/food/__tests__/canonical-food.test.ts(1,23): error TS2688: Cannot find type definition file for '@vitest'
src/lib/food/__tests__/canonical-food.test.ts(41,5): error TS2578: Unused '@ts-expect-error' directive
src/lib/food/__tests__/canonical-food.test.ts(52,5): error TS2578: Unused '@ts-expect-error' directive
src/lib/food/__tests__/canonical-food.test.ts(145,19): error TS2339: Property 'food' does not exist on type 'CanonicalResolution'
src/lib/food/__tests__/identity-map.test.ts(1,23): error TS2688: Cannot find type definition file for '@vitest'
src/lib/food/__tests__/identity-map.test.ts(70,19): error TS2339: Property 'food' does not exist on type 'CanonicalResolution'
src/lib/food/__tests__/identity-map.test.ts(76,19): error TS2339: Property 'food' does not exist on type 'CanonicalResolution'
```

**None** of these are in the Phase 1B.2 files. They are the pre-existing
`HomeScreen` error plus pre-existing Phase 1B.1 test-file typing issues (already
recorded in the Phase 1B.1 report). Phase 1B.2 modules typecheck clean.

### ESLint on changed files

```
npx eslint src/lib/food/measurement-types.ts src/lib/food/unit-conversion.ts \
  src/lib/food/edible-portion.ts src/lib/food/measurement-resolver.ts \
  src/lib/food/__tests__/measurement.test.ts
```

Exit code: **0** (clean). One initial finding (`METRIC_SPOON_SOURCE` unused) was
fixed by removing the dead constant; re-run was clean.

### Production build (`npm run build`)

Exit code: **1**.

```
▲ Next.js 15.5.28
Creating an optimized production build ...
 ✓ Compiled successfully in 7.3s
 Linting and checking validity of types ...

Failed to compile.

./src/lib/food/__tests__/canonical-food.test.ts
52:5  Error: Include a description after the "@ts-expect-error" directive ...  @typescript-eslint/ban-ts-comment

./src/lib/food/canonical-food.ts
22:58  Error: 'CanonicalFoodStatus' is defined but never used.  @typescript-eslint/no-unused-vars

./src/lib/food/identity-map.ts
134:12  Error: 'e' is defined but never used.  @typescript-eslint/no-unused-vars
```

The compile step **succeeded**; the gate that failed is lint, and all three
failures are in **Phase 1B.1 files that this phase did not touch**. They were
not fixed here because they are outside Phase 1B.2 scope and belong to the
Phase 1B.1 deliverable (see §11).

### Whitespace / diff validation

`git diff --check` reports one trailing-whitespace warning at
`src/lib/store/index.ts:396` — a pre-existing tracked modification, unrelated to
this phase. No whitespace warnings in any Phase 1B.2 file (they are untracked and
therefore not covered by `git diff`, but ESLint and TypeScript both pass).

---

## 11. Existing failures and unresolved issues

1. **Pre-existing, unrelated:** `HomeScreen.tsx(1045,25)` — `"scan_from_home"`
   is not in `AnalyticsEventName`. Identical to the Phase 1B.1 baseline.
2. **Pre-existing, Phase 1B.1 test typing:** `@vitest` type reference,
   unused `@ts-expect-error`, and `result.food` narrowing in
   `canonical-food.test.ts` / `identity-map.test.ts`.
3. **Pre-existing, Phase 1B.1 lint (blocks `next build`):** unused
   `CanonicalFoodStatus` import in `canonical-food.ts`, unused catch binding in
   `identity-map.ts`, and an undocumented `@ts-expect-error` in
   `canonical-food.test.ts`. These are three small 1B.1 defects that should be
   cleaned up in a 1B.1 follow-up before release.
4. **No approved density source:** the live catalog deliberately has zero
   density entries, so real rice/flour/oil volume cannot become grams. This is
   the intended safe state; Phase 1B.3 owns source approval and licensing.
5. **No edible-portion data:** no approved purchased-weight/edible-fraction
   source exists, so every real ingredient is `unresolved` for edible portion.
6. **No explicit household capacities:** cup/katori/glass require a
   caller-supplied `capacityMl` until the project records regional vessel
   capacities with provenance.
7. **Legacy estimated piece masses:** onion/tomato/potato/banana resolve as
   `estimated` from `avgPieceG`, not `verified`.

---

## 12. Integration boundaries

- **`src/lib/engine/units.ts` is untouched.** All display, nutrition, cost,
  serving-scaling and completion behaviour is byte-for-byte unchanged, so no
  recipe snapshot, meal history record or nutrition figure moves in this phase.
- **`src/lib/engine/nutrition.ts` is untouched.** It continues to call
  `resolveGrams`.
- **The new layer is additive and independently testable.** It can be adopted
  incrementally.
- **Duplication is intentional and bounded.** Two gram-resolution paths now
  exist (legacy `resolveGrams`, new `resolveMeasurement`). Phase 1B.4 is the
  approved point to make the engine consume the new resolver, delete the legacy
  universal factors, and reconcile the `Unit` (`count`) ↔ `MeasurementUnit`
  (`piece`) vocabulary. Consolidating them now would change nutrition output
  for every recipe and is explicitly out of scope.
- **No catalog data was edited.** Piece masses and nutrition values are read
  from the existing catalog; no new ingredient fields were introduced.

---

## 13. Git status and preservation of existing work

- Branch: `main` (unchanged)
- HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1` (unchanged)
- `git status --porcelain` entries: **185** before and after this phase — no
  tracked file was modified, deleted or overwritten.
- Only additions: five new files under `src/lib/food/` (inside the already
  untracked `src/lib/food/` directory) and this report.
- No commit, push, deploy, dependency install, Docker start, database schema or
  migration change, auth change, or production environment-variable change was
  performed.

---

## Final verdict

**PASS WITH GAPS**

- The conversion engine is deterministic, evidence-gated and fully tested
  (47/47), with exact mass/volume math, no hidden densities, no 1-gram
  fallback, explicit edible portion, preserved preparation states and traceable
  provenance.
- Existing ingredient identity, aliases, search, recipes, serving scaling and
  nutrition behaviour are unchanged; the full suite passes
  (**82 files passed, 1 skipped; 1072 tests passed, 1 skipped**).
- Gaps: the production build is blocked by three pre-existing **Phase 1B.1**
  lint errors (compile itself succeeded), the repo has pre-existing unrelated
  TypeScript errors, and the live catalog intentionally contains no approved
  density, household-capacity or edible-portion data yet.

Stop here. Phase 1B.3 has not been started.

---

# Closure & Stabilization (2026-11-12)

Narrowly scoped stabilization after the Phase 1B.2 PASS WITH GAPS verdict. No Phase 1B.2 conversion logic, nutrition calculation, recipe, serving or ingredient identity was changed.

## C.1 Issues investigated — root causes

| # | Issue | Exact location | Root cause | Predates 1B.2? | Blocked what? |
| --- | --- | --- | --- | --- | --- |
| 1 | `TS2345: '"scan_from_home"' is not assignable to 'AnalyticsEventName'` | `src/components/screens/HomeScreen.tsx:1045` (call site) / `src/lib/types/index.ts:289` (cause) | The union member was written on the same line as a trailing `//` comment: `… | "delivery_saved_metric" // intended-delivery → cooked conversion metric  | "scan_from_home";`. Everything after `//` is a comment, so `"scan_from_home"` was never part of the union. | Yes — present in the 1B.1 baseline | `npm run typecheck`, and the type stage of `next build` |
| 2 | ESLint `no-unused-vars` | `src/lib/food/canonical-food.ts:22` | `CanonicalFoodStatus` imported but never referenced in that module | Yes — Phase 1B.1 file (created before 1B.2) | `next build` lint stage |
| 3 | ESLint `no-unused-vars` | `src/lib/food/identity-map.ts:134` | Optional catch binding used as `catch (e)` but `e` never read | Yes — Phase 1B.1 file | `next build` lint stage |
| 4 | ESLint `ban-ts-comment` | `src/lib/food/__tests__/canonical-food.test.ts:52` | `@ts-expect-error` without a description | Yes — Phase 1B.1 file | `next build` lint stage |
| 5 | `TS2688: Cannot find type definition file for '@vitest'` | `src/lib/food/__tests__/canonical-food.test.ts:1`, `src/lib/food/__tests__/identity-map.test.ts:1` | Bogus triple-slash `/// <reference types="@vitest" />`. No `@vitest` types package exists; Vitest types arrive through `import … from "vitest"`, which both files already do | Yes — Phase 1B.1 files | `npm run typecheck` |
| 6 | `TS2578: Unused '@ts-expect-error' directive` ×2 | `canonical-food.test.ts:41, 52` | `makeAlias("")` takes `string`, so the calls are type-valid; the directives suppressed nothing | Yes — Phase 1B.1 file | `npm run typecheck` |
| 7 | `TS2339: Property 'food' does not exist on 'CanonicalResolution'` ×3 | `canonical-food.test.ts:145`, `identity-map.test.ts:70, 76` | Tests read `result.food` after `expect(result.outcome).toBe(…)`, which is not a TypeScript type guard, so the `ambiguous`/`not_found` union branches still allow no `food` | Yes — Phase 1B.1 files | `npm run typecheck` |
| 8 | Trailing whitespace | `src/lib/store/index.ts:396` | Two spaces on an otherwise blank line inside a comment block | Yes — pre-existing tracked modification | `git diff --check` only (no build/type impact) |

Phase 1B.2 files (`measurement-types.ts`, `unit-conversion.ts`, `edible-portion.ts`, `measurement-resolver.ts`, `measurement.test.ts`) had **zero** findings in this audit.

## C.2 Exact fixes applied

1. `src/lib/types/index.ts` — moved `| "scan_from_home"` onto its own union line so the member is no longer inside a comment. **Root-cause fix, not a suppression.**
2. `src/lib/food/canonical-food.ts` — dropped the unused `CanonicalFoodStatus` import.
3. `src/lib/food/identity-map.ts` — `catch (e)` → `catch` (no behavior change; the binding was unread).
4. `src/lib/food/__tests__/canonical-food.test.ts` — removed the bogus `/// <reference types="@vitest" />`; removed the two unused `@ts-expect-error` directives; replaced `expect(result.food?.ingredientId)` with a real `if (result.outcome === "resolved")` narrowing (same assertion strength).
5. `src/lib/food/__tests__/identity-map.test.ts` — removed the same bogus triple-slash reference; the two `resolveAgainstCatalog` tests now narrow on `outcome === "resolved"` before reading `food` (same assertion strength).
6. `src/lib/store/index.ts` — removed trailing whitespace on line 396.

No `@ts-ignore`, `eslint-disable`, rule override, `as any`, or weakened assertion was introduced anywhere.

## C.3 Remaining errors

**None.** `npm run typecheck` exits 0 with no diagnostics; ESLint on every affected file exits 0; `git diff --check` is clean.

## C.4 Actual verification output

```
=== TYPECHECK ===
TYPECHECK_EXIT:0
(no TS errors)

=== FULL TESTS ===
TESTS_EXIT:0
 Test Files  82 passed | 1 skipped (83)
      Tests  1072 passed | 1 skipped (1073)

=== MEASUREMENT TESTS ===
MEASURE_EXIT:0
 Test Files  1 passed (1)
      Tests  47 passed (47)

=== 1B.1 FOOD TESTS ===
FOOD_EXIT:0
 Test Files  2 passed (2)
      Tests  48 passed (48)

=== ESLINT AFFECTED ===
ESLINT_EXIT:0

=== GIT DIFF CHECK ===
DIFF_CHECK_EXIT:0

=== BUILD ===
BUILD_EXIT:0
 ✓ Compiled successfully
 ✓ Generating static pages (9/9)
 Route (app) … /, /_not-found, /api/*, /privacy, /sso-callback
ƒ Middleware  55.8 kB
```

Phase 1B.2 measurement tests: **47/47 before → 47/47 after** — identical to the pre-closure result.

## C.5 Final changed-file list (this closure)

| File | Change |
| --- | --- |
| `src/lib/types/index.ts` | `"scan_from_home"` moved out of a trailing comment into the union |
| `src/lib/food/canonical-food.ts` | Removed unused type import |
| `src/lib/food/identity-map.ts` | Unused catch binding removed |
| `src/lib/food/__tests__/canonical-food.test.ts` | Removed bogus type reference + 2 unused directives; proper outcome narrowing |
| `src/lib/food/__tests__/identity-map.test.ts` | Removed bogus type reference; proper outcome narrowing |
| `src/lib/store/index.ts` | Trailing whitespace removed |
| `audit-work/PHASE_1B_2_IMPLEMENTATION_REPORT.md` | This closure section |

No file was deleted, renamed, committed, pushed or deployed.

## C.6 Git state

- Branch: `main`
- HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1` (unchanged)
- Tracked modifications: 67 files (unchanged baseline set; no new tracked file added)
- `git status --porcelain`: 186 entries (baseline + the Phase 1B.2 report/tests already added before closure)
- `git diff --check`: clean

## C.7 Phase 1B.2 behaviour confirmation

- No file in the Phase 1B.2 measurement layer was modified during this closure.
- No conversion factor, density gate, piece-mass gate, capacity rule, edible-portion rule, outcome, provenance field or published export changed.
- `resolveGrams` in `src/lib/engine/units.ts` and `nutrition.ts` remain untouched; recipe, serving, nutrition, cost and completion behaviour is unchanged.
- The only runtime-visible change is that `scan_from_home` analytics events are now a valid `AnalyticsEventName` (they were previously a type error at a call site that already emitted the event at runtime). No analytics payload shape changed.

## Final verdict (post-closure)

**PASS** — the four reported failure groups are fixed at their root cause, the whitespace warning is cleared, the production build and typecheck both succeed, and all 1072 tests (including the unchanged 47 Phase 1B.2 measurement tests) pass. Phase 1B.3 has not been started.
