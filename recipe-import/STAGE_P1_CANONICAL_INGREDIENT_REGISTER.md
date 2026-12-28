# STAGE P1 — CANONICAL INGREDIENT REGISTER (assessment candidates)

Date: 2026-12-24 (ingredient-level review with the source document)
Status: **ASSESSMENT — no ingredient added to the registry. 18 new identities proposed. Awaiting owner approval.**

Method: exact match after `normalizeCanonicalTerm` (NFC, lowercase, punctuation to space) on `id`, `name` and
`aliases` of the 144-ingredient registry (`src/lib/data/ingredients.ts`). The 23 assessment candidates from the
brief and every additional ingredient named in the source were checked.

## 1. Proposed new identities (18)

Provisional values are assessment placeholders only until a named label or USDA record is recorded. Fiber is
included where the evidence supports it.

| # | Proposed id | Name | Used by | Per 100 g: kcal / P / C / F / fiber | Evidence | Allergen entry (`INGREDIENT_ALLERGENS`) | Density / piece mass |
|---|---|---|---|---|---|---|---|
| 1 | `egg-white` | Egg white | 21, 24 | 52 / 10.9 / 0.73 / 0.17 / 0 | USDA FDC, egg white, raw, fresh | `egg` | 1 white ≈ 33 g (USDA large egg white) |
| 2 | `chicken-mince` | Chicken mince (ground chicken) | 21, 27 | 143 / 17.4 / 0 / 8.1 / 0 | USDA FDC, chicken, ground, raw | none (meat; diet gate) | — |
| 3 | `honey` | Honey | 25, 38, 39, 40 | 304 / 0.3 / 82.4 / 0 / 0.2 | USDA FDC, honey | none | 1 tbsp ≈ 21 g (density 1.4 g/ml) |
| 4 | `moringa-leaves` | Moringa (drumstick) leaves, fresh | 26 | 64 / 9.4 / 8.28 / 1.4 / 2.0 | USDA FDC, moringa leaves, raw | none | 1 cup chopped ≈ 35 g (estimated from leafy-green cup weights) |
| 5 | `walnuts` | Walnuts | 25 | 654 / 15.2 / 13.7 / 65.2 / 6.7 | USDA FDC, nuts, walnuts, english | `tree_nut` | — |
| 6 | `italian-herb-mix` | Mixed Italian herbs (dried) | 22 | 260 / 11 / 55 / 6 / 30 **(provisional blend)** | Dried herb blend estimate; label not available | none | ½ tsp ≈ 0.5 g (estimated) |
| 7 | `chilli-sauce` | Chilli sauce | 28 | 150 / 1 / 35 / 0.5 / 0 **(provisional product)** | Composite product; label needed | provisional `soy`, `wheat` (fail closed until label confirms) | 1 tsp ≈ 6.5 g (estimated) |
| 8 | `whole-wheat-pasta` | Whole-wheat pasta, dry | 30 | 348 / 14.6 / 71.4 / 2.5 / 8.3 | USDA FDC, pasta, whole-wheat, dry | `wheat` | — |
| 9 | `whole-wheat-noodles` | Whole-wheat noodles, dry | 31 | 350 / 13 / 70 / 2.5 / 8 **(provisional analogue)** | Whole-wheat pasta analogue; product label needed | `wheat` | — |
| 10 | `salmon` | Salmon, Atlantic, farmed | 33 | 208 / 20.4 / 0 / 13.4 / 0 | USDA FDC, fish, salmon, Atlantic, farmed, raw | `fish` | — |
| 11 | `mustard-sauce` | Mustard, prepared | 33 | 60 / 3.7 / 5.8 / 3.4 / 3.3 | USDA FDC, mustard, prepared, yellow | `mustard` (some brands add wheat; label check) | ½ tsp ≈ 2.5 g |
| 12 | `pav-bhaji-masala` | Pav bhaji masala | 35 | 300 / 10 / 55 / 8 / 15 **(provisional blend)** | Composite spice blend; label needed | none pending label | 1 tbsp ≈ 7.5 g (estimated) |
| 13 | `tandoori-masala` | Tandoori masala | 30 | 300 / 12 / 50 / 10 / 12 **(provisional blend)** | Composite spice blend; label needed | none pending label | 1 tsp ≈ 2.3 g (estimated) |
| 14 | `chickpeas-cooked` | Chickpeas, boiled | 36 | 164 / 8.9 / 27.4 / 2.6 / 7.6 | USDA FDC, chickpeas, cooked, boiled, without salt | none | ½ cup ≈ 82 g |
| 15 | `whey-protein` | Whey protein (chocolate) | 38 (default), 40 (optional) | 400 / 80 / 10 / 5 / 0 **(provisional label)** | Product label mandatory; 1 scoop ≈ 30 g | `milk` | 1 scoop ≈ 30 g |
| 16 | `chia-seeds` | Chia seeds | 39 | 486 / 16.5 / 42.1 / 30.7 / 34.4 | USDA FDC, seeds, chia seeds, dried | none | 1 tbsp ≈ 12 g (density 0.8 g/ml) |
| 17 | `vanilla-extract` | Vanilla extract | 39 | 288 / 0.06 / 12.65 / 0.06 / 0 | USDA FDC, vanilla extract | none | ¼ tsp ≈ 1.2 g |
| 18 | `dark-chocolate-chips` | Dark chocolate chips | 40 | 550 / 6 / 60 / 30 / 7 **(provisional label)** | Product label mandatory | provisional `milk`, `soy` (check label) | 1 tbsp ≈ 14 g (label check) |

