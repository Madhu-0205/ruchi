# STAGE P6 — SOURCE VALIDATION

Date: 2026-12-29
Scope: validation and implementation planning only. No application source code, recipe record, ingredient record, image, schema, environment file or migration was changed. No commit, push or deploy was made.

## 1. Source document verification

| Check | Result |
|---|---|
| Requested path | `recipe-import/protein-collection-35.md` |
| Original status | The path was absent on first check; the supplied attachment was at `.cloud-attachments/7aadb5b6…5ca1.txt` |
| Preservation action | Copied byte-for-byte from the supplied attachment to the requested path; `cmp` shows no difference |
| Size | 18,403 bytes, 142 lines |
| SHA-256 | `7aadb5b6318c3731ce29fafc219059492b223ec693d7935a541e8813425b5ca1` (matches the supplied attachment id) |
| Numbered recipes | 35 of 35 (numbers 1–35) |
| Recipes with `Time:` | 35 of 35 |
| Recipes with `Macros:` | 35 of 35 |
| Recipes with `Ingredients:` | 35 of 35 |
| Recipes with `How to Cook:` | 35 of 35 |
| Source edited during this stage | No |
| Collection kept separate from earlier imports | Yes (`protein-recipes-21-40.md` is the earlier 20-recipe source; this is a new, separate file) |

The document uses zero-width characters and leading non-breaking spaces in places. These were preserved verbatim. They do not change the meaning.

## 2. Repository baseline verified in this stage

