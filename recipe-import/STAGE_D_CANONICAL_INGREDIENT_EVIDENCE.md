# RUCHI — Stage D Canonical Ingredient Evidence

Date: 2026-12-22
Status: **PASS for added canonical ingredients, aliases and allergen classification**

## 1. Counts and selection

- Ingredients before: 95
- Ingredients added: **49** (47 required active + 2 optional with active recipe usage)
- Ingredients after: **144**
- Optional additions used:
  - `hung-curd` — used by `paneer-sprouts-sandwich`
  - `whole-wheat-bread` — used by `paneer-sprouts-sandwich` and `besan-toast`
- Optional additions not added (not used by active default variants): `walnuts`, `honey`, `almond-milk`, `dried-rose-petals`.
- #17-only candidates not added: `milk-powder`, `rose-syrup`, `mango-pulp`, `betel-leaf`, `gulkand`, `chocolate`.
- No unused ingredient was added solely to hit a count.

## 2. Alias correction (D-02)

- `baking-soda` aliases now: `baking soda`, `soda`, `meetha soda`.
- New `fruit-salt` aliases: `fruit salt`, `eno`, `eno fruit salt`.
- Verified: `resolveCanonicalTerm("eno")` → `fruit-salt`; `resolveCanonicalTerm("fruit salt")` → `fruit-salt`; `resolveCanonicalTerm("baking soda")` → `baking-soda`.
- Existing recipes `appam` and `dhokla` still reference `baking-soda` by ID; no user pantry rows migrated.
- `makhana` aliases deliberately do not include `lotus seeds`.

## 3. Added ingredients

All nutrition values are rounded per 100 g of the stated state. Allergen profiles are explicit in `src/lib/food/allergens.ts`; unknown legacy `dosakaya` remains fail-closed and was not changed.

