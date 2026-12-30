# STAGE P6.1 — CANONICAL INGREDIENT EVIDENCE

Date: 2026-12-29
Scope: investigation and conditional approval only. **No ingredient was added, removed or edited in the live catalog.** The existing **162** canonical ingredients are preserved unchanged. No existing nutrition value is overwritten.

## 1. Approval rule and outcome

Each proposed identity was checked against the owner conditions: genuinely distinct; required by at least one approved recipe (or an approved authored swap); cannot correctly reuse an existing id; preparation state accurate; nutrition provenance documented; allergen classification correct; aliases evidence-backed; Kitchen matching unambiguous.

Outcome: **22 new canonical identities conditionally approved** (not 23, and not forced to 185). The proposed `basa` and `kingfish` identities are **not added**; the new `soya-boiled` prepared-state identity is added because source #19/#24 explicitly use boiled weight. Existing 162 + 22 = **potential total 184**.

| Change | Count | Ids |
|---|---|---|
| New identities proposed for approval | 22 | see table below |
| Previously proposed identities not added | 2 | `basa`, `kingfish` |
| Previously proposed 23 changed | — | `soya-boiled` added; `basa`/`kingfish` removed |
| Existing ingredients preserved | 162 | unchanged |
| Alias additions on existing id | 1 | `fennel powder` on `fennel-seeds` |
| Alias on new id from source | 1 | `korralu` on `foxtail-millet` |
| Alias correction required in implementation | 1 | remove `mozzarella` from existing `cheese` aliases (existing recipes using `cheese` unchanged) |
| New pantry additions | 0 | `ASSUMED_PANTRY` unchanged |

## 2. Approved new canonical identities (22)

Allergy key: `—` = no declared allergen; "fail-closed …" = existing `unknownFor` policy returns unknown for the listed allergens; milk/soy/fish/wheat are declared allergens. New profiles are **provisional** unless marked reference-based; none are independently verified product measurements.

