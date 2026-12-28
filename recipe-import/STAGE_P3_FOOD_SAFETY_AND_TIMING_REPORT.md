# STAGE P3 — FOOD SAFETY AND TIMING REPORT

Date: 2026-12-24
Status: **Safety and timing implemented in recipe records; physical cooking verification is NOT VERIFIED.**

## 1. Safety corrections implemented

| # | Recipe id | Implemented safety / handling requirement |
|---|---|---|
| 21 | meaty-egg-cups | Step 1 explicitly cooks 60 g chicken mince to **74°C** and cools it before filling cups; raw-mince hygiene and separation from ready-to-eat vegetables/egg; finish bake checks egg **71°C** and chicken **74°C**; browning/set top alone is not a doneness test. |
| 22 | butter-garlic-herb-chicken | Thickest part of breast reaches **74°C**; golden colour/time not proof; raw-poultry hand/board hygiene. |
| 23 | lemon-fried-chicken | Marinate in fridge, discard leftover marinade; strips reach **74°C** at centre; crisp crust not proof. |
| 24 | coconut-fried-chicken | Raw egg white/chicken kept separate from cooked food; tenders reach **74°C** at centre; golden crumb not proof. |
| 25 | walnut-honey-chicken | Chicken reaches **74°C before sauce is added**; soy allergen cue; honey handling. |
| 26 | chicken-breast-drumstick-leaves | Chicken reaches **74°C**; moringa washed; time/tenderness not sole proof. |
| 27 | chicken-mince-carrot-balls | Raw-mince hygiene note; thickest meatball centre reaches **74°C**; turn balls so all sides heat; browning not a doneness test. |
| 28 | garlic-chilli-chicken | Cook every chicken cube to **74°C before sauces**; high-heat browning does not cook centre; use medium-high not scorching. |
| 29 | chicken-bhuna-masala | Boneless pieces stated; chicken reaches **74°C**; oil separation not proof; bone-in needs longer. |
| 30 | tandoori-chicken-pasta | Marinate raw chicken/curd in fridge; separate pot for pasta; seared chicken centre reaches **74°C**; char marks not proof; raw-contact hygiene. |
| 31 | chicken-noodle-soup | Simmer until chicken reaches **74°C** at centre before serving; time alone not proof for thick pieces. |
| 32 | peanut-dhaniya-anda-masala | Boil eggs **10–12 minutes** (fully set, centre above **71°C**); cool in cold water; no soft-boiled eggs; reheat until steaming; peanut/chilli handling note. |
| 33 | fried-salmon-potato-salad | Salmon centre **63°C**; potato salad made first and kept separate from raw fish/boards; wash hands after fish; mustard label note. |
| 34 | soya-potato-patties | Boil soya 8 minutes; pan-roast until hot through; serve hot; cool within 2 hours, refrigerate, reheat until steaming; ghee (milk) note. |
| 35 | soya-pav-bhaji | Boil soya 8 minutes; cook thick and hot; cool within 2 hours and refrigerate; reheat until steaming; masala label check. |
| 36 | chickpea-masala-rice | Boiled chickpeas and cooked rice only; rice rules: cool within 1 hour, refrigerate within 2 hours, never above 2 hours at room temperature, reheat to **74°C** once; no mixed dry/soaked/cooked base. |
| 37 | paneer-cheese-grill-sandwich | Grill until filling is steaming hot and cheese melts; serve hot; milk/wheat allergens. |
| 38 | chocolate-protein-porridge | Cool 1 minute off heat before adding whey; whey/milk allergen and label cue; reheat gently without boiling. |
| 39 | chocolate-chia-pudding | Chill **at least 2 hours** (up to overnight); not ready in 5 minutes; keep refrigerated, serve cold. |
| 40 | peanut-butter-choc-chip-balls | No-bake; refrigerate **20 minutes** to firm; keep refrigerated; peanut hygiene; chips may contain milk/soy; whey tip warns nutrition/allergens differ. |

