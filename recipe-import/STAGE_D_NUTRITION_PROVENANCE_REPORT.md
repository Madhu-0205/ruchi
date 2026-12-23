# RUCHI — Stage D Nutrition Provenance Report

Date: 2026-12-22
Status: **PASS for new recipe nutrition calculations; underlying values are rounded estimates**

## 1. Method

- All 37 imported recipes use the existing deterministic engine (`src/lib/engine/nutrition.ts`) with gram/millilitre quantities; no AI-generated recipe-level macros were used.
- Each new ingredient stores a source/basis string; values are per 100 g in the stated state (dry/raw/cooked) using USDA FoodData Central public-domain records where available, and documented IFCT/label-style estimates where a composite or regional record is not directly available.
- Values are rounded to whole numbers for kcal/protein/carbs/fat and one decimal for fiber. They are estimates for recipe guidance, not lab analyses.
- No IFCT data is claimed as directly redistributed beyond established usage; composite/spice values are labelled as label/estimate bases.
- Existing 95 ingredients and existing 173 recipe declarations were not overwritten.

## 2. Availability and confidence

| Classification | New recipes | Notes |
|---|---|---|
| Complete calculations | 37 | Every ingredient line resolved to grams/ml/count; `complete: true` |
| Estimated calculations | 37 | Engine confidence `calculated`; inputs themselves are rounded estimates from USDA/label/IFCT-style bases |
| Partial calculations | 0 | No unresolved lines |
| Unavailable calculations | 0 | No unavailable composition used |

Engine test confirms every recipe has `recipesNutritionComplete = 210` after integration. Existing `dosakaya` remains unavailable at ingredient level and is not used by new recipes.

## 3. Default variants and exclusions

- `choco-nut-energy-balls`: cashew-free explicit default uses almonds + pistachios + peanut butter; no walnuts. Contains peanut and tree nut.
- `no-maida-no-yeast-bread`: dairy curd + dairy milk; no almond milk.
- `instant-badam-milk`: dairy milk default; almond milk is not mixed in.
- `high-fiber-oats-chilla` / `malai-chole`: no optional amla variant added.
- `instant-amla-candy`: jaggery only; no honey.
- `corn-cheese-tikki`: paneer default; no separate cheese record.
- Mutually exclusive alternatives are not combined into a single nutrition total.

## 4. New recipe nutrition table (per serving at recipe baseline)