| ID | Name | State / source basis | Allergens |
|---|---|---|---|
| `dried-white-peas` | Dried white peas | Dry raw; USDA FDC public-domain style | none |
| `whole-green-moong` | Whole green moong | Dry raw; USDA FDC public-domain style | none |
| `moong-sprouts` | Moong sprouts | Raw sprouts; USDA FDC style | none |
| `sprouted-black-chickpeas` | Sprouted black chickpeas | Raw sprouts; USDA FDC-style | none |
| `sprouted-moth-beans` | Sprouted moth beans | Raw sprouts; IFCT/USDA-style estimate | none |
| `chana-dal` | Chana dal | Dry split pulse; USDA FDC style | none |
| `roasted-chana-dal` | Roasted chana dal | Roasted; USDA/IFCT-style | none |
| `cooked-rice` | Cooked rice | Cooked; USDA FDC style | none |
| `ragi-flour` | Ragi flour | Dry flour; IFCT/USDA-style | none |
| `sesame-seeds` | Sesame seeds | Whole seed; USDA FDC style | sesame |
| `flaxseeds` | Flaxseeds | Whole seed; USDA FDC style | none |
| `pumpkin-seeds` | Pumpkin seeds | Kernel; USDA FDC style | none |
| `sunflower-seeds` | Sunflower seeds | Kernel; USDA FDC style | none |
| `almonds` | Almonds | Raw; USDA FDC style | tree_nut |
| `pistachios` | Pistachios | Shelled kernel; USDA FDC style | tree_nut |
| `dates` | Dates | Dried pitted; USDA FDC style | none |
| `raisins` | Raisins | Dried; USDA FDC style | none |
| `dry-coconut` | Dry coconut | Dried desiccated; USDA FDC style | tree_nut |
| `makhana` | Makhana | Dried puffed fox nut; IFCT/FDC-style | none |
| `cocoa-powder` | Cocoa powder | Unsweetened; USDA FDC style | none (label cross-contact note) |
| `peanut-butter` | Peanut butter | Smooth; USDA FDC style | peanut |
| `amla` | Amla | Fresh; IFCT/USDA-style | none |
| `raw-mango` | Raw mango | Fresh; IFCT/USDA-style | none |
| `napa-cabbage` | Napa cabbage | Raw; USDA FDC style | none |
| `hung-curd` | Hung curd / Greek yogurt | Strained; USDA FDC-style | milk |
| `whole-wheat-bread` | Whole-wheat bread | Baked; USDA FDC style | wheat |
| `fruit-salt` | Fruit salt (ENO-style) | Dry blend; label basis | none (label check note) |
| `baking-powder` | Baking powder | Dry; USDA/label style | none |
| `jaggery` | Jaggery | Cane jaggery; IFCT/USDA-style | none |
| `rock-salt` | Rock salt | Mineral salt; zero energy | none |
| `black-salt` | Black salt | Mineral salt; zero energy | none |
| `hing` | Hing / asafoetida | Compounded; label estimate | wheat (common wheat carrier) |
| `ajwain` | Ajwain | Dried seed; USDA/IFCT-style | none |
| `bay-leaf` | Bay leaf | Dried leaf; USDA FDC style | none |
| `cardamom` | Cardamom | Ground; USDA FDC style | none |
| `cloves` | Cloves | Ground; USDA FDC style | none |
| `coriander-seeds` | Coriander seeds | Dried seed; USDA FDC style | none |
| `fenugreek-seeds` | Fenugreek seeds | Dried seed; USDA FDC style | none |
| `dry-red-chilli` | Dry red chillies | Dried; USDA/IFCT-style | none |
| `gochugaru` | Gochugaru | Dried flakes; Korean label/IFCT-style | none (label check note) |
| `fennel-seeds` | Fennel seeds | Dried seed; USDA FDC style | none |
| `amchur` | Amchur | Dried mango powder; IFCT/USDA-style | none |
| `goda-masala` | Goda masala | Composite blend; label/composite estimate | sesame, wheat |
| `dry-ginger-powder` | Dry ginger powder | Ground dried ginger; USDA FDC style | none |
| `ginger-chilli-paste` | Ginger-chilli paste | Recipe composite; estimate | none |
| `oregano` | Oregano | Dried; USDA FDC style | none |
| `chilli-flakes` | Chilli flakes | Dried flakes; USDA/IFCT-style | none |
| `tamarind-powder` | Tamarind powder | Dried powder; IFCT/USDA-style | none |
| `saffron` | Saffron | Dried strands; USDA FDC style | none |

## 4. State and usage decisions

- Dry pulses and flours use dry/raw composition; cooked rice uses a cooked-rice record. No cooked record is used for dry ingredients or vice versa.
- Sprouted legumes are used only in recipes with a steaming/cooking step; nutrition values describe raw sprouts and the recipe totals are calculated on the listed raw-sprout weight.
- `goda-masala` fails closed for sesame and wheat because traditional blends may contain sesame and hing (wheat carrier). `hing` itself declares wheat.
- Generic `oil` handling is unchanged (existing fail-closed unknownFor peanut/sesame/mustard).
- Pantry assumptions unchanged; no new spices were added to `ASSUMED_PANTRY`.

## 5. Measurement evidence notes

- All 37 new recipes use direct gram/millilitre quantities or existing count conversions (`banana`, `onion`, etc.), so no universal cup/tsp/tbsp-to-gram default was introduced.
- New ingredient densities/piece masses were deliberately **not** added to `INGREDIENTS`: the existing test contract requires catalog conversion evidence to match `supabase/migrations/0012_ingredient_conversions.sql`, and database migrations were not authorised in Stage D. Consequently no new ingredients are exposed to volume conversion without evidence; unresolved measurements remain unresolved.
- Sabudana soaking/swelling in `vrat-sabudana-khichdi` is a documented estimate (3–4 hours, drain well), not a measured yield.

## 6. Verification

- Ingredient IDs unique; every new ingredient has aliases.
- Alias tests pass for ENO/fruit-salt/baking-soda.
- Allergen profiles exist for every ingredient except the documented legacy fail-closed `dosakaya`.
- Existing ingredient nutrition was not overwritten.