Counts: 12 temperature/method-critical recipes (#21–#31, #33) and 8 handling/storage/chilling-cue recipes
(#32, #34–#40); all 20 recipes carry at least one updated safety/handling cue.

**Internal temperature rules verified in text/tests:** poultry **74°C** (11 recipes using chicken breast or
mince), fish **63°C** (#33), egg **71°C** (#21; #32 full boil 10–12 minutes). Mixed egg + chicken (#21) meets
the poultry requirement at 74°C as well as egg 71°C. No step relies only on browning or elapsed time.
No unsupported shelf-life claims were added; tests check absence of “keeps for N days/weeks” wording and the
tests/guidance use immediate cooling/refrigeration time windows, not arbitrary shelf life.

## 2. Timing fields (actual) and quick-tag status

`prepMin + cookMin + restMin` equals `timeMin` for all 20 recipes. Quick tag is derived by the engine at
`timeMin <= 20`: **11 new recipes are quick**, **9 are not**. Cooking/marination/chilling durations are fixed
text and are not scaled by serving count.

| # | Recipe id | Prep | Cook | Rest / chill | Total `timeMin` | Quick? | Timing note |
|---|---|---|---|---|---|---|---|
| 21 | meaty-egg-cups | 8 | 22 | 2 | 32 | No | mince cook + bake + 2-min rest |
| 22 | butter-garlic-herb-chicken | 6 | 10 | 0 | 16 | Yes | — |
| 23 | lemon-fried-chicken | 5 | 8 | 10 | 23 | No | 10-min fridge marination included |
| 24 | coconut-fried-chicken | 6 | 14 | 0 | 20 | Yes | — |
| 25 | walnut-honey-chicken | 8 | 12 | 0 | 20 | Yes | — |
| 26 | chicken-breast-drumstick-leaves | 5 | 10 | 0 | 15 | Yes | — |
| 27 | chicken-mince-carrot-balls | 8 | 12 | 0 | 20 | Yes | — |
| 28 | garlic-chilli-chicken | 6 | 14 | 0 | 20 | Yes | cook-through time corrected |
| 29 | chicken-bhuna-masala | 8 | 22 | 0 | 30 | No | — |
| 30 | tandoori-chicken-pasta | 6 | 14 | 10 | 30 | No | 10-min fridge marination included |
| 31 | chicken-noodle-soup | 7 | 18 | 0 | 25 | No | — |
| 32 | peanut-dhaniya-anda-masala | 8 | 12 | 0 | 20 | Yes | egg boil + masala (pre-boiled shortcut noted) |
| 33 | fried-salmon-potato-salad | 8 | 17 | 0 | 25 | No | potatoes + salmon |
| 34 | soya-potato-patties | 8 | 10 | 0 | 18 | Yes | soya boil + roast |
| 35 | soya-pav-bhaji | 10 | 15 | 0 | 25 | No | soya boil + bhaji |
| 36 | chickpea-masala-rice | 8 | 12 | 0 | 20 | Yes | cooked rice/chickpea base |
| 37 | paneer-cheese-grill-sandwich | 6 | 6 | 0 | 12 | Yes | — |
| 38 | chocolate-protein-porridge | 3 | 6 | 1 | 10 | Yes | 1-min cool before whey |
| 39 | chocolate-chia-pudding | 5 | 0 | **125** | **130** | No | 5-min rest + 120-min chill; long-chill not immediate |
| 40 | peanut-butter-choc-chip-balls | 10 | 0 | 20 | 30 | No | 20-min refrigeration |

## 3. Schema compatibility (#39)

- Changed only `timeMin` max **120 → 240** and `restMin` max **120 → 240** in `src/lib/data/schemas.ts`.
  `prepMin`/`cookMin` and all other schema fields are unchanged. #39 uses `timeMin: 130`, `restMin: 125`.
- Checked consumers/validators: recipe schema validation; engine list/filter/ranking code uses integer
  `timeMin` without a 120 cap; search time filters compare numbers; taxonomy sorting compares numbers; UI
  display formatting uses integer minutes; recipe data is not persisted in a database requiring a migration.
  No migration, schema rework, unrelated change or persistence change was introduced.
- #39 is **not** tagged quick (`timeMin 130 > 20`); `mealRoleAllowsContext("meal")` returns false and
  `mealRoleAllowsContext("dinner")` false; dessert context returns true. Tests verify these and the timing sum.
- All step `durationMin` values are ≤ recipe `timeMin` (covered by existing dataset test); the 2-hour chill is
  in `restMin` and illustrated in step text, not advertised as active cooking time.

## 4. Storage, cross-contamination and uncertainty

- Raw meat/fish/egg handling notes are present for the relevant recipes; #33 explicitly separates ready-to-eat
  potato salad from raw salmon; #21 separates raw mince from vegetables/egg; #36 carries cooked-rice rules.
- No shelf-life duration such as “3 days” or “1 week” is stated in any new recipe.
- **NOT VERIFIED:** actual cooking, thermometer calibration, real-world cooling/refrigeration performance and
  authenticated Gemini/cooking verification were not performed. Recourse relies on owner/kitchen verification
  and Stage P5.
