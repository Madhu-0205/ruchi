# RUCHI — Stage C Approval Register

Status: **Stage C assessment complete; implementation blocked pending owner approval.**
Prepared: 2026-12-22. No application source files were changed during Stage C.

## 1. Baseline preserved

| Item | Recorded value |
|---|---|
| Branch | `main` |
| HEAD | `7432b34635655ce651e32c48f9f84ba2965be529` |
| Existing modified files | 19 (unchanged) |
| Existing untracked test files | `src/lib/food/__tests__/substitution-safety.test.ts`, `src/lib/household/__tests__/presence-sync.test.ts` |
| New untracked folder | `recipe-import/` (Stage A/B report + six Stage C documents) |
| Application source changes in Stage C | None |
| Commits / pushes / deploys / installs / env changes / migrations | None |

This is an approval package only. It does not add recipes, ingredients, images, schema fields, or recommendation rules.

## 2. Final recipe disposition (40 candidates)

Counts after this review:

- Candidates reviewed: **40**.
- Reused existing recipes: **2** (`palak-paneer` for #26, `masala-chaas` for #34).
- New recipes ready for implementation pending approval: **37** (all candidates other than #17, #26, #34; includes standalone Sabudana Khichdi #9).
- Held candidates: **1 candidate / 5 potential Kulfi recipes** (#17). No Kulfi flavour is publishable until flavour quantities and serving yield are defined.
- Implemented recipe count if all 37 are approved: **173 + 37 = 210**.
- Potential count if the five Kulfi flavours are later specified and approved as separate recipes: **210 + 5 = 215**.
- No source recipe has an explicit serving yield; all proposed yields are estimates requiring approval (see `STAGE_C_NUTRITION_AND_YIELD_REGISTER.md`).

| # | Candidate | Final disposition | Stable ID / action | Required correction or condition |
|---|---|---|---|---|
| 1 | Zero Oil One Pot Ragda Chaat | NEW — approve | `ragda-chaat` | Topping quantities and serving yield need approved estimates. |
| 2 | Whole Green Moong Dhokla | NEW — approve | `whole-green-moong-dhokla` | Fix fruit-salt identity; add `fruit-salt`; water/curry-leaf/hing/salt quantities need estimates. |
| 3 | High-Protein Paneer & Sprouts Sandwich | NEW — approve | `paneer-sprouts-sandwich` | Resolve “1 small onion & capsicum” ambiguity; hung curd/whole-wheat bread are optional additions. Do not tag high-protein before calculation. |
| 4 | Paneer Bhurji Rice & Cucumber Raita | NEW — approve | `paneer-bhurji-rice-raita` | Use `cooked-rice`; clarify grated cucumber amount. |
| 5 | Quick Homemade Kimchi | NEW — approve as condiment | `quick-homemade-kimchi` | Rename “Quick” to state 1–2 day fermentation; add safety steps; remove probiotic claim; `mealRole: "condiment"`. |
| 6 | No Maida, No Yeast, No Knead Bread | NEW — approve | `no-maida-no-yeast-bread` | Mixed-seed topping needs quantity estimate; jaggery optional. |
| 7 | Choco-Nut Energy Balls (No Added Sugar) | NEW — approve | `choco-nut-energy-balls` | Keep “No Added Sugar” only; state natural sugars; never call sugar-free or low-calorie. |
| 8 | Instant Amla Candy (No Sun Drying) | NEW — approve | `instant-amla-candy` | “Instant” means no sun-drying; still requires cooking. Batch yield and sweetener amount need approval. |
| 9 | Healthy Vrat (Fasting) Sabudana Khichdi & Peanut Curd | NEW — approve standalone | `vrat-sabudana-khichdi` | Remove “Peanut Curd” from title; no peanut-curd component exists. Approve raw sabudana/soak estimate. |
| 10 | High-Fiber Oats & Vegetable Chilla | NEW — approve | `high-fiber-oats-chilla` | Clarify vegetable quantity; high-fiber tag only after calculated fibre is available. |
| 11 | Malai Chole | NEW — approve | `malai-chole` | Whole-spice quantities need estimates; amla only optional colouring. |
| 12 | Amritsari Paneer Bhurji | NEW — approve | `amritsari-paneer-bhurji` | Cook besan-curd slurry continuously; salt quantity needs estimate. |
| 13 | Aloo Tikka Masala | NEW — approve | `aloo-tikka-masala` | Turmeric, salt, gravy water quantities need estimates. |
| 14 | 15-Minute Instant Sambhar Premix & Sambhar | NEW — approve as premix | `instant-sambhar-premix` | “15-minute” applies to sambhar from premix; premix needs roasting/cooling; soften 3-month storage claim; `mealRole: "premix"`. |
| 15 | One-Pot Masala Khichdi (Maharashtrian Style) | NEW — approve | `maharashtrian-masala-khichdi` | Use moong dal default, toor dal as substitution; goda masala required or garam masala fallback. |
| 16 | Layered Matar Kachori | NEW — approve | `layered-matar-kachori` | Oil missing from ingredient list; add approved estimate and deep-fry absorption note. |
| 17 | 5-Flavoured Roll Cut Kulfi | HOLD — split into 5 variants not publishable | `kulfi-saffron-pistachio`, `kulfi-rose`, `kulfi-mango`, `kulfi-paan`, `kulfi-chocolate` | Flavour quantities and serving yield unspecified; do not publish or assign nutrition until defined. |
| 18 | Shahi Tukda Rolls | NEW — approve | `shahi-tukda-rolls` | Use sugar + paneer (not condensed milk/khoya unless approved); dessert, not low-calorie. |
| 19 | Crispy Corn Chaat (Zero Deep-Fry Option) | NEW — approve | `crispy-corn-chaat` | Air-fryer maps to oven/pan fallback; equipment enum decision required. |
| 20 | Homemade Masala Peanuts | NEW — approve | `masala-peanuts` | Oil missing for deep-fry option; add estimate or remove deep-fry option; no “healthy” claim for deep-fried version. |
| 21 | Moong Dal Chilla (Stuffed with Paneer) | NEW — approve | `paneer-stuffed-moong-dal-chilla` | Soak time passive; stuffing vegetable quantities need estimates. |
| 22 | Poha Cutlets (Shallow-Fried / Air-Fried) | NEW — approve | `poha-cutlets` | Vegetable quantity ambiguous; air-fryer limitation; peanut powder preparation note. |
| 23 | Besan Toast | NEW — approve | `besan-toast` | Oil missing for greased tawa; add approved estimate. |
| 24 | Ragi & Vegetable Dosa | NEW — approve | `ragi-vegetable-dosa` | Water estimate needed; image must show finger-millet dosa. |
| 25 | Sprouted Kala Chana Chaat Bowl | NEW — approve | `sprouted-kala-chana-chaat` | Add sprouting safety and steaming step; kala chana not kabuli chana. |
| 26 | Palak Paneer (Healthy No-Cream Style) | REUSE — existing | `palak-paneer` | Equivalent no-cream curd-based recipe already exists; no duplicate. |
| 27 | Maharashtrian Bharli Vangi | NEW — approve | `bharli-vangi` | 6–8 brinjal range needs weight/count estimate; use dry coconut, not raw coconut. |
| 28 | Sprouted Matki Usal | NEW — approve | `sprouted-matki-usal` | Use sprouted moth beans, not dry moth beans; add sprouting safety. |
| 29 | Soya Chunk Pulao | NEW — approve | `soya-chunk-pulao` | Use rice + garam masala mappings; pressure-cook release cue required. |
| 30 | Dahi Tadka | NEW — approve as side | `dahi-tadka` | `mealRole: "side"`; add 30-second cooling step before curd. |
| 31 | Maharashtrian Thecha | NEW — approve as condiment | `maharashtrian-thecha` | `mealRole: "condiment"`; not a complete meal; blistering safety warning. |
| 32 | Raw Mango & Mint Chutney | NEW — approve as condiment | `raw-mango-mint-chutney` | `mealRole: "condiment"`; soften “up to a week” storage claim. |
| 33 | Roasted Flaxseed & Garlic Chutney | NEW — approve as condiment | `flaxseed-garlic-chutney` | `mealRole: "condiment"`; cool before grinding; airtight storage. |
| 34 | Masala Chaas | REUSE — existing | `masala-chaas` | Do not add probiotic/digestion claims; do not change existing recipe in this expansion. |
| 35 | Instant Poha Chivda (Oil-Free Roasted) | NEW — approve | `poha-chivda` | Rename to low-oil/roasted because 1 tsp oil is listed; “Instant” still requires roasting. |
| 36 | Air-Fried / Tawa Corn & Cheese Tikki | NEW — approve | `corn-cheese-tikki` | Use paneer default and clarify title; oil missing; air-fryer limitation. |
| 37 | Baked / Air-Fried Masala Makhana | NEW — approve | `masala-makhana` | Correct title/method to pan-roast or add baking/air-frying steps; makhana is fox nut, never “lotus seeds”. |
| 38 | 3-Ingredient Banana Oat Pancakes | NEW — approve | `banana-oat-pancakes` | Rename/qualify “3-Ingredient”; add missing oil estimate; oats may cross-contact wheat. |
| 39 | Healthy Dates & Dry Fruit Barfi (Zero Sugar) | NEW — approve | `dates-dry-fruit-barfi` | Remove “Zero Sugar”; use “No Added Sugar” or plain name; do not call low-calorie. |
| 40 | Instant Badam Milk | NEW — approve | `badam-milk` | Qualify “Instant” (20-minute almond soak); keep dairy milk and almond milk distinct. |

### 2.1 Kulfi (#17) evaluation

The existing schema can host five separate recipes, one per flavour, using the same fields as any other recipe. It cannot accurately host all five flavours in one recipe because the flavours are mutually exclusive and each has different ingredients and nutrition. Splitting is therefore the correct structural choice.

However, the source gives only the shared base (1 L milk, ½ cup sugar, 2 tbsp milk powder, ¼ tsp cardamom) and names five flavour additions with **no quantities**:

1. Saffron-Pistachio — saffron and pistachios.
2. Rose — rose syrup and dried rose petals.
3. Mango — mango pulp.
4. Paan — betel leaf and gulkand.
5. Chocolate — crushed Oreos or chocolate.

No flavour can be published with unspecified quantities, and no nutrition can be calculated without those quantities and a serving yield. The base can be divided into five equal portions from the source wording (“divide base into 5 parts”), but the flavour amounts and final yield remain unknown. **Recommendation: keep all five held; do not generate implementation data or images until quantities, serving basis, and yield are supplied or explicitly approved as estimates.** If approved later, each variant gets its own stable ID and image; the total potential count becomes 215.

### 2.2 Sabudana Khichdi (#9) decision

The title names “Peanut Curd”, but the supplied recipe has no peanut-curd ingredients or steps. Adding an invented peanut-curd component would fabricate a recipe. **Recommendation: approve standalone “Vrat Sabudana Khichdi”** using only the supplied khichdi ingredients. The source also gives “1 cup soaked sabudana” without dry quantity or soak time; this requires an approved estimate (proposal: ½ cup dry sabudana soaked 4–6 h, drained and fluffed; flagged estimated, not source-verified). If the owner wants the peanut-curd component, it must be supplied before import.

## 3. Safety and source corrections (approval required)

| # | Issue in supplied material | Evidence-supported correction | Approval consequence |
|---|---|---|---|
| 2 | Fruit salt/ENO was aliased to baking soda | Remove `eno` and `fruit salt` from `baking-soda`; add `fruit-salt` with aliases `fruit salt`, `eno`, `eno fruit salt`. They are different leavening systems. | Ingredient data + alias cleanup; existing recipes keep baking-soda by ID. |
| 5 | “Quick” kimchi has no fermentation safety steps | Rename to state 1–2 day fermentation; clean jar, keep solids submerged, ferment at room temperature, refrigerate after 1–2 days, discard mould/off-smell batches. Do not claim probiotic benefit. | Recipe name, steps, claims, role=`condiment`. |
| 7 | “No Added Sugar” could be misread as sugar-free | Keep “No Added Sugar” only if no sugar is added; disclose natural sugars from dates. Never say sugar-free or low-calorie. | Recipe name/description; optional sugar display. |
| 8 | “Instant” amla candy and high natural sugar | “Instant” means no sun-drying; still requires cooking. Do not call sugar-free. | Name/description and nutrition notice. |
| 9 | “Peanut Curd” component absent | Remove from title; approve standalone Sabudana Khichdi or hold until component is supplied. | Recipe name and ingredients. |
| 14 | “15-Minute Instant Sambhar Premix”; “store up to 3 months” | 15 minutes is sambhar from premix, not making premix. Premix requires roasting, complete cooling, grinding. Do not present 3-month shelf life as verified; use “store airtight in a cool, dry place; use within a reasonable period” or test shelf life. | Recipe name, steps, storage text, role=`premix`. |
| 16 | Oil used in step but absent from ingredient list | Add an approved oil estimate (proposal: 1 tbsp / 15 g for saute + greasing; flagged estimated) or hold recipe until supplied. | Ingredient list and nutrition; no silent oil. |
| 17 | Five flavours combined in one recipe | Hold and split into five separate variants after quantities/yield are defined. Do not combine mutually exclusive flavours in one nutrition total. | No recipe records until approved. |
| 20 | Deep-fry option has no oil quantity | Add approved oil estimate and note that absorption is uncertain; do not call deep-fried version healthy. Alternatively remove deep-fry option. | Ingredient list, method, name. |
| 23 | Greased tawa but oil absent | Add approved oil estimate (proposal: 1 tsp / 5 g; flagged estimated). | Ingredient list and nutrition. |
| 25 | Sprouting safety absent | Use clean water; drain and rinse 2–3 times daily; refrigerate; discard slimy/odorous sprouts; steam 5 minutes before eating. | Steps and food-safety copy. |
| 27 | Small-brinjal count range and coconut identity | Treat 6–8 small brinjals as an estimated weight range (existing small-brinjal piece evidence 21 g is not a count guarantee); use `dry-coconut`, not raw `coconut`. | Ingredient line, yield, nutrition uncertainty. |
| 28 | Sprouted matki vs dry moth beans | Use `sprouted-moth-beans`; add same sprouting safety and steaming steps as #25. | Ingredient line and steps. |
| 30 | Curd may split | Turn off heat, wait 30 seconds, then add curd; use `mealRole: "side"`. | Steps and role. |
| 32 | “Chutney refrigerated up to a week” | Soften to “refrigerate and use within a few days; discard if it smells or looks off” unless shelf-life testing is supplied. | Storage text; role=`condiment`. |
| 34 | “Probiotic” and “for digestion” claims | Do not add these claims; reuse existing `masala-chaas` unchanged. | No existing recipe edits. |
| 35 | “Oil-Free” includes 1 tsp oil | Rename to “Roasted Poha Chivda (Low-Oil)” or similar; do not claim oil-free. | Recipe name and description. |
| 36 | “Cheese” uses paneer or mozzarella; oil absent | Default to paneer and name it “Corn & Paneer/Cheese Tikki”; add approved oil estimate or remove oil-brushing instruction. | Name, ingredients, method. |
| 37 | “Baked/Air-Fried” instructions are pan-roast; makhana called lotus seeds | Rename to pan-roasted or add real baking/air-frying steps; use `makhana` / fox nut only; never alias “lotus seeds”. | Name, method, ingredient alias. |
| 38 | “3-Ingredient” lists five ingredients; oil missing | Rename/qualify to banana-oat pancakes; add approved greasing oil estimate (proposal: 1 tsp / 5 g); note oats may carry wheat cross-contact. | Name, ingredients, method, advisory note. |
| 39 | “Zero Sugar” barfi contains natural sugars | Remove zero-sugar claim; use “Dates & Dry Fruit Barfi” or “No Added Sugar”; do not call low-calorie. | Name and description. |
| 40 | “Instant” badam milk needs 20-min soak | State 20-minute soak in title/description; keep dairy milk and almond milk as distinct ingredients/allergens. | Name, steps, ingredient allergens. |
| All | High-protein claims from source headings | Tag only when calculated protein is available and ≥15 g per serving; never trust a section heading. | Recipe tags; search/Discover ranking. |
| All | Alternative ingredients change allergens/nutrition | Keep canonical default and explicit substitution rules; do not silently swap dairy/plant milk, wheat/other flour, peanut/seed butter or paneer/cheese. | Ingredients, substitutions, allergen mapping. |

## 4. Approval decision register

Every decision below is **blocked pending explicit owner approval**. Decision IDs are assigned here for tracking; the first ten correspond to the ten numbered decisions in `STAGE_AB_VALIDATION_REPORT.md` Section 9. Additional decisions discovered in Stage C follow them.

### D-01 — Canonical ingredient additions (original item 1)

- **Question:** Approve the 59 proposed canonical ingredient additions (53 required, 6 optional under this review), or drop/map some to existing ingredients?
- **Options:** (A) Approve all 59; (B) approve only 53 required and map optional items; (C) approve a reduced list.
- **Recommended:** (B) approve the 53 required records and treat the 6 optional records as owner-selectable: `hung-curd`, `whole-wheat-bread`, `walnuts`, `honey`, `almond-milk`, `dried-rose-petals`. If an optional record is declined, map or omit as documented in `STAGE_C_CANONICAL_INGREDIENT_REGISTER.md`.
- **Reasoning:** Required records preserve preparation state and avoid misleading nutrition/allergen merging. Optional records have safe existing fallbacks or are garnishes.
- **Files/systems affected:** `src/lib/data/ingredients.ts`, `src/lib/food/allergens.ts`, nutrition/cost calculations, search, pantry, grocery, image prompts.
- **Backward compatibility:** Additive only; existing 95 IDs and aliases unchanged except the approved baking-soda alias correction.
- **Risks:** Missing/incorrect allergen classification, duplicate aliases, nutrition gaps, assumed-pantry blocking.
- **Required tests:** Alias uniqueness/collision test; canonical resolution tests; allergen mapping tests; ingredient catalog schema validation; nutrition resolver tests for each new ingredient.
- **Blocked pending approval:** Yes.

### D-02 — Fix baking-soda aliases (original item 2)

- **Question:** Move `eno` and `fruit salt` from `baking-soda` to new `fruit-salt`?
- **Options:** (A) Move aliases and add `fruit-salt`; (B) leave aliases and add a disambiguation prompt; (C) remove aliases without adding `fruit-salt`.
- **Recommended:** (A).
- **Reasoning:** Fruit salt is a sodium-bicarbonate/citric-acid blend, not baking soda; existing recipe #2 requires it. Leaving the aliases misclassifies ENO and can break safety/allergen/measurement expectations.
- **Files/systems affected:** `ingredients.ts`, `allergens.ts`, `search.ts`, `parse.ts`, `canonical-food.ts`, AI vision alias matching, pantry/inventory.
- **Backward compatibility:** Existing recipes `appam` and `dhokla` reference `baking-soda` by ID and are unaffected. Existing pantry rows stored as `baking-soda` remain unchanged. Search for “eno”/“fruit salt” moves to `fruit-salt`; “dhokla” still finds dhokla by name, but “eno” alone will no longer surface the existing baking-soda dhokla.
- **Risks:** Alias lookup in `parse.ts` is first-ingredient-wins if duplicates remain; must remove from `baking-soda` in the same change. Vision may return “baking soda” for an ENO packet; prompt/test should require label reading.
- **Required tests:** `resolveCanonicalTerm("eno")` → `fruit-salt`; `resolveCanonicalTerm("fruit salt")` → `fruit-salt`; `baking soda` remains `baking-soda`; parse no longer maps ENO text to baking-soda; existing recipes unchanged.
- **Blocked pending approval:** Yes.

### D-03 — Reuse duplicate recipes (original item 3)

- **Question:** Approve reusing `palak-paneer` for #26 and `masala-chaas` for #34?
- **Options:** (A) Reuse stable IDs; (B) create new recipes; (C) reuse with variant note.
- **Recommended:** (A), with no edits to existing recipes in this expansion.
- **Reasoning:** Existing `palak-paneer` is already no-cream and curd-based; existing `masala-chaas` has the same base ingredients. Duplicates dilute search and create conflicting nutrition.
- **Files/systems affected:** Recipe catalog only (no new records for #26/#34).
- **Backward compatibility:** High; stable IDs, images, plans and pantry matching remain valid.
- **Risks:** Owner may expect new photography; reuse means existing image stays.
- **Required tests:** Recipe count excludes duplicates; IDs remain resolvable.
- **Blocked pending approval:** Yes.

### D-04 — Sabudana Khichdi #9 (original item 4)

- **Question:** Supply a peanut-curd component, or remove “Peanut Curd” from the title?
- **Options:** (A) Standalone Sabudana Khichdi; (B) hold until peanut-curd recipe is supplied; (C) invent a peanut-curd component (not recommended).
- **Recommended:** (A), with an approved estimate for dry sabudana quantity and soak time.
- **Reasoning:** No peanut-curd ingredients or steps exist; inventing them would fabricate a recipe. The khichdi itself is complete and common for fasting.
- **Files/systems affected:** New recipe `vrat-sabudana-khichdi`; ingredient `rock-salt`.
- **Backward compatibility:** New record only.
- **Risks:** Soak/raw quantity estimate affects yield and nutrition; must be flagged estimated.
- **Required tests:** Ingredient schema validation; cup→gram resolution or explicit unresolved; allergen check (peanut present; no dairy).
- **Blocked pending approval:** Yes.

### D-05 — Kulfi #17 variants (original item 5)

- **Question:** Split kulfi into separate flavour recipes, or add variant support?
- **Options:** (A) Split into five recipes when quantities/yield are supplied; (B) add schema variant support; (C) publish one combined recipe (not recommended).
- **Recommended:** (A), but keep all five on hold until flavour quantities and serving basis are defined.
- **Reasoning:** Existing schema can represent separate recipes; it cannot represent mutually exclusive flavours without misleading totals. Source lacks flavour quantities for all five.
- **Files/systems affected:** Future recipe records, images, nutrition; no variant schema change needed.
- **Backward compatibility:** No change to existing recipes; held variants add nothing now.
- **Risks:** Publishing estimates as facts; allergen errors (tree nuts, milk, soy in chocolate); nutrition misleading.
- **Required tests:** When unblocked, ingredient validation, allergen flags, per-variant nutrition availability, image review.
- **Blocked pending approval:** Yes. Currently blocked further by missing source data.

### D-06 — Serving/yield baseline (original item 6)

- **Question:** Approve 2-serving baseline estimates, or supply source yields; approve scaling for large-batch recipes?
- **Options:** (A) Generalize `servings` and add optional `yield` metadata; approve estimated yields per recipe; (B) keep fixed 2 servings and scale all source quantities to 2; (C) hold all recipes without source yields.
- **Recommended:** (A): generalize `servings` numeric, add optional `yield` (`amount`, `unit: servings|pieces|ml|g`, `label`), keep existing recipes at `servings: 2`, and flag every proposed yield as estimated. Change `servingFactor`/`resolveGrams`/step scaling to accept recipe baseline servings.
- **Reasoning:** Smallest approach that supports pieces, batches, drinks, condiments and premixes without breaking existing recipes. Hardcoding 2 cannot represent a batch or condiment honestly.
- **Files/systems affected:** `schemas.ts`, `types/index.ts`, `units.ts`, `nutrition.ts`, `grocery.ts`, meal detail/cooking mode/planner/thali/grocery screens, cookbook print, share/assistant context.
- **Backward compatibility:** High if `servings` defaults to 2 for existing records; scaling math must be checked against existing snapshots.
- **Risks:** Callers that assume 2; non-scalable cap rule tied to baseline; nutrition per-serving and grocery math divergence if any caller is missed.
- **Required tests:** Existing recipe quantities/nutrition unchanged at 2 servings; new recipe scaling at 1/2/3/4/6; piece/batch/ml/g yield display; grocery lines; step-text scaling.
- **Blocked pending approval:** Yes.

### D-07 — Meal-role/condiment exclusion (original item 7)

- **Question:** Approve a minimal meal-role/condiment exclusion for #5, #14, #31, #32, #33 (and side #30)?
- **Options:** (A) Add optional `mealRole` field and exclude `condiment`/`premix`/`side` from primary recommendations and meal planner; (B) hold these recipes out of `RECIPES`; (C) do nothing.
- **Recommended:** (A).
- **Reasoning:** Current `matchRecipes()` scores every recipe without a role filter; condiments and premixes could appear as complete meals. An optional field preserves all existing recipes.
- **Files/systems affected:** `types/index.ts`, `schemas.ts`, `match.ts`, `planner.ts`, `MealPlannerScreen.tsx`, `ThaliBuilderScreen.tsx`, `taxonomy.ts`/Discover descriptions if needed.
- **Backward compatibility:** High: missing `mealRole` treated as `complete`; existing recipes unchanged. Search and cookbook can still find condiments; only complete-meal recommendation/planning paths exclude them.
- **Risks:** Filtering inconsistency across planner/Thali; search may still show a condiment as a recipe (acceptable if clearly labeled).
- **Required tests:** Condiment/premix not in `recommend`, `nearRecipes`, `chooseForMe`, main planner slots; still resolvable by search/detail; allergy/diet gates unchanged.
- **Blocked pending approval:** Yes.

### D-08 — Source corrections and safety text (original item 8)

- **Question:** Approve Section 3 corrections and missing oil/safety estimates?
- **Options:** (A) Approve all corrections with flagged estimates; (B) approve only non-quantity corrections and hold recipes with missing quantities; (C) reject corrections.
- **Recommended:** (A), with estimates explicitly flagged and owner able to replace any estimate.
- **Reasoning:** Corrections remove unsupported health/storage claims, fix unsafe omissions, and keep recipe data honest.
- **Files/systems affected:** Recipe names/descriptions/steps/tags; ingredient lists; image specs; allergen mapping.
- **Backward compatibility:** New recipes only; existing recipes unaffected.
- **Risks:** Recipe names differ from supplied headings; owner may disagree with estimates; storage claims need conservative wording.
- **Required tests:** Schema validation; claim strings absent; steps include safety cues; oil lines present where needed; high-protein/probiotic/sugar-free claims absent unless supported.
- **Blocked pending approval:** Yes.

### D-09 — Nutrition source policy (original item 9)

- **Question:** Approve USDA FDC as primary for new ingredients; IFCT 2017 only after permission/attribution; mark unsourced items unavailable?
- **Options:** (A) USDA FDC public-domain primary, IFCT only with written permission/attribution, labels for composites, unsourced unavailable; (B) use IFCT without permission; (C) allow estimated values without source.
- **Recommended:** (A).
- **Reasoning:** USDA FDC is public domain/CC0 1.0 and permits reuse with requested attribution. IFCT 2017 is copyrighted by ICMR-NIN; electronic storage/product use needs prior written permission. Unsourced values must stay unavailable.
- **Files/systems affected:** Ingredient nutrition fields, recipe nutrition availability, nutrition evidence docs/tests, UI partial-data notices.
- **Backward compatibility:** Existing values remain; new ingredients only get sourced values. Do not overwrite existing catalog values without separate audit.
- **Risks:** Missing FDC record for Indian-specific foods; composite labels vary by brand; IFCT delay leaves gaps; partial recipe nutrition.
- **Required tests:** Source metadata recorded per value; unknown/unavailable stays unavailable; no fallback zero used for ranking; recipe availability tests.
- **Blocked pending approval:** Yes.

### D-10 — Image plan (original item 10)

- **Question:** Approve generating 42 original editorial images (37 ready + 5 held), no stock scraping, WebP 1184×880, provenance recorded?
- **Options:** (A) Generate the 37 ready now after recipe approval; hold 5 Kulfi images until variant quantities approved; (B) generate all 42 including held Kulfi; (C) use stock/other images.
- **Recommended:** (A).
- **Reasoning:** Matches existing 173-image 1184×880 WebP editorial collection; generated images remain illustrative, not evidence of cooking. Held Kulfi variants lack enough data to prompt accurately.
- **Files/systems affected:** `public/food/*.webp`, `image-manifest.ts`, `food-images.ts`, `generate_image` outputs, verification/provenance fields.
- **Backward compatibility:** Additive; existing 173 images untouched.
- **Risks:** Visual inaccuracies, wrong substitutes, misleading provenance; must label illustrative; do not claim assets exist before creation.
- **Required tests:** File exists and decodes as WebP 1184×880; manifest entry present; provenance string present; human/description review; no broken references.
- **Blocked pending approval:** Yes.

### Additional decisions discovered in Stage C

| ID | Decision and recommended option | Affected systems | Compatibility / risks | Tests | Blocked? |
|---|---|---|---|---|---|
| D-11 | Kulfi data unblocking: hold all five variants until flavour quantities, serving basis and yield are supplied or approved as estimates. Do not publish or tag them high-protein/low-calorie. | Recipe data, images, nutrition | No existing change; risk of fabricated values if guessed | Data validation after unblocking; image review | Yes |
| D-12 | Sabudana Khichdi #9: approve standalone recipe and estimate ½ cup dry sabudana soaked 4–6 h → 1 cup soaked; or supply exact raw quantity/soak time. | `vrat-sabudana-khichdi`, cup conversion, nutrition | New record only; soak estimate affects nutrition/yield | Cup→gram resolver test; yield test | Yes |
| D-13 | Ingredient status split: 53 required + 6 optional (`hung-curd`, `whole-wheat-bread`, `walnuts`, `honey`, `almond-milk`, `dried-rose-petals`). Owner may drop optionals and use documented fallbacks. | Ingredients, recipes, allergens | Additive; declining optionals requires fallback mapping or omission | Catalog validation; fallback recipe tests | Yes |
| D-14 | Kitchen assumption policy: decide whether new basic spices/condiments enter `ASSUMED_PANTRY`. Recommended: keep `ASSUMED_PANTRY` unchanged for this import except items explicitly approved; show missing spices honestly. | `ingredients.ts`, recommendations, grocery | Existing matching unchanged; new recipes may require more shopping | Can-cook-now tests for new recipes | Yes |
| D-15 | Composite allergen policy: fail closed for `hing` (wheat carrier), `goda-masala` (possible sesame/mustard/coconut), `chocolate` (possible milk/soy/tree nut), `baking-powder` (check starch) until label verified. | `allergens.ts`, recipe gates, UI | Stronger safety; may hide recipes from allergic users | Allergen exclusion tests; composite label fixtures | Yes |
| D-16 | Measurement evidence: add sourced densities/piece masses only where documented; keep `cup` capacity explicit and unresolved where no evidence exists. Recommended: do not add a universal cup/tablespoon gram default. | `measurement-resolver.ts`, `ingredients.ts`, nutrition | Existing unresolved lines stay unresolved; some new recipes will show partial nutrition | Resolver tests: cup unresolved without capacity; known density resolves; estimated marked estimated | Yes |
| D-17 | Nutrition provenance schema: store source name/reference/version, food state, basis and confidence for each new ingredient. Recommended: implement evidence metadata in a dedicated data file or optional fields, not a parallel engine. | Ingredient data, nutrition tests/docs | Additive; existing legacy values remain unaudited | Provenance validation tests | Yes |
| D-18 | Optional nutrients: total sugars, saturated fat and sodium are not in the current `Ingredient`/`Nutrition` schema. Recommended: keep them out of app schema for this import; record availability in the Stage C register only, and add later if owner approves. | Types, nutrition engine, UI | No UI change; no fabricated extra nutrients | Typecheck; nutrition tests unchanged | Yes |
| D-19 | Equipment enum: `air_fryer` is not in `Equipment`. Recommended: map air-fryer recipes to existing `oven`/`pan` methods with explicit text fallback; do not expand enum in this import. | Recipe schema/data, steps | Existing equipment filters unchanged | Schema validation; recipe method tests | Yes |
| D-20 | High-protein tagging: tag only when calculated protein is available and ≥15 g per serving; never trust source heading; recalibrate tag after nutrition import. | Recipe tags, search, Discover, cards | Existing tags unchanged; do not pre-tag new recipes | Protein availability tests; tag threshold audit | Yes |
| D-21 | Search copy for baking-soda correction: accept that search for `eno`/`fruit salt` moves to `fruit-salt`; do not add a global alias back to baking soda. Optionally add a recipe alias/test note for existing dhokla. | `search.ts`, recipe aliases | Search results intentionally change; name search still finds dhokla | Search query tests for eno/fruit salt/dhokla | Yes |
| D-22 | Calorie-conscious recommendations: no calorie filter exists today. Recommended: do not add one in this import; only display calculated kcal with availability, and never give low-calorie labels to desserts/snacks without evidence. | Search, Discover, cards | Existing behavior preserved | Availability display tests | Yes |
| D-23 | Image provenance and review: record AI-generated editorial provenance for all new images; verify dimensions/format and review visible ingredients/substitutes before `verified`. | `image-manifest.ts`, assets | Additive; unverified images must not claim verified | Asset decode/dimension/format test; manifest completeness | Yes |
| D-24 | Existing recipe edits: keep existing 173 recipes, pantry data, allergy settings and unrelated screens unchanged; no M0.3.1/M1/roadmap work. | Whole repo | Protects baseline | `git diff --name-only` review; no unrelated tests required | Yes |

## 5. Approval checklist

- [ ] D-01 ingredient additions approved (or optional records declined/mapped).
- [ ] D-02 baking-soda alias correction approved.
- [ ] D-03 duplicate reuse approved.
- [ ] D-04 #9 standalone Sabudana Khichdi and soak estimate approved or held.
- [ ] D-05 #17 Kulfi split/hold decision approved; flavour quantities supplied if proceeding.
- [ ] D-06 serving/yield schema approach and 40 estimated yields approved.
- [ ] D-07 meal-role/condiment exclusion approved.
- [ ] D-08 source corrections and missing-oil/safety estimates approved.
- [ ] D-09 nutrition source policy approved.
- [ ] D-10 image plan approved.
- [ ] D-11 to D-24 additional decisions reviewed and explicitly approved or declined.

Stage C stops here. Implementation must not begin until the project owner gives explicit approval in a later instruction.

