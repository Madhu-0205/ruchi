# STAGE P6 — IMAGE SPECIFICATIONS AND PROVENANCE PLAN

Date: 2026-12-29
Scope: specification only. **0 images were generated, downloaded, edited or registered.** The existing image manifest is unchanged: 230 registered recipe images, 232 WebP files on disk. No image file may be created before recipe approval and separate implementation authorization.

## 1. Shared image standard (existing RUCHI standard)

| Item | Requirement |
|---|---|
| Format / size | WebP, **1184 × 880 px** (4:3 landscape), sRGB, quality consistent with existing catalog |
| Path | `public/food/<recipe-id>.webp` served as `/food/<recipe-id>.webp` |
| Manifest entry | One entry per approved recipe in the existing image manifest, same keys and provenance fields as existing entries |
| Composition | Single finished dish in the foreground at a natural serving angle; real-looking Indian home-kitchen setting; soft natural daylight; shallow depth of field; the proposed yield (1 serving) is visible |
| Must show | The named protein and the main vegetables/legumes in the recipe; the finished texture (gravy, dry fry, bowl, wrap, chilla, dosa, mug cake, mousse) |
| Must avoid | Text, watermarks, logos, brand labels, human faces or hands that hide food, raw/undercooked meat or eggs, unsafe handling, extra prominent ingredients that are not in the recipe (for example cheese on a dairy-free dish, nuts on a peanut-free dish), impossible physics, collage or multiple dishes that suggest a different yield |
| Provenance | Every entry carries the exact string: `AI-generated editorial photograph created for RUCHI. Not evidence that the recipe was physically cooked.` |
| Provenance status | `AI_GENERATED` (existing enum; no `PHOTOGRAPHED` claim) |
| Verification | First `description-review` (review the generated image against this spec), then `verified` only after the review passes. A mismatch means regenerate or HOLD; never mark verified without review. |
| Allergen honesty | Visuals must not hide a declared allergen (for example paneer pieces in a dairy recipe should be visible; soya chunks should look like soya, not chicken). |
| Current state | **READY AFTER APPROVAL** for all 35; HOLD where the linked recipe is HOLD or the composition depends on an unresolved choice (#15 fish species, #22 pita/roti, #33 bhuna chana, #18 sauce/mozzarella). No image is READY to generate in Stage P6. |

## 2. Per-recipe image specifications (35)

| # | Proposed id | File | Alt text | Composition and visible ingredients | Must avoid (specific) |
|---|---|---|---|---|---|
| 1 | soya-keema-bhurji | `/food/soya-keema-bhurji.webp` | Soya keema bhurji in a bowl with onion, tomato and coriander | Dry-ish soya mince bhurji in a steel bowl; visible soya granules, onion, tomato, green chilli, coriander, lemon wedge | Mince that looks like chicken keema; too much gravy; raw soya |
| 2 | besan-egg-white-omelette-wrap | `/food/besan-egg-white-omelette-wrap.webp` | Besan egg white omelette wrap cut to show the filling | Whole-wheat chapati wrap cut diagonally; visible yellow besan-egg omelette, onion, tomato, coriander | White flour tortilla; melted cheese; undercooked runny egg |
| 3 | tofu-broccoli-teriyaki | `/food/tofu-broccoli-teriyaki.webp` | Tofu and broccoli teriyaki stir-fry on a plate | Golden tofu cubes and bright broccoli florets glazed in dark teriyaki sauce; sesame seeds on top; side of the skillet plate | Chicken instead of tofu; soggy pale broccoli; noodles not in recipe |
| 4 | rajma-quinoa-khichdi | `/food/rajma-quinoa-khichdi.webp` | Rajma quinoa khichdi in a bowl with a ghee tempering | Soft khichdi bowl; visible red rajma beans, quinoa grains, tomato; small ghee shine | Dry pulao; missing rajma; extra paneer |
| 5 | tandoori-chicken-tikka-bowl | `/food/tandoori-chicken-tikka-bowl.webp` | Tandoori chicken tikka bowl with onion and capsicum | Charred orange-red chicken tikka pieces on a plate/bowl with onion, capsicum, lemon wedge, chaat masala dusting | Pink/raw chicken inside; heavy cream gravy; naan not listed |
| 6 | curd-paneer-protein-rice | `/food/curd-paneer-protein-rice.webp` | Curd paneer protein rice in a bowl with cucumber | White curd rice with paneer cubes, grated cucumber, red chilli tempering, coriander | Khichdi texture; tomato gravy; rice with no paneer |
| 7 | lemon-coriander-egg-drop-soup | `/food/lemon-coriander-egg-drop-soup.webp` | Lemon coriander egg drop soup in a bowl | Clear golden broth with fine egg ribbons, carrot, cabbage, fresh coriander, lemon slice | Thick creamy soup; noodles; raw egg strands |
| 8 | soya-oats-upma | `/food/soya-oats-upma.webp` | Soya oats upma in a bowl with carrot and peas | Soft upma mound with visible oats, soya granules, carrot, peas, green chilli; curry leaf tempering not listed—avoid | Poha/rava look with no soya; runny porridge; extra nuts |
| 9 | peri-peri-chicken-sweet-potato | `/food/peri-peri-chicken-sweet-potato.webp` | Peri-peri chicken with roasted sweet potato cubes | Red-orange spiced chicken pieces and sweet potato cubes on a plate, lemon wedge, coriander | Deep-fried chicken; fries; raw chicken |
| 10 | kala-chana-pulao | `/food/kala-chana-pulao.webp` | Kala chana pulao with black chickpeas and rice | Fluffy rice with dark brown kala chana, onion, biryani spice colour, ghee sheen | White chana; chicken pieces; biryani with extra raita |
| 11 | spinach-egg-white-shakshuka | `/food/spinach-egg-white-shakshuka.webp` | Spinach egg white shakshuka with fully set eggs | Pan/plate with green spinach-tomato base and two eggs (one whole egg, one white portion) with fully set yolks and whites; chilli flakes | Runny yolks; feta cheese; bread not listed |
| 12 | paneer-capsicum-kadhai | `/food/paneer-capsicum-kadhai.webp` | Paneer capsicum kadhai in a bowl with onion and tomato | Paneer cubes and capsicum chunks in a thick onion-tomato masala; coriander, kasuri methi; no heavy cream | Paneer butter masala look; capsicum missing; tofu |
| 13 | zero-oil-chicken-keema-matar | `/food/zero-oil-chicken-keema-matar.webp` | Zero-oil chicken keema with green peas | Dry chicken mince and green peas with onion-tomato masala in a bowl; coriander | Oily floating fat; mutton keema; raw mince |
| 14 | moong-dal-paneer-khichdi | `/food/moong-dal-paneer-khichdi.webp` | Moong dal paneer khichdi with spinach and carrot | Soft yellow-green khichdi bowl with paneer cubes, spinach, carrot, ghee tempering | Spicy pulao; no paneer; dry texture |
| 15 | garlic-herb-fish-zucchini | `/food/garlic-herb-fish-zucchini.webp` | Garlic herb fish with zucchini on a plate | Pan-seared white fish fillet (species per owner decision—default tilapia) with zucchini slices, garlic, herbs, lemon wedge | Raw fish; salmon/red fish; fish fingers or batter |
| 16 | tofu-sweet-corn-pepper-fry | `/food/tofu-sweet-corn-pepper-fry.webp` | Tofu sweet corn pepper fry on a plate | Golden tofu cubes, yellow sweet corn, black pepper, capsicum in a dry-ish stir-fry | Chicken; creamy white sauce; extra rice |
| 17 | mushroom-chicken-rice | `/food/mushroom-chicken-rice.webp` | Mushroom chicken rice in a bowl with hung curd finish | Creamy one-bowl rice with chicken pieces, sliced mushrooms, garlic, oregano; not runny | Dry pulao; raw chicken; pasta look |
| 18 | besan-paneer-chilla-pizza | `/food/besan-paneer-chilla-pizza.webp` | Besan paneer chilla pizza with melted cheese and vegetables | Round golden besan chilla topped with tomato sauce, paneer, capsicum, sweet corn, melted mozzarella, chilli flakes; one cut slice | Wheat-flour pizza base; thick bread crust; extra pepperoni/meat |
| 19 | spicy-egg-soya-fried-rice | `/food/spicy-egg-soya-fried-rice.webp` | Spicy egg soya fried rice in a bowl | Fried rice with visible scrambled egg, soya granules, carrot, cabbage, spring onion, dark soy/chilli colour | Noodles; chicken fried rice; boiled plain rice |
| 20 | andhra-pepper-prawn-fry | `/food/andhra-pepper-prawn-fry.webp` | Andhra pepper prawn fry with curry leaves and black pepper | Dry-spiced prawns, browned onion, curry leaves, black pepper; lemon wedge | Raw/translucent prawns; creamy prawn curry; fish |
| 21 | masoor-dal-spinach-curry | `/food/masoor-dal-spinach-curry.webp` | Masoor dal spinach curry in a bowl | Orange-red thick dal with wilted spinach, tomato, cumin tempering; coriander | Moong dal yellow colour; paneer; thin soup |
| 22 | chicken-hung-curd-shawarma-bowl | `/food/chicken-hung-curd-shawarma-bowl.webp` | Chicken hung curd shawarma bowl with pita, lettuce and cucumber | Bowl with spiced chicken pieces, pita pieces, shredded lettuce, cucumber, tomato, white garlic curd drizzle, lemon | Wrapped shawarma only; fries; mayonnaise; raw chicken |
| 23 | oats-egg-white-dosa | `/food/oats-egg-white-dosa.webp` | Oats egg white dosa with green chilli and coriander | Thin golden-brown dosa on a plate, folded or flat; visible oats flecks and green chilli/coriander bits; chutney not listed—avoid | Thick uttapam; fermented white dosa look; cheese |
| 24 | soya-broccoli-garlic-stir-fry | `/food/soya-broccoli-garlic-stir-fry.webp` | Soya chunks broccoli garlic stir-fry on a plate | Browned soya chunks, bright broccoli, garlic, chilli flakes, light soy glaze | Chicken pieces; mushy broccoli; noodles |
| 25 | egg-bhurji-whole-wheat-toast | `/food/egg-bhurji-whole-wheat-toast.webp` | Egg bhurji with whole-wheat toast on a plate | Soft-set but fully cooked scrambled egg with onion, tomato, green chilli on two whole-wheat toast slices; coriander | Runny raw egg; white bread; cheese slice |
| 26 | paneer-tikka-masala | `/food/paneer-tikka-masala.webp` | Paneer tikka masala in a bowl with onion and capsicum | Paneer cubes in orange-red creamy masala with onion and capsicum, kasuri methi; no butter cube | Chicken tikka masala; oily separated gravy; raw paneer |
| 27 | chicken-cabbage-stir-fry | `/food/chicken-cabbage-stir-fry.webp` | Chicken cabbage stir-fry in a bowl with carrot and spring onion | Browned chicken pieces or mince with shredded cabbage, carrot, spring onion, light soy glaze | Noodles; uncooked cabbage; raw chicken |
| 28 | foxtail-millet-dal-pongal | `/food/foxtail-millet-dal-pongal.webp` | Foxtail millet dal pongal in a bowl with ghee tempering | Soft pale-yellow pongal with visible millet and moong dal, ginger, ghee sheen; hing tempering | Ven pongal with rice only; dry upma; extra cashews (not listed) |
| 29 | tofu-bhurji-peas-tomatoes | `/food/tofu-bhurji-peas-tomatoes.webp` | Tofu bhurji with green peas and tomatoes | Crumbled tofu scrambled with peas, onion, tomato, coriander | Paneer bhurji dairy look; egg bhurji yellow; raw tofu |
| 30 | chicken-lentil-dal-stew | `/food/chicken-lentil-dal-stew.webp` | Chicken lentil dal stew in a bowl with carrot and tomato | Thick orange-brown dal stew with chicken pieces, carrot, tomato, coriander | Thin chicken soup; whole lentils uncooked; cream swirl not listed |
| 31 | peanut-butter-whey-overnight-oats | `/food/peanut-butter-whey-overnight-oats.webp` | Peanut butter whey overnight oats in a jar with chia seeds and cinnamon | Glass jar of thick oats, chia seeds, cinnamon dust; peanut butter swirl; spoon | Hot porridge steam; whey shaker; extra banana/chocolate |
| 32 | paneer-cocoa-mousse | `/food/paneer-cocoa-mousse.webp` | Paneer cocoa mousse in a bowl with cocoa dusting | Smooth chocolate-brown mousse in a small bowl/glass, cocoa dusting, honey shine | Ice cream scoops; chocolate bar; cream topping not listed; large meal bowl |
| 33 | roasted-chana-peanut-chaat | `/food/roasted-chana-peanut-chaat.webp` | Roasted chana peanut chaat in a bowl with onion, tomato and cucumber | Dry chaat bowl with roasted chana, peanuts, chopped onion, tomato, cucumber, green chilli, chaat masala, lemon | Deep-fried puri; sev not listed; wet gravy; curry |
| 34 | honey-chilli-chicken-capsicum | `/food/honey-chilli-chicken-capsicum.webp` | Honey chilli chicken with capsicum on a plate | Glossy sticky chicken pieces with capsicum chunks, onion, sesame seeds; red-brown sauce | Deep-fried batter; schezwan noodles; extra spring rolls |
| 35 | banana-whey-mug-cake | `/food/banana-whey-mug-cake.webp` | Banana whey mug cake in a mug with dark chocolate chips | Mug with risen mug cake, visible banana/whey crumb, dark chocolate chips melted on top, spoon beside | Large layer cake; frosting; raw batter; multiple mugs |

## 3. Provenance and verification workflow (after separate authorization)

1. Recipe approved → image spec becomes READY, still not generated.
2. Generate one 1184 × 880 image per recipe id and save as `public/food/<id>.webp`.
3. Add one manifest entry with path, alt text as above, provenance string and status `description-review` (or existing equivalent workflow).
4. Review the image against the must-show/must-avoid columns above. Record result. Only a passing review sets `verified`.
5. A failed review regenerates the image or keeps the recipe in HOLD. No image is silently replaced and no recipe is approved because an image looks good.

No image generation, fetching or manifest edit was performed in Stage P6.
