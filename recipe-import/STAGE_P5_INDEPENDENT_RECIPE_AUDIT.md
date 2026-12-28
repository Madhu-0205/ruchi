# STAGE P5 — INDEPENDENT RECIPE AUDIT

Date: 2026-12-26
Scope: independent review of recipes #21–#40 against `recipe-import/protein-recipes-21-40.md`.
Method: direct read of `src/lib/data/recipes-m.ts` against the source document, plus the Stage P3 reports.
No recipe was edited in Stage P5.

## 1. Baseline verified

| Item | Expected | Actual | Status |
|---|---|---|---|
| Branch / HEAD | — | `main` / `1e49ff3` ("Simplify Supabase auth error classification") | PASS |
| Working tree | preserved | 71 `git status --short` entries (P3 + P4 work preserved) | PASS |
| Recipes | 230 | 230 | PASS |
| Canonical ingredients | 162 | 162 | PASS |
| Registered recipe images | 230 | 230 manifest entries | PASS |
| WebP files in `public/food/` | 232 (230 referenced + 2 pre-existing unreferenced) | 232 | PASS |
| Automated tests | 1,736 passing + 1 skipped | 1,736 passed + 1 skipped (119 files passed, 1 skipped) | PASS |
| TypeScript / ESLint / production build | pass | exit 0 / exit 0 / exit 0 | PASS |

Reports read: Stage P3 (final acceptance, food safety and timing, canonical ingredient evidence, image handoff register, nutrition/serving verification, recommendation report, regression), Stage P4 (all 8 reports + contact sheet), Stage D.3 (final acceptance, owner verification, plus the D.3 nutrition correction register). Stage D.3 remains **NOT FULLY ACCEPTED** per its own final acceptance.

## 2. Specific confirmations requested

| # | Requirement | Actual in `recipes-m.ts` | Status |
|---|---|---|---|
| 21 | Meaty Egg Cups retain the approved 74 °C finished mixed-poultry preparation instruction | Step 1 cooks 60 g chicken mince "until no pink remains and the centre reaches 74°C", cools 5 minutes; step 4 checks 71 °C egg and 74 °C chicken; both step safety notes state poultry 74 °C and egg 71 °C and that a set top is not a doneness test | PASS |
| 35 | Soya Pav Bhaji retains 30 g uncooked soya chunks | Ingredient line `soya-chunks 30 g`; step 1 says "Boil the 30 g uncooked soya chunks in salted water for 8 minutes"; water 100 ml; no 30 g protein claim in text; title "Soya Pav Bhaji"; tags only `healthy` | PASS |
| 40 | Peanut Butter & Chocolate Chip Energy Balls use the no-whey default and no unsupported high-protein claims | Default lines: peanut-butter 16 g, oats 30 g, honey 21 g, dark-chocolate-chips 14 g, milk 5 g. **No whey line.** Steps do not use whey; whey appears only in a beginner tip that says it is optional, not part of the default, and changes nutrition/allergens. Title has no "High-Protein". Tags: `healthy` only (not `high-protein`). 4 balls per batch, 2 per serving, 20-minute chill | PASS |

## 3. Per-recipe audit (#21–#40)

Legend: **Match** = method, ingredients and defaults match the source as implemented in Stage P3 (approved defaults noted); all times mean `prepMin + cookMin + restMin = timeMin`.

