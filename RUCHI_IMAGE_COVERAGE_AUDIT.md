# RUCHI — Image Coverage Audit

Date: 11 December 2026
Registry: `src/lib/data/image-manifest.ts`
Access layer: `src/lib/data/food-images.ts`

## 1. Coverage

| Item | Result |
| --- | --- |
| Total recipes | 173 |
| Recipes with a dedicated registered photograph | 173 |
| Recipes without a dedicated photograph | 0 |
| Recipes with a repeated photograph for an unrelated dish | 0 |
| One-Pan Kitchen recipes with a photograph | 10 / 10 |
| Manifest records | 173 |
| Images replaced in the first photography pass | 34 |
| New images generated in the first photography pass | 134 |
| Images inspected at native size in the second pass | 22 files / 19 dishes |
| Images inspected in the third pass (4-per-sheet contact sheets + full-res suspects) | 154 dishes |
| Images replaced in the third pass | 7 dishes |
| Images replaced in the second pass | 10 |

The app does not show a wrong photo for a missing recipe. `FoodVisual` keeps the illustrated plate fallback when the manifest has no record.

## 2. Manifest fields

Every record has:

- stable recipe ID
- primary image path
- thumbnail path (`thumbnailFor` derives it from the primary path)
- width and height
- aspect ratio
- alt text
- focal point
- provenance
- verification status

All 173 records are `verified` after the third pass (parsed from the manifest: 173 records, 173 unique `src`). File presence and visual approval are now the same count, but they were tracked separately during the review. Provenance says the image is an AI-generated editorial photograph and is not evidence of physical cooking.

## 3. One-Pan Kitchen images

All ten have a 1184 × 880 WebP asset (4:3, 1.3455). This is below the 1200 × 900 card target by 16 pixels on each side. The files were not upscaled or relabelled as high-resolution originals.

| Recipe ID | Asset | Size |
| --- | --- | --- |
| `livezy-tandoori-rice` | `/food/livezy-tandoori-rice.webp` | 1184 × 880 |
| `livezy-pepper-chicken-potato` | `/food/livezy-pepper-chicken-potato.webp` | 1184 × 880 |
| `livezy-lemon-chicken` | `/food/livezy-lemon-chicken.webp` | 1184 × 880 |
| `livezy-paneer-onion` | `/food/livezy-paneer-onion.webp` | 1184 × 880 |
| `livezy-paneer-tawa` | `/food/livezy-paneer-tawa.webp` | 1184 × 880 |
| `livezy-bhendi-pepper` | `/food/livezy-bhendi-pepper.webp` | 1184 × 880 |
| `livezy-coconut-cabbage` | `/food/livezy-coconut-cabbage.webp` | 1184 × 880 |
| `livezy-mushroom-pepper` | `/food/livezy-mushroom-pepper.webp` | 1184 × 880 |
| `livezy-cauliflower-egg` | `/food/livezy-cauliflower-egg.webp` | 1184 × 880 |
| `livezy-brinjal-omelette` | `/food/livezy-brinjal-omelette.webp` | 1184 × 880 |

The alt text describes the actual finished dish, for example cauliflower crumbs rather than rice, seared paneer rather than a creamy curry, and egg inside brinjal rings.

## 4. Missing image assets

None. Every one of the 173 recipe IDs has a manifest record and a matching WebP file. Two extra assets, `chapati.webp` and `andhra-thali.webp`, serve the thali builder and the editorial hero; they are not recipe records.

A file check re-ran on 11 December: 173 manifest paths, 0 missing, 0 wrong dimensions. No placeholder file was added to claim coverage.

## 5. What was improved

- All image paths now come from one manifest. Components no longer need to know an asset path.
- `FOOD_IMAGES` is derived from the manifest, so Home, Discover, RecipeCard, Meal Detail, Thali, saved recipes, planner and recommendations use the same record.
- Each record now carries dimensions, aspect ratio, provenance and verification status.
- One-Pan Kitchen images are registered with recipe-specific alt text.

## 6. Remaining limitations

- All assets are 1184 × 880, not the requested 1600 × 1200 or larger.
- All 173 dish images have now been inspected (19 at native size in the second pass; the remaining 154 in the third pass via 4-per-sheet contact sheets, with full-resolution checks on every suspect).
- No new responsive AVIF variants were generated. Next.js still serves the existing WebP files through its image pipeline.
- Generated images are not evidence that a recipe was physically cooked.

## 8. Native-resolution review — second pass, 11 December 2026

### File and technical checks

| Check | Result |
| --- | --- |
| Recipe images present | 173 / 173 |
| Wrong dimensions | 0 (all dish images 1184 × 880) |
| Broken manifest paths | 0 |
| Exact duplicate files | 0 |
| Near-duplicate pairs (64-bit difference hash, ≤ 5 bits) | 4 — all different dishes; no dish reuses another dish's photo |
| Images inspected at native 1184 × 880 | 22 files across 19 dishes |
| Visually approved after review | 19 dishes |
| Replaced for a visible defect | 10 dishes |

File coverage and visual approval are separate: 173 files exist, 19 have been visually approved.

### Replaced images and reasons

