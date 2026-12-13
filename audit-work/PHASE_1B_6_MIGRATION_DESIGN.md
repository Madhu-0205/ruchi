# Phase 1B.6 — Migration Design

**Status:** proposed, deterministic, **not applied**. No catalog, database or file
mutation is performed by anything in this design.

---

## 1. Principles

1. **Existing ids stay canonical.** `existing id === canonical id === food id` for
   all 93 foods. No renames, no merges, no new id space.
2. **No fabricated data.** Measurement masses and nutrition values are carried
   only when the catalog already documents them.
3. **Provenance first.** Every nutrition record keeps `nutrition-v1`,
   `ruchi-legacy-catalog`, `unreviewed`. Nothing is promoted to verified.
4. **Availability is explicit per nutrient.** A missing datum is `unavailable`,
   never `0`.
5. **Unresolved stays unresolved.** Five count foods have no mass; recipes that
   count them stay partial and are reported.
6. **Deterministic.** Same catalog ⇒ same plan ⇒ same sha256 fingerprint.

## 2. Mapping produced by `buildCatalogMigration()`

For every food:

| Field | Source | Rule |
| --- | --- | --- |
| `ingredientId` / `canonicalId` | ingredient.id | identical, preserved |
| `canonicalName` | ingredient.name | preserved verbatim |
| `normalizedName` | Phase 1B.1 normalization | NFC + lowercase + whitespace collapse |
| `aliases[]` | id + declared aliases | each carries `normalized`, `kind` (canonical/alias) and any `collisions` |
| `category` | ingredient.category | preserved |
| `measurement.status` | Phase 1B.2 `resolveMeasurement(1, "piece")` | `verified` / `estimated` / `unresolved` |
| `measurement.pieceMass` | `pieceMass` or `avgPieceG` | verified keeps source; `avgPieceG` is labelled legacy/estimated; never synthesised |
| `measurement.requiredByRecipes` | recipe lines with `unit: "count"` | drives whether unresolved measurement needs review |
| `measurement.densityKnown` / `edibleFractionKnown` | measurement catalog | false today — no approved evidence |
| `nutrition.recordCount` | Phase 1B.3 legacy adapter | 4 or 5 (fibre only when present) |
| `nutrition.availability` | records present | per nutrient `estimated` / `unavailable` |
| `nutrition.status` | records | `estimated` for all 93 |
| `nutrition.sourceId` / `verification` / `versionId` | legacy adapter | `ruchi-legacy-catalog` / `unreviewed` / `nutrition-v1` |
| `validationStatus` | `validateNutritionRecord` | `valid` / `warnings` / `errors` |
| `action` | rules below | `keep` / `review` / `blocked` |
| `reasons` | derived | human-readable, deterministic order |

## 3. Action policy

```
blocked  ← invalid id, empty name, or nutrition validation errors
review   ← alias collision, OR unresolved measurement that recipes actually count
keep     ← otherwise
```

Current output: **88 keep, 5 review, 0 blocked**.

## 4. Dataset versioning

- Plan and records use `nutrition-v1` (the only version with records).
- `validateNutritionRecord` reports no errors for any food (all 93 are `valid`).
- No version transition is performed; `nutrition-v2` remains a future release.

## 5. Review queue (human evidence required before any apply)

| Food | Action | Required evidence |
| --- | --- | --- |
| `brinjal` | review | documented piece mass (or per-count edible weight) with a source |
| `chaat-papdi` | review | documented piece mass |
| `curry-leaves` | review | documented mass per sprig/handful, or a recipe change to grams |
| `drumstick` | review | documented mass per pod |
| `pani-puri-shells` | review | documented mass per shell |

Until then, their count lines remain unresolved and their 37 recipes remain
reported as partial — the existing, honest behaviour.

**Phase 1B.6.1 update:** sized evidence was added for `brinjal` (small 21 g,
large 548 g) and `drumstick` (medium 120 g); the other three had no acceptable
source. All five count lines still stay unresolved because none of the recipes
states a size. See `PHASE_1B_6_1_MEASUREMENT_EVIDENCE_REPORT.md`.

## 6. Rollback strategy

`rollbackPlan(plan)` returns:

1. **no-op** — nothing was written by this phase (`appliedWrites: 0`,
   `requiresRestore: false`).
2. **restore-snapshot** — a future apply must first capture a pre-migration
   snapshot keyed by the plan fingerprint.
3. **verify-fingerprint** — after any restore, the dry run must reproduce the
   same fingerprint.

Verification list includes the plan fingerprint and the invariant that ids and
line counts match the pre-migration snapshot.

## 7. Full mapping

See Appendix A for all 93 foods (id, name, alias count, measurement state,
count usage, piece mass, record count, version, validation, action).

## Appendix A — full mapping (93 foods)

