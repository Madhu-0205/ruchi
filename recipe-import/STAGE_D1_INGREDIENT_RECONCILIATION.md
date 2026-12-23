# RUCHI — Stage D.1 Ingredient Reconciliation

Date: 2026-12-22  
Status: **PASS — all 59 proposed records reconciled; no unresolved record; all 49 added records used.**

## 1. Summary counts

| Category | Count | Notes |
|---|---:|---|
| Stage C proposed records | 59 | 53 required, 6 optional |
| Added | 49 | 47 required active + 2 optional used active (`hung-curd`, `whole-wheat-bread`) |
| Reused from existing catalog | 0 | No Stage C proposal was satisfied by an existing canonical ID; 49 were added |
| Replaced by justified canonical identity | 0 at proposal level | Recipe-level replacements are documented in section 3 below |
| Omitted because held recipe | 6 | `betel-leaf`, `mango-pulp`, `milk-powder`, `rose-syrup`, `gulkand`, `chocolate` (Kulfi #17 held) |
| Omitted as optional | 4 | `walnuts`, `almond-milk`, `honey`, `dried-rose-petals` |
| Still unresolved | 0 | None |

49 + 6 + 4 = 59. All 49 added records are used by at least one active recipe. The only unused catalog IDs are legacy `tofu`, `dosakaya` and `moth-beans`. `dosakaya` remains the documented fail-closed allergen gap.

Catalog count note: current catalog has 144 ingredients. Git HEAD has 94 ingredient IDs. The working-tree delta is 50: the 49 proposed records plus `cinnamon`, an extra record outside the 59 proposals (used by `banana-oat-pancakes`). No proposed record is missing.

## 2. Reconciliation of all 59 proposed records

| # | Proposed record | Stage C status | Reconciliation disposition | Actual canonical record and usage | Justification / note |
|---:|---|---|---|---|---|
| 1 | `dried-white-peas` (Dried white peas (safed vatana)) | Req / raw dried | Added | `dried-white-peas` — used in `ragda-chaat` | Required proposal; added and used. |
| 2 | `whole-green-moong` (Whole green moong) | Req / raw whole | Added | `whole-green-moong` — used in `whole-green-moong-dhokla` | Required proposal; added and used. |
| 3 | `moong-sprouts` (Moong sprouts) | Req / raw sprouted (cook/steam before eating) | Added | `moong-sprouts` — used in `paneer-sprouts-sandwich` | Required proposal; added and used. |
| 4 | `sprouted-black-chickpeas` (Sprouted black chickpeas (kala chana)) | Req / raw sprouted (steam before eating) | Added | `sprouted-black-chickpeas` — used in `sprouted-kala-chana-chaat` | Required proposal; added and used. |
| 5 | `sprouted-moth-beans` (Sprouted moth beans (matki)) | Req / raw sprouted (cook before eating) | Added | `sprouted-moth-beans` — used in `sprouted-matki-usal` | Required proposal; added and used. |
| 6 | `chana-dal` (Chana dal (split Bengal gram)) | Req / raw split | Added | `chana-dal` — used in `instant-sambhar-premix` | Required proposal; added and used. |
| 7 | `roasted-chana-dal` (Roasted chana dal (dalia)) | Req / roasted | Added | `roasted-chana-dal` — used in `poha-chivda` | Required proposal; added and used. |
| 8 | `cooked-rice` (Cooked rice) | Req / cooked | Added | `cooked-rice` — used in `paneer-bhurji-rice-raita` | Required proposal; added and used. |
| 9 | `ragi-flour` (Ragi flour (finger millet)) | Req / raw flour | Added | `ragi-flour` — used in `ragi-vegetable-dosa` | Required proposal; added and used. |
| 10 | `sesame-seeds` (Sesame seeds) | Req / whole seed | Added | `sesame-seeds` — used in `whole-green-moong-dhokla`, `no-maida-no-yeast-bread`, `bharli-vangi`, `corn-cheese-tikki` | Required proposal; added and used. |
| 11 | `flaxseeds` (Flaxseeds) | Req / whole seed | Added | `flaxseeds` — used in `no-maida-no-yeast-bread`, `flaxseed-garlic-chutney`, `corn-cheese-tikki` | Required proposal; added and used. |
| 12 | `pumpkin-seeds` (Pumpkin seeds) | Req / seed kernel | Added | `pumpkin-seeds` — used in `dates-dry-fruit-barfi` | Required proposal; added and used. |
| 13 | `sunflower-seeds` (Sunflower seeds) | Req / seed kernel | Added | `sunflower-seeds` — used in `no-maida-no-yeast-bread`, `dates-dry-fruit-barfi` | Required proposal; added and used. |
| 14 | `almonds` (Almonds) | Req / raw | Added | `almonds` — used in `choco-nut-energy-balls`, `shahi-tukda-rolls`, `dates-dry-fruit-barfi`, `badam-milk` | Required proposal; added and used. |
| 15 | `walnuts` (Walnuts) | Opt / raw halves | Omitted optional | Not in catalog | Almonds + pistachios used in energy balls; walnuts not used. |
| 16 | `pistachios` (Pistachios) | Req / shelled kernel | Added | `pistachios` — used in `choco-nut-energy-balls`, `shahi-tukda-rolls`, `dates-dry-fruit-barfi` | Required proposal; added and used. |
| 17 | `dates` (Dates) | Req / pitted dried | Added | `dates` — used in `choco-nut-energy-balls`, `dates-dry-fruit-barfi` | Required proposal; added and used. |
| 18 | `raisins` (Raisins) | Req / dried | Added | `raisins` — used in `poha-chivda` | Required proposal; added and used. |
| 19 | `dry-coconut` (Dry coconut (copra)) | Req / dried | Added | `dry-coconut` — used in `bharli-vangi`, `poha-chivda`, `dates-dry-fruit-barfi` | Required proposal; added and used. |
| 20 | `makhana` (Makhana (fox nuts)) | Req / dried puffed | Added | `makhana` — used in `masala-makhana` | Required proposal; added and used. |
| 21 | `cocoa-powder` (Cocoa powder) | Req / unsweetened powder | Added | `cocoa-powder` — used in `choco-nut-energy-balls` | Required proposal; added and used. |
| 22 | `peanut-butter` (Peanut butter) | Req / smooth paste | Added | `peanut-butter` — used in `choco-nut-energy-balls` | Required proposal; added and used. |
| 23 | `amla` (Amla (Indian gooseberry)) | Req / fresh | Added | `amla` — used in `instant-amla-candy` | Required proposal; added and used. |
| 24 | `raw-mango` (Raw mango (kairi)) | Req / raw | Added | `raw-mango` — used in `raw-mango-mint-chutney` | Required proposal; added and used. |
| 25 | `napa-cabbage` (Napa cabbage) | Req / raw | Added | `napa-cabbage` — used in `quick-homemade-kimchi` | Required proposal; added and used. |
| 26 | `betel-leaf` (Betel leaf) | Req / fresh | Omitted for held recipe | Not in catalog | Required only by held Kulfi recipe #17; no Kulfi recipe published. |
| 27 | `mango-pulp` (Mango pulp) | Req / pulp | Omitted for held recipe | Not in catalog | Required only by held Kulfi recipe #17; no Kulfi recipe published. |
| 28 | `milk-powder` (Milk powder) | Req / dry powder | Omitted for held recipe | Not in catalog | Required only by held Kulfi recipe #17; no Kulfi recipe published. |
| 29 | `almond-milk` (Almond milk) | Opt / liquid | Omitted optional | Not in catalog | Not used by any active default variant. |
| 30 | `fruit-salt` (Fruit salt (ENO-style)) | Req / dry blend | Added | `fruit-salt` — used in `whole-green-moong-dhokla`, `no-maida-no-yeast-bread` | Required proposal; added and used. |
| 31 | `baking-powder` (Baking powder) | Req / dry powder | Added | `baking-powder` — used in `no-maida-no-yeast-bread`, `banana-oat-pancakes` | Required proposal; added and used. |
| 32 | `jaggery` (Jaggery) | Req / cane jaggery | Added | `jaggery` — used in `quick-homemade-kimchi`, `no-maida-no-yeast-bread`, `instant-amla-candy`, `bharli-vangi`, `raw-mango-mint-chutney`, `badam-milk` | Required proposal; added and used. |
| 33 | `honey` (Honey) | Opt / liquid | Omitted optional | Not in catalog | Not used by any active default variant. |
| 34 | `rock-salt` (Rock salt (sendha namak)) | Req / crystal salt | Added | `rock-salt` — used in `quick-homemade-kimchi`, `vrat-sabudana-khichdi` | Required proposal; added and used. |
| 35 | `black-salt` (Black salt (kala namak)) | Req / powdered mineral salt | Added | `black-salt` — used in `instant-amla-candy`, `sprouted-kala-chana-chaat`, `raw-mango-mint-chutney`, `masala-makhana` | Required proposal; added and used. |
| 36 | `hing` (Hing (asafoetida)) | Req / compounded spice | Added | `hing` — used in `whole-green-moong-dhokla`, `instant-sambhar-premix`, `sprouted-matki-usal`, `maharashtrian-thecha` | Required proposal; added and used. |
| 37 | `ajwain` (Ajwain (carom seeds)) | Req / whole seed | Added | `ajwain` — used in `high-fiber-oats-chilla`, `besan-toast` | Required proposal; added and used. |
| 38 | `bay-leaf` (Bay leaf) | Req / dried leaf | Added | `bay-leaf` — used in `malai-chole`, `soya-chunk-pulao` | Required proposal; added and used. |
| 39 | `cardamom` (Cardamom) | Req / ground | Added | `cardamom` — used in `instant-amla-candy`, `malai-chole`, `shahi-tukda-rolls`, `dates-dry-fruit-barfi`, `badam-milk` | Required proposal; added and used. |
| 40 | `cloves` (Cloves) | Req / whole dried bud | Added | `cloves` — used in `malai-chole`, `soya-chunk-pulao` | Required proposal; added and used. |
| 41 | `coriander-seeds` (Coriander seeds) | Req / whole dried seed | Added | `coriander-seeds` — used in `instant-sambhar-premix` | Required proposal; added and used. |
| 42 | `fenugreek-seeds` (Fenugreek seeds) | Req / whole dried seed | Added | `fenugreek-seeds` — used in `instant-sambhar-premix` | Required proposal; added and used. |
| 43 | `dry-red-chilli` (Dry red chillies) | Req / dried whole | Added | `dry-red-chilli` — used in `instant-sambhar-premix`, `dahi-tadka`, `maharashtrian-thecha`, `flaxseed-garlic-chutney` | Required proposal; added and used. |
| 44 | `gochugaru` (Gochugaru) | Req / dried flakes | Added | `gochugaru` — used in `quick-homemade-kimchi` | Required proposal; added and used. |
| 45 | `fennel-seeds` (Fennel seeds) | Req / whole dried seed | Added | `fennel-seeds` — used in `layered-matar-kachori` | Required proposal; added and used. |
| 46 | `amchur` (Amchur (dry mango powder)) | Req / dried powder | Added | `amchur` — used in `layered-matar-kachori`, `poha-cutlets`, `poha-chivda` | Required proposal; added and used. |
| 47 | `goda-masala` (Goda masala) | Req / dry composite | Added | `goda-masala` — used in `maharashtrian-masala-khichdi`, `bharli-vangi`, `sprouted-matki-usal` | Required proposal; added and used. |
| 48 | `dry-ginger-powder` (Dry ginger powder (sonth)) | Req / dried powder | Added | `dry-ginger-powder` — used in `instant-amla-candy` | Required proposal; added and used. |
| 49 | `ginger-chilli-paste` (Ginger-chilli paste) | Req / prepared paste | Added | `ginger-chilli-paste` — used in `whole-green-moong-dhokla`, `layered-matar-kachori`, `poha-cutlets` | Required proposal; added and used. |
| 50 | `oregano` (Oregano) | Req / dried herb | Added | `oregano` — used in `corn-cheese-tikki` | Required proposal; added and used. |
| 51 | `chilli-flakes` (Chilli flakes) | Req / dried flakes | Added | `chilli-flakes` — used in `corn-cheese-tikki` | Required proposal; added and used. |
| 52 | `tamarind-powder` (Tamarind powder) | Req / dried powder | Added | `tamarind-powder` — used in `instant-sambhar-premix`, `bharli-vangi`, `flaxseed-garlic-chutney` | Required proposal; added and used. |
| 53 | `saffron` (Saffron) | Req / dried strands | Added | `saffron` — used in `shahi-tukda-rolls`, `badam-milk` | Required proposal; added and used. |
| 54 | `rose-syrup` (Rose syrup) | Req / liquid syrup | Omitted for held recipe | Not in catalog | Required only by held Kulfi recipe #17; no Kulfi recipe published. |
| 55 | `dried-rose-petals` (Dried rose petals) | Opt / dried petals | Omitted optional | Not in catalog | Optional only for held Kulfi #17; not used. |
| 56 | `gulkand` (Gulkand) | Req / preserved jam | Omitted for held recipe | Not in catalog | Required only by held Kulfi recipe #17; no Kulfi recipe published. |
| 57 | `chocolate` (Chocolate) | Req / solid chocolate (variant hold) | Omitted for held recipe | Not in catalog | Required only by held Kulfi recipe #17; no Kulfi recipe published. |
| 58 | `hung-curd` (Hung curd / Greek yogurt) | Opt / strained dairy | Added | `hung-curd` — used in `paneer-sprouts-sandwich` | Optional proposal used by an active default variant; added. |
| 59 | `whole-wheat-bread` (Whole-wheat bread) | Opt / baked bread | Added | `whole-wheat-bread` — used in `paneer-sprouts-sandwich`, `besan-toast` | Optional proposal used by an active default variant; added. |


## 3. Recipe-level canonical replacements and required-ingredient restorations

These are substitutions between a source/earlier recipe line and the final canonical ingredient. They are documented and nutritionally/allergenically justified; no silent change remains.

| Recipe | Earlier/source identity | Final canonical identity | Justification |
|---|---|---|---|
| `quick-homemade-kimchi` | `salt` | `rock-salt` | Stage C requires rock salt; kimchi salinity uses crystal salt. |
| `sprouted-kala-chana-chaat` | `salt` | `black-salt` | Chaat seasoning identity; Stage C requires black salt. |
| `raw-mango-mint-chutney` | `salt` | `black-salt` | Chutney seasoning identity; Stage C requires black salt. |
| `masala-makhana` | `salt` | `black-salt` | Stage C requires black salt for makhana. |
| `layered-matar-kachori` | `green-chili` + `ginger` | `ginger-chilli-paste` | Stage C requires composite ginger-chilli paste; composite source is documented. |
| `poha-cutlets` | `green-chili` | `ginger-chilli-paste` | Stage C requires ginger-chilli paste. |
| `badam-milk` | `sugar` | `jaggery` | Stage C #40 lists jaggery/honey; honey is omitted optional; jaggery is the approved default. Method text corrected to jaggery. |
| `choco-nut-energy-balls` | `cashew` (contradicted method/Stage D provenance) | `pistachios` | Stage D provenance specifies cashew-free almonds + pistachios; method already said pistachios. Walnuts remain omitted optional. Method and image agree. |
| `banana-oat-pancakes` | `cardamom` (contradicted Stage C #38 specification) | `cinnamon` | Stage C #38 specifies cinnamon; added cinnamon record was unused. Method corrected to cinnamon. |

Required additions restored in D1 include `hing`, `ajwain`, `bay-leaf`, `cloves`, `fennel-seeds`, `amchur`, `dry-ginger-powder`, `black-salt`, `almonds`, `tamarind-powder`, `sesame-seeds`, `flaxseeds`, `oregano`, `chilli-flakes`, `roasted-chana-dal`, `raisins`, `dry-coconut`, `pumpkin-seeds` and `sunflower-seeds` where they were silently absent. All are covered by `stage-d.test.ts`.

## 4. Allergen and nutrition identity verification

- `hing`: explicit wheat allergen profile; recipes using hing fail closed for wheat allergy.
- `goda-masala`: explicit sesame + wheat allergen profile; label-dependent components fail closed.
- `ginger-chilli-paste`: composite source and none-declared allergen profile documented.
- `cooked-rice`: cooked composition used; raw rice is never substituted.
- `sprouted-moth-beans`, `sprouted-black-chickpeas`, `moong-sprouts`: sprouted-state records, distinct from dry pulses.
- `dry-coconut`: used in bharli vangi and poha chivda; raw coconut is not substituted.
- `dates-dry-fruit-barfi` and `shahi-tukda-rolls` include required nuts/seeds; no optional tree-nut omission disappears silently.
- All 49 added ingredients have explicit allergen profiles in `src/lib/food/allergens.ts`; `dosakaya` remains the only legacy fail-closed exception.
- All 49 added ingredients are present with nutrition values and sources where applicable; no unknown nutrition was replaced by zero in recipe totals.

## 5. Verification status

| Requirement | Result |
|---|---|
| All 59 proposed records reconciled | PASS (0 unresolved) |
| No imported recipe silently lost a required ingredient | PASS (restored missing records; required-mapping test) |
| No nutritionally/allergenically different substitution without documentation | PASS (table above; allergen profiles explicit) |
| All 49 added ingredients used | PASS |
