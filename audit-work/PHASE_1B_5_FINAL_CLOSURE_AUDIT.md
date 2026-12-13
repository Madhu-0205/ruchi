# Phase 1B.5 — Final Semantic Closure Audit

**Date:** 2026-11-12
**Mode:** READ-ONLY source audit. No source file was modified. The only write is this document.
**Inputs:** `audit-work/PHASE_1B_5_IMPLEMENTATION_REPORT.md`,
`audit-work/PHASE_1B_5_CLOSURE_AUDIT.md`, all Phase 1B.5 changed files and tests.

---

## 0. Verification executed this audit

```
npx vitest run            exit 0 — 86 files passed | 1 skipped; 1195 passed | 1 skipped
npm run typecheck         exit 0 — 0 diagnostics
npx eslint (15 files)     exit 0 — clean
npm run build             exit 0 — "Compiled successfully in 6.4s"
git diff --check          exit 0 — clean
```

Repository: branch `main`, HEAD `9bb67bd0226d3d258589e26681e07a724ae04eb1`,
198 status entries, 72 tracked modified files. No install, DB, auth, commit,
push or deploy.

---

## 1. Legacy objects without availability cannot present unavailable as zero

**Sources:** `src/lib/engine/nutrition.ts` → `isNutrientAvailable()`;
`src/lib/types/index.ts` → `Nutrition.availability?`.

**Behaviour:** `isNutrientAvailable(undefined, x)` returns **`true`** — an
availability-less object is treated as fully available, and `formatNutrient`
returns its number. So an availability-less object holding a sentinel `0`
(e.g. a hand-built or persisted snapshot produced from unresolved lines) would
render as `0`, not `—`. That is a deliberate backwards-compatibility choice, not
an oversight: it keeps declared `Recipe.nutritionPerServing` snapshots and
existing callers working.

**Reachability:** no component reads `nutritionPerServing` (grep across
`src/components` and `src/app` returns nothing), and persisted history stores
plain numbers, not `Nutrition` objects. No availability-less `Nutrition` object
currently reaches a display.

**Test:** "treats legacy snapshots without availability as available (backwards
compatible)" — proves the compatibility behaviour, **not** a safety guarantee.

**Verdict: NOT PROVEN.** The guarantee cannot hold for objects that carry no
availability metadata; the risk is currently unreachable but structurally
present. Recommended follow-up: normalise at the display boundary (require
availability on any `Nutrition` that reaches a component, or default missing
availability to `unavailable` once declared snapshots stop being consumed).

---

## 2. Genuine zero distinguishable from unavailable

**Sources:** `src/lib/engine/nutrition.ts` → `availabilityFor()`,
`nutritionFromTotals()`, `formatNutrient()`.

**Behaviour:** availability is computed from coverage, never from the number.
Oil's `protein: 0` is `estimated` and renders `"0"`; an unresolved recipe is
`unavailable` and renders `"—"`, with `nutrientForRanking` returning 0 only as a
fail-closed score. In the same result, oil shows `0` protein and `—` fibre.

**Tests:** "renders a real catalog zero as 0, not as unknown"; "keeps genuine
zero and unavailable distinguishable in the same result"; "formats each state
distinctly".

**Verdict: PASS.**

---

## 3. Every consumer of `Recommendation.protein` / `MatchScore.protein` respects availability

**Sources:** `src/lib/engine/match.ts` → `matchRecipes()` (score + tie-break),
`Recommendation.protein` assignment; `src/lib/engine/nutrition.ts` →
`nutrientForRanking()`.

**Behaviour:**
- `MatchScore.protein` is assigned `proteinAvailable ? nutrition.protein : 0`,
  and the protein score contribution is `proteinAvailable ? … : 0`; its only
  consumer is `scores.sort((a, b) => b.score - a.score || b.protein - a.protein)`.
  Unavailable therefore earns no points and loses the tie-break.
- `Recommendation.protein` is assigned `nutrientForRanking(computeNutrition(…), "protein")`
  at both construction sites, i.e. 0 when unavailable.
