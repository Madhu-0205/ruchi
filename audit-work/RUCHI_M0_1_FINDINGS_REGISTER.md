# RUCHI M0.1 — Findings Register

Read-only audit. No finding below was fixed; each is documented with exact location and
reproduction. Severity uses: **Critical** (unsafe/misleading in production, blocks closure),
**High** (data-trust or safety contract violation with real user exposure), **Medium**
(inaccurate/incomplete behaviour with user-visible effect), **Low** (test/hygiene/copy gap),
**Info** (record correction).

---

## F-01 · HIGH (latent, not currently exploitable) — Policy primitive treats a missing allergy marker as confirmed

**Where:** `src/lib/food/allergens.ts:93-110`, branch at `:104-108`; type at
`src/lib/types/index.ts:282` (`allergyStatus?:`); server builder at
`src/lib/auth/supabase-data.ts:78-94` (constructs `UserPreferences` without `allergyStatus`);
test that locks the behaviour: `src/lib/food/__tests__/allergy-confirmation.test.ts:45`.

**What:** `allergyPreferenceState({ allergies: [] })` returns `confirmed_none`, and
`({ allergies: ["milk"] })` returns `confirmed_selection`. A caller that omits the review marker
is therefore treated as having confirmed their allergies.

**Why it is not a live bypass:** every production `prefs` producer forces an explicit state —
defaults (`persistence/defaults.ts:14`), hydration/repair (`persistence/envelope.ts:152-173`),
legacy migration (`persistence/migration.ts:199`), new-owner load (`store/index.ts:324-331`,
applied `:906-911`), returning-owner conflict/failure (`:938-966`), local edits (`:1115-1129`),
and the engine defaults (`match.ts`, `search.ts`).

**Reproduction:** `allergyPreferenceState({ allergies: [] })` in any script → `"confirmed_none"`;
`evaluateRecipe(recipe("paneer-egg-bhurji"), { diet:"non-vegetarian", allergies: [] })` →
`allowed: true` even though no review happened.

**Why it still matters:** it contradicts the M0 invariant "no fallback silently interprets
missing allergy information as confirmed", it is asserted as intended behaviour by a test, and
`loadProfile` already builds prefs without the marker — the safety currently depends on one
wrapper (`serverPrefsForReview`) plus engine defaults, not on the primitive.

**Smallest remediation:** make the primitive return `needs_review` for an absent/invalid marker,
make `UserPreferences.allergyStatus` required, update the ~10 test fixtures that rely on the
legacy default, and re-run the suite. No product redesign required.

---

## F-02 · HIGH — Home featured hero presents partial nutrition and partial cost as complete

**Where:** `src/components/screens/HomeScreen.tsx:561-565` (props passed to `FeaturedMeal`),
`FeaturedMeal` at `:1231-1273`, rendering at `:1270-1272`; `HomeScreen.tsx:392-393` for the
attention facts.

**What:** the hero receives `protein`, `proteinAvailable`, `costPerServing` — but no
completeness signal. `FeaturedMeal` therefore renders `27g protein` and `~₹26` for recipes whose
nutrition/cost exclude unresolved volume lines. Measured: **162 of 163 recipes are partial**
(`computeNutritionBreakdown(...).complete === false`).

**Why High:** M0-E's acceptance condition is that partial totals remain explicitly partial.
The card grids do this; the most prominent surface in the product does not.

**Reproduction:** set prefs to `confirmed_none`, open Home; the featured dish (e.g.
`paneer-egg-bhurji`) shows a protein figure and `~₹` with no partial marker, while the same dish's
detail page shows the partial notice and a different (higher) unresolved set.

---

## F-03 · HIGH — Savings / delivery-math claims use a partial cost as if it were the meal's cost

**Where:** `src/components/screens/MealDetailScreen.tsx:79-83` (`totalCost`, `save`),
rendered at `:425-431`; completion path `src/components/screens/CookingMode.tsx:885`
(`defensibleSavings(cost, deliveryCost)` with partial `cost`), fed from `:375-377`.

**What:** `save = deliveryCompare.cost − totalCost`, where `totalCost` now excludes every
unresolved line (oil, spices, milk…). The UI states the saving as money saved. With 162/163
recipes partial, the saving is systematically overstated and the per-serving cost understated.

**Reproduction:** `masala-omelette` → `computeCostBreakdown(...,2)` returns `complete:false`,
`total:26`; the detail page compares that ₹26 batch cost against the delivery price and prints a
saving that ignores the unresolved ingredients.

**Why High:** this is a factual money claim, not a cosmetic label. It was *introduced by* M0's
( correct) measurement correction, so it belongs to M0's remediation, not M1.

**Smallest remediation:** gate savings copy on `costBreakdown.complete` (and, separately, on
nutrition completeness for kcal claims) — show the number without the claim, or state it is a
minimum. No engine change.

---

## F-04 · MEDIUM — Telugu identity coverage is thin, not wrong

**Where:** catalog aliases (`src/lib/data/ingredients.ts`); executed resolver probe.

