# RUCHI — Stage D.2 Image Completion Register

Date: 2026-12-23
Status: **PASS — all 37 new recipe images are present, verified and registered. No missing image IDs remain.**

## 1. Counts before and after D.2

| Item | D.2 start | D.2 end |
|---|---:|---:|
| Registered recipe images (manifest) | 187 | **210** |
| New recipe images present | 14 | **37** |
| Missing new recipe images | 23 | **0** |
| New images needing visual correction | 2 (`paneer-bhurji-rice-raita`, `instant-amla-candy`) | **0** (both replaced; `choco-nut-energy-balls` also replaced after recipe restoration) |
| WebP files in `public/food/` | 189 | **212** (210 registered + 2 pre-existing unreferenced files: `andhra-thali.webp`, `chapati.webp`, untouched) |
| Pre-expansion images preserved | 173 | **173** untouched |

The expected final registered image count of **210** is met. The two extra WebP files pre-date this stage and are not part of the manifest; they were not deleted.

## 2. Generation and pipeline

- Tool: existing image-generation pipeline, output 1184 × 880 JPEG source, converted with `/opt/homebrew/bin/cwebp -q 82 -m 6` to 1184 × 880 WebP.
- Visual inspection: each candidate inspected at 640 px preview before conversion/registration. Rejected candidates were not written into the app assets or manifest.
- Provenance string for every verified image: `AI-generated illustrative editorial photograph created for RUCHI. Not evidence that the recipe was physically cooked.`
- D.2 generation counts:
  - First run before rate limit: 10 images generated, 9 accepted, 1 rejected (`amritsari-paneer-bhurji`, first attempt showed paneer cubes in gravy instead of crumbled bhurji).
  - Service then returned busy/limit errors; generation stopped and was resumed once later.
  - Later run: 18 images generated, 17 accepted, 1 rejected (`instant-amla-candy`, first attempt looked like glossy citrus wedges with citrus segments and a lime-like cut fruit, not Indian gooseberry).
  - Total D.2 generated: 28; accepted 26; rejected 2. The 26 accepted include 3 replacements (`paneer-bhurji-rice-raita`, `instant-amla-candy`, `choco-nut-energy-balls`) and 23 previously missing images.

## 3. Replacement images (inspected before overwriting)

| Recipe id | Old issue | New image content | File / manifest updated |
|---|---|---|---|
| `paneer-bhurji-rice-raita` | D.1 asset was `description-review` and showed an incorrect preparation | Soft finely crumbled paneer bhurji (not cubes), steamed white rice and a small bowl of cucumber raita on a white plate | Overwrote `public/food/paneer-bhurji-rice-raita.webp`; alt updated; `verification: "verified"` |
| `instant-amla-candy` | D.1 asset was `description-review`; first D.2 attempt showed citrus-like wedges and was rejected | Glossy jaggery-coated amla chunks in a bowl with fresh green amla cut open showing firm pale flesh and a pit; no grapes/citrus segments | Overwrote `public/food/instant-amla-candy.webp`; alt updated; `verification: "verified"` |
| `choco-nut-energy-balls` | Old image showed pistachios after recipe restoration to source-supported cashew | Eight matte cocoa date-and-nut balls with almond pieces; whole almonds and cashews beside; no pistachios | Overwrote `public/food/choco-nut-energy-balls.webp`; alt updated; `verification: "verified"` |

Original D.1 replacements are recorded here; the 173 pre-expansion images were not touched.

## 4. All 37 new recipe images

All rows: file exists at `public/food/<id>.webp`, WebP decodes, 1184 × 880, manifest entry present with `verification: "verified"` and AI-generated provenance, visual inspection passed, Chromium browser load passed.

