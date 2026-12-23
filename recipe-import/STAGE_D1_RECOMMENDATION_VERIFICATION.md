# RUCHI — Stage D.1 Recommendation Intelligence Verification

Date: 2026-12-22  
Status: **PASS for static policy, engine, caller and regression checks; authenticated live scan-to-recommendation journey NOT VERIFIED.**

## 1. Production recommendation callers inspected

All production callers use the existing recommendation engine/policy; no parallel ranker was added.

| Caller | Use | Role handling after D1 |
|---|---|---|
| `src/components/screens/HomeScreen.tsx` | Kitchen recommendations, “Let RUCHI choose”, near matches; Home quick/budget/protein/healthy shelves | `recommend`, `chooseForMe`, `nearRecipes` default to `mealContext: "meal"`; shelves use `isPrimaryMealRole`. Existing 173 recipes (no `mealRole`) remain eligible. New condiments, premixes, sides, snacks, desserts and beverages are excluded from standalone meal shelves. |
| `src/components/screens/DiscoverScreen.tsx` | General catalog browse, categories and search | Uses `browseCatalog` / `filterForUser`, not role ranking. All 37 new recipes remain discoverable in Cookbook and search, including snacks, desserts and beverages in their matching categories. |
| `src/lib/engine/match.ts` | `matchRecipes`, `recommend`, `chooseForMe`, `nearRecipes` | Added optional `MatchFilters.mealContext`. Default `"meal"` calls `mealRoleAllowsContext`; strict ready-to-cook and allergy/diet gates are unchanged. |
| `src/lib/household/planner.ts` | Weekly planner generation and budget replacement | `isPlannerPoolRole` admits primary meals plus snack role; main slots still filter `isPrimaryMealRole`; the snacks slot admits snack role. Existing recipe behavior is preserved. |
| `src/components/screens/MealPlannerScreen.tsx` | Planner manual add/replace | Same pool and slot eligibility as the planner engine. |
| `src/components/screens/ThaliBuilderScreen.tsx` | Thali slots and accompaniments | Still excludes condiment and premix; side dishes remain eligible. Category matcher updated so new side dishes appear under “Salad / side / accompaniment”. |
| `src/lib/notifications/opportunities.ts` | Notification recommendations | Calls existing `recommend(filters)` with default meal context; small roles are excluded from complete-meal nudges. |
| `src/components/ThaliHero.tsx` | Curated thali hero | Uses `browseCatalog` on its curated dish list; no new role leakage. |
| `src/lib/context/attention.ts` | Existing featured meal context | Uses existing recommendation engine; no separate ranking path. |

## 2. Role context matrix

Implemented in `src/lib/food/recommendation-policy.ts`:

| Role / context | Meal (default) | Breakfast | Lunch / Dinner | Matching context |
|---|---:|---:|---:|---:|
| Existing recipe (`mealRole` undefined) | allowed | allowed | allowed | allowed (preserves 173 recipes) |
| `complete` | allowed | allowed | allowed | allowed |
| `breakfast` | allowed | allowed | no | allowed in breakfast |
| `snack` | no | no | no | allowed in snack context / planner snacks slot |
| `dessert` | no | no | no | allowed in dessert context / Discover |
| `beverage` | no | no | no | allowed in beverage context / Discover |
| `side` | no | no | no | allowed in side context / Thali accompaniment |
| `condiment` | no | no | no | allowed in condiment context; excluded from Thali |
| `premix` | no | no | no | allowed in premix context; excluded from Thali |

Test evidence in `src/lib/data/__tests__/stage-d.test.ts`:
- `meal` context rejects `maharashtrian-thecha`, `instant-sambhar-premix`, `dahi-tadka`, `quick-homemade-kimchi`, `instant-amla-candy`, `shahi-tukda-rolls` and `badam-milk`.
- Matching contexts accept each role (`condiment`, `premix`, `side`, `snack`, `dessert`, `beverage`).
- `matchRecipes` with default meal context excludes `instant-amla-candy`, `badam-milk` and `maharashtrian-thecha`; snack context includes `instant-amla-candy` and excludes `badam-milk`; beverage context includes `badam-milk` and excludes `instant-amla-candy`.
- `complete` recipe `paneer-bhurji-rice-raita` is allowed for lunch and dinner; breakfast recipe `whole-green-moong-dhokla` is allowed for breakfast and excluded from dinner.
- Existing recipes remain allowed in default recommendations because `mealRole` is undefined.

