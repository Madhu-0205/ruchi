# Phase 1B.3 / 1B.4 Sequence and Integration Audit

**Date:** 2026-11-12
**Mode:** read-only audit. No feature work, no nutrition/recipe/DB/UI/auth changes.
**Scope:** verify Phase 1B.3 completion, verify Phase 1B.4 integration, investigate zero semantics, confirm report locations, re-run all checks.

---

## A. Phase 1B.3 completion verification

Evidence inspected: `audit-work/PHASE_1B_3_IMPLEMENTATION_REPORT.md`,
`src/lib/food/nutrition-types.ts`, `nutrition-provenance.ts`,
`nutrition-version.ts`, `nutrition-validation.ts`,
`src/lib/food/__tests__/nutrition-records.test.ts`,
`nutrition-versioning.test.ts`, `src/lib/engine/nutrition.ts`,
and the live catalog records created by the adapter.

| # | Requirement | Evidence | Verdict |
| --- | --- | --- | --- |
| 1 | 1B.3 actually implemented | 4 modules on disk (types 9.4 KB, validation 11.9 KB, version 9.7 KB, provenance 5.5 KB) + 72 tests | ✅ |
| 2 | Report exists | `audit-work/PHASE_1B_3_IMPLEMENTATION_REPORT.md`, 15.5 KB | ✅ |
| 3 | Explicit measurement bases | `NutritionRecord.basis: NutritionBasis` (required, non-optional); `per_100_g` / `per_100_ml` / `per_serving{servingGrams}`; validation emits `missing_basis` / `invalid_basis` | ✅ |
| 4 | Unknown distinguishable from true zero | `NutritionAmount` union: numeric statuses carry `number` (zero allowed); `unknown` / `not_applicable` carry `value: null`. Tests: “keeps unknown distinct from zero”, “preserves a genuine catalog zero” | ✅ |
| 5 | Provenance + confidence preserved | `sourceId \| null`, `verification` (`unreviewed` / `reviewed` / `rejected`), source registry with optional metadata; verified requires source **and** review | ✅ |
| 6 | Dataset versions represented | `NutritionDatasetVersion` (id/version/status/timestamps/description/changeSummary/sourceIds), `ALLOWED_VERSION_TRANSITIONS`, release gating, `compareNutritionVersions`, `recordsForVersion`, `withAdditionalRecords` | ✅ |
| 7 | Legacy values not upgraded | `recordsFromLegacyIngredient()` hardcodes `{status:"estimated"}`, `verification:"unreviewed"`, `sourceId:"ruchi-legacy-catalog"`; test asserts the same for every adapted record | ✅ |

Notable honesty detail: the legacy source record explicitly states that no
published composition table is cited and that the values are **not verified**.
The USDA citation present on some `pieceMass` entries is provenance for weight,
not nutrition, and was not transferred.

**Verdict — Phase 1B.3: PASS.**

---

## B. Phase 1B.4 implementation verification

| # | Requirement | Evidence | Verdict |
| --- | --- | --- | --- |
| 1 | Engine is the single authoritative calculator | `traceRecipeNutrition()` returns `...computeNutritionBreakdown(...)`; no total is computed by the integration layer | ✅ |
| 2 | Traced grams match calculator grams | `resolveRecipeLines()` calls the same `selectedLines()` + `resolveGrams()`; test asserts equality with `computeNutritionBreakdown` output and 200 g egg line | ✅ |
| 3 | No duplicate nutrition path | Integration imports `computeNutritionBreakdown`; derivation exists only as a cross-check (`derivedPerServing`), never as an output | ✅ |
| 4 | per-100 g / per-serving / per-100 ml handled | `valuePer100Grams()` dispatch; tests for all three | ✅ |
| 5 | per-serving needs explicit serving mass | `basis.servingGrams` required; `<= 0` / NaN → `invalid_input` → nutrient `unavailable`; tested | ✅ |
| 6 | per-100 ml needs explicit density | Without `densityGramsPerMl` → `unresolved` + reason; test asserts `unavailable` and reason matches /density/ | ✅ |
| 7 | Unknown / not-applicable not included | Trace skips those records, records a reason, leaves `derivedPerServing` `null`; tested for both statuses | ✅ |
| 8 | True zero distinct from missing | `record("fat", 0)` → `derivedPerServing 0`, `estimated`, `complete`; `unknown` → `null`, `unavailable` | ✅ |
| 9 | Invalid records rejected | Negative-value record excluded, surfaced in `recordIssues` (`negative_value`), nutrient `unavailable`; tested | ✅ |
| 10 | Provenance + versions preserved | `sourceIds`, `versionIds` per nutrient and per trace; multi-version and mixed-source tests | ✅ |
| 11 | Deterministic selection stable | Sort by basis preference → dataset version order → basis key; version-preference test | ✅ |
| 12 | `matchesEngine` backed by comparison tests | `true` (13 g derived vs 13 g engine), `false` (24 vs 13 per-serving basis), `null` (untraceable) | ✅ |

**Verdict — Phase 1B.4: PASS.**

---

## C. Zero semantics investigation (no engine change made)

### Exact behaviour observed

`src/lib/engine/nutrition.ts`:

