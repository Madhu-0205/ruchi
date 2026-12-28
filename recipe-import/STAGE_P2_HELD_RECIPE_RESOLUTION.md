# STAGE P2 — HELD RECIPE RESOLUTION (#21, #35, #36, #40)

Date: 2026-12-24
Status: **Proposed resolutions only. No recipe data or image has been published. Each resolution needs owner
approval (D-16 to D-19). Estimates are marked as estimates. Source quantities are not fabricated.**

Nutrition values below use the 18 proposed ingredient profiles and the existing ingredient catalog, with one
common arithmetic per line (`grams / 100 × value per 100 g`), matching `computeNutritionBreakdown`. Recipe rows
will be stored in grams (or ml for water/milk) so every line resolves in the engine.

---

## #21 — Meaty Egg Cups

**Final proposed name:** Meaty Egg Cups
**Proposed id:** `meaty-egg-cups`
**Status:** CONDITIONALLY RESOLVED — owner approval D-16 required; all quantities marked (estimate) need sign-off.

### Default variant (excludes ham and chicken sausage)

| Source item | Source wording | Proposed default quantity | Basis / status |
|---|---|---|---|
| Whole eggs | 2 whole eggs | 2 eggs (100 g) | exact source; catalog egg piece mass 50 g |
| Egg whites | 2 egg whites | 2 whites (66 g; 33 g each) | exact source; USDA large egg white 33 g |
| Chicken mince | 60 g minced chicken | 60 g raw chicken mince (`chicken-mince`) | exact source |
| Spinach | "finely chopped spinach/capsicum" (no quantity) | 20 g | **estimate — missing source quantity** |
| Capsicum | (same line, no quantity) | 20 g | **estimate — missing source quantity** |
| Oil | cooking spray / ½ tsp oil | 5 g oil | ½ tsp default; spray not added as an identity |
| Salt, black pepper, oregano | to taste | 1 g salt, 0.5 g black pepper, 0.5 g oregano | existing catalog ids |
| Lean ham / chicken sausage | optional source alternative | **excluded from default**; substitution note only | not added; processed meat would add new identities, filler allergens and different nutrition |

### Yield, muffin count and serving

| Item | Proposed value | Basis / uncertainty |
|---|---|---|
| Actual muffin count | **4 egg cups** | **estimate**: 273 g raw mixture across 4 cups (~68 g each) in a standard 6-cup muffin tray; a larger tray or deeper cups can give 5 |
| Batch yield | 4 egg cups; ~273 g raw input; cooked yield ~240 g (estimate) | input mass = sum of proposed lines; cooking loses moisture |
| Servings per batch | **2** | 2 cups per serving |
| Egg cups per serving | **2 cups** | **estimate** — portion semantics |
| Serving mass | ~136.5 g raw input (~120 g cooked, estimate) | sum of 2 cups |
| Nutrition per batch | 331.7 kcal / 31.5 g P / 4.2 g C / 21.2 g F / 1.1 g fiber | 4 cups |
| Nutrition per serving | 165.9 kcal / 15.8 g P / 2.1 g C / 10.6 g F / 0.6 g fiber | 2 cups (engine rounds to 166 / 16 / 2 / 11) |
| High-protein tag | **No** (15.8 g < 20 g per serving) | derived by engine rule |
| Required equipment | oven or air-fryer (oven in the equipment enum), 6-cup muffin tray, stove + pan (pre-cook mince), mixing bowl + whisk | "air-fryer" and "muffin tray" are not equipment-enum values; kept in step text |

### Required method steps (including the missing mince-cooking step)

1. **Cook the chicken mince first.** Heat the pan over medium-high heat, add the raw mince, and cook, breaking it
   apart, until no pink remains and the centre reaches **74°C** on an instant-read thermometer. Cool 5 minutes.
   (Source method said "line with cooked chicken mince" but gave no step that cooks the mince.)
2. Chop spinach and capsicum. Whisk the eggs and egg whites with salt, black pepper and oregano; stir in the
   chopped vegetables.
3. Grease 4 cups of the muffin tray with the oil. Divide the cooled mince into the cups, then pour the egg
   mixture over it.