| # | Recipe id | Source → implemented | Method / equipment | Food safety | Status |
|---|---|---|---|---|---|
| 21 | meaty-egg-cups | 2 eggs + 2 egg whites → 2 eggs (count) + 66 g egg-white; 60 g mince; spinach 20 g + capsicum 20 g; oil 5 g; salt, pepper, oregano. Default mince only (no ham/sausage). 4 cups / 2 servings (estimated). Source ~20 min; implemented 32 (prep 8, cook 22, rest 2). | Pan + 6-cup muffin tray or ramekins, oven/air-fryer 180 °C for 15–18 min (air-fry 12–15). | Mince 74 °C before filling; cool 5 min; finish 71 °C egg / 74 °C chicken; raw-mince hygiene; separation from veg/egg. | PASS |
| 22 | butter-garlic-herb-chicken | 150 g breast; butter 14.2 g; garlic 9 g; italian-herb-mix 0.5 g (oregano/thyme/basil); pepper, salt; coriander 5 g (parsley/coriander default); lemon 25 g. Source ~15 min; implemented 16. | Skillet sear 4–5 min/side; garlic/herbs last 1–2 min; lemon finish. Stove, pan. | Thickest part 74 °C; colour/time not enough; raw-poultry hygiene. | PASS |
| 23 | lemon-fried-chicken | 150 g strips; lemon 15 g (juice + zest in method); corn-flour 7.95 g (rice-flour swap in tip); ginger-garlic 4 g; pepper, salt; oil 5 g. Source ~20 min; implemented 23 (includes 10 min fridge marination). | Marinate 10 min; dust; pan-fry ~4 min/side. Stove, pan. | Fridge marinate; discard marinade; strips 74 °C. | PASS |
| 24 | coconut-fried-chicken | 150 g breast tenders; egg-white 33 g; dry-coconut 12 g; oats 5 g; chili-powder 1 g; salt; oil 5 g. Source ~20 min; implemented 20. | Egg-white dip → coconut-oat coat; pan-sear 12–14 min or air-fry 190 °C 12–14. Stove, pan. | Raw egg/chicken separation; centre 74 °C. | PASS |
| 25 | walnut-honey-chicken | 150 g cubes; walnuts 15 g (toasted); honey 21 g; soy-sauce 16 g; garlic 3 g; oil 5 g; chilli-flakes 1 g; spring-onion 15 g. Source ~20 min; implemented 20. | Toast walnuts; sear chicken; glaze 2 min; toss walnuts/spring onion. Stove, pan. | Chicken 74 °C before sauce; soy allergen cue; honey handling. | PASS |
| 26 | chicken-breast-drumstick-leaves | 150 g breast; moringa-leaves 35 g ("1 cup", estimate); ginger-garlic 4 g; turmeric 1.5 g; black-pepper 2 g; oil 5 g; salt. Source ~15 min; implemented 15. | One-pan sauté; cover 3–4 min to wilt leaves. Stove, pan. | 74 °C checked twice; moringa washed; leftovers guidance. | PASS |
| 27 | chicken-mince-carrot-balls | 150 g mince; carrot 55 g; onion 10 g; ginger-garlic 4 g; besan 7 g (source: oats/besan); garam-masala 1 g; salt; coriander 5 g; oil 5 g. 6–8 balls; yield 8 pieces (estimated). Source ~20 min; implemented 20. | Pan-sear 12–13 min turning, or air-fry 180 °C 12–15. Stove, pan. | Raw-mince hygiene; thickest ball 74 °C; browning not proof. | PASS |
| 28 | garlic-chilli-chicken | 150 g cubes; garlic 9 g; green-chili 10 g (2); capsicum 40 g + onion 40 g; soy-sauce 16 g; chilli-sauce 6.5 g; pepper, salt; oil 5 g. Source ~15 min; implemented 20. | High-heat sear, aromatics 2–3 min, sauces at end. Stove, pan. | Every cube 74 °C before sauce; soy/chilli-sauce label cue. | PASS |
| 29 | chicken-bhuna-masala | 150 g chicken pieces (default boneless chicken breast, stated in step 3); onion 120 g; tomato 100 g (puree); ginger-garlic 4 g; coriander-powder 1.4 g; turmeric 1.5 g; chili-powder 2 g ("Kashmiri red chilli powder or regular chilli powder"); garam-masala 1 g; kasuri-methi 1 g; oil 5 g; salt. Source ~25 min; implemented 30. | Onion brown; bhuna masala; cover 12–15 min; finish kasuri methi. Stove, pan. | Chicken 74 °C; oil separation not proof; boneless stated, bone-in needs longer. | PASS |
| 30 | tandoori-chicken-pasta | 120 g chicken; whole-wheat-pasta 50 g dry; curd 31 g; tandoori-masala 2.3 g; tomato 120 g (puree); garlic 3 g; oil 5 g; oregano 0.5 g; chilli-flakes 0.5 g; salt. Source ~20 min; implemented 30 (includes 10 min marination). | Marinate; boil pasta al dente; sear chicken; sauce and toss. Stove, pan, pot. | Fridge marinade; separate raw handling; chicken 74 °C; wheat/milk label cues. | PASS |
| 31 | chicken-noodle-soup | 120 g chicken; whole-wheat-noodles 35 g; water 600 ml (source: 2.5 cups stock/water; stock swap in tip); carrot 40 g + cabbage 40 g; ginger-garlic 4 g; soy-sauce 5.3 g; pepper 0.5 g; spring-onion 15 g; salt. Source ~20 min; implemented 25. | Simmer 10 min, noodles 4–5 min. Stove, pot. | Chicken 74 °C at centre before serving; noodle label cue. | PASS |
| 32 | peanut-dhaniya-anda-masala | 2 eggs (count); peanut 8 g; coriander 20 g + green-chili 5 g + ginger 5 g (paste); onion 80 g; tomato 100 g; turmeric 1.5 g; oil 5 g; salt; water 120 ml. Source ~15 min; implemented 20. | Boil eggs 10–12 min; sauté base; green paste; coat eggs. Stove, pan, pot. | Eggs fully set (>71 °C); no soft-boiled; reheat until steaming; peanut/chilli hygiene. | PASS |
| 33 | fried-salmon-potato-salad | 120 g salmon; potato 100 g; hung-curd 15 g; mustard-sauce 2.5 g; coriander 5 g (source dill/coriander; default coriander); lemon 15 g; pepper 0.5 g; salt; oil 5 g. Source ~20 min; implemented 25. | Boil potatoes; make salad first; pan-sear salmon 3–4 min/side. Stove, pan, pot. | Salmon 63 °C; salad separated from raw fish; mustard label cue. | PASS |
| 34 | soya-potato-patties | 30 g soya chunks; potato 100 g; onion 120 g; garlic 3 g; green-chili 5 g; coriander-powder 1.4 g; garam-masala 2 g; ghee 5 g; salt. 4 patties (estimated). Source ~15 min; implemented 18. | Boil soya 8 min; grind/mash; pan-roast 5 min/side. Stove, pan, pot. | Boil and heat through; serve hot; cooling/reheating; ghee (milk) note. | PASS |
| 35 | soya-pav-bhaji | **30 g uncooked soya chunks**; tomato 200 g; onion 120 g; cauliflower 50 g; carrot 55 g; capsicum 40 g; peas 40 g; ginger-garlic 4 g; pav-bhaji-masala 7.5 g; oil 5 g; lemon 15 g; whole-wheat-bread 50 g (2 small pav); water 100 ml; salt. 1 serving. Source ~20 min; implemented 25. | Boil/mince soya; cook vegetables; mash bhaji; toast pav. Stove, pan, pot. | Soya boiled 8 min; thick and hot; cooling/reheating; masala label cue. | PASS |
| 36 | chickpea-masala-rice | cooked-rice 80 g (½ cup cooked) + chickpeas-cooked 82 g (½ cup boiled) — default cooked bases only, no dry/soaked mix; onion 100 g; tomato 100 g; ginger-garlic 4 g; cumin 2.1 g; turmeric 1.5 g; garam-masala 2 g; oil 5 g; salt; coriander 5 g. Yield ~380 g bowl. Source ~20 min; implemented 20. | One pot: masala, chickpeas, fold rice. Stove, pot. | Cooked-rice handling rules (cool ≤1 h, fridge ≤2 h, reheat once to 74 °C). | PASS |
| 37 | paneer-cheese-grill-sandwich | whole-wheat-bread 56 g (2 slices); paneer 60 g; cheese 15 g; onion 20 g; capsicum 20 g; oregano 0.5 g; chilli-flakes 0.5 g; black-pepper 0.5 g; butter 4.75 g; salt 0.5 g. Source ~12 min; implemented 12. | Mix filling; fill; tawa grill ~3 min/side. Stove, pan. | Filling steaming hot and melted; milk/wheat cues. | PASS |
| 38 | chocolate-protein-porridge | oats 40 g; milk 200 ml (default milk, not water); whey-protein 30 g (default; cocoa+curd alternative not default); honey 7 g; salt 0.2 g. Source ~10 min; implemented 10. | Simmer 5–6 min; cool 1 min off heat; whisk whey/honey. Stove, pot. | Add whey off heat; milk/whey allergen and label cue; reheat gently. | PASS |
| 39 | chocolate-chia-pudding | chia-seeds 24 g; milk 150 ml; cocoa-powder 5.4 g; honey 21 g (default honey, not maple); vanilla-extract 1.2 g. Source ~5 min prep + chill; implemented 130 min total (prep 5, rest 125). | Whisk, rest 5 min, chill ≥2 h. No equipment. | Not a 5-minute dessert; keep refrigerated; serve cold. | PASS |
| 40 | peanut-butter-choc-chip-balls | peanut-butter 16 g; oats 30 g; honey 21 g; dark-chocolate-chips 14 g; milk 5 g. **No whey in default** (optional tip only). 4 balls / 2 servings; 2 balls per serving. Source ~10 min; implemented 30 (10 prep + 20 chill). | Mix, fold chips, roll 4 balls, chill 20 min. No equipment. | Keep refrigerated; peanut hygiene; chips may contain milk/soy; whey tip warns changes. | PASS |

