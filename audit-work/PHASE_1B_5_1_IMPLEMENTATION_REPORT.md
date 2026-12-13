# RUCHI — Phase 1B.5.1 Implementation Report: Legacy Nutrition Boundary Hardening

**Phase:** 1B.5.1
**Date:** 2026-11-12
**Objective:** close the Phase 1B.5 gap where `isNutrientAvailable(undefined, x)` returned `true`, so an availability-less legacy object could present a fallback zero as a real value.

---

## 1. Preflight

| Item | Value |
| --- | --- |
| Branch | `main` |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| `git status --porcelain` | 199 entries |
| Tracked modified | 72 |
| Baseline suite | 1195 passed, 1 skipped |
| Baseline typecheck | exit 0 |

Reports read: `PHASE_1B_5_IMPLEMENTATION_REPORT.md`,
`PHASE_1B_5_CLOSURE_AUDIT.md`, `PHASE_1B_5_FINAL_CLOSURE_AUDIT.md`.

### Legacy origins traced

| Origin | Where it is produced | Shape | Reaches a display? |
| --- | --- | --- | --- |
| Declared catalog metadata | `Recipe.nutritionPerServing` (authored) | `Nutrition`, no availability | **No** — no component reads it (grep across `src/components`, `src/app`); tests only |
| Persisted history | `MealHistoryEntry.proteinG/calories` from store, `computeCookedMealTotals`, local envelope | plain numbers, no availability | **Yes** — `ProfileScreen` recent meals + weekly metric |
| DB / remote rows | `auth/supabase-data.ts`, `notifications/pipeline.ts` (`Number(row.protein_g ?? 0)`) | coerced numbers | Yes, via history |
| Cross-device payload | `auth/supabase-data.ts` RPC input, store sync | numbers | No display until history |

### Every place a missing datum became numeric zero (found by inspection)

1. **Engine fibre** — `totals.fiber += (n.fiber ?? 0) * factor` (fixed in 1B.5).
2. **Macros for a fully unresolved recipe** — engine accumulates 0 (kept for the
   persistence contract, gated by availability).
3. **History rows** — `Number(r.protein_g ?? 0)` / `Number(r.calories ?? 0)`
   (`notifications/pipeline.ts:128-129`, `auth/supabase-data.ts:185-187`).
4. **Availability default** — `isNutrientAvailable(undefined, x) === true` (the
   Phase 1B.5 gap, fixed here).

---

## 2. The explicit contract

`src/lib/types/index.ts`:

```ts
export type NutrientAvailability = "known" | "estimated" | "unavailable";
export type NutritionWithAvailability = Nutrition & { availability: NutritionAvailability };
```

- `computeNutritionBreakdown`, `computeNutrition` and both internal builders now
  return `NutritionWithAvailability`, so **new engine objects provably carry
  explicit availability for all five nutrients**.
- `Nutrition.availability` stays optional only for legacy/persisted data, and is
  documented as "never infer from the number".
- `Recipe.nutritionPerServing` is documented as declared catalog metadata, not a
  measurement, and explicitly "never display directly".

### Changed semantics (the fix)

```ts
// before: return availability?.[nutrient] !== "unavailable";   // undefined → true
// after:
const state = availability?.[nutrient];
return state === "known" || state === "estimated";
```

`formatNutrient(value, state)` now renders `—` unless the state is explicitly
`known` or `estimated`; a genuine zero with either state still renders `0`.

---

## 3. The single legacy normalization boundary

`src/lib/engine/nutrition.ts` → `normalizeNutrition(input, evidence)`.

```ts
export type LegacyNutritionOrigin = "declared" | "history" | "remote" | "unknown";
export interface LegacyNutritionEvidence {
  origin: LegacyNutritionOrigin;
  genuineZero?: readonly NutrientKey[];
}
```

Rules, applied **per nutrient independently**:

| Input state | Result | Display |
| --- | --- | --- |
| `availability` already present | preserved exactly (idempotent) | per state |
| missing / non-finite / negative field | `unavailable` | `—` |
| positive number | `estimated` | the number |
| `0` listed in `genuineZero` | `estimated` | `0` |
| any other `0` (coerced fallback or ambiguous) | `unavailable` | `—` |