- A repository-wide grep for `rec.protein` / `recommendation.protein` finds **no
  UI consumer**; every card receives a freshly computed `Nutrition` plus its own
  availability flags.

**Caveat (documented, not a failure):** `Recommendation` carries no availability
field, so a future consumer reading the raw field would see `0`. Today no such
consumer exists.

**Tests:** "treats unavailable as 'no value' for ranking, never as a real zero";
match suite ("every recommendation carries real numbers and why-lines").

**Verdict: PASS** (for actual consumers), with the field-level caveat above.

---

## 4. Historical snapshots not presented as verified when provenance is unknown

**Sources:** `src/lib/types/index.ts` → `MealHistoryEntry` (id, recipeId,
recipeName, cookedAt, servings, proteinG, calories, cost, deliveryCompareCost —
no confidence/verification/availability field); `src/components/screens/ProfileScreen.tsx`
→ recent meals row and weekly metrics.

**Behaviour:** history rows render `{proteinG}g protein`; the weekly metric is
labelled "protein tracked". No "verified", "measured" or checkmark claim is made
anywhere on these surfaces, and the app's nutrition surfaces label values as
estimates. Because the stored type has no provenance field, nothing can be
promoted to verified retroactively.

**Gap (cosmetic):** the history row itself carries no estimate qualifier — it is
plain, not presented as verified.

**Test:** no dedicated test (presentation-only; proven by type inspection).

**Verdict: PASS.**

---

## 5. Every nutrition display uses correct per-nutrient availability

**Sources and behaviour:**

| Surface | Source | Behaviour |
| --- | --- | --- |
| Meal detail stats | `MealDetailScreen.tsx` | protein/kcal render `—` via `proteinAvailable` / `caloriesAvailable` |
| Meal detail meta line | `MealDetailScreen.tsx` | `— protein` when unavailable |
| Meal detail sentence | `MealDetailScreen.tsx` | "Protein is unknown for one ingredient…" instead of a 0 g claim |
| Recipe story | `RecipeStory.tsx` | `proteinAvailable` prop; "Protein unknown" line |
| Cooking completion | `CookingMode.tsx` → `CompletionView` | `number \| null` props; `— protein` / `— kcal` |
| Recipe card | `RecipeCard.tsx` | `proteinAvailable` / `caloriesAvailable`, default `true` |
| Featured meal | `HomeScreen.tsx` → `FeaturedMeal` | `proteinAvailable` prop, `— protein` |
| Home cards | `HomeScreen.tsx` | availability passed at all four card call sites |
| Home prose rows | `HomeScreen.tsx` | inline `—` ternary in the three `…g protein` lines |
| Discover cards | `DiscoverScreen.tsx` → `cardFacts()` | memo carries both flags |
| Kitchen cards | `KitchenScreen.tsx` | flags derived from `n.availability` |

Carbs/fat/fibre are not rendered anywhere in the UI (grep: no `.fiber` in
`src/components`), so no ungated nutrient display exists.

**Tests:** "never hides a valid nutrient because another line is unresolved";
"formats each state distinctly"; plus the display helpers shared by all surfaces.

**Verdict: PASS.**

---

## 6. Search, matching, ranking, attention, notifications, sorting never award credit for unavailable

| Consumer | Source | Behaviour |
| --- | --- | --- |
| Matching score | `match.ts` | `score += proteinAvailable ? … : 0` |
| Match tie-break | `match.ts` | gated value; unavailable sorts last |
| Why-lines | `match.ts` | protein claims skipped when unavailable |
| Search | `search.ts` | `nutrientForRanking(...) >= 15` gate |
| Attention facts | `attention.ts` | `nutrientForRanking`; protein opportunity cannot fire |
| Notifications | `opportunities.ts` | same policy |
| Category protein sort | `data/taxonomy.ts` | `proteinOf()` → 0 for unavailable → sorted last (no credit) |
| Home editorial sort | `HomeScreen.tsx` | `protein()` → 0 for unavailable → sorted last (no credit) |

The two sort paths are fail-closed via the numeric value rather than an explicit
availability check; they award no credit but also do not exclude the recipe.

