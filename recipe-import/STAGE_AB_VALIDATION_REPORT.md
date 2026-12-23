# RUCHI — Recipe Catalog Expansion: Stage A + Stage B Validation Report

Date: 2026-12-22
Branch: `main`
HEAD: `7432b34`
Scope: Stage A (inspect/validate 40 candidates) and Stage B (duplicates, missing ingredients, source corrections, nutrition gaps, image needs).

No application source files, existing recipes, configurations, or dependencies were changed.

---

## 1. Baseline checked

- Existing recipes: **173** (173 unique IDs).
- Existing canonical ingredients: **95** (95 unique IDs).
- Existing image manifest entries: **173**.
- Existing image files: **175** WebP files in `public/food/` (173 recipe images + `chapati.webp` + `andhra-thali.webp`).
- Existing modified files: 19.
- Existing untracked test files: 2.
- All existing uncommitted changes preserved.

### Existing image verification

| Check | Result |
|---|---|
| Manifest entries with files | 173 / 173 |
| Missing or unreadable files | 0 |
| WebP format | All 173 recipe images decode as WebP |
| Dimensions | 1184 × 880 for the checked images |
| Smallest / largest | 84 KB / 92 KB (sample check of smallest/largest files) |
| Provenance | 173 / 173 say: “AI-generated editorial photograph created for RUCHI. Not evidence that the recipe was physically cooked.” |
| Verification field | 173 / 173 set to `verified` |
| Manifest entries without a recipe | 0 |
| Recipes without a manifest entry | 0 |

These are real, non-placeholder image files. I did not visually review all 173 individually. A contact-sheet sample (`review/photo-batches4/batch-01.jpg`) showed real editorial food photographs, not blank or placeholder images.

---

## 2. Recipe candidate dispositions (40 reviewed)

Counts:

