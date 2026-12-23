# RUCHI — Stage C Recommendation Integration Plan

Status: **Proposal only. No recommendation, schema, planner or policy file was changed.**
Goal: include the new recipes without presenting condiments, premixes or sides as complete meals and without weakening allergy/diet hard gates.

## 1. Current catalog categories and gaps

`RecipeCategory` currently has five values: `breakfast`, `lunch`, `dinner`, `snack`, `drink`. These drive Discover meal shelves (`taxonomy.ts`), search boosts (`search.ts`), Meal Planner/ThaliBuilder slots, and Grocery exclusions.

Gaps found:

| Needed distinction | Current support | Risk |
|---|---|---|
| Main meals | `lunch`/`dinner` | Works |
| Breakfasts | `breakfast` | Works |
| Snacks | `snack` | Works, but desserts and condiments also fall here |
| Side dishes | None (would be `lunch`/`dinner` or `snack`) | Dahi Tadka could be planned/recommended as a main meal |
| Condiments | None | Kimchi, Thecha, chutneys could be recommended as complete meals |
| Premixes | None | Sambhar premix could be recommended as a meal |
| Beverages | `drink` | Works; existing drinks remain eligible as today |
| Desserts | None (usually `snack`) | Cannot distinguish dessert from savoury snack; nutrition/claim risk |

`matchRecipes()` loops every recipe in `RECIPES`, applies diet/allergy policy, then scores all matches. `nearRecipes()` and `chooseForMe()` derive from `matchRecipes()`. Therefore adding condiments/premixes to `RECIPES` would make them eligible complete-meal recommendations immediately. Meal Planner slot pools and the fallback pool also can choose any recipe in `safePool`, so role exclusion must exist there too.

## 2. Smallest necessary change: optional `mealRole`

Add one optional field to `Recipe` and `recipeSchema`:

```ts
mealRole?:
  | "complete"      // default when omitted; existing behavior
  | "breakfast"
  | "snack"
  | "side"
  | "condiment"
  | "premix"
  | "beverage"
  | "dessert";
```

- Existing 173 recipes omit `mealRole` and are treated exactly as today (`complete`). No existing category, tag or ranking changes.
- New recipes set `mealRole` explicitly. Category remains the existing five values for Discover/taxonomy compatibility: condiments/premixes use `snack`; desserts use `snack`; Dahi Tadka uses `lunch` (or `dinner`) but `mealRole: "side"`; drinks use `drink`.
- No new `RecipeCategory` value is required, avoiding breakage in every category switch/filter.

### 2.1 Eligibility policy

| `mealRole` | Search / detail / cookbook | Discover shelves | Primary recommendations (`matchRecipes`, `nearRecipes`, `chooseForMe`) | Meal Planner main slots | ThaliBuilder |
|---|---|---|---|---|---|
| missing / `complete` | Yes | Yes | Yes | Yes | Yes |
| `breakfast` | Yes | Breakfast | Yes | Breakfast | Where matching |
| `snack` | Yes | Snacks | Yes (as today for snacks) | Snacks slot only | Snacks/side slots if matching |
| `beverage` | Yes | Drinks | Yes (existing drink behavior preserved) | No main slot | Drink slot if present |
| `dessert` | Yes | Snacks/Discover | Yes as snack/dessert only if owner wants; no low-calorie claim | Snacks slot only if allowed | No main slot |
| `side` | Yes | Where matching | **No** | **No** main slot | Yes, as a component (e.g. curry/side slot) |
| `condiment` | Yes | Labeled only; not “meal” | **No** | **No** (not even snack slot) | No as complete meal; optional condiment slot not in scope |
| `premix` | Yes | Labeled only | **No** | **No** | No |

Recommended exclusion predicate in `matchRecipes()` before scoring:

```ts
if (r.mealRole === "condiment" || r.mealRole === "premix" || r.mealRole === "side") continue;
```