| Recipe | Role | Baseline servings | kcal | Protein g | Carbs g | Fat g | Fiber g | Est. cost ₹ | Tags |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| `ragda-chaat` | snack | 2 | 379 | 18 | 70 | 4 | 17.8 | 20 | healthy, budget |
| `whole-green-moong-dhokla` | breakfast | 4 | 185 | 11 | 27 | 4 | 7 | 10 | healthy, budget |
| `paneer-sprouts-sandwich` | breakfast | 2 | 394 | 23 | 33 | 19 | 5.1 | 47 | healthy, quick, high-protein |
| `paneer-bhurji-rice-raita` | complete | 2 | 637 | 29 | 62 | 30 | 3.7 | 64 | healthy, high-protein |
| `quick-homemade-kimchi` | side | 8 | 31 | 1 | 7 | 0 | 1.9 | 11 | healthy, budget |
| `no-maida-no-yeast-bread` | breakfast | 8 | 201 | 7 | 32 | 6 | 4.7 | 7 | healthy, budget |
| `choco-nut-energy-balls` | snack | 8 | 163 | 5 | 23 | 8 | 4.2 | 23 | healthy, quick, budget |
| `instant-amla-candy` | snack | 8 | 86 | 0 | 22 | 0 | 1.4 | 12 | healthy, budget |
| `vrat-sabudana-khichdi` | breakfast | 2 | 385 | 5 | 62 | 14 | 2.9 | 18 | healthy, budget |
| `high-fiber-oats-chilla` | breakfast | 2 | 310 | 12 | 46 | 9 | 8.4 | 16 | healthy, budget |
| `malai-chole` | complete | 4 | 300 | 11 | 40 | 12 | 11 | 17 | healthy, budget |
| `amritsari-paneer-bhurji` | breakfast | 2 | 458 | 26 | 21 | 30 | 3.7 | 52 | healthy, high-protein |
| `aloo-tikka-masala` | complete | 4 | 192 | 4 | 32 | 6 | 5.1 | 12 | healthy, budget |
| `instant-sambhar-premix` | premix | 10 | 91 | 5 | 15 | 2 | 5.2 | 6 | healthy, budget |
| `maharashtrian-masala-khichdi` | complete | 2 | 432 | 16 | 79 | 7 | 11.5 | 23 | healthy, budget |
| `layered-matar-kachori` | snack | 4 | 396 | 9 | 45 | 21 | 8.8 | 11 | comfort, budget |
| `shahi-tukda-rolls` | dessert | 4 | 327 | 12 | 33 | 17 | 1.3 | 29 | comfort, budget |
| `crispy-corn-chaat` | snack | 2 | 219 | 7 | 36 | 7 | 5 | 13 | healthy, quick, budget |
| `masala-peanuts` | snack | 6 | 130 | 5 | 7 | 10 | 2 | 3 | healthy, quick, budget |
| `paneer-stuffed-moong-dal-chilla` | breakfast | 2 | 430 | 25 | 46 | 17 | 11.2 | 34 | healthy, high-protein, budget |
| `poha-cutlets` | snack | 4 | 188 | 4 | 34 | 5 | 2.5 | 7 | healthy, budget |
| `besan-toast` | breakfast | 2 | 229 | 11 | 31 | 7 | 5 | 9 | healthy, quick, budget |
| `ragi-vegetable-dosa` | breakfast | 2 | 303 | 6 | 55 | 7 | 7.2 | 15 | healthy, budget |
| `sprouted-kala-chana-chaat` | snack | 2 | 204 | 9 | 32 | 5 | 8.8 | 23 | healthy, quick, budget |
| `bharli-vangi` | complete | 4 | 223 | 5 | 23 | 15 | 8.6 | 20 | comfort, budget |
| `sprouted-matki-usal` | snack | 2 | 249 | 11 | 34 | 8 | 10 | 26 | healthy, budget |
| `soya-chunk-pulao` | complete | 2 | 489 | 24 | 83 | 8 | 9.3 | 19 | healthy, high-protein, budget |
| `dahi-tadka` | side | 4 | 73 | 3 | 5 | 5 | 0.4 | 9 | healthy, quick, budget |
| `maharashtrian-thecha` | condiment | 8 | 49 | 2 | 3 | 4 | 0.7 | 3 | spicy, quick, budget |
| `raw-mango-mint-chutney` | condiment | 8 | 21 | 0 | 5 | 0 | 0.8 | 3 | healthy, quick, budget |
| `flaxseed-garlic-chutney` | condiment | 8 | 65 | 2 | 5 | 5 | 2.7 | 5 | healthy, quick, budget |
| `poha-chivda` | snack | 6 | 142 | 4 | 21 | 5 | 1.6 | 4 | healthy, quick, budget |
| `corn-cheese-tikki` | snack | 4 | 217 | 8 | 26 | 10 | 2.8 | 18 | healthy, budget |
| `masala-makhana` | snack | 4 | 109 | 3 | 20 | 2 | 3.8 | 23 | healthy, quick, budget |
| `banana-oat-pancakes` | breakfast | 2 | 376 | 10 | 65 | 10 | 8.6 | 21 | healthy, quick, budget |
| `dates-dry-fruit-barfi` | dessert | 8 | 158 | 3 | 22 | 8 | 3.8 | 23 | healthy, quick, budget |
| `badam-milk` | beverage | 2 | 325 | 13 | 27 | 21 | 3.3 | 37 | healthy |

## 5. High-protein classification

  - 5 new recipes meet the existing formal `high-protein` tag threshold (calculated protein ≥20 g per serving): `paneer-sprouts-sandwich` (23 g), `amritsari-paneer-bhurji` (26 g), `paneer-stuffed-moong-dal-chilla` (25 g), `paneer-bhurji-rice-raita` (29 g), `soya-chunk-pulao` (24 g); all values come from complete protein calculations.
- The 15 g internal discovery criterion was not applied as an automatic formal claim; no dessert, condiment or snack was promoted to a complete meal by protein content.
- `ragda-chaat` (18 g) and `maharashtrian-masala-khichdi` (16 g) are not tagged `high-protein` under the existing formal ≥20 g rule; their actual protein values are still displayed.

## 6. Deferred and not changed

- Sugar, saturated fat and sodium schema expansion deferred (D-18).
- No calorie filter added.
- No existing ingredient nutrition overwritten.
- No unsupported health claims: no zero-sugar, oil-free, probiotic or digestion claims in new recipes.