```ts
const EMPTY = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
totals.fiber += (n.fiber ?? 0) * factor;
...
fiber: Math.round(totals.fiber * 10) / 10,   // always emitted
calories/protein/carbs/fat: Math.round(totals.x / servings)  // always emitted
```

| Field | Can emit 0? | What 0 means |
| --- | --- | --- |
| `fiber` | **Always** | Either a real zero **or** “the catalog has no fiber value” (`?? 0`). These are conflated. |
| `calories`, `protein`, `carbs`, `fat` | Yes | Either a genuine catalog zero (e.g. chicken carbs 0, oil protein 0) **or** “every contributing line was unresolved”, in which case `complete === false` and `unresolved[]` is populated. |

`Nutrition` has **no per-field missingness**. Only whole-result flags
(`complete`, `unresolved`) exist, so a single unresolved line leaves the other
nutrients’ missingness invisible.

### Does the trace distinguish unavailable from zero?

Yes. `derivedPerServing` is `null` whenever no usable record contributed, and
`status` is `unavailable`; a genuine zero record produces `derivedPerServing: 0`
with `status: estimated|verified`. Both behaviours are covered by tests. The
trace also lists `missingFromLines` and human-readable `reasons`.

### Could downstream consumers read unavailable as zero?

Yes, at the presentation layer:

- `MealDetailScreen` renders the macro band from `nutrition` (numbers) and only
  adds a “Partial estimate — …” note when `complete === false`.
- `CookingMode` passes `complete={nutrition?.complete !== false}` to the
  completion card; the numeric figures are still shown.
- `HomeScreen`, `KitchenScreen`, `DiscoverScreen` pass
  `nutritionIncomplete={n.complete === false}` for a badge, but still display the
  numeric protein/calorie values.

So the **UI shows 0 next to a partial-estimate badge**, which a user or a future
ranking feature can read as “this dish has 0 g protein” rather than “protein is
unknown for one ingredient”. The existing badge mitigates but does not remove the
ambiguity.

### Required future correction (deferred to Phase 1B.5 or approved follow-up)

1. Surface per-nutrient availability instead of a single global `complete` flag
   (e.g. `fiberAvailable`, or a `NutrientValue = number | "unknown"` shape) and
   render “—” rather than `0` for unavailable nutrients.
2. Treat `fiber: undefined` from the catalog as unavailable rather than adding
   `0`, without changing existing totals for recipes whose fiber is genuinely
   present.
3. Make “all lines unresolved” visibly distinct from a real zero-calorie result
   in every consumer (badge plus placeholder values).
4. Any change must go through the unified engine path (Phase 1B.5 scope), not a
   UI-only patch.

**No engine behaviour was changed during this audit.**

---

## D. Report location

| Path | Status |
| --- | --- |
| `docs/product/STYLESAATHI_PHASE_1B_4_REPORT.md` | Exists (11.4 KB), preserved unchanged |
| `audit-work/PHASE_1B_4_IMPLEMENTATION_REPORT.md` | Created as the canonical RUCHI audit-work report, cross-referencing the branded copy |

No unrelated StyleSaathi documentation was deleted or overwritten.

---

## E. Repository safety

- Branch: `main` (unchanged)
- HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1` (unchanged)
- `git status --porcelain`: 188 entries
- Tracked modified files: **67** (identical to the pre-phase baseline set)
- Phase artifacts are untracked: `src/lib/food/`, `docs/product/`,
  `audit-work/PHASE_1B_3_IMPLEMENTATION_REPORT.md`,
  `audit-work/PHASE_1B_4_IMPLEMENTATION_REPORT.md`,
  `audit-work/PHASE_1B_4_CLOSURE_AUDIT.md`
- No database or migration change, no auth/environment change, no dependency
  install, no commit, no push, no deployment, no destructive Git operation.

---

## F. Final verification (re-executed this audit)

```
1B.4 integration tests    exit 0 — 1 file, 29 tests passed
1B.1                      exit 0 — 48 passed
1B.2                      exit 0 — 47 passed
1B.3                      exit 0 — 2 files, 72 passed
Full suite                exit 0 — 85 files passed | 1 skipped; 1173 passed | 1 skipped
npm run typecheck         exit 0 — no diagnostics
ESLint (9 phase files)    exit 0 — clean
npm run build             exit 0 — "Compiled successfully in 4.6s"
git diff --check          exit 0 — clean
```

All results above were produced during this audit, not carried over from an
earlier run. The only skipped test is pre-existing and unrelated.

Known pre-existing issue (not modified): `store-shape-check.test.ts` spawns Node
subprocesses per test, consumes ~5.3 s of test time in isolation, and can exceed
the 5 s default under parallel load. It passed in the full-suite run above.

---

## G. Verdicts

| Area | Verdict |
| --- | --- |
| **Phase 1B.3** (nutrition provenance & versioning) | **PASS** |
| **Phase 1B.4** (engine integration) | **PASS** |
| **Overall integration readiness** | **PASS WITH GAPS** |

Rationale for the overall gap: the data and trace layers are correct and fully
tested, but the presentation layer still renders engine-emitted `0` for
unavailable nutrients (most visibly `fiber`, which is always emitted) and relies
on a single global `complete` badge. That is a known, documented, deferred
correction (§C) and does not invalidate the integration itself.

Phase 1B.5 has not been started.
