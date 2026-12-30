# STAGE P7 — FOOD SAFETY AND TIMING REPORT

Date: 2026-12-29
Scope: safety instructions and timing implementation in staged recipes. Physical cooking and thermometer measurements were **not** performed. All times are estimates. Central allergy and diet safeguards were preserved; fail-closed allergen behavior was not weakened.

## 1. Food safety controls implemented

| Hazard / group | Actual controls in staged recipes | Status |
|---|---|---|
| Poultry (#5, #9, #13, #17, #22, #27, #30, #34) | All eight recipes require **74°C at the centre**; raw chicken handling, board/hand washing and marinade discard cues included. #5 pan-sear default, air-fryer tip still requires 74°C. | Implemented and tested |
| Eggs (#2, #7, #11, #19, #23, #25) | All require **fully set / 71°C**. #11 requires whites AND yolks fully set (source correction). #25 requires fully set, not runny, correcting "soft and moist". #23 states 71°C. | Implemented and tested |
| Fish (#15 tilapia) | **63°C** or opaque/flaky; raw fish board and hand washing; discard raw-contact marinade. | Implemented and tested |
| Prawns (#20) | **63°C**, opaque, firm and pearly; curling alone is not proof; raw prawn hygiene. | Implemented and tested |
| Pressure cooker (#4, #14, #28, #30) | Manufacturer minimum liquid, 2–3 whistles (3 for #14/#28), **full natural pressure release**, never force valve, open safely. | Implemented and tested |
| Dried kidney beans (#4) | Use boiled rajma; raw kidney beans must be boiled thoroughly, not slow-cooked; separate prep if starting dry. | Implemented and tested |
| Cooked rice (#6, #10, #17, #19) | Safely cooled cooked rice or 50 g dry rice soaked 20 min; cool within 1 hour, refrigerate within 2 hours, no >2 hours at room temperature, reheat once to 74°C. | Implemented and tested |
| Dairy / chilled desserts (#6, #12, #18, #22, #26, #31, #32, #35) | Pasteurised dairy cues, keep curd/mousse cold, curd added off heat in #17, no boil after dairy, clean blender/jar. | Implemented and tested |
| Overnight oats (#31) | At least **8 hours / 480 minutes at <=4°C**; never hold at room temperature; not quick; not presented as immediately ready. | Implemented and tested |
| Microwave mug cake (#35) | Microwave-safe mug, do not overfill, 60–75 s, rest 1 minute, use oven mitts, hot mug warning, 10-second steps if wet; centre set. | Implemented and tested |
| Raw salad / no-cook (#33) | Wash cucumber, tomato, coriander; clean hands/utensils; keep raw meat away; check bhuna chana/peanut labels; eat promptly. | Implemented and tested |
| Cross-contamination | Raw meat/fish/egg hygiene notes in relevant steps; separate salad board in #22; discard raw marinade in #5/#15/#22. | Implemented and tested |
| Honey warning | #34 notes honey is not for infants under 1 year. | Implemented |
| Allergen classification | 22 new profiles added; composites and flatbreads fail closed; no restriction removed. | Implemented and tested |

Safety text tests check all poultry contain 74°C, all egg recipes contain 71°C, fish and prawn contain 63°C, pressure-cooker recipes contain natural release and never-force-valve warnings, and specific corrections are present.

## 2. Timing implementation

Rules verified: `timeMin = prepMin + cookMin + restMin`; no time scales with servings; `quick` tag is derived only from `timeMin <= 20`; rest is not double-counted. Schema accepts up to 720 minutes for `timeMin` and `restMin`; minimum `timeMin` remains 5.

| # | Recipe | Prep | Cook | Rest | Total | Quick | Note |
|---|---|---|---|---|---|---|---|
| 1 | soya-keema-bhurji | 5 | 8 | 8 | 21 | no | 8 min hot-water soak |
| 2 | besan-egg-white-omelette-wrap | 5 | 7 | 0 | 12 | yes | |
| 3 | tofu-broccoli-teriyaki | 5 | 10 | 0 | 15 | yes | |
| 4 | rajma-quinoa-khichdi | 5 | 12 | 8 | 25 | no | natural pressure release |
| 5 | tandoori-chicken-tikka-bowl | 5 | 14 | 10 | 29 | no | 10 min fridge marinade |
| 6 | curd-paneer-protein-rice | 6 | 4 | 0 | 10 | yes | cooked rice assumed ready |
| 7 | lemon-coriander-egg-drop-soup | 5 | 7 | 0 | 12 | yes | |
| 8 | soya-oats-upma | 5 | 8 | 8 | 21 | no | dry 30 g soya soak |
| 9 | peri-peri-chicken-sweet-potato | 5 | 15 | 0 | 20 | yes | |
| 10 | kala-chana-pulao | 6 | 16 | 20 | 42 | no | 20 min rice soak; boiled chana ready |
| 11 | spinach-egg-white-shakshuka | 5 | 10 | 0 | 15 | yes | |
| 12 | paneer-capsicum-kadhai | 5 | 10 | 0 | 15 | yes | |
| 13 | zero-oil-chicken-keema-matar | 5 | 15 | 0 | 20 | yes | |
| 14 | moong-dal-paneer-khichdi | 6 | 9 | 8 | 23 | no | natural pressure release |
| 15 | garlic-herb-fish-zucchini | 6 | 9 | 0 | 15 | yes | |
| 16 | tofu-sweet-corn-pepper-fry | 5 | 10 | 0 | 15 | yes | |
| 17 | mushroom-chicken-rice | 6 | 18 | 20 | 44 | no | 20 min rice soak |
| 18 | besan-paneer-chilla-pizza | 6 | 9 | 0 | 15 | yes | |
| 19 | spicy-egg-soya-fried-rice | 5 | 16 | 0 | 21 | no | includes 8 min boil if starting dry soya |
| 20 | andhra-pepper-prawn-fry | 5 | 10 | 0 | 15 | yes | |
| 21 | masoor-dal-spinach-curry | 5 | 15 | 0 | 20 | yes | |
| 22 | chicken-hung-curd-shawarma-bowl | 7 | 13 | 0 | 20 | yes | |
| 23 | oats-egg-white-dosa | 5 | 7 | 0 | 12 | yes | |
| 24 | soya-broccoli-garlic-stir-fry | 5 | 15 | 0 | 20 | yes | includes 8 min boil if starting dry soya |
| 25 | egg-bhurji-whole-wheat-toast | 5 | 5 | 0 | 10 | yes | |
| 26 | paneer-tikka-masala | 6 | 14 | 0 | 20 | yes | |
| 27 | chicken-cabbage-stir-fry | 6 | 12 | 0 | 18 | yes | |
| 28 | foxtail-millet-dal-pongal | 6 | 10 | 8 | 24 | no | natural pressure release |
| 29 | tofu-bhurji-peas-tomatoes | 5 | 8 | 0 | 13 | yes | |
| 30 | chicken-lentil-dal-stew | 7 | 10 | 8 | 25 | no | natural pressure release |
| 31 | peanut-butter-whey-overnight-oats | 5 | 0 | 480 | 485 | no | 8 h refrigeration; schema <=720 |
| 32 | paneer-cocoa-mousse | 5 | 0 | 15 | 20 | yes | 15 min chill included; blender required |
| 33 | roasted-chana-peanut-chaat | 8 | 0 | 0 | 8 | yes | no-cook snack |
| 34 | honey-chilli-chicken-capsicum | 5 | 10 | 0 | 15 | yes | |
| 35 | banana-whey-mug-cake | 3 | 2 | 0 | 5 | yes | 1 min rest is within cook/standing time |

## 3. Time schema and consumer audit

- Actual schema change: `timeMin` max 240 → **720**; `restMin` max 240 → **720**; `prepMin` max 120 and `cookMin` max 120 unchanged.
- No database migration: no recipe `timeMin`/`restMin` row or DB constraint was found; recipe catalog is static TypeScript.
- `ThaliHero` was using `timeMin * 0.35` and remainder for display prep/cook; it now uses stored `prepMin`/`cookMin` when present. This avoids wrong derived times for long-rest recipes.
- Raw minutes (for example "485 min") still display on cards/detail/cookbook; this is honest. A human-readable "8 h 5 min" format is a P8 UI improvement, not a data defect.
- No new time-related crash or filter change was found. Long-rest #31 is excluded from quick/hostel/under-15 filters because `timeMin` is 485, not because of a special case.
- `timeMin` is not scaled when servings change; tests check this at 1, 2, 3, 4 and 6 servings.

## 4. Not verified

No stove, pressure cooker, blender, microwave or refrigerator was operated in this stage. Doneness temperatures are instruction requirements, not measured outcomes. User-facing cooking UI was not physically clicked through; code and tests were inspected only.