**What:** resolved: `pesara pappu → moong-dal`, `karivepaku → curry-leaves`,
`దోసకాయ → dosakaya`, `పన్నీర్ → paneer`. Not found: `minapappu`, `kandipappu`,
`senagapappu`. Only two Telugu-script aliases exist in the whole catalog, so free-text scanning
of Telugu script only recognises those two foods.

**Assessment:** unknown input fails safe (no mention, no guess), so this is a coverage gap for an
India-first product, not a safety or identity defect. Adding aliases is a data task requiring
verification; it was correctly not invented during M0.

---

## F-05 · MEDIUM — Partial-nutrition copy misattributes the cause

**Where:** `src/components/RecipeCard.tsx:173-177` ("some countable ingredients need a weight"),
`src/components/screens/MealDetailScreen.tsx:254-261` ("still need a verified piece weight").

**What:** after M0 the dominant cause of partial nutrition is a **volume** line with no sourced
density (measured: 162/163 recipes), not a missing piece weight. The user is told the wrong
reason, and the recipe page lists ingredient names without saying why they are unresolved
(`resolveRecipeLines` already carries a per-line `reason` that the UI does not surface).

**Reproduction:** open `masala-omelette`: unresolved `milk, salt, chili-powder, oil` are all
volume lines, yet the notice blames piece weights.

---

## F-06 · MEDIUM — Persisted meal history stores partial totals without a completeness flag

**Where:** `src/components/screens/CookingMode.tsx:275-290` (logs `computeCookedMealTotals`),
`src/lib/engine/nutrition.ts:535-550` (returns totals only), `src/lib/store/index.ts:1931-1939`,
`MealHistoryEntry` (`src/lib/types/index.ts` — no availability/completeness field).

**What:** each completed cook writes protein/calories/cost computed from resolved lines only,
with nothing recording that the numbers are partial. Any history, streak or savings statistic
built from `history` therefore treats partial values as facts, permanently.

**Reproduction:** complete a cook of `masala-omelette`; `history[0].calories` is the partial
batch total (279 for the 2-serving batch) with no marker.

**Note:** changing the persisted shape is a data-model change (migration) and is therefore out of
M0.1 scope by the audit rules; it should be scheduled explicitly rather than patched.

---

## F-07 · LOW — `check-now` endpoint lacks route-level test coverage

**Where:** `src/app/api/notifications/check-now/route.ts` (no `__tests__` directory);
`src/app/api/notifications/run/__tests__/route-methods.test.ts` exists only for `run`.

**What:** enforcement equality is proven by shared code (`processUser`), by reading both routes,
and by pipeline tests — not by an endpoint test. Risk is configuration drift (auth/opt-in
branching), not allergy logic.

---

## F-08 · LOW — Authored `nutritionPerServing` values are stale (verified unused)

**Where:** `src/lib/types/index.ts:245`, `src/lib/data/schemas.ts:113`, `src/lib/data/recipes-*.ts`;
consumers: none in `src/components`, `src/app`, or the engine (grep-verified).

**What:** the authored numbers were computed under the removed conversion assumptions and no
longer match the engine for volume recipes. Because nothing displays them, no user sees a false
value — but they must not be reintroduced as a fallback, and should be regenerated after the
density dataset lands.

---

## F-09 · INFO — Notification discrepancy adjudicated

The original audit's "notification builders do not pass allergy status" is not reproducible at
the public entry (`opportunities.ts:525` already returned `[]` for non-`ok` preference reads).
The M0 report's counter-claim is confirmed for the outer gate and for the M0 builder-level
additions. Neither report is fully right: the pre-M0 builders *were* individually unsafe if
reused, which is what M0 fixed.

---

## F-10 · INFO — 162/163 partial recipes is an honest data gap, not a code defect

Reproduced independently (`computeNutritionBreakdown` over all recipes). The only catalogued
density is water's SI definition (`ingredients.ts:723-729`); no other density/piece evidence
exists. Reversing this to raise completion would reintroduce fabricated mass and is explicitly
rejected.

---

## F-11 · LOW — `discoverCategories(prefs)` fails closed for review state, by design but undocumented in the API name

**Where:** `src/lib/data/taxonomy.ts:272-276` vs `discoverBrowsingCategories` (used by
`DiscoverScreen.tsx:132`). A non-store caller that passes prefs without a review state gets an
empty shelf set rather than browsing shelves. Safe, but easy to misuse; the two functions should
document their contract or be renamed.

---

## Findings summary

| Severity | Count | IDs |
|---|---|---|
| Critical | 0 | — |
| High | 3 | F-01 (latent), F-02, F-03 |
| Medium | 3 | F-04, F-05, F-06 |
| Low | 3 | F-07, F-08, F-11 |
| Info | 2 | F-09, F-10 |

No fabricated measurement, no incorrect canonical identity and no critical allergy bypass was
found. The blocking items are data-trust presentation (F-02, F-03) and the safety contract at the
policy primitive (F-01).
