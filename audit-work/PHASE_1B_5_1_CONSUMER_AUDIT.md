# Phase 1B.5.1 — Full Consumer Audit

Every nutrition display, formatter and ranking path, with its input shape, the
normalization boundary it passes through, the availability behaviour and the
regression test that proves it.

Legend for **Proof**: *direct* = a test exercises that exact helper/behaviour;
*helper* = the component has no DOM test, but the shared helper it renders
through is covered and the component's gating is type-enforced (required prop).

---

## A. Display surfaces

### 1. Meal detail — `src/components/screens/MealDetailScreen.tsx` → `MealDetailScreen`

- **Input:** `computeNutrition(recipe, people, { includedOptionalIds })` → `NutritionWithAvailability`.
- **Boundary:** engine (explicit availability, no normalization needed).
- **Behaviour:** `proteinAvailable` / `caloriesAvailable` computed once via
  `isNutrientAvailable`; stats render `—`; meta line renders `— protein`; the
  protein sentence says protein is unknown; `RecipeStory` receives the flag.
- **Proof:** direct (helper + engine suites): "displays a numeric value when the
  data is known", "renders unavailable values as an em dash", "handles each
  nutrient independently in a partially available recipe".

### 2. Recipe story — `src/components/RecipeStory.tsx` → `RecipeStory`

- **Input:** `protein: number` + **required** `proteinAvailable: boolean` from Meal detail.
- **Boundary:** caller-supplied (no inference possible — prop is required).
- **Behaviour:** unavailable → "Protein unknown · ₹X a serving."; available →
  `Ng protein · ₹X a serving.`
- **Proof:** helper (`formatNutrient` matrix), type-enforced prop.

### 3. Recipe card — `src/components/RecipeCard.tsx` → `RecipeCard`

- **Input:** `protein: number`, optional `calories?: number`, plus **required**
  `proteinAvailable` / `caloriesAvailable`.
- **Boundary:** caller-supplied; defaults removed so omission is a type error.
- **Behaviour:** `—` for unavailable protein/kcal; genuine `0` renders `0`;
  `nutritionIncomplete` copy unchanged.
- **Proof:** helper + 4/4 call sites updated and typechecked.

### 4. Featured meal — `src/components/screens/HomeScreen.tsx` → `FeaturedMeal`

- **Input:** `protein: number` + **required** `proteinAvailable`.
- **Boundary:** caller-supplied (both call sites pass it).
- **Behaviour:** meta line renders `— protein` when unavailable.
- **Proof:** helper; type-enforced.

### 5. Home rows — `HomeScreen` alternative/near-recipe rows

- **Input:** `computeNutrition(r, people)`.
- **Boundary:** engine.
- **Behaviour:** inline `availability?.protein === "unavailable" ? "—" : "Ng"`.
- **Proof:** helper + engine suites.

### 6. Home cards — `HomeScreen` editorial grid + quick rail

- **Input:** `computeNutrition(r, 1)` per card.
- **Boundary:** engine; both flags passed.
- **Behaviour:** `—` in card stats when unavailable.
- **Proof:** helper + engine suites.

### 7. Home signature demo card — `HomeScreen`

- **Input:** `computeNutrition(DEMO_RECIPE, …)`.
- **Boundary:** engine.
- **Behaviour:** inline `—` check.
- **Proof:** helper.

### 8. Discover — `src/components/screens/DiscoverScreen.tsx` → `cardFacts()`

- **Input:** `computeNutrition(r, 1)` cached per recipe id.
- **Boundary:** engine; memo stores `proteinAvailable` / `caloriesAvailable`.
- **Behaviour:** card renders `—` per nutrient.
- **Proof:** helper + engine suites.

### 9. Kitchen — `src/components/screens/KitchenScreen.tsx`

- **Input:** `computeNutrition(rec.recipe, 1)`.
- **Boundary:** engine; flags derived from `n.availability`.
- **Behaviour:** `—` per nutrient.
- **Proof:** helper.

### 10. Cooking mode — `src/components/screens/CookingMode.tsx` → `finishCook` + `CompletionView`

- **Input:** `computeNutritionBreakdown(recipe, servings, …).perServing` (engine).
- **Boundary:** engine; converted to `number | null` before rendering.
- **Behaviour:** `— protein` / `— kcal` when unavailable; the "Partial nutrition"
  note is independent and unchanged.
- **Proof:** direct — "preserves availability through cooking completion".

### 11. Profile / history — `src/components/screens/ProfileScreen.tsx`

- **Input:** `MealHistoryEntry` (`proteinG`, `calories`) — **no availability**.
- **Boundary:** `normalizeNutrition({ protein: h.proteinG }, { origin: "history" })`.
- **Behaviour:** a recorded `0` (fallback or ambiguous) renders `—`; a positive
  value renders as an estimate. No verified claim is possible (type has no
  provenance field).
- **Proof:** direct — "never presents a history row as verified", "treats an
  unidentifiable historical zero as unavailable", "marks a coercing fallback zero
  unavailable".

### 12. Declared catalog metadata — `Recipe.nutritionPerServing`

