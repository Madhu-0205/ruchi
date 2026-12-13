# StyleSaathi / RUCHI — Phase 1B.4 Report: Nutrition Engine Integration

**Phase:** 1B.4 — integrate the existing nutrition engine with the Phase 1B.3 composition records, provenance, validation and versioning model.
**Date:** 2026-11-12
**Mode:** additive integration. No engine replacement, no UI change, no persistence, no dependency, no deploy.

---

## 1. Baseline and Git state

Measured before any edit:

| Item | Value |
| --- | --- |
| Branch | `main` |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| `git status --porcelain` | 187 entries |
| Tracked modified files | 67 |
| `npm run typecheck` | exit 0, no diagnostics |
| Phase 1B.1 + 1B.2 + 1B.3 suites (`src/lib/food/__tests__/`) | 5 files, 167 tests, all passing |

### Existing nutrition calculations and consumers (verified in code, not assumed)

Single calculation module: `src/lib/engine/nutrition.ts`
`computeNutritionBreakdown`, `computeNutrition`, `computeCostBreakdown`, `computeCost`, `computeCostPerServing`, `computeCookedMealTotals`.

Consumers found:

| Area | Files |
| --- | --- |
| Screens | `HomeScreen`, `DiscoverScreen`, `KitchenScreen`, `MealDetailScreen`, `CookingMode` |
| Engine | `engine/search.ts`, `engine/match.ts` |
| Data / context / notifications | `data/taxonomy.ts`, `context/attention.ts`, `notifications/opportunities.ts` |
| Tests | `nutrition.test.ts`, `nutrition-reference.test.ts`, `phase1a-nutrition.test.ts`, `phase1a2-contract.test.ts`, `match.test.ts`, `dataset.test.ts`, `taxonomy.test.ts` |

No existing consumer was modified.

---

## 2. Integration architecture

```
Recipe + servings + options
        │
        ├── computeNutritionBreakdown()  ← unchanged authoritative totals
        └── resolveRecipeLines()         ← new additive introspection
                 │  (same selectedLines + resolveGrams path)
                 ▼
        traceRecipeNutrition()
                 │
                 ├── per-line grams → composition records (Phase 1B.3)
                 ├── basis conversion (per-100 g / per-100 ml + density / per-serving)
                 ├── per-nutrient provenance (verified / estimated / mixed / unavailable)
                 ├── derivedPerServing cross-check vs engine value
                 └── dataset versions + sources + record validation issues
```

Key properties:

- **One calculator.** Totals always come from `computeNutritionBreakdown`; the trace never re-sums a competing total and never replaces engine output.
- **No duplicated conversion math.** The new `resolveRecipeLines()` calls the existing `selectedLines()` and `resolveGrams()`, so traced grams are literally the grams behind the displayed values.
- **Basis-aware.** `per_100_g` is used directly; `per_serving` converts through its explicit serving mass; `per_100_ml` requires an explicit density (Phase 1B.2 rule that millilitres are not grams).
- **Deterministic record selection.** When several records exist for one (food, nutrient): prefer `per_100_g`, then `per_serving`, then `per_100_ml`; then earlier version in the dataset's `versionIds`; then basis key. No randomness, no fuzzy matching.
- **Invalid records are rejected, not trusted.** Candidate records are validated; any with an `error` is excluded and reported in `recordIssues`.

### Changed / created files

| File | Change |
| --- | --- |
| `src/lib/engine/nutrition.ts` | **Additive only:** exported `ResolvedRecipeLine` and `resolveRecipeLines()`. No existing export, signature or formula changed. |
| `src/lib/food/nutrition-integration.ts` | New: `CompositionDataset`, `legacyCompositionDataset()`, `traceRecipeNutrition()`, `traceConfidence()`, `LEGACY_NUTRITION_VERSION` |
| `src/lib/food/__tests__/nutrition-integration.test.ts` | New: 29 tests |
| `docs/product/STYLESAATHI_PHASE_1B_4_REPORT.md` | This report |

No other file was modified.

---

## 3. Provenance and confidence semantics

Per nutrient, `traceRecipeNutrition()` reports:

| Field | Meaning |
| --- | --- |
| `calculatedPerServing` | Engine value, unchanged. Shown even when untraceable. |
| `derivedPerServing` | Composition-derived value; **`null` when nothing is traceable** (never `0`) |
| `status` | `verified` / `estimated` / `mixed` / `unavailable` |
| `complete` | Every contributing line had a usable record |
| `sourceIds`, `versionIds` | Provenance actually used |
| `missingFromLines` | Ingredient ids with no usable record |
| `reasons` | Why a record could not be used (unknown status, missing density, unresolved line…) |
| `matchesEngine` | Cross-check result within the engine's rounding tolerance (0.6); `null` when untraceable |

Status rules:

- `verified` **only** when every record used is `verified` with `verification: "reviewed"` and the nutrient is complete.
- `estimated` when complete and all used records are estimated (the honest label for the legacy catalog).
- `mixed` for any verified+estimated mixture, or partial traceability.
- `unavailable` when no numeric line had a usable record.

**No upgrade path exists.** The integration reads `amount.status` from records and never writes or promotes it. A source name without review stays `estimated` (tested).

**Missingness is preserved.** `unknown` / `not_applicable` records are never counted. Their engine number remains visible (engine behaviour unchanged) but `derivedPerServing` is `null` and `matchesEngine` is `null`, so a missing nutrient can never be mistaken for a sourced zero. A true `0` record yields `derivedPerServing: 0` with `status: "estimated"` and `complete: true` (tested side by side).