## 2. Assessment candidates that reuse existing identities (not added)

| Candidate | Existing id | Reason |
|---|---|---|
| Chicken breast | `chicken-breast` | Alias `chicken breast` present. Tenders and cubes are cuts of the same food. |
| Peanut butter | `peanut-butter` | Exists (already used by `choco-nut-energy-balls`). |
| Desiccated coconut | `dry-coconut` | Alias `desiccated coconut` present; tree-nut allergen already declared. |
| Greek yogurt | `hung-curd` | **See section 4** — kept as default with an explicit composition note, not an automatic equation. |
| Olive oil | `oil` | Generic oil has the same energy/fat; olive oil is named only in the source. Using `oil` does not add a new identity, but it fails closed for peanut/sesame/mustard allergies. A separate `olive-oil` id is optional (owner decision). |
| Ghee, butter | `ghee`, `butter` | Both exist; `ghee` and `butter` carry the `milk` allergen. |
| Corn flour / rice flour | `corn-flour`, `rice-flour` | Both exist. Default corn flour. |
| Oats / breadcrumbs / besan | `oats`, `bread-crumbs`, `besan` | All exist. Defaults: oats for #24, besan for #27. |
| Cashew-free nuts | `peanut` | Roasted peanut powder uses `peanut`; it has the `peanut` allergen. |
| Kashmiri red chilli | `chili-powder` | Kashmiri chilli is milder but has a similar composition; **not** proposed as a new id. Reuse `chili-powder` with a note. |
| Paprika | `chili-powder` | Default for #24 is chilli powder (existing Indian staple). Paprika is an alternative only; no new identity now. |
| Tomato puree | `tomato` | Puree is concentrated tomato; 120 g puree ≈ 2 medium tomatoes. No new id; note the concentration difference. |
| Coriander-chilli-ginger paste | `coriander-leaves`, `green-chili`, `ginger` | Decomposed into three existing lines (20 g / 5 g / 5 g) instead of a new composite id. |
| Dill / parsley | `coriander-leaves` | Default herb = coriander leaves (existing); dill and parsley are alternatives only, not added now. |
| Chicken stock | `water` | Default for #31 is water (source gives stock or water). Stock is an alternative variant only; not added now. |

## 3. Alternatives NOT added (and why)

