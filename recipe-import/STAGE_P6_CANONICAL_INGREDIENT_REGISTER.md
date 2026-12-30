# STAGE P6 — CANONICAL INGREDIENT REGISTER

Date: 2026-12-29
Scope: investigation only. No ingredient was added or edited. The current catalog has **162** canonical ingredients. Proposed additions are not authorized yet.

## 1. Investigation candidates from the brief

| Investigation candidate | Exists now? | Existing id / decision | Evidence and handling |
|---|---|---|---|
| Dry soya granules | No | **NEW** `soya-granules` | Catalog has `soya-chunks` (chunks) only. Dry granules are a distinct physical form; proposed profile uses soy protein per 100 g dry weight. |
| Prepared / soaked soya granules | No | **State handling, no separate id by default** | Recipes store **dry weight** and the steps state soak/boil and squeeze. Dry and prepared weights are never merged. If the owner wants a prepared identity, it needs its own water-adjusted profile. Recipes #8, #19, #24 need weight-state confirmation. |
| Firm tofu | Yes | Reuse `tofu` | Existing `tofu` (144 kcal / 15 g protein per 100 g) is the standard firm block profile; silken tofu is not used by this collection. |
| Broccoli | No | **NEW** `broccoli` | Used by #3, #24. |
| Quinoa | No | **NEW** `quinoa` | Used by #4 (uncooked quinoa). |
| Cooked kidney beans | No | **NEW** `rajma-cooked` | Catalog has dry `rajma` only. #4 uses ½ cup boiled rajma; boiled weight is not dry weight. |
| Sweet potato | No | **NEW** `sweet-potato` | Distinct vegetable from potato; used by #9. |
| Peri-peri seasoning | No | **NEW** `peri-peri-seasoning` | Composite blend; label required; fail-closed allergen profile. |
| Low-fat paneer | No | **NEW** `paneer-low-fat` | Catalog has regular `paneer`. Nutritionally different fat/calorie profile; used by #6, #12, #32. |
| Zucchini | No | **NEW** `zucchini` | Used by #15. |
| Basa | No | **NEW** `basa` | Fish species alternative in #15; needs separate fish profile. |
| Tilapia | No | **NEW** `tilapia` | Fish species; proposed default for #15. |
| Kingfish | No | **NEW** `kingfish` | Fish species alternative in #15. |
| Prawns | Yes | Reuse `prawn` | Aliases already include `prawns`, `shrimp`, `royyalu`, `jinga`; used by #20. |
| Fennel powder | No (fennel seeds exist) | Reuse `fennel-seeds`; add alias `fennel powder` on approval | Same botanical spice, ground form. Store grams directly (1 g proposed for ½ tsp). Do not add a second nutrition identity. |
| Lettuce | No | **NEW** `lettuce` | Used by #22. |
| Pita bread | No | **NEW** `pita-bread` | Distinct wheat bread; used by #22. Roti has no identity; default choice needs owner approval. |
| Shawarma seasoning | No | **Not added by default** | Source allows `shawarma/garam masala`. Default uses existing `garam-masala`; owner may authorize a separate composite identity later. |
| Foxtail millet | No | **NEW** `foxtail-millet` | Telugu name `korralu` is supplied by the source itself; mark as source-supplied, owner verification recommended. No other Telugu aliases are invented. |
| Skimmed milk | No | **NEW** `skimmed-milk` | Nutritionally different from existing full-fat `milk`; used by #31. Add density evidence (~1.03 g/ml, estimated) if ml lines are stored. |
| Vanilla extract | Yes | Reuse `vanilla-extract` | Added in Stage P3; used by #32. |
| Oat flour | No | **NEW** `oat-flour` | Distinct from rolled `oats` by form/profile; used by #35. A grind-at-home swap from `oats` is proposed. |

## 2. Other identities needed by the 35 candidates

| Ingredient in source | Exists now? | Decision | Used by |
|---|---|---|---|
| Whole-wheat chapati / wrap | No | **NEW** `whole-wheat-chapati` (cooked wheat flatbread) | #2 |
| Masoor dal / red lentils | No | **NEW** `masoor-dal` (dry) | #21, #30 (moong dal exists as swap) |
| Boiled black chickpeas / kala chana | No (sprouted black chickpeas and dried chana exist) | **NEW** `kala-chana-cooked` | #10 |
| Biryani masala | No | **NEW** `biryani-masala` (composite; label required) | #10 |
| Roasted whole Bengal gram / bhuna chana | No (only split `roasted-chana-dal` exists) | **NEW** `roasted-chana` | #33 |
| Pizza / tomato sauce | No | **NEW** `tomato-sauce` (composite; label required) | #18 |
| Mozzarella | No (existing `cheese` alias includes mozzarella but profile is processed cheese) | **NEW** `mozzarella` | #18 |

## 3. Proposed new canonical identities (23 total)

