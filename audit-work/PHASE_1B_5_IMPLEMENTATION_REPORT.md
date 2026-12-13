# RUCHI — Phase 1B.5 Implementation Report: Nutrition Availability & UI Correctness

**Phase:** 1B.5
**Date:** 2026-11-12
**Objective:** make a genuine `0`, an estimated value and an unavailable value distinguishable everywhere — data, presentation and downstream consumers — without changing the authoritative calculation path.

---

## 1. Preflight (measured before edits)

| Item | Value |
| --- | --- |
| Branch | `main` |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| `git status --porcelain` | 190 entries |
| Tracked modified files | 67 |
| Full suite | 1173 passed, 1 skipped |
| Typecheck | exit 0 |

Reports read: `audit-work/PHASE_1B_3_IMPLEMENTATION_REPORT.md`,
`audit-work/PHASE_1B_4_IMPLEMENTATION_REPORT.md`,
`audit-work/PHASE_1B_4_CLOSURE_AUDIT.md`.

Consumers identified before editing: `MealDetailScreen`, `CookingMode`
(+`CompletionView`), `RecipeCard`, `RecipeStory`, `HomeScreen` (+`FeaturedMeal`),
`DiscoverScreen` (`cardFacts` memo), `KitchenScreen`, `ProfileScreen`,
`engine/match.ts`, `engine/search.ts`, `data/taxonomy.ts`,
`context/attention.ts`, `notifications/opportunities.ts`,
`notifications/pipeline.ts`, store persistence and Supabase sync.

---

## 2. Data model

`src/lib/types/index.ts`:

```ts
export type NutrientAvailability = "known" | "estimated" | "unavailable";

export interface NutritionAvailability {
  calories: NutrientAvailability;
  protein: NutrientAvailability;
  carbs: NutrientAvailability;
  fat: NutrientAvailability;
  fiber: NutrientAvailability;
}

interface Nutrition {
  ...
  availability?: NutritionAvailability; // optional: legacy snapshots
}
```

- Availability is **per nutrient**, never one flag.
- `known` — numeric value backed by verified provenance (produced by the trace from `verified` + `reviewed` records).
- `estimated` — numeric value derived from estimate-grade data; **a genuine `0` is `estimated` with value `0`**.
- `unavailable` — no usable data; every presentation path renders `—`.
- The field is optional so persisted snapshots and declared recipe values
  (`Recipe.nutritionPerServing`) stay valid; absent availability is treated as
  "available" (previous behaviour preserved).

---

## 3. Engine (`src/lib/engine/nutrition.ts`)

The single calculation path is untouched: same `selectedLines`, same
`resolveGrams`, same formulas, same serving scaling. What changed is what the
result *says* about coverage:

| Before | After |
| --- | --- |
| `totals.fiber += (n.fiber ?? 0) * factor` | fibre added **only** when the catalog carries a datum; `fiberLines` counted |
| `fiber` always emitted (0 when absent) | `fiber` **omitted** when no line carries it |
| one `complete` flag for the whole result | `complete` **plus** independent per-nutrient `availability` |

New exports:

- `isNutrientAvailable(availability, nutrient)` — the one predicate every
  consumer uses; unknown availability (legacy) returns `true`.
- `nutrientForRanking(nutrition, nutrient)` — numeric value for ranking/copy;
  returns `0` for unavailable data (fail closed, no credit).
- `formatNutrient(value, state)` — `"—"` when unavailable/absent, otherwise the
  number as a string (so `0` renders as `0`).

`resolvedLines === 0` (all lines unresolved) marks every nutrient `unavailable`
while leaving the legacy numeric fields at `0` for type and persistence
compatibility — the number is never the signal, availability is.

---

## 4. Trace (`src/lib/food/nutrition-integration.ts`)

`NutrientProvenance` now carries `availability` mapped from record status:

| Trace status | Availability |
| --- | --- |
| `verified` | `known` |
| `estimated`, `mixed` | `estimated` |
| `unavailable` | `unavailable` |

No record status is upgraded; engine numbers in the trace remain untouched and
`derivedPerServing` still returns `null` rather than `0` when untraceable.

---

## 5. Presentation

| Surface | Change |
| --- | --- |
| `MealDetailScreen` | protein/kcal stats render `—` when unavailable; metadata line shows `— protein`; the protein sentence says protein is unknown instead of claiming 0 g; `RecipeStory` receives `proteinAvailable` |
| `CookingMode` / `CompletionView` | `protein`/`calories` are `number \| null`; unavailable renders `— protein` / `— kcal`; the partial-estimate note is unchanged |
| `RecipeCard` | new `proteinAvailable` / `caloriesAvailable` props (default `true`) render `—` |
| `HomeScreen` | `FeaturedMeal` and all four card call sites pass availability; inline `…g protein` lines render `—` when unavailable |
| `DiscoverScreen` | `cardFacts` memo carries availability; passed to cards |
| `KitchenScreen` | availability passed to cards |

