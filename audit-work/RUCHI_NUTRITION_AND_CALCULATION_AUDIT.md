# RUCHI — Nutrition and Calculation Audit

Phase A · read-only · 27 November 2026
Companion to `RUCHI_RECIPE_AND_FOOD_ACCURACY_AUDIT.md`.
All numbers below were produced by executing the data and engine modules.

---

## 1. The architecture as built

There are three nutrition layers in the repository, only one of which reaches the user.

**Layer 1 — live calculator (in production).**
`src/lib/engine/nutrition.ts` sums five nutrients per recipe from
`Ingredient.nutritionPer100`, converting quantities to grams through
`src/lib/engine/units.ts` (`resolveGrams`). Output is a `NutritionWithAvailability`
carrying a per-nutrient `known | estimated | unavailable` state. Unresolved lines are
returned in `unresolved[]` and force `complete: false`.

**Layer 2 — provenance/trace layer (built, not wired).**
`src/lib/food/nutrition-types.ts` defines 15 nutrients, explicit `NutritionAmount`
(where `unknown`/`not_applicable` carry `value: null`), bases (`per_100_g`,
`per_100_ml`, `per_serving`), sources and versions. `nutrition-integration.ts` can trace
every engine line to a record (`traceRecipeNutrition`) and cross-check the derived total,
but `traceRecipeNutrition` has **no production caller** (only tests).

**Layer 3 — authoritative measurement resolver (built, not wired).**
`src/lib/food/measurement-resolver.ts` refuses volume→mass without an ingredient density,
refuses household cups without an explicit capacity, refuses pieces without a sourced piece
mass, and returns `unresolved` rather than guessing. Its header states plainly that the
engine still uses `resolveGrams`; `DEFAULT_MEASUREMENT_CATALOG` has **empty densities,
empty edible portions and no household capacities**.

So the shipped numbers come from the one layer that the newer, stricter layers were written
to replace. That is the central nutrition fact of this audit.

---

## 2. Findings

### NCA-01 — Universal spoon/cup/packet factors (High)

**Observed.** `resolveGrams` (`src/lib/engine/units.ts`) applies, for every ingredient:

```ts
if (ri.unit === "tbsp") return { grams: qty * 15, source: "1 tbsp = 15 g" };
if (ri.unit === "tsp")  return { grams: qty * 5,  source: "1 tsp = 5 g" };
if (ri.unit === "cup")  return { grams: qty * 200, source: "1 cup = 200 g (catalog assumption)" };
if (ri.unit === "packet") return { grams: qty * 100, source: "1 packet = 100 g (catalog assumption)" };
```

These are vessel volumes being used as food masses. A tablespoon is 15 ml for everything;
the catalog then treats 15 ml as 15 g regardless of whether the ingredient is oil
(≈0.92 g/ml), ghee, ground spice, besan or curd. A teaspoon of a ground spice weighs
materially less than 5 g; a teaspoon of salt weighs more.

**Scale of exposure (executed):** 510 `tsp` lines + 233 `tbsp` lines + 9 `packet` lines =
752 of 993 ingredient lines (76%) pass through a fixed factor; `cup` is declared but unused.

**Why it matters.** It is the difference between "this dish has 14 g fat" and "this dish has
18 g fat" for a two-tablespoon tadka — on a product whose promise is nutritional trust. It
also contradicts the project's own Phase 1B.2 rule ("millilitres are not grams"), which the
newer resolver implements and the live engine does not.

**Evidence.** The code above; `unit-conversion.ts` deliberately defines `ML_PER_TSP = 5` as a
*vessel* definition and documents that a density is still required.

**Correction.** Route `resolveGrams` through `resolveMeasurement` with a small,
source-cited density table (oils, ghee, water, milk, curd, flours, ground spices, salt,
sugar, rice, dals). Where no density exists, keep the current factor but label the line
`estimated` and let the recipe show a partial estimate rather than a confident number.
Do not invent densities.

**Regression test.** Per ingredient+unit resolution table with an expected outcome
(`resolved` / `estimated` / `unresolved`); a snapshot test that no `tbsp`/`tsp` line is ever
reported as `verified` without a density record.

**Status.** Verified. Not fixed.

### NCA-02 — Five nutrients are computed; eleven defined nutrients have no data (High)

**Observed.** The UI and engine handle calories, protein, carbs, fat, fibre. The nutrient
registry additionally defines sugars, saturated fat, sodium, calcium, iron, potassium,
vitamins A/C/D/B12 — with no values anywhere in the catalogue and no engine path.

**Why it matters.** Sodium is the single most relevant number for Indian home cooking
(pickles, papad, salt, baking soda) and the vision explicitly lists sodium and saturated fat.
`nutrition-types.ts` even documents "salt is never stored as sodium" and provides
`sodiumMgToSaltG` — the model exists, the data does not.

**Correction.** Treat these as `unavailable` everywhere (never `0`) until sourced. Add
sodium at ingredient level with an explicit salt→sodium mapping only where the ingredient is
salt itself; do not estimate sodium from "salt to taste".

**Regression test.** A nutrient-coverage report test asserting every declared nutrient is
either populated for an ingredient or explicitly absent, and that no surface renders `0`
for an absent nutrient.

**Status.** Verified.

### NCA-03 — Fibre data exists for 58 of 93 ingredients; availability is correct but thin (Medium)

**Observed.** 58 ingredient records carry `fiber`; 35 do not. The engine only adds fibre
when a line has the datum and marks fibre `unavailable` otherwise, which is correct. Two
recipes currently report fibre unavailable; many more under-report because only some lines
contribute.

**Why it matters.** A fibre number that silently sums a subset of ingredients is worse than
no number, because the UI presents it as the dish's fibre. Availability is per-nutrient, but
there is no "partial fibre" state: it is `estimated` even when half the dish is missing.

