# RUCHI — Stage C Nutrition and Yield Register

Status: **Assessment only. No schema, engine, recipe or nutrition file was changed.**
All proposed yields are **estimates requiring owner approval**, not verified facts. No nutrition total is calculated for a new recipe in Stage C because no new ingredient values or household conversions have been approved yet.

## 1. Serving and yield architecture

### 1.1 Current fixed two-serving assumption

| Area | Current behavior | Consequence |
|---|---|---|
| Schema | `src/lib/data/schemas.ts`: `servings: z.literal(2)` | Any new recipe must claim exactly 2 servings, even if it is a batch, condiment, drink or piece yield |
| Type | `Recipe.servings: 2` (literal), `People = 1 | 2 | 3 | 4 | 6`, profile `defaultServings` | UI can choose 1/2/3/4/6 people; recipe baseline is always 2 |
| Scaling | `units.ts`: `BASELINE_SERVINGS = 2`; `servingFactor()` ignores `recipe.servings` and divides by constant 2 | Changing `servings` alone would not change quantities; callers would still scale from 2 |
| Nutrition | `computeNutrition` calls `resolveGrams(ri, safe, ing)` and divides totals by target servings | Cannot honestly show per-piece, per-gram or batch nutrition without baseline/yield support |
| Cost | `computeCostPerServing`, `computeCookedMealTotals`, grocery/planner lines use same scaled quantities | Same fixed-baseline limitation |
| Step text | `scaleStepTextForRecipe(text, recipe, servings)` uses `servingFactor` and says steps are “written for the 2-serving baseline” | Steps for non-2-serving recipes would scale incorrectly |
| UI | `MealDetailScreen`, `CookingMode`, `RecipeCard`, `RecipeStory`, `StepInstruction`, `MissingIngredientList`, `SafeArea`, `ThaliHero`, `AskRuchi`, cookbook print, share/assistant contexts, notifications | Labels say “people”/“serves 2”; no piece/gram/ml/batch label |

Callers and calculations found by search:

- `src/lib/engine/units.ts`: `servingFactor`, `scaledQuantity`, `formatQuantity`, `resolveGrams`, `quantityForGrams`, `scaleForServings`, `scaleStepTextForRecipe`.
- `src/lib/engine/nutrition.ts`: `computeNutritionBreakdown`, `computeNutrition`, `computeCostBreakdown`, `computeCostPerServing`, `computeCookedMealTotals`, `safeServings`.
- `src/lib/engine/match.ts`: scoring and recommendation protein/cost (`computeNutrition`, `computeCostPerServing`).
- `src/lib/household/grocery.ts`, `planner.ts`, `sync.ts`: scaled quantities/batches.
- `src/components/screens/HomeScreen.tsx`, `MealDetailScreen.tsx`, `CookingMode.tsx`, `MealPlannerScreen.tsx`, `ThaliBuilderScreen.tsx`, `GroceryScreen.tsx`, `DiscoverScreen.tsx`, `ProfileScreen.tsx`.
- `src/components/RecipeCard.tsx`, `RecipeStory.tsx`, `ThaliHero.tsx`, `MissingIngredientList.tsx`, `SafeArea.tsx`, `AskRuchi.tsx`, `cooking/StepInstruction.tsx`.
- `src/app/cookbook/page.tsx` (prints “Serves {r.servings}”, “Ingredients (2 servings)”).
- `src/lib/auth/supabase-data.ts`, `src/lib/store/index.ts` (persisted/completed meal servings), `src/lib/ai/assistant-context.ts`, `src/lib/notifications/opportunities.ts`, `pipeline.ts`.
- `src/app/api/ask-ruchi/route.ts` (must not invent nutrition numbers).

### 1.2 Smallest backward-compatible proposal (D-06)

Do not change schema yet. After approval:

1. Generalize `servings` in `recipeSchema` from `z.literal(2)` to `z.number().int().min(1)`; keep every existing recipe at `servings: 2` (no data churn).
2. Add optional yield metadata:
   ```ts
   yield?: {
     amount: number;              // physical output
     unit: "servings" | "pieces" | "ml" | "g";
     label?: string;              // display text, e.g. "1 loaf (8 slices)"
   };
   ```
   Existing recipes omit `yield`; implicit yield = `servings` servings.
3. Add optional `mealRole?: "complete" | "breakfast" | "snack" | "side" | "condiment" | "premix" | "beverage" | "dessert"`; missing = existing behavior. See `STAGE_C_RECOMMENDATION_INTEGRATION_PLAN.md`.
4. Change `servingFactor`/`scaledQuantity`/`resolveGrams`/step scaling to take baseline servings (default `BASELINE_SERVINGS = 2` when omitted) and pass `recipe.servings` from callers. Preserve the existing non-scalable cap rule relative to the recipe's baseline.
5. Show `yield.label` when present; otherwise keep “serves {servings}”. Keep target people selector 1/2/3/4/6 for all recipes; a batch scales by `target / recipe.servings`.
6. Do not auto-convert a batch to “2 servings” by changing quantities; store source batch quantities with honest `servings` and `yield`, and let scaling handle 2-person display.

