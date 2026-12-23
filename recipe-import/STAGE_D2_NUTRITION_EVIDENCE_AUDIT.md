# RUCHI — Stage D.2 Nutrition Evidence Audit

Date: 2026-12-23
Status: **PASS for numerical completeness and measurement resolution; FAIL for independently verified nutritional accuracy.** All 37 imported recipes calculate without error, but 0/105 imported ingredient records carry a verified `dataStatus`; legacy values remain untraceable and no legacy values were overwritten.

## 1. Scope and method

- Inspected the 37 Stage D imported recipes in `src/lib/data/recipes-l.ts` (407 ingredient lines after D.2 edits).
- Used the existing engine output for full numerical calculations and availability.
- Inspected the existing ingredient records and stored evidence in `src/lib/data/ingredients.ts` (and imported records) before doing any external lookup.
- External lookup was limited to the USDA FoodData Central search API with `DEMO_KEY`; it returned HTTP 429 after about 10 queries. Only unambiguous matched records are compared below. Mismatched top hits were discarded and are not cited as evidence.
- No legacy ingredient values were overwritten. No `nutritionSource` metadata was added to legacy records. No values were invented.

## 2. Numerical completeness versus independently verified accuracy

| Check | Result |
|---|---:|
| Imported recipes | 37 |
| Ingredient lines | 407 |
| Lines with explicit `nutritionSource` string | 98 (24.1%) |
| Lines using legacy values without source string | 309 (75.9%) |
| Unique legacy canonical ingredients | 56 |
| Unique all canonical ingredients used by the 37 recipes | 105 (56 legacy + 49 sourced) |
| Lines with unresolved measurement | 0 |
| Lines with unavailable nutrient record | 0 |
| Recipes with complete engine calculation | 37/37 |
| Availability status reported by engine | **estimated for all 37 recipes** (all five nutrients) |
| Imported ingredient records with `dataStatus: "verified"` | 0 of 105 |

**Meaning:** numerical completeness means every line resolves to grams/count and every nutrient field obtains a number. It does **not** mean the numbers are independently verified. Every nutrient total shown in the app for these 37 recipes is an estimate. The 49 "sourced" records carry a descriptive source string, but none stores a food ID, dataset version or `dataStatus: "verified"`; they remain source-described estimates.

## 3. Measurement audit (zero unresolved measurements)

- Recipe quantity units in the 37 recipes are only `g` and `count` (banana `count` is the only count line, resolved by legacy `avgPieceG: 120`, which is **estimated** and has no source string).
- No household units (`cup`, `tbsp`, `tsp`, `piece`, `bunch`, `pinch`, etc.) appear in the imported recipe ingredient lines.
- Zero generic or unsupported household conversions were introduced in D.2.
- Density / piece-mass fields exist on many legacy records (listed below) but are not used to convert ingredient lines in these 37 recipes; they support other catalog recipes/tools.
- Verification: engine reports `unresolved: 0` for all 37 recipes and `unavailableLines: 0`.
- Caveat: a resolved gram weight can still be an unverified estimate (for example banana 120 g per fruit, or estimated piece weights). Resolution is not proof of weighed accuracy.

## 4. Legacy canonical ingredient evidence register (56 records, 309 lines)

Every record below has no stored `nutritionSource`, so its nutrient values cannot be traced to a specific source/version unless a comparison is noted. The catalog header describes these as IFCT-style rounded values; that header is not a per-record citation. Values are per 100 g edible portion. Fiber is included where stored.