| ID | Name | Aliases | Measurement | Count used | Piece mass | Records | Version | Validation | Action |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| atta | Wheat flour (atta) | 3 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| baking-soda | Baking soda | 5 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| banana | Banana | 2 | estimated | yes | 120 g (estimated) | 5 | nutrition-v1 | valid | keep |
| beans-french | French beans | 4 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| besan | Besan (gram flour) | 4 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| black-pepper | Black pepper | 4 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| bread | Bread | 7 | verified | yes | 28 g (verified) | 5 | nutrition-v1 | valid | keep |
| bread-crumbs | Breadcrumbs | 2 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| brinjal | Brinjal (eggplant) | 4 | unresolved | yes | — | 5 | nutrition-v1 | valid | review |
| butter | Butter | 1 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| cabbage | Cabbage | 2 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| capsicum | Capsicum | 2 | estimated | yes | 150 g (estimated) | 5 | nutrition-v1 | valid | keep |
| carrot | Carrot | 2 | estimated | yes | 80 g (estimated) | 5 | nutrition-v1 | valid | keep |
| cashew | Cashews | 3 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| cauliflower | Cauliflower | 2 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| chaat-masala | Chaat masala | 2 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| chaat-papdi | Chaat papdi | 3 | unresolved | yes | — | 4 | nutrition-v1 | valid | review |
| chana-dried | Chana (dried chickpeas) | 5 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| cheese | Cheese | 5 | verified | yes | 28 g (verified) | 4 | nutrition-v1 | valid | keep |
| chicken-breast | Chicken | 4 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| chili-powder | Chili powder | 4 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| coconut | Coconut | 3 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| coconut-milk | Coconut milk | 3 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| coconut-oil | Coconut oil | 2 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| coriander-leaves | Coriander leaves | 4 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| coriander-powder | Coriander powder | 2 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| corn-flour | Corn flour | 3 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| cream | Fresh cream | 3 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| cucumber | Cucumber | 3 | estimated | yes | 300 g (estimated) | 5 | nutrition-v1 | valid | keep |
| cumin | Cumin seeds | 2 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| curd | Curd / yogurt | 3 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| curry-leaves | Curry leaves | 4 | unresolved | yes | — | 5 | nutrition-v1 | valid | review |
| drumstick | Drumstick | 3 | unresolved | yes | — | 5 | nutrition-v1 | valid | review |
| egg | Eggs | 4 | verified | yes | 50 g (verified) | 4 | nutrition-v1 | valid | keep |
| fish | Fish | 5 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| garam-masala | Garam masala | 2 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| garlic | Garlic | 2 | estimated | yes | 3 g (estimated) | 5 | nutrition-v1 | valid | keep |
| ghee | Ghee | 2 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| ginger | Ginger | 2 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| ginger-garlic | Ginger-garlic paste | 2 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| green-chili | Green chili | 5 | estimated | yes | 5 g (estimated) | 5 | nutrition-v1 | valid | keep |
| green-chutney | Green chutney | 3 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| idli-batter | Idli / dosa batter | 4 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| kasuri-methi | Kasuri methi | 3 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| lemon | Lemon | 2 | estimated | yes | 50 g (estimated) | 5 | nutrition-v1 | valid | keep |
| maida | Maida (all-purpose flour) | 3 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| milk | Milk | 2 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| mint | Mint leaves | 3 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| moong-dal | Moong dal | 4 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| moth-beans | Matki (moth beans) | 4 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| mushroom | Mushroom | 3 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| mustard-oil | Mustard oil | 3 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| mustard-seeds | Mustard seeds | 4 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| mutton | Mutton | 4 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| noodles | Instant noodles | 15 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| nylon-sev | Nylon sev | 4 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| oats | Oats | 2 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| oil | Oil | 3 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| okra | Okra (bhindi) | 4 | estimated | no | 12 g (estimated) | 5 | nutrition-v1 | valid | keep |
| onion | Onion | 3 | estimated | yes | 120 g (estimated) | 5 | nutrition-v1 | valid | keep |
| paneer | Paneer | 2 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| pani-puri-shells | Pani puri shells | 5 | unresolved | yes | — | 4 | nutrition-v1 | valid | review |
| peanut | Peanuts | 4 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| peas | Green peas | 3 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| poha | Poha (flattened rice) | 3 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| poppy-seeds | Poppy seeds (posto) | 4 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| potato | Potato | 2 | estimated | yes | 130 g (estimated) | 5 | nutrition-v1 | valid | keep |
| prawn | Prawns | 4 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| puffed-rice | Puffed rice | 4 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| pumpkin | Pumpkin | 3 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| rajma | Rajma (kidney beans) | 2 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| rava | Rava (sooji) | 4 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| rice | Rice | 3 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| rice-flour | Rice flour | 3 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| sabudana | Sabudana (sago) | 3 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| salt | Salt | 1 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| sambar-powder | Sambar powder | 3 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| soy-sauce | Soy sauce | 2 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| soya-chunks | Soya chunks | 3 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| spinach | Spinach | 2 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| spring-onion | Spring onion | 4 | verified | yes | 15 g (verified) | 5 | nutrition-v1 | valid | keep |
| sugar | Sugar | 2 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| sweet-corn | Sweet corn | 3 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| tamarind | Tamarind paste | 3 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| tamarind-chutney | Tamarind-dates chutney | 4 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| tea | Tea powder | 3 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| tofu | Tofu | 1 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| tomato | Tomato | 2 | estimated | yes | 100 g (estimated) | 5 | nutrition-v1 | valid | keep |
| toor-dal | Toor dal | 4 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| turmeric | Turmeric | 2 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| urad-dal | Urad dal | 4 | unresolved | no | — | 5 | nutrition-v1 | valid | keep |
| vinegar | Vinegar | 1 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
| water | Water | 1 | unresolved | no | — | 4 | nutrition-v1 | valid | keep |
