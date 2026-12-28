# STAGE P3 — IMAGE HANDOFF REGISTER (Stage P4 preparation only)

Date: 2026-12-24
Status: **No images generated or registered in Stage P3.** This register is the exact handoff for Stage P4.
**Temporary image coverage gap:** 20 new recipes have no image asset or manifest entry. Catalog image coverage
is **210 of 230 recipes (91.3 %)**; **20 of 20 Stage P3 recipes (100 % of the new batch)** use the existing
honest text-led `FoodVisual` fallback. No unrelated photo is reused.

## 1. Preserved assets and current state

| Check | Actual |
|---|---|
| `RECIPE_IMAGE_MANIFEST` entries | **210** (unchanged) |
| WebP files in `public/food/` | **212** (unchanged, including 2 pre-existing unreferenced files) |
| New manifest entries in P3 | **0** |
| New WebP assets generated in P3 | **0** |
| New recipes with `foodImageFor(id)` | **0** (returns `undefined`, triggering the existing fallback) |
| Existing assets overwritten/deleted | **0** |

No nonexistent asset was registered. `image-manifest.ts` and `public/food/` were not modified in Stage P3.
A focused test asserts the manifest remains at 210 and none of the 20 new ids has an image.

## 2. Stage P4 generation requirements (all 20 recipes)

- **Format:** 1184 × 880 px, WebP, sRGB, landscape 4:3; manifest `width: 1184`, `height: 880`,
  `aspectRatio: "1.3455"`.
- **Path:** `/food/<recipe-id>.webp` in `public/food/`; one manifest entry per id.
- **Provenance string (exact):** `AI-generated editorial photograph created for RUCHI. Not evidence that the recipe was physically cooked.`
  (AI-ED). No stock, third-party, or reused image.
- **Style:** premium editorial food photography, natural light, authentic ingredients matching the approved
  recipe lines, accurate method, no misleading garnish, no text/logos/watermarks/labels, no unrelated food.