**Version propagation.** Records carry their dataset version; the trace aggregates `versionIds` and `sourceIds` per nutrient and per recipe. Unknown versions are ordered last deterministically.

---

## 4. Test coverage and actual results

New suite: `src/lib/food/__tests__/nutrition-integration.test.ts` — **29 tests**.

| Required area | Covered by |
| --- | --- |
| Composition-to-calculation traceability | line → `recordKeys`, grams, substitution to effective id |
| Per-100 g / per-100 ml / per-serving basis | direct, density-required, density-supplied, serving-mass conversion |
| Missing and unknown nutrient propagation | unavailable status, `derivedPerServing: null`, reasons |
| True zero vs unknown | `0` → derived `0`; `unknown`/`not_applicable` → `null` |
| Estimated vs verified provenance | legacy stays estimated; reviewed+verified records yield verified; never upgraded |
| Dataset-version propagation | multi-version dataset, preference order, per-nutrient versions |
| Unresolved / unavailable provenance | unresolved count line, unknown ingredient, empty dataset |
| Mixed-source calculations | verified + estimated → `mixed`, both source ids listed |
| Existing calculation regression | egg fixture and real `paneer-egg-bhurji` parity with engine |
| Invalid/incompatible records | negative value excluded + reported; density-less ml basis refused |

Expected engine values are hand-computed from catalog data (egg 155 kcal / 13 g protein per 100 g); expected composition values come from independent fixtures.

### Actual command results

```
npx vitest run src/lib/food/__tests__/nutrition-integration.test.ts
  → exit 0 — 1 file, 29 tests passed

npx vitest run src/lib/food/__tests__/
  → exit 0 — 6 files, 196 tests passed   (1B.1 48, 1B.2 47, 1B.3 72, 1B.4 29)

npx vitest run (4 nutrition engine files)
  → exit 0 — 4 files, 34 tests passed

npx vitest run                     (full suite)
  → exit 0 — 85 files passed | 1 skipped; 1173 passed | 1 skipped

npm run typecheck                  → exit 0, no diagnostics
npx eslint <3 changed files>       → exit 0, clean
npm run build                      → exit 0, compiled, 9/9 static pages, middleware 55.8 kB
git diff --check                   → exit 0
```

The single skipped test is pre-existing and unrelated.

### Known `store-shape-check.test.ts` timeout — investigation

- **Cause:** every test in that file spawns a real Node subprocess (`execFileSync(process.execPath, [scripts/check-store-shape.mjs, --root=…])`) against a temp fixture repo. It is process-startup-bound, not logic-bound.
- **Isolated result:** 7/7 pass, but the file consumes **5.31 s** of test time (`real` 7.82 s) — already close to the 5 s per-test default before any contention.
- **Parallel-load result:** in earlier runs one or two of the subprocess tests exceeded 5 s and timed out; in this phase's final full-suite run the whole suite passed (1173/1173).
- **Conclusion:** intermittent, environmental, pre-existing. The test was **not modified, skipped, or given a longer timeout**, per the restriction on touching unrelated tests. A future stabilization pass should either reuse a single checker process or set an explicit per-test timeout.

---

## 5. Backward-compatibility findings

- `computeNutritionBreakdown`, `computeNutrition`, cost functions and `computeCookedMealTotals` are **unchanged** in signature and arithmetic; the full engine suite (34 tests incl. independent reference fixtures) passes.
- All 5 screens, `search.ts`, `match.ts`, `taxonomy.ts`, `opportunities.ts` and `attention.ts` are untouched and still import the same functions.
- Recipe recommendations, ingredient detection, meal ranking and UI behaviour are unaffected.
- No persisted data shape, public type or recipe snapshot changed.
- `resolveRecipeLines()` is purely additive and reuses the existing gram path, so it cannot diverge from what the engine computes.
- Baseline versus final: branch and HEAD identical, 187 status entries, 67 tracked modified files; `src/lib/engine/nutrition.ts` was already among them.

---

## 6. Known limitations and unresolved issues

1. **Legacy provenance is weak by design.** The default dataset is the existing catalog: all `estimated`, `unreviewed`, `nutrition-v1`. The integration cannot and does not claim better.
2. **Densities are not stored.** `per_100_ml` records need `densityGramsPerMl` supplied by the caller; otherwise the nutrient is `unavailable`. No default density exists.
3. **Engine still emits 0 for absent optional fields.** `fiber` absent from the catalog becomes `0` in engine output (pre-existing behaviour, preserved). The trace marks it `unavailable`, but the engine number is not suppressed — changing that would alter displayed nutrition and was out of scope.
4. **UI not yet consuming the trace.** Provenance is available programmatically but no screen displays it; adding provenance-aware UI is a later phase.
5. **Engine output and composition records are not persisted together.** No database or snapshot changes were made.
6. **Marinated/prepared variants** are only representable when records declare `preparation`; the default legacy records are all `raw`.
7. **Pre-existing intermittent test flake** described in §4, left untouched.

---

## 7. Verdict

**PASS**

Calculated nutrition is now traceable to composition records, bases, preparation context, sources and dataset versions, while the engine remains the single calculator and its output is byte-identical. Verified/estimated/mixed/unavailable are derived strictly from records, unknown values never collapse to zero, missing nutrients stay missing, and no path upgrades confidence or fabricates values.

Phase 1B.5 has not been started.