Genuine zero still renders `0`. A valid nutrient is never hidden because a
different nutrient is unavailable. Existing "estimate, not a lab report" and
"Partial estimate — …" copy is preserved, so a partial estimate is never
presented as complete.

---

## 6. Downstream safety

| Consumer | Policy |
| --- | --- |
| `engine/match.ts` | protein scoring contributes **0 points** when unavailable; protein tie-break uses the same 0; "why this one" protein lines are skipped |
| `engine/search.ts` | "high protein" scoring credit requires available protein |
| `context/attention.ts` | `proteinPerServing` uses `nutrientForRanking`, so an unavailable value can never trigger the protein opportunity or print as a measured 0 |
| `notifications/opportunities.ts` | same policy for recipe facts |
| `data/taxonomy.ts` | ordering only; unavailable contributes 0 (no credit) — behaviour unchanged |
| `ProfileScreen`, history, persistence | stores already-resolved numbers; not an availability surface — documented limitation |
| `notifications/pipeline.ts`, Supabase sync | Number coercion of stored rows; persisted contract unchanged |

No new recommendation intelligence was added.

---

## 7. Tests

New file: `src/lib/engine/__tests__/nutrition-availability.test.ts` — **22 tests**.

| Required area | Tests |
| --- | --- |
| 1. Fully known | all-estimated availability, no false `known`, real numbers |
| 2. Partially known | unresolved line listed, known part still readable |
| 3. Entirely unavailable | all `unavailable`, `—` presentation, ranking 0 |
| 4. Genuine zero | oil protein `0` → `estimated`, renders `0` |
| 5. Estimated values | catalog numbers labelled `estimated` |
| 6. Mixed confidence | verified energy → `known`, estimated protein → `estimated`, fibre `unavailable` |
| 7. Missing fibre | field omitted, availability `unavailable`, other nutrients unaffected |
| 8. Unresolved ingredients | `grams: null`, no invented weight, totals exclude them |
| 9. Serving scaling | availability stable 1→4, totals scale, fibre stays omitted |
| 10. Cooking completion | completion equals engine totals; unresolved 0 is gated by `unavailable` |
| 11. Downstream | `nutrientForRanking` / `formatNutrient` / legacy-snapshot compatibility |

---

## 8. Verification (actual results)

```
Phase 1B.1                48 passed
Phase 1B.2                47 passed
Phase 1B.3                72 passed
Phase 1B.4                29 passed
Phase 1B.5                22 passed
Full suite                1195 passed | 1 skipped — exit 0
npm run typecheck         exit 0, no diagnostics
ESLint (15 files)         exit 0, clean
npm run build             exit 0 — "Compiled successfully"
git diff --check          exit 0
```

The skipped test is pre-existing and unrelated. `store-shape-check.test.ts`
passed inside the full run (its subprocess-startup flake was documented in 1B.4
and is untouched).

---

## 9. Changed files

Tracked (13):

```
src/lib/types/index.ts
src/lib/engine/nutrition.ts
src/lib/engine/match.ts
src/lib/engine/search.ts
src/lib/context/attention.ts
src/lib/notifications/opportunities.ts
src/components/RecipeCard.tsx
src/components/RecipeStory.tsx
src/components/screens/MealDetailScreen.tsx
src/components/screens/CookingMode.tsx
src/components/screens/DiscoverScreen.tsx
src/components/screens/KitchenScreen.tsx
src/components/screens/HomeScreen.tsx
```

Untracked/new: `src/lib/engine/__tests__/nutrition-availability.test.ts`,
`src/lib/food/nutrition-integration.ts` (1B.4),
`audit-work/PHASE_1B_5_IMPLEMENTATION_REPORT.md`,
`audit-work/PHASE_1B_5_CLOSURE_AUDIT.md`.

---

## 10. Backward-compatibility notes and limitations

1. **`fiber` is now omitted instead of `0`** when no line carries it. This is the
   intended correction; any consumer that assumed a number must treat
   `undefined` as unknown. No codebase consumer reads `fiber` today.
2. **Numeric macro fields remain numbers.** When an entire recipe is unresolved
   they still read `0` for type and persistence compatibility. Every display and
   ranking path gates on `availability`, so the 0 is never presented. This is a
   deliberate, documented compromise; a future model could use `number | null`.
3. **`Recommendation.protein` and `MatchScore.protein` stay numeric** (0 when
   unavailable). Cards receive availability from the `Nutrition` object where
   they have one; the recommendation facade does not carry it.
4. **`Recipe.nutritionPerServing` declared snapshots are unchanged** and carry no
   availability. They are not displayed as live calculations.
5. **Persisted history keeps plain numbers**; historical rows were captured when
   data existed and are not re-labelled.
6. Availability reflects **structural coverage** (did a line resolve, does the
   catalog carry the datum). Record-grade verified confidence lives in the trace
   (`known`), not in the synchronous UI path.
7. No database, auth, dependency or environment change; no commit or push.

---

## 11. Verdict

**PASS** — unavailable, estimated and genuine-zero values are now distinct
through the engine, the trace, every nutrition display and every downstream
ranking consumer, with the authoritative calculation path unchanged.