| # | Ingredient (id — name) | Food identity and state | Per 100 g: kcal / P / C / F / fibre (g) | Usage lines | Existing source evidence | Measurement evidence | Source reference and version | Status |
|---:|---|---|---|---:|---|---|---|---|
| 1 | `atta` — Wheat flour (atta) | Whole-wheat flour (atta) — Raw milled flour | 340 / 12 / 72 / 1.7 / 11 | 2 | No stored citation; legacy record (catalog header: IFCT-style rounded values). Spot check: **FDC 790085** (Flour, whole wheat, unenriched, Foundation): 370 kcal, P 15.1, C 71.2, F 2.73, fibre 10.6. Legacy kcal -30; P -3.1; fat -1.03. Not used to overwrite. | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 2 | `banana` — Banana | Banana — Fresh fruit flesh; recipes count whole banana via legacy avg 120 g (estimated) | 89 / 1.1 / 23 / 0.3 / 2.6 | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | legacy avgPieceG 120 g (no source/confidence field) | None stored — untraceable | Untraceable legacy value |
| 3 | `besan` — Besan (gram flour) | Gram flour (besan) — Raw milled Bengal gram flour | 356 / 22 / 53 / 5.5 / 7 | 6 | No stored citation; legacy record (catalog header: IFCT-style rounded values). Spot check: **FDC 174288** (Chickpea flour (besan), SR Legacy): 387 kcal, P 22.4, C 57.8, F 6.69, fibre 10.8. Legacy kcal -31; C -4.8; fibre -3.8. Not used to overwrite. | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 4 | `black-pepper` — Black pepper | Black pepper — Dried ground spice | 251 / 10 / 64 / 3.3 / n/a | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | density 0.46 g/ml — USDA FDC 170931: 1 tsp ground black pepper = 2.3 g (estimated) | None stored — untraceable | Untraceable legacy value |
| 5 | `bread` — Bread | Bread — Baked leavened bread; recipes use slices via stored 28 g piece (confidence "verified"; source cites USDA FDC slice without an ID) | 265 / 9 / 49 / 3.2 / 2.7 | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | piece 28 g — USDA FoodData Central, commercially prepared bread, one slice (verified) | None stored — untraceable | Untraceable legacy value |
| 6 | `bread-crumbs` — Breadcrumbs | Bread crumbs — Dried baked bread crumbs | 395 / 13 / 72 / 5 / 3.5 | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 7 | `brinjal` — Brinjal (eggplant) | Brinjal (eggplant) — Raw fresh vegetable | 25 / 1 / 6 / 0.2 / 3 | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | piece 250 g — RUCHI estimate: 1 medium Indian brinjal ≈ 250 g (published cultivar averages range from 90 g to 548 g; no single official medium weight found) (estimated) | None stored — untraceable | Untraceable legacy value |
| 8 | `capsicum` — Capsicum | Capsicum (bell pepper) — Raw fresh vegetable; legacy avg 150 g/piece (estimated) | 26 / 1 / 6 / 0.3 / 2.1 | 8 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | legacy avgPieceG 150 g (no source/confidence field) | None stored — untraceable | Untraceable legacy value |
| 9 | `carrot` — Carrot | Carrot — Raw fresh root; legacy avg 80 g/piece (estimated) | 41 / 0.9 / 9.6 / 0.2 / 2.8 | 5 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | legacy avgPieceG 80 g (no source/confidence field) | None stored — untraceable | Untraceable legacy value |
| 10 | `cashew` — Cashews | Cashew — Raw kernel; used in energy balls | 553 / 18 / 30 / 44 / 3.3 | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). Spot check: **FDC 2515374** (Nuts, cashew nuts, raw, Foundation): P 17.4, C 36.3, F 38.9, fibre 4.1; energy missing in API response (Atwater approx 565 kcal). Legacy fat higher (+5.1). Not used to overwrite. | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 11 | `chaat-masala` — Chaat masala | Chaat masala — Dry roasted spice blend | 290 / 10 / 55 / 7 / 15 | 8 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | density 0.27 g/ml — Government of India recipe book (Garden to Kitchen): 2 g per 1½ tsp chaat masala (estimated) | None stored — untraceable | Untraceable legacy value |
| 12 | `chana-dried` — Chana (dried chickpeas) | Chana (dried chickpea) — Raw dried legume | 364 / 19 / 61 / 6 / 17 | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 13 | `chili-powder` — Chili powder | Chilli powder — Dried ground spice | 282 / 13.5 / 50 / 14 / 34.8 | 13 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | density 0.4 g/ml — Government of India recipe book (Garden to Kitchen): 1 g per ½ tsp chili powder (estimated) | None stored — untraceable | Untraceable legacy value |
| 14 | `cinnamon` — Cinnamon | Cinnamon — Dried ground bark spice | 247 / 4 / 80.6 / 1.2 / 53.1 | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 15 | `coriander-leaves` — Coriander leaves | Coriander leaves — Fresh herb | 23 / 2.1 / 3.7 / 0.5 / 3.3 | 22 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 16 | `coriander-powder` — Coriander powder | Coriander powder — Dried ground seed spice | 292 / 12 / 55 / 14 / 38 | 2 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | density 0.27 g/ml — Government of India recipe book (Garden to Kitchen): 2 g per 1½ tsp coriander powder (estimated) | None stored — untraceable | Untraceable legacy value |
| 17 | `corn-flour` — Corn flour | Corn flour (cornstarch) — Refined cornstarch | 381 / 0.3 / 91 / 0.1 / n/a | 2 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | density 0.53 g/ml — USDA FDC 169698: 1 cup cornstarch = 128 g (estimated) | None stored — untraceable | Untraceable legacy value |
| 18 | `cream` — Fresh cream | Fresh cream — Dairy cream; fat percentage not specified in legacy record | 290 / 2.5 / 3 / 30 / n/a | 2 | No stored citation; legacy record (catalog header: IFCT-style rounded values). Spot check: **FDC 170859** (Cream, fluid, heavy whipping, SR Legacy): 340 kcal, P 2.84, C 2.84, F 36.1, fibre 0. Fat level differs from unspecified Indian fresh cream. Not used to overwrite. | density 0.99 g/ml — USDA FDC 170859: 1 cup heavy cream = 238 g (estimated) | None stored — untraceable | Untraceable legacy value |
| 19 | `cucumber` — Cucumber | Cucumber — Raw fresh vegetable; legacy avg 300 g/piece (estimated) | 15 / 0.7 / 3.6 / 0.1 / 0.5 | 2 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | legacy avgPieceG 300 g (no source/confidence field) | None stored — untraceable | Untraceable legacy value |
| 20 | `cumin` — Cumin seeds | Cumin — Dried whole seed | 375 / 18 / 44 / 22 / 10.5 | 13 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | density 0.42 g/ml — USDA FDC 170923: 1 tsp cumin seed = 2.1 g (estimated) | None stored — untraceable | Untraceable legacy value |
| 21 | `curd` — Curd / yogurt | Curd (yogurt) — Dairy yogurt; milk fat level not specified | 60 / 3.5 / 4.7 / 3.3 / n/a | 6 | No stored citation; legacy record (catalog header: IFCT-style rounded values). Spot check: **FDC 2259793** (Yogurt, plain, whole milk, Foundation): P 3.82, C 5.57, F 4.48; energy missing in API response. Fat level differs from unspecified curd. Not used to overwrite. | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 22 | `curry-leaves` — Curry leaves | Curry leaves — Fresh leaf | 100 / 6 / 18 / 1 / 6 | 5 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | piece 0.2 g — RUCHI estimate: 1 fresh curry leaf ≈ 0.2 g; recipes count leaves and no published per-leaf weight was found (estimated) | None stored — untraceable | Untraceable legacy value |
| 23 | `garam-masala` — Garam masala | Garam masala — Dry ground spice blend | 379 / 14 / 50 / 15 / 24 | 5 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | density 0.4 g/ml — Government of India recipe book (Garden to Kitchen): 1 g per ½ tsp garam masala (estimated) | None stored — untraceable | Untraceable legacy value |
| 24 | `garlic` — Garlic | Garlic — Raw fresh bulb/clove | 149 / 6.4 / 33 / 0.5 / 2.1 | 3 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | piece 3 g — USDA FDC 169230: 1 clove raw garlic ≈ 3 g (estimated); legacy avgPieceG 3 g (no source/confidence field) | None stored — untraceable | Untraceable legacy value |
| 25 | `ghee` — Ghee | Ghee — Clarified butter fat | 900 / 0 / 0 / 100 / n/a | 5 | No stored citation; legacy record (catalog header: IFCT-style rounded values). Spot check: **FDC 171314** (Butter, clarified butter (ghee), SR Legacy): 900 kcal, P 0, C 0, F 100, fibre 0. Exact match to legacy energy/fat. | density 0.9 g/ml — India Department of Consumer Affairs: ghee 900 g/L at 45 °C (estimated) | USDA FDC 171314, Butter, Clarified butter (ghee), SR Legacy (API check 2026-12-23) | Verified against FDC 171314 (SR Legacy) |
| 26 | `ginger` — Ginger | Ginger — Raw fresh rhizome | 80 / 1.8 / 18 / 0.8 / 2 | 2 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | density 0.4 g/ml — USDA FDC 169231 household measure: 1 tsp grated ginger ≈ 2 g (estimated) | None stored — untraceable | Untraceable legacy value |
| 27 | `ginger-garlic` — Ginger-garlic paste | Ginger-garlic paste — Prepared wet paste | 120 / 3.5 / 25 / 0.5 / 2 | 4 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | density 0.8 g/ml — Government of India recipe book (Garden to Kitchen): 2 g per ½ tsp ginger or garlic paste (estimated) | None stored — untraceable | Untraceable legacy value |
| 28 | `green-chili` — Green chili | Green chilli — Raw fresh fruit; legacy avg 5 g/piece (estimated) | 40 / 1.9 / 8.8 / 0.4 / 1.5 | 11 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | legacy avgPieceG 5 g (no source/confidence field) | None stored — untraceable | Untraceable legacy value |
| 29 | `lemon` — Lemon | Lemon — Raw fresh fruit; legacy avg 50 g/piece (estimated) | 29 / 1.1 / 9.3 / 0.3 / 2.8 | 6 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | legacy avgPieceG 50 g (no source/confidence field) | None stored — untraceable | Untraceable legacy value |
| 30 | `milk` — Milk | Milk — Dairy whole milk (legacy record; fat level not stated) | 62 / 3.3 / 4.8 / 3.6 / n/a | 4 | No stored citation; legacy record (catalog header: IFCT-style rounded values). Spot check: FDC query top hit **170845 Cheese, mozzarella, whole milk** is a different food and was rejected. No citation retained. | density 1.02 g/ml — USDA FDC 171265: 1 cup whole milk = 244 g (estimated) | None stored — untraceable; FDC lookup rejected as wrong food | Untraceable legacy value |
| 31 | `mint` — Mint leaves | Mint — Fresh herb leaf | 70 / 3.8 / 14 / 0.9 / 8 | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 32 | `moong-dal` — Moong dal | Moong dal — Raw split mung bean | 347 / 24 / 63 / 1.2 / 16 | 2 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 33 | `mustard-seeds` — Mustard seeds | Mustard seeds — Dried whole seed | 508 / 36 / 28 / 36 / 12.2 | 4 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | density 0.6 g/ml — RUCHI estimate for whole mustard seeds; no published household measure found (1 tsp ≈ 3 g) (estimated) | None stored — untraceable | Untraceable legacy value |
| 34 | `nylon-sev` — Nylon sev | Nylon sev — Fried gram-flour noodle; processed snack | 520 / 8 / 50 / 32 / n/a | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 35 | `oats` — Oats | Oats — Rolled oat flakes, raw | 389 / 13.5 / 67 / 6.5 / 10.6 | 3 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 36 | `oil` — Oil | Cooking oil — Refined vegetable oil | 884 / 0 / 0 / 100 / n/a | 26 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | density 0.91 g/ml — USDA FDC 171411: 1 tbsp soybean oil = 13.6 g (estimated) | None stored — untraceable | Untraceable legacy value |
| 37 | `onion` — Onion | Onion — Raw fresh bulb; legacy avg 120 g/piece (estimated) | 40 / 1.1 / 9.3 / 0.1 / 1.7 | 19 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | legacy avgPieceG 120 g (no source/confidence field) | None stored — untraceable | Untraceable legacy value |
| 38 | `paneer` — Paneer | Paneer — Fresh Indian dairy cheese | 296 / 20 / 3.4 / 22 / n/a | 6 | No stored citation; legacy record (catalog header: IFCT-style rounded values). Spot check: FDC query top hit **169081 Cheese spread, cream cheese base** is a different food and was rejected. No citation retained. | No stored measurement evidence; imported recipes use grams only | None stored — untraceable; FDC lookup rejected as wrong food | Untraceable legacy value |
| 39 | `peanut` — Peanuts | Peanut — Legacy record for peanut; raw vs roasted state not specified, recipes dry-roast | 567 / 26 / 16 / 49 / 8.5 | 6 | No stored citation; legacy record (catalog header: IFCT-style rounded values). Spot check: **FDC 2515376** (Peanuts, raw, Foundation): P 23.2, C 26.5, F 43.3, fibre 8.01; energy missing (Atwater approx 588 kcal). Raw state may not match dry-roasted recipe use. Not used to overwrite. | density 0.61 g/ml — USDA FDC 173806: 1 cup dry-roasted peanuts = 146 g (estimated) | None stored — untraceable | Untraceable legacy value |
| 40 | `peas` — Green peas | Green peas — Green peas; fresh/frozen state not specified | 81 / 5.4 / 14.5 / 0.4 / 5.7 | 3 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 41 | `poha` — Poha (flattened rice) | Poha (flattened rice) — Raw dried flattened rice | 346 / 6.6 / 77 / 1.2 / 2.5 | 2 | No stored citation; legacy record (catalog header: IFCT-style rounded values). Spot check: FDC query top hit **173043 Groundcherries (cape-gooseberries or poha), raw** is a different food (fruit) and was rejected. No Poha (flattened rice) citation retained. | No stored measurement evidence; imported recipes use grams only | None stored — untraceable; FDC lookup rejected as wrong food | Untraceable legacy value |
| 42 | `potato` — Potato | Potato — Raw fresh tuber; legacy avg 130 g/piece (estimated) | 77 / 2 / 17.5 / 0.1 / 2.2 | 6 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | legacy avgPieceG 130 g (no source/confidence field) | None stored — untraceable | Untraceable legacy value |
| 43 | `rice` — Rice | Rice — Raw milled white rice | 345 / 6.8 / 78 / 0.7 / 1.3 | 2 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 44 | `rice-flour` — Rice flour | Rice flour — Raw milled white rice flour | 359 / 6.5 / 80 / 1.4 / n/a | 2 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | density 0.66 g/ml — USDA FDC 169714: 1 cup white rice flour = 158 g (estimated) | None stored — untraceable | Untraceable legacy value |
| 45 | `sabudana` — Sabudana (sago) | Sabudana (sago) — Dried sago pearls | 332 / 0.2 / 83 / 0.2 / n/a | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 46 | `salt` — Salt | Salt — Table salt mineral | 0 / 0 / 0 / 0 / n/a | 26 | No stored citation; legacy record (catalog header: IFCT-style rounded values). Spot check: Intrinsic zero energy/macronutrients; mineral salt. | density 1.2 g/ml — USDA FDC 173468: 1 tsp table salt = 6 g (estimated) | Intrinsic physical/mineral value; no dataset version needed | Verified intrinsic zero; mineral |
| 47 | `soya-chunks` — Soya chunks | Soya chunks (TVP) — Dried textured soy protein | 345 / 52 / 33 / 0.5 / 13 | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). Spot check: FDC query top hit **174276 Soy protein isolate** is not textured soy chunks and was rejected. No citation retained. | No stored measurement evidence; imported recipes use grams only | None stored — untraceable; FDC lookup rejected as wrong food | Untraceable legacy value |
| 48 | `spinach` — Spinach | Spinach — Raw fresh leaf | 23 / 2.9 / 3.6 / 0.4 / 2.2 | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 49 | `spring-onion` — Spring onion | Spring onion — Raw fresh scallion | 32 / 1.8 / 7.3 / 0.2 / 2.6 | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | piece 15 g — USDA FoodData Central, scallion, medium (4-1/8 in long) (verified) | None stored — untraceable | Untraceable legacy value |
| 50 | `sugar` — Sugar | Sugar — Granulated white sugar | 387 / 0 / 100 / 0 / n/a | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | density 0.84 g/ml — USDA FDC 169655: 1 tsp granulated sugar = 4.2 g (estimated) | None stored — untraceable | Untraceable legacy value |
| 51 | `sweet-corn` — Sweet corn | Sweet corn — Sweet corn kernels; fresh/frozen state not specified | 86 / 3.3 / 19 / 1.4 / 2.7 | 2 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 52 | `tamarind-chutney` — Tamarind-dates chutney | Tamarind chutney — Prepared sweet-sour tamarind-date chutney | 220 / 1 / 55 / 0.5 / n/a | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | density 1.1 g/ml — RUCHI estimate for thick tamarind-date chutney; no published household measure found (1 tbsp ≈ 16 g) (estimated) | None stored — untraceable | Untraceable legacy value |
| 53 | `tomato` — Tomato | Tomato — Raw fresh fruit; legacy avg 100 g/piece (estimated) | 18 / 0.9 / 3.9 / 0.2 / 1.2 | 13 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | legacy avgPieceG 100 g (no source/confidence field) | None stored — untraceable | Untraceable legacy value |
| 54 | `toor-dal` — Toor dal | Toor dal — Raw split pigeon pea | 343 / 22 / 62 / 1.5 / 15 | 1 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | No stored measurement evidence; imported recipes use grams only | None stored — untraceable | Untraceable legacy value |
| 55 | `turmeric` — Turmeric | Turmeric — Dried ground rhizome | 312 / 9.7 / 67 / 3.2 / 22 | 16 | No stored citation; legacy record (catalog header: IFCT-style rounded values). | density 0.6 g/ml — USDA FDC 172231: 1 tsp ground turmeric = 3 g (estimated) | None stored — untraceable | Untraceable legacy value |
| 56 | `water` — Water | Water — Drinking water | 0 / 0 / 0 / 0 / n/a | 18 | No stored citation; legacy record (catalog header: IFCT-style rounded values). Spot check: Intrinsic zero energy/macronutrients; SI density 1 g/ml. | density 1 g/ml — SI definition: 1 ml water = 1 g (verified) | Intrinsic physical/mineral value; no dataset version needed | Verified intrinsic zero; SI density |

