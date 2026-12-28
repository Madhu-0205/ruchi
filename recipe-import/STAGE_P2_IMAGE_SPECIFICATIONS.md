# STAGE P2 — IMAGE SPECIFICATIONS (final proposals for 20 approved candidates)

Date: 2026-12-24
Status: **Specifications only. 0 images generated in Stage P2. The 210 existing assets are preserved.**
Generate only after owner approval of the recipes (D-15 to D-24) and the image plan (D-26).

## 1. Common requirements

- **Dimensions / format:** 1184 × 880 px, WebP, sRGB, landscape 4:3 (manifest `width: 1184`, `height: 880`,
  `aspectRatio: "1.3455"`).
- **Asset path:** `/food/<recipe-id>.webp` in `public/food/`; one `RECIPE_IMAGE_MANIFEST` entry per recipe.
- **Provenance (exact manifest string):** `AI-generated editorial photograph created for RUCHI. Not evidence that the recipe was physically cooked.`
  Method: original AI-generated editorial food photograph for RUCHI (AI-ED). No stock, third-party, or reused
  images.
- **Style:** premium editorial food photography, natural light, authentic ingredients that match the approved
  recipe lines, accurate preparation method, no misleading garnishes, no labels, no watermarks, no text, no
  unrelated food.
- **Accuracy rule:** the image must show the **approved default variant**. Alternatives (ham/sausage, breadcrumbs,
  rice flour, ghee, roti, dill, maple, whey balls, white pav) must not appear unless they are the approved
  default. Hold and review the image if a step is not clearly visible (e.g. cooked mince layer, moringa leaves).
- **Manifest fields:** `src`, `alt`, `telugu`, `focal`, `width`, `height`, `aspectRatio`, `provenance`,
  `verification`. `telugu` must be supplied or validated by the owner; do not guess translations (an empty
  string is safer than a wrong name). `verification`: start `"description-review"` after alt/description review,
  then `"verified"` after full-resolution review.
- **No image proves allergen safety** or recipe testing.
- **Review order:** description review → generate → full-resolution review → set `verification`.

## 2. Per-recipe specifications

