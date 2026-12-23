# RUCHI — Stage D Image Asset Register

Date: 2026-12-22
Status: **FAIL / BLOCKED — 0 of 37 new images created**

## 1. Existing assets preserved

- Existing recipe image assets in `public/food/`: **175 WebP files** (173 recipe images + `chapati.webp` + `andhra-thali.webp`), unchanged.
- Existing image manifest entries: **173**, unchanged.
- No existing image was overwritten, replaced, deleted or reused for a new recipe.
- Reused recipes `palak-paneer` and `masala-chaas` continue to use their existing verified images.

## 2. Image creation attempt

The project image-generation tool was called for the first batch of new recipe images. It returned:

- “Image generation is very busy, so no image was made.”
- “Image generation limit reached. Try again later, or continue without generating images.”

Per Stage D instruction, the image portion was stopped and no placeholder, stock, unrelated or reused image was substituted. No new manifest entries were fabricated. New recipes currently render through the existing FoodVisual text/SVG fallback in the browser; this is a fallback, not a completed food photograph.

- Images created: **0**
- Images visually reviewed: **0**
- New images rendered in browser: **0**
- Manifest entries added: **0**

## 3. Missing assets (exact list)

All 37 are missing from `public/food/` and `src/lib/data/image-manifest.ts`. Held Kulfi recipes are intentionally not requested.

| # | Recipe ID | Required asset path | Format target | Status |
|---:|---|---|---|---|
| 1 | `ragda-chaat` | `/food/ragda-chaat.webp` | 1184×880 WebP | MISSING |
| 2 | `whole-green-moong-dhokla` | `/food/whole-green-moong-dhokla.webp` | 1184×880 WebP | MISSING |
| 3 | `paneer-sprouts-sandwich` | `/food/paneer-sprouts-sandwich.webp` | 1184×880 WebP | MISSING |
| 4 | `paneer-bhurji-rice-raita` | `/food/paneer-bhurji-rice-raita.webp` | 1184×880 WebP | MISSING |
| 5 | `quick-homemade-kimchi` | `/food/quick-homemade-kimchi.webp` | 1184×880 WebP | MISSING |
| 6 | `no-maida-no-yeast-bread` | `/food/no-maida-no-yeast-bread.webp` | 1184×880 WebP | MISSING |
| 7 | `choco-nut-energy-balls` | `/food/choco-nut-energy-balls.webp` | 1184×880 WebP | MISSING |
| 8 | `instant-amla-candy` | `/food/instant-amla-candy.webp` | 1184×880 WebP | MISSING |
| 9 | `vrat-sabudana-khichdi` | `/food/vrat-sabudana-khichdi.webp` | 1184×880 WebP | MISSING |
| 10 | `high-fiber-oats-chilla` | `/food/high-fiber-oats-chilla.webp` | 1184×880 WebP | MISSING |
| 11 | `malai-chole` | `/food/malai-chole.webp` | 1184×880 WebP | MISSING |
| 12 | `amritsari-paneer-bhurji` | `/food/amritsari-paneer-bhurji.webp` | 1184×880 WebP | MISSING |
| 13 | `aloo-tikka-masala` | `/food/aloo-tikka-masala.webp` | 1184×880 WebP | MISSING |
| 14 | `instant-sambhar-premix` | `/food/instant-sambhar-premix.webp` | 1184×880 WebP | MISSING |
| 15 | `maharashtrian-masala-khichdi` | `/food/maharashtrian-masala-khichdi.webp` | 1184×880 WebP | MISSING |
| 16 | `layered-matar-kachori` | `/food/layered-matar-kachori.webp` | 1184×880 WebP | MISSING |
| 17 | `shahi-tukda-rolls` | `/food/shahi-tukda-rolls.webp` | 1184×880 WebP | MISSING |
| 18 | `crispy-corn-chaat` | `/food/crispy-corn-chaat.webp` | 1184×880 WebP | MISSING |
| 19 | `masala-peanuts` | `/food/masala-peanuts.webp` | 1184×880 WebP | MISSING |
| 20 | `paneer-stuffed-moong-dal-chilla` | `/food/paneer-stuffed-moong-dal-chilla.webp` | 1184×880 WebP | MISSING |
| 21 | `poha-cutlets` | `/food/poha-cutlets.webp` | 1184×880 WebP | MISSING |
| 22 | `besan-toast` | `/food/besan-toast.webp` | 1184×880 WebP | MISSING |
| 23 | `ragi-vegetable-dosa` | `/food/ragi-vegetable-dosa.webp` | 1184×880 WebP | MISSING |
| 24 | `sprouted-kala-chana-chaat` | `/food/sprouted-kala-chana-chaat.webp` | 1184×880 WebP | MISSING |
| 25 | `bharli-vangi` | `/food/bharli-vangi.webp` | 1184×880 WebP | MISSING |
| 26 | `sprouted-matki-usal` | `/food/sprouted-matki-usal.webp` | 1184×880 WebP | MISSING |
| 27 | `soya-chunk-pulao` | `/food/soya-chunk-pulao.webp` | 1184×880 WebP | MISSING |
| 28 | `dahi-tadka` | `/food/dahi-tadka.webp` | 1184×880 WebP | MISSING |
| 29 | `maharashtrian-thecha` | `/food/maharashtrian-thecha.webp` | 1184×880 WebP | MISSING |
| 30 | `raw-mango-mint-chutney` | `/food/raw-mango-mint-chutney.webp` | 1184×880 WebP | MISSING |
| 31 | `flaxseed-garlic-chutney` | `/food/flaxseed-garlic-chutney.webp` | 1184×880 WebP | MISSING |
| 32 | `poha-chivda` | `/food/poha-chivda.webp` | 1184×880 WebP | MISSING |
| 33 | `corn-cheese-tikki` | `/food/corn-cheese-tikki.webp` | 1184×880 WebP | MISSING |
| 34 | `masala-makhana` | `/food/masala-makhana.webp` | 1184×880 WebP | MISSING |
| 35 | `banana-oat-pancakes` | `/food/banana-oat-pancakes.webp` | 1184×880 WebP | MISSING |
| 36 | `dates-dry-fruit-barfi` | `/food/dates-dry-fruit-barfi.webp` | 1184×880 WebP | MISSING |
| 37 | `badam-milk` | `/food/badam-milk.webp` | 1184×880 WebP | MISSING |

## 4. Required provenance when images are later created

Intended method: original AI-generated editorial food imagery (`AI-ED`) created for RUCHI, matching the final approved recipe variant. Provenance text must be:

`AI-generated editorial photograph created for RUCHI. Not evidence that the recipe was physically cooked.`

Required verification before marking verified: file existence, WebP decode, 1184×880 dimensions, correct recipe ID, manifest entry, visual correspondence with the actual recipe (no wrong dish, no text/watermark), provenance, and browser rendering. None of these can be marked complete for the 37 missing assets.

## 5. Held recipes

No images were created for the five held Kulfi variants: `kulfi-saffron-pistachio`, `kulfi-rose`, `kulfi-mango`, `kulfi-paan`, `kulfi-chocolate`. This matches the hold decision.
