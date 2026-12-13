# RUCHI — Recipe and Food Accuracy Audit

Phase A · read-only · 27 November 2026
Companion to `RUCHI_MASTER_PRODUCT_QUALITY_AUDIT.md` (architecture) and
`RUCHI_NUTRITION_AND_CALCULATION_AUDIT.md` (numbers).
Status: no recipe, ingredient, schema or source file was modified.

---

## 1. Scope and measurement

Inspected: all ten recipe modules (`src/lib/data/recipes-a.ts` … `recipes-j.ts`),
`recipes.ts` (validation index), `schemas.ts`, `ingredients.ts`, `diet.ts`,
`src/lib/engine/parse.ts`, `units.ts`, `match.ts`, `src/lib/scan/confirm.ts`,
and the recipe surfaces (`MealDetailScreen`, `CookingMode`, `RecipeCard`, `RecipeStory`).

Counts below were produced by executing the data modules, not by reading prose.

### 1.1 Catalogue facts (verified)

| Metric | Value |
|---|---|
| Recipes | 163 (validated by `recipeSchema` at import) |
| Steps | 572 |
| Steps with a non-empty `lookFor` done-cue | 572 (100%) |
| Steps with explicit `safety` note | 70 |
| Steps with `helpIds` | 425 |
| Ingredient lines | 993 |
| Optional ingredient lines | 221 |
| Distinct ingredients used | 90 of 93 catalog entries |
| Recipes with empty `substitutions` | 0 |
| Recipes carrying `teluguName` | 22 |
| Recipes with `proteinSource` | 152 (11 missing) |
| Recipes using aliases | 7 |
| Recipes using `confidenceHints` | 7 |
| Ingredient references that do not resolve | **0** |
| Catalog ingredients used by no recipe | 3 (`tofu`, `sabudana`, `moth-beans`) |

Unit mix across ingredient lines: `tsp` 510, `count` 397, `g` 297, `tbsp` 233,
`ml` 35, `clove` 12, `packet` 9, `cup` 0.

### 1.2 Field completeness against the vision's required structure

Present: id, name, description, cuisine, diet, category, timeMin, difficulty, servings,
ingredients, steps, nutritionPerServing, tags, equipment, beginnerTips, substitutions,
deliveryCompare, heroEmoji.

Absent from the type (`src/lib/types/index.ts:209`): **region**, preparation state per
ingredient, cooking equipment per step (only per recipe), doneness temperature, allergen
summary per recipe (derived at runtime), recipe-level source/provenance, verification
status, and any photography reference. `heroEmoji` is the only visual identity.

---

## 2. Findings

### RFA-01 — Two recipes are labelled with a protein source they do not contain (Medium)

**Observed.** `appam` (`recipes-g.ts`) declares `proteinSource: "dairy"` but its ingredients
are rice flour, coconut milk, sugar, baking soda, salt, oil — it is vegan; coconut milk is
not dairy. `aloo-posto` (`recipes-h.ts`) declares `proteinSource: "dairy"` with no dairy
ingredient at all (potato, poppy seeds, green chilli, mustard oil, oil, turmeric, salt).

**Why it matters.** `proteinSource` is the only structured vegetarian-protein signal in the
catalogue; wrong values mislead users filtering for paneer/dairy protein and would poison
any future "protein variety" recommendation.

**Evidence.** Ingredient lists read directly from the two modules; distribution is
chicken 21, dairy 36, egg 22, legume 41, mutton 5, paneer 18, seafood 2, soy 4, fish 3.

**Correction.** Re-derive `proteinSource` from ingredients with one deterministic function
(the same pattern `diet.ts` already uses for `validateDietClassification`), and validate it
at import time. A recipe with no qualifying source should omit the field, not guess.

**Regression test.** For every recipe, `proteinSource` must be `undefined` or justified by at
least one core ingredient whose category/tags support it; add a `validateProteinSource()`
alongside the existing diet validator.

**Status.** Verified. Not fixed.

### RFA-02 — `dosakaya` resolves to generic cucumber (Critical)

**Observed.** `src/lib/data/ingredients.ts:316`:

```ts
id: "cucumber",
aliases: ["cucumber", "keera", "kheera", "dosakaya"],
```

There is no `dosakaya` ingredient. Dosakaya (దోసకాయ, the yellow/tender melon used for
dosakaya pappu and dosakaya kura in Andhra cooking) is a different food from the salad
cucumber the catalog carries, with different culinary use, mass and nutrition.

**Why it matters.** A user typing the Telugu name receives a confident but wrong ingredient:
wrong nutrition, wrong cost, wrong substitution behaviour, and a recipe could be "matched"
because the user owns cucumbers. This is precisely the "never merge ingredients because
names look similar" constraint, already violated in shipped data.

**Evidence.** Alias line above; `resolveCanonicalTerm("dosakaya")` resolves to `cucumber`
because exact normalised alias matching has no ambiguity left to report.

**Correction (do not patch the display name).** Introduce a distinct canonical
`dosakaya` ingredient with its own nutrition, piece mass, cost and Telugu alias, remove the
alias from `cucumber`, and audit: recipe references (none currently), allergen profile
(none), substitutions, search expectations, and any persisted inventory rows keyed
`cucumber` that were created by typing `dosakaya` (unrecoverable in aggregate — document
the limitation rather than guessing).

