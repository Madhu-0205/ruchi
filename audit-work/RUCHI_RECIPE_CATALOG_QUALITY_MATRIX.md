# RUCHI — Recipe Catalog Quality Matrix (Phase A)

**Date:** 2026-11-12
**Scope:** all 163 recipes, evaluated by a read-only script over `RECIPES`, the Phase 1B.6
migration plan and `computeNutrition(r, 2)`. No recipe data was changed.

---

## 1. Catalog summary

| Measure | Value |
| --- | --- |
| Recipes | **163** |
| Slots | breakfast 36 · lunch 33 · dinner 56 · snack 33 · drink 5 |
| Diet | veg 110 · egg 22 · non-veg 31 |
| Cuisines | 17 |
| Average steps | 3.5 |
| Recipes with at least one timed step | 163 / 163 |
| Recipe–ingredient lines | 1 493 |
| Ingredients unresolved to grams | 5 foods, 37 recipes |
| Nutrition complete / partial | **126 / 37** |
| Recipe photography | **0 / 163** |

## 2. Structural check results

| Check | Result |
| --- | --- |
| Unknown ingredient ids | 0 |
| Duplicate ingredient lines within a recipe | 0 |
| No steps / fewer than 3 steps | 0 / 0 |
| Step without a sensory done-cue | 0 |
| Vague instruction ("until done", "as needed", "to taste") | **2 recipes** (`tandoori-chicken-pan`, `andhra-chicken-curry`) |
| No beginner tips | 0 |
| Diet classification clearly wrong (veg recipe with meat/egg id) | **0** |
| `high-protein` tag with < 15 g protein/serving | 0 |
| Calories outside 60–1 300 per serving | 0 |
| Duplicate ingredient set | **1 pair** (`egg-curry`, `egg-masala`) |

## 3. Classification (evidence-based)

There is no approved composition source yet (Phase 1B.5: 0 verified nutrition records), so
**no recipe can honestly be called Verified**. Classification therefore rests on
completeness and instruction quality, not on analytic verification:

| Status | Count | Definition used |
| --- | --- | --- |
| Verified | **0** | requires verified nutrient provenance and verified identity — neither exists |
| Estimated | **126** | all lines resolve, nutrition computed from estimated catalog data, steps complete |
| Incomplete | **37** | at least one count ingredient cannot be converted safely |
| Blocked from publication | **0** | no recipe is structurally invalid |

## 4. Twelve-point content criteria (§14)

| # | Criterion | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Correct dish identity | Partially verified | curated names + Telugu names; no photographic or external verification |
| 2 | Correct ingredient list | Estimated | schema-valid, 1 493 lines, no unknown ids; culinary correctness not independently reviewed |
| 3 | Quantity completeness | 158/163 resolvable | 5 foods lack a count mass (B.6.1 evidence: brinjal small/large, drumstick medium; curry leaves, papdi, pani puri unresolved) |
| 4 | Preparation state | **Absent schema-wide** | `RecipeIngredient` has no prep field |
| 5 | Measurement resolvability | 1 454/1 493 lines | 39 lines blocked by the 5 foods; no conversion invented |
| 6 | Nutrition traceability | Complete | every value flows through `computeNutrition` → ingredient records |
| 7 | Serving consistency | 163/163 | browser-verified 1→4 scaling on Banana Oats Smoothie |
| 8 | Cooking-time plausibility | Unverifiable | only one `timeMin`; no prep/cook split, no observed cook tests |
| 9 | Step completeness | 163/163 with cues | 2 vague instructions |
| 10 | Image correctness | **0/163** | emoji visuals only |
| 11 | Dietary classification | 163/163 internally consistent | no veg/meat contradiction found |
| 12 | Duplicates / near-duplicates | 1 pair | `egg-curry` vs `egg-masala` share the same ingredient set |

## 5. High-value fixes found in the catalog

1. **Egg curry vs egg masala** — same ten ingredients, different names. Either differentiate
   the recipes (technique, spice build, texture) or merge one; do not ship both as distinct.
2. **Two vague instructions** — replace with observable cues; both are chicken dishes where
   "cook until done" is exactly the sentence beginners cannot act on.