| # | id | Name / category | Prep state and measurement basis | Per 100 g (kcal / P / C / F / fibre) | Reference / provenance status | Allergen profile | Required by; swap use |
|---|---|---|---|---|---|---|---|
| 1 | `soya-granules` | Soya granules, dry / protein | Dry weight before hot-water soak. Recipe stores dry grams. | 345 / 52 / 33 / 0.5 / 13 | Follows existing RUCHI `soya-chunks` dry profile (same defatted soy food). USDA FNDDS "Textured vegetable protein, dry" (366/51.1/33.1/3.7/17.5) is a close cross-check; **no product label captured; brand label required.** | soy | Required #1; #8 (held); dry swap from #1 |
| 2 | `soya-boiled` | Boiled, squeezed soya (granules/chunks) / protein | Prepared/boiled, drained and squeezed weight. Used for 30 g (#19) and 40 g (#24); **not** a dry weight. | 138 / 21 / 13 / 0.2 / 5 | Published boiled-soya-chunks estimate (Clearcals, 2025-03-21, https://clearcals.com/blogs/soya-chunks-calories: 138 kcal/21 P/13 C/0.2 F/~5 fibre). Other published estimates range 16–23 g protein/100 g; no official USDA boiled entry. **Provisional; pack/weigh required.** No universal hydration ratio used. | soy | Required #19, #24 (boiled weight) |
| 3 | `broccoli` | Broccoli / vegetable | Raw edible florets | 34 / 2.8 / 6.6 / 0.4 / 2.6 | USDA FoodData Central SR Legacy raw broccoli, record page https://fdc.nal.usda.gov/food-details/170379/nutrients (verified in P6.1 lookup). | — | Required #3, #24 |
| 4 | `quinoa` | Quinoa, uncooked / grain | Raw dry grain; rinsed | 368 / 14.1 / 64.2 / 6.1 / 7 | Standard raw-quinoa composition (USDA-style); exact record URL not captured in P6.1. **Provisional; reference gap.** | — | Required #4 |
| 5 | `rajma-cooked` | Kidney beans, boiled / protein | Boiled drained weight; not dry `rajma` | 127 / 8.7 / 22.8 / 0.5 / 6.4 | Standard boiled-legume estimate; exact reference URL not captured. **Provisional.** | — | Required #4 |
| 6 | `sweet-potato` | Sweet potato / vegetable | Raw edible root | 86 / 1.6 / 20.1 / 0.1 / 3 | Standard raw sweet-potato composition; exact reference not captured. **Provisional.** | — | Required #9 |
| 7 | `peri-peri-seasoning` | Peri-peri seasoning / spice | Dry composite blend; 1.5 tsp converted to 3.75 g estimate | 280 / 10 / 55 / 6 / 15 | **Provisional composite estimate; exact product label required.** Brand composition varies. | fail-closed: wheat, milk, soy, mustard, sesame | Required #9 |
| 8 | `paneer-low-fat` | Low-fat paneer / dairy | Fresh paneer, edible weight | 160 / 18 / 2 / 9 / 0 | **Label-based:** Desi Fresh Foods Low Fat Paneer, 100 g serving (160 kcal, 18 g P, 2 g C, 9 g F, 0 fibre), https://desifreshfoods.com/products/paneer/low-fat-paneer (2025-03-13). Brand-specific; label check required. Replaces Stage P6 provisional 200/24/13. | milk | Required #6, #12, #32; swap from regular paneer |
| 9 | `zucchini` | Zucchini / vegetable | Raw edible squash | 17 / 1.2 / 3.1 / 0.3 / 1 | Standard raw zucchini composition; exact reference not captured. **Provisional.** | — | Required #15 |
| 10 | `tilapia` | Tilapia, raw / protein | Raw boneless fillet | 96 / 20.1 / 0 / 1.7 / 0 | USDA FoodData Central SR Legacy "Fish, tilapia, raw", https://fdc.nal.usda.gov/food-details/175176/nutrients (SR Legacy, published 2019-04-01; values confirmed in P6.1 lookup). | fish | Required #15 default |
| 11 | `lettuce` | Lettuce / vegetable | Raw shredded leaves | 15 / 1.4 / 2.9 / 0.2 / 1.3 | Standard raw lettuce composition; exact reference not captured. **Provisional.** | — | Required #22 |
| 12 | `pita-bread` | Pita bread / grain | Baked white wheat pita | 275 / 9.1 / 55.7 / 1.2 / 2.2 | Standard pita-bread reference estimate; exact label/URL not captured. **Provisional; label required.** | wheat; fail-closed milk, soy, sesame | Required #22 default; swap to chapati |
| 13 | `foxtail-millet` | Foxtail millet / grain | Raw dry grain | 351 / 12.3 / 60.1 / 4.3 / 8 | Standard raw foxtail-millet composition (IFCT/USDA style); exact record not captured. **Provisional.** Telugu alias `korralu` is supplied by source #28. | — | Required #28 |
| 14 | `skimmed-milk` | Skimmed milk / dairy | Liquid; density 1.03 g/ml estimated for 150 ml → 154.5 g | 34 / 3.4 / 5 / 0.1 / 0 | Standard nonfat-milk composition; exact reference/label not captured. **Provisional; label required.** | milk | Required #31; swap from regular milk |
| 15 | `masoor-dal` | Masoor dal (red lentils), dry / pantry category | Dry raw lentil; washed before cooking | 352 / 25 / 63 / 1.1 / 10.7 | Standard dry red-lentil composition; exact reference not captured. **Provisional.** | — | Required #21, #30; swap to moong |
| 16 | `kala-chana-cooked` | Black chickpeas, boiled / protein | Boiled drained weight; not dry chana and not raw sprouts | 164 / 8.9 / 27.4 / 2.6 / 7.6 | USDA boiled chickpeas (no salt) proxy, https://fdc.nal.usda.gov/food-details/173757/nutrients (SR Legacy 2019-04-01); **not a black-chana-specific sample**. Distinct from existing `chickpeas-cooked` (kabuli) and raw `sprouted-black-chickpeas`; **provisional for variety**. | — | Required #10 (boiled weight) |
| 17 | `biryani-masala` | Biryani masala / spice | Dry composite blend; 1 tsp = 2.5 g estimated | 300 / 10 / 55 / 8 / 15 | **Provisional composite estimate; exact product label required.** | fail-closed: wheat, milk, soy, mustard, sesame | Required #10 |
| 18 | `roasted-chana` | Roasted whole Bengal gram (bhuna chana) / protein | Ready-to-eat whole roasted chickpeas; not split `roasted-chana-dal` and not dry `chana-dried` | 364 / 19 / 61 / 6 / 17 | **Provisional roasted-legume estimate; exact brand/label required.** | — (check label for cross-contact) | Required #33 |
| 19 | `tomato-sauce` | Tomato / pizza sauce / condiment | Bottled composite sauce; 2 tbsp = 30 g | 70 / 1.5 / 15 / 1 / 1 | **Provisional composite estimate; exact product label required.** | fail-closed: milk, wheat, soy, mustard, sesame | Required #18 |
| 20 | `mozzarella` | Mozzarella / dairy | Grated cheese, edible weight | 280 / 22 / 2.2 / 17 / 0 | **Provisional mozzarella estimate; product label required.** Existing `cheese` is processed cheese (402/25/33) and currently carries the alias `mozzarella`; implementation must remove that alias from `cheese` and assign `mozzarella` to this id. | milk | Required #18 |
| 21 | `whole-wheat-chapati` | Whole-wheat chapati / grain | Cooked wheat flatbread; 1 small piece = 45 g estimated | 294 / 11.8 / 47.1 / 7.4 / 4.4 | USDA FoodData Central SR Legacy "Chapati or roti, plain, commercially prepared", https://fdc.nal.usda.gov/food-details/171844/nutrients (lookup verified). Commercial plain chapati is a **proxy** for home whole-wheat chapati; fibre may be higher at home. | wheat; fail-closed milk, soy, sesame | Required #2; swap for pita #22 |
| 22 | `oat-flour` | Oat flour / grain | Milled oats, dry | 404 / 14.7 / 65.7 / 9.1 / 6.5 | Standard milled-oat composition; exact reference/label not captured. **Provisional.** | — (oat cross-contact note; check label) | Required #35; swap from oats (grind) |

### Existing profile that needs a label check (not new, not modified)

`whey-protein`: existing profile 400 kcal / 80 g P / 10 g C / 5 g F / 0 fibre per 100 g, explicitly "Provisional chocolate whey powder label estimate (1 scoop = 30 g); product label required". Used by #31 and #35. P6.1 did **not** find a product label. The 30 g scoop is only a catalog reference; it must not be assumed for every whey product. Recipe copy and label check must say to weigh/check your product; nutrition stays provisional/estimated.

## 3. Identities investigated and rejected or reused

| Candidate | Decision | Reason |
|---|---|---|
| `basa` | **Not added** | Proposed only as an optional swap variant in #15; no approved recipe requires it as default; exact species/label evidence not verified in this stage; source alternative remains tip-only. |
| `kingfish` | **Not added** | Same reason; existing generic `fish` is not silently used for a falsely precise species profile. |
| Fennel powder | Reuse `fennel-seeds`; add alias `fennel powder` | Source uses fennel powder; same botanical spice; no separate nutrient identity. |
| Firm tofu | Reuse `tofu` | Existing 144 kcal/15 P per 100 g fits firm tofu block. |
| Prawns | Reuse `prawn` | Existing aliases include prawns/shrimp/royyalu. |
| Vanilla extract | Reuse `vanilla-extract` | Existing Stage P3 identity. |
| Roasted peanuts | Reuse `peanut` | Catalog has one peanut profile; recipe notes roasted form. |
| Cooked rice | Reuse `cooked-rice` | Existing 130 kcal/2.7 P per 100 g; used #6, #19. |
| Dry rice | Reuse `rice` | Existing 345 kcal/6.8 P per 100 g; used #10, #17, #14. |
| Whole-wheat bread | Reuse `whole-wheat-bread` (#25) | Sliced bread is distinct from `whole-wheat-chapati` and `pita-bread`. |
| Cheese | Keep existing `cheese` for #18 swap | Processed cheese profile differs from mozzarella; new `mozzarella` needed; alias conflict corrected. |
| Basa/kingfish via generic `fish` | Rejected | Would combine species into a single imprecise profile, which the owner condition forbids. |
| `paneer-low-fat` merged into `paneer` | Rejected | Milkfat differs materially (label 9 g vs existing paneer 22 g fat/100 g). |
| `soya-boiled` merged into dry `soya-chunks` / `soya-granules` | Rejected | Prepared weight has much lower protein concentration; merging would recreate the P6 nutrition error. |
| `kala-chana-cooked` merged into `chickpeas-cooked` or `sprouted-black-chickpeas` | Rejected | Variety/prep state differs; nutrition values are similar but Kitchen matching and recipe meaning differ. |
| `roasted-chana` merged into `roasted-chana-dal` or `chana-dried` | Rejected | Split roasted dal and raw dried chickpeas are different foods/prep states. |
| `fennel powder` as new id | Rejected | Unnecessary duplicate of `fennel-seeds`. |

## 4. Aliases and Kitchen matching

| Alias change | Target id | Evidence | Kitchen effect |
|---|---|---|---|
| Add `fennel powder` | `fennel-seeds` | Source #20 says "fennel powder". Existing aliases: fennel seeds, saunf, perumjeerakam. | User searching "fennel powder" resolves to `fennel-seeds`; existing `fennel-seeds` density converts ½ tsp to grams. No new id. |
| Add `korralu` (and keep `foxtail millet`) | `foxtail-millet` (new) | Source #28 writes "foxtail millet (korralu)". | Telugu users can find foxtail millet. No other Telugu alias is invented. |
| Remove `mozzarella` from `cheese` aliases | `cheese` (existing) / `mozzarella` (new) | Existing `cheese` is processed cheese; P6.1 creates true `mozzarella`. | "Mozzarella" resolves to `mozzarella`, not processed cheese. Existing recipe ingredientIds using `cheese` are unchanged. |
| New ids without Telugu alias | all other 21 new ids | No source-supported Telugu name verified; do not invent. | Search works by English name and listed English aliases only. |

Kitchen matching is by canonical `ingredientId` plus existing alias resolution. Every new identity is a distinct required line or approved swap target. No new identity is added to `ASSUMED_PANTRY`; they block Start until the user confirms they have them (or applies an authored swap). No universal substitution or auto-matching between dry/cooked/prepared states is introduced.

## 5. Allergen classification review for new identities

Existing 10-allergen vocabulary and fail-closed `unknownFor` behavior remain unchanged. Planned profiles:

| id | Declared allergens | Fail-closed unknowns | Reason |
|---|---|---|---|
| `soya-granules` | soy | — | Soy protein |
| `soya-boiled` | soy | — | Soy protein, prepared state |
| `broccoli`, `quinoa`, `rajma-cooked`, `sweet-potato`, `zucchini`, `lettuce`, `foxtail-millet`, `masoor-dal`, `kala-chana-cooked`, `roasted-chana`, `oat-flour` | — | — | Single foods; oats cross-contact note, label check |
| `peri-peri-seasoning` | — | wheat, milk, soy, mustard, sesame | Composite blend; label-dependent |
| `biryani-masala` | — | wheat, milk, soy, mustard, sesame | Composite blend; label-dependent |
| `tomato-sauce` | — | milk, wheat, soy, mustard, sesame | Bottled composite sauce; label-dependent |
| `paneer-low-fat`, `skimmed-milk`, `mozzarella` | milk | — | Dairy |
| `tilapia` | fish | — | Fish species, exact species profile |
| `pita-bread`, `whole-wheat-chapati` | wheat | milk, soy, sesame | Wheat flatbread; commercial traces fail closed |

`stage-d` invariant must stay true: every ingredient except documented `dosakaya` has an explicit allergen profile, and `validateDietClassification()` returns `[]`. Diet: only `tilapia` needs adding to `MEAT_INGREDIENTS` (`prawn` already there); `basa`/`kingfish` not added. Recipes #15/#20 remain `nonveg`; all others are `veg` or `egg` as classified in the food safety review.

## 6. Provenance limitations

- Verified-in-stage references exist for tilapia, broccoli, chapati and low-fat paneer label. The remaining new profiles are **provisional estimates**, not independently verified values. Exact FDC IDs/source versions were not invented; where a lookup was not captured, the report says so.
- Reference gaps and label requirements are repeated in the final acceptance report so implementation can capture labels before claiming verified nutrition.