| Source alternative | Decision | Reason |
|---|---|---|
| Lean ham, chicken sausage (#21) | **Not added.** Default is chicken mince. | Optional processed-meat alternatives would add two processed identities, their filler allergens (wheat/milk/soy) and different nutrition. The default recipe is complete without them. |
| Whey protein (#40, optional) | Already added for #38; #40 default includes it and the alternative without whey is calculated separately. | Necessary for the source's "High-Protein" claim; carries the `milk` allergen; product label required. |
| Stevia (#38) | Not added. Default is honey. | Non-caloric sweetener needs a separate variant calculation; not needed for the default. |
| Maple syrup (#39) | Not added. Default is honey. | Separate liquid sweetener with its own nutrition; not needed for the default. |
| Greek yogurt (#33) | Not added separately; default `hung-curd` with note. | See section 4. |
| Paprika (#24), dill (#33), parsley (#22), Kashmiri chilli (#29) | Not added. | Defaults use existing `chili-powder`, `coriander-leaves`. |
| Chicken stock (#31) | Not added. | Default is water. |

## 4. Greek yogurt vs hung curd (explicit review)

| | Catalog `hung-curd` | Commercial Greek yogurt |
|---|---|---|
| What it is | Whole-milk curd, drained of whey (house-made) | Strained yogurt, industrial; fat level varies (0%, 2%, 5%) |
| Catalog entry | "Hung curd / Greek yogurt", 97 kcal / 9 P / 4 C / 5 F per 100 g, `milk` allergen | Not in the catalog |
| Difference | Higher fat if made from full-fat curd | Low-fat versions are 59–73 kcal / 10 P / 4 C / 0–2 F per 100 g |

**Finding:** they are related but not identical. At the 1 tbsp (15 g) used in #33 the difference is small
(whole-milk hung curd 14.6 kcal / 0.75 g fat vs 2% Greek yogurt ≈ 11 kcal / 0.2 g fat). **Recommendation:**
use `hung-curd` as the default for #33, state in the recipe line "hung curd (or thick Greek yogurt)", and do
**not** add a `greek-yogurt` identity unless a named low-fat product is chosen. Owner decision D-10.

## 5. Raw / cooked / dried / prepared state decisions

| Item | Decision |
|---|---|
| Chicken breast | Raw weight, existing raw values. |
| Chicken mince | Separate raw identity; not aliased to breast. |
| Egg white | Separate raw identity; not aliased to whole egg. |
| Moringa leaves vs `drumstick` | Leaves are a new identity; `drumstick` stays pods-only (120 g/pod). No alias. |
| Chickpeas | Recipe #36 uses boiled chickpeas → new `chickpeas-cooked`; `chana-dried` unchanged. |
| Rice | #36 default uses `cooked-rice` (existing); the soaked-raw-rice alternative is a separate variant, not the default. |
| Whole-wheat pasta / noodles | Dry weights, separate from instant `noodles`. |
| Desiccated coconut | `dry-coconut` (copra-like, 660 kcal/100 g). Check: sweetened desiccated coconut would differ. |
| Chia seeds | Dried, separate from `flaxseeds`. |
| Salmon | Raw farmed Atlantic, separate from generic lean `fish`. |
| Whey protein | Powder, `milk` allergen. |
| Honey | Liquid honey, separate from `sugar`. |

## 6. Allergen and diet implications

- Every new identity has an explicit `INGREDIENT_ALLERGENS` entry (section 1). A missing entry fails closed.
- New meat ids (`chicken-mince`, `salmon`) must be added to `MEAT_INGREDIENTS` in `src/lib/data/diet.ts` during
  implementation, or the diet validator fails and the vegetarian gate leaks.
- #21 default (egg + chicken mince) is `nonveg`; all chicken recipes are `nonveg`; #33 (salmon) is `nonveg`;
  #32 (eggs) is `egg`; #34–#40 (except none) are `veg` (dairy is allowed for veg).
- Composite products (`chilli-sauce`, `pav-bhaji-masala`, `tandoori-masala`, `italian-herb-mix`, `mustard-sauce`,
  `dark-chocolate-chips`) need their label checked before final allergen entries; provisional entries fail closed.

## 7. Summary

| Metric | Count |
|---|---|
| Assessment candidates checked | 23 |
| Existing identities reused | 4 from the brief (`chicken-breast`, `peanut-butter`, `hung-curd`, `dry-coconut`) + many others in section 2 |
| New canonical ingredient identities proposed | **18** |
| Approved additions | **0** (assessment only; owner approval required) |
| Registry count if approved | 144 → 162 |
