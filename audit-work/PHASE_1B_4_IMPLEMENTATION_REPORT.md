# RUCHI — Phase 1B.4 Implementation Report (canonical)

**Phase:** 1B.4 — Nutrition engine integration
**Date:** 2026-11-12
**Status:** implemented and independently re-verified during the Phase 1B.3/1B.4 closure audit.

> **Report location note.** A StyleSaathi-branded copy of this report exists at
> `docs/product/STYLESAATHI_PHASE_1B_4_REPORT.md` and is preserved unchanged.
> This file is the canonical RUCHI audit-work record. Both describe the same
> implementation; this one is the authoritative reference for the audit trail.

---

## 1. Baseline

| Item | Value |
| --- | --- |
| Branch | `main` |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| `git status --porcelain` at start | 187 entries |
| Tracked modified files | 67 |
| Typecheck at start | exit 0 |
| `src/lib/food/__tests__/` at start | 5 files, 167 tests passing |

Existing engine functions and all consumers were mapped before editing:
`computeNutritionBreakdown`, `computeNutrition`, `computeCostBreakdown`,
`computeCost`, `computeCostPerServing`, `computeCookedMealTotals`, consumed by
`HomeScreen`, `DiscoverScreen`, `KitchenScreen`, `MealDetailScreen`,
`CookingMode`, `engine/search.ts`, `engine/match.ts`, `data/taxonomy.ts`,
`context/attention.ts`, `notifications/opportunities.ts`.

---

## 2. Architecture

```
Recipe + servings + options
   ├── computeNutritionBreakdown()   ← unchanged, authoritative totals
   └── resolveRecipeLines()          ← additive introspection
            │ (same selectedLines + resolveGrams)
            ▼
     traceRecipeNutrition()
            ├── line → composition records (Phase 1B.3)
            ├── basis conversion (per-100 g | per-serving | per-100 ml + density)
            ├── per-nutrient provenance + versions + sources
            ├── derivedPerServing cross-check (matchesEngine)
            └── validation issues for rejected records
```

Properties:

- **One calculator.** Totals are always the engine's own output; the trace never
  re-sums or replaces them.
- **No duplicated conversion math.** `resolveRecipeLines()` reuses the existing
  `selectedLines()` and `resolveGrams()`; traced grams are the calculated grams.
- **Deterministic record choice:** `per_100_g` → `per_serving` → `per_100_ml`,
  then earlier dataset version, then basis key.
- **Invalid records rejected**, reported in `recordIssues`, never trusted.

---

## 3. Files

| File | Change |
| --- | --- |
| `src/lib/engine/nutrition.ts` | Additive: exported `ResolvedRecipeLine` + `resolveRecipeLines()`. No existing export/signature/formula changed. |
| `src/lib/food/nutrition-integration.ts` | New integration module (`traceRecipeNutrition`, `traceConfidence`, `legacyCompositionDataset`, `CompositionDataset`) |
| `src/lib/food/__tests__/nutrition-integration.test.ts` | New: 29 tests |
| `docs/product/STYLESAATHI_PHASE_1B_4_REPORT.md` | Branded report (preserved) |
| `audit-work/PHASE_1B_4_IMPLEMENTATION_REPORT.md` | This canonical report |

---

## 4. Provenance semantics

Per nutrient the trace reports `calculatedPerServing` (engine value),
`derivedPerServing` (`null` when untraceable — never `0`), `status`
(`verified` | `estimated` | `mixed` | `unavailable`), `complete`, `sourceIds`,
`versionIds`, `missingFromLines`, `reasons`, `matchesEngine`.

- `verified` requires every used record to be `verified` **and** `reviewed`, with
  full line coverage.
- Legacy catalog data is `estimated` / `unreviewed` / `nutrition-v1` and is never
  promoted.
- `unknown` / `not_applicable` records are never counted; their engine number
  stays visible but is not attributed to a source.
- A true `0` record yields `derivedPerServing: 0` with `status: "estimated"`.
- `matchesEngine` compares derived and engine values within the engine's rounding
  tolerance (0.6) and is `null` when nothing is traceable.

---

## 5. Verification (re-run during the closure audit)

```
1B.4 integration tests   29/29 passed
1B.1                     48/48 passed
1B.2                     47/47 passed
1B.3                     72/72 passed
Full suite               1173 passed | 1 skipped — exit 0
typecheck                exit 0, no diagnostics
ESLint (9 files)         exit 0, clean
build                    exit 0, compiled successfully in 4.6s
git diff --check         exit 0
```

---

## 6. Limitations

1. Legacy dataset is `estimated`/`unreviewed` by design.
2. No stored densities: `per_100_ml` needs caller-supplied `densityGramsPerMl`.
3. The engine still emits `0` for absent optional fields (notably `fiber`) and
   for fully unresolved recipes; see the closure audit §C for the required
   future correction.
4. No UI consumes the trace yet.
5. No persistence of provenance or dataset versions.
6. Pre-existing intermittent timeout in `store-shape-check.test.ts` (subprocess
   startup); untouched.

See `audit-work/PHASE_1B_4_CLOSURE_AUDIT.md` for the independent audit and
verdicts.