- **Input:** authored `Nutrition` literals inside recipe data.
- **Boundary:** none — **not displayed anywhere** (grep across `src/components`,
  `src/app` returns no reader).
- **Behaviour:** documented in the type as declared metadata; any future display
  must normalise with `origin: "declared"`.
- **Proof:** "preserves a positive legacy value as an estimate",
  "marks an ambiguous zero unavailable".

---

## B. Ranking / filtering / notification consumers

### 13. `src/lib/engine/match.ts` → `matchRecipes` score

- **Input:** `computeNutrition(r, f.servings)` (engine).
- **Boundary:** `proteinScoreContribution()`.
- **Behaviour:** 0 points when unavailable; never negative, never a real 0 g credit.
- **Proof:** direct — "awards no match credit for unavailable protein".

### 14. `match.ts` → tie-break `scores.sort(… || b.protein - a.protein)`

- **Input:** `MatchScore.protein` (gated 0) + `proteinAvailability`.
- **Behaviour:** unavailable sorts last; availability travels on the score object.
- **Proof:** direct via `proteinFacade` equality assertion.

### 15. `match.ts` → `whyThis`

- **Input:** engine nutrition.
- **Boundary:** `isNutrientAvailable`.
- **Behaviour:** protein "why" lines are skipped when unavailable (no "0g protein — pair it…").
- **Proof:** helper + match suite (why-lines still produced from other facts).

### 16. `match.ts` → `recommend` (`Recommendation`)

- **Input:** engine nutrition.
- **Boundary:** `proteinFacade()`.
- **Behaviour:** `protein` (0 fail-closed) **and** `proteinAvailability` are emitted;
  no UI reads `Recommendation.protein` directly (grep).
- **Proof:** direct (facade assertions).

### 17. `src/lib/engine/search.ts` → `searchRecipes`

- **Input:** `computeNutrition(r, 1)`.
- **Boundary:** `proteinSearchCredit()`.
- **Behaviour:** "high protein" credit is 8 only when available and ≥ 15 g; unavailable earns 0.
- **Proof:** direct — "awards no search credit for unavailable protein"; search suite unchanged.

### 18. `src/lib/data/taxonomy.ts` → `orderRecipes` (`"protein"`)

- **Input:** `computeNutrition(r, 1)`.
- **Boundary:** `proteinForSort()` (exported).
- **Behaviour:** unavailable → 0 → sorts last; no advantage.
- **Proof:** direct — "gives unavailable protein no taxonomy-sort advantage".

### 19. `HomeScreen` → `editorial` ("Cook something good")

- **Input:** `computeNutrition(r, 1)`.
- **Boundary:** `nutrientForRanking(..., "protein")`.
- **Behaviour:** unavailable → 0 rank value; no advantage.
- **Proof:** helper (same function as #18) + engine suite.

### 20. `src/lib/context/attention.ts` → `recipeFactsFor` (repeat opportunity)

- **Input:** `computeNutrition(recipe, 1)`.
- **Boundary:** `nutrientForRanking`.
- **Behaviour:** unavailable protein → 0, which cannot satisfy `PROTEIN_MIN_G` (25); the
  repeat line can therefore never print "0g protein" as a protein fit.
- **Proof:** direct — "makes no misleading protein claim in notification facts".

### 21. `src/lib/notifications/opportunities.ts` → `buildFacts`

- **Input:** `recommend(...)[0]` recipe.
- **Boundary:** the same `recipeFactsFor`.
- **Behaviour:** identical gated facts; no 0 g claim.
- **Proof:** direct (same helper assertion) + notifications suite.

### 22. `src/lib/notifications/pipeline.ts` / `src/lib/auth/supabase-data.ts` (DB mapping)

- **Input:** remote rows; `Number(row.protein_g ?? 0)`.
- **Boundary:** **none at mapping** (persistence contract is numeric); the display
  boundary (#11) treats the resulting 0 as unavailable.
- **Behaviour:** a missing DB value can never render as a measured 0.
- **Proof:** direct — "marks a coercing fallback zero unavailable".

### 23. `src/lib/store` → `weeklyProgress`, `personality.ts` aggregate

- **Input:** numeric `proteinG` history rows.
- **Boundary:** none (aggregate over persisted numbers).
- **Behaviour:** coerced zeros contribute 0; the total is labelled "protein
  tracked", so it understates rather than fabricates. Documented limitation.
- **Proof:** none (aggregate is out of display-boundary scope); recorded as a
  known limitation, not claimed as covered.

---

## C. Summary

- 12 display surfaces: 11 pass through the engine or the legacy boundary; the
  twelfth (`Recipe.nutritionPerServing`) has no display consumer.
- 11 ranking/notification paths: all fail closed, with exported helpers and
  direct tests for match, search, taxonomy, and notification facts.
- 1 aggregate path (`weeklyProgress`/personality) remains a numeric roll-up and
  is documented rather than silently "fixed".
- No component can infer availability from a number: every display prop is
  required, and the two legacy entry points (history rows, declared metadata) go
  through or are barred from `normalizeNutrition`.