**Correction.** Add a coverage ratio for fibre (contributing lines ÷ resolved lines) and
either show a range or label it partial. Fill the 35 missing values from a cited source.

**Status.** Verified.

### NCA-04 — The entire catalogue is `estimated` + `unreviewed`, with one generic source (High)

**Observed.** `nutrition-provenance.ts` builds records from the catalog under
`LEGACY_CATALOG_SOURCE`, every amount `status: "estimated"`, every record
`verification: "unreviewed"`. `ingredients.ts` describes its values as "IFCT-style rounded
values" with no dataset name, year, table or URL. Only four `pieceMass` entries carry a real
citation (e.g. USDA large egg).

**Why it matters.** The product cannot currently claim *any* verified nutrition, and the
provenance machinery that would let it does not have data to carry. "IFCT-style" is not a
source.

**Correction.** Adopt one citable dataset (e.g. IFCT 2017 tables) with edition and page/row
references; record `sourceId`, `datasetVersion`, `verification` per ingredient nutrient.
This is data work, not a code rewrite; the record model already exists.

**Status.** Verified. Do not substitute generated values.

### NCA-05 — Declared snapshots can assert a real zero where the engine has no data (Medium)

**Observed.** `appam` declares `fiber: 0`. Its ingredients (rice flour, coconut milk) have no
fibre datum, so the engine reports fibre `unavailable`. The declared object is unused by the
UI, so nothing is shown wrongly today — but the two models disagree about whether zero is
known.

**Correction.** Remove declared snapshots (RFA-06), or normalise them through
`normalizeNutrition(..., { genuineZero: [...] })` so a declared `0` is only trusted when
provenance says it is real.

**Status.** Verified by execution.

### NCA-06 — Serving scaling is deterministic but seasoning deliberately diverges (Medium; product decision)

**Observed.** `servingFactor` scales scalable lines linearly; non-scalable lines scale down
below two servings and are **capped at 1.5×** above two. `scaledQuantity` snaps spoons to
quarters, and nutrition/cost use the snapped number — an excellent consistency choice.

**Consequence.** Per-serving nutrition is not batch-invariant: at four servings the dish has
less salt/spice per portion than at two. That is a legitimate kitchen rule, but it means
"per serving" changes with batch size, and no UI copy explains it.

**Correction.** Keep the rule; state it where servings change ("seasoning scales to 1.5× for
larger batches") or move seasoning out of the nutrition total. Requires a product decision,
not a silent change.

**Status.** Verified in code (`units.ts`), not verified on screen.

### NCA-07 — Cost is a single metro price per 100 g with no date or source (Medium)

**Observed.** All 93 ingredients carry `costPer100`; the UI labels cost "Est." and the
delivery comparison as an estimate. There is no price date, city, or source, and no
seasonality.

**Why it matters.** Budget is one of the product's four pillars and one of the promised
recommendation groups. A stale ₹/100 g can make a "budget" shelf wrong without looking wrong.

**Correction.** Add `priceAsOf` and `priceSource`/metro to the catalog, surface the date, and
gate any "budget-friendly" claim on freshness.

**Status.** Verified.

### NCA-08 — Raw and cooked states are not distinguished in data (Medium)

**Observed.** `PreparationState` exists in `measurement-types.ts` and is supported by the
resolver, but no `Ingredient` or `RecipeIngredient` can express it. Nutrition is per 100 g of
whatever the catalog value represents (unspecified), applied to raw recipe quantities.

**Why it matters.** Dal, rice, poha and sabudana change mass on soaking/cooking; a 100 g dry
toor dal is not 100 g cooked dal. Because quantities are written in the dry/raw state this is
currently *consistent*, but nothing in the data records that assumption, so any future
"cooked weight" feature will silently double-count.

**Correction.** Record the basis (`raw` default) on the catalog record and display it; do not
convert until sourced water-uptake factors exist.

**Status.** Verified.

### NCA-09 — Nutrition display honesty is good and must be preserved (strength)

`MealDetailScreen` renders `—` for unavailable protein/calories, prints
"Partial estimate — <ingredient names>", and `RecipeCard` requires `proteinAvailable` /
`caloriesAvailable` props rather than inferring from a number. `formatNutrient` returns `—`
for anything not explicitly available. No change recommended.

---

## 3. Required regression matrix

| Path | Assertion |
|---|---|
| Unit resolution | Every `count` line resolves or is explicitly reported unresolved |
| Spoon/cup/packet | No `verified` claim without a density/gram record |
| Serving 1–4 | Displayed quantity == quantity used for nutrition and cost |
| Optional selection | Excluded optional lines contribute nothing to nutrition or cost |
| Substitution | Swapped ingredient's nutrition replaces the original exactly once |
| Legacy boundary | A legacy `0` never displays as data; `genuineZero` respected |
| Availability | No surface renders `0` for `unavailable` |
| Declared vs computed | Zero drift, or the field does not exist |
| Trace layer | Derived per-serving matches engine within rounding for fully-sourced recipes |

Current suite already covers much of this (93 test files, 1406 passing tests, including
`nutrition-availability`, `nutrition-legacy-boundary`, `nutrition-reference`,
`phase1a-nutrition`, `measurement-*`, `unit-conversion`). The missing assertions are the
spoon-factor honesty test, the spray of `allergyStatus` across callers, and a
catalogue-wide incomplete-count snapshot.

---

## 4. Verdict

The *model* for trustworthy nutrition is unusually good and mostly unconnected. The *numbers*
are consistent, honest about missingness, and structurally wrong wherever a spoon is treated
as 15 grams of anything. Fixing NCA-01 and NCA-04 would convert RUCHI's nutrition from
"carefully labelled estimate" to "defensible" without touching a single recipe.
