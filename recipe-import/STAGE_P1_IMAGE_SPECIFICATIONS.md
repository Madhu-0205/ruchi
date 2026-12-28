# STAGE P1 — IMAGE SPECIFICATIONS

Date: 2026-12-24 (with the source document)
Status: **Specifications only. No image generated, no existing image changed.** 20 new recipes → 20 new images.
The 4 held recipes get specifications but no image until the hold is cleared and the owner approves.

## 1. Common requirements (same as the existing Stage D direction)

- **Dimensions / format:** 1184 × 880 px, WebP, sRGB, landscape 4:3.
- **Asset path:** `/food/<recipe-id>.webp` under `public/food/`; register in `src/lib/data/image-manifest.ts`.
- **Method AI-ED:** original AI-generated editorial food photograph for RUCHI. Provenance:
  `AI-generated editorial photograph created for RUCHI. Not evidence that the recipe was physically cooked.`
  No stock photos, no third-party images, no reuse of existing images for new recipes.
- **Visual style:** premium editorial food photography, natural light, authentic ingredients that match the
  approved recipe data, accurate preparation method, no misleading garnishes, no labels or watermarks, no text.
- **Review:** description review first, then full-resolution review, before `verification: "verified"`.
- **No image proves allergen safety.**
- **Held entries (HOLD):** do not generate until the owner clears the hold.

## 2. Per-recipe specifications

