# RUCHI — Nutrition and Data Trust Audit (Phase A)

**Date:** 2026-11-12
**Scope:** the nutrition engine, measurement chain, provenance and every surface that shows
a number. Read-only; no data changed.

---

## 1. The chain, end to end

```
recipe line (qty, unit, optional)
   → resolveGrams()                       src/lib/engine/units.ts
   → ingredient.nutritionPer100           src/lib/data/ingredients.ts
   → computeNutrition(recipe, servings)   src/lib/engine/nutrition.ts
   → NutritionWithAvailability            (per-nutrient known | estimated | unavailable)
   → normalizeNutrition() at UI boundary  src/lib/engine/nutrition.ts:212
   → isNutrientAvailable / formatNutrient (— when unavailable)
```

Phase 1B.2's richer resolver (piece masses with provenance, densities, edible portions) is
**not** wired into `resolveGrams`; the engine still uses legacy `pieceMass`/`avgPieceG`.
That is deliberate and documented, but it means the newer evidence cannot influence
nutrition until an integration phase.

## 2. Provenance status

| Layer | Status |
| --- | --- |
| Nutrient records | 93 foods, **all `estimated`**, source `ruchi-legacy-catalog`, version `nutrition-v1`, verification `unreviewed` |
| Verified nutrient records | **0** |
| Verified piece masses | 4 (egg 50 g, spring onion 15 g, bread 28 g, cheese 28 g) |
| Estimated piece masses | 11 (legacy `avgPieceG`, labelled estimated) |
| Unresolved count foods | 78, of which **5 are used by recipes** |
| Densities / edible portions | none approved |

No number in the UI is sourced from a verified composition table. The app says so
("Nutrition is an estimate, not a lab report") — honest, but the ceiling for trust is low.

## 3. Availability integrity — verified good

- Per-nutrient availability is explicit; `isNutrientAvailable(undefined, x)` returns
  `false` (Phase 1B.5.1), so a legacy object cannot smuggle a `0`.
- 58 foods carry a fibre datum; 35 carry none and render `—`, never `0`.
- 37 recipes expose `complete === false` with the unresolved ingredient names
  (`MealDetailScreen.tsx:~235`), and cards show "Partial estimate — some countable
  ingredients need a weight" ([B] seen on Chicken Chettinad and Andhra Chicken Curry).
- `nutritionPerServing` (declared catalog metadata) is never rendered anywhere in
  `src/**/*.tsx` — verified by grep. All displayed values come from `computeNutrition`.

## 4. Consistency across surfaces

| Surface | Value source | Consistent? |
| --- | --- | --- |
| Recipe card (Home/Discover/Kitchen) | `computeNutrition(r, 1)` | yes |
| Featured meal | `computeNutrition(r, people)` | yes (per-serving is scale-invariant) |
| Recipe detail band | `computeNutrition(r, servings)` | yes |
| Cooking mode | `computeNutritionBreakdown(...).perServing` | yes |
| Completion | `computeCookedMealTotals(...)` (batch) | yes — batch totals, labelled as such in history |
| History entries | batch protein/calories/cost | yes, but shows batch as a meal record |

**Finding DAT-01 (Medium):** history stores batch totals (`proteinG`, `calories` from
`computeCookedMealTotals`) while every other surface speaks per-serving. A 4-serving cook
appears as a 4× meal in Profile/history. Evidence: `CookingMode.tsx:268-277`,
`MealHistoryEntry` (`types/index.ts:352-362`).
Fix: store `servings` (already present) and render per-serving with a batch secondary line.
Acceptance: a 4-serving cook shows per-serving values and "4 servings cooked".

## 5. Nutrient coverage gaps

`Nutrition` carries calories, protein, carbs, fat, optional fibre. Missing from the model:
saturated fat, sugar, sodium, cholesterol, micronutrients. §5D lists the first three.

**Finding DAT-02 (Medium):** cannot display a complete nutrition panel; "healthy" signals
rest on four macros. Fix: extend nutrient ids + records with provenance; render `—` until
sourced; do not derive saturated fat from total fat.

## 6. Measurement gaps that cap trust

Five count foods remain unresolved (`brinjal`, `chaat-papdi`, `curry-leaves`, `drumstick`,
`pani-puri-shells`). Phase 1B.6.1 accepted size-specific evidence for brinjal (21 g small,
548 g large) and drumstick (120 g medium) but **no recipe states a size**, so 37 recipes
stay partial. This is correct behaviour, not a bug: the alternative is inventing a mass.

Impact: 37/163 recipes (23 %) show partial nutrition. `avial` is the worst case — three
unresolved lines in one dish.

## 7. Cost model

- `costPer100` is a static per-ingredient figure, no date, region or source
  (`ingredients.ts`).
- `computeCostPerServing` scales linearly; waste/edible loss is not modelled.
- `deliveryCompare.cost` is hand-authored per recipe.

**Finding DAT-03 (Medium):** "₹78 per serving" and "you saved ₹X" are presented as
confident currency while resting on undated static prices. §9 forbids unsupported
precision. Fix: add `priceAsOf`, a region label and an "estimate" qualifier at the point of
display; never present savings as exact. Acceptance: every ₹ figure carries "est." and a
date/source in the detail.

## 8. Recommendation tags vs data

- All `high-protein` recipes have ≥ 15 g protein/serving (checked).
- No recipe exceeds 1 300 kcal/serving or falls below 60.
- Diet classification is internally consistent (no veg recipe with a meat/egg id).
- **But** Home's editorial rows bypass the diet gate entirely (see EX-03).

## 9. Data trust verdict

| Area | Verdict |
| --- | --- |
| No zero-substitution | **PASS** |
| No invented conversions | **PASS** |
| Provenance labelling | **PASS** (all estimated, stated) |
| Cross-surface consistency | **PASS with one batch/per-serving exception** |
| Verified nutrition | **NOT MET** (0 verified records) |
| Panel completeness | **NOT MET** (no sat fat/sugar/sodium) |
| Price provenance | **NOT MET** (static, undated) |