## 5. Sourced canonical ingredient register (49 records, 98 lines)

These records have a stored descriptive `nutritionSource` and are per 100 g unless the string says otherwise. None stores an FDC ID, label document or `dataStatus: "verified"`; treat all as **source-described estimates**, not independently verified values. Source-string classes: USDA FDC public-domain (27), USDA/IFCT "style" or composite/label estimates (22). The two "USDA FDC-style" entries (`sprouted-black-chickpeas`, `hung-curd`) are not exact citation matches and remain estimates.

| # | Ingredient (id) | Per 100 g: kcal / P / C / F / fibre | Stored source string | Status |
|---:|---|---|---|---|
| 1 | `ajwain` | 305 / 17 / 42 / 15 / 12 | USDA/IFCT-style carom seed record; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 2 | `almonds` | 579 / 21.2 / 21.6 / 49.9 / 12.5 | USDA FDC (public domain), raw almonds; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 3 | `amchur` | 310 / 4 / 75 / 2 / 8 | IFCT 2017/USDA-style dried mango powder; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 4 | `amla` | 44 / 0.9 / 10.2 / 0.1 / 4.3 | IFCT 2017/USDA-style Indian gooseberry record; fresh, per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 5 | `baking-powder` | 53 / 0 / 27 / 0 / 0 | USDA FDC/label-style baking powder; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 6 | `bay-leaf` | 313 / 7.6 / 75 / 8.4 / 26 | USDA FDC (public domain), dried bay leaf; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 7 | `black-salt` | 0 / 0 / 0 / 0 / 0 | Mineral salt: energy and macronutrients zero; sodium from label/standard | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 8 | `cardamom` | 311 / 10.8 / 68.5 / 6.7 / 28 | USDA FDC (public domain), ground cardamom; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 9 | `chana-dal` | 360 / 20 / 60 / 5 / 18 | USDA FDC (public domain), raw split Bengal gram; rounded per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 10 | `chilli-flakes` | 282 / 13.5 / 50 / 14 / 34.8 | USDA/IFCT-style dried chilli flakes; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 11 | `cloves` | 274 / 6 / 65 / 13 / 33 | USDA FDC (public domain), ground cloves; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 12 | `cocoa-powder` | 228 / 19.6 / 57.9 / 13.7 / 33.2 | USDA FDC (public domain), unsweetened cocoa powder; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 13 | `cooked-rice` | 130 / 2.7 / 28 / 0.3 / 0.4 | USDA FDC (public domain), cooked white rice; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 14 | `coriander-seeds` | 298 / 12.4 / 55 / 17.8 / 42 | USDA FDC (public domain), coriander seed; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 15 | `dates` | 282 / 2.5 / 75 / 0.4 / 8 | USDA FDC (public domain), pitted dates; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 16 | `dried-white-peas` | 340 / 24 / 60 / 1.3 / 25 | USDA FDC (public domain), dried white peas, raw; rounded per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 17 | `dry-coconut` | 660 / 6.9 / 23.7 / 64.5 / 16.3 | USDA FDC (public domain), dried desiccated coconut; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 18 | `dry-ginger-powder` | 335 / 8.9 / 71.9 / 4.2 / 14.9 | USDA FDC (public domain), ground dried ginger; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 19 | `dry-red-chilli` | 324 / 12 / 58 / 6 / 30 | USDA/IFCT-style dried red chilli record; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 20 | `fennel-seeds` | 345 / 15.8 / 52 / 14.9 / 39.8 | USDA FDC (public domain), fennel seed; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 21 | `fenugreek-seeds` | 323 / 23 / 58 / 6.4 / 24.6 | USDA FDC (public domain), fenugreek seed; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 22 | `flaxseeds` | 534 / 18.3 / 28.9 / 42.2 / 27.3 | USDA FDC (public domain), whole flaxseed; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 23 | `fruit-salt` | 0 / 0 / 0 / 0 / 0 | Product label basis: sodium bicarbonate + citric acid blend; zero-calorie leavening | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 24 | `ginger-chilli-paste` | 60 / 2 / 12 / 0.5 / 2 | Recipe composite estimate from ginger + green chilli; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 25 | `gochugaru` | 280 / 10 / 55 / 8 / 25 | Korean chilli flake label/IFCT-style estimate; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 26 | `goda-masala` | 350 / 10 / 55 / 12 / 15 | Composite spice blend estimate; label/brand composition varies | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 27 | `hing` | 297 / 4 / 56 / 0.7 / 4 | Compounded hing label/estimate (often wheat-carrier); per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 28 | `hung-curd` | 97 / 9 / 4 / 5 / 0 | USDA FDC-style strained yogurt; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 29 | `jaggery` | 383 / 0.4 / 98 / 0.1 / 0 | IFCT 2017/USDA-style cane jaggery; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 30 | `makhana` | 347 / 9.7 / 76 / 0.1 / 14 | IFCT/FDC-style fox nut (Euryale ferox) record; dried puffed, per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 31 | `moong-sprouts` | 30 / 3 / 5.9 / 0.2 / 1.8 | USDA FDC (public domain), raw mung bean sprouts; rounded per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 32 | `napa-cabbage` | 16 / 1.2 / 3.2 / 0.2 / 1.2 | USDA FDC (public domain), raw napa cabbage; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 33 | `oregano` | 265 / 9 / 69 / 4.3 / 42.5 | USDA FDC (public domain), dried oregano; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 34 | `peanut-butter` | 588 / 25 / 20 / 50 / 6 | USDA FDC (public domain), smooth peanut butter; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 35 | `pistachios` | 560 / 20.2 / 27.2 / 45.3 / 10.6 | USDA FDC (public domain), shelled pistachio kernel; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 36 | `pumpkin-seeds` | 559 / 30.2 / 10.7 / 49 / 6 | USDA FDC (public domain), pumpkin seed kernel; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 37 | `ragi-flour` | 328 / 7.3 / 72 / 1.3 / 11.5 | IFCT 2017/USDA-style finger millet flour record; raw, per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 38 | `raisins` | 299 / 3.1 / 79 / 0.5 / 3.7 | USDA FDC (public domain), raisins; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 39 | `raw-mango` | 60 / 0.8 / 15 / 0.4 / 1.6 | IFCT 2017/USDA-style raw mango record; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 40 | `roasted-chana-dal` | 388 / 22 / 58 / 7 / 15 | USDA/IFCT-style roasted gram record; roasted, per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 41 | `rock-salt` | 0 / 0 / 0 / 0 / 0 | Mineral salt: energy and macronutrients zero; sodium from label/standard | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 42 | `saffron` | 310 / 11.4 / 65 / 5.9 / 3.9 | USDA FDC (public domain), saffron; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 43 | `sesame-seeds` | 573 / 17.7 / 23.4 / 49.7 / 11.8 | USDA FDC (public domain), whole sesame seeds; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 44 | `sprouted-black-chickpeas` | 164 / 8.9 / 27.4 / 2.6 / 7.6 | USDA FDC-style sprouted chickpea record, raw; rounded per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 45 | `sprouted-moth-beans` | 150 / 9 / 24 / 1.5 / 7 | IFCT/USDA-style sprouted moth bean estimate; raw, per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 46 | `sunflower-seeds` | 584 / 20.8 / 20 / 51.5 / 8.6 | USDA FDC (public domain), sunflower seed kernel; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 47 | `tamarind-powder` | 300 / 3 / 75 / 1 / 10 | IFCT/USDA-style dried tamarind powder; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 48 | `whole-green-moong` | 347 / 24 / 63 / 1.2 / 16 | USDA FDC (public domain), raw whole mung beans; rounded per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |
| 49 | `whole-wheat-bread` | 252 / 12.5 / 43 / 3.5 / 6 | USDA FDC (public domain), whole-wheat bread; per 100 g | Source-described estimate (no stored ID/version; `dataStatus` absent) |