This automatically removes them from `recommend`, `nearRecipes` and `chooseForMe`. Existing recipes are unaffected. `filterRecipes`/`searchRecipes` can still find them by name/ingredient; the card/detail must show role/category clearly so a condiment is not mistaken for a meal. Optionally add a shared helper `isCompleteMealEligible(r)` and use it in:
- `src/lib/engine/match.ts` (`matchRecipes`).
- `src/lib/household/planner.ts` (slot pool and fallback).
- `src/components/screens/MealPlannerScreen.tsx` (`safePool` candidate and fallback filters).
- `src/components/screens/ThaliBuilderScreen.tsx` (curry slot includes sides only; excludes condiment/premix).
- `src/components/screens/GroceryScreen.tsx` (batch recipe picker) if it should exclude condiments/premixes from batch cooking; search/detail remain available.

Search queries like “thecha” or “sambar premix” still return the recipe, with an explicit role label; that is not a complete-meal recommendation. Discover should not create a shelf that implies a condiment is a main dish; if shown under Snacks, label it “Condiment”/“Premix”.

## 3. Proposed role classification for the 40 candidates

| # | Stable ID | `category` | `mealRole` | Reason |
|---|---|---|---|---|
| 1 | `ragda-chaat` | snack | snack | Chaat/snack; not main meal |
| 2 | `whole-green-moong-dhokla` | breakfast | breakfast | Breakfast/snack; complete light meal |
| 3 | `paneer-sprouts-sandwich` | breakfast | breakfast | Complete breakfast |
| 4 | `paneer-bhurji-rice-raita` | lunch | complete | Complete main meal |
| 5 | `quick-homemade-kimchi` | snack | condiment | Condiment; must not be complete meal |
| 6 | `no-maida-no-yeast-bread` | breakfast | breakfast | Bread component/breakfast; not a complete meal alone but existing bread-like recipes are breakfast; owner may choose side |
| 7 | `choco-nut-energy-balls` | snack | snack | Snack/dessert; no sugar-free/low-calorie claims |
| 8 | `instant-amla-candy` | snack | snack | Snack/dessert; no sugar-free claims |
| 9 | `vrat-sabudana-khichdi` | breakfast | complete | Fasting meal; complete |
| 10 | `high-fiber-oats-chilla` | breakfast | breakfast | Complete breakfast |
| 11 | `malai-chole` | lunch | complete | Main meal |
| 12 | `amritsari-paneer-bhurji` | lunch | complete | Main meal (serve with bread/rice; recipe itself is a main protein dish) |
| 13 | `aloo-tikka-masala` | lunch | complete | Main meal |
| 14 | `instant-sambhar-premix` | snack | premix | Premix; never a complete meal |
| 15 | `maharashtrian-masala-khichdi` | lunch | complete | One-pot main meal |
| 16 | `layered-matar-kachori` | snack | snack | Snack; not a main meal |
| 17 | five `kulfi-*` | snack | dessert | Held; dessert, not low-calorie when eventually published |
| 18 | `shahi-tukda-rolls` | snack | dessert | Dessert |
| 19 | `crispy-corn-chaat` | snack | snack | Snack |
| 20 | `masala-peanuts` | snack | snack | Snack |
| 21 | `paneer-stuffed-moong-dal-chilla` | breakfast | breakfast | Complete breakfast |
| 22 | `poha-cutlets` | snack | snack | Snack |
| 23 | `besan-toast` | breakfast | breakfast | Breakfast |
| 24 | `ragi-vegetable-dosa` | breakfast | breakfast | Breakfast |
| 25 | `sprouted-kala-chana-chaat` | snack | snack | Chaat/snack |
| 26 | `palak-paneer` | existing | missing (complete) | Existing recipe unchanged |
| 27 | `bharli-vangi` | lunch | complete | Main meal with bread/rice |
| 28 | `sprouted-matki-usal` | lunch | complete | Main meal/side; classify complete if served as usal; owner may choose side |
| 29 | `soya-chunk-pulao` | lunch | complete | One-pot main meal |
| 30 | `dahi-tadka` | lunch | side | Side curry; not complete alone |
| 31 | `maharashtrian-thecha` | snack | condiment | Condiment |
| 32 | `raw-mango-mint-chutney` | snack | condiment | Condiment |
| 33 | `flaxseed-garlic-chutney` | snack | condiment | Condiment/dry powder |
| 34 | `masala-chaas` | existing | missing (complete) | Existing recipe unchanged |
| 35 | `poha-chivda` | snack | snack | Snack |
| 36 | `corn-cheese-tikki` | snack | snack | Snack |
| 37 | `masala-makhana` | snack | snack | Snack |
| 38 | `banana-oat-pancakes` | breakfast | breakfast | Breakfast |
| 39 | `dates-dry-fruit-barfi` | snack | dessert | Dessert; no zero-sugar/low-calorie claim |
| 40 | `badam-milk` | drink | beverage | Drink; existing drink eligibility preserved |