4. Bake at 180°C for 15–18 minutes (or air-fry at 180°C for 12–15 minutes) until the egg is set and the centre
   reaches **71°C** for the egg and **74°C** for the chicken. Rest 2 minutes before removing.

### Timing

| prep | cook | rest | total |
|---|---|---|---|
| 8 min | 22 min (mince 6–8 + bake 15–18, sequential) | 2 min | **32 min** (source said ~20 min; corrected) |

### Remaining uncertainty / owner confirmation

- Vegetable quantities (20 g each) are estimates because the source gives no amounts.
- Cup count (4) and 2 cups per serving are estimates.
- Whether to keep the title without ham/sausage (default: yes, chicken mince only).

---

## #35 — Soya Pav Bhaji

**Final proposed name:** Soya Pav Bhaji
**Proposed id:** `soya-pav-bhaji`
**Status:** CONDITIONALLY RESOLVED — owner approval D-17 required; product label for pav bhaji masala still required.

### Proposed default recipe lines (1 serving = whole source batch)

| Source item | Source wording | Proposed quantity | Basis / status |
|---|---|---|---|
| Soya chunks | 30 g uncooked soya chunks | **30 g dry** (`soya-chunks`) | exact source wording "uncooked"; rehydrates to ~90 g after 8 min boil, drain and squeeze |
| Tomato | 2 pureed tomatoes | 200 g tomato (2 medium, 100 g each) | catalog piece mass 100 g |
| Onion | 1 chopped onion | 120 g | catalog medium onion 120 g |
| Cauliflower | ½ cup chopped | 50 g | **estimate** (USDA 1 cup chopped 107 g) |
| Carrot | ½ cup chopped | 55 g | **estimate** |
| Capsicum | ½ cup chopped | 40 g | **estimate** |
| Green peas | ¼ cup | 40 g | **estimate** |
| Ginger-garlic paste | "ginger-garlic paste" (no amount) | **4 g (1 tsp)** | **estimate — missing source quantity**; catalog paste density 0.8 g/ml |
| Pav bhaji masala | 1 tbsp | **7.5 g** | **estimate**; composite blend, label required |
| Oil | 1 tsp olive oil/ghee | **5 g oil** (olive oil mapped to generic oil) | default; ghee alternative adds milk allergen |
| Lemon juice | "lemon juice" (no amount) | 15 g | **estimate** |
| Whole-wheat pav/roti | 50 g | **50 g `whole-wheat-bread`** (about 2 small pav) | exact mass; bread shape/name mapping noted |
| Water | "and water" (no amount) | **100 ml** | **estimate — missing source quantity** |
| Salt | to taste | 1 g | existing |

### Raw soya quantity and cooked preparation state

- **Raw (dry) soya:** 30 g. Nutrition is counted on the dry 30 g (15.6 g protein, 103.5 kcal, 9.9 g carbs).
- **Cooked preparation state:** boil 8 minutes in salted water, drain, rinse, squeeze dry, mince slightly. Cooked
  mass is about **90 g (estimate)**. Hydration adds water mass only; protein is conserved.
- The recipe line stores **30 g dry**, not 90 g cooked, to avoid double-counting water.

### Batch yield and serving basis

| Item | Proposed value | Basis |
|---|---|---|
| Batch mass as listed | ~717 g (includes 100 ml water) | sum of lines |
| Cooked batch mass | ~780 g after soya hydration (estimate) | +60 g absorbed water |
| Servings | **1** (whole source batch; owner may split into 2) | source macros 365 kcal match a whole-batch snack/light plate better than a half portion |
| Serving mass | ~717 g listed / ~780 g cooked (estimate) | liquid and vegetables dominate |
| Nutrition per batch = per serving | **467.2 kcal / 30.0 g P / 72.9 g C / 8.6 g F / 18.6 g fiber** | engine arithmetic |
| If split into 2 servings (alternative) | 233.6 kcal / 15.0 g P / 36.5 g C / 4.3 g F per serving | **not default** |
| High-protein tag | Yes if 1 serving (30 g P); **No** if split into 2 (15 g P) | depends on D-17 |
| Yield | 1 bowl / 1 serving | — |