## 6. USDA FDC spot check (limited due to API limit)

Only the following records are unambiguous and legally usable (USDA public domain). All comparisons are **proposals only**; no legacy value was changed.

| Legacy id | Legacy value (kcal/P/C/F/fibre) | FDC record (version) | FDC value | Assessment |
|---|---|---|---|---|
| ghee | 900 / 0 / 0 / 100 / 0 | 171314 Butter, Clarified butter (ghee), SR Legacy | 900 / 0 / 0 / 100 / 0 | **Match** — legacy energy/fat verified against this record; zero protein/carb/fibre consistent |
| besan | 356 / 22 / 53 / 5.5 / 7 | 174288 Chickpea flour (besan), SR Legacy | 387 / 22.4 / 57.8 / 6.69 / 10.8 | **Discrepancy** — legacy 31 kcal/100 g lower, carbs 4.8 lower, fibre 3.8 lower, fat 1.19 lower |
| atta | 340 / 12 / 72 / 1.7 / 11 | 790085 Flour, whole wheat, unenriched, Foundation | 370 / 15.1 / 71.2 / 2.73 / 10.6 | **Discrepancy** — legacy 30 kcal/100 g lower, protein 3.1 lower, fat 1.03 lower |
| cream | 290 / 2.5 / 3 / 30 / n/a | 170859 Cream, fluid, heavy whipping, SR Legacy | 340 / 2.84 / 2.84 / 36.1 / 0 | **Not the same product** — fat level differs from unspecified fresh cream; discrepancy recorded, not corrected |
| curd | 60 / 3.5 / 4.7 / 3.3 / n/a | 2259793 Yogurt, plain, whole milk, Foundation | energy absent in API response; 3.82 / 5.57 / 4.48 / n/a | **Different fat basis / partial record** — whole-milk yogurt has more fat; do not overwrite unspecified curd |
| cashew | 553 / 18 / 30 / 44 / 3.3 | 2515374 Nuts, cashew nuts, raw, Foundation | energy absent (Atwater ~565); 17.4 / 36.3 / 38.9 / 4.1 | **Small discrepancy** — legacy fat 5.1 g/100 g higher; raw state vs unspecified product; not corrected |
| peanut | 567 / 26 / 16 / 49 / 8.5 | 2515376 Peanuts, raw, Foundation | energy absent (Atwater ~588); 23.2 / 26.5 / 43.3 / 8.01 | **State/basis mismatch** — raw Foundation vs probable roasted legacy; not corrected |
| poha | 346 / 6.6 / 77 / 1.2 / 2.5 | Top hit 173043 Groundcherries, raw | 53 kcal | **Rejected** — wrong food (fruit), not flattened rice; not cited |
| soya-chunks | 345 / 52 / 33 / 0.5 / 13 | Top hit 174276 Soy protein isolate | — | **Rejected** — isolate is not textured soy chunks; not cited |
| paneer | 296 / 20 / 3.4 / 22 / n/a | Top hit 169081 Cheese spread, cream cheese base | — | **Rejected** — different food; not cited |
| milk | 62 / 3.3 / 4.8 / 3.6 / n/a | Top hit 170845 Cheese, mozzarella, whole milk | — | **Rejected** — different food; not cited |

