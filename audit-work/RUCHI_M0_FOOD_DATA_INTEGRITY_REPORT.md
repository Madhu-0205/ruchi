# RUCHI — M0 Food-Data Integrity Report

Covers the `dosakaya` identity defect, the removal of universal volume→mass conversion, the
identity consolidation, and the nutrition consequences.

---

## 1. Dosakaya

### 1.1 Defect

`dosakaya` (దోసకాయ, yellow cucumber) was listed as an alias of the generic `cucumber` record. Every
consumer — search, scanning, recipe matching, nutrition, cost, pantry — therefore treated a
distinct Indian vegetable as cucumber, with cucumber's 15 kcal/100 g, 300 g piece mass and price.

### 1.2 Correction

New catalog record (no duplicated or renamed existing food):

```ts
{
  id: "dosakaya",
  name: "Dosakaya (yellow cucumber)",
  aliases: ["dosakaya", "dosakai", "దోసకాయ", "yellow cucumber"],
  category: "vegetable",
  nutritionPer100: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, // placeholders, flagged
  costPer100: 0,
  tags: [],
  dataStatus: "unavailable", // no composition, piece mass or density invented
}
```

`cucumber` now carries only genuine cucumber names: `cucumber`, `keera`, `kheera`.
No nutrition, measurement, cost or edible-portion value was invented for dosakaya.

### 1.3 Recipe and reference impact

- No recipe in the dataset references `dosakaya` (verified by grep); no recipe line had to change.
- One recipe (`recipes-d.ts`) references `cucumber`; that line and its nutrition are unaffected.
- Catalog alias collision check over every id + alias: **zero collisions** (previously `dosakaya`
  collided with `cucumber`).

### 1.4 Persisted-record compatibility (migration design only — NOT executed)

- Canonical ids are unchanged: `cucumber` is still `cucumber`.
- No persisted id is silently reinterpreted. A stored pantry item with `ingredientId: "cucumber"`
  stays cucumber.
- **Historical data risk:** a user who scanned dosakaya before M0 may have a persisted record that
  says `cucumber`. That cannot be inferred retroactively and must not be auto-rewritten. Safe path:
  leave historical rows untouched; surface them for user confirmation during the next pantry edit
  (a UI prompt, not a data migration).
- If a future migration is authorized: identify rows where `ingredientId = 'cucumber'` and the
  source text/scan payload contains `dosakaya`/`dosakai`/`దోసకాయ`; present them to the user for
  confirmation; on confirmation write `dosakaya`; rollback = restore the previous id snapshot. No
  nutrition or measurement values would be created by that migration.

---

## 2. Measurement conversion (M0-C)

### 2.1 Removed

`resolveGrams` previously applied universal, food-independent factors:

| Unit | Old factor | Status |
|---|---|---|
| tsp | 5 g | removed |
| tbsp | 15 g | removed |
| cup | 200 g | removed |
| packet | 100 g | removed |
| clove | `pieceMass ?? avgPieceG ?? 3` g | removed (the `?? 3` fallback especially) |
| ml | treated 1 ml = 1 g | removed |

### 2.2 Now

`resolveGrams(ri, servings, ingredient, explicitGrams?)` maps the recipe unit to a
`Measurement` request and delegates to `resolveMeasurement` (`src/lib/food/measurement-resolver.ts`):

- **Mass→mass** exact (g, and the resolver's mg/kg/l support).
- **Volume→volume** exact (1 tsp = 5 ml, 1 tbsp = 15 ml, 1 ml = 1 ml).
- **Volume→mass** only with a catalogued density, with source and confidence in the result.
- **cup / katori / glass** unresolved without an explicit capacity (none catalogued).
- **piece / clove / packet** unresolved without a catalogued piece mass for that unit.
- **Anything else** unresolved with a human-readable reason; never 1 g, 5 g, 15 g, 100 g or 200 g.
- `explicitGrams` (user-entered weight) still overrides everything and must be > 0.

### 2.3 Densities in the catalog

Exactly one: `water`, `1 g/ml`, source "SI definition: 1 ml water = 1 g", confidence `verified`.
This is a definition, not a food measurement. No spice, oil, flour, dairy or vegetable density was
invented. `createMeasurementCatalog` now carries `Ingredient.density` into the resolver, so a
future sourced density automatically applies to display, nutrition, cost and any caller.

### 2.4 Piece masses

Unchanged: existing `pieceMass` (with provenance) and legacy `avgPieceG` (carried as `estimated`),
plus the sourced size-specific evidence in `measurement-evidence.ts`. Size-specific evidence still
never answers an unspecified `count` line.

---

## 3. Identity consolidation (M0-D)

- `src/lib/food/canonical-food.ts` is the sole implementation: exact normalized matching over ids
  and aliases, with `resolved` / `ambiguous` / `not_found` / `invalid_input` outcomes and no fuzzy
  or stemming step.
- `src/lib/food/identity-map.ts` is now 22 lines of re-exports (it previously held a second,
  divergent resolver).
- `src/lib/engine/parse.ts` no longer normalizes or decides identity itself: it tokenises free text,
  calls `resolveCanonicalTerm` per token, tolerates deterministic English plurals only, and returns
  nothing for an ambiguous or unknown token.
- The shared normalizer is NFC + lowercase + punctuation-as-separator, and preserves
  **letter, digit and combining-mark** characters of any script. (The first cut used `\p{L}\p{N}`
  and silently stripped Telugu vowel signs — caught by `canonical-food.test.ts` and fixed to
  `[^\p{L}\p{N}\p{M}]`.)
- Telugu support is honest: only sourced Telugu-script aliases exist (`పన్నీర్` paneer,
  `దోసకాయ` dosakaya). Romanised variants (`karivepaku`, `karivepaaku`, `pachimirchi`,
  `pachi mirchi`) were added where the regional name was verified; no script form was invented.

---

## 4. Nutrition impact (M0-E)

- `dataStatus: "unavailable"` is honoured in `computeNutritionBreakdown`, `resolveRecipeLines` and
  `computeCostBreakdown`: the line is reported unresolved with a reason and contributes nothing.
- `recordsFromLegacyIngredient` returns **no records** for such a food, so its placeholder zeros
  can never become "estimated 0 kcal" provenance.
- Nutrition provenance, per-nutrient availability, confidence and serving math are otherwise
  untouched; no constants replaced the architecture.

### 4.1 Measured consequence on the real dataset

`buildCatalogMigration()` summary after M0:

| Metric | Value |
|---|---|
| ingredients | 94 |
| recipes | 163 |
| recipes with unresolved lines | **162** |
| recipes nutrition-complete | **1** |
| nutrition unavailable (no composition data) | 1 (`dosakaya`) |
| measurement requests unresolved (required by recipes) | 5 (the count foods) |

Before M0 the same report showed 37 recipes with unresolved lines and 126 complete — the
difference is entirely the removal of the invented spoon/cup/packet weights. This is the honest
consequence of having no density evidence, and it is the top dependency of the next phase.

### 4.2 Declared recipe nutrition

Author-declared `nutritionPerServing` values were produced under the old assumptions and can no
longer be reproduced for recipes with volume lines. They are not read by any UI code (verified by
grep — only the type and data files reference the field), so no user sees false completeness; the
dataset test now asserts engine parity only where every line resolves, and asserts that the other
recipes report unresolved lines.