Notes for owner decisions:
- #6 bread and #12 paneer bhurji are components alone; existing catalog treats similar bread/curry recipes as breakfast/lunch. They may be recommended with a “serve with” hint, but the role stays `breakfast`/`complete` unless owner prefers `side`.
- #17 is held; no role is active until approved.
- Excluding `side` from primary recommendations (D-07) would hide #30 Dahi Tadka from “Let RUCHI choose” but still allow it in ThaliBuilder as a side; if owner wants sides recommended as main meals, change D-07 explicitly.

## 4. High-protein and calorie-conscious behavior

- **High-protein tag:** apply only when calculated protein is available and **≥15 g per serving**. Never copy a source heading or trust an untagged/unavailable estimate. Existing 61 high-protein-tagged recipes stay unchanged; do not pre-tag new recipes before calculation. After nutrition import, audit the tag threshold against calculated values and remove/avoid unsupported tags.
- **Ranking:** `match.ts` already gives protein ranking points only when protein is available (`isNutrientAvailable`); preserve this. Unavailable protein must never become 0 g evidence.
- **Calorie-conscious:** there is no calorie filter in the current catalog/search. Do not add a new calorie filter in this import unless separately approved. Show kcal only with availability; recipes with unresolved lines show partial/unavailable, not a fabricated total. Never label desserts, fried snacks or dry-fruit sweets low-calorie or sugar-free.
- **High-fibre:** only after calculated fibre is available; `high-fiber-oats-chilla` cannot be tagged high-fibre before the calculation.
- **Probiotic / digestion / detox:** do not add these claims for kimchi, chaas or any new recipe without evidence; existing `masala-chaas` is unchanged.

## 5. Allergy and dietary hard exclusions

Preserve existing fail-closed behavior:

- `matchRecipes` applies `evaluateRecipe` (diet + allergens + review status) before any role filter. Do not bypass it for new recipes.
- New ingredient allergen mappings (see canonical register): milk (paneer, curd, ghee, butter, cream, milk, milk powder, hung curd), wheat (bread, whole-wheat bread, atta, maida, rava, soy sauce, composite hing, possible baking-powder starch), peanut (peanuts, peanut butter, masala peanuts, chivda), tree nut (almonds, walnuts, pistachios, cashew, coconut, dry coconut, almond milk, possible chocolate), sesame (sesame seeds, possible goda masala), soy (soy sauce, soya chunks, possible chocolate), mustard (mustard seeds/oil, sambar powder, possible goda masala), generic oil fail-closed for peanut/sesame/mustard allergies.
- Composite ingredients (`hing`, `goda-masala`, `chocolate`, `baking-powder`) fail closed until a label/standard composition is recorded.
- Substitutions must be explicit in recipe `substitutions` with the existing `substitutionAllowed` safety check. Do not silently swap dairy milk/almond milk, peanut butter/seed butter, paneer/cheese, wheat/other flour, or baking soda/fruit salt.
- Search and Discover must apply the same policy; role exclusion must never widen allergy/diet access.
- Image recognition must never be used to declare a recipe allergen-free.