Examples:

| Type | `servings` | `yield` | Meaning |
|---|---|---|---|
| Standard meal | 2 | omitted | Existing behavior |
| Pieces | 6 | `{ amount: 12, unit: "pieces", label: "12 balls" }` | 2 balls per serving at baseline; target 2 = full batch |
| Batch dessert | 10 | `{ amount: 20, unit: "pieces", label: "20 barfi pieces" }` | 2 pieces per serving |
| Drink | 2 | `{ amount: 500, unit: "ml", label: "2 glasses (500 ml)" }` | 250 ml per serving |
| Condiment | 10 | `{ amount: 150, unit: "g", label: "150 g batch" }` | 15 g per serving; excluded from complete-meal recommendations |
| Premix | 10 | `{ amount: 250, unit: "g", label: "250 g premix" }` | 25 g per serving; excluded from complete-meal recommendations |

Backward compatibility check required: at 2 servings, every existing recipe must produce identical quantities, grams, nutrition, cost and step text. The current fixed `BASELINE_SERVINGS` must be replaced carefully so existing recipes still use 2.

## 2. Proposed yield and serving basis for all 40 candidates

No source recipe states a yield. The column **Evidence** says only what the source supports (quantity clues or passive-time text). Every numeric yield below is an **estimate** for owner approval, not a verified fact. Implementer must mark estimated yields as estimated in the recipe data or notes.