Additional guarantees:

- Numbers are **never rewritten** — historical values survive untouched.
- `confidence` for legacy objects is always `"estimated"`; a legacy object can
  never claim `verified` or `calculated`.
- `fiber` is omitted when unavailable (no `0` placeholder).
- Explicit availability is never downgraded, so normalising engine output is a
  no-op (tested).

---

## 4. Display boundary

| Surface | File | Enforcement |
| --- | --- | --- |
| Recipe card | `components/RecipeCard.tsx` | `proteinAvailable` / `caloriesAvailable` are now **required** props (no "assume available" default); all 4 call sites pass them |
| Recipe story | `components/RecipeStory.tsx` | `proteinAvailable` required |
| Featured meal | `screens/HomeScreen.tsx` → `FeaturedMeal` | `proteinAvailable` required |
| Meal detail | `screens/MealDetailScreen.tsx` | stats, meta line, protein sentence, story — all gated |
| Cooking completion | `screens/CookingMode.tsx` | `protein`/`calories` are `number \| null`, rendered `—` |
| Home rows + cards | `screens/HomeScreen.tsx` | availability checked inline / passed |
| Discover | `screens/DiscoverScreen.tsx` → `cardFacts()` | carries both flags |
| Kitchen | `screens/KitchenScreen.tsx` | flags from `n.availability` |
| Profile history | `screens/ProfileScreen.tsx` | `normalizeNutrition({ protein: h.proteinG }, { origin: "history" })`; a recorded `0` renders `—` |

No component infers availability from a number: every display either receives an
engine object (explicit) or normalises at the boundary.

---

## 5. Downstream consumers

| Consumer | Facade / policy | Availability carried? |
| --- | --- | --- |
| `match.ts` scoring | `proteinScoreContribution()` → 0 when unavailable | n/a (score) |
| `match.ts` tie-break | gated 0; unavailable sorts last | n/a |
| `MatchScore` | `protein` + **`proteinAvailability`** | yes |
| `Recommendation` | `proteinFacade()` → `protein` + **`proteinAvailability`** | yes |
| `search.ts` | `proteinSearchCredit()` → 0 when unavailable | n/a |
| `data/taxonomy.ts` | `proteinForSort()` → 0 when unavailable | n/a |
| `HomeScreen` editorial | `nutrientForRanking(..., "protein")` | n/a |
| `attention.ts` | `recipeFactsFor()` → gated `proteinPerServing` (0 < `PROTEIN_MIN_G`) | n/a |
| `notifications/opportunities.ts` | same `recipeFactsFor()` | n/a |

No new recommendation intelligence was added; the only behavioural change is that
an unavailable nutrient can never earn positive ranking credit or trigger a
protein-framed notification.

---

## 6. Changed files

Tracked (11):

```
src/lib/types/index.ts
src/lib/engine/nutrition.ts
src/lib/engine/match.ts
src/lib/engine/search.ts
src/lib/data/taxonomy.ts
src/lib/context/attention.ts
src/lib/notifications/opportunities.ts
src/components/RecipeCard.tsx
src/components/RecipeStory.tsx
src/components/screens/HomeScreen.tsx
src/components/screens/ProfileScreen.tsx
```

New: `src/lib/engine/__tests__/nutrition-legacy-boundary.test.ts`
Modified: `src/lib/engine/__tests__/nutrition-availability.test.ts` (one test
re-pointed at the new contract; no test deleted, none weakened)
Docs: this report + `PHASE_1B_5_1_CONSUMER_AUDIT.md` + `PHASE_1B_5_1_CLOSURE_AUDIT.md`

---

## 7. Regression matrix → tests

`src/lib/engine/__tests__/nutrition-legacy-boundary.test.ts` — **22 tests**.