| Recipe | Defect seen at native size |
| --- | --- |
| `livezy-paneer-tawa` | Paneer read as one set flat slab, not separate seared slabs with browned faces |
| `livezy-brinjal-omelette` | Filling had an open hole in the centre and the brinjal looked raw |
| `chicken-fried-rice` | Carrot and spring onion were shown but are not in the recipe; chicken read as paneer |
| `pesarattu` | Two bowls of upma were shown; upma is not in the recipe |
| `livezy-tandoori-rice` | Bone-in drumsticks and dry rice; recipe buys boneless breast and cooks rice in the same pot |
| `bhel-puri` | Puffed rice missing; the dish read as sabudana khichdi |
| `chicken-chettinad` | Bone-in pieces; recipe buys boneless breast |
| `chicken-tikka-masala` | Bone-in pieces; recipe buys boneless breast |
| `butter-chicken` | Bone-in pieces; recipe buys boneless breast |
| `dal-tadka` | Whole yellow beans; recipe uses toor dal, which cooks to a soft yellow dal |

Each replacement was downloaded, converted to WebP at 1184 × 880, inspected again, and only then marked `verified` in the manifest. The `dal-tadka` replacement took five attempts: whole beans, raw onion rings, grainy dal with unlisted rings, a purée with rice and a second bowl at the edge, then a cropped frame with no foreign bowl.

### Verification status

19 records are `verified` (reviewed at native size and approved). The other 154 stay `unverified`. A contact sheet of all 175 assets is at `review/ruchi-image-contact-sheet.jpg`.

### Cookbook images

The printable cookbook now shows one eager-loaded 4:3 photo per recipe. A plain `<img>` is used on purpose: a lazy `next/image` can leave a printed page blank. The print stylesheet forces white on `html`, `body`, the grain area and `main`, hides the grain layer, and sets A4, so the last page no longer keeps a cream block. The final PDF is 19 pages with 10 photo objects at `/tmp/cookbook-final.pdf` (not in the repository).

## 7. This pass — 11 December 2026

- Coverage is now 173 / 173. Every recipe ID in `RECIPES` has a manifest record and a matching WebP file on disk.
- A script checked every manifest path: 173 entries, 0 missing files, 0 wrong dimensions. All are 1184 × 880 WebP.
- A labelled contact sheet of all 173 dishes is at `review/ruchi-image-contact-sheet.jpg` (open it directly; it is a large JPEG).
- The per-recipe inventory is `RUCHI_PHOTOGRAPHY_PROGRESS.md`.
- Images were regenerated when the contact-sheet review showed the wrong dish, an unlisted garnish or a misleading texture. Rejected and replaced: tomato rice, quick chicken biryani, mutton biryani, rava dosa, bhel puri, tandoori chicken.
- The first pass used thumbnail contact-sheet review only. The second pass (section 8) added native-size review of 19 dishes and marked those records `verified`; the rest stay `unverified`.
- No image was upscaled. The generator's native output is 1184 × 880, so the 1600 × 1200 target was not reached.

## 9. Third pass — 11 December 2026: remaining 154 dishes reviewed

Method: the 154 unverified dishes were rendered to labelled 4-per-page sheets (`review/photo-batches4/batch-01..39.jpg`) and compared dish by dish with the recipe's ingredients and method. Suspects were re-checked at full resolution before any decision. One final status per recipe ID; generation attempts are tracked separately (for example `dal-tadka` remains one dish with five attempts).

Approved as-is: tomato-omelette (besan pancake stack with tomato, onion, green chilli — matches recipe) and masala-omelette (folded omelette with onion, tomato, green chilli, coriander).

Replaced for a named defect, inspected before verifying:

| Recipe | Defect in the old image | Replacement check |
| --- | --- | --- |
| `dum-chicken-biryani` | Skin-on bone-in drumsticks; recipe buys boneless chicken-breast | Sliced seared breast, saffron rice, fried onions, mint, raita |
| `poha` | Wet brown-green porridge with raw turmeric mounds; recipe is dry rinsed flakes | Dry yellow flakes, peanuts, curry leaves, lemon |
| `livezy-coconut-cabbage` | Ribbon pasta with grated cheese | Shredded cooked cabbage, coconut, mustard seeds, curry leaves |
| `chole-masala` | Fried round kofta/lentil dumplings in dark gravy; recipe is chickpeas | Whole chickpeas with beak tips in onion-tomato gravy (second attempt; first still showed dumplings) |
| `chicken-65-pan` | Five bone-in drumstick pieces; recipe buys boneless chicken-breast 300 g | Boneless bite-size pieces with curry leaves and lemon |
| `dal-makhani` | Loose black lentils, butter pat, raw tomato wedges, yogurt dollop | Creamy uniform dal with cream swirl, no raw garnish |
| `cabbage-poriyal` | Raw julienned strips (mango-salad look); recipe is a cooked stir-fry | Soft cooked chopped cabbage with coconut, mustard seeds, curry leaves, green chilli (third attempt; steel bowl on linen for house style) |

Parsed final status from `src/lib/data/image-manifest.ts`: **173 records, 173 `verified`, 0 `unverified`, 173 unique `src`** — one approved image per recipe ID. The rebuilt contact sheet is `review/ruchi-image-contact-sheet.jpg` (sheets 01–08 in `review/contact-sheet-*.jpg`).

Limits that remain: review was by contact sheet for most dishes, with full-resolution checks on suspects; images are 1184 × 880, not the larger target; generated images are not evidence of physical cooking.

