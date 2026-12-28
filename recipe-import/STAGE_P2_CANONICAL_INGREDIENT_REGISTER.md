# STAGE P2 — CANONICAL INGREDIENT REGISTER (proposed additions)

Date: 2026-12-24
Status: **Proposed only. No ingredient added to `src/lib/data/ingredients.ts`. The existing 144 records are not
modified or overwritten. Owner approval D-20/D-21 required.**

Proposed registry count after approval: **144 → 162** (+18). Every proposed addition is used by at least one
recipe; no unused ingredient is proposed.

Terminology:
- **nutrition source** = where the per-100 g values come from.
- **nutrient basis** = the food state the per-100 g values describe (raw, dry, cooked, powder, blend).
- **measurement evidence** = how household measures convert, or "g only" when recipe lines store grams.
- **allergen profile** = proposed `INGREDIENT_ALLERGENS` entry. All ten allergens are in the existing vocabulary:
  milk, egg, wheat, peanut, tree_nut, sesame, soy, fish, shellfish, mustard. Missing entries fail closed as
  UNKNOWN.
- **`unknownFor`** = fail closed only when the user selects one of the listed allergens; other selected allergens
  are treated as not present. Used for label-dependent composites until a label is recorded, matching the
  existing `oil` pattern.
- **provisional** = estimated value or estimated profile; a named product label replaces it.

## 1. Proposed additions (18) — complete register

Values are per 100 g edible portion (per 100 ml for liquids), with fiber where supported.