Nutrition values are **proposed provisional estimates** for assessment only. Exact FDC identifiers, IFCT record numbers and product labels were **not** retrieved in this stage and are **not invented**. Before implementation, each profile needs a recorded source or an owner-accepted provisional label. Do not treat these values as verified facts.

| # | Proposed id | Name | Category | Proposed aliases | Proposed per 100 g (kcal / P / C / F / fibre) | Source status | Candidate recipes |
|---|---|---|---|---|---|---|---|
| 1 | `soya-granules` | Soya granules, dry | protein | soya granules, soy granules, soya keema granules | 345 / 52 / 33 / 0.5 / 13 | Provisional soy-protein reference; brand label required | 1, 8, 19 |
| 2 | `broccoli` | Broccoli | vegetable | broccoli, broccoli florets | 34 / 2.8 / 6.6 / 0.4 / 2.6 | Standard composition reference; exact record not captured | 3, 24 |
| 3 | `quinoa` | Quinoa, uncooked | grain | quinoa, quinoa seeds | 368 / 14.1 / 64.2 / 6.1 / 7 | Standard composition reference; exact record not captured | 4 |
| 4 | `rajma-cooked` | Kidney beans, boiled | protein | rajma cooked, boiled rajma, boiled kidney beans | 127 / 8.7 / 22.8 / 0.5 / 6.4 | Standard boiled-legume reference; distinct from dry `rajma` | 4 |
| 5 | `sweet-potato` | Sweet potato | vegetable | sweet potato, shakarkandi | 86 / 1.6 / 20.1 / 0.1 / 3 | Standard composition reference; exact record not captured | 9 |
| 6 | `peri-peri-seasoning` | Peri-peri seasoning | spice | peri peri seasoning, peri-peri mix | 280 / 10 / 55 / 6 / 15 | **Provisional composite estimate; product label required** | 9 |
| 7 | `paneer-low-fat` | Low-fat paneer | dairy | low-fat paneer, low fat paneer | 200 / 24 / 3.4 / 13 / 0 | **Provisional dairy label estimate; product label required** | 6, 12, 32 |
| 8 | `zucchini` | Zucchini | vegetable | zucchini, courgette | 17 / 1.2 / 3.1 / 0.3 / 1 | Standard composition reference; exact record not captured | 15 |
| 9 | `basa` | Basa fish | protein | basa, basa fillet, pangasius | 90 / 15 / 0 / 3 / 0 | Provisional fish-species reference; label/species verification required | 15 (swap) |
| 10 | `tilapia` | Tilapia fish | protein | tilapia, tilapia fillet | 96 / 20.1 / 0 / 1.7 / 0 | Standard composition reference; exact record not captured | 15 (default) |
| 11 | `kingfish` | Kingfish | protein | kingfish, king fish, surmai | 105 / 20 / 0 / 2.5 / 0 | Provisional fish-species reference; verification required | 15 (swap) |
| 12 | `lettuce` | Lettuce | vegetable | lettuce, shredded lettuce | 15 / 1.4 / 2.9 / 0.2 / 1.3 | Standard composition reference | 22 |
| 13 | `pita-bread` | Pita bread | grain | pita bread, pita, pitta | 275 / 9.1 / 55.7 / 1.2 / 2.2 | Provisional bakery reference; label required; wheat | 22 |
| 14 | `foxtail-millet` | Foxtail millet | grain | foxtail millet, korralu | 351 / 12.3 / 60.1 / 4.3 / 8 | Provisional millet reference; `korralu` from source; owner verify | 28 |
| 15 | `skimmed-milk` | Skimmed milk | dairy | skimmed milk, skim milk, toned skim milk | 34 / 3.4 / 5 / 0.1 / 0 | Standard nonfat-milk reference; density ~1.03 g/ml estimated | 31 |
| 16 | `masoor-dal` | Masoor dal (red lentils), dry | pantry | masoor dal, masur dal, red lentils, red lentil | 352 / 25 / 63 / 1.1 / 10.7 | Standard dry-lentil reference; exact record not captured | 21, 30 |
| 17 | `kala-chana-cooked` | Black chickpeas, boiled | protein | boiled kala chana, cooked black chickpeas, boiled black chana | 164 / 8.9 / 27.4 / 2.6 / 7.6 | Provisional boiled-legume reference; distinct from kabuli chickpeas | 10 |
| 18 | `biryani-masala` | Biryani masala | spice | biryani masala, biryani spice mix | 300 / 10 / 55 / 8 / 15 | **Provisional composite estimate; product label required** | 10 |
| 19 | `roasted-chana` | Roasted whole chickpeas (bhuna chana) | protein | bhuna chana, roasted chana, roasted Bengal gram, whole roasted chickpeas | 364 / 19 / 61 / 6 / 17 | Provisional roasted-legume estimate; distinct from split dal | 33 |
| 20 | `tomato-sauce` | Tomato / pizza sauce | condiment | tomato sauce, pizza sauce | 70 / 1.5 / 15 / 1 / 1 | **Provisional composite estimate; product label required** | 18 |
| 21 | `mozzarella` | Mozzarella | dairy | mozzarella, mozzarella cheese | 280 / 22 / 2.2 / 17 / 0 | Provisional cheese reference; product label required | 18 |
| 22 | `whole-wheat-chapati` | Whole-wheat chapati | grain | whole-wheat chapati, whole wheat chapati, chapati, roti | 297 / 11.2 / 48.6 / 6.3 / 9.8 | Provisional cooked-flatbread reference; label/recipe verification required | 2 |
| 23 | `oat-flour` | Oat flour | grain | oat flour, ground oats | 404 / 14.7 / 65.7 / 9.1 / 6.5 | Provisional milled-oat reference; label required | 35 |