| # | Recipe id | Name | Role | Origin | Visual review note |
|---:|---|---|---|---|---|
| 1 | `ragda-chaat` | Zero-Oil Ragda Chaat | snack | D.2 new | Ragda pea curry over potato patties with onion, sev and chutneys; accepted |
| 2 | `whole-green-moong-dhokla` | Whole Green Moong Dhokla | breakfast | D.2 new | Green dhokla squares with sesame/curry-leaf tempering; accepted |
| 3 | `paneer-sprouts-sandwich` | Paneer & Sprouts Sandwich | breakfast | D.2 new | Toasted sandwich with visible paneer and sprouts; accepted |
| 4 | `paneer-bhurji-rice-raita` | Paneer Bhurji Rice & Cucumber Raita | lunch | D.1 replaced in D.2 | Crumbled bhurji, rice, cucumber raita; accepted |
| 5 | `instant-amla-candy` | Instant Amla Candy (No Sun-Drying) | snack | D.1 replaced in D.2 | Glossy jaggery-coated amla chunks and fresh amla; citrus-like first attempt rejected |
| 6 | `malai-chole` | Malai Chole | lunch | D.2 new | Creamy chickpea curry with cream swirl; accepted |
| 7 | `amritsari-paneer-bhurji` | Amritsari Paneer Bhurji | breakfast | D.2 new | Crumbled paneer coated in besan-curd masala; first attempt rejected (cube-like) |
| 8 | `instant-sambhar-premix` | Instant Sambhar Premix | premix | D.2 new | Vegetarian roasted lentil-spice powder with dried chillies; no label or meat; accepted |
| 9 | `poha-cutlets` | Poha Cutlets | snack | D.2 new | Golden pan-fried patties; accepted |
| 10 | `besan-toast` | Besan Toast | breakfast | D.2 new | Besan-coated toast with onion/tomato and chutney; accepted |
| 11 | `ragi-vegetable-dosa` | Ragi Vegetable Dosa | breakfast | D.2 new | Brown ragi dosa with vegetable filling; accepted |
| 12 | `sprouted-kala-chana-chaat` | Sprouted Kala Chana Chaat | snack | D.2 new | Dark sprouted black chickpea bowl; accepted |
| 13 | `bharli-vangi` | Maharashtrian Bharli Vangi | lunch | D.2 new | Small stuffed baby brinjals in dark gravy, one cut open to show stuffing; accepted |
| 14 | `sprouted-matki-usal` | Sprouted Matki Usal | lunch | D.2 new | Dark sprouted matki bean curry with coriander; accepted |
| 15 | `soya-chunk-pulao` | Soya Chunk Pulao | lunch | D.2 new | Rice with visible soya chunks, peas, carrot and whole spices; accepted |
| 16 | `dahi-tadka` | Dahi Tadka | side | D.2 new | Pale curd curry with mustard seeds, dried red chillies, curry leaves; accepted |
| 17 | `maharashtrian-thecha` | Maharashtrian Thecha | condiment | D.2 new | Coarse dark-green chilli-garlic-peanut condiment with lemon; accepted |
| 18 | `raw-mango-mint-chutney` | Raw Mango & Mint Chutney | condiment | D.2 new | Bright green chutney with raw mango wedge and mint; accepted |
| 19 | `flaxseed-garlic-chutney` | Roasted Flaxseed & Garlic Chutney (Dry Powder) | condiment | D.2 new | Dry coarse brown powder with flax, sesame and garlic beside; accepted |
| 20 | `choco-nut-energy-balls` | Choco-Nut Energy Balls (No Added Sugar) | snack | D.1 replaced in D.2 | Cocoa balls with almonds and cashews beside; no pistachios; accepted |
| 21 | `poha-chivda` | Roasted Poha Chivda (Low-Oil) | snack | D.2 new | Dry poha mixture with peanuts, raisins, coconut and curry leaves; accepted |
| 22 | `corn-cheese-tikki` | Corn & Paneer/Cheese Tikki | snack | D.2 new | Golden corn-paneer tikkis, one broken to show kernels; accepted |
| 23 | `masala-makhana` | Roasted Masala Makhana (Fox Nuts) | snack | D.2 new | White puffed makhana with warm spice coating; accepted |
| 24 | `banana-oat-pancakes` | Banana Oat Pancakes | breakfast | D.2 new | Stack of pancakes with banana slices and honey; accepted |
| 25 | `dates-dry-fruit-barfi` | Dates & Dry Fruit Barfi (No Added Sugar) | dessert | D.2 new | Cut dark date squares with nuts and seeds; accepted |
| 26 | `badam-milk` | Instant Badam Milk | beverage | D.2 new | Pale saffron-tinted milk with saffron, almonds and cardamom; accepted |
| 27 | `quick-homemade-kimchi` | Homemade Napa Cabbage Kimchi | side | D.1 kept | Verified in D.1; no D.2 change needed |
| 28 | `no-maida-no-yeast-bread` | No-Maida, No-Yeast, No-Knead Bread | breakfast | D.1 kept | Verified in D.1; no D.2 change needed |
| 29 | `vrat-sabudana-khichdi` | Vrat Sabudana Khichdi | breakfast | D.1 kept | Verified in D.1; no D.2 change needed |
| 30 | `high-fiber-oats-chilla` | High-Fiber Oats Chilla | breakfast | D.1 kept | Verified in D.1; recipe method updated for added vegetables/herbs, image remains consistent |
| 31 | `aloo-tikka-masala` | Aloo Tikka Masala | lunch | D.1 kept | Verified in D.1; recipe now uses cream, image remains consistent |
| 32 | `maharashtrian-masala-khichdi` | Maharashtrian Masala Khichdi | lunch | D.1 kept | Verified in D.1; no D.2 change needed |
| 33 | `crispy-corn-chaat` | Crispy Corn Chaat | snack | D.1 kept | Verified in D.1; capsicum added to recipe, image remains consistent |
| 34 | `masala-peanuts` | Masala Peanuts | snack | D.1 kept | Verified in D.1; curry leaves added to recipe, image remains consistent |
| 35 | `paneer-stuffed-moong-dal-chilla` | Paneer-Stuffed Moong Dal Chilla | breakfast | D.1 kept | Verified in D.1; tomato added to recipe, image remains consistent |
| 36 | `layered-matar-kachori` | Layered Matar Kachori | snack | D.1 kept | Verified in D.1; method wording changed, image remains consistent |
| 37 | `shahi-tukda-rolls` | Shahi Tukda Rolls | dessert | D.1 kept | Verified in D.1; method wording changed, image remains consistent |