## 3. Required safety and ranking checks

| Requirement | Actual result | Evidence |
|---|---|---|
| Thecha, chutneys, candy, premixes and beverages must not appear as standalone complete dinner recommendations | PASS | Role gate excludes condiment, premix, snack and beverage from default meal context; `badam-milk` and `instant-amla-candy` tested excluded. |
| Snacks and desserts remain discoverable in appropriate contexts | PASS | Discover/search browse all recipes; role context allows snack/dessert; planner admits snack role in snacks slot. No snack or dessert is globally removed from catalog. |
| Sides eligible for legitimate accompaniment and Thali slots | PASS | Thali pool still allows side roles; category matcher now includes all `mealRole === "side"` recipes. Condiments/premixes remain excluded. |
| No global side exclusion from all Thali functionality | PASS | Verified in `ThaliBuilderScreen.tsx`; only `condiment` and `premix` are excluded from the Thali pool. |
| Missing primary ingredients prevent ready-to-cook claims | PASS | Existing strict match gate unchanged; `matchRecipes` requires all non-optional non-pantry ingredients unless substitution safety allows an owned swap; full match tests pass. |
| Assumed pantry rules unchanged | PASS | `ASSUMED_PANTRY` still has the same 15 entries (salt, oil, water, turmeric, chili-powder, cumin, mustard-seeds, garam-masala, coriander-powder, ginger-garlic, black-pepper, sugar, tea, vinegar, curry-leaves). No new ingredient was added. |
| Presence-only inventory does not imply sufficient quantity | PASS | Matching uses ingredient IDs only; grocery/planner requirements still calculate quantities. No sufficiency claim was introduced. |
| Uncertain image detections are not confirmed automatically | PASS | Scan flow and vision tests unchanged; user confirmation remains required. Existing `vision-failures`, `vision-fallback`, `route` and `allergy-confirmation` tests pass. |
| Allergy restrictions remain hard exclusions | PASS | `evaluateRecipe` / `filterForUser` gates unchanged; allergy-policy, allergen-policy, allergy-confirmation and m0-safety tests pass. New allergen profiles remain explicit; `dosakaya` remains fail-closed. |
| Dietary restrictions remain hard exclusions | PASS | `dietAllows` unchanged; diet tests and m0-safety tests pass. |
| Partial nutrition cannot produce misleading protein-based rankings | PASS | Existing `nutrientForRanking` availability semantics unchanged; ranking does not use unresolved/zero-placeholder protein. Nutrition integration tests pass. |
| Search and recipe-detail access remain functional | PASS | Discover uses policy browse/filter; 37 new recipes appear in catalog; dev server `/` returned HTTP 200. Authenticated detail journey is separately not verified. |
| Existing recommendation engine used; no parallel ranker | PASS | All callers route through `recommendation-policy.ts` and `match.ts`; only role context filtering added. |

## 4. Confirmed defect fixed in D1

Stage D's `isPrimaryMealRole` only excluded condiment, premix and side. That let new snack, dessert and beverage recipes enter standalone meal recommendations and Home meal shelves (for example `badam-milk` under a meal shelf). D1 added context-aware role eligibility and regression tests. It also fixed the planner snacks slot and Thali side-category matching.

## 5. Not verified

Authenticated production recommendation from a real uploaded ingredient photo was not run. The existing browser state needed normal sign-in and allergy preference review, and no real ingredient photographs were supplied during D1. This is reported as **NOT VERIFIED** in `STAGE_D1_AUTHENTICATED_BROWSER_REPORT.md`.
