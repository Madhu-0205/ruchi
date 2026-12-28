# STAGE P4 — IMAGE GENERATION REGISTER

Date: 2026-12-26
Generator: the built-in free image generator (authorised free capability). No paid service, no stock photo, no scraping, no reused or unrelated image.
Output: 1184 × 880 PNG source → converted with local `sharp` `resize(1184, 880, { fit: "cover" }).webp({ quality: 86 })` to `public/food/<recipe-id>.webp`.
Provenance (all 20): `AI-generated editorial photograph created for RUCHI. Not evidence that the recipe was physically cooked.`
Review level: every accepted image was inspected against `STAGE_P3_IMAGE_HANDOFF_REGISTER.md` (required elements, forbidden elements, default variant), then re-inspected at full 1184 × 880 resolution from the final WebP before `verification: "verified"` was set. This is agent review, **not owner approval**.

## 1. Summary counts

| Item | Count |
|---|---|
| Recipes in scope | 20 (#21–#40) |
| Generation calls that returned an image | 23 |
| Generation calls that failed with "busy" / no image | 10+ (retried after waits; no image was created by failed calls) |
| Images accepted | 20 |
| Images rejected | 2 (both #21) |
| Recipes regenerated | 1 (#21, two regenerations) |
| WebP files written | 20 |
| Manifest entries added | 20 |

## 2. Per-image register (accepted assets)

SHA-256 is of the final `public/food/<id>.webp` file. All files are WebP, 1184 × 880, aspect ratio 1.3455 (4:3, landscape), sRGB.

| # | Recipe id / title | Source generation (FDC-free; codebuff image URL id) | Attempts | Visual inspection result | Bytes | SHA-256 |
|---|---|---|---|---|---|---|
| 21 | `meaty-egg-cups` / Meaty Egg Cups | `4f329fd4-19a0-433c-999a-08c0b61fd557` (accepted 3rd) | 3 (2 rejected: `f02333e6…`, `929b2c92…`) | Accepted: exactly two baked egg cups on a rimmed plate; empty 6-cup muffin tray behind; visible crumbly chicken mince base, egg with spinach and capsicum flecks, black pepper; golden set tops. No cheese, ham, sausage, pastry, raw egg, sauce or extra garnish. | 99,760 | `488d8c7ade3bd3f5b680f8f09ec2c35bd280904ee8c33cf3289eda47a738afcf` |
| 22 | `butter-garlic-herb-chicken` / Butter Garlic Herb Chicken | `dd3c86af…` | 1 | Accepted: sliced golden pan-seared chicken breast in a skillet, garlic, herb-butter glaze, coriander, lemon. No tomato/cream curry, no grilled char lines. | 172,764 | `671734493ce18cc36195a82b9cfff99481f94bc14b3e60a35fb58a17d95298df` |
| 23 | `lemon-fried-chicken` / Lemon Fried Chicken (Light Pan-Fry) | `604bcf17…` | 1 | Accepted: 5 lightly pan-fried golden strips, thin crust, lemon zest and lemon wedge. No thick batter, no sauce, no red chicken 65. | 114,692 | `265b2261e952c7907a119fdb92ddd541ae9e59df27a4eeb96dc36d12dc6e90f1` |
| 24 | `coconut-fried-chicken` / Coconut Fried Chicken | `292c535a…` | 1 | Accepted: golden pan-seared tenders with visible shredded coconut flakes and oat crumb, bowl of shredded coconut. No sauce drizzle, no smooth breadcrumb crust, no deep-fried batter. | 136,350 | `33c3f1e3983694cc0da2278054e1693d06727c457d24643ed3a0a423306b36c6` |
| 25 | `walnut-honey-chicken` / Walnut Honey Chicken | `77edb419…` | 1 | Accepted: glossy honey-soy chicken cubes in a bowl with toasted walnuts, spring onion and chilli flakes; light glaze, pan-seared look. No gravy, no sesame, no cake. | 143,380 | `90741bd7e70cfe3027952b77a88c0e35931cdfafb239baa812aeb42b38f008f3` |
| 26 | `chicken-breast-drumstick-leaves` / Chicken Breast With Drumstick Leaves (Moringa) | `9e98c172…` | 1 | Accepted: home-style dry sauté of diced chicken with wilted fresh moringa leaflets on thin stems, turmeric tint, raw moringa sprigs beside the pan. No gravy, no spinach saag, no drumstick pods. | 144,728 | `7a940d94a91b88447232fd823d52a499fa92bcd2763634179f58c4027cba15c2` |
| 27 | `chicken-mince-carrot-balls` / Chicken Mince Carrot Balls | `7fd5c5bd…` | 1 | Accepted: 7 small pan-seared browned meatballs on a plate with carrot flecks and coriander; one cut open showing moist chicken mince interior. No curry/kofta gravy, no nuggets. | 102,128 | `b688fa4a6093d92d2a5057bff436ab4e3d8a3d885a10b4ec2056697f6454253a` |
| 28 | `garlic-chilli-chicken` / Easy Garlic Chilli Chicken | `0adcb699…` | 1 | Accepted: glossy stir-fried chicken cubes with sliced green chillies, garlic, capsicum and onion petals in a light sauce. No batter coating, no noodles, no sweet-and-sour. | 134,116 | `c0e5d450367a6e58bb5f17bf2bece8983aeaab632825d5bcba455530a6f6c254` |
| 29 | `chicken-bhuna-masala` / Chicken Bhuna Masala | `6ad50014…` | 1 | Accepted: thick dark onion-tomato masala clinging to chicken pieces in a dark pan, kasuri methi flecks, light oil sheen, no runny gravy or cream. Note for owner: pieces read as chunky; alt text uses "chicken pieces". | 197,368 | `4f467953c015af96572c6cc7c924604f0018a57bf27b0b9eaa19aa71e06e85c3` |
| 30 | `tandoori-chicken-pasta` / Tandoori Chicken Pasta | `a0856f90…` | 1 | Accepted: bowl of penne in orange-red tandoori tomato sauce with seared chicken pieces and a herb sprinkle. No cream sauce, no baked cheese, no rice. | 142,080 | `79e0ec74b8ad8db6c90ec95acc4b81d5b7d5846e1eef914119ea7cb6c15386e3` |
| 31 | `chicken-noodle-soup` / One-Pot Chicken Noodle Soup | `c14fdece…` | 1 | Accepted: clear broth with whole-wheat noodles, chicken pieces, carrot and cabbage strips, spring onion; light oil sheen. No instant curly noodles, no thick stew, no egg. | 112,678 | `1493e2f398366686c33f8aa5a82ed15c6962741a4d3f80e8d1f0b360c45cf72a` |
| 32 | `peanut-dhaniya-anda-masala` / Peanut Dhaniya Anda Masala | `55165a25…` | 1 | Accepted: four boiled egg halves coated in thick green-flecked coriander-peanut masala on a plate, with green chilli and peanut cues. No red gravy, no raw egg, no bhurji. | 147,548 | `ca6400ae5123be0b16b33a64fe36de00b9e1622ce84ad58a60f42fadd392d4b3` |
| 33 | `fried-salmon-potato-salad` / Fried Salmon With Potato Salad | `fc27fa64-486b-4c51-af5e-8fc5e49296ef` | 1 | Accepted: one plate with a crisp-skinned pan-seared salmon fillet beside halved baby potatoes with a light herb-yogurt dressing and a lemon wedge. No mayo, no curry, no raw salmon, no sushi. | 149,836 | `852ced3c5e30a597cff30bca23d0d10e757349fe8d1d3807ab83a7c508427592` |
| 34 | `soya-potato-patties` / Soya Potato Patties (Tikki) | `0106e796-11ed-4b88-8818-33e6c462ac2d` | 1 | Accepted: four golden pan-roasted patties with crisp tawa crust, visible soya/potato texture and coriander flecks. No deep-fried breadcrumbed tikki, no burger bun, no chutney. | 109,148 | `34bf5b4e92f38d57bfe28262d572e2a80c88aa546449025656bae5c1419c1731` |
| 35 | `soya-pav-bhaji` / Soya Pav Bhaji | `c58dbda9-5dd5-46ca-9213-cc76b4288396` | 1 | Accepted: bowl of thick orange-red bhaji with visible cauliflower, carrot, peas, capsicum and soya pieces, coriander; two toasted pav (one cut showing brown wholemeal crumb), lemon wedge; no butter block, no white bread, no butter pool. Note for owner: crumb reads light whole-wheat. | 127,764 | `098d30ecb3ef9d27bd7f68c82324431a8f84c77e781d61d62fb10dc111d3982b` |
| 36 | `chickpea-masala-rice` / Chickpea Masala Rice | `6936faa9-08f1-417c-8a03-636ee487506b` | 1 | Accepted: warm bowl of slightly moist spiced rice with visible whole chickpeas, tomato-onion masala and coriander; spoon and linen. No chickpea gravy, no fried bread, no chicken. Note for owner: grains read thin/short. | 148,144 | `293113d214c862361fc650d90a54970050fe4961f938e95771b5eb12c5a74837` |
| 37 | `paneer-cheese-grill-sandwich` / Paneer Cheese Grill Sandwich | `404fa873-3e6a-4753-a778-629cc8cf1310` | 1 | Accepted: grilled whole-wheat sandwich cut diagonally, visible brown whole-wheat crumb, tawa grill marks, melted paneer-cheese filling with onion and capsicum. No white bread, no deep-fried bread, no pizza slice, no open toast. | 166,880 | `9d7f1526a4f6e2aaffb4c38197f3ea6d2d9d2b5a2ac3d8ec20fb65e3c8b305a5` |
| 38 | `chocolate-protein-porridge` / High-Protein Chocolate Porridge | `5717a3d5-f32e-4072-8f98-3ab47a1848bd` | 1 | Accepted: creamy chocolate-brown porridge in a bowl with a swirled surface and visible grain texture, spoon beside. No powder scoop, no branded tub, no shaker, no fruit, no label. Note for owner: whey and milk cannot be seen in a photo; no forbidden prop is shown. | 137,534 | `614342df03e0a6bfe8e1b7a1ca37de2cc0b7bf52c53cd5dc6198c87e5b73b0c2` |
| 39 | `chocolate-chia-pudding` / Chocolate Chia Seed Pudding | `9637a6ac-fc1c-4712-9c9b-353525d2b865` | 1 | Accepted: glass jar of thick set dark chocolate chia pudding with visible hydrated seed texture, spoon beside. No dry seeds on top, no fruit, no nuts, no cream. | 127,248 | `ae459a90b1fb89b33c758e9578c842eea0049ee07ba2dde0fff88f9046f3bcf6` |
| 40 | `peanut-butter-choc-chip-balls` / Peanut Butter & Chocolate Chip Energy Balls | `64ff2c75-bed4-4da7-be1d-f0cc4e6037bc` | 1 | Accepted: four matte no-bake balls (three whole, one cut in half showing oats and dark chocolate chips) on a plate. No coating, no sprinkles, no dates/almonds, no whey or shaker, no text. | 111,734 | `6658095022a9051e1bac26d367e0e83e21658912eecd9c04a68408e38015362c` |

All 20: no text, logo, watermark, hands or jewellery seen.

## 3. Rejected and regenerated images

| Recipe | Attempt | Result | Reason for rejection |
|---|---|---|---|
| #21 `meaty-egg-cups` | 1 (`f02333e6…`) | Rejected | Showed 2 egg cups on the plate plus 3 in the muffin tray (5 total), not the approved 4-cup batch / 2-cup serving. |
| #21 `meaty-egg-cups` | 2 (`929b2c92…`) | Rejected | Showed 2 egg cups on the plate plus 4 in the tray (6 total); still not the approved batch. |
| #21 `meaty-egg-cups` | 3 (`4f329fd4-…`) | Accepted | Two cups on the plate with an empty 6-cup muffin tray behind; visible mince, egg, spinach, capsicum and pepper. |

## 4. Conversion and verification

- Each accepted PNG was checked as 1184 × 880, converted with `sharp` to WebP (quality 86, cover fit), and re-decoded with `sharp` to confirm format WebP and size 1184 × 880.
- Final WebP SHA-256 values are listed above; all 20 are unique.
- `verification: "verified"` in the manifest was set after the full-resolution re-read of the final WebP.
- A contact sheet with ID and title under each thumbnail is at `recipe-import/STAGE_P4_CONTACT_SHEET.jpg` (1712 × 1272, JPEG).
- No existing WebP in `public/food/` was overwritten or deleted (212 before + 20 new = 232).