| Item | Expected | Actual | Status |
|---|---|---|---|
| Branch | main | `main` | PASS |
| HEAD | c9f0a0c | `c9f0a0cab…` ("Add cooking-first readiness, swaps and inline allergy review") | PASS |
| Working tree before adding the source | clean | clean | PASS |
| Working tree after adding the source | source only | one untracked file: `recipe-import/protein-collection-35.md` | PASS |
| Recipes | 230 | 230 | PASS |
| Canonical ingredients | 162 | 162 | PASS |
| Registered recipe images | 230 | 230 manifest entries; 230 recipes without a manifest entry = 0 | PASS |
| WebP files in `public/food/` | 232 | 232 | PASS |
| Automated tests | 1,797 passed, 1 skipped | 1,797 passed, 1 skipped (126 files passed, 1 skipped) | PASS |
| TypeScript | PASS | `npx tsc --noEmit` exit 0 | PASS |
| ESLint | PASS | `npm run lint` exit 0, no warnings or errors | PASS |
| Stage P3 imported recipes | present | 20 recipes (#21–#40) in `src/lib/data/recipes-m.ts` | PASS |
| Cooking-first modules | present | `src/lib/cooking/readiness.ts` and `completion-marker.ts` present | PASS |

## 3. Per-recipe source verification

Status key:
- **PASS** = all four source fields present and readable; gaps are minor estimates only.
- **HOLD** = a material quantity, preparation state or product identity is unclear and needs owner confirmation.
- **REJECT** = source content cannot be validated.

Quantities column:
- **Minor gaps** = salt, herbs, lemon, garnish or spice amounts not stated; can be proposed as estimates.
- **Material gap** = a main ingredient amount/state, product identity or composite is unclear.

| # | Supplied title | Source time | Source macros (kcal / P / C / F) | Ingredients | Quantities | Instructions | Source gaps / flags | Status |
|---|---|---|---|---|---|---|---|---|
| 1 | High-Protein Soya Keema Bhurji | ~15 min | 290 / 30 / 22 / 8 | Present | Minor gaps: coriander, salt; lemon juice in method only | Present | Soya 45 g is stated as dry. Lemon juice and coriander garnish need estimates; pav-bhaji/garam masala alternative. | PASS |
| 2 | Besan & Egg White Omelette Wrap | ~12 min | 345 / 31 / 32 / 9 | Present | Partial: onion, tomato, coriander unquantified; chapati size/type not stated | Present | Wrap weight/type needs a default; egg must be fully set. | PASS |
| 3 | Tofu & Broccoli Teriyaki Skillet | ~15 min | 315 / 24 / 21 / 15 | Present | Minor gaps: garlic/ginger combined; water splash | Present | Sesame/olive oil is an alternative; sesame seed amount is ½ tsp. | PASS |
| 4 | 1-Pot Rajma & Quinoa Khichdi | ~25 min | 410 / 21 / 64 / 7 | Present | Minor gaps: salt; tomato count | Present | Pressure-cooker whistles and natural release need explicit safety/time text. | PASS |
| 5 | Air-Fried Tandoori Chicken Tikka Bowl | ~20 min | 330 / 44 / 12 / 11 | Present | Partial: lemon juice unquantified | Present | Chaat masala is used in the method but absent from the ingredient list; 10-minute marination makes ~20 min too short. | PASS |
| 6 | Curd & Paneer Protein Rice (High-Protein Dahi Rice) | ~10 min | 385 / 23 / 46 / 12 | Present | Partial: curry leaves, dry red chilli, hing unquantified; ½ cucumber is a piece amount | Present | Hung curd/Greek yogurt alternative; low-fat paneer state; cucumber piece size needs estimate. | PASS |
| 7 | Lemon Coriander Egg Drop Soup | ~12 min | 210 / 22 / 11 / 8 | Present | Minor gaps: salt/pepper; garlic/ginger combined | Present | Water/stock alternative; egg ribbons must reach safe egg temperature. | PASS |
| 8 | Soya Granules & Oats Upma | ~15 min | 340 / 26 / 44 / 6 | Present | **Material gap:** 30 g soya granules "soaked & squeezed" does not state dry or soaked weight; onion/carrot/peas mix split unclear | Present | Dry-vs-soaked soya weight changes protein and calories; needs owner confirmation. | **HOLD** |
| 9 | 1-Pan Peri-Peri Chicken & Sweet Potato | ~20 min | 425 / 42 / 38 / 11 | Present | Partial: lemon juice unquantified | Present | A "splash of water" is used in the method but absent from the list. Peri-peri blend label needed. | PASS |
| 10 | High-Protein Kala Chana Pulao | ~20 min | 415 / 19 / 68 / 7 | Present | **Material gap:** ½ cup "soaked basmati rice" has no dry equivalent; 1 onion piece; biryani masala blend | Present | Soaked-rice weight affects carbs/water. Deterministic protein is below the 20 g high-protein threshold; title claim unsupported. | **HOLD** |
| 11 | Spinach & Egg White Shakshuka | ~15 min | 245 / 26 / 14 / 9 | Present | Minor gaps: salt; ½ onion | Present | Method says cook until whites set; safe egg cooking requires fully set/cooked eggs (71 °C). | PASS |
| 12 | Paneer & Capsicum Kadhai Stir-Fry | ~15 min | 325 / 22 / 13 / 21 | Present | Partial: 1 cup capsicum & onion mix split; tomato count | Present | Low-fat paneer profile needed; source fat macro looks closer to regular paneer. | PASS |
| 13 | Zero-Oil Chicken Keema Matar | ~20 min | 340 / 43 / 16 / 11 | Present | Partial: ¼ cup water is in the method only; salt | Present | 1 tbsp ginger-garlic paste is much higher than other source recipes; preserved as written. | PASS |
| 14 | High-Protein Moong Dal & Paneer Khichdi | ~20 min | 430 / 28 / 52 / 12 | Present | Partial: ½ cup "spinach/carrot" is an alternative/mix without split; searing fat not listed separately | Present | Default vegetable mix needed. Pressure-cooker safety text needed. | PASS |
| 15 | Garlic Herb Fish & Zucchini Skillet | ~15 min | 285 / 38 / 8 / 11 | Present | **Material gap:** fish species is "basa/tilapia/kingfish"; lemon juice unquantified | Present | Species differ in protein/fat; default species needed. New fish identities proposed. | **HOLD** |
| 16 | Tofu & Sweet Corn Pepper Fry | ~15 min | 310 / 21 / 26 / 14 | Present | Partial: curry leaves unquantified; ½ cup sweet corn | Present | Firm tofu maps to existing tofu; no missing main ingredient. | PASS |
| 17 | 1-Pot Creamy Mushroom & Chicken Rice | ~22 min | 465 / 41 / 50 / 11 | Present | **Material gap:** ½ cup soaked rice has no dry equivalent; hung curd/milk, water/stock and butter/oil alternatives; oregano unquantified | Present | Soaking is not in the ~22 min source time. Default alternatives needed. | **HOLD** |
| 18 | High-Protein Besan & Paneer Chilla Pizza | ~15 min | 360 / 26 / 28 / 15 | Present | **Material gap:** onion, capsicum, corn, oregano and chilli flakes unquantified; pizza/tomato sauce identity unclear | Present | Mozzarella is not the existing processed-cheese identity. Sauce and cheese identities + vegetable amounts needed. | **HOLD** |
| 19 | Spicy Egg & Soya Fried Rice | ~15 min | 455 / 34 / 54 / 11 | Present | **Material gap:** 30 g "boiled & squeezed soya granules" does not state dry or cooked weight; spring onion/carrot/cabbage mix split | Present | Dry-soya default gives calculated protein equal to the source macro; needs owner confirmation. | **HOLD** |
| 20 | Andhra-Style Pepper Prawn Fry | ~15 min | 265 / 36 / 9 / 9 | Present | Partial: lemon juice unquantified | Present | Fennel powder maps to existing fennel seeds (ground). Prawn safety text needed. | PASS |
| 21 | 1-Pot Masoor Dal & Spinach Curry | ~20 min | 295 / 18 / 44 / 5 | Present | Minor gaps: salt | Present | Masoor dal (red lentils) is not in the catalog; new identity proposed. Source calories look understated for ½ cup dry dal. | PASS |
| 22 | Grilled Chicken & Hung Curd Shawarma Bowl | ~20 min | 390 / 45 / 24 / 12 | Present | **Material gap:** cucumber/tomato/salad amounts unquantified; pita/roti alternative; shawarma/garam masala alternative; lemon juice unquantified | Present | Pita vs roti default and bread identity needed. | **HOLD** |
| 23 | High-Protein Oats & Egg White Dosa | ~12 min | 290 / 24 / 36 / 5 | Present | Partial: green chilli, coriander and water unquantified | Present | Deterministic protein is below 20 g; high-protein title claim unsupported and needs rename. | PASS |
| 24 | Soya & Broccoli Garlic Stir-Fry | ~15 min | 255 / 28 / 22 / 6 | Present | **Material gap:** 40 g "boiled & squeezed soya chunks" does not state dry or cooked weight; chilli flakes unquantified | Present | Dry-soya default matches source macros; owner confirmation needed. | **HOLD** |
| 25 | 1-Pan Egg Bhurji & Whole-Wheat Toast | ~10 min | 365 / 25 / 34 / 14 | Present | Partial: "1 chopped onion & tomato" split; coriander unquantified; oil/butter alternative | Present | Egg must be fully set; source says soft and moist. | PASS |
| 26 | Paneer Tikka Masala (No-Cream Yogurt Base) | ~20 min | 355 / 24 / 16 / 22 | Present | Partial: kasuri methi unquantified; tandoori/garam masala alternative | Present | Source calories are much lower than 120 g regular paneer + oil gives; calculated values used. | PASS |
| 27 | Chicken & Cabbage Stir-Fry (Deconstructed Egg Roll Bowl) | ~15 min | 315 / 40 / 14 / 11 | Present | Partial: chicken mince or thin strips; 2 cups shredded cabbage & carrot split; spring onion/pepper unquantified; sesame/olive oil alternative | Present | Default chicken option and vegetable split needed. | PASS |
| 28 | High-Protein Foxtail Millet & Dal Pongal | ~20 min | 370 / 17 / 58 / 7 | Present | Partial: ginger, curry leaves, pinch hing unquantified | Present | Deterministic protein is below 20 g; high-protein title claim unsupported. Pressure-cooker safety text needed. | PASS |
| 29 | Tofu Bhurji With Peas & Tomatoes | ~12 min | 275 / 23 / 15 / 14 | Present | Partial: "1 chopped onion & tomato" split; coriander unquantified; ¼ cup peas | Present | Onion/tomato default needed. Tofu is veg; no meat. | PASS |
| 30 | 1-Pot Chicken & Lentil (Dal) Stew | ~25 min | 410 / 44 / 36 / 9 | Present | Partial: masoor or moong dal alternative; salt/spices | Present | Default dal needed. Pressure-cooker safety text needed. | PASS |
| 31 | Peanut Butter & Whey Overnight Oats | ~5 min prep + chill | 410 / 32 / 46 / 11 | Present | **Material gap:** whey scoop weight not stated; pinch cinnamon; natural peanut butter type; chill time only "overnight" | Present | Not a 5-minute meal. Overnight chill exceeds current schema max (240 min); schema decision needed. | **HOLD** |
| 32 | High-Protein Paneer & Cocoa Mousse | ~5 min | 270 / 22 / 18 / 12 | Present | **Material gap:** milk is 2–3 tbsp (range); honey/maple alternative; method says chill 15 min while time says ~5 min | Present | Blender/mixer is not in the supported equipment enum. Low-fat paneer and product labels need confirmation. | **HOLD** |
| 33 | Roasted Chana & Peanut Chaat Bowl | ~8 min | 320 / 17 / 38 / 11 | Present | **Material gap:** onion, tomato, cucumber, green chilli, lemon, coriander quantities unquantified; bhuna chana identity unclear | Present | Whole roasted chana (bhuna chana) differs from existing roasted chana dal. Fresh vegetable amounts needed for nutrition. | **HOLD** |
| 34 | 1-Pan Honey Chilli Chicken & Capsicum | ~15 min | 365 / 39 / 26 / 11 | Present | Partial: ½ cup capsicum & onion split; salt | Present | All main ingredients quantified; capsicum/onion default split needed. | PASS |
| 35 | High-Protein Banana Whey Mug Cake | ~3 min | 310 / 28 / 36 / 6 | Present | **Material gap:** whey scoop weight; 2–3 tbsp milk; ½ banana; oat flour amount in tbsp; time ~3 min vs 60–75 s microwave | Present | Time must include preparation and microwave rest; schema minimum is 5 min. Whey/oat flour product labels needed. | PASS |

Counts: 35 recipes checked; 35 have all four required source fields; 24 PASS at source level; 11 HOLD for material ambiguity; 0 REJECT.

## 4. Ingredients mentioned in instructions but absent from ingredient lists

| # | Ingredient in method only | Resolution proposed |
|---|---|---|
| 1 | Lemon juice ("garnish with coriander and lemon juice") | Add as proposed estimate: 10 g lemon juice. |
| 5 | Chaat masala ("finish with chaat masala and lemon juice") | Add as proposed estimate: 0.7 g chaat masala; 10 g lemon juice. |
| 9 | Water ("splash of water" in method) | Add as proposed estimate: 30 g water. |
| 13 | Water (2 tbsp with onion + ¼ cup with mince) | Add 60 g water in total. |
| 14 | No extra fat is listed for "pan-seared paneer" | Use part of the listed 1 tsp ghee to sear the paneer; no extra fat added. |

These are recorded as proposed estimates, not silently added as facts.

## 5. Alternatives and ambiguity register

| # | Alternative / ambiguity | Proposed default | Status |
|---|---|---|---|
| 1 | Pav bhaji masala or garam masala | Existing `garam-masala` (pantry assumed); `pav-bhaji-masala` as authored swap | PASS |
| 2 | Whole-wheat chapati or wrap | New `whole-wheat-chapati` 45 g (estimated 1 medium) | PASS |
| 3 | Sesame or olive oil | Existing generic `oil` 4.5 g (fail-closed for sesame/peanut/mustard allergy) | PASS |
| 5 | Air-fry or pan-sear | Pan-sear default (stove/pan); air-fryer in tip | PASS |
| 6 | Hung curd or Greek yogurt | Existing `hung-curd` | PASS |
| 7 | Water or stock | Existing `water`; stock in tip | PASS |
| 8 | 30 g soya granules soaked | Proposed dry weight 30 g before soaking; owner confirmation | **HOLD** |
| 9 | Peri-peri blend | New `peri-peri-seasoning` 3.75 g; label required | PASS |
| 10 | ½ cup soaked basmati rice | Proposed 50 g dry rice equivalent (drained soaked ≈ 100 g) | **HOLD** |
| 10 | Biryani masala | New composite `biryani-masala` 2.5 g | **HOLD** |
| 12 | 1 cup capsicum & onion petals | Proposed 75 g capsicum + 75 g onion | PASS |
| 12 | Low-fat paneer | New `paneer-low-fat` 100 g (provisional profile) | PASS |
| 14 | ½ cup spinach/carrot | Proposed mix: 30 g spinach + 25 g carrot | PASS |
| 15 | Basa / tilapia / kingfish | Proposed default `tilapia` 160 g; basa and kingfish as source swaps | **HOLD** |
| 17 | ½ cup soaked rice | Proposed 50 g dry rice equivalent | **HOLD** |
| 17 | Hung curd or milk; butter or oil; water or stock | Hung curd; butter; water defaults; source alternatives as swaps/tips | **HOLD** |
| 18 | Pizza/tomato sauce; mozzarella | New `tomato-sauce` 30 g; new `mozzarella` 15 g | **HOLD** |
| 19 | 30 g boiled & squeezed soya granules | Proposed dry weight 30 g before boiling | **HOLD** |
| 20 | Fennel powder | Reuse existing `fennel-seeds` 1 g (ground); alias proposed | PASS |
| 21 | Masoor dal | New `masoor-dal` 100 g dry | PASS |
| 22 | Shawarma or garam masala | Existing `garam-masala` 1 g (source fallback) | **HOLD** |
| 22 | Pita or roti | Proposed new `pita-bread` 60 g; roti not in catalog | **HOLD** |
| 24 | 40 g boiled & squeezed soya chunks | Proposed dry weight 40 g before boiling | **HOLD** |
| 25 | Oil or butter | Existing `oil` 4.5 g default; butter in tip | PASS |
| 26 | Tandoori or garam masala | Existing `tandoori-masala` 2.3 g default; garam masala swap | PASS |
| 27 | Chicken mince or thin strips | Existing `chicken-mince` 160 g default; chicken breast strips swap | PASS |
| 27 | Sesame or olive oil | Existing generic `oil` 4.5 g | PASS |
| 30 | Masoor or moong dal | New `masoor-dal` 50 g default; existing `moong-dal` swap | PASS |
| 31 | Whey protein scoop weight | Existing `whey-protein` 30 g per scoop (product label required) | **HOLD** |
| 32 | Honey or maple syrup; 2–3 tbsp milk | Honey 21 g; milk 38 g (2.5 tbsp average) | **HOLD** |
| 33 | Roasted Bengal gram (bhuna chana) | New `roasted-chana` 60 g; distinct from existing roasted chana dal | **HOLD** |
| 35 | Oat flour | New `oat-flour` 12 g; existing oats as grind-at-home swap | PASS |

## 6. Result

Source authenticity verification: **COMPLETE**. The 35 candidates are readable, complete at field level, and preserved verbatim. Material ambiguities remain for 11 candidates and are listed above and in the approval register. No recipe data or application code was changed.