| # | Recipe | Stable ID | Baseline `servings` | Proposed yield | Serving basis | Evidence in source | Uncertainty |
|---|---|---|---|---|---|---|---|
| 1 | Zero Oil One Pot Ragda Chaat | `ragda-chaat` | 2 | 2 bowls (about 500–600 g) | 1 bowl | 1 cup dried peas + potato + toppings; no yield stated | Topping quantities missing; bowl size unknown |
| 2 | Whole Green Moong Dhokla | `whole-green-moong-dhokla` | 2 | 2 servings (about 8–10 pieces) | 4–5 pieces | 1 cup whole moong batter; no pan size/yield | Water quantity and pan size missing |
| 3 | Paneer & Sprouts Sandwich | `paneer-sprouts-sandwich` | 2 | 2 sandwiches | 1 sandwich | Bread + paneer + sprouts; bread slice count not stated | Bread slices and onion/capsicum ambiguity |
| 4 | Paneer Bhurji Rice & Raita | `paneer-bhurji-rice-raita` | 2 | 2 plates | 1 plate | 1.5 cups cooked rice + paneer + raita | Cucumber amount ambiguous |
| 5 | Quick Homemade Kimchi | `quick-homemade-kimchi` | 20 | 500 g batch (about 20 × 25 g) | 25 g condiment | 1 napa cabbage; salting/fermentation loses water | Cabbage weight and final drained weight vary |
| 6 | No Maida No Yeast Bread | `no-maida-no-yeast-bread` | 4 | 1 loaf, about 8 slices | 2 slices | 2 cups atta + water + seeds | Loaf pan size, slice count/weight unknown |
| 7 | Choco-Nut Energy Balls | `choco-nut-energy-balls` | 6 | 12 balls (about 25 g each) | 2 balls | 1 cup dates + nuts + cocoa + peanut butter | Ball size and dates weight vary |
| 8 | Instant Amla Candy | `instant-amla-candy` | 15 | 750 g batch (about 15 × 50 g) | 50 g | 500 g amla + 1.5 cups sweetener; evaporation unknown | Sweetener type/amount and final weight vary; batch size needs approval |
| 9 | Vrat Sabudana Khichdi | `vrat-sabudana-khichdi` | 2 | 2 bowls | 1 bowl | 1 cup soaked sabudana + potato + peanuts | Dry sabudana quantity and soak time missing |
| 10 | High-Fiber Oats & Vegetable Chilla | `high-fiber-oats-chilla` | 2 | 4 chillas | 2 chillas | 1 cup oats + vegetables | Vegetable amount ambiguous; chilla size varies |
| 11 | Malai Chole | `malai-chole` | 3 | 3 bowls | 1 bowl | 1 cup dried chickpeas + cream; chickpeas expand | Whole-spice quantities and cream amount affect final weight |
| 12 | Amritsari Paneer Bhurji | `amritsari-paneer-bhurji` | 2 | 2 servings | 1 serving | Paneer + besan-curd slurry | Salt unspecified; portion size varies |
| 13 | Aloo Tikka Masala | `aloo-tikka-masala` | 2 | 2 plates | 1 plate | Potatoes + gravy | Turmeric/salt/water missing; potato size varies |
| 14 | Instant Sambhar Premix & Sambhar | `instant-sambhar-premix` | 10 | 250 g premix (about 10 × 25 g); sambhar serves 2–3 | 25 g premix; sambhar 1 bowl | Roasted dal/spices; no premix yield or sambhar dilution stated | Roasting loss and per-sambhar premix dose unknown |
| 15 | Maharashtrian Masala Khichdi | `maharashtrian-masala-khichdi` | 3 | 3 bowls | 1 bowl | 1 cup rice + ½ cup dal + vegetables | Water ratio and portion size vary |
| 16 | Layered Matar Kachori | `layered-matar-kachori` | 4 | 8 kachoris | 2 kachoris | 1.5 cups flour + pea filling | Size, filling yield and oil absorption vary |
| 17 | 5-Flavoured Roll Cut Kulfi | five `kulfi-*` IDs (hold) | **HOLD** | Base 1 L milk divided into 5 flavour portions; final pieces not publishable | **HOLD** | Source says divide base into 5 parts; no mould size or flavour quantities | Missing flavour quantities and serving/mould yield |
| 18 | Shahi Tukda Rolls | `shahi-tukda-rolls` | 2 | 2 servings (4 rolls) | 2 rolls | Bread + milk + paneer + nuts | Bread count and roll size not explicit |
| 19 | Crispy Corn Chaat | `crispy-corn-chaat` | 2 | 2 bowls | 1 bowl | 1.5 cups sweet corn + vegetables | Coating quantity and oil absorption vary |
| 20 | Homemade Masala Peanuts | `masala-peanuts` | 4 | 4 snack servings (about ¼ cup each) | ¼ cup | 1 cup peanuts + besan/spices | Oil quantity missing; serving size arbitrary |
| 21 | Stuffed Moong Dal Chilla | `paneer-stuffed-moong-dal-chilla` | 2 | 4 chillas | 2 chillas | 1 cup moong dal + paneer stuffing | Stuffing vegetable quantities missing |
| 22 | Poha Cutlets | `poha-cutlets` | 4 | 8 cutlets | 2 cutlets | 1 cup poha + potato + vegetables | Cutlet size, oil absorption and vegetable mix vary |
| 23 | Besan Toast | `besan-toast` | 2 | 4 toasts | 2 toasts | ½ cup besan + bread slices; slice count implicit | Bread count not stated; oil missing |
| 24 | Ragi & Vegetable Dosa | `ragi-vegetable-dosa` | 2 | 6 dosas | 3 dosas | 1 cup ragi flour + vegetables + water | Water approximate; dosa size varies |
| 25 | Sprouted Kala Chana Chaat Bowl | `sprouted-kala-chana-chaat` | 2 | 2 bowls | 1 bowl | 1.5 cups sprouts + vegetables | Sprout weight after steaming varies |
| 26 | Palak Paneer (No-Cream) | `palak-paneer` (existing) | 2 | Existing: 2 servings | 1 serving | Existing recipe data | No new yield; existing nutrition remains |
| 27 | Maharashtrian Bharli Vangi | `bharli-vangi` | 2 | 2 servings (6–8 small brinjals) | 3–4 brinjals | 6–8 small brinjals + filling | Brinjal size range; existing small-brinjal piece evidence is 21 g but count range is not a weight guarantee |
| 28 | Sprouted Matki Usal | `sprouted-matki-usal` | 2 | 2 bowls (about 3 bowls if served as side) | 1 bowl | 1.5 cups sprouts + onion/tomato | Sprout weight and portion size vary |
| 29 | Soya Chunk Pulao | `soya-chunk-pulao` | 3 | 3 plates | 1 plate | 1 cup soya chunks + 1 cup rice | Soya chunk size/absorption varies |
| 30 | Dahi Tadka | `dahi-tadka` | 2 | 2 bowls (side curry) | 1 bowl | 1.5 cups curd + tempering | Curd weight and water release vary; side not main meal |
| 31 | Maharashtrian Thecha | `maharashtrian-thecha` | 10 | 100 g condiment (about 10 × 10 g) | 10 g | 10–12 chillies + 12–15 garlic + peanuts | Chilli/garlic sizes and crushing loss vary |
| 32 | Raw Mango & Mint Chutney | `raw-mango-mint-chutney` | 10 | 150 g condiment (about 10 × 15 g) | 15 g | ½ cup raw mango + mint + spices | Raw mango weight and water vary |
| 33 | Roasted Flaxseed & Garlic Chutney | `flaxseed-garlic-chutney` | 12 | 120 g dry powder (about 12 × 10 g) | 10 g | ½ cup flaxseed + 1 tbsp sesame + garlic | Grinding loss and seed weight vary |
| 34 | Masala Chaas | `masala-chaas` (existing) | 2 | Existing: 2 servings (about 500 ml) | 1 glass (250 ml) | Existing recipe data | No new yield; existing nutrition remains |
| 35 | Poha Chivda | `poha-chivda` | 5 | 250 g snack (about 5 × 50 g) | 50 g | 2 cups thin poha + peanuts + chana dal | Roasting oil adds weight; final volume/weight varies |
| 36 | Corn & Cheese/Paneer Tikki | `corn-cheese-tikki` | 2 | 6 tikkis | 3 tikkis | 1 cup corn + paneer + besan | Tikki size, oil brushing and pan-fry absorption vary |
| 37 | Masala Makhana | `masala-makhana` | 4 | 4 snack servings (about ½ cup each) | ½ cup | 2 cups makhana + ghee/spices | Makhana weight per cup and roasting loss vary |
| 38 | Banana Oat Pancakes | `banana-oat-pancakes` | 2 | 6 small pancakes | 3 pancakes | 1 banana + ½ cup oats + ½ cup milk | Banana size, batter thickness and pancake size vary |
| 39 | Dates & Dry Fruit Barfi | `dates-dry-fruit-barfi` | 10 | 20 pieces | 2 pieces | 1.5 cups dates + 1 cup nuts/seeds | Piece size and dates weight vary; batch yield needs approval |
| 40 | Badam Milk | `badam-milk` | 2 | 2 glasses (about 500 ml) | 1 glass (250 ml) | 2 cups milk + almonds | Milk cup capacity and serving glass size vary |