**Regression test.** `resolveCanonicalTerm("dosakaya")` must return `dosakaya`;
`resolveCanonicalTerm("cucumber")` must not. Add a table-driven test over all Telugu aliases
asserting one-to-one mapping and no cross-category merges.

**Status.** Verified. Not fixed (read-only phase).

### RFA-03 — 37 recipes cannot be costed/nutritioned completely because count foods lack mass (High)

**Observed.** Five countable ingredients have neither `pieceMass` nor legacy `avgPieceG`:
`curry-leaves`, `brinjal`, `chaat-papdi`, `pani-puri-shells`, `drumstick`. Any recipe that
counts them yields `grams: null` and therefore an incomplete estimate.
Executed result: **37 of 163 recipes have at least one unresolved line; 39 lines total.**

**Why it matters.** The UI correctly prints "Partial estimate — <ingredients>" and `—` for
protein, so it does not lie. But one in four recipes cannot state its own protein, and the
same gap will block quantity-based inventory later.

**Correction.** Add sourced piece masses (with `source` + `confidence`) for the five
ingredients, or convert those lines to grams. Do not invent averages: `pieceMass` requires
provenance (`src/lib/types/index.ts` `PieceMass`).

**Regression test.** A catalogue-wide test asserting every `count` line resolves to grams,
and a snapshot of the expected incomplete-recipe count that must only decrease.

**Status.** Verified by execution.

### RFA-04 — Step text scaling only recognises a short list of foods (Medium)

**Observed.** `scaleStepText` (`src/lib/engine/units.ts`) rewrites quantities using:

```
(g|ml|tbsp|tsp|cup|clove|egg|onion|tomato|green chili|chili|carrot|potato|capsicum|slice)
```

A step saying "add 200 g paneer" scales (unit `g`), but "add 2 tomatoes" scales while
"add 1 drumstick" or "add 2 green chillies, slit" phrasing variants may not; more
importantly, quantities written without a recognised unit ("a fistful", "2 ladles") never
scale and there is no warning.

**Why it matters.** The product promises beginners never do portion maths. When scaling is
partial, the on-screen step can contradict the scaled ingredient list — the most confusing
possible failure in cooking mode.

**Evidence.** Regex at `units.ts` (`QTY_PATTERN`); 572 steps, all stored at the 2-serving
baseline.

**Correction.** Either (a) derive step quantities from structured ingredient references
instead of regex over prose, or (b) generate a warning when a step contains a numeral the
pattern did not rewrite. Option (a) is the durable fix and belongs with the cooking-session
work, not a quick patch.

**Regression test.** For each recipe and each serving count 1–4, every numeral in step text
must either be scaled or be on an explicit allow-list (times, temperatures, ratios, step
numbers).

**Status.** Verified in code; the per-recipe contradiction has not been rendered in a browser.

### RFA-05 — Three ingredient-resolution implementations with different rules (High)

**Observed.**

1. `src/lib/food/canonical-food.ts` — `resolveCanonicalTerm`, `resolveAgainstCatalog`
   (NFC + lowercase + whitespace collapse; exact match only).
2. `src/lib/food/identity-map.ts` — `resolveIngredientId`, `resolveAgainstCatalog`
   (a near-verbatim duplicate of the above).
3. `src/lib/engine/parse.ts` — `resolveIngredientId`, `matchToken`, `parseIngredientText`
   (strips punctuation, adds singular/plural heuristics, longest-alias-wins masking) — this
   is the one the scan confirm screen and manual entry actually use.

**Why it matters.** "Dosakai", "dosakaya ", "Dosakaya!" and "dosakayas" can resolve
differently depending on which entry point is called. The vision path and the typed path
must not disagree about identity; today they use different algorithms.

**Evidence.** 239 + 217 lines of duplicated resolver code; `scan/confirm.ts` imports the
parser, not the canonical layer.

**Correction.** One module owns identity; the canonical layer keeps the strict contract and
the parser delegates to it for the final match. Delete the duplicate rather than adding a
fourth.

**Regression test.** A shared identity fixture run through every public entry point,
asserting identical outcomes for the same input, including the four inputs above.

**Status.** Verified.

### RFA-06 — Declared `nutritionPerServing` is dead data on all 163 recipes (Medium)

**Observed.** Every recipe carries a declared snapshot; the only non-data references are the
Zod schema (`schemas.ts:105`) and the type. No UI reads it — displays call
`computeNutrition()`. Executed comparison: declared vs computed differs by >3 g protein or
>40 kcal in **0 of 163** recipes today (max drift 0 within those thresholds).

**Why it matters.** It is currently consistent, so nothing looks wrong — which is exactly why
it will silently rot the first time an ingredient's nutrition or a quantity changes. Two
sources of truth for a number a user eats by is a data-integrity liability, not a feature.

**Correction.** Either delete the field and compute on demand (cheap: results are memoised in
Discover), or turn it into an immutable test fixture with an explicit "regenerate" script and
a CI check that fails on drift.

