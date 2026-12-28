# STAGE P2 — NUTRITION RECONCILIATION (all 20 recipes)

Date: 2026-12-24
Status: **Assessment calculations only. No recipe row or legacy nutrition value is written.**
Method: one arithmetic per line (`grams / 100 × value per 100 g`) with the existing ingredient catalog and the
18 proposed ingredient profiles, matching `computeNutritionBreakdown`. Recipe rows store grams/ml (no
unresolved cups or spoons). Source macros are **reference only** and are never copied into application values.
The Stage D.3 57-record legacy nutrition correction register is unchanged.

## 1. Source serving basis

- The source states no serving count. For #22–#39 the source batch is treated as **one serving**, matching the
  stated macros' energy range.
- **#21** source macros (240 kcal / 22 g P) match the 2 eggs + 2 whites + vegetables + oil **without** the
  60 g chicken mince. The source basis is therefore inconsistent: it covers the listed batch but omits the
  mince. Default batch = 4 cups = **2 servings**; both batch and per-serving values are shown.
- **#40** source explicitly says "per 2 balls". Default batch = 4 balls = **2 servings**; comparison is
  **per serving** (2 balls).

## 2. Reconciliation table (all 20)

Engine batch = calculated total for the source batch; engine serving = batch ÷ servings. Δ compares the engine
value on the comparable basis with the source value (batch for #21 and #22–#39; per serving for #40).
Percentages are `(engine − source) / source × 100`.

| # | Source kcal / P / C / F | Source basis | Engine batch kcal / P / C / F | Engine serving kcal / P / C / F | Fiber per serving | Δ kcal (% ) | Δ P g (%) | Δ C g (%) | Δ F g (%) |
|---|---|---|---|---|---|---|---|---|---|
| 21 | 240 / 22 / 3 / 15 | listed batch (omits mince); default 2 servings | 331.7 / 31.5 / 4.2 / 21.2 | 165.9 / 15.8 / 2.1 / 10.6 | 0.6 g | +91.7 (+38.2 %) | +9.5 (+43.2 %) | +1.2 (+40.0 %) | +6.2 (+41.3 %) |
| 22 | 310 / 36 / 4 / 16 | 1 serving | 374.9 / 47.7 / 6.5 / 17.1 | 374.9 / 47.7 / 6.5 / 17.1 | 1.2 g | +64.9 (+20.9 %) | +11.7 (+32.5 %) | +2.5 (+62.5 %) | +1.1 (+6.9 %) |
| 23 | 330 / 35 / 12 / 15 | 1 serving | 333.6 / 46.9 / 10.3 / 10.5 | 333.6 / 46.9 / 10.3 / 10.5 | 0.5 g | +3.6 (+1.1 %) | +11.9 (+34.0 %) | −1.7 (−14.2 %) | −4.5 (−30.0 %) |
| 24 | 370 / 33 / 14 / 20 | 1 serving | 410.3 / 51.7 / 6.9 / 18.7 | 410.3 / 51.7 / 6.9 / 18.7 | 2.8 g | +40.3 (+10.9 %) | +18.7 (+56.7 %) | −7.1 (−50.7 %) | −1.3 (−6.5 %) |
| 25 | 395 / 32 / 22 / 20 | 1 serving | 474.2 / 50.7 / 22.7 / 20.5 | 474.2 / 50.7 / 22.7 / 20.5 | 2.0 g | +79.2 (+20.1 %) | +18.7 (+58.4 %) | +0.7 (+3.2 %) | +0.5 (+2.5 %) |
| 26 | 260 / 36 / 6 / 9 | 1 serving | 328.6 / 50.3 / 6.2 / 11.0 | 328.6 / 50.3 / 6.2 / 11.0 | 1.1 g | +68.6 (+26.4 %) | +14.3 (+39.7 %) | +0.2 (+3.3 %) | +2.0 (+22.2 %) |
| 27 | 285 / 32 / 10 / 13 | 1 serving | 319.9 / 28.6 / 11.6 / 17.8 | 319.9 / 28.6 / 11.6 / 17.8 | 2.7 g | +34.9 (+12.2 %) | −3.4 (−10.6 %) | +1.6 (+16.0 %) | +4.8 (+36.9 %) |
| 28 | 325 / 35 / 11 / 15 | 1 serving | 356.3 / 49.6 / 13.7 / 10.8 | 356.3 / 49.6 / 13.7 / 10.8 | 2.0 g | +31.3 (+9.6 %) | +14.6 (+41.7 %) | +2.7 (+24.5 %) | −4.2 (−28.0 %) |
| 29 | 350 / 36 / 12 / 17 | 1 serving | 383.9 / 49.8 / 19.8 / 11.5 | 383.9 / 49.8 / 19.8 / 11.5 | 5.4 g | +33.9 (+9.7 %) | +13.8 (+38.3 %) | +7.8 (+65.0 %) | −5.5 (−32.4 %) |
| 30 | 460 / 38 / 48 / 12 | 1 serving | 470.5 / 47.2 / 44.6 / 12.2 | 470.5 / 47.2 / 44.6 / 12.2 | 6.3 g | +10.5 (+2.3 %) | +9.2 (+24.2 %) | −3.4 (−7.1 %) | +0.2 (+1.7 %) |
| 31 | 310 / 30 / 32 / 7 | 1 serving | 360.6 / 43.5 / 33.3 / 5.4 | 360.6 / 43.5 / 33.3 / 5.4 | 5.4 g | +50.6 (+16.3 %) | +13.5 (+45.0 %) | +1.3 (+4.1 %) | −1.6 (−22.9 %) |
| 32 | 320 / 16 / 12 / 23 | 1 serving | 309.8 / 17.6 / 16.8 / 20.4 | 309.8 / 17.6 / 16.8 / 20.4 | 4.4 g | −10.2 (−3.2 %) | +1.6 (+10.0 %) | +4.8 (+40.0 %) | −2.6 (−11.3 %) |
| 33 | 410 / 31 / 26 / 20 | 1 serving | 393.6 / 28.2 / 20.1 / 22.1 | 393.6 / 28.2 / 20.1 / 22.1 | 2.9 g | −16.4 (−4.0 %) | −2.8 (−9.0 %) | −5.9 (−22.7 %) | +2.1 (+10.5 %) |
| 34 | 280 / 17 / 34 / 8 | 1 serving | 291.6 / 19.7 / 41.8 / 5.9 | 291.6 / 19.7 / 41.8 / 5.9 | 9.3 g | +11.6 (+4.1 %) | +2.7 (+15.9 %) | +7.8 (+22.9 %) | −2.1 (−26.2 %) |
| 35 | 365 / 18 / 52 / 9 | 1 serving (whole batch) | 467.2 / 30.0 / 72.9 / 8.6 | 467.2 / 30.0 / 72.9 / 8.6 | 18.6 g | +102.2 (+28.0 %) | +12.0 (+66.7 %) | +20.9 (+40.2 %) | −0.4 (−4.4 %) |
| 36 | 390 / 13 / 66 / 8 | 1 serving | 366.8 / 12.5 / 62.2 / 8.5 | 366.8 / 12.5 / 62.2 / 8.5 | 10.7 g | −23.2 (−5.9 %) | −0.5 (−3.8 %) | −3.8 (−5.8 %) | +0.5 (+6.3 %) |
| 37 | 385 / 20 / 32 / 19 | 1 serving | 430.3 / 23.4 / 30.3 / 24.1 | 430.3 / 23.4 / 30.3 / 24.1 | 4.5 g | +45.3 (+11.8 %) | +3.4 (+17.0 %) | −1.7 (−5.3 %) | +5.1 (+26.8 %) |
| 38 | 340 / 26 / 42 / 8 | 1 serving | 423.4 / 36.2 / 45.4 / 11.4 | 423.4 / 36.2 / 45.4 / 11.4 | 4.3 g | +83.4 (+24.5 %) | +10.2 (+39.2 %) | +3.4 (+8.1 %) | +3.4 (+42.5 %) |
| 39 | 260 / 10 / 28 / 12 | 1 serving | 291.1 / 10.1 / 38.0 / 13.6 | 291.1 / 10.1 / 38.0 / 13.6 | 10.1 g | +31.1 (+12.0 %) | +0.1 (+1.0 %) | +10.0 (+35.7 %) | +1.6 (+13.3 %) |
| 40 | 210 / 8 / 18 / 12 | **per 2 balls** (1 serving) | 354.7 / 9.1 / 49.2 / 14.3 | 177.4 / 4.6 / 24.6 / 7.2 | 2.6 g | −32.6 (−15.5 %) | −3.4 (−42.5 %) | +6.6 (+36.7 %) | −4.8 (−40.0 %) |

## 3. Coverage, measurement completeness, confidence and availability (all 20)

Every proposed line resolves to grams or ml. Nutrient coverage therefore = 100 % of lines for kcal, protein,
carbs and fat. Fiber availability = `estimated` for all 20 because each recipe has at least one fiber-carrying
line; individual zero-fiber lines (salt, water, oil, some spices) do not carry a fiber value. Engine
`confidence` = `calculated` (complete resolution) while every source value is estimate-grade (USDA or
provisional). All new composite ingredients are estimate-grade until labels are recorded.

| # | Lines (count) | Measurement completeness | kcal/P/C/F coverage | Fiber availability | Confidence | Availability (kcal/P/C/F) | Value provenance |
|---|---|---|---|---|---|---|---|
| 21 | 9 | 100 % (all g) | 100 % | estimated (1.1 g batch) | calculated | estimated | eggs/veg USDA; chicken-mince USDA; oil catalog |
| 22 | 8 | 100 % (all g) | 100 % | estimated | calculated | estimated | chicken/butter/spices USDA; **italian-herb-mix provisional** |
| 23 | 7 | 100 % (all g) | 100 % | estimated | calculated | estimated | catalog + USDA egg-free |
| 24 | 7 | 100 % (all g) | 100 % | estimated | calculated | estimated | dry-coconut/oats catalog; egg-white USDA |
| 25 | 8 | 100 % (all g) | 100 % | estimated | calculated | estimated | walnuts/honey USDA; soy-sauce catalog |
| 26 | 7 | 100 % (all g) | 100 % | estimated | calculated | estimated | moringa USDA; chicken catalog |
| 27 | 9 | 100 % (all g) | 100 % | estimated | calculated | estimated | chicken-mince USDA; besan/carrot catalog |
| 28 | 10 | 100 % (all g) | 100 % | estimated | calculated | estimated | **chilli-sauce provisional**; soy-sauce catalog |
| 29 | 11 | 100 % (all g) | 100 % | estimated | calculated | estimated | catalog spices; Kashmiri chilli mapped to chili-powder |
| 30 | 10 | 100 % (all g) | 100 % | estimated | calculated | estimated | **whole-wheat-pasta USDA; tandoori-masala provisional**; curd catalog |
| 31 | 10 | 100 % (all g/ml) | 100 % | estimated | calculated | estimated | **whole-wheat-noodles provisional**; soy-sauce catalog; water 0 |
| 32 | 11 | 100 % (all g/ml) | 100 % | estimated | calculated | estimated | egg/peanut/veg catalog; water 0 |
| 33 | 9 | 100 % (all g) | 100 % | estimated | calculated | estimated | salmon USDA; **mustard-sauce USDA base (label check)**; hung-curd catalog |
| 34 | 9 | 100 % (all g) | 100 % | estimated | calculated | estimated | soya-chunks/potato/ghee catalog |
| 35 | 14 | 100 % (all g/ml) | 100 % | estimated | calculated | estimated | soya/bread/veg catalog; **pav-bhaji-masala provisional** |
| 36 | 11 | 100 % (all g) | 100 % | estimated | calculated | estimated | **chickpeas-cooked USDA**; cooked-rice catalog |
| 37 | 10 | 100 % (all g) | 100 % | estimated | calculated | estimated | paneer/cheese/bread/butter catalog |
| 38 | 5 | 100 % (all g/ml) | 100 % | estimated | calculated | estimated | oats/milk catalog; **whey-protein provisional** |
| 39 | 5 | 100 % (all g/ml) | 100 % | estimated | calculated | estimated | **chia-seeds USDA; vanilla-extract USDA**; milk/cocoa/honey catalog |
| 40 | 5 | 100 % (all g) | 100 % | estimated | calculated | estimated | **dark-chocolate-chips provisional**; peanut-butter/oats/honey catalog; **whey excluded** |

No recipe has an unresolved line, so no recipe falls back to `unavailable`. If a composite label is later found
to differ, the value changes but the measurement stays complete.

## 4. Investigation of the eight material discrepancies

Material = > 20 % difference on energy or protein between engine and source on the comparable basis, or a
serving-basis conflict that makes the source figure unusable as a serving value.

### #21 Meaty Egg Cups — material (+38 % kcal / +43 % P on batch basis)

- **Cause:** the source estimate omits the 60 g chicken mince (240 kcal / 22 P matches eggs + whites + veg + oil
  only; adding mince adds ~86 kcal / 10.4 g P). The explicit vegetable and oil lines add the rest of the gap.
- **Serving basis:** source covers the 4-cup batch, not one cup. Default batch = 331.7 kcal / 31.5 g P for
  4 cups; per serving (2 cups) = 165.9 kcal / 15.8 g P. If source 240 kcal were read as 2 servings, per-serving
  source = 120 kcal / 11 g P — still ~+38 % / +43 % below engine.
- **Decision:** do not use 240/22. Use engine values. D-16.

### #22 Butter Garlic Herb Chicken — material (+20.9 % kcal / +32.5 % P)

- **Cause:** 150 g chicken breast gives ~46.5 g P alone; source 36 g P matches ~115 g chicken. Butter 14.2 g and
  garlic/coriander add the remaining energy.
- **Not a serving error:** 22–#26 all show the same pattern (source protein lower than the listed 150 g chicken),
  so the source macros were likely computed from a smaller chicken portion or a generic estimate.
- **Decision:** engine values: 374.9 kcal / 47.7 g P.

### #24 Coconut Fried Chicken — material (+56.7 % P, kcal +10.9 %)

- **Cause:** 150 g chicken (46.5 g P) + egg white (3.6 g P) vs source 33 g P → source again assumes ~100 g
  chicken. Source carbs are 14 g while the oat + coconut coating gives only 6.9 g C (source probably counted
  more flour/coconut carbohydrate). Fat is close (18.7 vs 20 g).
- **Decision:** engine values; default oats + chilli powder (not breadcrumbs).

### #25 Walnut Honey Chicken — material (+20.1 % kcal / +58.4 % P)

- **Cause:** 150 g chicken (46.5 g P) + walnuts 15 g (2.3 g P) → 50.7 g P vs source 32 g P. Energy gap comes
  from chicken (247 kcal) plus 15 g walnuts (98 kcal) and 21 g honey (64 kcal).
- **Decision:** engine values; walnuts and honey are energy-dense and correctly included.

### #26 Chicken Breast With Drumstick Leaves — material (+26.4 % kcal / +39.7 % P)

- **Cause:** 150 g chicken gives 46.5 g P; moringa 35 g adds 3.3 g P; source 36 g P implies ~105 g chicken.
  Oil 5 g (44 kcal) is included in engine but source fat 9 g suggests less oil.
- **Decision:** engine values.

### #35 Soya Pav Bhaji — material (+28.0 % kcal / +66.7 % P)

- **Cause:** **dry vs cooked soya basis.** 30 g dry soya gives 15.6 g P; source 18 g P matches 30 g **cooked**
  soya (~10 g dry, 5.2 g P). Bread 50 g (6.25 g P), vegetables (8.1 g P) and the 200 g tomato drive carbs
  (72.9 vs 52 g). See `STAGE_P2_HELD_RECIPE_RESOLUTION.md` #35.
- **Decision:** default = 30 g dry → 467.2 kcal / 30.0 g P; alternative cooked-weight basis → 398.2 kcal /
  19.6 g P. Source 18 g P is not accepted on the default basis. D-17.

### #38 High-Protein Chocolate Porridge — material (+24.5 % kcal / +39.2 % P)

- **Cause:** default includes **200 ml whole milk** (126.5 kcal, 6.7 g P, 7.3 g F) and **30 g whey** (120 kcal,
  24 g P). Source macros sit between a water variant and the full milk+whey default. Carbs are close (45.4 vs
  42 g) because oats 40 g + honey 7 g are as expected.
- **Variants (engine):**
  - Default milk + whey: 423.4 / 36.2 / 45.4 / 11.4 (per serving).
  - Water + whey: 296.9 / 29.5 / 35.6 / 4.1.
  - Milk + cocoa 5.4 g + hung curd 100 g (source alternative; curd quantity is not in the source): 412.7 /
    22.3 / 49.5 / 15.6 — **not default**, requires owner-defined curd quantity.
- **Decision:** use default engine values; whey label required; high-protein tag supported (36.2 g).

### #40 Peanut Butter & Chocolate Chip Energy Balls — material (per serving −15.5 % kcal / −42.5 % P)

- **Cause:** the source macros are "per 2 balls" with **whey included** (8 g P / 12 g F). The P2 default is the
  **no-whey** preparation: per 2 balls 177.4 kcal / 4.6 g P / 24.6 g C / 7.2 g F. The optional-whey variant is
  207.4 kcal / 10.6 g P / 25.4 g C / 7.5 g F per 2 balls — closer to the source. Carbs are higher than source
  in both variants (oats 30 g + honey 21 g). Fat is lower without whey/nuts (source 12 g).
- **Serving basis:** the only recipe where the source states a portion ("per 2 balls"); batch = 4 balls = 2
  servings. Confirms `servings: 2` on the source quantities.
- **Decision:** default no-whey 177 / 4.6; optional whey documented separately; no high-protein claim.

### Remaining non-material differences (context)

| # | Difference | Cause |
|---|---|---|
| 23 | kcal +1.1 % but P +34 %; fat −30 % | 150 g chicken; 1 tsp oil gives 5 g fat vs source 15 g |
| 27 | kcal +12 %, P −10.6 %, F +36.9 % | mince 150 g gives 26.1 g P; source 32 g P implies leaner chicken; engine fat 17.8 g (mince 12.2 g + oil) vs source 13 g |
| 28 | kcal +9.6 %, P +41.7 %, fat −28 % | 150 g chicken; sauce-based fat lower than source |
| 29 | kcal +9.7 %, P +38.3 %, C +65 %, fat −32 % | 150 g chicken; 120 g onion + 100 g tomato add carbs; source fat 17 g vs oil 5 g |
| 30 | kcal +2.3 %, P +24 %, others close | 120 g chicken; pasta 50 g dry gives 35.7 g C; source fat 12 g equals engine |
| 31 | kcal +16.3 %, P +45 %, fat −23 % | 120 g chicken; water adds no energy but chicken protein is high; source fat 7 g implies oil/stock fat |
| 32 | kcal −3.2 %, P +10 %, C +40 %, fat −11 % | close; source carbs 12 g suggests a smaller onion/tomato or no water counted |
| 33 | kcal −4.0 %, C −22.7 % | close; source potato salad carbs higher (larger potato or dressing) |
| 34 | kcal +4.1 %, C +22.9 %, P +15.9 % | close; 120 g onion adds carbs; soya 30 g adds 19.7 g P (19.7 rounds to 20) |
| 36 | all ≤ 6 % | close agreement; cup conversions (cooked rice 80 g, chickpeas 82 g) |
| 37 | kcal +11.8 %, F +26.8 % | 56 g bread + 60 g paneer + 15 g cheese + butter 4.75 g gives 24.1 g fat vs source 19 g |
| 39 | kcal +12 %, C +35.7 % | 24 g chia + 21 g honey + milk gives 38 g C vs source 28 g |

### Causes checklist (P2 section 7)

| Possible cause | Which recipes | Finding |
|---|---|---|
| Incorrect serving assumptions | #21, #35, #40 | #21 source omits mince and has no serving basis; #40 source is per 2 balls; #35 dry vs cooked soya |
| Raw vs cooked food states | #35 (soya dry/cooked), #36 (cooked rice vs soaked raw; resolved default cooked) | quantified |
| Missing ingredients | #21 (mince omitted in source estimate) | fixed by explicit lines |
| Unsupported household measurements | #35–#36 cups; #38 scoop; #39–#40 spoons | all converted to grams/ml; engine needs no cup |
| Optional ingredients | #40 whey; #38 stevia/cocoa+curd | resolved by separate variant values |
| Product-specific composition | #22, #24, #25, #28, #30, #33, #38, #40 | wheat-free? no — composites: italian herbs, dry coconut, chilli sauce, tandoori masala, mustard, whey, chocolate chips; provisional |
| Cooking oil quantities | #23, #25–#30, #32–#33 | oil 5 g counted; source fat often higher or lower |
| Legacy nutrient values | #34 soya-chunks, #35, #37 paneer/cheese, #38 whey | existing catalog values used; legacy correction register unchanged |

## 5. Variant calculations (mutually exclusive; never combined)

| # | Default | Alternative | Difference (engine) |
|---|---|---|---|
| 23 | corn flour 7.95 g | rice flour 7.95 g | 333.6 → 331.8 kcal (−1.8); P 46.9 → 47.4 (+0.5); C 10.3 → 9.5 |
| 24 | oats 5 g + chili-powder 1 g | breadcrumbs 5 g + paprika 1 g | not added (paprika not catalogued); breadcrumbs add wheat |
| 27 | besan 7 g + oil 5 g | oats 5 g; ghee 5 g | 319.9 → 314.5 kcal (−5.4); P 28.6 → 27.7 (−0.9); ghee adds milk |
| 29 | oil 5 g | ghee 5 g | 383.9 → 384.7 kcal (+0.8); ghee adds milk allergen |
| 30 | whole-wheat pasta 50 g dry | refined durum pasta 50 g | not catalogued; default keeps fiber 8.3 g/100 g |
| 31 | water 600 ml | low-sodium chicken stock 600 ml | water 0 kcal; stock label-dependent (not added) |
| 33 | hung-curd 15 g + coriander 5 g | 2 % Greek yogurt 15 g + dill 5 g | about −3.6 kcal, −0.45 g fat; dill not added |
| 34 | ghee 5 g | oil 5 g | 291.6 → 290.8 kcal (−0.8); oil drops milk allergen |
| 35 | oil 5 g + whole-wheat bread 50 g | ghee 5 g + atta roti 50 g | ghee adds milk; roti ~+44 kcal and +2.5 g fiber (not catalogued as roti) |
| 37 | butter 4.75 g | ghee 4.75 g | 430.3 → 434.6 kcal (+4.3); both milk |
| 38 | milk + whey (default) | water + whey; milk + cocoa + hung curd 100 g | 423.4 → 296.9 kcal (water); 412.7 kcal / 22.3 P (cocoa+curd) |
| 39 | honey 21 g | maple syrup 21 g | about −9 kcal; maple not added |
| 40 | **no whey (default)** | optional whey 15 g | batch 354.7 → 414.7 kcal; per serving 177.4/4.6 → 207.4/10.6 |
| 35 | 30 g dry soya | 30 g cooked soya (~10 g dry) | batch 467.2/30.0 → 398.2/19.6 |
| 36 | cooked rice 80 g | soaked raw rice (70–100 g dry equivalent) | +138 to +241 kcal; not combined |

## 6. Protein classification (per actual serving, existing internal policy only)

Policy: `finalizeImported` sets `high-protein` when the engine's per-serving protein is available and ≥ 20 g.
This is an internal discovery tag, **not** a formal regulated nutrition claim. Titles are not used as evidence.
Estimated values stay labelled estimated.

| # | Recipe | Protein per serving (raw → engine rounded) | Internal `high-protein` tag | Note |
|---|---|---|---|---|
| 21 | Meaty Egg Cups | 15.8 → 16 g | No | 2-cup serving; batch protein 31.5 g |
| 22 | Butter Garlic Herb Chicken | 47.7 → 48 g | Yes | — |
| 23 | Lemon Fried Chicken | 46.9 → 47 g | Yes | — |
| 24 | Coconut Fried Chicken | 51.7 → 52 g | Yes | — |
| 25 | Walnut Honey Chicken | 50.7 → 51 g | Yes | — |
| 26 | Chicken Breast With Drumstick Leaves | 50.3 → 50 g | Yes | — |
| 27 | Chicken Mince Carrot Balls | 28.6 → 29 g | Yes | snack role still tagged; tag is a nutrient filter |
| 28 | Easy Garlic Chilli Chicken | 49.6 → 50 g | Yes | — |
| 29 | Chicken Bhuna Masala | 49.8 → 50 g | Yes | — |
| 30 | Tandoori Chicken Pasta | 47.2 → 47 g | Yes | — |
| 31 | One-Pot Chicken Noodle Soup | 43.5 → 44 g | Yes | — |
| 32 | Peanut Dhaniya Anda Masala | 17.6 → 18 g | No | 2 eggs |
| 33 | Fried Salmon With Potato Salad | 28.2 → 28 g | Yes | — |
| 34 | Soya Potato Patties | 19.7 → 20 g | **Yes (borderline)** | qualifies only after integer rounding; owner may suppress (D-24) |
| 35 | Soya Pav Bhaji | 30.0 → 30 g | Yes (default 1 serving) | No if split into 2 servings (15 g) or if cooked-soya weight used (19.6 g) |
| 36 | Chickpea Masala Rice | 12.5 → 13 g | No | — |
| 37 | Paneer Cheese Grill Sandwich | 23.4 → 23 g | Yes | breakfast role still tagged |
| 38 | High-Protein Chocolate Porridge | 36.2 → 36 g | Yes | supported by default whey+milk; water variant 29.5 g still ≥ 20; cocoa+curd 22.3 g still ≥ 20 (if curd 100 g) |
| 39 | Chocolate Chia Seed Pudding | 10.1 → 10 g | No | dessert |
| 40 | Peanut Butter & Chocolate Chip Energy Balls | 4.6 → 5 g | No | even with optional whey 10.6 g < 20 g; title renamed |

Summary: **15 tagged, 5 not tagged** (#21, #32, #36, #39, #40); one borderline (#34). No ranking is based on an
unavailable protein value: all 20 resolve protein with `estimated` availability.

## 7. What will be stored (proposal for implementation)

- Application values = engine output from `finalizeImported` at implementation, not the source macros.
- Nutrition per serving = engine serving values (rounded by the engine); fiber included where supported.
- Source macros remain only in this report as reference.
- Legacy 57-record correction register (`STAGE_D3_NUTRITION_CORRECTION_REGISTER.md`) untouched.
- Existing 173 legacy recipe snapshots and 37 Stage D imported recipes untouched.