| # | Recipe ID / final name | Approved default variant to show | Required visible ingredients | Presentation | Must avoid (incorrect substitutes) | Alt text (draft) | Asset path | Status |
|---|---|---|---|---|---|---|---|---|
| 21 | `meaty-egg-cups` / Meaty Egg Cups | Whole eggs + whites, 60 g chicken mince, spinach 20 g, capsicum 20 g, oil 5 g, pepper, oregano; baked, 4 cups (2 per serving) | Cooked chicken mince layer, egg, spinach, capsicum flecks, oregano, black pepper | 2 egg cups on a small plate plus a 6-cup muffin tray behind; golden set tops, visible mince and green veg flecks; warm natural light | Frittata slice, muffin with cheese crust, sausage cup, raw egg cup, cupcake, ham or sausage | "Two baked meaty egg cups with a visible cooked chicken mince and spinach-capsicum layer on a small plate" | `/food/meaty-egg-cups.webp` | READY FOR GENERATION after D-16 |
| 22 | `butter-garlic-herb-chicken` / Butter Garlic Herb Chicken | 150 g chicken breast, butter 14.2 g, garlic 9 g, mixed Italian herbs, coriander, lemon | Golden pan-seared chicken breast, garlic-herb butter glaze, lemon wedge, herb sprinkle, coriander | Sliced golden chicken breast in a skillet with garlic chips and herb butter; lemon wedge; no tomato or cream | Tomato butter chicken curry, grilled chicken with char lines, fried chicken, creamy sauce | "Golden butter-garlic-herb pan-seared chicken breast in a skillet with garlic, herbs and a lemon wedge" | `/food/butter-garlic-herb-chicken.webp` | READY |
| 23 | `lemon-fried-chicken` / Lemon Fried Chicken (Light Pan-Fry) | 150 g chicken strips, corn flour 7.95 g light dusting, lemon juice + zest, ginger-garlic, pepper, oil 5 g | Thin golden crust, pan-fried strips, lemon zest, lemon wedge, pepper | 4–5 golden pan-fried strips on a plate with lemon zest and a lemon wedge; light crust, not thick batter | Deep-fried heavy-batter chicken, lemon chicken in thick sauce, chicken 65 red fry | "Lightly pan-fried golden lemon chicken strips on a plate with lemon zest and a lemon wedge" | `/food/lemon-fried-chicken.webp` | READY |
| 24 | `coconut-fried-chicken` / Coconut Fried Chicken | 150 g chicken tenders, egg white wash, desiccated coconut 12 g + oats 5 g, chilli powder, oil 5 g; pan-seared (not deep-fried) | Shredded coconut crumb coating, oats crumb, chicken tender, no sauce | Golden coconut-crusted tenders with clearly visible desiccated coconut flakes; pan-seared; optional coconut half only as background, no drizzle | Deep-fried batter chicken, chicken lollipop, red 65 fry, coconut curry, breadcrumb-only crust | "Golden pan-seared chicken tenders coated in visible shredded coconut and oat crumb on a plate" | `/food/coconut-fried-chicken.webp` | READY |
| 25 | `walnut-honey-chicken` / Walnut Honey Chicken | 150 g chicken cubes, walnuts 15 g toasted, honey 21 g, soy 16 g, garlic, chilli flakes, spring onion | Glossy honey-soy chicken cubes, toasted walnut halves, spring onion, chilli flakes | Sticky glossy chicken cubes in a bowl with walnuts and spring onion; pan-seared look, light glaze | Fried chicken, chicken curry with gravy, sesame chicken (sesame not in recipe), walnut cake | "Glossy honey-soy chicken cubes with toasted walnuts, spring onion and chilli flakes in a bowl" | `/food/walnut-honey-chicken.webp` | READY |
| 26 | `chicken-breast-drumstick-leaves` / Chicken Breast With Drumstick Leaves (Moringa) | 150 g chicken breast diced, fresh moringa leaves 35 g, turmeric, black pepper, oil 5 g | Diced chicken, wilted green moringa leaves (small oval leaflets on thin stems), turmeric tint | Home-style dry sauté on a plate or in a pan; chicken cubes tossed with wilted moringa leaves; no gravy | Chicken saag with spinach, drumstick pod (sambar) pieces, chicken curry with gravy, moringa leaf powder | "Sautéed chicken breast cubes tossed with wilted fresh moringa leaves in a pan" | `/food/chicken-breast-drumstick-leaves.webp` | READY |
| 27 | `chicken-mince-carrot-balls` / Chicken Mince Carrot Balls | 150 g chicken mince, carrot 55 g grated, onion 10 g, besan 7 g, garam masala, coriander, oil 5 g; pan-seared | 6–8 small browned meatballs, grated carrot flecks, coriander | Small pan-seared meatballs on a plate with a little grated carrot; one cut to show moist chicken mince | Fried kofta in curry, mutton meatballs, chicken nuggets, raw mince | "Small pan-seared chicken mince and carrot meatballs on a plate with a cut piece showing the mince interior" | `/food/chicken-mince-carrot-balls.webp` | READY |
| 28 | `garlic-chilli-chicken` / Easy Garlic Chilli Chicken | 150 g chicken cubes, garlic, green chillies, capsicum 40 g, onion 40 g, soy 16 g, chilli sauce 6.5 g, oil 5 g | Glossy stir-fried chicken cubes, sliced green chillies, garlic slices, capsicum and onion petals, light sauce | Stir-fry in a pan or on a plate with visible capsicum and onion; light glossy sauce, not a thick gravy | Batter-coated chilli chicken, chicken manchurian, Indo-Chinese noodles, sweet-and-sour chicken | "Glossy stir-fried chicken cubes with capsicum, onion, garlic and green chillies in a light chilli sauce" | `/food/garlic-chilli-chicken.webp` | READY |
| 29 | `chicken-bhuna-masala` / Chicken Bhuna Masala | 150 g boneless chicken pieces, onion 120 g, tomato 100 g, ginger-garlic, turmeric, chilli powder, garam masala, kasuri methi, oil 5 g | Dark thick masala-coated chicken pieces, onion-tomato masala, dried fenugreek leaf flecks, light oil sheen | Thick dry masala clinging to chicken pieces in a dark pan; no thin gravy, no cream | Chicken curry with runny gravy, chicken tikka, butter chicken with cream, chicken biryani | "Thick dry chicken bhuna masala with masala-coated chicken pieces and kasuri methi in a dark pan" | `/food/chicken-bhuna-masala.webp` | READY |
| 30 | `tandoori-chicken-pasta` / Tandoori Chicken Pasta | 120 g chicken breast, 50 g dry whole-wheat pasta, curd 31 g, tandoori masala 2.3 g, tomato 120 g, garlic, oregano, oil 5 g | Whole-wheat pasta spirals/penne, orange-red tandoori tomato sauce, charred chicken pieces, herb sprinkle | Bowl of whole-wheat pasta in orange-red sauce with seared chicken pieces and a herb sprinkle | Creamy white pasta, cheese-baked pasta, instant noodles, chicken curry with rice, refined white pasta | "Bowl of whole-wheat pasta in orange-red tandoori tomato sauce with seared chicken pieces and herbs" | `/food/tandoori-chicken-pasta.webp` | READY |
| 31 | `chicken-noodle-soup` / One-Pot Chicken Noodle Soup | 120 g chicken breast, 35 g dry whole-wheat noodles, 600 ml water (default, not stock), carrot 40 g, cabbage 40 g, soy 5.3 g, spring onion | Clear broth, whole-wheat noodles, chicken pieces, carrot and cabbage strips, spring onion | Clear broth in a bowl with noodles, chicken, carrot and cabbage; light oil sheen, not thick | Instant noodle packet soup with curly fried noodles, thick chicken stew, pho with rice noodles, ramen with egg | "Clear chicken noodle soup with whole-wheat noodles, carrot and cabbage strips and spring onion in a bowl" | `/food/chicken-noodle-soup.webp` | READY |
| 32 | `peanut-dhaniya-anda-masala` / Peanut Dhaniya Anda Masala | 2 boiled eggs halved, roasted peanut 8 g, fresh coriander 20 g + green chilli 5 g + ginger 5 g paste, onion 80 g, tomato 100 g, turmeric, oil 5 g | Boiled egg halves, green-flecked thick masala, peanut and coriander cues | 4 boiled egg halves coated in a green-flecked thick masala on a plate; no red gravy, no raw egg | Egg curry with red gravy, egg bhurji, poached egg, boiled eggs alone, soft-boiled egg | "Halved boiled eggs coated in a green coriander-peanut masala on a plate" | `/food/peanut-dhaniya-anda-masala.webp` | READY |
| 33 | `fried-salmon-potato-salad` / Fried Salmon With Potato Salad | 120 g salmon fillet, 100 g boiled baby potatoes, hung curd 15 g, mustard sauce 2.5 g, coriander 5 g (not dill), lemon, oil 5 g | Crisp-skinned salmon fillet, halved baby potatoes with light yogurt-mustard herb dressing, lemon wedge | One plate: crisp-skinned salmon beside baby potato salad with light herb-yogurt dressing; no mayo | Fish curry, fried fish with rice-flour crust, salmon sushi/sashimi, creamy mayo potato salad, raw salmon | "Crisp-skinned pan-seared salmon fillet beside baby potato salad with a light herb yogurt dressing" | `/food/fried-salmon-potato-salad.webp` | READY |
| 34 | `soya-potato-patties` / Soya Potato Patties (Tikki) | 30 g dry soya chunks rehydrated, 100 g boiled potato, onion 120 g, garlic, green chilli, coriander powder, garam masala, ghee 5 g; 4 patties | Pan-roasted golden-brown patties, visible soya/potato texture, coriander flecks; no chutney unless clearly not claimed | 4 patties on a plate; golden crust from tawa; no deep-fried coating, no breadcrumb crust | Deep-fried aloo tikki with breadcrumbs, cutlet with cornflour crust, burger patty, soya chunk curry | "Four golden pan-roasted soya potato patties on a plate with a crisp tawa crust" | `/food/soya-potato-patties.webp` | READY |
| 35 | `soya-pav-bhaji` / Soya Pav Bhaji | 30 g dry soya chunks, tomato 200 g, onion, cauliflower, carrot, capsicum, peas, pav bhaji masala, oil 5 g, 50 g whole-wheat bread (2 small pav), lemon | Thick orange-red bhaji with visible vegetables and soya mince; **whole-wheat pav/bread** on the side; lemon wedge; no butter cube | Bowl/kadai of bhaji with two small toasted whole-wheat pav and a lime wedge | Regular potato pav bhaji with butter block, white pav, misal, usal, soya chunk curry, extra butter | "Thick orange-red soya pav bhaji in a bowl with two small whole-wheat pav and a lemon wedge" | `/food/soya-pav-bhaji.webp` | READY FOR GENERATION after D-17 |
| 36 | `chickpea-masala-rice` / Chickpea Masala Rice | 80 g cooked rice, 82 g boiled chickpeas, onion 100 g, tomato 100 g, cumin, turmeric, garam masala, oil 5 g, coriander | One-pot bowl of spiced rice with visible whole chickpeas, tomato-onion masala, coriander garnish | Slightly moist spiced rice with chickpeas in a bowl; not dry pulao, not curry | Chana masala curry, chole bhature, plain jeera rice, chickpea salad, biryani with chicken | "One-pot bowl of spiced chickpea masala rice with visible chickpeas and coriander" | `/food/chickpea-masala-rice.webp` | READY FOR GENERATION after D-18 |
| 37 | `paneer-cheese-grill-sandwich` / Paneer Cheese Grill Sandwich | 2 slices whole-wheat bread (56 g), 60 g paneer, 15 g cheese, onion 20 g, capsicum 20 g, oregano, chilli flakes, butter 4.75 g | Grilled whole-wheat sandwich cut diagonally, melted cheese-paneer filling stretched, visible whole-wheat crumb and tawa grill marks | Half-sandwich stack with cheese pull; whole-wheat bread clearly visible | White-bread club sandwich, deep-fried bread pakoda, paneer bhurji, pizza slice, open-face paneer toast | "Grilled whole-wheat paneer and cheese sandwich cut diagonally with melted filling and tawa grill marks" | `/food/paneer-cheese-grill-sandwich.webp` | READY |
| 38 | `chocolate-protein-porridge` / High-Protein Chocolate Porridge | 40 g rolled oats, 200 ml milk, 30 g chocolate whey whisked in, 7 g honey; default whey + milk | Creamy chocolate-brown porridge with oat texture; no visible powder scoop, no label | Bowl of creamy chocolate porridge with a spoon; no banana, nuts, chocolate bar or protein shaker | Plain oatmeal with fruit, chocolate pudding, chocolate milkshake, oats upma, visible protein-powder scoop or branded tub | "Creamy chocolate protein porridge in a bowl with visible oat texture" | `/food/chocolate-protein-porridge.webp` | READY |
| 39 | `chocolate-chia-pudding` / Chocolate Chia Seed Pudding | 24 g chia seeds, 150 ml milk, 5.4 g cocoa, 21 g honey, 1.2 g vanilla; chilled at least 2 hours | Thick dark chocolate chia pudding with visible seed texture, set surface | Glass jar or bowl of set chocolate chia pudding; no uncooked loose seeds floating, no toppings not in recipe | Chocolate mousse, chia smoothie, tapioca pudding, cake, ice cream, fruit-topped pudding | "Glass jar of thick dark chocolate chia seed pudding with visible chia texture" | `/food/chocolate-chia-pudding.webp` | READY |
| 40 | `peanut-butter-choc-chip-balls` / Peanut Butter & Chocolate Chip Energy Balls | **No whey.** 16 g peanut butter, 30 g rolled oats, 21 g honey, 14 g dark chocolate chips, 5 g milk; 4 balls, 2 per serving | Round no-bake energy balls with visible oats and dark chocolate chips; one cut open; no whey scoop, no protein powder | 4 small balls on a plate (2 shown, 1 cut open showing oats and chocolate chips); matte, not sugar-coated | Sugar-coated truffles, date-almond balls, cookies, peanut chikki, cake pops, protein bars, whey powder or shaker, "high-protein" text | "No-bake peanut butter and chocolate chip energy balls on a plate, one cut open to show oats and chocolate chips" | `/food/peanut-butter-choc-chip-balls.webp` | READY FOR GENERATION after D-19 |

