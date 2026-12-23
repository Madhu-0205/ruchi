# RUCHI — Stage D.2 Recipe Authenticity Review

Date: 2026-12-23
Status: **PASS for source-supported ingredients and documented variants; two source-text questions are recorded as unresolved.**

## 1. Baseline checked before any D.2 edit

| Item | Expected D.1 report | Actual at D.2 start |
|---|---:|---:|
| Recipes | 210 | 210 |
| Canonical ingredients | 144 | 144 |
| Registered recipe images | 187 | 187 |
| New active recipes | 37 | 37 |
| New images present | 14 | 14 |
| Missing new images | 23 | 23 |
| Images needing visual correction | 2 | 2 (`paneer-bhurji-rice-raita`, `instant-amla-candy`) |
| Passing tests | 1,712 | Re-run later in D.2; D.1 report recorded 1,712 passed, 1 skipped live smoke |
| Skipped live smoke | 1 | 1 |

All existing modified and untracked files were preserved. No reset, stash, clean, commit, push, deployment, migration, dependency install or environment change was made. No existing recipe outside the 37-recipe expansion was edited.

## 2. Choco-Nut Energy Balls source check

### 2.1 Source evidence

- Stage A/B validation row #7 lists `dates`, `almonds`, `walnuts`, `cocoa-powder`, `peanut-butter`. It states the source allows **walnuts or cashews**.
- Stage C canonical register entry `walnuts` says: fallback `cashew` (choose cashew-only variant) or drop the optional walnut alternative.
- Stage C image specification lists dates, almonds, walnuts, cocoa powder, peanut butter.
- Stage D implementation report already recorded the documented default as `cashew in #7`.
- Stage D.1 changed the ingredient to `pistachios` and changed the method to pistachios. That was an undocumented substitution: `pistachios` was not in the #7 source list, was not the documented fallback, and Stage C requires pistachios for #18 and #39, not #7.

### 2.2 Correction applied

- Restored `cashew` 25 g in place of `pistachios` 25 g.
- Method now says “Pulse almonds and cashews”.
- No other quantity changed: dates 160 g, almonds 50 g, cashew 25 g, cocoa powder 15 g, peanut butter 40 g, oats 40 g at 8 servings.
- Nutrition recalculated by the engine: **163 kcal, 5 g protein, 23 g carbohydrate, 8 g fat, 3.9 g fibre per serving**.
- Allergen profile: tree nut (almonds, cashew) and peanut (peanut butter); cashew and almonds both carry explicit tree-nut profiles. The recipe is excluded for tree-nut or peanut allergies.
- Stage D test now requires `cashew`, rejects `pistachios`, and requires the method to mention cashew.
- Imagery: the D.1 `choco-nut-energy-balls.webp` showed pistachios. It was replaced in D.2 with an image of cocoa date balls with almonds, whole almonds and cashews beside them (no pistachios). The manifest alt was updated and the asset marked `verified`. See `STAGE_D2_IMAGE_COMPLETION_REGISTER.md`.

Approval question: cashew is a source-allowed choice already present in the catalog and already documented in Stage C. No new variant was invented. If the owner prefers walnuts, the catalog needs the optional `walnuts` record and a new image; that requires owner approval.

## 3. Review of the other 36 imported recipes

Source evidence used: Stage A/B per-recipe missing-ingredient and correction notes, Stage C canonical usage table, Stage C approval conditions, Stage C image specifications, and Stage D.1 reports. Each recipe was checked for silent ingredient substitution, missing source ingredient, allergen/nutrition identity, quantities and method consistency.

### 3.1 Restored source-required added ingredients missed in D.1

| Recipe | Restored item | Evidence | Method updated |
|---|---|---|---|
| `dahi-tadka` | `hing` 1 g | Stage C register: `hing` required by #30; `dry-red-chilli` already present | Yes: add hing to tempering |
| `flaxseed-garlic-chutney` | `sesame-seeds` 10 g | Stage C register: `sesame-seeds` required by #33 | Yes: toast sesame seeds and grind with flaxseed |
| `masala-makhana` | `ghee` 8 g replaces `oil` 8 g | Stage A/B and Stage C image specification: ghee is the approved default; oil was an undocumented substitution | Yes: drizzle ghee; description unchanged |

Impact: `dahi-tadka` now fails closed for wheat allergy through hing; `masala-makhana` now fails closed for milk allergy through ghee; `flaxseed-garlic-chutney` now fails closed for sesame allergy. All three changes were added to `stage-d.test.ts`.

### 3.2 Source-supported existing ingredients restored

These are existing catalog ingredients named in Stage A/B notes or Stage C image specifications that were absent from the Stage D recipe line or method.

| Recipe | Change | Source evidence |
|---|---|---|
| `whole-green-moong-dhokla` | Added `coriander-leaves` 5 g; finish with lemon and coriander | Stage C image spec lists coriander; Stage A/B requires curry leaves and hing |
| `high-fiber-oats-chilla` | Added `tomato` 40 g and `green-chili` 5 g | Stage A/B quotes onion, tomato, capsicum, grated carrot; image spec lists green chilli; added ajwain is now also in method |
| `aloo-tikka-masala` | `cream` 40 g replaces `curd` 60 g; method uses cream | Stage C image spec requires cream; curd was an undocumented fat/identity substitution |
| `paneer-stuffed-moong-dal-chilla` | Added `tomato` 40 g | Stage A/B says stuffing onion/tomato/coriander quantities are unspecified; image spec lists tomato |
| `poha-cutlets` | Added `peanut` 20 g | Stage A/B says peanut powder uses peanut with a roasted/ground note; image spec lists peanuts |
| `masala-peanuts` | Added `curry-leaves` 5 g | Stage C image spec lists curry leaves |
| `maharashtrian-thecha` | Added `cumin` 2 g and `lemon` 15 g | Stage C image spec lists cumin and lemon; Stage A/B listed no missing new ingredient because both already existed |
| `besan-toast` | Added `green-chili` 4 g | Stage C image spec lists green chilli |
| `crispy-corn-chaat` | Added `capsicum` 30 g | Stage C image spec lists capsicum |
| `corn-cheese-tikki` | `besan` 25 g replaces `corn-flour` 25 g; description/tip updated | Stage A/B says oats-flour option maps to besan; image spec lists besan |

