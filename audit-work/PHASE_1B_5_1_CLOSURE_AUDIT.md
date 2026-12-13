# Phase 1B.5.1 — Closure Audit

**Date:** 2026-11-12
**Scope:** the Phase 1B.5.1 brief (legacy nutrition boundary hardening). No Phase 1B.6 work started.

---

## A. Explicit availability contract — PASS

| Requirement | Evidence |
| --- | --- |
| New nutrition objects have explicit per-nutrient availability | `computeNutritionBreakdown`, `computeNutrition` and both builders return `NutritionWithAvailability` (`Nutrition & { availability }`); `computeNutrition`'s public return type was tightened accordingly |
| Missing metadata is not "available" | `isNutrientAvailable(undefined, x) === false` — behaviour changed from `true`; test "never infers availability from the number alone" |
| Unavailable renders `—` | `formatNutrient(value, undefined \| "unavailable") === "—"`; tests "renders unavailable values as an em dash", "formats each state distinctly" (1B.5) |
| Genuine zero stays `0` | tests "displays a genuine zero as 0", "keeps genuine zero and unavailable distinguishable in the same result" (1B.5) |
| Estimated values stay visible | `estimated` state retained through the engine, the trace and the boundary; no numeric hiding |
| No silent unknown→zero conversion | Engine fibre omission + boundary `0 → unavailable`; no `?? 0` remains in the engine |

---

## B. Legacy normalization boundary — PASS

Single boundary: `normalizeNutrition(input, evidence)` in `src/lib/engine/nutrition.ts`.

| Classification rule | Implemented | Proof |
| --- | --- | --- |
| Proven positive value → estimate | `value > 0 → "estimated"` | "preserves a positive legacy value as an estimate" |
| Known genuine zero → `0` | `genuineZero` evidence list → `"estimated"` | "preserves a legacy zero when evidence says it is genuine" |
| Known fallback zero → unavailable | simulated `Number(undefined ?? 0)` → `"unavailable"` | "marks a coercing fallback zero unavailable" |
| Unknown / ambiguous zero → unavailable | default for `0` | "marks an ambiguous zero unavailable" |
| Missing field → unavailable | non-finite → `"unavailable"` | "marks a missing field unavailable and omits fibre" |
| No metadata at all | all five `unavailable`, fibre omitted | "normalizes an object with no metadata safely" |
| Evidence not invented | no `genuineZero` is passed for any real data source; only tests supply it | grep + code inspection |
| Idempotent for engine output | explicit availability preserved | "leaves explicit availability untouched (idempotent boundary)" |
| No bulk rewrite of history | boundary is read-time only; persistence types and rows untouched | `git diff` shows no persistence/store-schema change |

Historical values are preserved: numbers are copied through unchanged, and only
availability metadata is decided.

---

## C. Display boundary — PASS

All 12 display surfaces audited in `PHASE_1B_5_1_CONSUMER_AUDIT.md` §A.

- 11 surfaces receive engine nutrition (explicit availability) or normalize at a
  documented legacy boundary; the 12th (`Recipe.nutritionPerServing`) has **no
  display consumer**.
- `RecipeCard`, `RecipeStory` and `FeaturedMeal` now require availability props —
  omitting them is a type error, so "assume available" is no longer expressible.
- `ProfileScreen` history passes through `normalizeNutrition(..., { origin: "history" })`.
- No component reads availability from a numeric value.

---

## D. Downstream consumers — PASS

Audited in `PHASE_1B_5_1_CONSUMER_AUDIT.md` §B. Every path is fail-closed:

| Path | Helper | Positive credit for unavailable? |
| --- | --- | --- |
| Match score | `proteinScoreContribution` | No — returns 0 |
| Match tie-break | gated `MatchScore.protein` | No |
| Match why-lines | `isNutrientAvailable` guard | No claim emitted |
| `Recommendation` | `proteinFacade` | No — 0 + explicit `proteinAvailability` |
| Search | `proteinSearchCredit` | No |
| Taxonomy sort | `proteinForSort` | No — sorts last |
| Home editorial | `nutrientForRanking` | No — sorts last |
| Attention | `recipeFactsFor` | No — cannot meet `PROTEIN_MIN_G` |
| Notifications | `recipeFactsFor` | No |

Numeric facades that remain (`Recommendation.protein`, `MatchScore.protein`,
`MealHistoryEntry.proteinG`) are documented, carry availability where the type
allows, and cannot reach a display as a measured zero.

---

## E. Historical records — PASS

- Existing values are preserved (read-time boundary only; no row rewritten).
- No historical value claims verified: legacy normalization forces
  `confidence: "estimated"`, and `MealHistoryEntry` has no provenance field.