(The table order follows `RECIPES_L`; it is not the numeric recipe-number order.)

## 5. Technical verification results

| Check | Result |
|---|---|
| Manifest entries | **210** total; all 37 new recipes present |
| All 37 new asset files exist | **37/37** |
| WebP decode (PIL `load()`) | **37/37**; all `WEBP`; overall folder 212/212 decode OK |
| Dimensions | **37/37** exactly 1184 × 880; manifest metadata matches |
| Recipe ID ↔ manifest key ↔ file path | **37/37** match |
| Provenance | all 37 contain AI-generated illustrative provenance |
| Verification field | all 37 = `"verified"` (after actual inspection); no new/corrected asset left `description-review` |
| Duplicate image hashes | **0 duplicate hash groups** across `public/food/*.webp` |
| Manifest missing files | none |
| Manifest unreferenced files | `andhra-thali.webp`, `chapati.webp` — pre-existing, untouched |
| HTTP asset check on dev server | 37/37 returned `200 image/webp` |
| Browser rendering (Chromium, http://127.0.0.1:3100) | 37/37 loaded as `HTMLImageElement` with `naturalWidth === 1184 && naturalHeight === 880`; 0 failures |
| In-app visual spot check on homepage | New recipes visible with updated alt text (e.g. `Paneer Bhurji Rice & Cucumber Raita` with crumbled bhurji/rice/raita alt, `Besan Toast`, `No-Maida... Bread`) |
| `choco-nut-energy-balls` manifest alt | stale pistachio wording removed; now almonds/cashews |
| Contact sheet | `recipe-import/STAGE_D2_CONTACT_SHEET.jpg` — 1820 × 2772 JPEG, 37 thumbnails with recipe name and ID underneath, generated 2026-12-23 |

## 6. Owner review item

The contact sheet includes recipe names and IDs beneath each thumbnail (not inside app assets). Owner visual review of the contact sheet is pending; no image ID remains missing or awaiting replacement.