### The 18 g source protein vs 30 g calculated protein conflict

| Basis | Soya protein | Bread protein | Vegetable/tomato/spice protein | Total protein | kcal |
|---|---|---|---|---|---|
| Default: 30 g **dry** soya | 15.6 g | 6.25 g | ~8.1 g | **30.0 g** | 467 |
| If "30 g" means **cooked** soya (~10 g dry) | 5.2 g | 6.25 g | ~8.1 g | **19.6 g** | 398 |
| Source-reported | — | — | — | 18 g | 365 |

**Finding:** 30 g dry soya + 50 g whole-wheat bread alone supply ~21.9 g protein before vegetables. The source
figure of 18 g protein cannot come from the listed dry quantity. It matches **30 g cooked/rehydrated soya
(about 10 g dry)** far better. The two figures are therefore a **dry-weight vs cooked-weight basis conflict**,
not a rounding difference.

**Default decision:** keep **30 g dry** because the source explicitly says "30 g uncooked soya chunks". This
gives 30.0 g protein. Reject the source 18 g P figure as non-reproducible on the default basis. If the owner
intends 30 g cooked soya, the recipe becomes 398 kcal / 19.6 g P and loses the high-protein tag. **Either figure
remains conditional until the owner confirms dry or cooked weight.**

### Pav bhaji masala identity and label evidence

- New identity `pav-bhaji-masala`, composite dry spice blend.
- Provisional composition (estimate): 300 kcal / 10 g P / 55 g C / 8 g F / 15 g fiber per 100 g.
- Label evidence **required** (brand, ingredients, allergen declaration). Many Indian blends contain asafoetida
  carried on wheat flour, and some contain mustard. Until the label is recorded, the proposed allergen profile
  fails closed for **wheat, mustard, sesame and milk** (`unknownFor`), and no "safe" claim may be shown.
- Portion evidence: 1 tbsp ≈ 7.5 g is an estimate (density ~0.5 g/ml); a label tablespoon weight replaces it.

### Safety and timing

- Boil soya 8 minutes; drain and squeeze. Cool leftovers within 2 hours and refrigerate; reheat until steaming.
- **Timing:** prep 10 + cook 15 (soya boil 8 + sauté/mash 7) = **25 min** (source said ~20 min; corrected).
- Do not use butter as in the legacy `pav-bhaji`; this variant is oil-based and has no potato. The image must show
  **whole-wheat bread/pav**, not white buttered pav.

### Remaining uncertainty / owner confirmation

- Dry vs cooked soya weight (changes protein 30.0 vs 19.6 g).
- 1 serving vs 2 servings (changes per-serving protein 30 vs 15 g).
- Pav bhaji masala label and tablespoon weight.
- Ginger-garlic 4 g, water 100 ml, lemon 15 g and vegetable cup conversions are estimates.

---

## #36 — Chickpea Masala Rice

**Final proposed name:** Chickpea Masala Rice
**Proposed id:** `chickpea-masala-rice`
**Status:** CONDITIONALLY RESOLVED — owner approval D-18 required.

### Proposed default recipe lines (1 serving = one bowl)

| Source item | Source wording | Proposed quantity | Basis / status |
|---|---|---|---|
| Cooked rice | ½ cup cooked rice | **80 g `cooked-rice`** | USDA 1 cup cooked rice 158 g → ½ cup 80 g |
| Boiled chickpeas | ½ cup boiled chickpeas | **82 g `chickpeas-cooked`** (new id) | USDA 1 cup boiled chickpeas 164 g → ½ cup 82 g |
| Onion | "1 chopped onion" | **100 g** | **estimate — source count only**; catalog medium onion is 120 g; 100 g chosen as a chopped medium onion |
| Tomato | "1 chopped tomato" | **100 g** | catalog piece mass 100 g |
| Ginger-garlic paste | 1 tsp | 4 g | catalog density 0.8 g/ml |
| Cumin | 1 tsp | 2.1 g | catalog density |
| Turmeric | ½ tsp | 1.5 g | catalog density |
| Chole/garam masala | 1 tsp | 2 g garam masala | default; chole masala not in catalog |
| Oil | 1 tsp | 5 g | existing |
| Salt, coriander | to taste / garnish | 1 g salt, 5 g coriander leaves | existing |

