# RUCHI — Stage D.1 Image Completion Register

Date: 2026-12-22  
Status: **FAIL — 14 of 37 required images present and visually reviewed; 23 remain missing.**

## 1. Summary

| Item | Actual count |
|---|---:|
| Required missing images at Stage D.1 start | 37 |
| Images generated, accepted, visually inspected, converted and registered | 14 |
| Images still missing | 23 |
| Rejected images deleted and never registered | 1 (`instant-sambhar-premix` first attempt) |
| Manifest entries | 187 (173 existing preserved + 14 new) |
| WebP files in `public/food/` | 189 (175 pre-existing + 14 new) |
| Existing images overwritten or deleted | 0 |
| Kulfi images created | 0 (all 5 recipes remain held) |
| Accepted image format/dimensions | WebP, 1184×880, checked by `file` / `sips` |
| Dev server HTTP check | All 14 new images returned HTTP 200 |
| New image manifest provenance | AI-generated illustrative editorial photograph created for RUCHI; not evidence that the recipe was physically cooked |
| Image generation tool state | Returned “Image generation limit reached” after accepted images; generation stopped per instruction |

## 2. Accepted images and visual review

| Recipe ID | Image file / manifest | Registered | Visual review result |
|---|---|---|---|
| `paneer-bhurji-rice-raita` | `/food/paneer-bhurji-rice-raita.webp` | yes (AI-ED illustrative provenance) | Present; 1184×880 WebP; steel thali with paneer, rice and cucumber raita. Paneer is cubed, not crumbled bhurji — description-review, not verified. |
| `quick-homemade-kimchi` | `/food/quick-homemade-kimchi.webp` | yes (AI-ED illustrative provenance) | Present; 1184×880 WebP; red gochugaru napa cabbage in ceramic bowl with spring onion; accurate. |
| `no-maida-no-yeast-bread` | `/food/no-maida-no-yeast-bread.webp` | yes (AI-ED illustrative provenance) | Present; 1184×880 WebP; sliced whole-wheat loaf with seeds and bowl of ghee; accurate. |
| `choco-nut-energy-balls` | `/food/choco-nut-energy-balls.webp` | yes (AI-ED illustrative provenance) | Present; 1184×880 WebP; cocoa date balls coated with almonds and pistachio, one bitten; accurate. |
| `instant-amla-candy` | `/food/instant-amla-candy.webp` | yes (AI-ED illustrative provenance) | Present; 1184×880 WebP; translucent sugar-coated green amla pieces in bowl; description-review (pieces resemble grapes). |
| `vrat-sabudana-khichdi` | `/food/vrat-sabudana-khichdi.webp` | yes (AI-ED illustrative provenance) | Present; 1184×880 WebP; sabudana pearls with peanuts, curry leaves and lemon in steel bowl; accurate. |
| `high-fiber-oats-chilla` | `/food/high-fiber-oats-chilla.webp` | yes (AI-ED illustrative provenance) | Present; 1184×880 WebP; golden oats chilla stack with mint chutney and vegetables; accurate. |
| `aloo-tikka-masala` | `/food/aloo-tikka-masala.webp` | yes (AI-ED illustrative provenance) | Present; 1184×880 WebP; potato tikka patties in orange gravy with cream in copper bowl; accurate. |
| `maharashtrian-masala-khichdi` | `/food/maharashtrian-masala-khichdi.webp` | yes (AI-ED illustrative provenance) | Present; 1184×880 WebP; yellow-green khichdi with peanuts and ghee in steel bowl; accurate. |
| `crispy-corn-chaat` | `/food/crispy-corn-chaat.webp` | yes (AI-ED illustrative provenance) | Present; 1184×880 WebP; fried corn with onion, tomato, chilli, sev and lemon; accurate. |
| `masala-peanuts` | `/food/masala-peanuts.webp` | yes (AI-ED illustrative provenance) | Present; 1184×880 WebP; roasted peanuts with curry leaves and dry chilli in clay bowl; accurate. |
| `paneer-stuffed-moong-dal-chilla` | `/food/paneer-stuffed-moong-dal-chilla.webp` | yes (AI-ED illustrative provenance) | Present; 1184×880 WebP; green moong chilla with paneer filling, mint chutney and onion; accurate. |
| `layered-matar-kachori` | `/food/layered-matar-kachori.webp` | yes (AI-ED illustrative provenance) | Present; 1184×880 WebP; flaky kachori broken open with green pea filling; accurate. |
| `shahi-tukda-rolls` | `/food/shahi-tukda-rolls.webp` | yes (AI-ED illustrative provenance) | Present; 1184×880 WebP; fried rolls filled with rabdi and dry fruits on blue plate; accurate. |

