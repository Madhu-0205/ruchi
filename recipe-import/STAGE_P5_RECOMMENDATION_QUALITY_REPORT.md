# STAGE P5 — RECOMMENDATION QUALITY REPORT

Date: 2026-12-26
Scope: existing deterministic recommendation engine (`src/lib/engine/match.ts`, `search.ts`, `src/lib/food/recommendation-policy.ts`, `allergens.ts`, `src/lib/data/taxonomy.ts`). No parallel engine was introduced and no policy value was changed.

## 1. Diet and safety validation

| Check | Actual result | Status |
|---|---|---|
| Diet classification validation over all 230 recipes (`validateDietClassification`) | 0 errors | PASS |
| Diet counts | veg 159, egg 25, nonveg 46 | PASS |
| Vegetarian filter with chicken/fish/egg in inventory | 22 results, **0** non-veg, **0** egg, **0** chicken/fish recipes | PASS |
| Eggetarian filter | 35 results, **0** non-veg; 20 veg + 15 egg | PASS |
| Vegetarian filter with eggs in inventory | 0 non-veg leaks | PASS |

## 2. Allergy exclusions (fail-closed)

| Scenario | Actual result | Status |
|---|---|---|
| Confirmed peanut allergy, kitchen includes peanut/oats/banana/eggs | All 16 recipes with a `peanut` line excluded; 0 leaks | PASS |
| Confirmed allergy with an invalid status value (`confirmed`) | 0 recipes returned | PASS |
| `needs_review` allergy status | 0 recipes returned | PASS |
| `soya-pav-bhaji` + mustard allergy | `unknown` — unknown ids `oil`, `pav-bhaji-masala` → not recommended | PASS |
| `garlic-chilli-chicken` + shellfish allergy | `unknown` — unknown id `chilli-sauce` → not recommended | PASS |

## 3. Inventory, missing primaries and categories

| Scenario | Actual result | Status |
|---|---|---|
| Empty inventory (dinner context and `any` context) | 0 results; 0 `CAN_COOK_NOW` | PASS |
| Paneer + onion + tomato + green chilli (dinner) | Top 3 = paneer-masala, paneer-bhurji, paneer-curry; all `CAN_COOK_NOW`, missing 0; next results `ADAPTABLE` with missing 1 | PASS |
| `CAN_COOK_NOW` results in that run | All have `missingCount === 0`; 3 results | PASS |
| Unknown ingredient id (`unicorn-dust`) with toor dal + rice | No crash; 1 result; no `CAN_COOK_NOW` | PASS |
| Meal context `meal` | Only roles `complete`, `breakfast`, or legacy unset role; no snack/dessert/condiment/premix | PASS |
| Meal context `dinner` | Only role `complete` or legacy unset role | PASS |
| Dessert/breakfast/snack ingredients in dinner context | No dessert/snack/condiment/premix recipe returned | PASS |
| `recommend(...)` with paneer + onion + tomato + capsicum (dinner) | 3 recipes: paneer-masala, paneer-bhurji, paneer-curry | PASS |
| `nearRecipes(...)` with rice + toor dal | 1 result | PASS |

Note: 173 legacy recipes have no `mealRole` field; `mealRoleAllowsContext` treats an unset role as eligible. Snacks (16), breakfast (13), complete (18), side (2), premix (1), dessert (3), condiment (3), beverage (1) are the explicit roles among 57 recipes, and only eligible roles pass the context filter.

## 4. Estimated nutrition handling

- `matchRecipes` exposes protein availability; `proteinFacade` returns 0 with `unavailable` only when data is missing and that value is not shown as a measured protein.
- All 230 recipes have `availability` = `estimated` for calories, protein, carbs and fat; fiber is `estimated` for 228 and `unavailable` for 2 (`sweet-lassi`, `filter-coffee`). No partial or missing value is treated as a verified measurement.
- All UI estimate wording from Stage D.3 remains (cards show `EST. PROTEIN`, `EST. KCAL`, `EST.`; detail shows "Nutrition is an estimate, not a lab report.").
- `whyThis` protein tier text says "(estimate)" and only uses available protein (`proteinForEligibility` at the requested servings) at ≥20 g and ≥30 g.

## 5. Protein policy — actual contexts and the two legacy changes