## 3. Measurement conversion register

The existing resolver already enforces: mass units exact; tsp/tbsp use metric spoon definitions; cup/katori/glass require explicit capacity; volume→mass requires ingredient-specific density; piece/clove/packet require piece mass; unknown stays unresolved. `DEFAULT_MEASUREMENT_CATALOG` currently has no household capacities, so every `cup` line resolves to `grams: null` with `reasonKind: "capacity"`.

### 3.1 Existing evidence available for reused ingredients

| Ingredient | Existing evidence | Confidence | Notes |
|---|---|---|---|
| water | density 1 g/ml | verified | Only verified density; not a cup size |
| egg | piece mass 50 g | verified | Not used in new vegetarian recipes |
| bread | piece mass 28 g | verified | Generic bread, not whole-wheat bread |
| spring-onion | piece mass 15 g | verified | — |
| cheese | piece mass 28 g | verified | Processed cheese slice, not paneer |
| garlic | piece mass 3 g clove | estimated | 12–15 cloves convert with caution |
| curry-leaves | piece mass 0.2 g | estimated | — |
| green-chili | avg piece 5 g | legacy estimated | Supports #31 chilli count, but 10–12 chillies vary |
| brinjal | piece mass 250 g (generic) + size evidence small 21 g | estimated/verified size | Generic value is not appropriate for small brinjal; use small-size evidence only when size is specified |
| lemon, onion, tomato, potato, carrot, capsicum, banana | avg piece weights | legacy estimated | Useful for count-based produce; not verified |
| drumstick, chaat-papdi, pani-puri-shells, noodles packet | piece masses | estimated | Not needed for most new recipes |
| Existing spices/oils/flours | densities in `DENSITY_EVIDENCE` (e.g. besan, atta? verify) | mostly estimated | Estimated densities are ingredient-specific, not universal cup/tbsp values; still need an explicit cup capacity for cup lines |

### 3.2 Required household measurements and status

Status meanings: **E** = ingredient-specific evidence exists (may be estimated); **S** = source lookup required before use; **U** = keep unresolved because no defensible conversion is available yet. A cup capacity must be explicit and approved (for example a stated mL capacity in the recipe/catalog); no silent 240/250 mL assumption is made here.