- **Accuracy:** must show the **implemented default variant**. Do not show alternatives (ham/sausage, breadcrumbs,
  rice flour, ghee, roti, dill, maple, white pav, whey in #40) unless they are the default. Reject and regenerate
  if defining ingredients are not clearly visible.
- **Manifest fields:** `src`, `alt`, `telugu`, `focal: "50% 50%"`, `width`, `height`, `aspectRatio`,
  `provenance`, `verification`. `telugu` must be owner-supplied/validated; use `""` rather than guessing.
  `verification` starts at `"description-review"` after alt review, then `"verified"` after full-resolution review.
- **Safety:** no image proves allergen safety or recipe doneness/testing.
- **Workflow:** description review → generate → full-resolution review → set verification → update manifest.
  Generate only after Stage P4 authorization. Preserve all 210 existing manifest entries and 212 existing files.

## 3. Exact recipe IDs, paths, descriptions and provenance requirements

| # | Recipe id / final name | Target path | Image subject / required visible elements | Must avoid | Alt text (draft, review in P4) |
|---|---|---|---|---|---|
| 21 | `meaty-egg-cups` / Meaty Egg Cups | `/food/meaty-egg-cups.webp` | Two baked egg cups on a small plate with a 6-cup muffin tray behind; visible cooked chicken mince layer, egg, spinach and capsicum flecks, oregano/pepper, golden set tops | Frittata slice, cheese-crust muffin, sausage cup, ham, raw egg cup, cupcake | “Two baked meaty egg cups with a visible cooked chicken mince and spinach-capsicum layer on a small plate” |
| 22 | `butter-garlic-herb-chicken` / Butter Garlic Herb Chicken | `/food/butter-garlic-herb-chicken.webp` | Sliced golden pan-seared chicken breast in a skillet with garlic chips, herb butter glaze, coriander and lemon wedge | Tomato/cream curry, grilled char-line chicken, fried chicken, creamy sauce | “Golden butter-garlic-herb pan-seared chicken breast in a skillet with garlic, herbs and a lemon wedge” |
| 23 | `lemon-fried-chicken` / Lemon Fried Chicken (Light Pan-Fry) | `/food/lemon-fried-chicken.webp` | 4–5 lightly pan-fried golden chicken strips with thin corn-flour crust, lemon zest and lemon wedge | Thick-batter deep-fried chicken, lemon sauce chicken, red chicken 65 | “Lightly pan-fried golden lemon chicken strips on a plate with lemon zest and a lemon wedge” |
| 24 | `coconut-fried-chicken` / Coconut Fried Chicken | `/food/coconut-fried-chicken.webp` | Golden pan-seared chicken tenders with clearly visible shredded desiccated coconut flakes and oat crumb; no sauce drizzle | Smooth breadcrumb crust, deep-fried batter, chicken lollipop, coconut curry | “Golden pan-seared chicken tenders coated in visible shredded coconut and oat crumb on a plate” |
| 25 | `walnut-honey-chicken` / Walnut Honey Chicken | `/food/walnut-honey-chicken.webp` | Glossy honey-soy chicken cubes in a bowl with toasted walnuts, spring onion and chilli flakes; light glaze, pan-seared look | Fried chicken, gravy curry, sesame chicken, walnut cake | “Glossy honey-soy chicken cubes with toasted walnuts, spring onion and chilli flakes in a bowl” |
| 26 | `chicken-breast-drumstick-leaves` / Chicken Breast With Drumstick Leaves (Moringa) | `/food/chicken-breast-drumstick-leaves.webp` | Home-style dry sauté of diced chicken with wilted fresh moringa leaflets (small oval leaves on thin stems), turmeric tint; no gravy | Spinach saag, drumstick pod pieces, chicken curry with gravy, moringa powder | “Sautéed chicken breast cubes tossed with wilted fresh moringa leaves in a pan” |
| 27 | `chicken-mince-carrot-balls` / Chicken Mince Carrot Balls | `/food/chicken-mince-carrot-balls.webp` | 6–8 small pan-seared browned meatballs on a plate with grated carrot flecks and coriander; one cut open to show moist chicken mince | Kofta in curry, mutton meatballs, nuggets, raw mince | “Small pan-seared chicken mince and carrot meatballs on a plate with a cut piece showing the mince interior” |
| 28 | `garlic-chilli-chicken` / Easy Garlic Chilli Chicken | `/food/garlic-chilli-chicken.webp` | Glossy stir-fried chicken cubes with sliced green chillies, garlic, capsicum and onion petals in a light chilli sauce | Batter-coated chilli chicken, manchurian, noodles, sweet-and-sour chicken | “Glossy stir-fried chicken cubes with capsicum, onion, garlic and green chillies in a light chilli sauce” |
| 29 | `chicken-bhuna-masala` / Chicken Bhuna Masala | `/food/chicken-bhuna-masala.webp` | Thick dark onion-tomato masala clinging to boneless chicken pieces in a dark pan; dried fenugreek leaf flecks and light oil sheen; no runny gravy/cream | Runny chicken curry, tikka, butter chicken with cream, biryani | “Thick dry chicken bhuna masala with masala-coated chicken pieces and kasuri methi in a dark pan” |
| 30 | `tandoori-chicken-pasta` / Tandoori Chicken Pasta | `/food/tandoori-chicken-pasta.webp` | Bowl of whole-wheat pasta (spirals/penne) in orange-red tandoori tomato sauce with seared chicken pieces and herb sprinkle | Creamy white pasta, cheese-baked pasta, instant noodles, white refined pasta, curry with rice | “Bowl of whole-wheat pasta in orange-red tandoori tomato sauce with seared chicken pieces and herbs” |
| 31 | `chicken-noodle-soup` / One-Pot Chicken Noodle Soup | `/food/chicken-noodle-soup.webp` | Clear broth in a bowl with whole-wheat noodles, chicken pieces, carrot and cabbage strips, spring onion; light oil sheen, not thick | Instant noodle packet soup with curly fried noodles, thick chicken stew, pho, ramen with egg | “Clear chicken noodle soup with whole-wheat noodles, carrot and cabbage strips and spring onion in a bowl” |
| 32 | `peanut-dhaniya-anda-masala` / Peanut Dhaniya Anda Masala | `/food/peanut-dhaniya-anda-masala.webp` | Four boiled egg halves coated in thick green-flecked coriander-peanut masala on a plate; green chilli/peanut cues; no red gravy, no raw egg | Red gravy egg curry, egg bhurji, poached egg, plain boiled eggs, soft-boiled egg | “Halved boiled eggs coated in a green coriander-peanut masala on a plate” |
| 33 | `fried-salmon-potato-salad` / Fried Salmon With Potato Salad | `/food/fried-salmon-potato-salad.webp` | One plate: crisp-skinned pan-seared salmon fillet beside halved baby potatoes with a light herb-yogurt dressing and lemon wedge; no mayo | Fish curry, rice-flour fried fish, salmon sushi/sashimi, creamy mayo potato salad, raw salmon | “Crisp-skinned pan-seared salmon fillet beside baby potato salad with a light herb yogurt dressing” |
| 34 | `soya-potato-patties` / Soya Potato Patties (Tikki) | `/food/soya-potato-patties.webp` | Four golden pan-roasted patties on a plate with crisp tawa crust, visible soya/potato texture and coriander flecks; no chutney unless clearly not claimed | Deep-fried breadcrumbed aloo tikki, cornflour cutlet, burger patty, soya chunk curry | “Four golden pan-roasted soya potato patties on a plate with a crisp tawa crust” |
| 35 | `soya-pav-bhaji` / Soya Pav Bhaji | `/food/soya-pav-bhaji.webp` | Bowl/kadai of thick orange-red bhaji with visible vegetables and soya mince; **two small toasted whole-wheat pav** on the side; lemon wedge; no butter cube | Regular potato pav bhaji with butter block, white pav, misal, usal, soya chunk curry, extra butter | “Thick orange-red soya pav bhaji in a bowl with two small whole-wheat pav and a lemon wedge” |
| 36 | `chickpea-masala-rice` / Chickpea Masala Rice | `/food/chickpea-masala-rice.webp` | Slightly moist one-pot spiced rice with visible whole chickpeas, tomato-onion masala and coriander garnish in a bowl | Chana masala curry, chole bhature, plain jeera rice, chickpea salad, chicken biryani | “One-pot bowl of spiced chickpea masala rice with visible chickpeas and coriander” |
| 37 | `paneer-cheese-grill-sandwich` / Paneer Cheese Grill Sandwich | `/food/paneer-cheese-grill-sandwich.webp` | Grilled whole-wheat sandwich cut diagonally with melted paneer-cheese filling and tawa grill marks; visible whole-wheat crumb | White-bread club sandwich, deep-fried bread pakoda, paneer bhurji, pizza slice, open-face toast | “Grilled whole-wheat paneer and cheese sandwich cut diagonally with melted filling and tawa grill marks” |
| 38 | `chocolate-protein-porridge` / High-Protein Chocolate Porridge | `/food/chocolate-protein-porridge.webp` | Creamy chocolate-brown porridge in a bowl with visible oat texture; **default milk + whey**; no powder scoop/label | Plain fruit oatmeal, chocolate pudding/milkshake, oats upma, branded protein tub or shaker | “Creamy chocolate protein porridge in a bowl with visible oat texture” |
| 39 | `chocolate-chia-pudding` / Chocolate Chia Seed Pudding | `/food/chocolate-chia-pudding.webp` | Glass jar/bowl of thick set dark chocolate chia pudding with visible hydrated seed texture; no loose floating dry seeds, no unlisted toppings | Chocolate mousse, chia smoothie, tapioca pudding, cake, ice-cream, fruit-topped pudding | “Glass jar of thick dark chocolate chia seed pudding with visible chia texture” |
| 40 | `peanut-butter-choc-chip-balls` / Peanut Butter & Chocolate Chip Energy Balls | `/food/peanut-butter-choc-chip-balls.webp` | Four small matte no-bake peanut-butter oat balls on a plate (2 visible + 1 cut open showing oats and dark chocolate chips); **no whey** | Sugar-coated truffles, date-almond balls, cookies, peanut chikki, cake pops, protein bars, whey powder/shaker, any “high-protein” text | “No-bake peanut butter and chocolate chip energy balls on a plate, one cut open to show oats and chocolate chips” |

## 4. Additional per-image review notes

- **#21:** reject if the cooked chicken mince layer is not visible.
- **#24:** shredded coconut flakes must be visible; smooth breadcrumb crust is wrong.
- **#26:** fresh moringa leaflets, not spinach and not drumstick pods.
- **#35:** bread must look whole-wheat; no butter slab; bhaji must show vegetables and soya mince.
- **#38:** default whey + milk; do not show cocoa-only or water-thin porridge.
- **#40:** no whey, no protein scoop/shaker, no “high-protein” label, no dates/almonds.
- **All:** no text, logos, watermarks, jewellery/hands, or unlisted garnish.

## 5. Stage P4 handoff checklist

1. Confirm owner approval of Stage P3 and these 20 implemented defaults.
2. Generate the 20 WebP assets at the exact paths above with AI-ED provenance.
3. Review alt text, then full-resolution images; reject mismatches; set `verification` accordingly.
4. Add exactly 20 manifest entries; preserve all 210 existing entries and 212 existing WebP files
   (2 pre-existing unreferenced files remain untouched).
5. Obtain/validate Telugu names; leave empty rather than guessing.
6. Re-run image integrity tests and full suite after P4.

**No image is generated in Stage P3. The temporary coverage gap of 20 recipes remains explicitly open.**