- Candidates reviewed: **40**
- Existing recipes reused: **2** (`palak-paneer`, `masala-chaas`)
- New recipes proposed: **38**
- New recipes ready to import pending owner approval of estimates/additions: **36**
- Recipes awaiting clarification: **2** (#9 Sabudana Khichdi & Peanut Curd; #17 5-Flavoured Roll Cut Kulfi)
- No supplied recipe has an explicit serving yield. All 40 need documented serving-yield estimates or owner confirmation.

### Key duplicate / variation findings

| Candidate | Existing recipe | Decision |
|---|---|---|
| #26 Palak Paneer (Healthy No-Cream Style) | `palak-paneer` already uses curd and no cream | Reuse existing stable ID; do not create duplicate |
| #34 Masala Chaas (Spiced Probiotic Buttermilk) | `masala-chaas` has same base (curd, water, cumin, mint, coriander, salt) | Reuse existing stable ID; do not create duplicate |
| #21 Moong Dal Chilla (Stuffed with Paneer) | `moong-dal-chilla` (plain) and `besan-paneer-chilla` (stuffed) | Meaningful variation: new recipe |
| #11 Malai Chole | `chole-masala`, `chana-masala-quick` | Meaningful richer variation: new recipe |
| #12 Amritsari Paneer Bhurji | `paneer-bhurji` | Meaningful variation with besan-curd slurry: new recipe |
| #13 Aloo Tikka Masala | `aloo-tikki`, `dum-aloo`, `aloo-curry` | Meaningful variation: new recipe |
| #15 One-Pot Masala Khichdi | `moong-khichdi` | Meaningful vegetable/goda-masala variation: new recipe |
| #19 Crispy Corn Chaat | `masala-corn` | Meaningful crispy variation: new recipe |
| #20 Masala Peanuts | `peanut-chaat` | Meaningful roasted/coated variation: new recipe |
| #30 Dahi Tadka | `kadhi-pakora` (has besan and pakoras) | Distinct dish: new recipe |

### Per-recipe validation register

Legend: **NEW** = new recipe; **REUSE** = existing recipe; **HOLD** = awaiting clarification. “Missing” lists canonical ingredients not in the current 95. “Est.” means a proposed estimate needing owner approval.

| # | Candidate | Disposition | Duplicate / variation | Missing canonical ingredients / mapping | Source corrections, safety, and time notes | Serving / nutrition gaps |
|---|---|---|---|---|---|---|
| 1 | Zero Oil One Pot Ragda Chaat | NEW | New | `dried-white-peas` | No oil used. Pressure cook 4–5 whistles. Toppings have no quantities. Soaking overnight is passive; not an instant meal. | Serving yield not stated. Topping quantities need documented estimates. Cup measure for peas needs gram conversion. |
| 2 | Whole Green Moong Dhokla | NEW | New (existing `dhokla` is besan) | `whole-green-moong`, `sesame-seeds`, `hing`, `fruit-salt` | **Correction:** fruit salt/ENO is not baking soda; current `baking-soda` aliases wrongly include `eno` and `fruit salt`. Soak 4–5 h is passive. Water quantity for batter is missing. | Serving yield not stated. Cup moong conversion needed. Curry leaves, hing, salt quantities missing. |
| 3 | High-Protein Paneer & Sprouts Sandwich | NEW | Variation of existing paneer toast/sandwiches | `moong-sprouts`; optional `hung-curd` | “1 small onion & capsicum” is ambiguous (one each or total). Whole-wheat bread differs from generic `bread`; optional addition `whole-wheat-bread` proposed. | Serving yield not stated. Bread slice mass exists (28 g). Hung curd vs curd affects nutrition. |
| 4 | Paneer Bhurji Rice & Cucumber Raita | NEW | New combination; uses `paneer-bhurji`, `paneer-rice` ideas | `cooked-rice` (distinct from raw `rice`) | Pav bhaji masala has source-allowed garam masala alternative; use `garam-masala`. “½ grated cucumber” is ambiguous. Cooked rice must not be costed as raw rice. | Serving yield not stated. 1.5 cups cooked rice conversion needed. |
| 5 | Quick Homemade Kimchi | NEW | New | `napa-cabbage`, `gochugaru`, `rock-salt` | **Correction/ safety:** “Quick” is misleading: salting 1–2 h plus ferment 1–2 days. Add fermentation safety: clean jar, keep vegetables submerged, keep at room temperature, refrigerate after 1–2 days, discard if mould/off smell. Soy sauce carries soy + wheat. “Probiotic” claim needs caution. Condiment, not a complete meal. | Serving yield not stated. Cabbage piece mass needed. Fermentation time is passive. |
| 6 | No Maida, No Yeast, No Knead Bread | NEW | New | `baking-powder`, `flaxseeds`, `sesame-seeds`, `sunflower-seeds`; optional `jaggery` | Claim checks pass: no maida, no yeast, no knead. Mixed seeds topping has no quantities. Oven and kadhai options need done-cues. | Serving yield not stated. 2 cups atta conversion needed. Jaggery alternative needs distinct record. |
| 7 | Choco-Nut Energy Balls (No Added Sugar) | NEW | New | `dates`, `almonds`, `walnuts`, `cocoa-powder`, `peanut-butter` | “No Added Sugar” is accurate (no added sugar), but dates contain natural sugars; do not describe as sugar-free or low-calorie. Peanut and tree-nut allergens. | Serving yield (number of balls) not stated. Cup measures for dates/nuts need gram conversions. |
| 8 | Instant Amla Candy (No Sun Drying) | NEW | New | `amla`, `black-salt`, `dry-ginger-powder`; optional `jaggery` | “Instant” is relative to no sun-drying; still needs steaming and cooking. High natural sugar from jaggery/sugar. Do not call sugar-free. | Serving yield not stated. 500 g amla + 1.5 cups sweetener is a batch; scaling to 2 servings needs owner approval. |
| 9 | Healthy Vrat (Fasting) Sabudana Khichdi & Peanut Curd | HOLD | New base recipe; title incomplete | `rock-salt` | **Blocked:** title names “Peanut Curd” but there are no peanut-curd ingredients or instructions. Sabudana soak time and raw quantity are not stated. Do not invent peanut curd. | Awaiting clarification: remove “Peanut Curd” from title or supply full peanut-curd component. Serving yield not stated. |
| 10 | High-Fiber Oats & Vegetable Chilla | NEW | New (existing `oat-omelette` has egg) | `ajwain` | “½ cup finely chopped onion, tomato, capsicum, grated carrot” is ambiguous (each or total). High-fiber claim must be checked against calculated fiber. | Serving yield not stated. Oats cup conversion needed. |
| 11 | Malai Chole | NEW | Meaningful variation of `chole-masala` | `bay-leaf`, `cardamom`; `amla` optional for colour | Teabag or amla for colour is optional; tea already exists. Whole-spice quantities are unspecified. Rich/creamy claim matches ingredients. | Serving yield not stated. Cup chickpeas conversion needed. |
| 12 | Amritsari Paneer Bhurji | NEW | Meaningful variation of `paneer-bhurji` | None (Kashmiri chilli maps to `chili-powder`; fresh cream optional exists) | Curd-besan slurry must be cooked continuously to avoid splitting. Kashmiri chilli powder vs generic chilli powder is a documented mapping. | Serving yield not stated. Salt unspecified. |
| 13 | Aloo Tikka Masala | NEW | Meaningful variation of `aloo-tikki`/`dum-aloo` | None | Turmeric, salt, and gravy water quantities are unspecified. Parboil and pan-fry; cook until tender. | Serving yield not stated. Baby potatoes mapped by weight to `potato`. |
| 14 | 15-Minute Instant Sambhar Premix & Sambhar | NEW | New premix; existing `sambar` is ready dish | `chana-dal`, `coriander-seeds`, `fenugreek-seeds`, `dry-red-chilli`, `tamarind-powder`, `hing` | **Correction:** 15 minutes refers to sambhar from premix, not making the premix. Premix needs roasting, cooling, grinding. “Store up to 3 months” needs evidence or softer wording. Must cool completely before grinding. Premix is a condiment, not a complete meal. | Premix yield and sambhar servings not stated. Dry red chilli count needs piece mass or gram conversion. |
| 15 | One-Pot Masala Khichdi (Maharashtrian Style) | NEW | Meaningful variation of `moong-khichdi` | `goda-masala` (or use existing `garam-masala`) | Moong/toor dal is an alternative; choose moong dal default and add toor dal substitution. 3 whistles; rest 5 min is passive. | Serving yield not stated. Cup rice/dal/peas conversions needed. |
| 16 | Layered Matar Kachori | NEW | New | `fennel-seeds`, `amchur`, `ginger-chilli-paste` | **Oil quantity missing:** step says sauté in a little oil but oil is not in ingredient list. Flour choice (atta/maida) is an alternative. Deep-frying needs temperature cue and oil-absorption uncertainty note. | Serving yield not stated. 1.5 cups flour conversion needed. Deep-fry oil absorption must be documented as uncertain. |
| 17 | 5-Flavoured Roll Cut Kulfi | HOLD | New; 5 mutually exclusive flavour variants | `milk-powder`, `cardamom`, `saffron`, `pistachios`, `rose-syrup`, `dried-rose-petals`, `mango-pulp`, `betel-leaf`, `gulkand`, `chocolate` | **Architecture blocker:** current schema has no mutually exclusive flavour groups or per-variant nutrition. Do not combine all five flavours into one recipe. Freezing 8 h is passive. Dessert; not low-calorie/sugar-free. | Serving yield not stated; 1 L milk is a large batch. Needs owner decision: split into variants or add variant support. |
| 18 | Shahi Tukda Rolls | NEW | New | `almonds`, `pistachios`, `cardamom`, `saffron` | Condensed milk/sugar and khoya/paneer are source-allowed alternatives; choose sugar + paneer to avoid adding condensed milk and khoya. Dessert; not low-calorie. Bread slices + ghee. | Serving yield not stated. Cups for milk conversion needed. |
| 19 | Crispy Corn Chaat (Zero Deep-Fry Option) | NEW | Meaningful variation of `masala-corn` | None; `air_fryer` equipment not in schema | Title is accurate as “option”; shallow-fry is also allowed. Air-fryer maps to oven/pan fallback; equipment enum limitation. | Serving yield not stated. 1.5 cups sweet corn conversion needed. |
| 20 | Homemade Masala Peanuts (Chakna / Healthy Evening Crunch) | NEW | Meaningful variation of `peanut-chaat` | None; `air_fryer` equipment not in schema | **Oil missing for deep-fry option** (only air-fry/pan-roast/deep-fry text). “Healthy” claim needs support; deep-fried version is not low-fat. Peanut allergen. | Serving yield not stated. Cup peanuts conversion needed. |
| 21 | Moong Dal Chilla (Stuffed with Paneer) | NEW | Meaningful variation of `moong-dal-chilla` (plain) | None | Soak 3–4 h is passive. Stuffing onion/tomato/coriander quantities are unspecified. | Serving yield not stated. 1 cup moong dal conversion needed. |
| 22 | Poha Cutlets (Shallow-Fried / Air-Fried) | NEW | New | `amchur`, `ginger-chilli-paste` | Air-fryer equipment enum limitation. Vegetable quantity ambiguous. Peanut powder uses peanut; roasted/ground preparation note. | Serving yield not stated. Cup poha conversion needed. |
| 23 | Besan Toast (Eggless French Toast / Savoury Omelette Toast) | NEW | New | `ajwain` | **Oil missing:** instruction says greased tawa but oil is not listed. Eggless claim is accurate (besan batter). | Serving yield not stated. ½ cup besan conversion needed. |
| 24 | Ragi (Finger Millet) & Vegetable Dosa | NEW | New | `ragi-flour` | Water is approximate (`~2 cups`/enough); needs documented estimate. Ragi dosa image must show finger-millet dosa. | Serving yield not stated. 1 cup ragi flour conversion needed. |
| 25 | Sprouted Kala Chana Chaat Bowl | NEW | New | `sprouted-black-chickpeas`, `black-salt` | **Sprouting safety missing:** use clean water, rinse/drain 2–3 times daily, refrigerate, discard slimy/odorous sprouts, steam 5 min before eating. Black chickpeas are not kabuli chana. | Serving yield not stated. 1.5 cups sprouts conversion needed. |
| 26 | Palak Paneer (Healthy No-Cream Style) | REUSE | Equivalent to existing `palak-paneer` (already no cream, uses curd) | None | Preserve existing stable ID; do not add duplicate. Existing recipe has spinach 250 g, paneer 200 g, curd optional. | No new nutrition calculation; existing image reused. |
| 27 | Maharashtrian Bharli Vangi (Stuffed Baby Brinjal) | NEW | New | `sesame-seeds`, `goda-masala`, `jaggery`, `dry-coconut` | 6–8 small brinjals is a range; existing small-brinjal measurement evidence 21 g exists but count is still unspecified. Cook until tender. Peanut + sesame + mustard allergens. Image must show stuffed baby brinjals. | Serving yield not stated. Brinjal count/weight needs documented estimate. Dry coconut must not use raw `coconut`. |
| 28 | Sprouted Matki Usal | NEW | New | `sprouted-moth-beans`, `hing`, `goda-masala` | Dry `moth-beans` must not be used for sprouted matki because nutrition basis differs. Kala masala alternative not added; use goda masala default. Sprouting safety note needed. | Serving yield not stated. 1.5 cups sprouts conversion needed. |
| 29 | Soya Chunk Pulao (High-Protein One-Pot Meal) | NEW | New | `bay-leaf`, `cloves` | Basmati maps to `rice`; biryani/garam masala maps to `garam-masala`. Pressure cook 1–2 whistles; natural release. | Serving yield not stated. 1 cup soya chunks and 1 cup rice conversions needed. |
| 30 | Dahi Tadka (5-Minute Cooling Comfort Curry) | NEW | Distinct from `kadhi-pakora` | `dry-red-chilli`, `hing` | Turn off heat before adding curd; wait 30 s to avoid splitting. 5-minute claim is plausible. | Serving yield not stated. 1.5 cups curd conversion needed. |
| 31 | Maharashtrian Thecha (Spicy Garlic-Chilli Peanut Condiment) | NEW | New condiment | None | Condiment, not a complete meal. Blistering chillies needs ventilation and hand/eye safety. | Serving yield not stated. 10–12 chillies and 12–15 garlic cloves convert via existing piece masses. |
| 32 | Raw Mango & Mint Chutney (Kairi Pudina Chutney) | NEW | New condiment | `raw-mango`, `black-salt`; `jaggery` optional | **Storage claim needs review:** “refrigerated up to a week” should be softened/tested for food safety. Condiment, not a complete meal. | Serving yield not stated. ½ cup raw mango conversion needed. |
| 33 | Roasted Flaxseed & Garlic Chutney (Dry Powder) | NEW | New condiment | `flaxseeds`, `sesame-seeds` | Condiment/dry powder, not a complete meal. Cool completely before blending; store airtight; no storage duration stated. | Serving yield not stated. ½ cup flaxseed and 1 tbsp sesame conversions needed. |
| 34 | Masala Chaas (Spiced Probiotic Buttermilk) | REUSE | Equivalent to existing `masala-chaas` | `black-salt`, `hing` if existing recipe is expanded | **Claim correction:** do not add “probiotic” or “for digestion” claims without evidence. Preserve existing stable ID; do not add duplicate. | No new recipe; existing image reused. If adding hing/ginger, those additions affect existing recipe, so keep changes out of this expansion unless approved. |
| 35 | Instant Poha Chivda (Oil-Free Roasted) | NEW | New snack | `roasted-chana-dal`, `raisins`, `dry-coconut`, `amchur` | **Correction:** title says “Oil-Free” but ingredient list includes 1 tsp oil. Rename to “Instant Poha Chivda (Low-Oil Roasted)” or “Roasted Poha Chivda”. “Instant” still requires roasting. Peanut + mustard allergens. | Serving yield not stated. 2 cups thin poha conversion needed. |
| 36 | Air-Fried / Tawa Corn & Cheese Tikki | NEW | New | `oregano`, `chilli-flakes`; `air_fryer` equipment not in schema | **Oil missing** in ingredient list (instruction says brush with oil). Paneer vs mozzarella is an alternative; choose paneer default so title should be clarified (“Corn & Paneer/Cheese Tikki”). Oats flour option maps to besan. Air-fryer enum limitation. | Serving yield not stated. 1 cup corn conversion needed. |
| 37 | Baked / Air-Fried Masala Makhana (Fox Nuts) | NEW | New snack | `makhana`, `black-salt` | **Title/method mismatch:** instructions say dry-roast in a pan, not bake/air-fry. Rename or add baking/air-frying steps. **Identity correction:** makhana is fox nut (Euryale ferox), not true lotus seed (Nelumbo nucifera). Never alias `lotus seeds` to makhana. Ghee default; olive-oil alternative not added. | Serving yield not stated. 2 cups makhana conversion needed. |
| 38 | 3-Ingredient Banana Oat Pancakes | NEW | New | `baking-powder`; optional `almond-milk` | **Correction:** “3-Ingredient” is inaccurate because recipe lists cinnamon and optional baking powder, plus fruit/honey topping. Rename or qualify. Greasing oil not listed. Oats may have wheat cross-contact. | Serving yield not stated. ½ cup oats and ½ cup milk conversions needed. |
| 39 | Healthy Dates & Dry Fruit Barfi (Zero Sugar) | NEW | New dessert/snack | `dates`, `almonds`, `pistachios`, `pumpkin-seeds`, `sunflower-seeds`, `cardamom` | **Correction:** “Zero Sugar” is false because dates and dry fruits contain natural sugars. Rename to “Dates & Dry Fruit Barfi” or “No Added Sugar”. “Healthy” claim needs nutrient support; do not call sugar-free/low-calorie. Tree-nut + dairy allergens. | Serving yield not stated; 1.5 cups dates + 1 cup nuts is a batch. Cup conversions needed. |
| 40 | Instant Badam Milk (Warm or Chilled) | NEW | New drink | `almonds`, `saffron`, `cardamom`, `jaggery`, `honey`, `almond-milk` | **Correction:** “Instant” is questionable because almonds soak 20 min and are peeled/blended. Rename or state 20-min soak. Dairy milk and almond milk must remain distinct. Tree-nut + dairy allergens. | Serving yield not stated. 2 cups milk conversion; almond count to grams needed. |

---

## 3. Source inconsistency and correction register

| # | Issue | Proposed correction |
|---|---|---|
| 2 | Fruit salt (ENO) mapped to baking soda | Add separate `fruit-salt`; remove `eno` and `fruit salt` from `baking-soda` aliases. |
| 5 | “Quick” kimchi; no fermentation safety | Rename or state 1–2 day ferment. Add food-safety steps, submerged vegetables, refrigeration, and discard-if-mould rule. Remove/soften probiotic claim. |
| 7 | “No Added Sugar” energy balls | Keep “No Added Sugar” only if no sugar added; state dates contain natural sugars. Never call sugar-free/low-calorie. |
| 9 | Sabudana Khichdi & Peanut Curd has no peanut curd | Hold until owner supplies peanut-curd ingredients/steps or approves removing “Peanut Curd” from the name. |
| 14 | “15-Minute Instant Sambhar Premix”; “store 3 months” | Clarify 15 minutes is sambhar from premix, not premix making. Soften or substantiate 3-month storage. Add cool-before-grinding safety. |
| 16 | Oil used in step but missing from ingredients | Add documented oil quantity or mark recipe as needing clarification before import. |
| 17 | 5 flavours in one recipe | Hold. Split into variants or approve variant representation. Do not combine mutually exclusive flavours. |
| 20 | Deep-fry option without oil quantity | Add oil quantity/estimate or remove deep-fry option. Do not call deep-fried version healthy. |
| 23 | Greased tawa but oil missing | Add documented oil quantity/estimate. |
| 26 | “Healthy No-Cream” duplicates existing no-cream palak paneer | Reuse `palak-paneer`; no duplicate recipe. |
| 32 | Chutney refrigerated up to a week | Soften storage claim to safe practice or test; do not present as verified shelf life. |
| 34 | “Probiotic” + “for digestion” claims | Do not add unsupported claims; reuse existing `masala-chaas`. |
| 35 | “Oil-Free” contains 1 tsp oil | Rename to low-oil/roasted. |
| 36 | “Cheese” uses paneer or mozzarella; oil missing | Clarify name/variant; add oil estimate. |
| 37 | “Baked/Air-Fried” instructions are pan-roast; makhana called lotus seeds | Correct method/title and identity. Makhana ≠ true lotus seeds. |
| 38 | “3-Ingredient” lists 5 ingredients | Rename/qualify; add missing oil estimate. |
| 39 | “Zero Sugar” barfi contains dates/dry fruit sugars | Rename to no-added-sugar or remove sugar claim; remove zero-sugar claim. |
| 40 | “Instant” requires 20-min almond soak | Qualify “Instant” or rename; state soak time. |

---

## 4. Proposed canonical ingredient additions

These are **proposals only**. No catalog file was changed.

### 4.1 Required additions (57)

| ID | Name | Aliases | Category | Allergen class | Nutrition source plan | Measurement evidence needed |
|---|---|---|---|---|---|---|
| `dried-white-peas` | Dried white peas (safed vatana) | safed vatana, white peas, dry white peas, vatana | protein | none | USDA FDC / IFCT 2017; raw dried pulse | cup → g evidence |
| `whole-green-moong` | Whole green moong | whole moong, sabut moong, whole green gram, green gram whole | protein | none | USDA FDC / IFCT 2017; raw whole pulse | cup → g evidence |
| `moong-sprouts` | Moong sprouts | sprouted moong, moong sprouts, green gram sprouts | protein | none | USDA FDC (raw sprouts) / IFCT; note cooking state | cup → g evidence |
| `sprouted-black-chickpeas` | Sprouted black chickpeas | kala chana sprouts, sprouted kala chana, black chana sprouts | protein | none | IFCT / USDA; sprouted state | cup → g evidence |
| `sprouted-moth-beans` | Sprouted moth beans (matki) | sprouted matki, matki sprouts, sprouted moth beans | protein | none | IFCT / USDA; sprouted state | cup → g evidence |
| `chana-dal` | Chana dal (split Bengal gram) | chana dal, split bengal gram, senaga pappu, kadalai paruppu | protein | none | USDA FDC / IFCT; raw split pulse | cup/tbsp → g evidence |
| `roasted-chana-dal` | Roasted chana dal (dalia) | roasted chana dal, dalia, roasted gram, puthana | protein | none | USDA FDC / IFCT; roasted state | cup/tbsp → g evidence |
| `cooked-rice` | Cooked rice | cooked rice, boiled rice, steamed rice | grain | none | USDA FDC cooked white rice; not raw rice | cup → g evidence |
| `ragi-flour` | Ragi flour (finger millet) | ragi flour, finger millet flour, nachni flour | grain | none | IFCT 2017 / USDA; flour | cup → g evidence |
| `sesame-seeds` | Sesame seeds | sesame, til, tahini seed, ellu | pantry | sesame | USDA FDC; whole seed | tbsp/cup → g evidence |
| `flaxseeds` | Flaxseeds | flaxseed, alsi, linseed | pantry | none | USDA FDC; whole seed | tbsp/cup → g evidence |
| `pumpkin-seeds` | Pumpkin seeds | pumpkin seeds, pepitas | pantry | none | USDA FDC; seed kernel | tbsp/cup → g evidence |
| `sunflower-seeds` | Sunflower seeds | sunflower seeds, surajmukhi seeds | pantry | none | USDA FDC; seed kernel | tbsp/cup → g evidence |
| `almonds` | Almonds | almond, badam | pantry | tree_nut | USDA FDC; raw almond | count/cup → g evidence |
| `walnuts` | Walnuts | walnut, akhrot | pantry | tree_nut | USDA FDC; walnut halves | cup → g evidence |
| `pistachios` | Pistachios | pistachio, pista | pantry | tree_nut | USDA FDC; shelled kernel | cup → g evidence |
| `dates` | Dates | date, khajoor, medjool dates, seedless dates | pantry | none | USDA FDC; pitted dates | count/cup → g evidence |
| `raisins` | Raisins | raisin, kishmish, dried grapes | pantry | none | USDA FDC; dried | tbsp/cup → g evidence |
| `dry-coconut` | Dry coconut (copra) | dry coconut, copra, desiccated coconut, dry grated coconut | pantry | tree_nut | USDA FDC dried coconut; not raw coconut | tbsp/cup → g evidence |
| `makhana` | Makhana (fox nuts) | makhana, fox nuts, euryale ferox, lotus seeds (do NOT use as alias) | pantry | none | IFCT 2017 / USDA if available; else mark unavailable | cup → g evidence |
| `cocoa-powder` | Cocoa powder | cocoa powder, unsweetened cocoa | pantry | none | USDA FDC; unsweetened cocoa powder | tbsp → g evidence |
| `peanut-butter` | Peanut butter | peanut butter | pantry | peanut | USDA FDC; smooth peanut butter | tbsp → g evidence |
| `amla` | Amla (Indian gooseberry) | amla, indian gooseberry, usirika, nellikai | vegetable | none | IFCT 2017 / USDA; fresh | count/cup → g evidence |
| `raw-mango` | Raw mango (kairi) | raw mango, kairi, green mango | vegetable | none | IFCT 2017 / USDA; raw | cup → g evidence |
| `napa-cabbage` | Napa cabbage | napa cabbage, chinese cabbage, hakusai | vegetable | none | USDA FDC; raw | count/piece mass needed |
| `betel-leaf` | Betel leaf | betel leaf, paan leaf, tambula | vegetable | none | IFCT 2017 / USDA; fresh | count/piece mass needed |
| `mango-pulp` | Mango pulp | mango pulp, alphonso pulp | pantry | none | USDA FDC / IFCT; pulp | cup → g evidence |
| `milk-powder` | Milk powder | milk powder, skimmed milk powder, full cream milk powder | dairy | milk | USDA FDC; dry milk powder | tbsp → g evidence |
| `almond-milk` | Almond milk | almond milk, unsweetened almond milk | dairy (plant) | tree_nut | USDA FDC; unsweetened almond milk | cup → g/ml evidence (density) |
| `fruit-salt` | Fruit salt (ENO-style) | fruit salt, eno, eno fruit salt | pantry | none | Manufacturer label / IFCT; sodium bicarbonate + citric acid blend | tsp → g evidence from label |
| `baking-powder` | Baking powder | baking powder, double-acting baking powder | pantry | none (check brand starch) | USDA FDC / label | tsp → g evidence |
| `jaggery` | Jaggery | jaggery, gur, bellam, sharkkara | pantry | none | IFCT 2017 / USDA; cane jaggery | cup/tbsp → g evidence |
| `honey` | Honey | honey, madhu | pantry | none (not vegan) | USDA FDC; honey | tbsp → g evidence |
| `rock-salt` | Rock salt (sendha namak) | rock salt, sendha namak, pink salt | pantry | none | IFCT / USDA / label | tsp → g evidence |
| `black-salt` | Black salt (kala namak) | black salt, kala namak, sanchal | pantry | none | IFCT / USDA / label | tsp → g evidence |
| `hing` | Hing (asafoetida) | hing, asafoetida, heeng, perungayam, inguva | spice | wheat (composite; often wheat carrier) | Label / IFCT; compounded spice | pinch/tsp → g evidence |
| `ajwain` | Ajwain (carom seeds) | ajwain, carom seeds, omam | spice | none | USDA FDC / IFCT; seed | tsp → g evidence |
| `bay-leaf` | Bay leaf | bay leaf, tej patta, bay leaves | spice | none | USDA FDC / IFCT; dried leaf | count/piece mass needed |
| `cardamom` | Cardamom | cardamom, elaichi, cardamom powder | spice | none | USDA FDC / IFCT; ground | tsp → g evidence |
| `cloves` | Cloves | clove, laung, lavangam | spice | none | USDA FDC / IFCT; whole | count/piece mass needed |
| `coriander-seeds` | Coriander seeds | coriander seeds, dhania seeds, kothimeera seeds | spice | none | USDA FDC / IFCT; whole seed | tbsp → g evidence |
| `fenugreek-seeds` | Fenugreek seeds | fenugreek seeds, methi seeds, vendhayam | spice | none | USDA FDC / IFCT; whole seed | tsp → g evidence |
| `dry-red-chilli` | Dry red chillies | dry red chilli, dried red chillies, sookhi lal mirch | spice | none | USDA FDC / IFCT; dried whole chilli | count/piece mass or g evidence |
| `gochugaru` | Gochugaru | gochugaru, korean red chilli flakes, korean chilli powder | spice | none | USDA FDC / label; chilli flakes | tbsp → g evidence |
| `fennel-seeds` | Fennel seeds | fennel seeds, saunf, perumjeerakam | spice | none | USDA FDC / IFCT; whole seed | tsp → g evidence |
| `amchur` | Amchur (dry mango powder) | amchur, amchoor, dry mango powder | spice | none | IFCT 2017 / USDA; dried powder | tsp → g evidence |
| `goda-masala` | Goda masala | goda masala, maharashtrian goda masala | spice | unknown (composite; may contain sesame/coconut) | Recipe composite/label; estimate or unavailable | tbsp → g evidence |
| `dry-ginger-powder` | Dry ginger powder (sonth) | sonth, dry ginger powder, sund | spice | none | USDA FDC / IFCT; ground dried ginger | tsp → g evidence |
| `ginger-chilli-paste` | Ginger-chilli paste | ginger chilli paste, adrak mirchi paste | condiment | none | Recipe composite from ginger + green chilli; estimated | tsp → g evidence |
| `oregano` | Oregano | oregano, dried oregano | spice | none | USDA FDC; dried herb | tsp → g evidence |
| `chilli-flakes` | Chilli flakes | chilli flakes, red pepper flakes, crushed red chilli | spice | none | USDA FDC / IFCT; dried flakes | tsp → g evidence |
| `tamarind-powder` | Tamarind powder | tamarind powder, imli powder | pantry | none | USDA FDC / IFCT; dried powder | tbsp → g evidence |
| `saffron` | Saffron | saffron, kesar, saffron strands | spice | none | USDA FDC; dried strands | strand/piece mass or g evidence |
| `rose-syrup` | Rose syrup | rose syrup, gulab syrup | pantry | none | Label / IFCT; sugar syrup | tbsp → g/ml evidence |
| `dried-rose-petals` | Dried rose petals | dried rose petals, rose petals | pantry | none | IFCT / USDA if available; else unavailable | g/tbsp evidence |
| `gulkand` | Gulkand | gulkand, rose petal jam | pantry | none | Recipe composite/label; estimate or unavailable | tbsp → g evidence |
| `chocolate` | Chocolate | chocolate, dark chocolate, milk chocolate | pantry | milk, soy (check label; may contain tree nut traces) | USDA FDC / brand label | g/tbsp evidence |

### 4.2 Optional accuracy additions (2)

| ID | Name | Why optional | Nutrition source plan | Allergen class |
|---|---|---|---|---|
| `hung-curd` | Hung curd / Greek yogurt | Recipes #3 and #26 use hung curd, which has a different water/protein/fat basis from `curd`. If not approved, map to `curd` with a documented limitation. | USDA FDC / IFCT; strained yogurt | milk |
| `whole-wheat-bread` | Whole-wheat bread | Recipes #3 and #23 specify whole-wheat bread; existing `bread` is generic. If not approved, map to `bread` with a documented limitation. | USDA FDC; whole-wheat bread | wheat |

### 4.3 Not proposed (source-allowed alternatives)

These were mapped to existing ingredients because the supplied recipe explicitly allows the alternative:
- Pav bhaji masala → `garam-masala` (#4)
- Fresh cream → existing `cream` (#12 optional)
- Condensed milk → `sugar`; khoya → `paneer` (#18)
- Biryani masala → `garam-masala` (#29)
- Kala masala → `goda-masala` default (#28)
- Oats flour → `besan` (#36)
- Mozzarella → `paneer` default (#36)
- Olive oil → `ghee` default (#37)
- Regular cabbage fallback → `cabbage` (#5 fallback; napa still proposed for authentic version)
- Kashmiri red chilli powder → `chili-powder` (#12, #13, #30, #33, #37)
- Basmati rice → `rice` (#29)
- Baby potatoes → `potato` (#13)
- Paneer/khoya alternative → `paneer`, sugar alternative → `sugar` (#18)

### 4.4 Alias collisions that need owner approval

1. `baking-soda` currently owns aliases `eno` and `fruit salt`. These must move to new `fruit-salt`.
2. `moong-dal` currently has aliases `green gram` and `moong`. Add `whole-green-moong` without stealing existing aliases; later review whether `green gram` should move to whole moong.
3. `coconut` has alias `grated coconut`; new `dry-coconut` needs distinct aliases such as `dry coconut`, `copra`, `grated dry coconut`. Do not merge raw coconut and dry coconut.
4. `makhana` must not use `lotus seeds` as an alias (makhana is fox nut, not true lotus seed).

---

## 5. Nutrition provenance and completeness findings

### 5.1 Critical engine finding: `cup` units do not resolve

The current measurement resolver has **no household capacity entries**. Any recipe line written with unit `cup` resolves to `grams: null` with reason “No explicit capacity for cup; household capacities vary.”

Verified by direct call:
- `rice 1 cup` → unresolved (`capacity`)
- `milk 1 cup` → unresolved (`capacity`)
- `oats 1 cup` → unresolved (`capacity`)
- `besan 1 cup` → unresolved (`capacity`)

**Consequence:** imported recipes must convert every `cup` line to grams or millilitres with sourced evidence, or nutrition will be partial/unavailable. Do not write `cup` directly into new recipe data unless a documented capacity entry is approved.

### 5.2 Existing nutrition semantics

- The existing engine has complete / calculated / estimated / partial / unavailable semantics and must be preserved.
- New ingredient records with no defensible source should use `dataStatus: "unavailable"` and zero placeholders, not fabricated numbers.
- USDA FoodData Central is public domain/CC0 (citation requested). IFCT 2017 is Indian-specific but its usage permission/attribution must be confirmed before importing values (per existing audit work).
- Existing catalog nutrition values are described as “IFCT-style rounded values”; they are not independently verified. This expansion must not weaken that honesty.

### 5.3 Ingredient-level gaps

| Gap | Affected items | Impact |
|---|---|---|
| No nutrition source identified yet | `goda-masala`, `gulkand`, `dried-rose-petals`, `fruit-salt` manufacturer blend, `hing`, `chocolate` brand-dependent, `makhana` if no USDA record | Recipes using them will have partial/unavailable nutrition until sources are approved |
| Composite recipes need estimates | `goda-masala`, `ginger-chilli-paste`, `gulkand`, `rose-syrup`, `chocolate`, `hing` | Must be marked `estimated`; fail closed on allergen uncertainty |
| Cup-to-gram evidence missing | Many recipes use cups for pulses, grains, nuts, seeds, chopped vegetables, poha, oats, milk, curd | Must source published cup weights or express lines in grams/ml |
| Spoon-density evidence missing for new spices/seeds | ajwain, fennel, cardamom, coriander seeds, fenugreek seeds, amchur, tamarind powder, baking powder, fruit salt, cocoa, jaggery, black salt, rock salt, oregano, chilli flakes, gochugaru | tsp/tbsp lines unresolved without density evidence |
| Count/piece-mass evidence missing | napa cabbage, dry red chillies, bay leaf, cloves, betel leaf, saffron strands, 1-inch ginger, small brinjal range 6–8 | Count lines unresolved or need documented estimates |
| Raw vs cooked basis | `cooked-rice` needed for #4; `boiled-potato` not proposed (documented approximation to `potato`); `roasted-chana-dal` distinct; `dry-coconut` distinct; `sprouted` pulses distinct from dry | Must not merge; otherwise nutrition is wrong |
| Serving yield missing | All 40 supplied recipes | Per-serving nutrition cannot be displayed as source-verified. Schema currently requires `servings: 2`; large-batch recipes (#8, #14, #17, #35, #39) need scaling or schema decision |
| Oil absorption uncertainty | #16 deep-fried kachori; #20 deep-fry option; #36 oil brushing; #23 oil missing | Document uncertainty; do not invent oil absorption |

### 5.4 Expected nutrition status after approved additions

- **Complete/calculated:** only recipes where all ingredients have sourced nutrition AND every quantity resolves to grams (no unresolved cups/spoons/counts).
- **Partial/estimated:** recipes with any composite/estimated ingredient, unresolved conversion, or missing piece mass.
- **Unavailable:** recipes with no usable nutrition record or all lines unresolved.
- Final counts cannot be stated until conversion evidence and source values are approved. No nutrition values are fabricated in this report.

---

## 6. Image asset and licensing register

### Existing assets

| Metric | Count |
|---|---|
| Existing recipe image manifest entries | 173 |
| Existing recipe image files verified | 173 |
| Missing/broken existing recipe images | 0 |
| Extra non-recipe assets | 2 (`chapati.webp`, `andhra-thali.webp`) |
| License/provenance | All 173: AI-generated editorial photographs created for RUCHI; not evidence of physical cooking |

### New images required

| Metric | Count |
|---|---|
| New recipes proposed | 38 |
| New recipe images required | 38 (36 ready-to-import + 2 held recipes if later approved) |
| Existing images that can be reused | 2 (`palak-paneer`, `masala-chaas`) |

### Acquisition plan

1. Generate original editorial food images for each new recipe using the project’s `generate_image` tool. Do not scrape Google Images, Instagram, Pinterest, or recipe sites.
2. Visual brief for every image: premium Indian editorial food photography, warm natural light, realistic home-cooked food, authentic presentation, warm neutral background, natural texture, accurate ingredient appearance, no watermark, no embedded typography, no unrelated decorative ingredients.
3. Recipe-specific accuracy requirements:
   - Whole Green Moong Dhokla: green moong colour, not yellow besan dhokla.
   - Soya Chunk Pulao: visible soya chunks.
   - Bharli Vangi: stuffed baby brinjals.
   - Ragi Dosa: finger-millet dosa (reddish-brown, lacy).
   - Palak Paneer: reuse existing no-cream image.
   - Kimchi: napa cabbage, red chilli paste, jar.
   - Kulfi: if split into variants, separate image per approved variant.
4. Convert final images to WebP at the existing card/detail ratio (1184 × 880), using existing `cwebp` tooling; place under `public/food/<recipe-id>.webp`.
5. Add one manifest record per recipe with `src`, `alt`, `telugu` (if available), `focal`, dimensions, `provenance`, `verification`.
6. Provenance wording for generated images: “AI-generated editorial photograph created for RUCHI. Not evidence that the recipe was physically cooked.”
7. Do not claim images are complete until every file exists, decodes, and renders in the app.

---

## 7. Allergy and dietary classification

- All 40 candidates are vegetarian (no egg, fish, or meat). Some contain dairy, honey, soy, wheat, peanut, tree nuts, or sesame.
- Existing allergen policy preserves fail-closed behavior for unconfirmed/unrecognized allergy preferences. New ingredients must be explicitly classified; composites fail closed.
- Key allergen flags:
  - **Milk:** paneer, curd, hung curd, ghee, butter, cream, milk, milk powder, almond milk? (almond milk is tree_nut; dairy milk is milk), chocolate (may contain milk), khoya/condensed milk if added.
  - **Wheat:** bread, whole-wheat bread, atta, maida, rava, soy sauce, hing (composite carrier), chocolate (possible), baking powder (check brand starch).
  - **Peanut:** peanuts, peanut butter, peanut powder, masala peanuts, thecha, chivda.
  - **Tree nut:** almonds, walnuts, pistachios, cashews, coconut, dry coconut, coconut milk/oil, almond milk, chocolate (possible traces).
  - **Sesame:** sesame seeds, goda masala (possible), chivda, thecha? (thecha has peanuts, not sesame), bread topping.
  - **Soy:** soy sauce, soya chunks, chocolate (possible soy lecithin).
  - **Mustard:** mustard seeds, mustard oil, sambar powder, some goda masala blends.
  - **Generic oil:** existing `oil` fails closed for peanut/sesame/mustard allergies.
- Allergen safety is independent of high-protein ranking; high-protein tags must not override allergy/diet exclusions.
- No claim of allergen-free should be made from image recognition.

---

## 8. Recommendation integration findings

- All new recipes would enter the existing `RECIPES` list and `matchRecipes()` automatically if they pass schema validation. No parallel engine is proposed.
- Existing `high-protein` tag criterion observed in the project: **≥15 g protein per serving** (existing audit states all high-protein recipes have ≥15 g/serving; lowest tagged is 20 g in current dataset, highest non-tagged is 19 g). Proposed rule: tag only when calculated protein is available and ≥15 g per serving; never trust the source document’s section heading.
- Ingredient matching and “can cook now” behavior depends on exact canonical IDs and non-optional core ingredients. Missing primary ingredients must remain missing; swaps must be explicit in `substitutions`.
- **Condiment/premix risk:** current recommendation engine scores every recipe in `RECIPES` without a meal-role filter. Adding #5 Kimchi, #14 Sambhar Premix, #31 Thecha, #32 Raw Mango Chutney, #33 Flaxseed Chutney as normal recipes could cause them to appear as complete meals. This needs an owner decision:
  - Option A (recommended): add a small, documented `mealRole` / `notCompleteMeal` field or policy exclusion for condiments/premixes and use it only for these recipes.
  - Option B: keep these recipes out of `RECIPES` until policy exists.
  - Do not introduce a parallel catalog or unrelated engine.
- **Variant risk:** #17 Kulfi and alternatives (oil/ghee, sugar/jaggery, atta/maida, dairy/plant milk, paneer/mozzarella) cannot be represented accurately in current schema; choose one canonical variant + substitution rules, or split variants. Do not combine mutually exclusive variants in one nutrition total.
- **Serving baseline risk:** `recipeSchema` requires `servings: 2`. Large-batch recipes (#8, #14, #17, #35, #39) need scaling to a 2-serving baseline or a schema decision. Scaling changes source quantities and must be documented.
- **Equipment enum risk:** `air_fryer` is not in the equipment enum. Recipes using air-fryer need mapping to oven/pan fallback or an approved schema addition.
- **Category risk:** schema categories are breakfast/lunch/dinner/snack/drink; there is no `condiment`/`dessert`/`premix` category. Desserts/drinks can use snack/drink; condiments/premixes need the meal-role decision above.
- **Search:** new recipe names and aliases must include common names; no duplicate IDs. New ingredient aliases must not collide.
- **Nutrition filters:** high-protein and other nutrition filtering must use actual calculated availability, never fallback zeros. Recipes with unavailable protein must not be tagged high-protein.

---

## 9. Requested approval decisions before Stage C/D

1. Approve the **57 required canonical ingredient additions** and **2 optional additions** (or tell me which to drop/map to existing ingredients).
2. Approve fixing `baking-soda` aliases (`eno`, `fruit salt`) by moving them to new `fruit-salt`.
3. Approve the duplicate decisions: reuse `palak-paneer` for #26 and `masala-chaas` for #34.
4. Decide #9: supply peanut-curd component or remove “Peanut Curd” from title.
5. Decide #17: split kulfi into separate flavour recipes, or approve variant support.
6. Approve serving-yield baseline approach (2-serving estimates) or supply source yields; approve scaling for large-batch recipes.
7. Approve a minimal meal-role/condiment exclusion approach for #5, #14, #31, #32, #33 (or hold them out of recommendations).
8. Approve source corrections in Section 3 (labels, claims, safety, missing oil quantities).
9. Approve nutrition source policy: USDA FDC primary for new ingredients; IFCT 2017 only after permission/attribution confirmation; mark unsourced items `unavailable`.
10. Approve image plan: generate 38 original editorial images (or 36 if #9/#17 remain on hold), no stock scraping, WebP 1184×880, provenance recorded.

---

## 10. Summary counts

| Item | Count |
|---|---|
| Recipe candidates reviewed | 40 |
| Existing recipes reused | 2 |
| New recipes proposed | 38 |
| New recipes ready for implementation pending approval | 36 |
| Recipes awaiting clarification | 2 |
| New canonical ingredients proposed | 57 required + 2 optional = 59 |
| Existing recipe images verified | 173 |
| New recipe images required | 38 (36 immediate + 2 if held recipes proceed) |
| Existing image files missing/broken | 0 |
| Supplied recipes with explicit serving yield | 0 |
| Supplied recipes with source corrections recorded | 18 (see Section 3) |

Status: **Stage A and Stage B complete. No application source files changed. Waiting for owner approval before Stage C/D.**