### Rice and chickpea state rules

- **Default uses cooked rice (80 g) and boiled chickpeas (82 g).** Both are cooked-state weights; neither is a
  dry weight.
- **Do not combine cooked rice and soaked raw rice under one nutritional basis.** They are different water and
  starch densities. The source parenthetical "(or soaked rice + 1 cup water and simmer 12–15 minutes)" is an
  alternative method, **not** the default.
- Quantified alternative only (not published): replacing 80 g cooked rice with the dry rice that would give
  ~½ cup soaked, drained rice adds **+137 kcal / +2.6 g P / +32 g C** at ~70 g dry equivalent (or up to
  **+241 kcal / +4.6 g P / +56 g C** at 100 g dry rice). It changes the bowl to 504–608 kcal. It must be a
  separate recipe variant if the owner wants it.

### Batch yield and serving basis

| Item | Proposed value |
|---|---|
| Batch mass | ~382.6 g (one bowl) |
| Servings | **1** (owner may confirm 2 half-bowls; per-serving values would halve) |
| Serving definition | one bowl, 382.6 g (estimated) |
| Nutrition per batch = per serving | **366.8 kcal / 12.5 g P / 62.2 g C / 8.5 g F / 10.7 g fiber** |
| High-protein tag | **No** (12.5 g P) |
| Yield | one bowl, about 380 g (estimated) |

### Onion and tomato count

The source says "1 chopped onion & tomato". Default: **1 medium onion = 100 g and 1 medium tomato = 100 g**.
Only these two weights are estimates; if the owner uses 120 g onion the recipe gains ~8 kcal. Flagged for D-18.

### Safe handling and storage guidance for cooked rice (required)

1. Cool leftover cooked rice quickly, within 1 hour, and refrigerate within 2 hours of cooking.
2. Do not leave cooked rice at room temperature for more than 2 hours.
3. Reheat rice until steaming hot throughout (centre ≥ 74°C) before eating.
4. Do not reheat rice more than once.
5. Boiled chickpeas: refrigerate leftovers within 2 hours; reheat until steaming.
6. Use cooked rice and boiled chickpeas that were cooled and stored safely (mirrors the existing Stage D
   `paneer-bhurji-rice-raita` note).

### Timing

prep 8 + cook 12 = **20 min** (source ~20 min; unchanged). The excluded raw-soaked variant would need 25–30 min.

### Remaining uncertainty / owner confirmation

- Onion 100 g and tomato 100 g (count only in source).
- 1 serving vs 2 servings.
- Whether to publish the raw-soaked-rice variant separately later.

---

## #40 — Peanut Butter & Chocolate Chip Energy Balls

**Final proposed name:** **Peanut Butter & Chocolate Chip Energy Balls**
(source title "High-Protein Peanut Butter & Chocolate Chip Balls" is removed; the claim is not supported)
**Proposed id:** `peanut-butter-choc-chip-balls`
**Status:** CONDITIONALLY RESOLVED — owner approval D-19 required.

### Proposed default (source-supported no-whey preparation)

| Source item | Source wording | Proposed quantity | Basis / status |
|---|---|---|---|
| Peanut butter | 1 tbsp natural peanut butter | 16 g | USDA 1 tbsp |
| Rolled oats | 30 g rolled oats | 30 g | exact source |
| Honey | 1 tbsp honey | 21 g | USDA 1 tbsp |
| Dark chocolate chips | 1 tbsp dark chocolate chips | 14 g | **estimate**; label serving check required |
| Whey protein | ½ scoop whey (optional) | **excluded from default**; optional add-in tip only (15 g) | source marks it optional; P2 default = no whey |
| Milk | splash of milk if dry | **5 g milk** | **estimate** for the conditional splash; counted in default because the engine includes every required line |

### Batch mass, ball count, ball mass, serving