| Context | Source | Threshold | Basis |
|---|---|---|---|
| `high-protein` tag/badge | `src/lib/data/recipes.ts` line 53–54 | 20 g | `proteinForEligibility(r, r.servings)` — unrounded, default servings |
| "High Protein" shelf | `src/lib/data/taxonomy.ts` line 78–79 | 20 g | `proteinForEligibility(r, 1)` — unrounded, **1 serving** |
| Cookbook "High protein" chapter | `src/components/screens/DiscoverScreen.tsx` line 118 | editorial | `tags.includes("high-protein")` **or** name matches `/paneer|chicken|egg|dal|soya|fish/i` |
| Search protein credit | `src/lib/engine/search.ts` line 116–117, 232–233 | 15 g | `proteinForEligibility(r, 1)` — unrounded, **1 serving**; 0 for tagged recipes (they get +18 instead) |
| "Why this" protein tier | `src/lib/engine/match.ts` line 320–323 | 20 g / 30 g | `proteinForEligibility(r, f.servings)` — unrounded, requested servings |

Unrounded rule: `proteinForEligibility` returns unrounded protein; display values use `Math.round` only in `computeNutrition`. Verified: tag set = exactly the 80 recipes with unrounded default-serving protein ≥ 20 g (zero mismatches). 80 = 66 legacy + 14 new. The only recipe where displayed rounding would qualify but the unrounded rule does not is `soya-potato-patties` (19.655 g raw, displays 20 g, untagged).

### Legacy search-credit changes (15 g threshold)

| Recipe id | Previous behavior (rounded display ≥ 15 g) | Current behavior (unrounded at 1 serving) | Reason |
|---|---|---|---|
| `garlic-egg-rice` | Received 15 g protein-search credit (displayed 15 g) | Does **not** qualify: unrounded 14.692 g | Unrounded eligibility at 1 serving; 14.692 rounds to 15 only for display |
| `veg-biryani-pot` | Received 15 g protein-search credit (displayed 15 g) | Does **not** qualify: unrounded 14.83 g | Same reason |

A third legacy recipe rounds to 15 only at the 1-serving basis used by search: `masala-omelette` (unrounded 14.5049 g at 1 serving; its default 2-serving display is 11 g). It also earns no search credit now. Reported for completeness; the two recipes previously identified in Stage P3 remain `garlic-egg-rice` and `veg-biryani-pot`.

### Context inconsistency found (confirmed, not changed)

Because `scaledQuantity` rounds `count`-unit eggs up to whole eggs (`Math.ceil(qty)`), four legacy 2-serving recipes have higher unrounded protein at 1 serving than at their default 2 servings:

| Recipe id | Default servings raw protein (tag basis) | 1-serving raw protein (shelf/search basis) | Tagged? | In High Protein shelf? |
|---|---|---|---|---|
| `egg-fried-rice` | 19.046 g | 22.296 g | No | **Yes** |
| `egg-rice` | 17.328 g | 20.615 g | No | **Yes** |
| `egg-toast` | 17.687 g | 20.937 g | No | **Yes** |
| `egg-paneer-wrap` | 18.144 g | 21.411 g | No | **Yes** |

Actual shelf membership: **84** recipes; tag count: **80**; difference: exactly these 4 (no tagged recipe is missing from the shelf). Consequence: these 4 legacy recipes show no "HIGH PROTEIN" badge on cards but appear in the High Protein shelf and can get the "20g protein (estimate)" why-tier when the requested servings is 1.

This is a pre-existing context mismatch, not introduced by Stages P3/P4. It was **not** changed because that would change recommendation/shelf policy. Proposed minimal correction: use `proteinForEligibility(r, r.servings)` (or the requested `f.servings`) consistently in `taxonomy.ts` and `search.ts`. Severity: low/medium. No regression test was added for a fix because no fix was applied.

**Owner decision (2026-12-26): keep current behaviour and record the finding.** No source change was made; the finding stays open as a documented limitation.

## 6. Automated coverage

Existing engine tests remained green in the full suite (119 files passed, 1 skipped; 1,736 tests passed, 1 skipped), including `match.test.ts`, `match-grounding.test.ts`, `match-product-flow.test.ts`, `match-substitutions.test.ts`, `search.test.ts`, `nutrition-availability.test.ts`, `allergen-policy.test.ts`, `allergy-confirmation.test.ts`, `allergy-preferences.test.ts`, `allergy`/`diet` data tests and `stage-p3.test.ts`.

## 7. Result

| Item | Status |
|---|---|
| Existing engine used, no parallel engine | PASS |
| Diet, allergy, unknown and review-state fail-closed behavior | PASS |
| No snack/dessert/condiment/premix as a complete dinner recommendation | PASS |
| Missing primaries never `CAN_COOK_NOW` | PASS |
| Unrounded eligibility, rounded display only | PASS |
| Two legacy search-credit changes verified (`garlic-egg-rice`, `veg-biryani-pot`) | PASS |
| Estimated nutrition not represented as verified | PASS |
| High Protein shelf vs tag context mismatch (4 legacy recipes) | Confirmed finding — **not changed; owner decided to keep current behaviour (2026-12-26)** |