| Required case | Test |
| --- | --- |
| New object, known value | "displays a numeric value when the data is known" |
| New object, genuine zero | "displays a genuine zero as 0" |
| New object, estimated | "keeps estimated values visible as numbers with estimate confidence" |
| New object, unavailable | "renders unavailable values as an em dash" |
| Legacy positive, known origin | "preserves a positive legacy value as an estimate" |
| Legacy genuine zero + evidence | "preserves a legacy zero when evidence says it is genuine" |
| Legacy fallback zero | "marks a coercing fallback zero unavailable" |
| Legacy ambiguous zero | "marks an ambiguous zero unavailable" |
| Legacy missing field | "marks a missing field unavailable and omits fibre" |
| Legacy no metadata | "normalizes an object with no metadata safely" |
| Partially available recipe | "handles each nutrient independently in a partially available recipe" |
| Entirely unavailable recipe | "presents no false zero for an entirely unavailable recipe" |
| Serving scaling | "preserves availability at every serving count" |
| Cooking completion | "preserves availability through cooking completion" |
| Historical meal, no false verified | "never presents a history row as verified" |
| Match scoring, no credit | "awards no match credit for unavailable protein" |
| Search scoring, no credit | "awards no search credit for unavailable protein" |
| Taxonomy sorting, no advantage | "gives unavailable protein no taxonomy-sort advantage" |
| Notification facts | "makes no misleading protein claim in notification facts" |

Extra regression tests found by inspection:

- "leaves explicit availability untouched (idempotent boundary)"
- "never infers availability from the number alone"
- "treats an unidentifiable historical zero as unavailable"
- Phase 1B.5 suite: "never treats missing availability as available (legacy boundary)"

---

## 8. Verification (exact results)

```
Phase 1B.1                       48 passed
Phase 1B.2                       47 passed
Phase 1B.3                       72 passed
Phase 1B.4                       29 passed
Phase 1B.5                       22 passed
Phase 1B.5.1 (new)               22 passed
Affected suites (engine/food/context/notifications/ai)
                                 640 passed | 1 skipped
Full suite (npx vitest run)      1217 passed | 1 skipped — see §9
Full suite (--maxWorkers=2)      1217 passed | 1 skipped — exit 0
npm run typecheck                exit 0 — 0 diagnostics
ESLint (13 changed files)        exit 0 — clean
npm run build                    exit 0 — "Compiled successfully in 7.2s"
git diff --check                 exit 0 — clean
```

---

## 9. Failed / flaky tests (disclosed, not suppressed)

`src/lib/store/__tests__/store-shape-check.test.ts` (and once
`guest-persistence.test.ts`) timed out at the 5 s default during two
full-suite runs. Investigation:

- Host load average was **20–31** at the time, with unrelated Electron/IDE
  processes consuming ~250 % CPU.
- Every failure was `Error: Test timed out in 5000ms` — no assertion failure.
- Isolated run of both store suites: **11/11 passed**.
- Raw checker cost: **0.52–0.97 s per invocation** (it imports the full
  `typescript` package); the seven tests spawn a subprocess each and aggregate
  ~5.3 s of test time, so the file is inherently close to the 5 s limit.
- The same default-parallel suite passed earlier in this phase (1217/1217), and
  passed again at reduced parallelism (1217/1217, exit 0).

Not modified, not skipped, no timeout raised. This sensitivity is pre-existing
and environmental, not caused by 1B.5.1.

---

## 10. Limitations / OPEN items

1. **Host-load test sensitivity** (above) — pre-existing, outside this phase's
   scope; cannot be fixed without either raising timeouts or rewriting an
   unrelated test, both excluded by the brief.
2. **History aggregates** — `weeklyProgress()` and `personality.ts` sum
   `proteinG` across rows. Coerced zeros contribute 0, so an unknown entry
   understates an explicitly-labelled "protein tracked" total; it can never
   inflate it. Per-row display is now correct via the boundary.
3. **Persistence coercions stay** — `Number(row.x ?? 0)` remains at the DB
   boundary because `MealHistoryEntry` is a numeric persistence contract; the
   boundary renders those zeros as `—`, so no false zero reaches a user.
4. **`Recommendation.protein`** remains a numeric facade for compatibility; it
   now travels with `proteinAvailability`, and no UI consumer reads the number
   directly.

---

## 11. Git state

Branch `main`, HEAD `9bb67bd…` unchanged. 201 status entries, 73 tracked modified
files. No commit, push, deploy, install, DB/migration, auth or env change.