| Item | Default (no whey) | With optional whey (separate variant, not published as default) |
|---|---|---|
| Total batch mass | **86 g** | 101 g |
| Total number of balls | **4 balls** | 4 balls |
| Individual ball mass | **21.5 g** (estimate) | 25.3 g (estimate) |
| Servings per batch | **2** | 2 |
| Balls per serving | **2 balls** (source macros are "per 2 balls") | 2 balls |
| Serving mass | **43 g** | 50.5 g |
| Nutrition per batch | **354.7 kcal / 9.1 g P / 49.2 g C / 14.3 g F / 5.2 g fiber** | 414.7 kcal / 21.1 g P / 50.7 g C / 15.1 g F / 5.2 g fiber |
| Nutrition per serving (2 balls) | **177.4 kcal / 4.6 g P / 24.6 g C / 7.2 g F / 2.6 g fiber** (engine rounds 177 / 5 / 25 / 7) | 207.4 kcal / 10.6 g P / 25.4 g C / 7.5 g F / 2.6 g fiber |
| Source reference (per 2 balls) | 210 kcal / 8 g P / 18 g C / 12 g F | source figure sits between the two variants |
| High-protein tag | **No** (4.6 g P) | **No** (10.6 g P, still < 20 g) |

### Why the optional whey is not a recipe line

The existing engine includes every `optional: true` line in `computeNutrition(recipe, servings)` when no explicit
selection is passed, and `finalizeImported` uses that default. An optional whey line would therefore make the
published per-serving nutrition the with-whey value, contradicting the no-whey default. Plan: keep whey out of the
ingredient list; record it in `beginnerTips` as: "Optional boost: stir in 15 g (½ scoop) whey protein for about
+60 kcal and +12 g protein for the whole batch (milk allergen; label required)." If the owner later wants a
selectable add-in, that requires a separate engine/UI change and is out of scope.

### Refrigeration and timing

| prep | cook | rest/chill | total |
|---|---|---|---|
| 10 min | 0 | 20 min refrigeration | **30 min** (source said ~10 min; corrected) |

- Mix peanut butter, oats and honey into a stiff dough; fold in chocolate chips; roll 4 balls; refrigerate
  20 minutes to firm up.
- Keep refrigerated. Wash hands and utensils after handling peanut; chips may contain milk and soy (label check).
- No baking step; do not claim a longer shelf life than the owner can support.

### Remaining uncertainty / owner confirmation

- Ball count 4 (from "per 2 balls" + 86 g batch; small balls of 18–22 g). If 6 smaller balls are rolled, each is
  ~14 g and serving = 2 balls would still be the same mass? No — 2 of 6 balls would be ~29 g; the default keeps
  4 balls so 2 balls = half the batch, matching the source "per 2 balls". Owner must confirm 4 balls.
- 5 g milk splash is conditional ("if dry") but counted in default.
- Dark chocolate chips composition and allergen profile need a label.
- Rename removes "High-Protein" from the title (D-19).

---

## Resolution summary

| # | Former hold | Proposed resolution | Final status |
|---|---|---|---|
| 21 | Veg quantity missing; mince-cooking step missing | Spinach 20 g + capsicum 20 g (estimated); 4 cups = 2 servings of 2 cups; explicit mince cook to 74°C, egg to 71°C; 32 min | Conditionally resolved — D-16 |
| 35 | Paste/water amounts; blend label; portion mismatch | Ginger-garlic 4 g, water 100 ml, masala 7.5 g with label requirement; 30 g dry soya = 30 g P; source 18 g P explained as cooked-weight basis; 1 serving (467 kcal) | Conditionally resolved — D-17 (label still required) |
| 36 | Cooked vs soaked rice; onion/tomato count | 80 g cooked rice + 82 g boiled chickpeas; onion 100 g, tomato 100 g; one bowl; raw-soaked variant excluded and quantified; cooked-rice safety steps | Conditionally resolved — D-18 |
| 40 | Batch yield; whey default; unsupported title | Renamed; no-whey default; 4 balls, 2 servings of 2 balls, 21.5 g/ball; 177 kcal / 4.6 g P per serving; whey as optional tip; 20 min chill; 30 min total | Conditionally resolved — D-19 |

Open holds after proposed resolutions: **0**. None is approved until the owner signs D-16 to D-19.