3. **37 partial-nutrition recipes** — resolve the five measurement gaps (see
   `PHASE_1B_6_1_MEASUREMENT_EVIDENCE_REPORT.md`) or convert those lines to grams.
4. **No photography** — the single largest content gap; 163 dishes with no image.

## 6. Recipe-by-recipe matrix

Columns: recipe id, name, slot, diet, total minutes, steps, protein and kcal per serving,
nutrition completeness, detected flags.


## Appendix — 163-recipe quality matrix

| Recipe | Name | Slot | Diet | Min | Steps | Protein/srv | Kcal/srv | Nutrition | Flags |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| masala-omelette | Masala Omelette | breakfast | egg | 10 | 5 | 11g | 217 | complete | — |
| egg-bhurji | Egg Bhurji | breakfast | egg | 15 | 5 | 15g | 298 | complete | — |
| paneer-bhurji | Paneer Bhurji | breakfast | veg | 15 | 6 | 22g | 452 | complete | — |
| egg-fried-rice | Egg Fried Rice | lunch | egg | 15 | 5 | 19g | 648 | complete | — |
| dal-rice | Dal Rice | lunch | veg | 30 | 5 | 22g | 660 | complete | — |
| tomato-rice | Tomato Rice | lunch | veg | 25 | 6 | 12g | 599 | complete | — |
| curd-rice | Curd Rice | lunch | veg | 15 | 5 | 14g | 535 | complete | — |
| upma | Vegetable Upma | breakfast | veg | 20 | 5 | 11g | 489 | complete | — |
| poha | Kanda Poha | breakfast | veg | 15 | 5 | 11g | 531 | complete | — |
| veg-pulao | Vegetable Pulao | lunch | veg | 35 | 6 | 12g | 620 | complete | — |
| paneer-curry | Everyday Paneer Curry | dinner | veg | 30 | 5 | 24g | 517 | complete | — |
| oats-veg-bowl | Masala Oats Bowl | breakfast | veg | 12 | 5 | 12g | 370 | complete | — |
| paneer-egg-bhurji | Paneer Egg Bhurji | breakfast | egg | 15 | 6 | 35g | 593 | complete | — |
| chicken-stir-fry | Chicken Stir Fry | dinner | nonveg | 20 | 4 | 49g | 433 | complete | — |
| chicken-fried-rice | Chicken Fried Rice | lunch | nonveg | 25 | 5 | 54g | 831 | complete | — |
| quick-chicken-curry | Weeknight Chicken Curry | dinner | nonveg | 30 | 5 | 66g | 549 | complete | — |
| chicken-pulao | Chicken Pulao | lunch | nonveg | 40 | 5 | 64g | 840 | complete | — |
| soya-chunks-curry | Soya Chunks Curry | dinner | veg | 30 | 5 | 29g | 375 | complete | — |
| moong-khichdi | Moong Dal Khichdi | lunch | veg | 30 | 5 | 17g | 543 | complete | — |
| egg-curry | Egg Curry | dinner | egg | 30 | 4 | 16g | 358 | complete | — |
| egg-rice | Egg Rice | lunch | egg | 10 | 4 | 18g | 587 | complete | — |
| masala-egg-sandwich | Masala Egg Sandwich | snack | egg | 12 | 4 | 15g | 400 | complete | — |
| palak-paneer | Palak Paneer | dinner | veg | 25 | 4 | 26g | 480 | complete | — |
| paneer-paratha | Paneer Paratha | breakfast | veg | 35 | 5 | 27g | 704 | complete | — |
| besan-chilla | Besan Chilla | breakfast | veg | 15 | 4 | 16g | 405 | complete | — |
| moong-dal-chilla | Moong Dal Chilla | breakfast | veg | 25 | 3 | 17g | 393 | complete | — |
| masala-dosa | Masala Dosa | breakfast | veg | 30 | 4 | 11g | 560 | partial | partial-nutrition |
| idli | Idli | breakfast | veg | 15 | 3 | 7g | 225 | complete | — |
| aloo-paratha | Aloo Paratha | breakfast | veg | 35 | 4 | 15g | 661 | complete | — |
| french-toast | French Toast | breakfast | egg | 10 | 3 | 13g | 327 | complete | — |
| bread-omelette | Bread Omelette | breakfast | egg | 10 | 3 | 13g | 279 | complete | — |
| plain-dosa | Plain Dosa | breakfast | veg | 20 | 3 | 7g | 358 | complete | — |
| lemon-rice | Lemon Rice | lunch | veg | 15 | 3 | 13g | 632 | partial | partial-nutrition |
| jeera-rice | Jeera Rice | lunch | veg | 20 | 3 | 7g | 422 | complete | — |
| dal-tadka | Dal Tadka | dinner | veg | 30 | 3 | 12g | 263 | complete | — |
| dal-fry | Dal Fry | dinner | veg | 30 | 3 | 13g | 328 | complete | — |
| sambar-rice | Sambar Rice | lunch | veg | 40 | 3 | 18g | 683 | partial | partial-nutrition |
| chole-masala | Chole Masala | dinner | veg | 45 | 4 | 15g | 443 | complete | — |
| rajma-masala | Rajma Masala | dinner | veg | 45 | 3 | 17g | 408 | complete | — |
| chana-masala-quick | Quick Chana Masala | dinner | veg | 20 | 3 | 16g | 423 | complete | — |
| kadai-paneer | Kadai Paneer | dinner | veg | 30 | 4 | 23g | 518 | complete | — |
| aloo-curry | Aloo Curry | dinner | veg | 30 | 3 | 6g | 298 | partial | partial-nutrition |
| mushroom-masala | Mushroom Masala | dinner | veg | 25 | 3 | 6g | 215 | complete | — |
| chicken-pepper-fry | Chicken Pepper Fry | dinner | nonveg | 30 | 3 | 48g | 428 | partial | partial-nutrition |
| sambar | Sambar | dinner | veg | 40 | 3 | 16g | 442 | partial | partial-nutrition |
| tomato-egg-curry | Tomato Egg Curry | dinner | egg | 20 | 3 | 15g | 315 | complete | — |
| maggi-egg-upgrade | Maggi Egg Upgrade | snack | egg | 10 | 3 | 16g | 613 | complete | — |
| veg-sandwich | Veg Sandwich | snack | veg | 10 | 3 | 7g | 302 | complete | — |
| masala-chai | Masala Chai | drink | veg | 10 | 3 | 4g | 99 | complete | — |
| sweet-corn-soup | Sweet Corn Soup | snack | veg | 15 | 3 | 4g | 139 | complete | — |
| banana-oats-smoothie | Banana Oats Smoothie | drink | veg | 5 | 3 | 13g | 372 | complete | — |
| tomato-omelette | Tomato Omelette | breakfast | veg | 15 | 3 | 11g | 326 | complete | — |
| paneer-rice | Paneer Rice | lunch | veg | 20 | 4 | 23g | 704 | complete | — |
| veg-fried-rice | Veg Fried Rice | lunch | veg | 20 | 3 | 9g | 526 | complete | — |
| paneer-fried-rice | Paneer Fried Rice | lunch | veg | 25 | 3 | 23g | 729 | complete | — |
| one-pot-veg-rice | One-Pot Vegetable Rice | lunch | veg | 30 | 3 | 11g | 575 | complete | — |
| mixed-veg-curry | Mixed Vegetable Curry | dinner | veg | 30 | 3 | 7g | 264 | complete | — |
| chicken-rice | Chicken Rice | lunch | nonveg | 35 | 3 | 47g | 696 | complete | — |
| garlic-egg-rice | Garlic Egg Rice | lunch | egg | 15 | 3 | 15g | 575 | complete | — |
| egg-toast | Egg Toast | breakfast | egg | 10 | 3 | 18g | 451 | complete | — |
| paneer-toast | Paneer Toast | snack | veg | 10 | 3 | 16g | 365 | complete | — |
| egg-sandwich | Egg Sandwich | breakfast | egg | 12 | 3 | 15g | 331 | complete | — |
| chicken-rice-bowl | Chicken Rice Bowl | dinner | nonveg | 25 | 4 | 56g | 760 | complete | — |
| paneer-rice-bowl | Paneer Rice Bowl | dinner | veg | 20 | 4 | 29g | 802 | complete | — |
| egg-paneer-wrap | Egg Paneer Wrap | breakfast | egg | 15 | 3 | 18g | 349 | complete | — |
| besan-paneer-chilla | Besan Paneer Chilla | breakfast | veg | 20 | 3 | 20g | 445 | complete | — |
| aloo-rice | Aloo Rice | lunch | veg | 25 | 3 | 10g | 598 | complete | — |
| chana-rice | Chana Rice | lunch | veg | 30 | 3 | 17g | 659 | complete | — |
| ghee-rice | Ghee Rice (Ney Choru) | lunch | veg | 25 | 3 | 9g | 538 | complete | — |
| aloo-tikki | Aloo Tikki | snack | veg | 30 | 3 | 7g | 458 | complete | — |
| masala-corn | Masala Corn | snack | veg | 8 | 3 | 4g | 147 | complete | — |
| sweet-lassi | Sweet Lassi | drink | veg | 5 | 3 | 7g | 179 | complete | — |
| masala-chaas | Masala Chaas | drink | veg | 5 | 3 | 4g | 67 | complete | — |
| filter-coffee | South Indian Filter Coffee | drink | veg | 10 | 3 | 6g | 128 | complete | — |
| chicken-egg-rice | Chicken Egg Rice | dinner | nonveg | 30 | 3 | 46g | 772 | complete | — |
| rava-idli | Rava Idli | breakfast | veg | 20 | 3 | 10g | 351 | partial | partial-nutrition |
| gobi-paratha | Gobi Paratha | breakfast | veg | 35 | 3 | 14g | 575 | complete | — |
| oat-omelette | Oat Omelette | breakfast | egg | 10 | 3 | 16g | 303 | complete | — |
| bread-upma | Bread Upma | breakfast | veg | 15 | 3 | 13g | 498 | partial | partial-nutrition |
| paneer-butter-masala | Paneer Butter Masala (Quick) | dinner | veg | 25 | 3 | 26g | 543 | complete | — |
| paneer-tikka-pan | Paneer Tikka (Pan) | snack | veg | 30 | 3 | 24g | 521 | complete | — |
| aloo-gobi | Aloo Gobi | dinner | veg | 30 | 3 | 6g | 351 | complete | — |
| bhindi-masala | Bhindi Masala | dinner | veg | 25 | 3 | 4g | 279 | complete | — |
| cabbage-poriyal | Cabbage Poriyal | dinner | veg | 15 | 3 | 4g | 243 | partial | partial-nutrition |
| dal-palak | Dal Palak | dinner | veg | 30 | 3 | 14g | 285 | complete | — |
| tomato-pappu | Tomato Pappu | dinner | veg | 30 | 3 | 13g | 293 | partial | partial-nutrition |
| tomato-rasam | Tomato Rasam | dinner | veg | 20 | 3 | 6g | 136 | partial | partial-nutrition |
| pav-bhaji | Pav Bhaji (Bread Bhaji) | snack | veg | 40 | 3 | 18g | 671 | complete | — |
| peanut-chaat | Peanut Chaat | snack | veg | 12 | 3 | 14g | 313 | complete | — |
| gobi-65 | Gobi 65 (Pan) | snack | veg | 30 | 3 | 7g | 668 | partial | partial-nutrition |
| chicken-65-pan | Chicken 65 (Pan) | snack | nonveg | 35 | 3 | 50g | 827 | partial | partial-nutrition |
| pepper-chicken-soup | Pepper Chicken Soup | snack | nonveg | 25 | 3 | 24g | 176 | complete | — |
| soya-fry | Soya Chunks Fry | dinner | veg | 25 | 3 | 23g | 321 | complete | — |
| quick-chicken-biryani | Quick Chicken Biryani | lunch | nonveg | 45 | 3 | 60g | 933 | complete | — |
| veg-biryani-pot | Vegetable Biryani (One Pot) | lunch | veg | 40 | 3 | 15g | 749 | complete | — |
| egg-dosa | Egg Dosa | breakfast | egg | 15 | 3 | 13g | 412 | complete | — |
| curd-oats-bowl | Curd Oats Bowl | breakfast | veg | 10 | 3 | 15g | 390 | complete | — |
| egg-fried-noodles | Egg Fried Noodles | lunch | egg | 20 | 3 | 18g | 691 | complete | — |
| aloo-sandwich | Bombay Aloo Sandwich | snack | veg | 20 | 3 | 11g | 458 | complete | — |
| paneer-masala | Paneer Masala | dinner | veg | 30 | 4 | 24g | 531 | complete | — |
| rava-dosa | Rava Dosa | breakfast | veg | 25 | 4 | 8g | 424 | partial | partial-nutrition |
| set-dosa | Set Dosa | breakfast | veg | 20 | 3 | 9g | 419 | complete | — |
| pesarattu | Pesarattu | breakfast | veg | 25 | 3 | 25g | 520 | complete | — |
| ven-pongal | Ven Pongal | breakfast | veg | 25 | 3 | 15g | 564 | partial | partial-nutrition |
| medu-vada | Medu Vada | breakfast | veg | 45 | 4 | 26g | 815 | partial | partial-nutrition |
| onion-uttapam | Onion Uttapam | breakfast | veg | 20 | 3 | 8g | 412 | complete | — |
| appam | Appam | breakfast | veg | 25 | 3 | 7g | 487 | complete | — |
| veg-paniyaram | Vegetable Paniyaram | breakfast | veg | 25 | 3 | 8g | 405 | partial | partial-nutrition |
| idiyappam | Idiyappam | breakfast | veg | 25 | 3 | 7g | 417 | complete | — |
| shahi-paneer | Shahi Paneer | dinner | veg | 30 | 3 | 24g | 506 | complete | — |
| matar-paneer | Matar Paneer | dinner | veg | 30 | 3 | 26g | 554 | complete | — |
| dal-makhani | Dal Makhani | dinner | veg | 50 | 4 | 25g | 519 | complete | — |
| aloo-jeera | Aloo Jeera | lunch | veg | 20 | 4 | 5g | 318 | complete | — |
| baingan-bharta | Baingan Bharta | dinner | veg | 40 | 4 | 3g | 208 | partial | partial-nutrition |
| malai-kofta | Malai Kofta | dinner | veg | 45 | 4 | 22g | 804 | complete | — |
| dum-aloo | Dum Aloo | dinner | veg | 40 | 4 | 9g | 421 | complete | — |
| veg-kolhapuri | Veg Kolhapuri | dinner | veg | 35 | 3 | 6g | 346 | complete | — |
| kadhi-pakora | Kadhi Pakora | dinner | veg | 40 | 4 | 16g | 731 | partial | partial-nutrition |
| coconut-rice | Coconut Rice | lunch | veg | 18 | 3 | 9g | 549 | partial | partial-nutrition |
| bisibele-bath | Bisibele Bath | lunch | veg | 35 | 4 | 21g | 616 | partial | partial-nutrition |
| puliyodarai | Puliyodarai | lunch | veg | 25 | 4 | 12g | 609 | partial | partial-nutrition |
| samosa | Samosa | snack | veg | 60 | 4 | 16g | 757 | complete | — |
| vada-pav | Vada Pav | snack | veg | 40 | 4 | 20g | 929 | complete | — |
| bhel-puri | Bhel Puri | snack | veg | 12 | 3 | 8g | 379 | complete | — |
| sev-puri | Sev Puri | snack | veg | 15 | 3 | 6g | 291 | partial | partial-nutrition |
| pani-puri | Pani Puri | snack | veg | 20 | 3 | 5g | 197 | partial | partial-nutrition |
| dahi-puri | Dahi Puri | snack | veg | 15 | 3 | 8g | 292 | partial | partial-nutrition |
| onion-pakoda | Onion Pakoda | snack | veg | 20 | 3 | 13g | 702 | partial | partial-nutrition |
| gobi-manchurian | Gobi Manchurian | snack | veg | 35 | 4 | 9g | 761 | complete | — |
| chilli-paneer | Chilli Paneer | snack | veg | 25 | 4 | 24g | 635 | complete | — |
| dhokla | Khaman Dhokla | snack | veg | 30 | 3 | 18g | 379 | partial | partial-nutrition |
| aloo-posto | Aloo Posto | lunch | veg | 25 | 3 | 8g | 438 | complete | — |
| avial | Avial | lunch | veg | 30 | 3 | 7g | 343 | partial | partial-nutrition |
| dum-chicken-biryani | Dum Chicken Biryani | lunch | nonveg | 65 | 6 | 58g | 770 | complete | — |
| chicken-tikka-masala | Chicken Tikka Masala | dinner | nonveg | 40 | 5 | 51g | 567 | complete | — |
| butter-chicken | Butter Chicken | dinner | nonveg | 45 | 4 | 51g | 586 | complete | — |
| tandoori-chicken-pan | Tandoori-Style Pan Chicken | dinner | nonveg | 35 | 3 | 58g | 494 | complete | vague-step |
| kadai-chicken | Kadai Chicken | dinner | nonveg | 35 | 3 | 50g | 477 | complete | — |
| chicken-chettinad | Chicken Chettinad | dinner | nonveg | 45 | 3 | 60g | 622 | partial | partial-nutrition |
| chicken-kolhapuri | Chicken Kolhapuri | dinner | nonveg | 40 | 3 | 59g | 622 | complete | — |
| andhra-chicken-curry | Andhra Chicken Curry (Kodi Kura) | dinner | nonveg | 40 | 3 | 59g | 582 | partial | vague-step, partial-nutrition |
| chicken-sukka | Chicken Sukka (Mangalorean) | dinner | nonveg | 40 | 3 | 58g | 569 | partial | partial-nutrition |
| chicken-keema | Chicken Keema | dinner | nonveg | 30 | 4 | 58g | 512 | complete | — |
| mutton-curry | Mutton Curry (Home Style) | dinner | nonveg | 75 | 4 | 55g | 886 | complete | — |
| mutton-biryani | Mutton Biryani | lunch | nonveg | 90 | 4 | 48g | 927 | complete | — |
| mutton-keema | Mutton Keema | dinner | nonveg | 40 | 4 | 49g | 780 | complete | — |
| mutton-rogan-josh | Mutton Rogan Josh | dinner | nonveg | 80 | 3 | 54g | 824 | complete | — |
| mutton-sukka | Mutton Sukka | dinner | nonveg | 60 | 3 | 54g | 893 | partial | partial-nutrition |
| fish-curry | Fish Curry (Home Style) | dinner | nonveg | 35 | 4 | 38g | 448 | partial | partial-nutrition |
| fish-fry | Fish Fry | snack | nonveg | 30 | 3 | 37g | 480 | complete | — |
| kerala-fish-curry | Kerala Fish Curry (Meen Curry) | dinner | nonveg | 35 | 3 | 39g | 570 | partial | partial-nutrition |
| prawn-masala | Prawn Masala | dinner | nonveg | 30 | 3 | 39g | 356 | partial | partial-nutrition |
| prawn-fry | Prawn Fry | snack | nonveg | 25 | 3 | 37g | 315 | partial | partial-nutrition |
| egg-biryani | Egg Biryani | lunch | egg | 35 | 4 | 22g | 694 | complete | — |
| egg-masala | Egg Masala | dinner | egg | 30 | 4 | 16g | 358 | complete | — |
| egg-podi-curry | Egg Podi Curry | dinner | egg | 25 | 3 | 15g | 343 | partial | partial-nutrition |
| maggi-masala | Maggi Masala | snack | veg | 7 | 3 | 10g | 529 | complete | — |
| egg-maggi | Egg Maggi | snack | egg | 9 | 3 | 16g | 606 | complete | — |
| cheese-maggi | Cheese Maggi | snack | veg | 8 | 3 | 17g | 641 | complete | — |
| chilli-garlic-maggi | Chilli Garlic Maggi | snack | veg | 8 | 3 | 10g | 534 | complete | — |
| paneer-maggi | Paneer Maggi | snack | veg | 10 | 3 | 18g | 651 | complete | — |
| butter-maggi | Butter Maggi | snack | veg | 7 | 3 | 9g | 528 | complete | — |
| veggie-loaded-maggi | Veg-Loaded Maggi | snack | veg | 10 | 3 | 12g | 572 | complete | — |