| # | Recipe ID | Exact dish / default variant | Required visible ingredients | Appropriate presentation | Incorrect visual substitutes to avoid | Asset path | Status |
|---|---|---|---|---|---|---|---|
| 21 | `meaty-egg-cups` | Meaty Egg Cups (chicken mince, spinach, capsicum) | Egg, chicken mince, spinach, capsicum, black pepper, oregano | 2–3 baked egg cups in a muffin tray or on a plate, golden set tops, visible mince layer and green veg flecks; warm natural light | Frittata slice, muffin with cheese crust, sausage cup, raw egg cup, cupcake | `/food/meaty-egg-cups.webp` | HOLD |
| 22 | `butter-garlic-herb-chicken` | Butter Garlic Herb Chicken | Chicken breast, butter, garlic, herbs, lemon wedge | Golden pan-seared chicken breast in a skillet with garlic-herb butter glaze, lemon wedge and herb sprinkle | Creamy tomato butter chicken curry, grilled chicken breast with grill marks, fried chicken | `/food/butter-garlic-herb-chicken.webp` | READY |
| 23 | `lemon-fried-chicken` | Lemon Fried Chicken (light pan-fry) | Chicken strips, thin cornflour dusting, lemon zest, black pepper | Golden-brown pan-fried chicken strips on a plate with lemon zest and a lemon wedge; crisp but not deep-fried | Deep-fried chicken in heavy batter, lemon chicken in thick sauce, chicken 65 red fry | `/food/lemon-fried-chicken.webp` | READY |
| 24 | `coconut-fried-chicken` | Coconut Fried Chicken (pan-seared / air-fried) | Chicken tenders, egg white wash, desiccated coconut, oats, chilli powder | Golden coconut-crusted chicken tenders with visible shredded coconut flakes, pan-seared not deep-fried; coconut halves optional, no sauce drizzle | Deep-fried batter chicken, chicken lollipop, red 65 fry, coconut curry | `/food/coconut-fried-chicken.webp` | READY |
| 25 | `walnut-honey-chicken` | Walnut Honey Chicken | Chicken cubes, walnut halves, honey glaze, soy sauce, garlic, spring onion, chilli flakes | Glossy sticky honey-soy chicken cubes in a bowl with toasted walnuts and spring onion; pan-seared appearance | Fried chicken, chicken curry, sesame chicken with sesame seeds (not in recipe), walnut cake | `/food/walnut-honey-chicken.webp` | READY |
| 26 | `chicken-breast-drumstick-leaves` | Chicken Breast With Drumstick Leaves (moringa) | Chicken breast cubes, fresh moringa leaves, turmeric, black pepper | Sautéed chicken cubes tossed with wilted green moringa leaves in a pan/plate, pale turmeric tint; home-style dry preparation | Chicken saag with spinach, drumstick pod (sambar) dish, chicken curry with gravy, moringa leaf powder | `/food/chicken-breast-drumstick-leaves.webp` | READY |
| 27 | `chicken-mince-carrot-balls` | Chicken Mince Carrot Balls | Chicken mince, grated carrot, onion, besan, garam masala, coriander | 6–8 small pan-seared chicken meatballs on a plate with a few grated carrot flecks; browned outside, visible bite cross-section optional | Fried kofta in curry, mutton meatballs, chicken nuggets, raw mince | `/food/chicken-mince-carrot-balls.webp` | READY |
| 28 | `garlic-chilli-chicken` | Easy Garlic Chilli Chicken | Chicken cubes, garlic, green chillies, capsicum, onion, soy-chilli sauce glaze | Glossy stir-fried chicken cubes with capsicum and onion in a pan, sliced green chillies and garlic; light sauce, not a gravy | Chilli chicken with batter coating, chicken manchurian, Indo-Chinese noodles, sweet-and-sour chicken | `/food/garlic-chilli-chicken.webp` | READY |
| 29 | `chicken-bhuna-masala` | Chicken Bhuna Masala | Chicken cubes, onion-tomato masala, ginger-garlic, turmeric, chilli powder, garam masala, kasuri methi | Thick, dry masala-coated chicken pieces in a dark pan; oil sheen on the surface, no thin gravy | Chicken curry with runny gravy, chicken tikka, butter chicken (cream), chicken biryani | `/food/chicken-bhuna-masala.webp` | READY |
| 30 | `tandoori-chicken-pasta` | Tandoori Chicken Pasta | Chicken breast, whole-wheat pasta, curd marinade, tandoori masala, tomato puree, garlic, oregano | Bowl of whole-wheat pasta coated in orange-red tandoori tomato sauce with charred chicken pieces and herb sprinkle | Creamy white pasta, cheese-baked pasta, instant noodles, chicken curry with rice | `/food/tandoori-chicken-pasta.webp` | READY |
| 31 | `chicken-noodle-soup` | One-Pot Chicken Noodle Soup | Chicken cubes, whole-wheat noodles, carrot, cabbage, soy-dark broth, spring onion | Clear broth in a bowl with noodles, chicken pieces, carrot and cabbage strips, spring onion; light oil sheen, not thick | Instant noodle packet soup, thick chicken stew, pho with rice noodles, ramen with egg | `/food/chicken-noodle-soup.webp` | READY |
| 32 | `peanut-dhaniya-anda-masala` | Peanut Dhaniya Anda Masala | Boiled egg halves, roasted peanut powder, fresh coriander-green chilli-ginger paste, onion-tomato masala | Halved boiled eggs in a green-flecked thick masala on a plate, peanut and coriander aroma cues | Egg curry with red gravy, egg bhurji, poached egg, boiled eggs alone | `/food/peanut-dhaniya-anda-masala.webp` | READY |
| 33 | `fried-salmon-potato-salad` | Fried Salmon With Potato Salad | Salmon fillet, boiled baby potatoes halved, hung curd-mustard dressing, dill/coriander, lemon | Crisp-skinned pan-seared salmon fillet beside baby potato salad with herb-yogurt dressing; one plate | Fish curry, fried fish with rice-flour crust and lemon, salmon sushi/sashimi, creamy potato salad with mayo | `/food/fried-salmon-potato-salad.webp` | READY |
| 34 | `soya-potato-patties` | Soya Potato Patties (Tikki) | Soya chunks, boiled potato, onion, green chilli, coriander powder, garam masala, ghee | 3–4 pan-roasted golden-brown patties on a plate with coriander chutney optional (not in recipe — omit) | Deep-fried aloo tikki with breadcrumbs, cutlet with cornflour crust, burger patty, soya chunk curry | `/food/soya-potato-patties.webp` | READY |
| 35 | `soya-pav-bhaji` | Soya Pav Bhaji | Soya chunks, tomato, onion, cauliflower, carrot, capsicum, peas, pav bhaji masala, whole-wheat pav | Thick orange-red bhaji in a bowl/kadai with a lime wedge and toasted whole-wheat pav on the side; butter not used | Regular potato pav bhaji with a butter block, misal, usal, soya chunk curry | `/food/soya-pav-bhaji.webp` | HOLD |
| 36 | `chickpea-masala-rice` | Chickpea Masala Rice | Cooked rice, boiled chickpeas, onion, tomato, cumin, turmeric, garam masala, coriander | One-pot bowl of spiced rice with visible whole chickpeas, coriander garnish; slightly moist, not a dry pulao | Chana masala curry, chole bhature, plain jeera rice, chickpea salad, biryani with chicken | `/food/chickpea-masala-rice.webp` | HOLD |
| 37 | `paneer-cheese-grill-sandwich` | Paneer Cheese Grill Sandwich | Whole-wheat bread, grated paneer, grated cheese, onion, capsicum, oregano, chilli flakes, butter | Grilled sandwich cut diagonally with melted cheese-paneer filling stretched, visible whole-wheat crumb and grill marks from a tawa | White-bread club sandwich, deep-fried bread pakoda, paneer bhurji, pizza slice, paneer toast open-face | `/food/paneer-cheese-grill-sandwich.webp` | READY |
| 38 | `chocolate-protein-porridge` | High-Protein Chocolate Porridge (whey + milk variant) | Rolled oats, milk, chocolate whey protein, honey | Creamy chocolate-brown porridge in a bowl with an oats texture; no banana, nuts or chocolate bar garnish | Plain oatmeal/porridge with fruit, chocolate pudding, chocolate milkshake, oats upma | `/food/chocolate-protein-porridge.webp` | READY |
| 39 | `chocolate-chia-pudding` | Chocolate Chia Seed Pudding | Chia seeds, milk, cocoa powder, honey, vanilla | Glass or bowl of thick dark chocolate chia pudding with visible seed texture, set pudding surface; no toppings not in the recipe | Chocolate mousse, chia smoothie, tapioca pudding, cake, ice cream | `/food/chocolate-chia-pudding.webp` | READY |
| 40 | `peanut-butter-choc-chip-balls` | Peanut Butter & Chocolate Chip Balls | Peanut butter, rolled oats, honey, dark chocolate chips, optional whey | A few round no-bake energy balls on a plate; one cut open to show oats and dark chocolate chips | Sugar-coated truffles, date nut balls with almonds, cookies, peanut chikki, chocolate cake pops | `/food/peanut-butter-choc-chip-balls.webp` | HOLD |

## 3. Summary

| Metric | Value |
|---|---|
| New image specifications issued | 20 |
| Ready to generate after approval | 16 |
| Held (spec ready, do not generate until cleared) | 4 (#21, #35, #36, #40) |
| Required new images (final) | 20 |
| Images generated in Stage P1 | 0 |
| Existing 210 images changed | 0 |
