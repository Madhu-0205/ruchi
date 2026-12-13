# RUCHI M0.1 — Independent Implementation Review

**Mode:** read-only audit. No source, test, config or data file was modified.
**Branch:** `main` · **HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1` (unchanged)
**Worktree:** 322 entries in `git status --porcelain` (dirty; not clean, not claimed clean)
**Date:** 2026-11-27

---

## 1. Baseline and report availability

### 1.1 Reports found

All five M0 reports **do exist** and were located:

| Document | Path | Size |
|---|---|---|
| Implementation | `audit-work/RUCHI_M0_IMPLEMENTATION_REPORT.md` | 9,395 B |
| Allergy safety | `audit-work/RUCHI_M0_ALLERGY_SAFETY_VERIFICATION.md` | 5,702 B |
| Food data integrity | `audit-work/RUCHI_M0_FOOD_DATA_INTEGRITY_REPORT.md` | 7,235 B |
| Regression tests | `audit-work/RUCHI_M0_REGRESSION_TEST_REPORT.md` | 5,953 B |
| Closure | `audit-work/RUCHI_M0_CLOSURE_REPORT.md` | 6,607 B |

They were re-read but not trusted: every claim below is re-derived from source and executed
checks. Where a report's claim could not be reproduced it is recorded in the Findings Register.

### 1.2 Attribution limits

HEAD is a single commit several hundred files behind the worktree, so Git cannot separate

- pre-existing dirty work (`src/lib/recipes-*.ts`, UI, auth, store, notifications pipeline,
  docs, config, `package.json`, `next.config.ts`, `middleware.ts`),
- untracked pre-existing work (`audit-work-previous/`, `docs/product/`, `review/`,
  `src/app/api/auth/`, Clerk components, etc.),
- M0 changes.

This audit therefore attributes M0 by **content evidence** (code that matches M0's stated
mechanisms and the M0-only test file), not by commit diff. No exact per-file attribution is
claimed where Git cannot establish it. See §8.

### 1.3 Executed in this audit

| Command | Exit | Result |
|---|---|---|
| `npx tsc --noEmit` | 0 | No type errors |
| `npx vitest run` | 0 | 94 files passed, 1 skipped (95) · 1,445 tests passed, 1 skipped (1,446) |

Not executed in this audit (and not claimed): `next lint`, `next build`, any browser session,
any Supabase query, any notification delivery. Lint/build were reported by M0; this review
neither re-runs nor relies on them.

---

## 2. M0-A — Allergy safety

### 2.1 The gate chain

`allergyPreferenceState` (`src/lib/food/allergens.ts:93`) is the primitive.
`evaluateRecipe` (`src/lib/food/recommendation-policy.ts:99`) is the decision.
`evaluateCooking` (`:256`) is the cooking gate. Production call sites:

| Call site | Passes |
|---|---|
| `src/lib/engine/match.ts:106` | `MatchFilters`-derived prefs, `allergyStatus` **required by type**, runtime `?? "needs_review"` |
| `src/lib/engine/match.ts` near/choose | same `MatchFilters` object |
| `src/lib/engine/search.ts` (Discover filter + search) | `filters.allergyStatus ?? "needs_review"` |
| `src/lib/data/taxonomy.ts:272-276` | caller-supplied `PreferenceSlice` |
| `src/components/screens/MealDetailScreen.tsx:135` | `evaluateCooking(recipe, prefs)` from store |
| `src/components/screens/CookingMode.tsx:143` and `:326` | `evaluateCooking(currentRecipe, useRuchi.getState().prefs)` |
| `src/lib/notifications/opportunities.ts:247,287,303,359` | `preferenceSliceFor(signals)` from `preferenceStatusOf` |

### 2.2 Is the legacy `undefined = confirmed` hole reachable in production?

`allergens.ts:104-108` returns `confirmed_none` / `confirmed_selection` when
`allergyStatus === undefined`. `UserPreferences.allergyStatus` is optional
(`src/lib/types/index.ts:282`), so the *type system does not stop* an undefined value.

Traced every production producer of `prefs`:

| Producer | What it sets | Reachable undefined? |
|---|---|---|
| Store initial state | `DEFAULT_PREFERENCES` → `allergyStatus: "needs_review"` (`src/lib/store/persistence/defaults.ts:14`) | No |
| Persisted hydration | `normalizeSnapshot` → `normalizeAllergyStatus` forces `needs_review` when the marker is missing/invalid (`src/lib/store/persistence/envelope.ts:152-173`) | No |
| Legacy envelope migration | `normalizeSnapshot` (`src/lib/store/persistence/migration.ts:199`) | No |
| New-owner server load | `serverPrefsForReview(prefs, allergyState)` forces `needs_review`/`unrecognized` (`src/lib/store/index.ts:324-331`, applied at `:906-911`) | No |
| Returning-owner server sync | explicit `needs_review` on missing server prefs or conflict, and on failed profile read (`src/lib/store/index.ts:938-950`, `:958-966`) | No |
| Local edit | `setPrefs` merges, never deletes (`src/lib/store/index.ts:1115-1129`) | No |
| Server profile read | `loadProfile` builds a prefs object **without** `allergyStatus` (`src/lib/auth/supabase-data.ts:78-94`) but its only consumer wraps it in `serverPrefsForReview` | No (by consumer, not by construction) |

**Conclusion:** no production path reaches the policy with `undefined`. The legacy branch is a
**latent HIGH-severity defect** (contract violation with no current exploit) rather than a live
bypass. It is *enshrined in a test*: `src/lib/food/__tests__/allergy-confirmation.test.ts:45`
asserts `allergyPreferenceState({ allergies: [] }) === "confirmed_none"`.

### 2.3 Invariants from the brief

| # | Invariant | Result | Evidence |
|---|---|---|---|
| 1 | `needs_review` allows general browsing | PASS | `browseCatalog` + `isGeneralCatalogBrowsing`; Home `HomeScreen.tsx:359-377` with `reviewNotice` rendered at `:1111`; Discover `DiscoverScreen.tsx:111-125,132` |
| 2 | `needs_review` blocks personalised recommendations | PASS | `recommend` returns `[]`; `featured = shown[0]` therefore null (`HomeScreen.tsx:348`) |
| 3 | `needs_review` blocks cooking | PASS | `evaluateCooking` + gate screen (`CookingMode.tsx:326-345`); `MealDetailScreen.tsx:89` refuses to navigate |
| 4 | Unknown allergen ids preserved & fail closed | PASS | `inspectAllergySelection` → `unrecognized`; pipeline passes `unknownIds` (`pipeline.ts:367-369`); `generateOpportunities` returns `[]` |
| 5 | Diet filtering during browsing | PASS | `browseCatalog` filters `dietAllows`, verified by test |
| 6 | Direct recipe URL cannot bypass | PASS with caveat | detail page renders with `unsafeReason` banner (`MealDetailScreen.tsx:167-178`) and cooking blocked; browsing is intentionally allowed |
| 7 | Cook sessions cannot be created unconfirmed | PASS | `beginCookingSession` only behind `evaluateCooking(...).allowed` (`CookingMode.tsx:141-147`) |
| 8 | Notifications cannot use unavailable prefs | PASS | explicit `PreferenceRead` union (`pipeline.ts:77-83`), `:352-370`, outer gate `opportunities.ts:525` |
| 9 | Both endpoints enforce consistently | PASS | `/api/notifications/run/route.ts:71` and `/api/notifications/check-now/route.ts:76` both call the same `processUser` |
| 10 | No silent missing→confirmed fallback | **FAIL (policy primitive)** | `allergens.ts:104-108`; see F-01 |

### 2.4 Notification discrepancy — adjudicated

The original audit's claim ("notification paths do not pass allergy status") is **not
reproducible at the public entry point**: the fail-closed outer gate already existed
(`opportunities.ts:525`, `if (signals.preferences.status !== "ok") return []`), and the
pipeline already modelled preference failure explicitly.

The M0 report's counter-claim is **partly right and partly overstated**: the outer gate existed,
*and* builder-level functions did omit the review state before M0. Post-M0 inspection confirms
`preferenceStatusOf` is used by `preferenceSliceFor` and by `bestRecipeFor`, and every builder
call site passes it. So: pre-existing safety = outer gate + pipeline union; M0 addition =
builder-level derivation; no remaining gap found at either endpoint.

---

## 3. M0-B — Dosakaya

| Check | Result | Evidence |
|---|---|---|
| Distinct canonical record | PASS | `ingredients.ts:333-335` |
| Cucumber retained | PASS | `:319-321`, aliases `["cucumber","keera","kheera"]` |
| `dosakaya`, `dosakai`, `దోసకాయ` resolve to dosakaya | PASS | executed resolver probe |
| `yellow cucumber` → dosakaya | PASS | probe (longest-alias span wins) |
| Cucumber aliases never resolve to dosakaya | PASS | probe: `cucumber`/`keera`/`kheera` → `cucumber` |
| No alias collisions | PASS | executed check: 0 collisions across 94 ingredients |
| No invented nutrition/price/piece mass | PASS | zeros + `dataStatus: "unavailable"`, no `density`, no `avgPieceG`; `recordsFromLegacyIngredient` returns `[]`; totals/cost skip it with a reason |
| Recipe references valid | PASS | no recipe references dosakaya; `recipes-d.ts` cucumber line unaffected |
| Persisted-history risk | OPEN (documented) | users who scanned dosakaya pre-M0 may hold `cucumber`; no migration executed; must not be auto-rewritten |

---

## 4. M0-C — Measurement

Executed probe (`resolveMeasurement`):

| Request | Outcome |
|---|---|
| `1 tsp oil` | `unresolved` (reason: no density) |
| `1 tbsp turmeric` | `unresolved` |
| `1 cup rice` | `unresolved` (no capacity) |
| `1 tbsp water` | `resolved` 15 g |
| `1 clove garlic` | `unresolved` (no clove piece mass) |
| `1 packet noodles` | `unresolved` |
| `200 g paneer` | `resolved` 200 |
| `500 ml water` | `resolved` 500 |

`src/lib/engine/units.ts:141-170` contains **no factor**; it maps `count → piece` and delegates.
Vessel conversions live once in `src/lib/food/unit-conversion.ts:20-27` (5 ml / 15 ml, explicitly
documented as volume, not mass). `MEASUREMENT_UNIT_FACTORS` has no production consumer.

No universal 5 g/tsp, 15 g/tbsp, 200 g/cup, 100 g/packet or `?? 3` clove fallback remains.
Explicit `explicitGrams` override still wins and still rejects non-positive values.
Serving scaling (`scaledQuantity`) is untouched and cannot reintroduce a default: the resolver
receives the scaled quantity and the same evidence decision.

---

## 5. M0-D — Identity

| Check | Result |
|---|---|
| One implementation | PASS — `canonical-food.ts`; `identity-map.ts` is a 22-line re-export shim |
| No parallel resolver | PASS — `parse.ts` delegates per token; no alias table in it |
| Telugu combining marks preserved | PASS — normalizer keeps `\p{L}\p{N}\p{M}` (`ingredients.ts:15-22`); `దోసకాయ`, `పన్నీర్` resolve |
| Distinct Telugu words not merged | PASS — no alias collision in the catalog |
| Word boundaries | PASS — Unicode lookarounds; `yellow cucumber` resolves to dosakaya (longest span), not `cucumber` |
| Unknown stays unknown | PASS — `minapappu`, `kandipappu`, `senagapappu` → `not_found`; parse returns no mention |
| Ambiguity not silently resolved | PASS — `resolveAgainstCatalog` returns `ambiguous` with candidates; catalog itself has zero collisions |

Regional coverage is **incomplete, not wrong**: only two Telugu-script aliases exist in the
catalog (`పన్నీర్`, `దోసకాయ`) and three common Telugu dal names do not resolve (F-04).
`pesara pappu` correctly resolves to `moong-dal`.

---

## 6. M0-E — Nutrition and data trust

Verified mechanics:

- `computeNutrition` = `computeNutritionBreakdown(...).perServing` (`nutrition.ts:458-464`).
- Unavailable composition is skipped with a reason in nutrition, cost and provenance
  (`nutrition.ts:466-493`; `nutrition-provenance.ts`).
- `isNutrientAvailable` treats missing metadata as **not** available (`nutrition.ts:124-132`),
  so a legacy fallback zero cannot be displayed as a real value.
- Executed dataset measurement: **1 complete / 162 partial recipes of 163** — reproduced
  independently, matching the M0 report.
- Example: `masala-omelette` → unresolved `["milk","salt","chili-powder","oil"]`,
  279 kcal partial, cost ₹26 partial.

Presentation audit (this is where M0-E fails — see Findings F-02, F-03, F-05, F-06):

| Surface | Partial state shown? |
|---|---|
| `RecipeCard` (Home grids, Kitchen, Discover) | Yes — `nutritionIncomplete` (`RecipeCard.tsx:173-177`), wired at `HomeScreen.tsx:1149,1185`, `KitchenScreen.tsx:161`, `DiscoverScreen.tsx:371` |
| Meal detail | Yes — gold notice listing unresolved ingredients (`MealDetailScreen.tsx:254-261`) |
| Cooking completion | Yes — `!complete` note (`CookingMode.tsx:375`) |
| **Home featured hero** | **No** — protein and `~₹` rendered with only an availability check (`HomeScreen.tsx:561-565`, `FeaturedMeal` at `:1231-1273`) |
| **Meal-detail savings / delivery math** | **No** — `save = delivery − partial totalCost` (`MealDetailScreen.tsx:83`, rendered `:425-431`) treats a partial cost as the meal's cost |
| **Completion savings** | **No** — `defensibleSavings(cost, deliveryCost)` with partial `cost` (`CookingMode.tsx:885`) |
| Recipe authored `nutritionPerServing` | **Not consumed** by any UI or engine path — only `src/lib/types/index.ts:245`, `src/lib/data/schemas.ts:113`, data files and tests |

---

## 7. Tests

- New: `src/lib/food/__tests__/m0-safety.test.ts` — 37 tests, real call paths (engine entry
  points, Discover filter/search, policy, cooking, notification generation, resolver,
  measurement, nutrition breakdown, parse). Not helper-only.
- Existing suites re-run: 1,445 pass / 1 skip, including persistence (`envelope.test.ts`
  asserts missing marker → `needs_review`), notification preference retrieval, and the
  allergy suites.
- Gaps: no component-render tests (no RTL in the repo), no route-level test for
  `check-now`, no Supabase/network/E2E run, no browser verification. Nothing in this audit
  claims otherwise.

---

## 8. Implementation-record reconciliation

| Claim | Actual |
|---|---|
| 15 production files | Consistent with source evidence (types, ingredients, schemas, units, measurement-resolver, nutrition, nutrition-provenance, match, search, parse, canonical-food, identity-map, opportunities, HomeScreen, KitchenScreen). **Cannot be proven by Git** with the worktree dirty. |
| 19 test files updated | Consistent with observed contract-driven edits (e.g. `phase1a2-contract.test.ts`, `units.test.ts`, `m0`-adjacent suites). Unprovable by Git. |
| 6 created files | **Explained:** five M0 reports + `m0-safety.test.ts` = 6. |
| Five named reports | All five exist (`audit-work/`), verified. |
| HEAD/branch unchanged | Verified: `main`, `9bb67bd…`. |
| Existing dirty work preserved | Verified by inspection: unrelated modified/untracked files remain, including `audit-work-previous/`, `docs/product/`, auth/Clerk files. |
| "No source changes outside M0 scope" | Plausible but not provable; pre-existing dirty work is extensive. Not claimed as proven. |

Worktree status: 322 entries — **not clean**, and this audit made it no cleaner: it only added
four documents under `audit-work/`.