### 3.3 Method/instruction consistency fixes (ingredient list unchanged)

| Recipe | Fix |
|---|---|
| `whole-green-moong-dhokla` | Step mentions hing |
| `instant-amla-candy` | Step mentions dry ginger powder and black salt |
| `high-fiber-oats-chilla` | Step mentions ajwain |
| `instant-sambhar-premix` | Description no longer says dry-roasted; oil is used in roasting dals; hing is stirred in off the heat |
| `layered-matar-kachori` | Step says ginger-chilli paste, fennel seeds and amchur instead of fresh ginger/green chilli |
| `shahi-tukda-rolls` | Garnish says chopped almonds and pistachios |
| `maharashtrian-thecha` | Step mentions dry red chilli, hing, cumin and lemon |
| `raw-mango-mint-chutney` | Step says black salt, not generic salt |
| `poha-chivda` | Step adds roasted chana dal, raisins, dry coconut and amchur |
| `corn-cheese-tikki` | Step adds flaxseeds, sesame, oregano and chilli flakes |
| `dates-dry-fruit-barfi` | Step toasts pumpkin and sunflower seeds |
| `besan-toast` | Step mentions ajwain |
| `soya-chunk-pulao` | Step adds bay leaf and cloves |
| `sprouted-kala-chana-chaat` | Step says black salt, not rock salt |
| `bharli-vangi` | Step dry-roasts sesame seeds |
| `poha-cutlets` | Step says ginger-chilli paste and adds crushed roasted peanuts |

### 3.4 Recipes with no ingredient substitution found

`ragda-chaat`, `paneer-sprouts-sandwich`, `paneer-bhurji-rice-raita`, `quick-homemade-kimchi`, `no-maida-no-yeast-bread`, `instant-amla-candy`, `vrat-sabudana-khichdi`, `malai-chole`, `amritsari-paneer-bhurji`, `maharashtrian-masala-khichdi`, `layered-matar-kachori`, `shahi-tukda-rolls`, `sprouted-matki-usal`, `soya-chunk-pulao`, `dahi-tadka` (after hing restoration), `raw-mango-mint-chutney`, `poha-chivda`, `masala-makhana` (after ghee restoration), `banana-oat-pancakes`, `dates-dry-fruit-barfi`, `badam-milk`.

Documented optional/variant decisions preserved:

- `walnuts`, `almond-milk`, `honey`, `dried-rose-petals` remain omitted optionals (cashew covers #7; dairy milk covers #38/#40; jaggery covers #40; honey topping omitted).
- #17 Kulfi remains held; no recipe or image data was created.
- #26 `palak-paneer` and #34 `masala-chaas` remain reused existing recipes and were not edited.
- Mutually exclusive alternatives are not combined.

### 3.5 Documented source-text uncertainties (no silent change)

| Recipe | Uncertainty | Impact | Proposed smallest correction |
|---|---|---|---|
| `bharli-vangi` | Uses `tamarind-powder` 8 g. Stage A/B did not list `tamarind-powder` as missing for #27 and the catalog already has `tamarind` paste. Available Stage C documents do not quote the source line. | Souring agent identity differs in water/acidity; no allergen difference; small quantity (8 g across 4 servings). | Owner to confirm source line. If source says tamarind paste, replace with `tamarind` paste and recalculate, pending approval. |
| `flaxseed-garlic-chutney` | Uses `tamarind-powder` 12 g; Stage A/B did not list it for #33. Stage C image spec describes a dry powder, while the recipe is a wet chutney with 80 g water and 10 g oil. | Texture and water differ from the dry-powder specification; souring identity unclear. | Owner to confirm source form (dry powder or wet chutney) and tamarind form before any change. |
| `corn-cheese-tikki` | Stage A/B says oats-flour option maps to besan; recipe now uses besan. Crispness differs from corn-flour but source mapping is followed. | None remaining; noted for traceability. | None. |
| `aloo-tikka-masala` | Cream quantity 40 g is an estimate because source quantity was unspecified. | Fat/energy estimate varies with cream fat level. | Keep flagged as estimated; no further change. |

No recipe outside the expansion was modified. No existing ingredient values were overwritten.

## 4. Verification checks

| Check | Result |
|---|---|
| 210 recipes and 144 canonical ingredients preserved | PASS |
| 37 active new recipes preserved; 5 Kulfi still held | PASS |
| No undocumented pistachio variant in `choco-nut-energy-balls` | PASS (test enforces cashew present, pistachios absent) |
| Source-required added ingredients present for all 37 | PASS (expanded `stage-d.test.ts` passes) |
| Restored ingredients locked by tests | PASS |
| Allergen classification of changed recipes | PASS (hing → wheat; ghee → milk; sesame → sesame; cashew/almonds → tree nut; peanut butter → peanut) |
| Nutrition recalculated by engine | PASS; totals reported in `STAGE_D2_NUTRITION_EVIDENCE_AUDIT.md` |
| Instructions match ingredient lists | PASS for the recipes listed above |
| Imagery matches recipe | PASS — all 37 new images, including the replaced `choco-nut-energy-balls`, are present, visually inspected, manifest-registered and browser-rendered (see image register) |
| Existing recipes outside expansion untouched | PASS |
