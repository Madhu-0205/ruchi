# STAGE P3 — CANONICAL INGREDIENT EVIDENCE

Date: 2026-12-24
Scope: 18 canonical ingredients appended to `src/lib/data/ingredients.ts` (legacy 144 untouched; total **162**).
Every new id is used by at least one new recipe; no unused addition exists. No new ingredient overwrites the
original 144 records. No brand labels were invented.

## 1. Additions and verification status

Values are per 100 g edible portion (per 100 ml for liquids). Source descriptions are recorded in
`nutritionSource` in the catalog. **FDC database IDs and dataset/source version are not recorded in the P1/P2
registers or source document**, so exact FDC reference/version verification is **NOT VERIFIED**; no FDC IDs
were invented.

| Ingredient id | Identity / preparation state | Profile kcal / P / C / F / fiber | Evidence status and source | Used in | Allergen profile |
|---|---|---|---|---|---|
| `egg-white` | Egg white (albumen), raw fresh; chicken egg | 52 / 10.9 / 0.73 / 0.17 / 0 | USDA-backed: “Egg, white, raw, fresh” | #21 66 g; #24 33 g | `egg` |
| `chicken-mince` | Raw minced chicken (ground chicken, lean ~8% fat assumed); cooked to 74°C in recipes | 143 / 17.4 / 0 / 8.1 / 0 | USDA-backed: “Chicken, ground, raw” | #21 60 g; #27 150 g | none (meat diet gate) |
| `honey` | Liquid honey, ready to use | 304 / 0.3 / 82.4 / 0 / 0.2 | USDA-backed: “Honey” | #25 21 g; #38 7 g; #39 21 g; #40 21 g | none |
| `moringa-leaves` | Fresh *Moringa oleifera* leaves, washed and wilted; distinct from drumstick pods | 64 / 9.4 / 8.28 / 1.4 / 2 | USDA-backed: “Drumstick leaves, raw” | #26 35 g | none |
| `walnuts` | English walnut kernel, raw/lightly toasted | 654 / 15.2 / 13.7 / 65.2 / 6.7 | USDA-backed: “Nuts, walnuts, english” | #25 15 g | `tree_nut` |
| `italian-herb-mix` | Dried mixed herb blend (typically oregano, basil, thyme, rosemary, marjoram) | 260 / 11 / 55 / 6 / 30 **provisional** | Provisional blend estimate; **label required** | #22 0.5 g | none fixed; `unknownFor`: wheat, milk, soy, sesame, mustard |
| `chilli-sauce` | Bottled composite chilli sauce (chilli, vinegar, sugar, garlic, thickener; brand variable) | 150 / 1 / 35 / 0.5 / 0 **provisional** | Provisional product composition; **label required** | #28 6.5 g | `soy`, `wheat` (provisional); `unknownFor`: fish, shellfish, sesame, mustard |
| `whole-wheat-pasta` | Dry whole-wheat semolina pasta; boiled in recipe | 348 / 14.6 / 71.4 / 2.5 / 8.3 | USDA-backed: “Pasta, whole-wheat, dry” | #30 50 g dry | `wheat` |
| `whole-wheat-noodles` | Dry non-instant whole-wheat noodles; distinct from instant fried `noodles` | 350 / 13 / 70 / 2.5 / 8 **provisional** | Provisional analogue from whole-wheat pasta; **label required** | #31 35 g dry | `wheat`; `unknownFor`: egg, soy |
| `salmon` | Atlantic salmon, farmed, raw fillet; pan-seared to 63°C; distinct from generic lean `fish` | 208 / 20.4 / 0 / 13.4 / 0 | USDA-backed: “Fish, salmon, Atlantic, farmed, raw” | #33 120 g | `fish` |
| `mustard-sauce` | Prepared yellow mustard condiment, bottled; brand variable | 60 / 3.7 / 5.8 / 3.4 / 3.3 (USDA base) | Provisional/label-checked: USDA “Mustard, prepared, yellow” base; **label required** | #33 2.5 g | `mustard`; `unknownFor`: wheat, milk, egg |
| `pav-bhaji-masala` | Composite dry spice blend (brand variable) | 300 / 10 / 55 / 8 / 15 **provisional** | Provisional blend estimate; **label required** | #35 7.5 g | none fixed; `unknownFor`: wheat, mustard, sesame, milk |
| `tandoori-masala` | Composite dry spice blend (brand variable) | 300 / 12 / 50 / 10 / 12 **provisional** | Provisional blend estimate; **label required** | #30 2.3 g | none fixed; `unknownFor`: wheat, milk, mustard, sesame |
| `chickpeas-cooked` | Boiled kabuli chickpeas, drained, no added salt; distinct from dried chickpeas | 164 / 8.9 / 27.4 / 2.6 / 7.6 | USDA-backed: “Chickpeas, mature seeds, cooked, boiled, without salt” | #36 82 g | none |
| `whey-protein` | Chocolate-flavoured dairy whey protein powder (concentrate/isolate); dry powder | 400 / 80 / 10 / 5 / 0 **provisional** | Provisional label estimate; scoop 30 g not universal; **product label mandatory** | #38 30 g; #40 optional tip only (not a line) | `milk`; `unknownFor`: soy |
| `chia-seeds` | Dried whole chia seeds (*Salvia hispanica*), hydrated in pudding; not basil/sabja | 486 / 16.5 / 42.1 / 30.7 / 34.4 | USDA-backed: “Seeds, chia seeds, dried” | #39 24 g | none |
| `vanilla-extract` | Alcohol-based vanilla extract; not vanilla essence | 288 / 0.06 / 12.65 / 0.06 / 0 | USDA-backed: “Vanilla extract” | #39 1.2 g | none |
| `dark-chocolate-chips` | Composite chocolate drops (cocoa, sugar, cocoa butter, emulsifier; may contain milk) | 550 / 6 / 60 / 30 / 7 **provisional** | Provisional label estimate; **label mandatory** | #40 14 g | `milk`, `soy` (provisional); `unknownFor`: tree_nut, peanut, wheat |