No FDC lookup was performed for the remaining legacy ingredients, and no source references are asserted for them. No alternative paid source was used.

## 7. Impact on imported recipes and smallest proposed corrections

Deltas are per serving using the actual recipe quantity and servings in `recipes-l.ts`. Existing totals use legacy values. None of these corrections were applied.

| Ingredient | Affected imported recipes (line qty / servings) | Largest per-serving impact if FDC comparison adopted | Proposed smallest correction (requires authorization) |
|---|---|---|---|
| besan | high-fiber-oats-chilla (40 g/2), amritsari-paneer-bhurji (25 g/2), crispy-corn-chaat (25 g/2), masala-peanuts (25 g/6), besan-toast (60 g/2), corn-cheese-tikki (25 g/4) | besan-toast **+9.3 kcal/serving** (30 g); high-fiber chilla +6.2; others +1.3 to +3.9 | Verify `besan` with FDC 174288 (SR Legacy) and update that one ingredient record with source metadata, then recalculate these six recipes |
| atta | no-maida-no-yeast-bread (300 g/8), layered-matar-kachori (180 g/4) | layered-matar-kachori **+13.5 kcal/serving** (45 g); bread +11.3 | Verify `atta` against FDC 790085 or an Indian whole-wheat atta label; update the single record once with explicit version |
| cream | malai-chole (60 g/4), aloo-tikka-masala (40 g/4) | malai-chole **+7.5 kcal/serving** if heavy cream (15 g); aloo tikka +5.0 | Define `cream` fat percentage (e.g. 25% or 35% Indian fresh cream) and source a matching record before changing |
| curd | whole-green-moong-dhokla (60 g/4), paneer-bhurji-rice-raita (120 g/2), no-maida-no-yeast-bread (180 g/8), amritsari-paneer-bhurji (60 g/2), ragi-vegetable-dosa (50 g/2), dahi-tadka (300 g/4) | dahi-tadka approx **+11 to +13 kcal/serving** (75 g) if whole-milk yogurt; others +1 to +4 | Define curd milk-fat basis and obtain an Indian curd/whole-milk yogurt record; do not replace with US whole-milk yogurt blindly |
| cashew | choco-nut-energy-balls (25 g/8) | **+0.4 kcal/serving**; fat -0.16 g/serving | Optional: update cashew only when a complete raw-cashew record with energy is available; impact negligible |
| peanut | vrat-sabudana-khichdi (30 g/2), masala-peanuts (100 g/6), poha-cutlets (20 g/4), bharli-vangi (25 g/4), maharashtrian-thecha (40 g/8), poha-chivda (40 g/6) | masala-peanuts **+3.7 kcal/serving** (16.7 g); others <1 kcal | Match state first (raw vs dry-roasted); legacy value already looks like roasted peanuts. Do not substitute raw FDC data |
| ghee | 5 lines across imported recipes | No correction: FDC 171314 matches legacy 900 kcal/100 g and 100 g fat | None |