- Uncertain zeros render `—` rather than `0`.
- No provenance invented.
- No historical calculation changed: `computeCookedMealTotals` and the engine
  formulas are untouched.

---

## F. Required verification — exact results

| # | Check | Result |
| --- | --- | --- |
| 1 | Phase 1B.1 | 48 passed |
| 2 | Phase 1B.2 | 47 passed |
| 3 | Phase 1B.3 | 72 passed |
| 4 | Phase 1B.4 | 29 passed |
| 5 | Phase 1B.5 | 22 passed |
| 6 | Phase 1B.5.1 (new) | 22 passed |
| 7 | Full suite (`npx vitest run`) | 1217 passed, 1 skipped — **but see §G** |
| 7b | Full suite (`--maxWorkers=2`) | 1217 passed, 1 skipped — exit 0 |
| 8 | `npm run typecheck` | exit 0, 0 diagnostics |
| 9 | ESLint on 13 changed files | exit 0, clean |
| 10 | `npm run build` | exit 0, "Compiled successfully in 7.2s" |
| 11 | `git diff --check` | exit 0, clean |
| 12 | Repo-wide unsafe-fallback search | 2 coercion sites found (`Number(row.x ?? 0)` in `notifications/pipeline.ts`, `auth/supabase-data.ts`); both contained by the display boundary (see §G) |
| 13 | Repo-wide display/ranking search | 12 display surfaces + 11 ranking/notification paths inventoried and each mapped to a test or a documented limitation |

Affected-suite run (engine, food, context, notifications, ai): **640 passed, 1 skipped**.

Additional executed checks: isolated store suites **11/11 passed**; new boundary
suite **22/22 passed**.

---

## G. Failed / flaky / skipped tests — disclosed

**Skipped:** 1, pre-existing and unrelated.

**Failed during this phase (transient, not suppressed):**

- `store-shape-check.test.ts` timed out (5 s default) in two default-parallel
  full-suite runs; `guest-persistence.test.ts` timed out once in the same run.
- Every failure was `Error: Test timed out in 5000ms` — no assertion failure.
- Host load average was 20–31 with unrelated Electron/IDE processes consuming
  ~250 % CPU (one plugin at 99 % for 6 days).
- Root cause of the store-shape sensitivity: each of its 7 tests spawns a fresh
  `node` process that imports the full `typescript` package (0.52–0.97 s per
  invocation, 607–1020 ms per test, ~5.3 s aggregate), so the file sits at the
  5 s limit and tips over under contention.
- Isolated run: 11/11 passed. Reduced-parallelism full run: 1217/1217 passed,
  exit 0. Earlier default-parallel run in this phase: 1217/1217 passed.

No timeout was raised, no test skipped, no test deleted, no assertion weakened
(one 1B.5 test was re-pointed at the new, stricter contract).

**Two coercion sites remain by design:** `Number(r.protein_g ?? 0)` /
`Number(r.calories ?? 0)` in `notifications/pipeline.ts` and `auth/supabase-data.ts`.
`MealHistoryEntry` is a numeric persistence contract, so the coercion stays at the
DB edge; the display boundary marks the resulting `0` unavailable, so it cannot
render as a measurement. Documented in the implementation report §10.

---

## H. Remaining limitations (none of them a 1B.5.1 criterion)

1. `weeklyProgress()` / `personality.ts` aggregate raw `proteinG`. Zeros
   contribute nothing, so an unknown entry can understate a total labelled
   "protein tracked"; it can never fabricate a value.
2. `Recommendation.protein` remains a numeric facade (now paired with
   `proteinAvailability`); no current consumer reads the raw number.
3. Host-load test sensitivity described in §G — pre-existing, outside this
   phase's permitted changes (raising timeouts / rewriting an unrelated test are
   both excluded by the brief).

---

## I. Verdicts

| Area | Verdict |
| --- | --- |
| Implementation correctness | **PASS** |
| Legacy compatibility | **PASS** |
| Downstream safety | **PASS** |
| **Phase 1B.5.1 closure** | **PASS** |

Every mandatory criterion is proven by an executable test or by type-enforced
construction. The only unresolved items are (a) a pre-existing host-load test
sensitivity that is not caused by this phase and which the brief forbids
addressing by timeout changes, and (b) a documented aggregate-rollup limitation
outside the display boundary. No 1B.5.1 criterion is OPEN.

Git: branch `main`, HEAD `9bb67bd0226d3d258589e26681e07a724ae04eb1`, 201 status
entries, 73 tracked modified files. No commit, push, deploy, install, DB,
migration, auth or environment change.

Phase 1B.6 has not been started.