### 1. `egg-white`
| Field | Value |
|---|---|
| Canonical ID | `egg-white` |
| Display name | Egg white |
| Regional aliases | egg white, egg whites, anda ka safed (Hindi, review) |
| Food identity | Albumen of chicken egg, separated from yolk |
| Preparation state | Raw, fresh |
| Existing equivalent / near-equivalent | `egg` (whole egg 155 kcal, 13 P) — near, **not equivalent**; do not alias or merge |
| Nutritional source | USDA FoodData Central: Egg, white, raw, fresh |
| Nutrient basis | Per 100 g raw edible white: **52 kcal / 10.9 P / 0.73 C / 0.17 F / 0 fiber** |
| Measurement evidence | 1 large white ≈ 33 g (USDA); recipes store grams (66 g for #21, 33 g for #24); optional piece mass entry if count is used |
| Allergen profile | `{ allergens: ["egg"] }` |
| Dietary classification | Egg product (not meat); recipes using it are `nonveg` because they also contain chicken |
| Recipe usage | #21 required (66 g); #24 required (33 g) |
| Required or optional | Required in both |
| Category / tags / cost | category `protein`; tags `high-protein`, `expires-fast`; cost ₹12/100 g (estimate) |

### 2. `chicken-mince`
| Field | Value |
|---|---|
| Canonical ID | `chicken-mince` |
| Display name | Chicken mince (ground chicken) |
| Regional aliases | chicken mince, minced chicken, ground chicken, chicken keema, murgh keema |
| Food identity | Raw minced chicken meat (lean cut assumed) |
| Preparation state | Raw; cooked to 74°C in #21 and #27 |
| Existing equivalent / near-equivalent | `chicken-breast` (whole muscle 165 kcal, 31 P, 3.6 F) — **not equivalent**; mince has higher and variable fat |
| Nutritional source | USDA FoodData Central: Chicken, ground, raw |
| Nutrient basis | Per 100 g raw: **143 kcal / 17.4 P / 0 C / 8.1 F / 0 fiber** (approx. 8 % fat mince; cut-dependent) |
| Measurement evidence | g only; no reliable piece mass or density |
| Allergen profile | `{ allergens: [] }` — meat carries no declarable allergen; diet gate handles it |
| Dietary classification | **Meat / poultry** — must be added to `MEAT_INGREDIENTS` in `src/lib/data/diet.ts` |
| Recipe usage | #21 required (60 g); #27 required (150 g) |
| Required or optional | Required in both |
| Category / tags / cost | category `protein`; tags `high-protein`, `expires-fast`; cost ₹36/100 g (estimate) |

### 3. `honey`
| Field | Value |
|---|---|
| Canonical ID | `honey` |
| Display name | Honey |
| Regional aliases | honey, madhu, shehad (Hindi, review), tene (Telugu, review) |
| Food identity | Liquid honey |
| Preparation state | Liquid, ready to use |
| Existing equivalent / near-equivalent | `sugar`, `jaggery` — different sugars; not equivalent |
| Nutritional source | USDA FoodData Central: Honey |
| Nutrient basis | Per 100 g: **304 kcal / 0.3 P / 82.4 C / 0 F / 0.2 fiber** |
| Measurement evidence | density ~1.42 g/ml; 1 tbsp = 21 g (USDA), 1 tsp ≈ 7 g; recipes store grams (21 g, 7 g) |
| Allergen profile | `{ allergens: [] }` |
| Dietary classification | Vegetarian; not vegan (animal product) |
| Recipe usage | #25 required 21 g; #38 required 7 g; #39 required 21 g; #40 required 21 g |
| Required or optional | Required in all four (default sweetener) |
| Category / tags / cost | category `pantry`; tags `pantry-stable`; cost ₹60/100 g (estimate) |

### 4. `moringa-leaves`
| Field | Value |
|---|---|
| Canonical ID | `moringa-leaves` |
| Display name | Moringa (drumstick) leaves, fresh |
| Regional aliases | moringa leaves, drumstick leaves, sahjan patta (Hindi), munaga aaku (Telugu, review), murungai keerai (Tamil, review) |
| Food identity | Fresh leaves of *Moringa oleifera* |
| Preparation state | Fresh, washed; wilted in recipe |
| Existing equivalent / near-equivalent | `drumstick` (pods only, 37 kcal, piece 120 g) — **distinct food part; no alias, no merge** |
| Nutritional source | USDA FoodData Central: Drumstick leaves, raw |
| Nutrient basis | Per 100 g fresh: **64 kcal / 9.4 P / 8.28 C / 1.4 F / 2.0 fiber** |
| Measurement evidence | 1 cup chopped fresh leaves ≈ 35 g (**estimate** from leafy-green cup weights); recipe stores 35 g; g only |
| Allergen profile | `{ allergens: [] }` |
| Dietary classification | Vegetarian |
| Recipe usage | #26 required 35 g |
| Required or optional | Required |
| Category / tags / cost | category `vegetable`; tags `expires-fast`; cost ₹8/100 g (estimate) |

### 5. `walnuts`
| Field | Value |
|---|---|
| Canonical ID | `walnuts` |
| Display name | Walnuts |
| Regional aliases | walnuts, walnut, akhrot (Hindi), akrotu (Telugu, review) |
| Food identity | English walnut kernel |
| Preparation state | Raw kernel, lightly toasted in recipe |
| Existing equivalent / near-equivalent | `almonds`, `cashew` — different tree nuts; not equivalent |
| Nutritional source | USDA FoodData Central: Nuts, walnuts, english |
| Nutrient basis | Per 100 g: **654 kcal / 15.2 P / 13.7 C / 65.2 F / 6.7 fiber** |
| Measurement evidence | g only; recipe stores 15 g |
| Allergen profile | `{ allergens: ["tree_nut"] }` |
| Dietary classification | Vegetarian |
| Recipe usage | #25 required 15 g |
| Required or optional | Required |
| Category / tags / cost | category `pantry`; tags `pantry-stable`; cost ₹180/100 g (estimate) |

### 6. `italian-herb-mix` (provisional)
| Field | Value |
|---|---|
| Canonical ID | `italian-herb-mix` |
| Display name | Mixed Italian herbs (dried) |
| Regional aliases | mixed italian herbs, italian seasoning, italian herb mix, dried herb mix |
| Food identity | Composite dried herb blend (typically oregano, basil, thyme, rosemary, marjoram) |
| Preparation state | Dried blend |
| Existing equivalent / near-equivalent | `oregano` (single dried herb 265 kcal) — near but not equal; source says mixed herbs |
| Nutritional source | **Provisional blend estimate** (dried herbs); no label available |
| Nutrient basis | Per 100 g dried blend: **260 kcal / 11 P / 55 C / 6 F / 30 fiber (provisional)** |
| Measurement evidence | ½ tsp ≈ 0.5 g (**estimate**); recipe stores 0.5 g |
| Allergen profile | `{ allergens: [], unknownFor: ["wheat","milk","soy","sesame","mustard"], note: "Dried herb blend; label required for carrier/cross-contact allergens." }` |
| Dietary classification | Vegetarian |
| Recipe usage | #22 required 0.5 g |
| Required or optional | Required |
| Category / tags / cost | category `spice`; tags `pantry-stable`; cost ₹150/100 g (estimate) |

### 7. `chilli-sauce` (provisional)
| Field | Value |
|---|---|
| Canonical ID | `chilli-sauce` |
| Display name | Chilli sauce |
| Regional aliases | chilli sauce, chili sauce, red chilli sauce |
| Food identity | Composite bottled chilli sauce (chilli, vinegar, sugar, garlic, thickener; varies by brand) |
| Preparation state | Bottled condiment |
| Existing equivalent / near-equivalent | `chili-powder` (dry ground chilli), `green-chutney` (fresh herb chutney), `soy-sauce` — none equivalent |
| Nutritional source | **Provisional product composition**; label required |
| Nutrient basis | Per 100 g: **150 kcal / 1 P / 35 C / 0.5 F / 0 fiber (provisional)** |
| Measurement evidence | 1 tsp ≈ 6.5 g (**estimate**, density ~1.3); recipe stores 6.5 g |
| Allergen profile | `{ allergens: ["soy","wheat"], unknownFor: ["fish","shellfish","sesame","mustard"], note: "Provisional; brands may contain soy sauce/vinegar (soy, wheat) or fish extract. Label required." }` |
| Dietary classification | Vegetarian by default; **fish-containing brands possible** — label check before claiming veg |
| Recipe usage | #28 required 6.5 g |
| Required or optional | Required |
| Category / tags / cost | category `condiment`; tags `pantry-stable`; cost ₹30/100 g (estimate) |

### 8. `whole-wheat-pasta`
| Field | Value |
|---|---|
| Canonical ID | `whole-wheat-pasta` |
| Display name | Whole-wheat pasta, dry |
| Regional aliases | whole-wheat pasta, whole wheat pasta, atta pasta, wholemeal pasta |
| Food identity | Dry whole-wheat semolina pasta |
| Preparation state | Dry; boiled in recipe |
| Existing equivalent / near-equivalent | `noodles` (instant fried noodles 440 kcal) — not equivalent; no pasta exists in the 144 |
| Nutritional source | USDA FoodData Central: Pasta, whole-wheat, dry |
| Nutrient basis | Per 100 g dry: **348 kcal / 14.6 P / 71.4 C / 2.5 F / 8.3 fiber** |
| Measurement evidence | g only; recipe stores 50 g dry |
| Allergen profile | `{ allergens: ["wheat"], note: "Dry whole-wheat pasta; check label if egg pasta is bought." }` |
| Dietary classification | Vegetarian |
| Recipe usage | #30 required 50 g |
| Required or optional | Required |
| Category / tags / cost | category `grain`; tags `pantry-stable`; cost ₹30/100 g (estimate) |

### 9. `whole-wheat-noodles` (provisional)
| Field | Value |
|---|---|
| Canonical ID | `whole-wheat-noodles` |
| Display name | Whole-wheat noodles, dry |
| Regional aliases | whole-wheat noodles, whole wheat noodles, atta noodles |
| Food identity | Dry non-instant wheat noodles |
| Preparation state | Dry; simmered in recipe |
| Existing equivalent / near-equivalent | `noodles` (instant fried noodle cake, 440 kcal, packet 70 g) — **not equivalent**; new non-instant product |
| Nutritional source | **Provisional analogue**: whole-wheat pasta values; product label required |
| Nutrient basis | Per 100 g dry: **350 kcal / 13 P / 70 C / 2.5 F / 8 fiber (provisional)** |
| Measurement evidence | g only; recipe stores 35 g dry |
| Allergen profile | `{ allergens: ["wheat"], unknownFor: ["egg","soy"], note: "Dry wheat noodles; check label for egg or soy additives." }` |
| Dietary classification | Vegetarian |
| Recipe usage | #31 required 35 g |
| Required or optional | Required |
| Category / tags / cost | category `grain`; tags `pantry-stable`; cost ₹35/100 g (estimate) |

### 10. `salmon`
| Field | Value |
|---|---|
| Canonical ID | `salmon` |
| Display name | Salmon, Atlantic, farmed |
| Regional aliases | salmon, salmon fillet, atlantic salmon (do not alias Indian "rawas"; different fish) |
| Food identity | Salmon fillet, skin-on possible |
| Preparation state | Raw; pan-seared to 63°C in recipe |
| Existing equivalent / near-equivalent | `fish` (generic lean fish 110 kcal, 20 P, 3 F) — **not equivalent**; salmon is oily fish |
| Nutritional source | USDA FoodData Central: Fish, salmon, Atlantic, farmed, raw |
| Nutrient basis | Per 100 g raw: **208 kcal / 20.4 P / 0 C / 13.4 F / 0 fiber** |
| Measurement evidence | g only; recipe stores 120 g |
| Allergen profile | `{ allergens: ["fish"] }` |
| Dietary classification | **Meat / seafood** — must be added to `MEAT_INGREDIENTS` in `src/lib/data/diet.ts` |
| Recipe usage | #33 required 120 g |
| Required or optional | Required |
| Category / tags / cost | category `protein`; tags `high-protein`, `expires-fast`; cost ₹180/100 g (estimate) |

### 11. `mustard-sauce` (provisional)
| Field | Value |
|---|---|
| Canonical ID | `mustard-sauce` |
| Display name | Mustard, prepared |
| Regional aliases | mustard sauce, prepared mustard, yellow mustard |
| Food identity | Prepared mustard condiment (mustard seed, vinegar, salt, spices) |
| Preparation state | Bottled condiment |
| Existing equivalent / near-equivalent | `mustard-seeds` (dry seed), `mustard-oil` (oil) — not equivalent |
| Nutritional source | USDA FoodData Central: Mustard, prepared, yellow (composition varies by brand) |
| Nutrient basis | Per 100 g: **60 kcal / 3.7 P / 5.8 C / 3.4 F / 3.3 fiber**; label check |
| Measurement evidence | ½ tsp ≈ 2.5 g (**estimate**, density ~1.0); recipe stores 2.5 g |
| Allergen profile | `{ allergens: ["mustard"], unknownFor: ["wheat","milk","egg"], note: "Prepared mustard; some brands add wheat flour, milk or egg. Label required." }` |
| Dietary classification | Vegetarian by default (label check for egg) |
| Recipe usage | #33 required 2.5 g |
| Required or optional | Required |
| Category / tags / cost | category `condiment`; tags `pantry-stable`; cost ₹25/100 g (estimate) |

### 12. `pav-bhaji-masala` (provisional)
| Field | Value |
|---|---|
| Canonical ID | `pav-bhaji-masala` |
| Display name | Pav bhaji masala |
| Regional aliases | pav bhaji masala, pav bhaji spice mix |
| Food identity | Composite dry spice blend (coriander, cumin, dry mango, chilli, fennel, black salt, cinnamon, cloves, etc.) |
| Preparation state | Dry blend |
| Existing equivalent / near-equivalent | `garam-masala`, `chaat-masala`, `goda-masala` — different blends; not equivalent |
| Nutritional source | **Provisional blend estimate**; label required |
| Nutrient basis | Per 100 g: **300 kcal / 10 P / 55 C / 8 F / 15 fiber (provisional)** |
| Measurement evidence | 1 tbsp ≈ 7.5 g (**estimate**, density ~0.5); recipe stores 7.5 g |
| Allergen profile | `{ allergens: [], unknownFor: ["wheat","mustard","sesame","milk"], note: "Composite blend; asafoetida is often carried on wheat flour. Label required." }` |
| Dietary classification | Vegetarian pending label (wheat carrier does not affect veg) |
| Recipe usage | #35 required 7.5 g |
| Required or optional | Required |
| Category / tags / cost | category `spice`; tags `pantry-stable`; cost ₹60/100 g (estimate) |

### 13. `tandoori-masala` (provisional)
| Field | Value |
|---|---|
| Canonical ID | `tandoori-masala` |
| Display name | Tandoori masala |
| Regional aliases | tandoori masala, tandoori spice mix |
| Food identity | Composite dry spice blend (garam masala base with chilli, ginger, garlic, colour) |
| Preparation state | Dry blend |
| Existing equivalent / near-equivalent | `garam-masala`, `chaat-masala` — different blends; not equivalent |
| Nutritional source | **Provisional blend estimate**; label required |
| Nutrient basis | Per 100 g: **300 kcal / 12 P / 50 C / 10 F / 12 fiber (provisional)** |
| Measurement evidence | 1 tsp ≈ 2.3 g (**estimate**, density ~0.5); recipe stores 2.3 g |
| Allergen profile | `{ allergens: [], unknownFor: ["wheat","milk","mustard","sesame"], note: "Composite blend; carrier and cross-contact allergens need a label." }` |
| Dietary classification | Vegetarian |
| Recipe usage | #30 required 2.3 g |
| Required or optional | Required |
| Category / tags / cost | category `spice`; tags `pantry-stable`; cost ₹60/100 g (estimate) |

### 14. `chickpeas-cooked`
| Field | Value |
|---|---|
| Canonical ID | `chickpeas-cooked` |
| Display name | Chickpeas, boiled |
| Regional aliases | boiled chickpeas, cooked chickpeas, boiled kabuli chana (review) |
| Food identity | Boiled chickpeas (kabuli), drained, no added salt |
| Preparation state | Cooked / boiled; cooled for storage |
| Existing equivalent / near-equivalent | `chana-dried` (dry chickpeas 364 kcal, 19 P) — **not equivalent**; `sprouted-black-chickpeas` (coincidentally same values, different food identity and preparation) — **kept distinct** |
| Nutritional source | USDA FoodData Central: Chickpeas, mature seeds, cooked, boiled, without salt |
| Nutrient basis | Per 100 g cooked: **164 kcal / 8.9 P / 27.4 C / 2.6 F / 7.6 fiber** |
| Measurement evidence | ½ cup ≈ 82 g (USDA 1 cup 164 g); recipe stores 82 g; g only |
| Allergen profile | `{ allergens: [] }` |
| Dietary classification | Vegetarian |
| Recipe usage | #36 required 82 g |
| Required or optional | Required |
| Category / tags / cost | category `protein`; tags `expires-fast`; cost ₹6/100 g cooked (estimate) |

### 15. `whey-protein` (provisional — product label mandatory)
| Field | Value |
|---|---|
| Canonical ID | `whey-protein` |
| Display name | Whey protein (chocolate) |
| Regional aliases | whey protein, whey protein powder, chocolate whey protein, protein powder (only with label check) |
| Food identity | Dairy whey protein concentrate/isolate powder, chocolate flavoured |
| Preparation state | Dry powder; whisked into cooled porridge or dough |
| Existing equivalent / near-equivalent | `milk` (liquid dairy), `curd`, `paneer` — not equivalent; no protein powder exists |
| Nutritional source | **Provisional label estimate**; brand label mandatory |
| Nutrient basis | Per 100 g powder: **400 kcal / 80 P / 10 C / 5 F / 0 fiber (provisional)**; 1 scoop 30 g = 120 kcal / 24 P / 3 C / 1.5 F. Real products range ~70–85 % protein; scoop mass 25–34 g varies by brand |
| Measurement evidence | 1 scoop ≈ 30 g (**provisional**, not universal); recipes store grams; no density assumed |
| Allergen profile | `{ allergens: ["milk"], unknownFor: ["soy"], note: "Milk-derived; many powders contain soy lecithin. Label required for soy and any other declared allergen." }` |
| Dietary classification | Dairy — allowed for vegetarian and eggetarian; `milk` allergen |
| Recipe usage | #38 required 30 g (default); #40 **optional add-in only** (15 g), not a recipe line |
| Required or optional | Required in #38; optional tip in #40 |
| Category / tags / cost | category `protein`; tags `high-protein`, `pantry-stable`; cost ₹250/100 g (estimate) |

**Scoop rule:** a scoop is not a universal mass. The 30 g scoop is a provisional value. If the owner supplies a
label, record the product name, scoop grams and protein per 100 g (or per scoop) and replace the provisional
basis. If no label exists, the values stay marked estimated; the #38 `high-protein` tag is robust for typical whey
(≥ 60 % protein still yields ≥ 20 g per serving with oats and milk) but must be re-derived from the label.

### 16. `chia-seeds`
| Field | Value |
|---|---|
| Canonical ID | `chia-seeds` |
| Display name | Chia seeds |
| Regional aliases | chia seeds, chia (do not alias "sabja"; that is basil seed) |
| Food identity | Dried chia seeds (*Salvia hispanica*) |
| Preparation state | Dried whole; hydrated in pudding |
| Existing equivalent / near-equivalent | `flaxseeds` — different seed; not equivalent |
| Nutritional source | USDA FoodData Central: Seeds, chia seeds, dried |
| Nutrient basis | Per 100 g: **486 kcal / 16.5 P / 42.1 C / 30.7 F / 34.4 fiber** |
| Measurement evidence | 1 tbsp ≈ 12 g (USDA); 2 tbsp = 24 g stored; density ~0.8 g/ml |
| Allergen profile | `{ allergens: [] }` |
| Dietary classification | Vegetarian |
| Recipe usage | #39 required 24 g |
| Required or optional | Required |
| Category / tags / cost | category `pantry`; tags `pantry-stable`; cost ₹150/100 g (estimate) |

### 17. `vanilla-extract`
| Field | Value |
|---|---|
| Canonical ID | `vanilla-extract` |
| Display name | Vanilla extract |
| Regional aliases | vanilla extract only (vanilla essence is a different strength and is not aliased) |
| Food identity | Alcohol-based vanilla extract |
| Preparation state | Liquid |
| Existing equivalent / near-equivalent | None |
| Nutritional source | USDA FoodData Central: Vanilla extract |
| Nutrient basis | Per 100 g: **288 kcal / 0.06 P / 12.65 C / 0.06 F / 0 fiber** |
| Measurement evidence | ¼ tsp ≈ 1.2 g (**estimate**, density ~0.96); recipe stores 1.2 g |
| Allergen profile | `{ allergens: [] }` |
| Dietary classification | Vegetarian (contains alcohol; not a dietary-gate category) |
| Recipe usage | #39 required 1.2 g |
| Required or optional | Required |
| Category / tags / cost | category `pantry`; tags `pantry-stable`; cost ₹250/100 g (estimate) |

### 18. `dark-chocolate-chips` (provisional)
| Field | Value |
|---|---|
| Canonical ID | `dark-chocolate-chips` |
| Display name | Dark chocolate chips |
| Regional aliases | dark chocolate chips, chocolate chips, dark choc chips |
| Food identity | Composite confectionery drops (cocoa mass, sugar, cocoa butter, emulsifier; may contain milk) |
| Preparation state | Solid chips |
| Existing equivalent / near-equivalent | `cocoa-powder` (unsweetened powder), `sugar` — not equivalent |
| Nutritional source | **Provisional label estimate**; label mandatory |
| Nutrient basis | Per 100 g: **550 kcal / 6 P / 60 C / 30 F / 7 fiber (provisional)** |
| Measurement evidence | 1 tbsp ≈ 14 g (**estimate**, label serving check); recipe stores 14 g |
| Allergen profile | `{ allergens: ["milk","soy"], unknownFor: ["tree_nut","peanut","wheat"], note: "Provisional: most chocolate chips contain milk or soy lecithin and may share lines with nuts. Label required." }` |
| Dietary classification | Vegetarian (milk allowed); label check for vegan not supported |
| Recipe usage | #40 required 14 g |
| Required or optional | Required |
| Category / tags / cost | category `pantry`; tags `pantry-stable`; cost ₹100/100 g (estimate) |

## 2. Existing identities reused (not added)

| Source item | Reused id | Why it is the same food | Note |
|---|---|---|---|
| Chicken breast, tenders, cubes, strips | `chicken-breast` | Same muscle cut | Raw weights |
| Whole eggs | `egg` | Existing piece mass 50 g | Used in #21 and #32 |
| Butter, ghee, oil | `butter`, `ghee`, `oil` | Existing | Generic `oil` keeps its fail-closed peanut/sesame/mustard behaviour |
| Curd, hung curd / Greek yogurt | `curd` (#30), `hung-curd` (#33) | Existing | Hung curd vs Greek yogurt **not equated**; see section 5 |
| Desiccated coconut | `dry-coconut` | Alias present; unsweetened assumed | Label check for sweetened products |
| Oats, besan, corn flour, bread crumbs | `oats`, `besan`, `corn-flour`, `bread-crumbs` | Existing | Defaults selected per D-09 |
| Whole-wheat bread / pav / roti | `whole-wheat-bread` | Existing | 50 g = ~2 small pav |
| Tomato (puree), onion, potato, carrot, capsicum, peas, cauliflower, cabbage, spinach | existing vegetable ids | Same foods | Puree mapped to 2 medium tomatoes; concentration difference noted |
| Peanut (roasted powder), peanut butter | `peanut`, `peanut-butter` | Existing | Peanut allergen declared |
| Soya chunks | `soya-chunks` | Existing dry product | 30 g dry used in #34 and #35 |
| Cooked rice | `cooked-rice` | Existing cooked rice | 80 g = ½ cup |
| Paneer, cheese, milk | `paneer`, `cheese`, `milk` | Existing | Milk allergen declared |
| Cocoa powder | `cocoa-powder` | Existing | Unsweetened |
| Ginger-garlic paste, garlic, ginger, green chilli, coriander leaves, lemon, spring onion, kasuri methi, oregano, chilli flakes, paan spices, salt, water | existing ids | Existing | Salt, oil, water and basic spices are assumed pantry |

## 3. Composite ingredients and label-dependent allergens (P2 section 6 review)

| Ingredient | Product type | Scoop / household mass | Label basis | Protein per measured quantity | Known / proposed allergens | Label-dependent allergens (fail closed until label) | Status |
|---|---|---|---|---|---|---|---|
| `whey-protein` | Chocolate whey protein powder (concentrate or isolate) | 1 scoop = 30 g **provisional**, not universal | **Mandatory**; no brand specified | 24 g per 30 g scoop (provisional); 70–85 % products vary | `milk` | `soy` (lecithin); check for gluten and other declared allergens | Estimated; provisional values |
| `dark-chocolate-chips` | Dark chocolate drops | 1 tbsp = 14 g estimate | **Mandatory** | 0.84 g per 14 g (provisional) | `milk`, `soy` (provisional) | `tree_nut`, `peanut`, `wheat` (shared lines / fillers) | Estimated; provisional values |
| `chilli-sauce` | Bottled chilli sauce | 1 tsp = 6.5 g estimate | **Mandatory** | 0.07 g per 6.5 g (provisional) | `soy`, `wheat` (provisional: soy sauce / vinegar base) | `fish`, `shellfish`, `sesame`, `mustard` | Estimated; provisional values; may not be vegetarian if fish extract is present |
| `pav-bhaji-masala` | Composite spice blend | 1 tbsp = 7.5 g estimate | **Mandatory** | 0.75 g per 7.5 g (provisional) | none fixed | `wheat` (asafoetida carrier), `mustard`, `sesame`, `milk` | Estimated; provisional values |
| `tandoori-masala` | Composite spice blend | 1 tsp = 2.3 g estimate | **Mandatory** | 0.28 g per 2.3 g (provisional) | none fixed | `wheat`, `milk`, `mustard`, `sesame` | Estimated; provisional values |
| `italian-herb-mix` | Dried herb blend | ½ tsp = 0.5 g estimate | **Mandatory** | 0.06 g per 0.5 g (provisional) | none fixed | `wheat`, `milk`, `soy`, `sesame`, `mustard` | Estimated; provisional values |
| `mustard-sauce` | Prepared mustard | ½ tsp = 2.5 g estimate | Required (USDA base) | 0.09 g per 2.5 g | `mustard` | `wheat`, `milk`, `egg` | Composition varies by brand; label needed |
| `whole-wheat-noodles` | Dry wheat noodles | g only (35 g dry) | **Mandatory** | 4.55 g per 35 g (provisional analogue) | `wheat` | `egg`, `soy` | Estimated; provisional analogue |

**Rules applied:**
- Do not treat one scoop of whey as a universal mass or composition. 30 g and 24 g protein are provisional.
- Do not invent universal brand compositions for sauces, chips or blends. Values are marked provisional.
- Do not claim allergy safety from an ingredient name. Every composite entry fails closed for its plausible
  label-dependent allergens until a label is recorded.
- Where no label exists, nutrient values stay **estimated** (the engine will mark availability `estimated`, never
  `known`); no value is shown as verified.

## 4. Source alternatives NOT added (and why)

| Source alternative | Decision | Reason |
|---|---|---|
| Lean ham, chicken sausage (#21) | Not added | Processed meats add two identities, filler allergens (wheat/milk/soy) and different nutrition; default mince recipe is complete |
| Stevia (#38) | Not added | Non-caloric sweetener needs a separate variant calculation; honey default works |
| Maple syrup (#39) | Not added | Different liquid sweetener and nutrition (−9 kcal per 21 g at most); honey default |
| Greek yogurt separate id (#33) | Not added | See section 5; `hung-curd` default with composition note |
| Paprika (#24), dill (#33), parsley (#22), Kashmiri chilli (#29) | Not added | Defaults use existing `chili-powder`, `coriander-leaves` |
| Chicken stock (#31) | Not added | Default is water (allowed by source); label-dependent sodium/composition |
| Olive oil (#27/#33/#35) | Not added | Generic `oil` default keeps existing fail-closed behaviour; no new oil identity |
| Rice flour (#23), breadcrumbs (#24), oats (#27), oil/ghee alternatives | Not added as separate identities | Existing ids used only as substitution notes; defaults chosen per D-09 |

## 5. Greek yogurt vs hung curd (evidence review)

| | Catalog `hung-curd` | Commercial Greek yogurt |
|---|---|---|
| Definition | Whole-milk curd, whey drained (house-made) | Industrially strained yogurt; fat levels 0 %, 2 %, 5 % |
| Catalog entry | "Hung curd / Greek yogurt", 97 kcal / 9 P / 4 C / 5 F per 100 g, `milk` allergen | Not in catalog |
| Difference | Higher fat if made from full-fat curd | Low-fat versions ~59–73 kcal / 10 P / 4 C / 0–2 F per 100 g |

**Finding:** related, not identical. At the 15 g used in #33 the difference is small (hung curd 14.6 kcal / 0.75 g
fat vs 2 % Greek yogurt ≈ 11 kcal / 0.2 g fat; about −3.6 kcal per serving). **Decision proposed:** keep
`hung-curd` as the default for #33 with the recipe-line note "hung curd (or thick Greek yogurt)"; do not add a
`greek-yogurt` identity unless a named low-fat product is chosen (D-10). Greek yogurt is **not** automatically
equated with hung curd.

## 6. Dietary and allergen summary

| Ingredient | Diet implication | Allergen entry |
|---|---|---|
| egg-white | egg product; not meat | `egg` |
| chicken-mince | **meat (add to MEAT_INGREDIENTS)** | none |
| salmon | **meat/seafood (add to MEAT_INGREDIENTS)** | `fish` |
| whey-protein, honey, milk products | dairy/animal; veg allowed | `milk` for whey |
| walnuts | veg | `tree_nut` |
| whole-wheat-pasta, whole-wheat-noodles | veg | `wheat` (+ label-dependent egg/soy for noodles) |
| mustard-sauce | veg pending label | `mustard` (+ label-dependent wheat/milk/egg) |
| dark-chocolate-chips | veg | provisional `milk`, `soy` (+ label-dependent tree_nut/peanut/wheat) |
| chilli-sauce | veg pending label (possible fish) | provisional `soy`, `wheat` (+ label-dependent fish/shellfish/sesame/mustard) |
| italian-herb-mix, pav-bhaji-masala, tandoori-masala | veg | none fixed; fail closed for listed label allergens |
| egg-white, moringa-leaves, honey, chickpeas-cooked, chia-seeds, vanilla-extract | veg (honey not vegan) | none (egg-white: egg) |

**Count check:** 18 proposed entries; 18 used; 0 unused. Existing 144 records untouched.

## 7. Proposal summary

| Metric | Value |
|---|---|
| Proposed additions | **18** |
| Registry count if approved | 144 → **162** |
| Label-independent USDA/standard profiles | 10 (egg-white, chicken-mince, honey, moringa-leaves, walnuts, whole-wheat-pasta, salmon, chickpeas-cooked, chia-seeds, vanilla-extract) |
| Provisional / label-required profiles | 8 (italian-herb-mix, chilli-sauce, whole-wheat-noodles, mustard-sauce, pav-bhaji-masala, tandoori-masala, whey-protein, dark-chocolate-chips) |
| New meat ids for `diet.ts` | 2 (`chicken-mince`, `salmon`) |
| Allergen entries to add | 18 (every addition has one; missing entries would fail closed) |
| Existing records modified | 0 |
| Approvals granted | 0 |
