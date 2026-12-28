# STAGE P1 — DUPLICATE AND VARIANT REGISTER

Date: 2026-12-24 (ingredient-level review with the source document)
Method: every candidate was compared with the existing 210 recipes (names, ingredient lists, quantities, meal
roles, diet, methods) read from `src/lib/data/recipes*.ts`, and with the closest recipes in full.

## 1. Summary

| Category | Count |
|---|---|
| Candidates reviewed | 20 |
| Exact duplicates | 0 |
| Existing recipe ids reused | 0 |
| Candidates sent to held review | 4 (#21, #35, #36, #40) |
| Near candidates examined in depth (distinct variant, own new record) | 5 (#32, #34, #35, #36, #40) |
| Genuinely new recipes | 15 (#21–31, #33, #37, #38, #39) |
| Total new recipe records proposed | 20 |

## 2. The five special-attention comparisons

| Candidate | Closest existing recipe | Existing ingredients / method / role | Candidate ingredients / method / role | Verdict |
|---|---|---|---|---|
| **36 Chickpea Masala Rice** | `chana-rice` (Chana Rice) | `rice` 200 g raw + `chana-dried` 100 g + onion + garam masala + chili powder + salt + oil. Boil chickpeas and rice, mix. Role: legacy lunch. Servings 2. ~30 min. | `cooked-rice` ½ cup (~80 g) + `chickpeas-cooked` ½ cup (~82 g) + onion + tomato + ginger-garlic + cumin + turmeric + chole/garam masala + oil + coriander. One-pot sauté-and-simmer; quick, cooked-state ingredients. 366 kcal / 13 P / 64 C / 8 F per portion; `chana-rice` is higher energy and uses dry staples. | **NOT a duplicate. Distinct recipe** with a different ingredient state (cooked vs dry), different aromatics and shorter one-pot method. Own new id `chickpea-masala-rice`. Held for the rice-state ambiguity. |
| **40 Peanut Butter & Chocolate Chip Balls** | `choco-nut-energy-balls` (No Added Sugar) | `dates` 160 g + `almonds` 50 g + `cashew` 25 g + `cocoa-powder` 15 g + `peanut-butter` 40 g + `oats` 40 g. Date-sweetened, no added sugar, 8 servings (163 kcal / 4.7 P per serving). | `peanut-butter` 16 g + `oats` 30 g + `honey` 21 g + `dark-chocolate-chips` 14 g + optional whey 15 g + milk splash. Honey-sweetened with chocolate chips and whey. Small batch (assumed 4 balls / 2 servings); 208 kcal / 10.5 P per 2 balls with whey. | **NOT a duplicate.** Different sweetener (honey vs dates), no tree nuts, chips instead of cocoa, optional whey, much smaller portion and ~2× protein per serving. Own new id `peanut-butter-choc-chip-balls`. Held for batch yield and whey default. |
| **32 Peanut Dhaniya Anda Masala** | `egg-masala` | 4 eggs + onion + 2 tomatoes + ginger-garlic paste + coriander powder + garam masala + chili powder + turmeric + oil + salt (servings 2). | 2 boiled eggs + roasted peanut 1 tbsp + fresh coriander-chilli-ginger paste 2 tbsp + 1 onion + 1 tomato + turmeric + oil + salt. No ginger-garlic paste, no coriander powder, no garam masala, no chili powder. Peanut-coriander-green-chilli paste is a distinct Andhra-style masala. 305 kcal / 18 P / 17 C / 20 F per portion. | **NOT a duplicate. Distinct variant** of the egg-masala family with a different flavour base and fat/protein profile (peanut adds 23 g fat in source estimate). New id `peanut-dhaniya-anda-masala`. |
| **34 Soya Potato Patties (Tikki)** | `aloo-tikki` | 3 potatoes + onion + breadcrumbs 30 g + coriander powder + chili powder + chaat masala + cornflour + salt + oil (deep/shallow fry, 3 tbsp oil). | Soya chunks 30 g (dry, 15.6 g protein) + potato 100 g + onion + garlic + green chilli + coriander powder + garam masala + ghee 5 g. No breadcrumbs, cornflour, chaat masala or chili powder. Grind-and-mash method, pan-roast. 288 kcal / 20 P / 41 C / 6 F. | **NOT a duplicate. Distinct high-protein variant** of the tikki family. New id `soya-potato-patties`. |
| **35 Soya Pav Bhaji** | `pav-bhaji` | Potatoes 3 + cauliflower + peas + 3 tomatoes + 2 onions + capsicum + butter 3 tbsp + chili powder + garam masala + bread 6 + lemon + salt. Role: legacy snack. | Soya chunks 30 g + 2 tomatoes + onion + cauliflower + carrot + capsicum + peas + ginger-garlic + pav bhaji masala + oil 1 tsp + lemon + whole-wheat pav 50 g. **No potato and no butter**; soya replaces the potato base. 471 kcal / 30 P / 75 C / 8 F (source: 365 / 18 / 52 / 9). | **NOT a duplicate. Distinct variant** with its own nutrition (protein nearly doubled, no butter). New id `soya-pav-bhaji`. Held for missing paste/water amounts and blend label. |

## 3. Other close comparisons (checked, kept as new recipes)

| Candidate | Closest existing | Difference that keeps it separate |
|---|---|---|
| 22 Butter Garlic Herb Chicken | `butter-chicken` | `butter-chicken` is a tomato-cream gravy with curd marinade. #22 is a butter-garlic-herb pan-sear with no tomato or cream. Different dish, different fat profile. |
| 23 Lemon Fried Chicken | `livezy-lemon-chicken`, `chicken-65-pan` | `livezy-lemon-chicken` is a lemon-pepper pan chicken with no coating. `chicken-65-pan` is curd-maida-cornflour. #23 is a light cornflour-dusted pan-fry with lemon zest. Distinct method and ingredients. |
| 24 Coconut Fried Chicken | `chicken-65-pan` | Egg-white + desiccated coconut + oats crust; no curd, no maida. |
| 25 Walnut Honey Chicken | none (no walnut or honey recipe exists) | New flavour family. |
| 26 Chicken Breast With Drumstick Leaves | `chicken-stir-fry`, `chicken-pepper-fry` | Moringa leaves are a new ingredient; existing `drumstick` is pods only (see ingredient register). |
| 27 Chicken Mince Carrot Balls | `chicken-keema` | `chicken-keema` is a minced-chicken curry built from chicken breast. #27 is a bound meatball snack with besan or oats, carrot and garam masala. Different form, method and nutrition. |
| 28 Easy Garlic Chilli Chicken | `chicken-65-pan`, `chicken-pepper-fry` | Soy-and-chilli-sauce stir-fry with capsicum and onion; no curd or maida coating. |
| 29 Chicken Bhuna Masala | `quick-chicken-curry`, `chicken-tikka-masala` | Bhuna method: dry-roasted masala, slow-cooked in its own juices with kasuri methi; no curd, no cream. |
| 30 Tandoori Chicken Pasta | `tandoori-chicken-pan` | The chicken element is similar in flavour, but the dish adds pasta, curd marinade, tomato puree and herbs. No pasta exists in the 210. |
| 31 One-Pot Chicken Noodle Soup | `pepper-chicken-soup` | Existing soup is water + pepper + chicken, snack role, no noodles or vegetables. #31 has whole-wheat noodles, carrot, cabbage, soy sauce and is a complete meal. |
| 33 Fried Salmon With Potato Salad | `fish-fry`, `kerala-fish-curry`, `fish-curry` | Salmon is a different fish; the dish includes a yogurt-mustard potato salad and is a complete plate. |
| 37 Paneer Cheese Grill Sandwich | `paneer-sprouts-sandwich`, `paneer-toast` | `paneer-toast` is open toast with chaat masala. `paneer-sprouts-sandwich` has sprouts and hung-curd spread. #37 is a grilled cheese-paneer sandwich with oregano and chilli flakes. |
| 38 High-Protein Chocolate Porridge | `oats-veg-bowl`, `curd-oats-bowl` | Savoury masala oats vs sweet chocolate whey porridge. Different ingredients, meal and nutrition. |
| 39 Chocolate Chia Seed Pudding | none (no pudding, no chia) | New dessert family; no existing equivalent. |

## 4. Result

- Exact duplicates: **0**
- Distinct variants needing their own record: **5** (#32, #34, #35, #36, #40)
- Genuinely new recipes: **15**
- Existing ids reused: **0**
- Held: **4** (#21, #35, #36, #40)
- Total new recipe records: **20**