## 3. Additional review notes per image

- **#21:** if mince is not clearly visible, reject the image — the cooked chicken mince is the defining ingredient.
- **#24:** shredded coconut must be visible as flakes; a smooth breadcrumb crust is wrong.
- **#26:** leaves must be fresh moringa leaflets, not spinach and not drumstick pods.
- **#35:** bread must be whole-wheat colour; no butter slab; bhaji must show vegetables and soya mince, not potato cubes only.
- **#38:** the default is whey + milk. Do not show cocoa-only porridge or a water-thin consistency.
- **#40:** the default has no whey. Do not show a protein scoop, shaker or "high-protein" label; no dates or almonds.
- **All:** no text, logos, watermarks, hands with jewellery, or restaurant plating that implies a garnish not in the recipe.

## 4. Manifest entry template (for implementation)

```ts
"<recipe-id>": {
  src: "/food/<recipe-id>.webp",
  alt: "<approved alt text>",
  telugu: "<owner-supplied Telugu name or empty string>",
  focal: "50% 50%",
  width: 1184,
  height: 880,
  aspectRatio: "1.3455",
  provenance:
    "AI-generated editorial photograph created for RUCHI. Not evidence that the recipe was physically cooked.",
  verification: "description-review", // then "verified" after full-resolution review
}
```

## 5. Summary

| Metric | Value |
|---|---|
| New image specifications issued | **20** |
| Ready for generation after recipe approval | **20** (4 depend on the former holds D-16 to D-19) |
| Images generated in Stage P2 | **0** |
| Existing 210 assets changed or deleted | **0** |
| Expected manifest after implementation | 210 → **230** entries |
| Expected WebP files after implementation | 212 → **232** (2 pre-existing unreferenced files preserved) |
| Provenance | AI-generated editorial photograph (AI-ED), explicit non-evidence wording |
