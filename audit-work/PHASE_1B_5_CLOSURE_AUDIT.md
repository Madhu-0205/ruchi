# Phase 1B.5 Closure Audit — Nutrition Availability & UI Correctness

**Date:** 2026-11-12
**Mode:** implementation audit (source inspection + independent re-execution of every check).
**Scope:** the Phase 1B.5 brief only. No new features, no Phase 1B.6 work.

---

## A. Per-nutrient availability — PASS

`src/lib/types/index.ts` now exports:

- `NutrientAvailability = "known" | "estimated" | "unavailable"`
- `NutritionAvailability` with an entry for each of calories, protein, carbs, fat, fiber
- `Nutrition.availability?: NutritionAvailability` (optional for legacy snapshots)

Verified properties:

| Requirement | Evidence |
| --- | --- |
| Independent per nutrient | Five separate keys; fibre demonstrated `unavailable` while macros are `estimated` in the same result |
| Genuine zero representable | Oil fixture: `protein: 0`, availability `estimated`, renders `0` |
| Estimated representable | All catalog-derived values are `estimated`; test asserts no `known` appears without verified records |
| Unavailable representable | Empty/unresolved fixtures produce `unavailable` per nutrient |
| Provenance preserved | Source ids, verification status, dataset versions and traceability untouched; trace gained `availability` alongside them |
| No 0 fallback | Fibre is omitted rather than folded to 0; unavailable nutrients are gated to `—` in every display path |

---

## B. Nutrition engine — PASS

- **Single authoritative path:** `computeNutritionBreakdown` remains the only
  calculator; no second engine, no re-derivation. `traceRecipeNutrition` still
  spreads the engine's own output.
- **Fibre no longer folded to zero:** `totals.fiber += (n.fiber ?? 0) * factor`
  replaced with a guarded add plus a `fiberLines` counter; the field is omitted
  when no line carries a datum (verified by test: `"fiber" in n === false`).
- **Serving scaling stable:** 1/2/4-serving tests pass; per-serving protein
  within tolerance, totals scale, availability identical across serving counts.
- **Recipe selection stable:** `selectedLines` untouched; 1B.1/1B.2/1A suites all
  pass (48 / 47 / 34 engine tests).
- **Unresolved ingredients explicit:** `grams: null` with a reason; unresolved
  ids listed; no invented weight.
- **Backward compatibility:** formulas and rounding unchanged; `Nutrition` gained
  only an optional field; totals for fully resolved recipes are unchanged except
  the intended fibre correction.

---

## C. UI audit — PASS

| Surface | Unavailable | Genuine zero | Estimate framing |
| --- | --- | --- | --- |
| Meal detail stats | `—` | `0` / `0g` | "Nutrition is an estimate, not a lab report" retained |
| Meal detail meta + protein sentence | `— protein`; "Protein is unknown for one ingredient…" | real number | unchanged |
| Recipe story | "Protein unknown" line | real number | unchanged |
| Cooking completion | `— protein` / `— kcal` | real number | "Partial nutrition — …" retained |
| Recipe cards (Home, Kitchen, Discover, Rails) | `—` | `0g` / `0` | "Partial estimate — …" retained |
| Home featured meal | `— protein` | real number | unchanged |

- A valid nutrient is not hidden because another nutrient is unavailable
  (tested at the data layer; components read availability per field).
- A partial estimate never presents as complete: `complete === false` badge/copy
  is unchanged and independent of availability.

---

## D. Downstream safety — PASS

| Consumer | Behaviour | Verdict |
| --- | --- | --- |
| `match.ts` scoring | unavailable protein yields **0 score contribution**, not a real 0 g credit | fail closed ✅ |
| `match.ts` tie-break | uses the same policy value | ✅ |
| `match.ts` why-lines | protein claims skipped when unavailable | ✅ |
| `search.ts` | "high protein" credit requires available protein | ✅ |
| `attention.ts` / `opportunities.ts` | `nutrientForRanking` prevents the protein opportunity and prevents printing a measured 0 | ✅ |
| `taxonomy.ts` | ordering only; unavailable contributes no ranking credit | unchanged, safe ✅ |
| Profile/history/persistence | persisted numbers, no availability field | documented limitation ✅ |

No new recommendation intelligence was introduced.

---

## E. Regression tests — PASS

`src/lib/engine/__tests__/nutrition-availability.test.ts` — 22 tests, all passing,
covering the eleven required areas (fully known, partially known, entirely
unavailable, genuine zero, estimated, mixed confidence, missing fibre, unresolved
ingredients, serving scaling, cooking completion, downstream consumers). The suite
also proves legacy snapshots without availability stay readable (backwards
compatibility) and that `0` renders as `0` while `null`/unavailable renders `—`.

---

## F. Verification — all executed this turn

```
Phase 1B.1               48 passed
Phase 1B.2               47 passed
Phase 1B.3               72 passed
Phase 1B.4               29 passed
Phase 1B.5               22 passed
Full suite               1195 passed | 1 skipped — exit 0
npm run typecheck        exit 0 — no diagnostics
ESLint (15 changed files) exit 0 — clean
npm run build            exit 0 — "Compiled successfully"
git diff --check         exit 0 — clean
```

Repository state: branch `main`, HEAD `9bb67bd…` unchanged; 72 tracked files
modified overall (67 pre-existing + 5 newly touched in this phase); 196 status
entries; no commit, push, deploy, migration, dependency install, auth or
environment change; no destructive Git operation.

### Known non-blocking issue

`src/lib/store/__tests__/store-shape-check.test.ts` spawns a Node subprocess per
test and can exceed the 5 s default under parallel load. It passed in the full
run. Documented in the 1B.4 audit; deliberately untouched.

---

## G. Limitations carried forward

1. Macro numeric fields remain `number` and read `0` internally when a recipe is
   entirely unresolved; correctness depends on consumers checking `availability`
   (all current displays and ranking paths do).
2. `Recommendation.protein` / `MatchScore.protein` remain numeric facades.
3. Restoring true per-field nullability (`number | null`) would be the stronger
   model but is a wider type change than this phase allowed.
4. Availability is structural (line resolution + datum presence); verified
   `known` status is available through the 1B.4 trace, not yet rendered in UI.

---

## H. Verdict

| Area | Verdict |
| --- | --- |
| Per-nutrient availability | **PASS** |
| Nutrition engine changes | **PASS** |
| UI correctness | **PASS** |
| Downstream safety | **PASS** |
| **Phase 1B.5 overall** | **PASS** |

Phase 1B.6 has not been started.