| Ingredient / measure | Recipes needing it | Required conversion | Status | Required evidence / action |
|---|---|---|---|---|
| dried white peas, cup | #1 | cup → g (dried) | S | USDA household weight or dry pea density; explicit cup capacity |
| whole green moong, cup | #2 | cup → g (raw whole) | S | USDA/FDC household weight; explicit cup capacity |
| moong dal, cup | #21 | cup → g (raw split) | S | FDC household weight; existing density may be insufficient without cup capacity |
| moong sprouts, cup | #3 | cup → g (raw sprouts) | S | USDA sprout cup weight; state raw |
| sprouted black chickpeas / matki, cup | #25, #28 | cup → g (sprouted) | S | FDC/IFCT sprouted cup weight; state raw |
| chana dal, cup/tbsp | #14 | cup/tbsp → g (dry) | S | FDC household weight/density |
| roasted chana dal, cup/tbsp | #35 | cup/tbsp → g (roasted) | S | FDC/IFCT household weight |
| cooked rice, cup | #4 | cup → g (cooked) | S | USDA cooked rice cup weight; never use raw rice density |
| raw rice, cup | #15, #29 | cup → g (raw) | S | FDC household weight; explicit cup capacity |
| oats, cup | #10, #38 | cup → g (rolled oats) | S | USDA cup weight; not a universal flour cup |
| poha, cup | #22, #35 | cup → g (flattened rice) | S | FDC/IFCT household weight; thin vs thick poha |
| atta, cup | #6, #16 | cup → g (flour, spooned vs packed) | S | FDC flour cup weight; specify loose/spooned, not packed |
| besan, cup | #23 | cup → g (flour) | S | FDC/IFCT cup weight; existing estimated density is not sufficient alone |
| ragi flour, cup | #24 | cup → g (flour) | S | IFCT/FDC cup weight |
| soya chunks, cup | #29 | cup → g (dry) | S | Label/FDC cup weight; product density varies |
| sweet corn, cup | #19, #36 | cup → g (cooked/raw) | S | USDA cup weight; specify cooked vs raw |
| curd, cup | #30 | cup → g (dairy curd) | S | FDC/IFCT cup weight; density may differ by fat |
| milk, cup | #17 hold, #18, #38, #40 | cup → ml → g | S | Explicit cup capacity (mL) + milk density 1.02 estimated; label cup size if using US/metric |
| water, cup | #24 | cup → ml → g | S/U | Density verified at 1 g/ml, but **cup capacity is still not defined**; must approve explicit cup capacity or keep unresolved |
| ghee/oil, tbsp/tsp | many | spoon → ml → g | E/S | Existing estimated densities for oil/ghee; spoon definitions metric; label if using measured spoon |
| spices/seeds, tsp/tbsp | many | spoon → g | S | Need ingredient-specific density or label spoon weight; no universal 5 g/tsp or 15 g/tbsp |
| cocoa powder, tbsp | #7 | tbsp → g | S | FDC household weight/density |
| peanut butter, tbsp | #7 | tbsp → g | S | FDC/label weight |
| jaggery, cup/tbsp | #27, #40 | cup/tbsp → g | S | FDC/IFCT weight; grated vs solid block differs |
| honey, tbsp | #38, #40 | tbsp → g | S | FDC density/weight |
| dates, cup/count | #7, #39 | cup/count → g | S | Pitted date piece mass; cup weight |
| almonds/walnuts/pistachios, cup/count | #7, #18, #39, #40 | cup/count → g | S | FDC cup weight and piece mass; shelled vs unshelled |
| seeds (sesame/flax/pumpkin/sunflower), tbsp/cup | #2, #6, #27, #33, #39 | spoon/cup → g | S | FDC household weight; whole vs ground |
| dry coconut, tbsp/cup | #27, #35 | spoon/cup → g | S | FDC dried coconut weight; not raw coconut |
| makhana, cup | #37 | cup → g | S/U | Verify FDC/IFCT household weight; if no record, keep unresolved |
| amla, count/cup | #8 | count/cup → g | S | IFCT/FDC piece mass and cup weight |
| raw mango, cup | #32 | cup → g | S | IFCT/FDC cup weight; chopped vs grated |
| napa cabbage, count/cup | #5 | piece mass and cup → g | S | FDC napa cabbage weight; one cabbage varies widely |
| betel leaf, count | #17 hold | count → g | U | No defensible piece mass identified; keep unresolved/hold |
| mango pulp, cup | #17 hold | cup → g/ml | S/U | Label or FDC; sweetened vs unsweetened varies |
| milk powder, tbsp | #17 hold | tbsp → g | S | FDC/label scoop weight; skim vs full fat |
| almond milk, cup | #38, #40 optional | cup → ml → g | S | Label density and explicit cup capacity |
| fruit salt / baking powder, tsp | #2, #6, #38 | tsp → g | S | Product label weight or verified density; no baking-powder assumption for fruit salt |
| salt/rock salt/black salt, tsp | multiple | tsp → g | S | Ingredient-specific density/label; crystal size changes weight |
| red chilli, bay leaf, cloves, cardamom, saffron, betel leaf, dried rose petals | #11, #14, #17 hold, #18, #29, #30, #39 | count/pinch/tsp → g | S/U | Piece mass or label weight; saffron strand weight and bay leaf vary; unavailable stays unresolved |
| all other new spices (ajwain, fennel, coriander seeds, fenugreek, gochugaru, amchur, goda masala, dry ginger, ginger-chilli paste, oregano, chilli flakes, tamarind powder) | #5, #8, #14, #15, #16, #22, #27, #28, #36, #40 | tsp/tbsp → g | S | Need source density or label; composite pastes/blends require recipe or label basis |