Largest single-recipe kcal shift from any comparison is **+13.5 kcal/serving** (kachori from atta). No allergen classification changes are proposed; besan (legume), atta (wheat), cream/curd (milk), cashew/peanut (tree nut/peanut) are already classified.

## 8. Per-recipe calculated nutrition (current D.2 state)

All rows: `complete=true`, `unresolved=0`, availability **estimated** for kcal, protein, carbs, fat, fibre.

| Recipe id | Role | Servings | kcal | P | C | F | Fibre | Lines (sourced/legacy) |
|---|---|---:|---:|---:|---:|---:|---:|---|
| `ragda-chaat` | snack | 2 | 379 | 18 | 70 | 4 | 17.8 | 10 (1/9) |
| `whole-green-moong-dhokla` | breakfast | 4 | 186 | 11 | 28 | 4 | 7 | 13 (5/8) |
| `paneer-sprouts-sandwich` | breakfast | 2 | 394 | 23 | 33 | 19 | 5.1 | 10 (3/7) |
| `paneer-bhurji-rice-raita` | complete | 2 | 637 | 29 | 62 | 30 | 3.7 | 14 (1/13) |
| `quick-homemade-kimchi` | side | 8 | 31 | 1 | 7 | 0 | 1.9 | 8 (4/4) |
| `no-maida-no-yeast-bread` | breakfast | 8 | 201 | 7 | 32 | 6 | 4.7 | 11 (6/5) |
| `choco-nut-energy-balls` | snack | 8 | 163 | 5 | 23 | 8 | 3.9 | 6 (4/2) |
| `instant-amla-candy` | snack | 8 | 87 | 0 | 22 | 0 | 1.4 | 6 (5/1) |
| `vrat-sabudana-khichdi` | breakfast | 2 | 385 | 5 | 62 | 14 | 2.9 | 9 (1/8) |
| `high-fiber-oats-chilla` | breakfast | 2 | 317 | 12 | 47 | 9 | 8.7 | 15 (1/14) |
| `malai-chole` | complete | 4 | 300 | 11 | 40 | 12 | 11 | 16 (3/13) |
| `amritsari-paneer-bhurji` | breakfast | 2 | 458 | 26 | 21 | 30 | 3.7 | 14 (0/14) |
| `aloo-tikka-masala` | complete | 4 | 212 | 4 | 31 | 9 | 5.1 | 14 (0/14) |
| `instant-sambhar-premix` | premix | 10 | 95 | 5 | 16 | 2 | 5.3 | 12 (6/6) |
| `maharashtrian-masala-khichdi` | complete | 2 | 432 | 16 | 79 | 7 | 11.5 | 13 (1/12) |
| `layered-matar-kachori` | snack | 4 | 402 | 9 | 46 | 22 | 9.2 | 13 (3/10) |
| `shahi-tukda-rolls` | dessert | 4 | 356 | 13 | 34 | 19 | 2 | 9 (4/5) |
| `crispy-corn-chaat` | snack | 2 | 223 | 7 | 37 | 7 | 5.3 | 12 (0/12) |
| `masala-peanuts` | snack | 6 | 131 | 6 | 7 | 10 | 2 | 10 (0/10) |
| `paneer-stuffed-moong-dal-chilla` | breakfast | 2 | 434 | 26 | 47 | 17 | 11.5 | 14 (0/14) |
| `poha-cutlets` | snack | 4 | 219 | 5 | 35 | 7 | 3 | 13 (2/11) |
| `besan-toast` | breakfast | 2 | 231 | 11 | 32 | 7 | 5.1 | 13 (2/11) |
| `ragi-vegetable-dosa` | breakfast | 2 | 303 | 6 | 55 | 7 | 7.2 | 12 (1/11) |
| `sprouted-kala-chana-chaat` | snack | 2 | 204 | 9 | 32 | 5 | 8.8 | 9 (2/7) |
| `bharli-vangi` | complete | 4 | 238 | 5 | 23 | 16 | 8.9 | 15 (5/10) |
| `sprouted-matki-usal` | snack | 2 | 251 | 11 | 35 | 8 | 10.1 | 14 (3/11) |
| `soya-chunk-pulao` | complete | 2 | 492 | 24 | 83 | 8 | 9.6 | 16 (2/14) |
| `dahi-tadka` | side | 4 | 73 | 3 | 5 | 5 | 0.5 | 9 (2/7) |
| `maharashtrian-thecha` | condiment | 8 | 51 | 2 | 3 | 4 | 0.9 | 10 (2/8) |
| `raw-mango-mint-chutney` | condiment | 8 | 21 | 0 | 5 | 0 | 0.8 | 8 (3/5) |
| `flaxseed-garlic-chutney` | condiment | 8 | 72 | 2 | 6 | 5 | 2.8 | 8 (4/4) |
| `poha-chivda` | snack | 6 | 181 | 5 | 26 | 7 | 2.6 | 12 (4/8) |
| `corn-cheese-tikki` | snack | 4 | 244 | 10 | 25 | 13 | 4.6 | 14 (4/10) |
| `masala-makhana` | snack | 4 | 109 | 3 | 20 | 2 | 3.8 | 6 (2/4) |
| `banana-oat-pancakes` | breakfast | 2 | 376 | 10 | 65 | 10 | 8.7 | 6 (1/5) |
| `dates-dry-fruit-barfi` | dessert | 8 | 183 | 4 | 23 | 10 | 4.1 | 8 (7/1) |
| `badam-milk` | beverage | 2 | 334 | 13 | 29 | 21 | 3.3 | 5 (4/1) |

## 9. Conclusion and remaining actions

- Numerical completeness: **PASS** (37/37 complete; 0 unresolved measurements; 0 unavailable nutrient records).
- Measurement integrity: **PASS** (only g and count; count uses documented estimated banana weight; no unsupported household conversion added).
- Independently verified accuracy: **NOT ACHIEVED** — 309 legacy lines across 56 ingredients have no stored source; all 37 recipes report availability "estimated". This is preserved explicitly and is not overstated as verified nutrition.
- Discrepancies that affect imported recipes are listed in section 7 with smallest proposed corrections. They require owner authorization before any ingredient value is changed.
- Tamarind identity uncertainty (`tamarind-powder` vs existing `tamarind` paste in `bharli-vangi` and `flaxseed-garlic-chutney`) is recorded in `STAGE_D2_RECIPE_AUTHENTICITY_REVIEW.md`; if corrected it also changes nutrition slightly and must be recalculated.
- FDC API rate limit prevented completing lookups for the rest. No further retry or paid alternative was used.