## 4. Differences between source and implementation (all recorded in Stage P3)

1. **Quantity estimates:** source cup/spoon amounts converted to grams/ml using the catalog conversions (e.g. 1 tbsp butter 14.2 g, 1 tbsp honey 21 g, 1 cup moringa 35 g, ½ cup carrot 55 g). These are estimates; no measured yields exist.
2. **Approved defaults:** #21 mince only (no ham/sausage); #24 oats (not breadcrumbs); #23 corn-flour (rice-flour swap in tip); #27 besan (source oats/besan); #30 whole-wheat pasta; #31 water/stock swap in tip; #33 hung curd + coriander + mustard-sauce; #34 ghee; #35 whole-wheat bread as pav; #36 cooked rice/chickpeas; #38 milk + whey; #39 honey; #40 no whey. All match the Stage P2/P3 approved defaults and the P3 image handoff.
3. **Times:** some source "~X min" values are lower than the implemented totals (#21 20→32, #23 20→23, #29 25→30, #31 20→25, #33 20→25, #34 15→18). The implemented values include prep, cook and rest/chill and are consistent with `prepMin + cookMin + restMin`. They are estimates, not measured.
4. **Safety additions:** Stage P3 added explicit internal temperatures, resting/cooling and hygiene cues that the source does not state (see `STAGE_P3_FOOD_SAFETY_AND_TIMING_REPORT.md`). These are additions for safety, not contradictions.
5. **No silent change:** no ingredient line, default, quantity, step or safety text was modified in Stage P5.

## 5. Image correspondence

All 20 recipes have a registered image at `/food/<recipe-id>.webp` whose alt text and visible contents match the implemented default and the handoff register. Reviewed in Stage P4; owner visual approval is **NOT GIVEN** and is requested in Section 2 of this stage.

## 6. Observation (outside the 20-recipe scope)

- Legacy recipe `masala-omelette` has description "The 8-minute breakfast that never misses." while its listed total time is 10 min. Pre-existing text mismatch, not changed (no requirement to edit legacy recipe copy; reported for owner decision).

## 7. Result

Independent recipe authenticity audit of #21–#40 against the source document: **PASS**. No ingredient was silently changed. Physical cooking validation: **NOT VERIFIED** (no cooking performed).