### 3.3 Distinctions that must remain explicit

- **Dry vs cooked:** `rice` vs `cooked-rice`; `chana-dried`/`chana-dal` vs cooked; `whole-green-moong` vs `moong-sprouts`. Do not borrow a raw density for a cooked line.
- **Whole vs ground:** coriander seeds vs coriander powder; cardamom pods vs ground; flax whole vs ground; sesame whole vs tahini/powder. Density and cup weight differ.
- **Packed vs loosely filled:** flour cup weights must state spooned/loose vs packed; default to loosely spooned and level. No packed cup assumptions.
- **Weight vs volume:** ml lines remain ml; only convert to grams with ingredient density. Do not convert oil ml to grams with water density.
- **Edible portion vs whole-food weight:** brinjal/banana/amla/betel/cabbage piece weights must state edible portion; peels/seeds/core not assumed edible unless record says so. Existing `edible-portions` evidence, if used, must be explicit.
- **No universal cup/tbsp gram assumptions:** no 1 cup = 200 g flour, 1 tbsp = 15 g, 1 tsp = 5 g, or 1 cup = 240/250 mL without an approved explicit capacity and ingredient evidence.
- If evidence cannot support a conversion, keep `grams: null` and surface partial/unavailable nutrition; do not invent.

## 4. Nutrition provenance

### 4.1 Source policy (D-09)

| Source | Identity and permission check | Use in this project |
|---|---|---|
| USDA FoodData Central (FDC) | U.S. Department of Agriculture, Agricultural Research Service; data are public domain / CC0 1.0. FDC asks for source credit; no permission required. Suggested citation: U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov. | Primary source for new ingredient values where a matching food and state exists (Foundation/SR Legacy/FNDDS/Branded as appropriate). Record release/date, FDC ID, food state and basis. |
| IFCT 2017 (Indian Food Composition Tables) | National Institute of Nutrition, ICMR, Hyderabad; copyright 2017. Personal use with acknowledgment allowed; electronic storage or reproduction for a product requires prior written permission from NIN. | Do not copy values into app data without written permission/attribution confirmation. Until then, mark IFCT-only items unavailable or use FDC if an equivalent exists. |
| Product labels | Manufacturer/pack label for brand-dependent composites (hing, goda masala, fruit salt, baking powder, chocolate, gulkand, rose syrup, almond milk, peanut butter, whole-wheat bread, mango pulp, milk powder). | Use only when a specific product label is captured; record brand, serving basis and label date. Do not generalize a label to all brands. |
| Recipe composite estimate | Calculated from component ingredients for `ginger-chilli-paste` (and only if component ratio is approved). | Mark estimated; otherwise unavailable. Do not call it a measured value. |

Required nutrients for the current schema: energy (kcal), protein (g), carbohydrate (g), fat (g), fibre (g). Additional nutrients requested (total sugars, saturated fat, sodium) are **not currently in `Ingredient.nutritionPer100` or the `Nutrition` type**. They are recorded here as availability only; adding them requires a separate schema decision (D-18).

### 4.2 Ingredient-level coverage status

Legend: **A** = FDC public-domain record expected/available after lookup (verify exact state); **L** = product label or approved composite required; **U** = unavailable until verified; **N/A** = not a meaningful nutrient for that ingredient (e.g. fibre in salt). All existing ingredients keep their current catalog values, marked **E** = legacy catalog estimate with no per-record source metadata; Stage C does not rewrite them.