**Regression test.** `declared == computed` for all recipes at 2 servings, with an explicit
failure message naming the recipe and nutrient.

**Status.** Verified by execution.

### RFA-07 — Regionless, inconsistent cuisine labels (High; detailed in ICA)

**Observed.** 17 distinct strings: `Indian` 63 literal (+7 via the shared `INDIAN`
constant in `recipes-j.ts` = 70 total), `South Indian` 33, `North Indian` 19,
`Indo-Chinese` 14, `Maharashtrian` 7, `Continental` 4, `Kerala` 3, `Hyderabadi` 3,
`Mangalorean` 2, and one each of Tamil Nadu, Tamil Chettinad, Kashmiri, Karnataka,
Indian street food, Gujarati, Bengali, Andhra.

The field mixes nation, zone, state, city and sub-regional style in one free-text slot, and
`Recipe` has no `region` field. See `RUCHI_INDIAN_CULINARY_AUTHENTICITY_AUDIT.md` ICA-01 for
the full representation analysis and the proposed evidence-gated taxonomy.

### RFA-08 — Ingredient catalog contains three foods no recipe uses (Low)

`tofu`, `sabudana`, `moth-beans` are purchasable/searchable but appear in no recipe, while
`brinjal`, `pumpkin`, `drumstick`, `beans-french`, `poppy-seeds` appear only in late
expansion recipes. Not a defect, but it means "you have tofu" can never produce a
recommendation — the inventory and catalogue are not co-designed.

**Correction.** Either remove unreachable ingredients from the picking UI or add recipes;
decide deliberately, and test that every catalog ingredient can appear in at least one
eligible recipe.

**Status.** Verified.

### RFA-09 — Quantity realism and culinary method: spot-check results (Mixed; requires review)

Spot-read five dishes fully (Andhra Chicken Curry, Chicken Sukka, Aloo Posto, Avial, Appam)
plus the Masala Omelette and Khaman Dhokla.

What holds up: quantities are written for two servings with explicit weights where it
matters (350 g chicken, 150 g rice flour, 200 ml coconut milk); techniques are ordered
correctly (tadka → masala → simmer for the Andhra curry; soak-grind-fry-fold for posto;
simmer-coconut-curd-finish for avial); done-cues are observational rather than timed
("oil separating", "lacy walls curl inward"); safety notes are specific to the hazard
(raw chicken, spluttering mustard).

What needs culinary review (not asserted as wrong):

- Andhra Chicken Curry uses mustard seeds and curry leaves but no curry-leaf/ingredient
  differentiation from a Tamil or Kannada preparation; the recipe's own description claims
  "Guntur-hot" heat while the chilli quantity is modest (1.5 tsp powder + 2 green chillies
  for 350 g chicken). Regional heat claims need a reviewer, not a copywriter.
- Aloo Posto uses 2 tbsp neutral oil plus optional 1 tsp mustard oil; the mustard-oil note is
  the only signal that this is a Bengali dish. Plausible, but the "optional" framing
  understates the traditional fat.
- Avial includes curd; several Kerala households use raw coconut + cumin only, others use
  curd. The variation is real — the recipe should say so rather than present one version as
  canonical.
- Appam's declared `fiber: 0` conflicts with its own rice-flour/coconut-milk ingredients'
  fibre data being absent; see NCA-05.

None of these is proof of inauthenticity. They are exactly the cases the vision says must be
"needs culinary review" rather than silently promoted.

### RFA-10 — No preparation state on ingredient lines (Medium)

`RecipeIngredient` has `qty`, `unit`, `scalable`, `optional` — no `preparation`
(`chopped`, `grated`, `soaked`, `drained`) and no `ediblePortion` flag, although the type
layer (`food/measurement-types.ts`) defines both and the resolver supports them.

**Why it matters.** "1 onion" chopped vs puréed are different masses and different cooking
behaviour; "100 g peas" fresh vs dried is a 3× difference. The measurement layer already
models this and the recipe data cannot express it.

**Correction.** Add optional `preparation` to `RecipeIngredient` and thread it to
`resolveGrams`, defaulting to `undefined` (unspecified) so existing numbers do not change.

**Status.** Verified.

---

## 3. Food-accuracy summary

| Dimension | Assessment |
|---|---|
| Structural completeness | Good: every step has a cue; every recipe validates; zero dangling references |
| Quantity realism | Reasonable and explicit in weights; spoon measures are rounded to quarters by design |
| Measurement truth | Undermined by universal spoon/cup/packet factors (NCA-01) and missing piece masses (RFA-03) |
| Ingredient identity | One live wrong merge (dosakaya), three resolver implementations |
| Culinary authenticity | Plausible, occasionally generic; no recipe carries a source or a reviewer |
| Provenance | Absent at recipe level; ingredient nutrition is hand-rounded "IFCT-style" with no citation |
| Safe claims | Diet classification is validated against ingredients; protein source is not |

**What must not be done:** filling gaps with generated recipes, invented gram weights, or a
"verified" badge. The catalogue's honesty is currently its best feature; the corrections
above exist to keep it honest as it grows.
