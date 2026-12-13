# RUCHI — Phase 0 Product Architecture & Data Intelligence Audit

**Date:** 11 November 2026  
**Mode:** Audit only. No implementation, migrations, dependency changes, deployments, commits, or source edits.  
**Repository:** `/Users/madhu/Documents/ruchi`  
**Branch:** `main`  
**HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1`

---

## 1. Executive summary

RUCHI is a working, well-structured **single-page, local-first Indian cooking companion** with a curated recipe catalog, deterministic kitchen matching, step-by-step cooking, Gemini ingredient recognition, guest-first persistence, owner-partitioned local storage, and optional Supabase/Clerk identity infrastructure.

It is **not yet a nutritionist, diet planner, inventory manager, or personalized recommendation platform**. The current product can answer “what can I cook with these ingredients?” well. It cannot answer “what should I eat today to hit my protein and calorie targets, using what I bought, before it expires?”

The most serious findings are data-integrity issues, not missing features:

1. **53 recipes undercount nutrition because count-based foods without `avgPieceG` are converted at 1 gram per piece.** Bread, cheese, brinjal, papdi, pani-puri shells and others are affected. Example: `masala-egg-sandwich` counts 4 bread as 4 g.
2. **Serving scaling is internally inconsistent.** Non-scalable oil/spices are held fixed in nutrition/cost while the UI displays 1.5× above two servings. Calories per serving fall when the user scales up.
3. **All 163 stored nutrition snapshots exactly equal the engine’s own output**, and the test suite enforces that equality. The numbers are internally consistent but not independently verified or traceable to a source.
4. **Allergy data is modeled but never collected or enforced.** `prefs.allergies` exists; there is no allergy control and no filter in matching.
5. **The “AI recommendation” path is a stub.** `aiConfigured()` is hard-coded `false`; the only service returns `null`. Recommendation is 100% deterministic overlap scoring.
6. **Inventory is presence-only.** There are no quantities, purchases, batches, barcode scans, prices, consumption entries, or stock deduction. The cloud kitchen mirror stores only ingredient IDs, not expiry.
7. **Completion logging hard-codes one serving** and ignores the portion selected before cooking; cost comparison mixes per-serving cost with whole-recipe delivery cost.
8. **There is no diet planner or target model.** Fitness goal is stored and displayed but never used by recommendations or planning.

**Verdict:** The existing architecture can be extended without a rewrite, but the food/nutrition foundation must be corrected and sourced before any “professional nutritionist” claim, personalized target, or health-facing recommendation is shipped. Phase 1 should be a data-foundation phase, not a feature phase.

**Quality baseline:** `npx vitest run` → exit **0**, 73 test files passed / 1 skipped, 935 tests passed / 1 skipped. `npx tsc --noEmit` → exit **0**. `npx eslint src` → exit **0**. The suite is broad and disciplined, but it validates internal consistency, not nutrition truth.

---

## 2. Baseline, method, and evidence standard

### 2.1 Git baseline (before this audit report)

| Item | Value |
|---|---|
| Branch | `main` |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| Porcelain entries | 124 |
| Tracked modifications | 47 files |
| Untracked files | 103 |
| Staged changes | none |
| Stashes | none |

Existing work includes modified store/auth/screens files and untracked Clerk/owner-partitioning/scan/cooking-session files. All were preserved.

### 2.2 Read-only checks actually executed

| Check | Command | Exit | Result |
|---|---|---|---|
| Tests | `npx vitest run` | **0** | 73 passed / 1 skipped files; 935 passed / 1 skipped tests |
| Typecheck | `npx tsc --noEmit` | **0** | No type errors |
| Lint | `npx eslint src` | **0** | No errors |
| Dataset analysis | `npx tsx -e "…"` importing real catalogs | **0** | Counts and calculations below |
| Build | not run | — | Not needed for an audit; build writes `.next` |
| Database/SQL | not run | — | No migrations or SQL executed |

No files were modified by these checks. `tsconfig.tsbuildinfo` and `.next` are gitignored.

### 2.3 Evidence labels

- **Executed** — produced by running the real code/dataset in this audit.
- **Inspected** — verified by reading the cited source.
- **Inferred** — architectural consequence, explicitly labeled.

---

## 3. Actual existing architecture

### 3.1 Stack

| Layer | Implementation |
|---|---|
| Framework | Next.js 15 App Router, React 19, TypeScript |
| Styling / motion | Tailwind CSS 4, Framer Motion |
| Client state | Zustand 5 with custom `persist` storage |
| Local persistence | One `ruchi.store.v2` JSON envelope with owner partitions |
| Identity | Supabase Auth by default; Clerk optional behind an explicit development-only switch |
| Durable data | Supabase Postgres with RLS; migrations 0001–0007 |
| AI | Gemini 2.5 Flash / Flash-Lite server route for ingredient vision only |
| Notifications | Web Push, service worker, Supabase ledger/prefs, cron route |
| Mobile shell | Capacitor Android wrapper |
| Tests | Vitest, 74 files |

### 3.2 Runtime shape

- `src/app/page.tsx` returns `null`; the real shell is client-rendered.
- `src/lib/store/screens.ts` is a client-side screen router: `home`, `discover`, `kitchen`, `profile`, `meal`, `cooking`, `scan`.
- `src/middleware.ts` redirects any deep path to `/`; the app is intentionally a single-page surface.
- `src/components/SafeArea.tsx` owns boot/splash and the shell.
- `src/components/BottomNav.tsx` exposes Home, Discover, Scan, Kitchen, Profile.

**Consequence (inferred):** browser back/forward and shareable screen URLs are not supported. This is acceptable for a Capacitor-style app but conflicts with a web-first product with plans, recipes, and purchase history that users may expect to link to.

### 3.3 Persistence and identity boundaries

- `src/lib/store/persistence/owner-key.ts` defines `local:unowned`, `user:<uuid>`, and `legacy:<raw>`.
- `src/lib/store/persistence/envelope.ts` stores up to 5 owner partitions, each with name, inventory, prefs, history, attention, paused cooking, notification prefs, nudges, and timestamps.
- `src/lib/store/index.ts` hydrates only after identity resolution, freezes a signed-out account partition rather than relabelling it, and switches to the device partition.
- Supabase is the cloud mirror for profile, completed meals, cooking completions/stats, streaks, notification prefs/ledger.
- Kitchen is **not** durably mirrored: `mirrorKitchenToServer()` sends only `ids` and `updatedAt` to `notification_prefs.kitchen_mirror` (`src/lib/store/index.ts`, `pushKitchenMirror` in `src/lib/auth/supabase-data.ts`). Expiry and future quantities never leave the device.

**Assessment:** owner partitioning, adoption, deletion, and account isolation are thoughtfully implemented and tested. This is a strong base. The weak point for the expansion is that inventory is a local presence list, not a durable inventory system.

---

## 4. Existing feature inventory

| Capability | Status | Evidence |
|---|---|---|
| Curated Indian recipe catalog | Implemented | `src/lib/data/recipes*.ts`, 163 recipes |
| Ingredient catalog + aliases | Implemented, thin regional coverage | `src/lib/data/ingredients.ts`, 93 records |
| Kitchen presence list | Implemented | `KitchenItem`, `addItem`, `removeItem` |
| Expiry date per ingredient | Partial | `expiresAt`, `setItemExpiry`, Kitchen expiry editor |
| Deterministic recipe matching | Implemented | `src/lib/engine/match.ts` |
| Strict “cook now” eligibility | Implemented | `recommend()` filters `missing.length === 0` |
| “Almost there” suggestions | Implemented | `nearRecipes()` |
| Why-this-reason lines | Implemented | `whyThis()`, `reasons` |
| AI recipe re-ranking | Stubbed | `aiConfigured() === false`; service returns `null` |
| Gemini photo ingredient scan | Implemented | `src/app/api/analyze-ingredients/route.ts` |
| Manual ingredient entry/scan fallback | Implemented | `ScanScreen`, `parseIngredientText()` |
| Recipe search/filter | Implemented | `src/lib/engine/search.ts`, taxonomy |
| Servings scaling | Partial and buggy | `formatQuantity`, `computeNutrition`, `CookingMode` |
| Step-by-step cooking | Implemented | `CookingMode.tsx` |
| Step timers, pause/resume | Implemented | `useCountdown`, `pausedCooking` |
| Substitution guidance | Partial (advice only) | recipe `substitutions`, substitution sheet |
| Completion logging | Implemented with data defects | `finishCook`, `logCookedMeal` |
| Idempotent completion writes | Implemented | `createCompletionGuard`, session token, DB unique key |
| Weekly stats/streak | Implemented | `weeklyProgress`, `computeStreak`, `cooking_stats` |
| Nutrition target tracking | Missing | no target fields or plan |
| Daily/weekly meal planning | Missing | no planner screen/model |
| Purchase tracking | Missing | no purchase entity |
| Barcode scanning | Missing | no barcode dependency or route |
| Shopping list | Missing | no aggregated list |
| Inventory deduction after cooking | Missing | `finishCook` never calls `removeItem` |
| Allergy enforcement | Missing | no UI, no filter |
| Recommendation feedback/learning | Missing | analytics only; no feedback loop |
| Multi-account isolation | Implemented | owner partitions + RLS tests |
| Offline app shell | **Not implemented** | `public/sw.js` explicitly has no fetch caching |
| Account deletion | Implemented for Supabase; blocked for Clerk | `api/account/delete/route.ts` |

---

## 5. Food dataset coverage and quality

### 5.1 Exact counts (executed)

| Metric | Value |
|---|---|
| Ingredient records | **93** |
| Recipes | **163** |
| Recipe-ingredient rows | **1,493** |
| Ingredients used by recipes | **90** |
| Unused ingredients | **3** — `tofu`, `sabudana`, `moth-beans` |
| Duplicate ingredient IDs | 0 |
| Duplicate ingredient names | 0 |
| Alias collisions across ingredients | 0 |
| Dangling recipe ingredient references | 0 |
| Ingredient categories | 8: protein 9, dairy 6, pantry 13, vegetable 25, grain 14, fat 5, spice 12, condiment 9 |
| Recipes with Telugu name | 22 / 163 |
| Ingredients with any native-script alias | **1** (`paneer`) |
| Recipes with optional ingredients | 119 / 163 |
| Optional ingredient rows | 221 / 1,493 |

### 5.2 Recipe distribution

| Dimension | Distribution |
|---|---|
| Diet | veg 110, egg 22, nonveg 31 |
| Meal slot | breakfast 36, lunch 33, dinner 56, snack 33, drink 5 |
| Cuisine | Indian 70, South Indian 33, North Indian 19, Indo-Chinese 14, Maharashtrian 7, Continental 4, Kerala 3, Hyderabadi 3, Mangalorean 2, one each Gujarati/Bengali/Kashmiri/Tamil Nadu/Tamil Chettinad/Andhra/street food |
| Calories/serving | 67–933, median 487 |
| Protein/serving | 2–66 g, median 15 g |
| Servings baseline | all 163 are `servings: 2` |

### 5.3 Nutrient fields

Available per ingredient (per 100 g/ml): **kcal, protein, carbs, fat, optional fiber**.  
Available per recipe: the same five fields per serving.

**Missing:** sugar, added sugar, sodium, potassium, calcium, iron, zinc, vitamin A/C/D/B12, folate, saturated/unsaturated fat, cholesterol, glycemic index/load, edible portion, cooked yield, water loss, preparation state.

35 ingredients have **no fiber value**. All 163 recipes contain at least one such ingredient; `computeNutrition` treats missing fiber as `0`. Three recipes declare `fiber: 0`. This systematically understates fiber rather than marking it unknown.

### 5.4 Duplicates, units, and inconsistencies

- No exact duplicate IDs, names, or aliases (executed).
- **Unit model is too small:** `count`, `g`, `ml`, `tbsp`, `tsp`, `cup`, `clove`, `packet`.
- Conversions are universal constants, not food-specific: `1 tbsp = 15 g`, `1 tsp = 5 g`, `1 cup = 200 g`, `1 packet = 100 g`, `1 ml = 1 g`. These are wrong for many foods (curd, oil, flour, noodles, chopped vegetables) and there is no density or edible-portion table.
- `count` items without `avgPieceG` fall through to **1 gram per piece** in `quantityForGrams()`.
- `bread` has no `avgPieceG`; recipes use `bread` as `count` (2–8 pieces). `cheese` is also used as `count` without a piece mass.
- `beans-french` costs ₹60/100 g while other vegetables are ₹4–8/100 g — a suspected data-entry outlier, not verified against market data.
- No fruit category (banana is under vegetable), no branded/packaged-food category beyond noodles/cheese, no composite dishes, no supplements, no leftovers.
- Ingredient `chicken-breast` is displayed as “Chicken” but carries skinless breast nutrition; generic `fish` and `mutton` are single averages across very different cuts/species.

### 5.5 Provenance

- `src/lib/data/ingredients.ts` header: “MVP reference data. Nutrition per 100 g/ml (IFCT-style rounded values), cost from typical Indian metro pricing.” This is **manual authorship with an IFCT-style claim**, not imported IFCT records.
- No `source`, `sourceId`, `version`, `license`, `preparationState`, `ediblePortion`, `confidence`, or `lastReviewedAt` fields exist.
- Recipe files are manually authored. `src/lib/data/recipes-g.ts`, `recipes-h.ts`, and `recipes-i.ts` explicitly say “nutritionPerServing snapshots are engine-patched (see dataset tests).”
- `src/lib/data/__tests__/dataset.test.ts` asserts every stored calorie/protein/carb/fat value equals `computeNutrition(recipe, 2)`. That guarantees consistency with the engine, not correctness against a laboratory source.
- No dataset was downloaded or imported during this audit.

**Assessment:** useful MVP coverage, strong internal validation, **insufficient provenance and precision for a nutrition product**.

---

## 6. Nutrition accuracy assessment

### 6.1 Calculation trace

`src/lib/engine/nutrition.ts`:

1. For each recipe ingredient, call `quantityForGrams(ri, servings, ing)`.
2. Multiply ingredient per-100 g values by `grams / 100`.
3. Sum all ingredients, including optional ones.
4. Divide by `servings`; round calories/protein/carbs/fat, fiber to one decimal.

`quantityForGrams` (`src/lib/engine/units.ts`):

- `count` + `avgPieceG` → pieces × average piece mass.
- `count` without `avgPieceG` → **quantity as grams**.
- `g`/`ml` → same number.
- `tbsp` → 15 g; `tsp` → 5 g; `cup` → 200 g; `packet` → 100 g; `clove` → `avgPieceG ?? 3` g.

`computeCost` uses the same gram conversion and `costPer100`.

### 6.2 Verified defects

#### N-01 — Count without piece mass becomes 1 gram (P0)

**Evidence:** `src/lib/engine/units.ts`, `quantityForGrams()` final fallback `return qty;`.  
**Affected:** 56 count rows across **53 recipes**; 8 distinct ingredients: bread, curry leaves, spring onion, brinjal, chaat papdi, pani-puri shells, drumstick, cheese.  
**Examples (executed):**

- `masala-egg-sandwich`: 4 bread → 4 g bread in nutrition. At a conservative 30 g/slice, four slices are ~120 g and ~318 kcal total (~159 kcal/serving) missing.
- `cheese-maggi`: 2 cheese → 2 g cheese instead of roughly 40 g.
- `pani-puri`: 24 shells → 24 g instead of a realistic shell mass.
- `avial`: 1 brinjal and 1 drumstick → 1 g each.

This is not a rounding issue. It materially understates calories, carbs, fat and protein for a large recipe subset. The stored snapshots inherit the error because they are engine-derived.

**Action:** add piece-mass data for every count-based ingredient; make missing piece mass a validation failure for count units; add independent nutrition fixtures for affected recipes; recompute and review.

#### N-02 — Serving scaling is inconsistent (P0)

**Evidence:** `nutritionForQty()` and `computeCost()` scale only `scalable` ingredients; `formatQuantity()` displays non-scalable ingredients at 1.5× when servings > 2; `scaleForServings()` has the same 1.5 behavior.  
**Executed examples:**

| Recipe | 1 serving | 2 servings (stored) | 4 servings |
|---|---:|---:|---:|
| Masala omelette kcal | 285 | 217 | 183 |
| Dal rice kcal | 744 | 660 | 618 |
| Paneer curry kcal | 681 | 517 | 435 |
| Egg fried rice kcal | 787 | 648 | 579 |

Per-serving calories should not fall when the user cooks more. The cause is fixed oil/spices in the nutrition math while the UI tells the user to use 1.5×. At four servings, the displayed quantity and the calculated quantity disagree.

**Action:** choose one policy: (a) scale every ingredient linearly, or (b) model a fixed base batch and explicit per-serving portions. Apply it once in a shared quantity/nutrition service. Never let display and calculation use different factors.

#### N-03 — Nutrition snapshots are self-referential, not sourced (P0)

**Evidence:** all 163 stored snapshots match `computeNutrition(recipe, 2)` exactly; `dataset.test.ts` enforces equality; recipe files describe snapshots as “engine-patched.”  
**Consequence:** a typo in `ingredients.ts` propagates everywhere and no test can catch it. There is no independent reference value, no preparation state, no edible portion, no cooked yield, no lab/IFCT record ID.

**Action:** introduce source/provenance fields and independent golden values; validate a stratified sample against IFCT/USDA/lab data; distinguish measured, calculated, and estimated values.

#### N-04 — Optional ingredients are always included (P1)

**Evidence:** `computeNutrition`/`computeCost` loop over all `recipe.ingredients`; optional rows are not filtered. 119 recipes have optional rows; 221 optional rows total; 58 optional rows are ingredients with ≥100 kcal/100 g or ≥10 g protein/100 g (peanut, cashew, butter, egg, sugar, etc.).  
**Consequence:** a user who skips optional paneer/egg/butter sees nutrition that assumes it was used. The recipe card cannot show a range or “as cooked.”

**Action:** track confirmed inclusions per cook; show base vs with-optional ranges; never silently include unconfirmed optional items.

#### N-05 — No sugar, sodium, or micronutrients (P1)

**Evidence:** `src/lib/types/index.ts` `Nutrition`; `src/lib/data/schemas.ts` `nutritionSchema`. Only five fields exist.  
**Consequence:** “professional nutritionist,” “heart health,” “diabetes-friendly,” “sodium-aware,” and micronutrient claims cannot be supported. Indian diets make sodium and micronutrient data especially important.

**Action:** extend the nutrient model before target-setting; add units, basis (per 100 g edible portion / per serving), source, and completeness per nutrient.

#### N-06 — Raw vs cooked and edible portion are absent (P1)

**Evidence:** no `preparationState`, `ediblePortion`, `cookedYield`, or `waterLoss` fields. Ingredient values are dry/raw (dal, rice, chana) while recipe quantities are dry weights and cooking water is ignored. IFCT values are for raw edible portions.  
**Consequence:** cooked dal/rice serving weights, water uptake, and edible portion (peels, bones, stems) are not represented. The current calories may be plausible for dry input but cannot support cooked-weight portions or “1 cup cooked rice.”

**Action:** define `asPurchased`, `ediblePortion`, `raw`, `cooked`, and `yieldFactor`; store nutrient basis explicitly.

#### N-07 — Cost/savings comparison mixes bases (P1)

**Evidence:** `MealDetailScreen.tsx` computes `costPerServing` and `save = recipe.deliveryCompare.cost - costPerServing`. `CookingMode.finishCook()` logs `cost: computeCost(recipe, 1)` (one-serving cost) while `deliveryCompareCost: recipe.deliveryCompare.cost` is a whole-recipe delivery price. `weeklyProgress` then sums `deliveryCompareCost - cost`.  
**Consequence:** “estimated ₹ saved” is systematically inflated; a per-serving cost is subtracted from a whole-dish delivery price.

**Action:** define one comparison basis (whole recipe vs whole recipe, or per serving vs per serving); show the basis; add tests with a 2-serving and 4-serving recipe.

#### N-08 — Missing nutrients treated as zero (P2)

35 ingredients lack fiber; all 163 recipes contain at least one. `computeNutrition` uses `n.fiber ?? 0`.  
**Action:** return `null`/unknown for missing data; display “—”; do not sum unknown as zero.

---

## 7. Recommendation engine assessment

### 7.1 What exists

`src/lib/engine/match.ts`:

- Hard diet gate: vegetarian excludes egg/nonveg; eggetarian excludes meat.
- Core ingredients = non-optional, non-assumed-pantry.
- Relevance gate: full coverage, or at least two owned cores and ≥50% coverage.
- Score: coverage ×60, time fit +10, budget fit +8, intent hits +9 each, +6 for 2+ intents, Indian tie-break +5, easy +5, cook-now +12/+25, substitution bonuses, protein up to +8, confidence hints +6.
- `recommend()` returns only recipes with **zero missing core ingredients**, top 3.
- `nearRecipes()` returns 1–2 missing items away.
- `whyThis()` produces explainable reasons.
- `chooseForMe()` returns the top deterministic pick.

This is a solid **content-based, rule-based ranker**. It is honest and explainable. It is not machine learning.

### 7.2 What is missing or stubbed

| Capability | Status | Evidence |
|---|---|---|
| ML / learned ranking | Missing | no model, no training, no embeddings |
| AI re-ranking | Stub | `src/lib/ai/index.ts`: `aiConfigured()` returns `false`; service returns `null` |
| Collaborative filtering | Missing | no user-item matrix |
| Similarity | Missing | no recipe/ingredient embeddings |
| Allergy hard filter | Missing | `matchRecipes` has no allergy parameter |
| Fitness-goal compatibility | Missing | `fitnessGoal` never reaches matcher |
| Calorie/macro target fit | Missing | no targets |
| Cuisine/equipment preference | Unused | `prefs.cuisines`/`equipment` only persisted/synced |
| Recommendation feedback | Missing | analytics events only; no like/skip/cook feedback loop |
| History-aware ranking | Missing | `history` used for copy/weekly stats, not scoring |
| Diversity | Missing | pure score sort, no MMR/category penalty |
| Repeat control | Missing | same filters → same list; no seen cooldown |
| Expiry-aware ranking | Missing | expiry shown in Kitchen, not passed to matcher |
| Budget as hard filter | Partial | budget is a soft ranker; expensive dishes remain visible |
| Shopping list | Missing | `nearRecipes` exposes missing IDs only |
| Explainability | Implemented | reasons/why lines |

### 7.3 Important nuance

`MatchFilters` does not include allergies, fitness goal, cuisine, equipment, expiry, history, or target nutrition. The Home screen passes only kitchen IDs, intents, time, budget, servings, and diet. Therefore the engine cannot personalize beyond those six inputs. The “AI-refined list” state in `HomeScreen.tsx` is dead code in practice because `aiConfigured()` always returns false.

**Assessment:** good deterministic cold-start recommender; insufficient for the stated Netflix/Amazon-style vision and unsafe as a nutrition recommender until hard filters and targets exist.

---

## 8. Inventory and purchasing assessment

### 8.1 Current model

`KitchenItem`:

```ts
id: string;            // instance id
ingredientId: string;
addedAt: number;
expiresAt?: number;
qtyKnown?: boolean;    // MVP: presence, not quantity
```

There is effectively **no quantity**: `addItem` refuses duplicates and creates a presence row. `removeItem` deletes it. `clearKitchen` clears all. `setItemExpiry` edits expiry. The Kitchen screen shows expiring items and offers 1/2/4/7-day expiry buttons.

### 8.2 Capability matrix

| Capability | Status |
|---|---|
| Purchased quantity | Missing |
| Inventory units | Missing (presence only) |
| Multiple purchases of same ingredient | **Impossible** — `addItem` dedupes by ingredientId |
| Purchase price / store / date | Missing |
| Barcode scanning | Missing |
| Manual product entry | Partial: ingredient catalog only, not products |
| Expiry dates | Partial: local only |
| Stock adjustments | Partial: add/remove/clear |
| Consumption tracking | Missing |
| Deduction after cooking | Missing |
| Shopping list | Missing |
| Spoilage/waste | Missing |
| Batch/lot tracking | Missing |
| Traceable purchase → consumption | Impossible with current model |

### 8.3 Persistence limitation

`mirrorKitchenToServer()` sends `{ ids, updatedAt }` to `notification_prefs.kitchen_mirror` (`src/lib/store/index.ts`; `pushKitchenMirror()` in `src/lib/auth/supabase-data.ts`). Expiry is not mirrored. A cloud restore cannot reconstruct the kitchen, and the mirror is notification context, not inventory truth.

**Assessment:** current model is safe for “what do I have?” but cannot support purchasing, stock, expiry-aware planning, or consumption audits. It must be replaced by an append-only inventory ledger, not extended with a mutable `qty` field.

---

## 9. Diet-planning and fitness-goal assessment

### 9.1 Current support

`UserPreferences` contains:

- `diet`: vegetarian / eggetarian / non-vegetarian
- `allergies: string[]`
- `fitnessGoal`: none / high-protein / weight-loss / lean-bulk
- `skill`
- `defaultServings`
- `budget`
- `cuisines`
- `equipment`

### 9.2 What the UI actually exposes

`ProfileScreen.tsx` exposes diet, skill, fitness goal, default servings, budget, name, recent meals, notifications, feedback. It does **not** expose allergies, cuisines, or equipment. Repository-wide search finds `allergies` only in types, persistence, Supabase mapping, tests, and privacy copy — never in a control or matcher. `cuisines`/`equipment` are only persisted/synced, never read by the engine or UI.

### 9.3 What is missing

- Height, weight, age, sex, activity level.
- BMR/TDEE or any calorie target.
- Macro targets (protein/carb/fat/fiber).
- Target weight and rate of change.
- Daily/weekly meal plan.
- Meal slots and plan generation.
- Substitutions within a plan.
- Progress vs target (only cooked totals exist).
- Allergy/dietary restriction enforcement.
- Medical-condition handling (diabetes, hypertension, renal, pregnancy).
- Vegan/Jain/pescatarian/gluten-free/halal etc.

`weeklyProgress()` returns meals, saved, protein, streak — all **observed totals**, not targets. `fitnessGoal` is written to Supabase and rendered as a selected chip; `src/lib/store/scan-goals.ts` explicitly notes it is never mapped to recommendation intents.

### 9.4 Unsafe assumptions to avoid

- Do not derive calorie targets from a goal label alone.
- Do not assume one serving size fits all users.
- Do not treat “high-protein” as a medical target.
- Do not show allergy-safe claims until hard filters and a curated allergen taxonomy exist.
- Do not use AI to invent targets or medical advice.

**Assessment:** diet planning is effectively absent. The existing goal field is decorative until a clinically reviewed target model and plan model exist.

---

## 10. Cooking companion assessment

### 10.1 Implemented

- Static recipe retrieval by ID.
- Step-by-step instructions with heat, duration, look-for cues, safety notes, and help IDs.
- Per-step countdown timer.
- Pause/resume via `pausedCooking` (`recipeId`, `stepIndex`, `stepCount`, `pausedAt`).
- “I don’t have this” substitution sheet using only recipe-defined swaps.
- Curated help fallback (`help-fallback.ts`); AI assistant is stubbed (`aiConfigured() === false`).
- Synchronous completion guard (`createCompletionGuard`) prevents rapid double completion.
- Early Exit/Stop never records completion (`exitOutcome`).
- Completion writes a local `MealHistoryEntry`, then a server `recordCookingCompletion` RPC with session-token idempotency.
- Streak/weekly progress derived from real completed meals.

### 10.2 Defects and gaps

- **Servings do not carry from recipe detail to cooking.** `MealDetailScreen` lets the user choose 1–4 and stores `defaultServings`, but `CookingMode` initializes `useState(1)`. The cooking screen starts at one serving regardless.
- **Completion hard-codes one serving.** `finishCook()` calls `computeNutrition(recipe, 1)`, `computeCost(recipe, 1)`, and logs `servings: 1`. The chosen portion is lost.
- **Cost comparison is inconsistent** (see N-07).
- **No inventory deduction.** `finishCook()` logs the meal but never adjusts kitchen stock. This is correct for an unconfirmed model, but current UI has no confirmation step either.
- **Step text scaling** uses `scaleStepText(step.text, servings / 2)`, which changes quantity words but cannot know which brand/package the user has.
- **Substitutions are advice, not applied state.** Choosing a swap does not change nutrition, cost, or inventory.
- **No cooked-weight or yield model.**
- **No consumption ledger.**

**Assessment:** the cooking UX and idempotency are strong. Nutrition logging and inventory integration are not trustworthy enough for a nutrition product.

---

## 11. Security and persistence considerations

### 11.1 Strengths

- Supabase RLS on profiles, completed_meals, cooking_streaks, cooking_completions; owner-only policies.
- `security_invoker` on `cooking_stats` view prevents cross-user aggregate leakage.
- Server API auth verifies Supabase JWT or Clerk session; client-supplied user IDs are not trusted.
- Account deletion derives the target from the verified session, uses service-role only server-side, and cascades via FK.
- `owner-key.ts` never derives partitions from email; Clerk subject is not stored in owner keys.
- Owner-partitioned persistence, adoption, deletion, reload isolation, and cross-account isolation have dedicated tests.
- CSP, HSTS, nosniff, frame denial, referrer policy, and camera-only permissions are configured.
- Service worker does not cache app pages or intercept fetches.

### 11.2 Risks

| Risk | Severity | Evidence | Action |
|---|---|---|---|
| Local profile, kitchen, history stored unencrypted in `localStorage` | P2 | `ownerPartitionStorage`, `ruchi.store.v2` | Document; avoid secrets; consider encrypted local store for sensitive health data |
| CSP allows `'unsafe-inline'` scripts in production | P2 | `next.config.ts` | Move to nonce-based CSP when feasible |
| No rate limit on authenticated vision route | P2 | `api/analyze-ingredients/route.ts` | Per-user quota/rate limit; cost monitoring |
| Clerk path can authenticate a user with no RUCHI UUID (`id: ""`) | P2 | `api-auth.ts` | Require linked identity for paid AI routes |
| Account deletion returns 501 under Clerk | P1 transition blocker | `api/account/delete/route.ts` | Implement Clerk deletion before enabling Clerk |
| Clerk enabled disables cloud data (`isCloudDataEnabled() === false`) | P1 transition blocker | `clerk-config.ts` | Complete data migration before enabling |
| Identity lookup scans/pages all Supabase users by email | P2 | `ruchi-identity-lookup.ts` | Replace with indexed mapping table (planned Phase 3.2) |
| Single envelope + 5-partition cap can evict a 6th local account | P2 | `MAX_PARTITIONS = 5` | Surface eviction honestly; revisit for multi-user devices |
| No same-origin check on account-delete POST | P2 (Clerk mode) | route only checks auth | Add origin check for cookie-authenticated mutations |
| Medical/nutrition disclaimers are generic “estimate” copy | P1 for health features | `MealDetailScreen` | Clinical review and condition-specific disclaimers |

**No P0 security vulnerability was found in the audited paths.** The P0s are data correctness and provenance.

---

## 12. UI/UX assessment

### 12.1 Current journeys

- Home → ingredient chips/search → Find My Meal → 3 recommendations / almost-there → meal detail → cooking → completion.
- Scan → camera/upload → confirm rows → Home goals.
- Kitchen → add/remove/expiry → “what can I make right now?”
- Discover → taxonomy shelves/search → meal detail.
- Profile → identity, stats, preferences, history, notifications, feedback, delete account.

### 12.2 Strengths

- Coherent editorial visual language; mobile-first; responsive desktop grids.
- Strong empty/error/status copy in auth, scan, and cooking.
- Reduced-motion handling in navigation and several animations.
- Accessible labels on many controls; `aria-pressed`, `aria-current`, `role="status"` used.
- Scan has an explicit manual fallback; no dead-end on camera failure.
- Completion is a deliberate “record,” not a toast.

### 12.3 Issues

| Issue | Severity | Evidence |
|---|---|---|
| No URL routes or browser back integration | P2 | `screens.ts`, `middleware.ts`; no `popstate`/`pushState` usage |
| Offline is not an app-shell experience | P2 | `sw.js` has no fetch caching; `offline.html` is only the Capacitor `errorPath` |
| No onboarding for goals/allergies | P1 | Profile is the only preference surface |
| Allergies/cuisines/equipment not editable | P1 | ProfileScreen preference list |
| Ingredient add duplicated across Home and Kitchen | P3 | Home chips/search, Kitchen search |
| Missing planner, purchase, shopping-list, nutrition-dashboard screens | P1 | no routes/components |
| No global offline/last-sync banner | P3 | sync status only in Profile |
| 10px nav labels and dense small text | P3 | `BottomNav.tsx` |
| No automated accessibility audit | P3 | no axe/playwright in dependencies |

### 12.4 Proposed information architecture (future)

Primary tabs: **Today**, **Kitchen**, **Plan**, **Discover**, **Profile**, with Scan as the persistent center action.

- **Today:** targets, next meal, “cook now,” expiring food, quick log.
- **Kitchen:** inventory by location, purchases, expiry, shopping list, scan barcode.
- **Plan:** daily/weekly plan, targets, substitutions, progress.
- **Discover:** recipes, nutrition filters, collections, region.
- **Profile:** goals, body metrics, allergies/diet, equipment, privacy/data.
- **Cooking:** modal/full-screen session; completion confirmation with portion and consumption.
- **Scan:** ingredient photo or barcode, with manual fallback.

Do not implement this in Phase 1; it is the target IA.

---

## 13. Critical defects and risks (ranked)

### P0 — Must fix before any nutrition-facing expansion

| ID | Finding | Evidence | Verification | Action |
|---|---|---|---|---|
| P0-1 | Count-based foods without piece mass are counted as 1 g, understating 53 recipes | `units.ts` `quantityForGrams`; `ingredients.ts` bread/cheese | Executed dataset analysis | Add piece masses, fail validation on missing mass, recompute and review |
| P0-2 | Serving scaling inconsistent; per-serving calories fall at 4 servings | `nutrition.ts`, `units.ts`, executed table | Executed examples | One scaling policy shared by display, nutrition, cost |
| P0-3 | Nutrition snapshots are self-referential and untraceable | recipe file comments; `dataset.test.ts` equality | Executed equality check + inspection | Add source/provenance; independent golden values; stratified source validation |
| P0-4 | Optional ingredients always included in nutrition/cost | `computeNutrition` loop; 119 recipes / 221 optional rows | Executed counts | Base/with-optional ranges; confirmed inclusions per cook |

### P1 — Required before personalized health, planning, or inventory features

| ID | Finding | Evidence | Verification |
|---|---|---|---|
| P1-1 | Allergies modeled but never collected or enforced | `UserPreferences.allergies`; no Profile control; no matcher filter | Repository search |
| P1-2 | Fitness goal stored but unused | ProfileScreen; `scan-goals.ts`; `MatchFilters` | Inspection |
| P1-3 | Inventory cannot support purchase-to-consumption lifecycle | `KitchenItem`; `addItem`; `pushKitchenMirror` | Inspection |
| P1-4 | Completion logs one serving, ignores chosen portions | `CookingMode` `useState(1)`, `finishCook` | Inspection |
| P1-5 | Cost/savings comparison mixes per-serving and whole-recipe bases | MealDetail, CookingMode, weeklyProgress | Inspection |
| P1-6 | No sugar/sodium/micronutrients | `Nutrition` type/schema | Inspection |
| P1-7 | No raw/cooked/edible-portion model | ingredient schema; IFCT is raw | Inspection |
| P1-8 | No diet planner or target model | no planner fields/screens | Inspection |
| P1-9 | Clerk transition disables cloud data and account deletion | `clerk-config.ts`; delete route 501 | Inspection |
| P1-10 | Regional/native-language coverage is thin | 1 native-script ingredient alias; 22/163 Telugu recipe names | Executed counts |
| P1-11 | Recommendation ignores expiry, history, diversity, feedback | `match.ts` | Inspection |
| P1-12 | “AI recommendation” is a stub, not personalization | `ai/index.ts` | Inspection |

### P2 — Important quality and scale issues

- Missing fiber treated as zero (35 ingredients; all 163 recipes affected).
- Universal `cup`/`packet`/`ml` conversions; no density table.
- No barcode/product model; no purchase prices.
- No shopping-list aggregation.
- No offline app shell; only a Capacitor error page.
- No URL/deep-link/back-button navigation.
- localStorage unencrypted; CSP allows inline scripts.
- No rate limit on vision; Clerk unlinked users can call it.
- Five-partition local cap can evict older accounts.
- Food cost outliers and single-average meat/fish records.
- Assumed pantry (“salt/oil/spices”) is never confirmed, so “you have everything” can be false.

### P3 — Polish and future hardening

- Ingredient-add duplication on Home/Kitchen.
- Small nav labels.
- No automated accessibility tests.
- No food-data admin/correction workflow.
- No dataset version/changelog.
- No localization framework beyond ad-hoc aliases.
- No analytics for recommendation impressions vs cooks beyond generic events.

---

## 14. Proposed canonical food data model

This is a design proposal only; do not create tables yet.

### 14.1 Core identities

**`food`** (canonical ingredient or generic food)

- `food_id` (stable UUID/slug)
- `canonical_name`
- `food_group` (vegetable, fruit, grain, pulse, dairy, meat, seafood, fat, spice, condiment, beverage, packaged, composite)
- `default_preparation_state` (`raw`, `cooked`, `processed`, `ready_to_eat`)
- `edible_portion_percent`
- `density_g_per_ml` (nullable)
- `piece_mass_g` (nullable; required for count units)
- `source_id`, `source_food_code`
- `confidence` (`measured`, `calculated`, `estimated`, `imported`)
- `status` (`draft`, `reviewed`, `deprecated`)
- `version`

**`food_alias`**

- `food_id`, `alias`, `language` (`en`, `hi`, `te`, `ta`, `kn`, `ml`, `mr`, `bn`, `gu`, `pa`), `script`, `region`, `alias_type` (`common`, `brand`, `transliteration`, `synonym`), `is_searchable`.

**`food_preparation`**

- `preparation_id`, `food_id`, `state` (`raw`, `boiled`, `steamed`, `fried`, `roasted`, `fermented`, `dried`), `yield_factor`, `water_change_percent`, `cooked_weight_per_100g_raw`, `source_id`.

**`food_nutrient`**

- `food_id`, `preparation_id`, `nutrient_id`, `amount_per_100g_edible`, `unit`, `basis` (`raw`, `cooked`, `as_sold`), `source_id`, `confidence`, `completeness`.
- Nutrient dictionary: energy kcal/kJ, protein, carbs, fiber, sugar, added sugar, fat, saturated, mono/polyunsaturated, cholesterol, sodium, potassium, calcium, iron, zinc, vitamins A/C/D/B12, folate, etc.

**`food_source`**

- `source_id`, `name` (IFCT 2017, USDA FDC, OFF, lab, brand), `version`, `license`, `attribution`, `url`, `retrieved_at`, `notes`.

**`food_version` / `food_change_log`**

- `food_id`, `version`, `changed_fields`, `reason`, `source_id`, `reviewed_by`, `reviewed_at`, `previous_value`, `new_value`.

### 14.2 Units and portions

**`unit`**: `unit_id`, `kind` (`mass`, `volume`, `count`, `household`), `canonical_unit`, `dimension`.

**`unit_conversion`**: `food_id` (nullable for generic), `from_unit`, `to_grams`, `density_assumption`, `edible_portion_applied`, `source`.

**`portion`**: `portion_id`, `food_id`, `label` (`1 slice`, `1 katori`, `1 cup chopped`), `grams`, `household_unit`, `source`.

**Rule:** never convert count → grams without an explicit piece/portion mass. Validation must fail for `count` foods with no `piece_mass_g` or `portion`.

### 14.3 Recipes

**`recipe`**: id, name, aliases, cuisine, region, diet tags, meal slots, equipment, time, difficulty, baseline_servings, steps, source, version.

**`recipe_ingredient`**: recipe_id, food_id, preparation_id, amount, unit, optional, scalable, substitution_group, sort_order.

**`recipe_nutrient`**: recipe_id, serving_basis, nutrient_id, amount, source (`computed`/`measured`), confidence, completeness.

**`recipe_substitution`**: missing_food_id, use_food_id, amount, unit, nutrition_delta, allergen_notes, source.

**`recipe_step`**: existing fields plus `consumption_relevant` (does this step consume an inventory item?).

### 14.4 User and planning

**`user_profile`**: user_id, height, weight, age, sex, activity, conditions (sensitive; consent), goals, target_weight, rate, diet pattern, allergies, equipment, budget, units.

**`allergen`** and **`food_allergen`**: canonical allergen taxonomy + food links; `user_allergy` with severity/source. Hard filters must join through this, never free-text matching.

**`nutrition_target`**: user_id, date range, calorie target, protein/carb/fat/fiber targets, sodium limit, source (`clinician`, `formula`, `user`), formula_version.

**`meal_plan`**, **`meal_plan_item`**: date, slot, recipe_id, servings, status, locked, substitution options.

### 14.5 Inventory

See section 16. Inventory must be a ledger, not a mutable quantity on `food`.

---

## 15. Proposed service boundaries

Keep the current architecture; add boundaries around it.

| Service | Responsibility | Does not own |
|---|---|---|
| **Food Catalog** | canonical foods, aliases, preparations, units, nutrients, sources, versions | user data, recommendations |
| **Nutrition Engine** | quantity resolution, nutrient calculation, ranges, provenance, completeness | UI copy, targets |
| **Recipe Service** | recipe records, steps, substitutions, baseline servings | inventory, user plans |
| **Recommendation Service** | eligibility filters, candidate generation, scoring, diversity, explanations | nutrition truth, inventory mutation |
| **Inventory Service** | purchase lots, ledger entries, stock projection, expiry, shopping list | recipe nutrition |
| **Planning Service** | targets, daily/weekly plans, substitutions, adherence | medical diagnosis |
| **Cooking Session** | step state, pause/resume, completion claim, consumption confirmation | nutrient values |
| **Identity/Data** | auth, owner partitions, cloud sync, deletion | food semantics |
| **Vision** | photo → ingredient candidates | canonical nutrition, inventory writes |

**Data flow rule:** the Nutrition Engine is the only calculator. Recommendation, planning, and cooking read its outputs; they never recompute macros independently. Inventory is the only writer of stock; cooking completion emits a consumption request, and the user confirms it.

---

## 16. Future inventory architecture

### 16.1 Purchase-to-consumption ledger

**`purchase`**

- `purchase_id`, `user_id`, `purchased_at`, `store`, `currency`, `total_amount`, `receipt_ref`.
- `product_id` (packaged) or `food_id` (loose), `quantity`, `unit`, `unit_price`, `price_per_gram`, `source` (`manual`, `barcode`, `receipt`, `import`).

**`purchase_lot` / `batch`**

- `lot_id`, `purchase_id`, `food_id`/`product_id`, `initial_grams`, `remaining_grams` (projection, not authority), `expires_at`, `storage` (`pantry`/`fridge`/`freezer`), `opened_at`, `lot_code`.

**`inventory_ledger`** (append-only, authoritative)

- `entry_id`, `user_id`, `lot_id`, `entry_type` (`purchase`, `consume`, `spoil`, `discard`, `correction`, `transfer`, `return`), `grams_delta`, `reason`, `recipe_id`/`cooking_session_id`, `confirmed_by`, `created_at`, `idempotency_key`, `metadata`.

**`stock_projection`**

- Derived view: sum of ledger deltas by lot/food; never written directly. Current stock = purchases + corrections − consumption − spoilage.

**`product`** (packaged/barcode)

- `product_id`, `barcode`, `brand`, `name`, `serving_size`, `net_weight`, `nutrition_per_100g`, `source` (OFF/brand/label photo), `source_id`, `verified_at`, `confidence`.

**`shopping_list` / `shopping_list_item`**

- Derived from plan shortages and low stock; user can edit/check off; converting a checked item creates a purchase (not a consumption).

### 16.2 Rules

1. **Opening a recipe never deducts stock.** A cooking session may propose consumption; the user confirms at completion.
2. **Consumption is confirmed and auditable.** Each deduction references a cooked meal/session and a lot.
3. **Multiple purchases/batches are first-class.** Use FEFO (first-expired-first-out) for suggestions, not silent automatic deduction.
4. **Corrections are entries, not overwrites.** Spoilage, weighing errors, and returns are ledger entry types.
5. **Units normalize at entry.** Store grams/ml canonical plus the original unit and conversion source.
6. **Expiry is a property of a lot, not an ingredient.**
7. **Shopping list is a projection**, not the source of truth.
8. **Idempotency:** `idempotency_key` unique per user/action prevents duplicate consumption on retry.

### 16.3 Fit with current architecture

- Keep `ruchi.store.v2` for low-volume owner state (prefs, session, recent history) and cached projections.
- Put the ledger in Postgres with RLS, not as the sole localStorage document. localStorage can cache a read model but cannot be the audit trail.
- Add `/api/inventory/*` routes authenticated by the existing `authenticateRequest`; ownership from the session.
- Migration path: current `KitchenItem[]` becomes “presence-only legacy rows” with unknown quantity; do not invent grams. Ask the user to confirm quantities or treat as “have, amount unknown” until updated.

---

## 17. Future recommendation architecture

### 17.1 Hybrid pipeline

1. **Hard eligibility filters (before scoring)**
   - allergy/intolerance (canonical allergen links)
   - diet pattern (veg/egg/nonveg/vegan/Jain/pescatarian)
   - medical/clinical restrictions (only if clinician-approved)
   - equipment availability
   - time ceiling if user sets a hard limit
   - budget ceiling if user sets a hard limit
   - serving/portion constraints

2. **Candidate generation**
   - kitchen availability (core ingredients owned, quantities sufficient if known)
   - expiry priority (use soon)
   - plan slot compatibility (breakfast/lunch/dinner/snack)
   - nutrition target fit (protein/calorie ranges)
   - content similarity to liked recipes (ingredient/ cuisine/flavor tags)
   - popularity/editorial fallback for cold start

3. **Ranking**
   - nutrition-goal compatibility (target distance, not just “high-protein” tag)
   - ingredient coverage and missing cost
   - expiry urgency
   - user preference (cuisine, spice, skill, time, budget)
   - historical feedback (cooked, saved, skipped, rated, substituted)
   - diversity penalty (MMR/category cap)
   - novelty/exploration small bonus

4. **Explanation**
   - “Uses 3 things expiring this week”
   - “Hits 32 g of your 40 g protein target”
   - “You cooked this twice and rated it 5”
   - “₹42 per serving, under your ₹60 budget”
   - “Contains no peanuts”

5. **Feedback capture**
   - impression, click, save, cook, complete, skip, swap, rate, “not again,” reason.
   - Store event + recipe/user context; do not infer negative feedback from a single non-click.

### 17.2 Cold start without a large dataset

- Start with rules + editorial + nutrition targets + real inventory.
- Use onboarding to collect diet, allergies, goals, skill, equipment, budget, and a few liked cuisines.
- Use content-based similarity (ingredient/cuisine/tag overlap) before collaborative filtering.
- Use contextual bandits only after enough impressions/actions; keep a deterministic fallback and guardrails.
- Never let a learned model override allergy/diet/medical hard filters.

### 17.3 Metrics

| Metric | Definition | Target (engineering) |
|---|---|---|
| Hard-filter violation rate | recommendations containing an excluded allergen/diet item | **0** |
| Coverage | % of catalog eligible for a user after filters | monitored, not maximized |
| Precision@3 | top-3 clicked/cooked / top-3 shown | baseline then improve |
| Cook-through | completed cooks / recommendation impressions | baseline then improve |
| Acceptance | saved/cooked / detail views | baseline then improve |
| Diversity | distinct cuisines/categories in top 10 | ≥ threshold set by product |
| Novelty | new recipes / total recommendations | monitored |
| Nutrition fit | recipes within target range / recommendations | ≥ target after targets exist |
| Expiry utilization | expiring items used / expiring items shown | monitored |
| Explainability | % recommendations with a valid evidence-backed reason | 100% |
| Latency | p95 recommendation response | <200 ms local, <800 ms server |
| Feedback coverage | impressions with an outcome event | monitored |

Offline evaluation: replay logs, NDCG/precision@k, counterfactual checks. Online: A/B with guardrails; never ship a model that can violate hard filters.

---

## 18. Phased roadmap and acceptance criteria

### Phase 1 — Food and nutrition foundation (no new user-facing feature)

**Scope:** canonical food model, provenance, piece masses, preparation states, units, nutrient completeness, independent test vectors; fix P0-1..P0-4.

**Acceptance:**

- Every count-based ingredient has a reviewed piece/portion mass; validation fails if missing.
- Serving scaling is one policy; 1/2/4-serving outputs are monotonic and match displayed quantities.
- Optional ingredients produce base and with-optional values; no silent inclusion.
- Every nutrient value has source, basis, confidence, and version.
- A stratified sample (at least 50 ingredients and 25 recipes) is checked against IFCT/USDA/lab references; deviations documented.
- Nutrition tests use independent fixtures, not the engine’s own output.
- No user-facing health claim ships in this phase.

### Phase 2 — Inventory ledger

**Scope:** purchases, lots, ledger, stock projection, expiry, manual entry; no barcode yet.

**Acceptance:**

- Multiple purchases of the same food create separate lots.
- Stock is derived from ledger entries; no mutable quantity overwrites.
- Cooking completion proposes consumption; user confirms; deduction is auditable.
- Spoilage/correction entries work; current stock reconciles.
- RLS proves one user cannot read/write another’s ledger.
- Legacy presence rows are migrated without inventing quantities.

### Phase 3 — Goals and planning

**Scope:** profile metrics, clinically reviewed target formulas, daily/weekly plans, allergies/diet hard filters, progress.

**Acceptance:**

- Targets have a source/formula version; no target is invented by AI.
- Allergy/diet filters are hard gates with zero violations in tests.
- Plan generation respects targets, inventory, time, budget, equipment.
- Substitutions preserve target tolerance and allergens.
- Weekly progress compares intake to target, not just totals.
- Medical disclaimers and clinician review are in place.

### Phase 4 — Recommendation v1

**Scope:** hard filters, inventory/expiry, target fit, preference, diversity, explanations, feedback capture; no ML training.

**Acceptance:**

- Zero allergen/diet violations in property tests.
- Top-3 always explainable with evidence from real data.
- Diversity constraint enforced.
- Feedback events stored and replayable.
- Cold-start works with no history.
- Offline evaluation report exists.

### Phase 5 — Cooking and consumption integration

**Scope:** carry servings, confirm consumption, apply substitutions, log cooked nutrition with provenance, update stock.

**Acceptance:**

- Chosen servings flow from detail → cooking → completion → history.
- Completion logs the confirmed portion and consumption.
- Early exit/stop never consumes or records.
- Substitutions update nutrition and inventory only when confirmed.
- Double completion remains idempotent at UI, store, and server.

### Phase 6 — Barcode, purchases, shopping list, offline

**Scope:** barcode/product catalog, receipt/manual purchase, shopping list, offline read model.

**Acceptance:**

- Barcode resolves to a product with source/confidence; unknown barcode fails honestly.
- Purchase creates lots and ledger entries.
- Shopping list derives from plan shortages and low stock; checking off creates a purchase.
- Offline shell loads cached Today/Kitchen/Plan read models; mutations queue and reconcile.
- No duplicate purchases/consumption on retry.

---

## 19. Test strategy and measurable quality metrics

### 19.1 Test layers

1. **Data validation (CI, blocking)**
   - schema validation for every food/recipe/nutrient/unit row.
   - count unit requires piece mass/portion.
   - no orphan food IDs; no duplicate canonical IDs/aliases within a language.
   - every nutrient has source/basis/version.
   - every recipe has independent nutrition fixture or reviewed `computed` flag.

2. **Calculation unit tests**
   - golden fixtures for 1/2/4 servings.
   - property tests: scaling monotonicity, non-negative nutrients, sum consistency, unit round-trips.
   - optional inclusion/exclusion.
   - raw/cooked/edible-portion conversions.
   - cost/savings basis symmetry.

3. **Recommendation tests**
   - allergy/diet hard-filter property tests (zero violations).
   - eligibility invariants.
   - diversity, expiry, target-fit, cold-start.
   - explanation references real data.
   - deterministic replay for regression.

4. **Inventory tests**
   - ledger arithmetic, multiple lots, FEFO, spoilage, correction, idempotency.
   - consumption only after confirmation.
   - RLS cross-user isolation.
   - migration from presence-only rows.

5. **Integration/E2E**
   - sign-in → plan → cook → confirm consumption → stock/history.
   - two-account isolation.
   - offline queue/reconnect.
   - barcode unknown/known.
   - API auth 401/403.

6. **Accessibility/visual**
   - automated axe on key screens; keyboard/tab order; reduced motion; contrast; 320/390/1280 widths.

### 19.2 Quality metrics

- 100% of count-based foods have reviewed piece/portion mass.
- 100% of nutrient values have source, basis, confidence, version.
- 0 allergen/diet hard-filter violations in tests.
- Nutrition deviation vs independent reference within a documented tolerance per nutrient (e.g., ±10% for calories/protein, wider for fiber/micronutrients where analytical variation is high — set with a nutritionist).
- 0 recipes with silently included optional ingredients.
- 0 negative/zero stock due to ledger bugs.
- 100% of consumption entries traceable to a confirmed cooking session.
- p95 recommendation latency target.
- Weekly plan adherence and cook-through tracked, not gamed.

---

## 20. Dependencies and prerequisites

1. **Food-data licensing and permission**
   - IFCT 2017 is © National Institute of Nutrition; the book encourages use/dissemination but is not an open license. Confirm permission/attribution before importing. IFCT is raw foods only; 528 foods, 151 components.
   - USDA FoodData Central is public domain/CC0; attribution requested; API key required.
   - Open Food Facts database is ODbL; contents DbCL; images CC-BY-SA; attribution and share-alike obligations; crowd-sourced quality varies.
2. **Clinical/nutrition review** for targets, allergies, medical conditions, disclaimers.
3. **Canonical allergen taxonomy** (peanut, tree nuts, milk, egg, fish, shellfish, wheat, soy, sesame, etc.) and mapping to foods.
4. **Unit/portion ontology** and piece-mass data.
5. **Product/barcode data source** and brand nutrition verification.
6. **Database migration plan** for inventory/planning; RLS review.
7. **Identity migration** (Clerk/Neon) before enabling Clerk; account deletion parity.
8. **Design** for Today/Kitchen/Plan/Profile IA; do not redesign existing screens until Phase 1 data is trustworthy.
9. **Analytics/event schema** for recommendation feedback and inventory/consumption audits.
10. **Offline strategy** decision: app-shell caching vs Capacitor-only error page.

### Food-source evaluation (for planning, not import)

| Source | Coverage | Nutrients | Indian coverage | Format/integration | License/attribution | Limitations |
|---|---|---|---|---|---|---|
| **IFCT 2017 (ICMR-NIN)** | 528 key raw foods, 151 components | Broad macro + micro | Strong for Indian staples/regional foods | Book/PDF; no official clean API; manual/structured extraction required | © NIN; use encouraged, but confirm permission/attribution; not an open-data license | Raw only; no cooked/branded foods; 2017 data; key-food sampling not every regional variety |
| **USDA FoodData Central** | Foundation, SR Legacy, FNDDS, Branded | Very broad, including micronutrients | Weak for Indian dishes; some raw ingredients | REST API + CSV downloads; API key; stable IDs | Public domain/CC0; citation requested | US-centric; branded coverage US; not Indian preparation/cuisine |
| **Open Food Facts** | Global branded products, crowd-sourced | Varies by label; often good macro, inconsistent micro | Partial Indian packaged products; barcode coverage | REST API, dumps, barcode lookup | ODbL database, DbCL contents, CC-BY-SA images; attribution/share-alike | Crowd-sourced errors/duplicates; missing data; not a clinical reference |

**Recommendation:** IFCT 2017 as the primary Indian raw-food reference (with permission), USDA FDC for gap-filling and micronutrient cross-checks, Open Food Facts only for packaged/barcode products with confidence labels and brand verification. Do not silently blend sources; store source per nutrient.

---

## 21. Explicit list of things that must not be changed yet

Until separately approved:

1. Do not change the Gemini vision route, model names, prompt, auth gate, retry/fallback behavior, or upload limits.
2. Do not change the owner-partitioned `ruchi.store.v2` envelope, owner-key semantics, adoption, or deletion behavior.
3. Do not change Supabase RLS policies, migrations, or auth authority.
4. Do not enable Clerk in production or remove the Supabase path.
5. Do not change completion idempotency (client guard, session token, server RPC, unique constraints).
6. Do not change cooking step semantics, pause/resume, or exit behavior.
7. Do not that alter existing recipe text, quantities, or nutrition values without a reviewed data migration.
8. Do not import IFCT/USDA/Open Food Facts data, create tables, or add dependencies.
9. Do not implement calorie/macro targets or medical advice without clinical review.
10. Do not change recommendation eligibility/scoring without regression fixtures and a product decision.
11. Do not redesign screens or navigation as part of the data-foundation phase.
12. Do not delete legacy data, `audit-work` files, or uncommitted work.

---

## 22. Final verification

- Branch and HEAD unchanged: `main`, `9bb67bd0226d3d258589e26681e07a724ae04eb1`.
- Pre-report Git: 124 porcelain entries, 47 tracked changes, 103 untracked files, no staged changes, no stashes.
- This audit added exactly one untracked report file: `audit-work/PHASE_0_PRODUCT_ARCHITECTURE_AUDIT.md`.
- No source, test, package, config, SQL, environment, Supabase, Clerk, or secret file was modified.
- No migration, deployment, commit, push, reset, clean, or stash was performed.
- Read-only checks: Vitest exit 0 (73/74 files, 935/936 tests), TypeScript exit 0, ESLint exit 0.
- Build was not run; database checks were not run. No claim is made that they pass.
- Dataset analysis was executed against the real TypeScript catalog via `tsx`.

**Audit complete. Phase 1 has not been started. Await explicit approval before implementation.**

---

## 23. Sources consulted for the food-data evaluation

- ICMR-NIN, *Indian Food Composition Tables 2017*: https://www.nin.res.in/ebooks/IFCT2017.pdf (528 foods, 151 components, © National Institute of Nutrition).
- USDA FoodData Central: https://fdc.nal.usda.gov/ and API guide https://fdc.nal.usda.gov/api-guide.html (public domain/CC0; API key).
- Open Food Facts data and licensing: https://in.openfoodfacts.org/data and https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/tutorials/license-be-on-the-legal-side (ODbL/DbCL; image CC-BY-SA).
- *Development of an Indian Food Composition Database* (2024), PMC11277795: IFCT 2017 contains 528 raw foods; raw basis and missing nutrient values noted.