| Ingredient group | Energy / protein / carbs / fat | Fibre | Total sugars | Saturated fat | Sodium | Source status / notes |
|---|---|---|---|---|---|---|
| Existing ingredients used by proposed recipes (all 95 remain) | E | E or missing if catalog omitted | Not stored | Not stored | Not stored | Legacy values only; no new provenance audit in this stage |
| Pulses/grains: `dried-white-peas`, `whole-green-moong`, `chana-dal`, `roasted-chana-dal`, `cooked-rice`, `ragi-flour` | A | A (verify each record) | A | A | A | FDC primary; cooked vs raw state critical |
| Sprouts: `moong-sprouts`, `sprouted-black-chickpeas`, `sprouted-moth-beans` | A/U | A/U | A/U | A/U | A/U | FDC raw sprouts for moong; kala chana/matki sprout records may need verification; if not found, U |
| Seeds/nuts: `sesame-seeds`, `flaxseeds`, `pumpkin-seeds`, `sunflower-seeds`, `almonds`, `walnuts`, `pistachios` | A | A | A | A | A | FDC whole/kernel records; distinguish whole vs ground |
| Dried fruit: `dates`, `raisins` | A | A | A | A | A | FDC pitted dates/raisins |
| `dry-coconut` | A | A | A | A | A | FDC dried coconut; not raw coconut |
| `makhana` | U | U | U | U | U | Verify FDC/IFCT record; if absent, keep unavailable |
| `cocoa-powder`, `peanut-butter` | A | A (cocoa) / A (peanut butter) | A | A | A | FDC unsweetened cocoa/smooth peanut butter; check label if sweetened |
| `amla`, `raw-mango` | A/U | A/U | A/U | A/U | A/U | IFCT likely but permission needed; use FDC if equivalent; else U |
| `napa-cabbage` | A | A | A | A | A | FDC raw napa cabbage |
| `betel-leaf`, `dried-rose-petals` | U | U | U | U | U | Verify source; currently unavailable |
| `mango-pulp` | A/L | A/L | A/L | A/L | A/L | FDC/IFCT or label; sweetened vs unsweetened changes sugars |
| `milk-powder`, `hung-curd` | A | A | A | A | A | FDC milk powder/strained yogurt; skim vs full fat matters |
| `almond-milk` | L/A | L/A | L/A | L/A | L/A | Label preferred; FDC unsweetened almond milk if exact |
| `whole-wheat-bread` | L/A | L/A | L/A | L/A | L/A | Label or FDC; brand varies |
| `fruit-salt`, `baking-powder` | L | N/A | L | N/A | L | Product label; baking powder starch may carry wheat |
| `jaggery`, `honey` | A/U | A/U | A/U | A/U | A/U | Honey FDC; jaggery IFCT permission or FDC/label; else U |
| `rock-salt`, `black-salt` | N/A (energy/macros 0 or label) | N/A | N/A | N/A | L | Sodium from label/standard; rock salt vs black salt differ |
| Whole spices/seeds/herbs: `hing`, `ajwain`, `bay-leaf`, `cardamom`, `cloves`, `coriander-seeds`, `fenugreek-seeds`, `dry-red-chilli`, `gochugaru`, `fennel-seeds`, `amchur`, `dry-ginger-powder`, `oregano`, `chilli-flakes`, `tamarind-powder`, `saffron` | A/L/U | A/L/U | A/L/U | A/L/U | A/L/U | FDC for most whole spices; hing/goda/amchur/gochugaru/tamarind powder verify; hing label required |
| `goda-masala`, `ginger-chilli-paste`, `gulkand`, `rose-syrup`, `chocolate` | L/U | L/U | L/U | L/U | L/U | Composites: label or approved recipe composition; chocolate brand/type varies; unavailable until specified |

### 4.3 Recipe-level provisional coverage (not calculated totals)

No recipe total is provided in Stage C: the new ingredient values and cup/spoon conversions are not yet approved/fetched. Implementer must calculate only after data is entered and must mark gaps. Status below is the expected result **before** new conversion evidence is added:

| # | Recipe | Expected macro coverage after FDC/label lookup | Main blockers / partial or unavailable reasons |
|---|---|---|---|
| 1 | Ragda Chaat | Partial | Dried white peas cup→g; topping quantities missing; some existing values legacy E |
| 2 | Whole Green Moong Dhokla | Partial/unavailable | Moong cup, fruit-salt label, hing composite label, sesame tbsp; water amount missing |
| 3 | Paneer & Sprouts Sandwich | Partial | Sprouts cup→g; bread slice count; hung curd optional label |
| 4 | Paneer Bhurji Rice & Raita | Partial | Cooked rice cup→g; cucumber ambiguity; existing values E |
| 5 | Quick Homemade Kimchi | Partial | Napa piece/cup; gochugaru tbsp; soy sauce + salt; composite label absent |
| 6 | No Maida No Yeast Bread | Partial | Atta cup, flax/sesame/sunflower spoons, baking powder label, jaggery optional |
| 7 | Choco-Nut Energy Balls | Partial | Dates/nuts cup/count, cocoa tbsp, peanut butter tbsp; ball yield estimate |
| 8 | Instant Amla Candy | Partial/unavailable | Amla count/cup (IFCT permission/FDC), dry ginger tsp, batch sweetener conversion; black salt sodium label |
| 9 | Vrat Sabudana Khichdi | Partial | Raw sabudana quantity estimate, rock salt tsp; peanuts/potato existing E |
| 10 | High-Fiber Oats Chilla | Partial | Oats cup→g; vegetable ambiguity; high-fibre tag cannot be claimed until fibre available |
| 11 | Malai Chole | Partial | Chickpeas cup→g, bay leaf/cardamom piece/spoon, amla optional unavailable |
| 12 | Amritsari Paneer Bhurji | Partial | Existing paneer/curd/besan E; Kashmiri chilli mapping; salt unspecified |
| 13 | Aloo Tikka Masala | Partial | Existing potato/curd/tomato E; missing turmeric/salt/water quantities |
| 14 | Instant Sambhar Premix | Partial | Chana dal/coriander/fenugreek/dry chilli/tamarind powder conversions; hing label; premix yield estimate |
| 15 | Maharashtrian Masala Khichdi | Partial | Rice/moong cup, peas cup, goda masala label/composite; existing values E |
| 16 | Layered Matar Kachori | Partial | Atta cup, fennel tsp, amchur tsp, ginger-chilli paste tsp/composite; oil estimate; deep-fry absorption uncertain |
| 17 | Kulfi (5 variants) | Unavailable / hold | Flavour quantities missing; milk-powder/cardamom/saffron/rose/mango/paan/chocolate data and conversions incomplete |
| 18 | Shahi Tukda Rolls | Partial | Milk cup, almonds/pistachios count/cup, cardamom/saffron; bread/paneer existing E |
| 19 | Crispy Corn Chaat | Partial | Sweet corn cup→g; coating/chaat masala existing E |
| 20 | Masala Peanuts | Partial | Peanut cup→g, oil quantity missing, deep-fry absorption |
| 21 | Stuffed Moong Dal Chilla | Partial | Moong dal cup, stuffing vegetable quantities; paneer existing E |
| 22 | Poha Cutlets | Partial | Poha cup, amchur tsp, ginger-chilli paste tsp; vegetable amount ambiguous; air-fry method |
| 23 | Besan Toast | Partial | Besan cup (existing density not enough), ajwain tsp, oil estimate; bread slice count |
| 24 | Ragi & Vegetable Dosa | Partial | Ragi cup, water cup capacity unresolved; vegetable amount |
| 25 | Sprouted Kala Chana Chaat | Partial | Sprouted kala chana cup; black salt tsp; sprout nutrition record verify |
| 26 | Palak Paneer (reuse) | Existing calculated E | Existing nutrition: 466 kcal, 26 g protein, 17 g carbs, 34 g fat, 4.1 g fibre per serving (computed at 2 servings; legacy estimated availability) |
| 27 | Bharli Vangi | Partial | Brinjal count/weight range, sesame tsp, goda masala label, jaggery tsp, dry coconut tbsp; existing values E |
| 28 | Sprouted Matki Usal | Partial | Sprouted matki cup, goda masala label, hing label; existing values E |
| 29 | Soya Chunk Pulao | Partial | Soya chunks cup, rice cup, bay leaf/cloves count; soya chunks existing E |
| 30 | Dahi Tadka | Partial | Curd cup, dry red chilli count, hing label; existing values E |
| 31 | Maharashtrian Thecha | Partial | Green chilli piece mass estimated, garlic clove estimated, peanut existing E; yield estimate |
| 32 | Raw Mango Mint Chutney | Partial/unavailable | Raw mango cup (IFCT/FDC), black salt label, jaggery optional; yield estimate |
| 33 | Flaxseed Garlic Chutney | Partial | Flax cup, sesame tbsp; garlic existing E; grinding loss uncertain |
| 34 | Masala Chaas (reuse) | Existing calculated E | Existing nutrition: 64 kcal, 4 g protein, 5 g carbs, 3 g fat, 0.3 g fibre per serving (legacy estimated availability) |
| 35 | Poha Chivda | Partial | Poha cup, roasted chana dal cup, raisins/dry coconut spoons, amchur tsp; oil absorption uncertain |
| 36 | Corn & Cheese/Paneer Tikki | Partial | Corn cup, oregano/chilli flakes tsp, oil estimate; paneer/cheese choice changes fat |
| 37 | Masala Makhana | Partial/unavailable | Makhana cup and nutrition record unavailable until verified; black salt label; ghee existing E |
| 38 | Banana Oat Pancakes | Partial | Oats cup, milk cup capacity, baking powder label, almond milk optional label; banana size varies |
| 39 | Dates & Dry Fruit Barfi | Partial | Dates/nuts/seeds cup conversions, cardamom tsp; piece yield estimate |
| 40 | Badam Milk | Partial | Milk cup capacity, almonds count/cup, jaggery/honey spoon, almond milk optional label, saffron/cardamom pinch/tsp |

### 4.4 Rules for implementation

- Calculate a recipe total only when every included line resolves to grams and every resolved ingredient has composition; otherwise return partial/unavailable with the existing availability contract.
- Never use a fallback 0 as evidence of zero; do not rank high-protein or low-calorie from unavailable values.
- Keep optional ingredients excluded/included consistently with existing `includedOptionalIds` behavior.
- Record source, FDC ID/release (or label brand/date), food state, measurement basis and confidence per new nutrient value.
- Do not label any recipe sugar-free, low-calorie, high-protein or high-fibre without calculated evidence.