### Remaining 23 missing assets

| Recipe ID | Expected asset path | Status |
|---|---|---|
| `ragda-chaat` | `/food/ragda-chaat.webp` | MISSING — not created; no manifest entry |
| `whole-green-moong-dhokla` | `/food/whole-green-moong-dhokla.webp` | MISSING — not created; no manifest entry |
| `paneer-sprouts-sandwich` | `/food/paneer-sprouts-sandwich.webp` | MISSING — not created; no manifest entry |
| `malai-chole` | `/food/malai-chole.webp` | MISSING — not created; no manifest entry |
| `amritsari-paneer-bhurji` | `/food/amritsari-paneer-bhurji.webp` | MISSING — not created; no manifest entry |
| `instant-sambhar-premix` | `/food/instant-sambhar-premix.webp` | MISSING — not created; no manifest entry |
| `poha-cutlets` | `/food/poha-cutlets.webp` | MISSING — not created; no manifest entry |
| `besan-toast` | `/food/besan-toast.webp` | MISSING — not created; no manifest entry |
| `ragi-vegetable-dosa` | `/food/ragi-vegetable-dosa.webp` | MISSING — not created; no manifest entry |
| `sprouted-kala-chana-chaat` | `/food/sprouted-kala-chana-chaat.webp` | MISSING — not created; no manifest entry |
| `bharli-vangi` | `/food/bharli-vangi.webp` | MISSING — not created; no manifest entry |
| `sprouted-matki-usal` | `/food/sprouted-matki-usal.webp` | MISSING — not created; no manifest entry |
| `soya-chunk-pulao` | `/food/soya-chunk-pulao.webp` | MISSING — not created; no manifest entry |
| `dahi-tadka` | `/food/dahi-tadka.webp` | MISSING — not created; no manifest entry |
| `maharashtrian-thecha` | `/food/maharashtrian-thecha.webp` | MISSING — not created; no manifest entry |
| `raw-mango-mint-chutney` | `/food/raw-mango-mint-chutney.webp` | MISSING — not created; no manifest entry |
| `flaxseed-garlic-chutney` | `/food/flaxseed-garlic-chutney.webp` | MISSING — not created; no manifest entry |
| `poha-chivda` | `/food/poha-chivda.webp` | MISSING — not created; no manifest entry |
| `corn-cheese-tikki` | `/food/corn-cheese-tikki.webp` | MISSING — not created; no manifest entry |
| `masala-makhana` | `/food/masala-makhana.webp` | MISSING — not created; no manifest entry |
| `banana-oat-pancakes` | `/food/banana-oat-pancakes.webp` | MISSING — not created; no manifest entry |
| `dates-dry-fruit-barfi` | `/food/dates-dry-fruit-barfi.webp` | MISSING — not created; no manifest entry |
| `badam-milk` | `/food/badam-milk.webp` | MISSING — not created; no manifest entry |


## 3. Rejected first attempt for `instant-sambhar-premix`

The first generated image was inspected and rejected because it showed chicken drumsticks in a vegetarian sambhar and text on a jar label. The local WebP was deleted, no manifest entry was added, and the recipe is listed among the 23 missing assets. The image generator then returned “Image generation limit reached”; the replacement was not produced.

## 4. Browser rendering status

All 14 accepted images are present at the exact paths, decode as WebP at 1184×880, are registered under the exact recipe IDs, and returned HTTP 200 from the local Next.js dev server. The 173 existing images remain registered and their files remain present. Full authenticated browser visual review of all 210 recipe images was **NOT VERIFIED**; the 23 missing recipes currently fall back to the existing `FoodVisual` illustration fallback, which is not a food photograph.

## 5. Verification status

| Requirement | Result |
|---|---|
| All 37 new images present and visually reviewed | **FAIL — 14 present/reviewed, 23 missing** |
| Existing 173 images preserved | PASS |
| No Kulfi images while recipes held | PASS |
| Exact recipe IDs registered with AI-ED illustrative provenance | PASS for 14 accepted images |
| Each image decodes as 1184×880 WebP | PASS for 14 accepted images |
| All 210 recipe images render correctly | **FAIL — 23 missing; only 187 have photographs** |