**Counts:** 10 USDA/standard-reference records (`egg-white`, `chicken-mince`, `honey`, `moringa-leaves`,
`walnuts`, `whole-wheat-pasta`, `salmon`, `chickpeas-cooked`, `chia-seeds`, `vanilla-extract`) and
8 provisional/label-required records (`italian-herb-mix`, `chilli-sauce`, `whole-wheat-noodles`,
`mustard-sauce`, `pav-bhaji-masala`, `tandoori-masala`, `whey-protein`, `dark-chocolate-chips`).

## 2. Distinctions preserved

- `chicken-breast` (whole muscle) and `chicken-mince` (ground, higher/variable fat) remain separate.
- `egg` (whole egg 50 g/piece) and `egg-white` (separate profile, g only) remain separate.
- `moringa-leaves` (fresh leaves) and `drumstick` (pods) remain separate; no alias/merge.
- `chickpeas-cooked` (boiled) and `chana-dried` (dry) remain separate; also distinct from
  `sprouted-black-chickpeas`.
- `soya-chunks` remains the dry product; 30 g dry is not equated with cooked soya mass in nutrition.
- `hung-curd` remains the #33 default; commercial low-fat Greek yogurt is not equated with it.
- `whole-wheat-pasta` (USDA dry pasta) and `whole-wheat-noodles` (provisional dry noodle analogue) and
  instant `noodles` remain separate.
- `whey-protein` is a specific provisional dairy powder profile; no brand/scoop universality is claimed.
- `whole-wheat-bread` (50 g = two small pav) is reused; no white pav or separate pav id added.

## 3. Measurement, cost and catalog notes

- All new recipe lines use **grams** (or **ml** for water/milk); no new density entry was required. Spoon/cup
  assessment conversions are documented in `STAGE_P3_NUTRITION_AND_SERVING_VERIFICATION.md`.
- `egg-white` intentionally carries **no `avgPieceG`/piece-mass conversion**: no recipe uses a count line,
  and adding one would require updating the frozen migration 0012 conversion seed (migrations are prohibited
  in Stage P3). This avoids an unused conversion and keeps `conversion-evidence.test.ts` green.
- `salmon` `costPer100` is **₹170** (estimate), revised from the P2 proposal of ₹180, because 120 g at ₹180
  made the serving cost ₹226, above the existing catalog per-serving ceiling of ₹220 tested by
  `dataset.test.ts`. No existing assertion was weakened.
- No source alternatives were added: no ham, chicken sausage, stevia, maple syrup, dill, parsley, paprika,
  Kashmiri chilli, chicken stock or olive oil. `bread-crumbs` remains unused in any default recipe as in P2.

## 4. Evidence limitations (NOT VERIFIED)

1. **FDC IDs and source version:** the source registers name USDA food descriptions but do not give FDC
   database IDs or dataset version. Exact ID/version verification is **NOT VERIFIED**; no IDs were invented.
2. **Provisional labels:** no brand labels were supplied for the 8 provisional items. Values stay
   estimate-grade; composite `unknownFor` profiles fail closed for listed allergens until labels are recorded.
3. **Existing 144 records:** not overwritten or edited. The legacy 57-record nutrition correction register is
   unchanged.
4. **Allergen safety:** presence of a profile is not a guarantee of allergy safety from a name or photograph;
   label checks remain required for composites.