## 6. Search and Discover integration

- Add stable IDs and names/aliases for the 37 ready recipes; no duplicate IDs. Common names should include the corrected dish names (e.g. standalone Sabudana Khichdi, Roasted Poha Chivda, Dates & Dry Fruit Barfi, Badam Milk). Do not add misleading aliases such as `lotus seeds` for makhana or `peanut curd` for sabudana khichdi.
- `searchRecipes` can return condiments/premixes/sides by explicit query; display their `mealRole` label and do not place them in complete-meal shelves as “dinner”.
- Discover `high-protein` shelf uses calculated protein only; no new shelf is required for condiments/premixes. If owner wants condiment/premix browsing, add a clearly labeled shelf later, not part of this import.
- `filterRecipes` category filters remain the existing five categories; role filtering is a separate predicate, not a new category. Do not break callers that switch on `RecipeCategory`.
- `MealPlannerScreen` `pickForSlot`/`replace` and `planner.ts` must filter the pool to complete-meal roles before fallback selection; otherwise the fallback `safePool.filter(!used)` can still pick a condiment/premix.
- ThaliBuilder’s curry matcher currently selects all `lunch`/`dinner`; exclude `condiment`/`premix` and allow `side` only in the side/curry component list, not as the only main.
- Grocery and completed-meal logging continue to use canonical recipes; condiments/premixes can be cooked/selected explicitly, but the primary meal planner must not add them.

## 7. Required tests (after approval)

1. Role exclusion unit tests: condiment/premix/side never appear in `matchRecipes`/`recommend`/`nearRecipes`/`chooseForMe`; existing recipes without `mealRole` do appear as before.
2. Planner tests: main slots and fallback never select condiment/premix/side; snack slot can select snack; Thali allows side in component slot.
3. Allergy/diet tests: milk, wheat, peanut, tree nut, sesame, soy, mustard and generic-oil cases fail closed for new recipes; review state still blocks; substitutions honor `substitutionAllowed`.
4. High-protein tests: unavailable protein earns no tag/points; tag only when available and ≥15 g; no source-heading tag.
5. Search tests: new names/IDs resolvable; `eno`/`fruit salt` route to fruit-salt; `baking soda` unchanged; `lotus seeds` does not resolve makhana; condiment query still finds recipe with role label.
6. Serving/yield tests: existing recipes unchanged at 2 servings; new recipes scale from their own baseline for 1/2/3/4/6; piece/batch/ml/g display correct.
7. Schema tests: all 37 recipes validate; held Kulfi variants are absent; optional `mealRole`/`yield` backward compatible.

## 8. Files/systems affected and backward compatibility

| File/system | Proposed change | Backward compatibility |
|---|---|---|
| `src/lib/types/index.ts`, `src/lib/data/schemas.ts` | Optional `mealRole`, optional `yield`; numeric `servings` | Existing data valid; default 2/complete |
| `src/lib/engine/match.ts` | Skip non-complete roles before scoring; keep allergy gate | Existing recipes unchanged |
| `src/lib/household/planner.ts`, `MealPlannerScreen.tsx`, `ThaliBuilderScreen.tsx` | Complete-role pool filtering; side component handling | Existing slots unchanged |
| `src/lib/engine/search.ts`, `taxonomy.ts` | Role-aware labels/exclusions; high-protein availability already enforced | Existing search/category behavior preserved |
| `src/lib/data/recipes*.ts` | Add 37 new recipes only; no edits to existing recipes | Additive |
| `src/lib/data/ingredients.ts`, `src/lib/food/allergens.ts` | New records + baking-soda alias fix + allergen mappings | Existing IDs/recipes unchanged except intentional ENO search behavior |

No parallel recommendation engine, catalog, or allergy policy is proposed. Implementation remains blocked pending D-01 to D-24 owner approval.