**Tests:** "treats unavailable as 'no value' for ranking, never as a real zero";
search suite ("understands 'under 100'…", high-protein ranking tests); match
suite.

**Verdict: PASS** (fail-closed by design; the sort paths are documented as
value-based, not availability-aware).

---

## 7. Serving scaling and completion preserve availability semantics

**Sources:** `src/lib/engine/nutrition.ts` → `computeNutritionBreakdown()`,
`computeCookedMealTotals()`; `CookingMode.tsx` completion wiring.

**Behaviour:** coverage is accumulated once and applied to both `perServing` and
`total`, so availability is identical at every serving count and independent of
the division. Completion renders `null` (→ `—`) when the parent-computed
availability says unavailable; `computeCookedMealTotals` itself still returns
plain numbers for the persisted contract, which the completion screen does not
use for display.

**Tests:** "keeps availability stable and scales totals with servings"; "keeps an
unavailable fibre unavailable at every serving count"; "uses the same totals the
nutrition band shows"; "never claims a measured value when the recipe could not
be resolved".

**Verdict: PASS.**

---

## 8. Missing fibre stays omitted/unavailable rather than zero

**Source:** `src/lib/engine/nutrition.ts` — guarded fibre add with a `fiberLines`
counter; `...(coverage.fiberLines > 0 ? { fiber: … } : {})` in both builders.

**Behaviour:** a recipe where no line carries fibre (egg only) has no `fiber`
key, `availability.fiber === "unavailable"`, and renders `—`; a recipe with a
fibre-bearing line reports the number. Trace-level fibre is `unavailable` when no
record exists.

**Tests:** "does not fold an absent fibre datum into numeric zero"; "omits fibre
entirely rather than emitting 0"; "still reports fibre when a line does carry
it"; "keeps an unavailable fibre unavailable at every serving count"; trace test
"upgrades a nutrient to 'known' only when a verified record backs it" (fibre
`unavailable`).

**Verdict: PASS.**

---

## 9. Summary matrix

| # | Criterion | Verdict |
| --- | --- | --- |
| 1 | Legacy objects without availability cannot present unavailable as zero | **NOT PROVEN** (unreachable today; default-available by design) |
| 2 | Genuine zero distinguishable from unavailable | **PASS** |
| 3 | Consumers of `Recommendation.protein` / `MatchScore.protein` respect availability | **PASS** (no UI consumer of `Recommendation.protein`; field is fail-closed 0) |
| 4 | History not presented as verified | **PASS** |
| 5 | Every nutrition display uses per-nutrient availability | **PASS** |
| 6 | No credit awarded for unavailable in search/match/rank/attention/notifications/sorting | **PASS** (fail-closed) |
| 7 | Serving scaling and completion preserve availability | **PASS** |
| 8 | Missing fibre omitted/unavailable | **PASS** |

---

## 10. Verdicts

| Area | Verdict | Basis |
| --- | --- | --- |
| **Implementation correctness** | **PASS** | Per-nutrient availability is computed from coverage, fibre is no longer folded to zero, all 22 new tests and the full suite pass |
| **Legacy compatibility** | **PASS WITH GAPS** | Nothing breaks (optional field, old suites green), but criterion 1 is NOT PROVEN: availability-less objects are treated as available, so the "never zero" guarantee depends on no such object reaching a display |
| **Downstream safety** | **PASS** | Matching, search, attention, notifications and sorts are fail-closed; no consumer awards credit for unavailable data |
| **Overall Phase 1B.5 closure** | **PASS WITH GAPS** | The phase's semantics hold on every reachable path; the single gap is the unprovable guarantee for availability-less legacy objects (currently unreachable) |

### Recommended follow-up (not started, not authorised here)

1. Make `availability` required at the display boundary (a normalisation step
   before a `Nutrition` reaches a component), or reject objects without it.
2. Add `availability` to `Recommendation` if it ever becomes a display source.
3. Optionally add an estimate qualifier to the Profile history rows.

Phase 1B.6 has not been started.