### Notes on these rows

- `fennel powder` is **not** a new identity. Add `fennel powder` as an alias on existing `fennel-seeds`; store grams (1 g for ½ tsp, estimated).
- `firm tofu` reuses `tofu`; `prawns` reuses `prawn`; `vanilla` reuses `vanilla-extract`; `roasted peanuts` reuse `peanut` (existing catalog convention; roasted vs raw difference small, note in recipe).
- `poha`, `rava`, `besan`, `oats`, `rice`, `cooked-rice`, `atta`, `bread`, `whole-wheat-bread`, `rice-flour`, `corn-flour`, all existing dals/spices/vegetables/dairy/fats are reused where fit.
- `whole-wheat chapati` and `pita bread` must not be silently merged with sliced `whole-wheat-bread`.
- `masoor dal` is dry weight; recipes store dry weight and water.
- `rajma-cooked` is boiled weight; #4 must not be entered as dry rajma.
- `kala-chana-cooked` is boiled weight; #10 must not be entered as dry chana.
- `roasted-chana` is whole roasted chickpeas; it is not the same as existing `roasted-chana-dal` (split dal).
- `tomato-sauce`, `peri-peri-seasoning`, `biryani-masala` are composite products; their nutrition and allergen profiles depend on the brand label.
- `paneer-low-fat`, `mozzarella`, `pita-bread`, `whole-wheat-chapati`, `skimmed-milk` need label/reference verification before nutrition can be called more than an estimate.
- Telugu aliases: **none** are added unless supplied by the source or verified. The source supplies `korralu` for foxtail millet. All other new entries stay without Telugu aliases until the owner verifies them.

## 4. Existing identities reused (not modified)

Core proteins/dairy: `egg`, `egg-white`, `chicken-breast`, `chicken-mince`, `prawn`, `tofu`, `soya-chunks`, `paneer`, `curd`, `hung-curd`, `milk`, `cheese`, `butter`, `ghee`, `whey-protein`.

Grains/legumes: `rice`, `cooked-rice`, `oats`, `besan`, `atta`, `bread`, `whole-wheat-bread`, `poha` (unused), `rice-flour`, `corn-flour`, `moong-dal`, `chana-dried`, `chickpeas-cooked`, `roasted-chana-dal`, `chana-dal`, `rajma`, `whole-green-moong` (unused), `sprouted-black-chickpeas` (unused).

Vegetables/fruit: `onion`, `tomato`, `potato`, `capsicum`, `carrot`, `green-chili`, `peas`, `spinach`, `cabbage`, `cauliflower`, `spring-onion`, `mushroom`, `curry-leaves`, `coriander-leaves`, `lemon`, `cucumber`, `sweet-corn`, `banana`, `ginger`, `garlic`, `ginger-garlic`, `coconut` (unused).

Pantry/spices: `oil`, `salt`, `turmeric`, `chili-powder`, `coriander-powder`, `black-pepper`, `cumin`, `mustard-seeds`, `garam-masala`, `chaat-masala`, `pav-bhaji-masala`, `tandoori-masala`, `kasuri-methi`, `hing`, `dry-red-chilli`, `coriander-seeds`, `fennel-seeds`, `oregano`, `chilli-flakes`, `cinnamon`, `sesame-seeds`, `bay-leaf` (unused), `cloves` (unused), `cardamom` (unused).

Condiments/sweeteners: `soy-sauce`, `vinegar`, `chilli-sauce`, `honey`, `sugar` (unused), `cocoa-powder`, `peanut`, `peanut-butter`, `chia-seeds`, `vanilla-extract`, `dark-chocolate-chips`, `baking-powder`, `water`.

## 5. Summary

| Item | Count |
|---|---|
| Existing canonical identities | 162 |
| Investigation candidates that already exist | 5 (`tofu`, `prawn`, `vanilla-extract`, `fennel-seeds` with alias needed, `oats` as oat-flour swap source) |
| New identities proposed | 23 |
| Existing identity edits proposed | 1 alias (`fennel powder` on `fennel-seeds`) |
| Potential canonical count if all approved | 185 |
| Additions authorized in this stage | 0 |
