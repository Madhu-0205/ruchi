# RUCHI M0.2.1 — Independent Closure Review

**Phase reviewed:** M0.2 (nutrition trust & allergy policy hardening)
**Review type:** read-only, independent of the M0.2 implementation report
**Date:** 2026-11-28
**Branch:** `main` · **HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1`
**`git status --short` at review start:** 331 entries
**Verdict:** **NOT APPROVED** — see §9

This review re-derived every claim from source. The M0.2 reports were read only to
establish what had been *claimed*, never as evidence. Where a claim and the code disagreed,
the code governs and the disagreement is recorded.

---

## 1. Repository safety

### 1.1 Recorded state (before any file was created)

| Item | Value |
|---|---|
| Branch | `main` |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| `git status --short` lines | **331** |
| Staged changes | none |
| Commits made during review | none |

No application code, test, configuration, schema or migration was modified. No dependency was
installed. No `commit`, `push`, `reset`, `clean`, `stash`, `rebase` or `checkout` was run. The
only writes in this phase are the four documents named in §11 of the mission, all inside
`audit-work/`.

### 1.2 Pre-existing dirty work

The worktree was dirty before M0.2 and remains dirty. It contains, among much else:
B0.8 sync/auth work (`src/lib/auth/*`, `src/app/api/auth/`, `src/lib/store/persistence/`),
Clerk identity (`src/lib/auth/clerk-*`, `src/components/auth/`), the `src/lib/food/` module,
the `src/lib/scan/` module, ~200 earlier audit documents, screenshots and PNGs, `tmp/`,
`review/`, `docs/product/`, `scripts/`, and migrations `0007_cooking_stats_dedupe.sql` +
`supabase/tests/verify-0007.sh`.

None of it is attributable to M0.2 without a baseline file list, and **no baseline file list
exists** — the M0.2 baseline was recorded as a *count* (326). Exact per-file attribution of the
331 entries is therefore **not establishable** (see §8).

### 1.3 M0.2 implementation surface inspected

Production (all present, all containing the described change):

```
src/lib/food/allergens.ts                    src/lib/store/index.ts
src/lib/food/measurement-types.ts            src/lib/personality.ts
src/lib/food/measurement-resolver.ts         src/lib/notifications/opportunities.ts
src/lib/food/partial-data.ts                 (NEW)
src/lib/food/recommendation-policy.ts        src/components/RecipeCard.tsx
src/lib/engine/units.ts                      src/components/screens/HomeScreen.tsx
src/lib/engine/nutrition.ts                  src/components/screens/MealDetailScreen.tsx
src/lib/engine/search.ts                     src/components/screens/CookingMode.tsx
src/lib/types/index.ts                       src/components/screens/KitchenScreen.tsx
src/lib/auth/supabase-data.ts                src/components/screens/DiscoverScreen.tsx
src/lib/store/persistence/envelope.ts        src/components/screens/ProfileScreen.tsx
```

Tests: `src/lib/food/__tests__/m0-2-trust.test.ts` (NEW) plus the 9 updated suites named in the
M0.2 regression report.

Reports: `audit-work/RUCHI_M0_2_IMPLEMENTATION_REPORT.md`,
`audit-work/RUCHI_M0_2_REGRESSION_TEST_REPORT.md`, `audit-work/RUCHI_M0_2_CLOSURE_REPORT.md` —
all three present, untracked, and unmodified by this review.

### 1.4 Independent verification re-run

| Check | Command | Exit | Output |
|---|---|---|---|
| Typecheck | `npx tsc --noEmit` | **0** | no diagnostics |
| Full suite | `npx vitest run` | **0** | 95 files passed, 1 skipped (96) · 1,471 tests passed, 1 skipped (1,472) |

These match the M0.2 numbers exactly. `next lint` and `next build` were **not** re-run: they
add no trust evidence a typecheck plus the suite does not already give, and the review is
read-only. Their M0.2 result (exit 0 each) is therefore accepted as *reported, not re-verified*.

---

## 2. F-01 — Allergy policy default hardening

### 2.1 The policy primitive

`src/lib/food/allergens.ts:96` — `allergyPreferenceState(prefs)`:

```
inspectAllergySelection(allergies) === "unrecognized"        → "unrecognized"
status === "confirmed_none"     && known.length === 0        → "confirmed_none"
status === "confirmed_selection" && known.length > 0         → "confirmed_selection"
status === "unrecognized"                                    → "unrecognized"
otherwise                                                    → "needs_review"
```

Every branch was traced against inputs:

| Input | Result | Correct? |
|---|---|---|
| `{ allergies: [] }` (no marker) | `needs_review` | yes |
| `{ allergies: ["milk"] }` (no marker) | `needs_review` | yes |
| `{ allergies: [], allergyStatus: null }` | `needs_review` | yes |
| `{ allergies: [], allergyStatus: "confirmed" }` (malformed) | `needs_review` | yes |
| `{ allergies: ["milk"], allergyStatus: "confirmed_none" }` (contradictory) | `needs_review` | yes |
| `{ allergies: [], allergyStatus: "confirmed_selection" }` (contradictory) | `needs_review` | yes |
| `{ allergies: ["dairy"] }` (unknown id) | `unrecognized` | yes |
| `{ allergies: [], allergyStatus: "confirmed_none" }` | `confirmed_none` | yes |
| `{ allergies: ["milk"], allergyStatus: "confirmed_selection" }` | `confirmed_selection` | yes |
| `{ allergies: "milk" }` (non-array) | `unrecognized` | yes |

The pre-M0.2 fallback (absent marker ⇒ confirmed) is gone. Confirmation is now only ever an
explicit, shape-consistent user action. **No missing/null/malformed/contradictory input can
reach a confirmed state.**

### 2.2 The type boundary

- `src/lib/types/index.ts:286` — `UserPreferences.allergyStatus: AllergyPreferenceStatus`
  (required). Every trusted producer must state it.
- `src/lib/food/recommendation-policy.ts` — `PreferenceSlice` keeps `allergyStatus?: unknown`.
  This is deliberate and correct: it is the *untrusted* edge (persisted payload, server row,
  partial caller). The type does not prove anything there; the primitive does. Making it
  required would only move a cast to the edge.

### 2.3 Every production producer and caller inspected

| Location | Marker origin / use | Fail-closed? |
|---|---|---|
| `src/lib/store/persistence/defaults.ts:14` | new/guest user → `needs_review` | yes |
| `src/lib/store/persistence/envelope.ts:141-155` | `normalizeAllergyStatus`: only a shape-consistent marker survives; everything else → `needs_review`, explicit `unrecognized` preserved | yes |
| `src/lib/store/index.ts:323-331` | `serverPrefsForReview` → `needs_review` (or `unrecognized`) | yes |
| `src/lib/store/index.ts:938-949` | server has no allergy field / conflicting values → `needs_review` | yes |
| `src/lib/store/index.ts:959-966` | profile read failed → `needs_review` | yes |
| `src/lib/auth/supabase-data.ts:90` | `loadProfile` prefs literal → `needs_review` (server row cannot prove a device confirmation) | yes |
| `src/lib/auth/supabase-data.ts:130` | `upsertProfile` writes `allergyStatus ?? "needs_review"` | yes |
| `src/lib/engine/search.ts:121` | `searchRecipes` derives the state through the primitive | yes |
| `src/lib/engine/match.ts:40,102` | `MatchFilters.allergyStatus` required; runtime `?? "needs_review"` | yes |
| `src/lib/notifications/pipeline.ts:255-266` | server marker must match the array shape; otherwise `needs_review` / `unavailable` | yes |
| `src/lib/notifications/opportunities.ts:141,153,217,468,565-576` | `preferenceStatusOf` feeds `evaluateRecipe` and `discoverCategories`; `bestRecipeFor` defaults to `needs_review` | yes |
| `src/lib/data/taxonomy.ts:284-289` | `discoverBrowsingCategories` gated on `isGeneralCatalogBrowsing` | yes |
| `src/components/screens/HomeScreen.tsx:182,192,375,1384-1387` | explicit state in the filters memo | yes |
| `src/components/screens/KitchenScreen.tsx:74,109` | explicit `?? "needs_review"` | yes |
| `src/components/screens/DiscoverScreen.tsx:115-141` | `browseCatalog` / `filterForUser` / `discoverBrowsingCategories` | yes |
| `src/components/screens/MealDetailScreen.tsx:148-149` | `evaluateCooking`; Start disabled while blocked | yes |
| `src/components/screens/CookingMode.tsx:142-147,349-350` | blocked screen; no session minted for an unestablished dish | yes |
| `src/components/screens/ProfileScreen.tsx:116` | reads the primitive for its own banner | yes |

### 2.4 Behaviour that must be preserved — confirmed

- **Confirmed users unaffected.** `confirmed_none` with `[]` and `confirmed_selection` with a
  non-empty valid list both pass `evaluateRecipe`; allergen exclusion still fires
  (`F-01` test "keeps confirmed users working exactly as before", and
  `src/lib/food/__tests__/allergen-policy.test.ts:178-400`).
- **General browsing available while review is pending.** `browseCatalog`
  (`recommendation-policy.ts`) returns the diet-compatible full catalog when the state is
  `needs_review`, and `generalCatalogNotice` states that no dish is marked personally safe.
  `DiscoverScreen` shows it as `reviewNotice`. No safety claim is made.
- **Personalized recommendations blocked.** `evaluateRecipe` returns
  `preferences_review_required` before diet/allergen evaluation; Home and Kitchen therefore
  render no picks.
- **Cooking blocked.** `evaluateCooking` refuses `needs_review` and `unrecognized`;
  `CookingMode` returns a blocked screen and `beginCookingSession` is not called on direct
  entry.
- **Notifications blocked.** `pipeline.ts` refuses to build signals without a matching marker,
  and every opportunity builder passes the explicit status.

### 2.5 Observations (not failures)

- `normalizeAllergyStatus` (`envelope.ts:141`) validates the *marker*, not the identifiers, so a
  persisted `{allergies:["dairy"], allergyStatus:"confirmed_selection"}` survives storage
  unchanged. The safety guarantee does not depend on it: `allergyPreferenceState` and
  `isRecipeAllergenSafe` both re-run `inspectAllergySelection` first and return
  `unrecognized`/`false`. Defence in depth holds, but a future consumer reading
  `prefs.allergyStatus` **without** the primitive would see `confirmed_selection` beside an
  unknown id. Information-level (R-06).
- `DiscoverScreen.tsx:164-172` passes `{ ...prefs, allergies: [], allergyStatus: "confirmed_none" }`
  to `searchRecipes` while browsing. This synthesises a confirmed marker. It is not a safety
  claim: the result is intersected with the browsable pool (`allowedIds` from `browseCatalog`,
  which is diet-filtered and already refuses an `unrecognized` user entirely) and the review
  notice is on screen. Correct today, but it is the one place a confirmed state is manufactured
  from an unconfirmed one, and it must be re-checked if that intersection is ever removed (R-05).

### 2.6 Verdict — F-01: **RESOLVED**

Fail-closed at the primitive, required at the trusted type, explicit at every producer,
enforced at every caller inspected, with browsing preserved and recommendation/cooking/
notification gates intact.

---

## 3. F-02 — Featured hero completeness

### 3.1 The shared builder

`src/lib/food/partial-data.ts`:

| Symbol | Line | Behaviour |
|---|---|---|
| `recipePartialEvidence` | 60 | every selected line with `grams === null`, with `reasonKind` |
| `partialEstimateNotice` | 92 | groups by real cause, names the input, `+N more` cap |
| `featuredEstimateNote` | 107 | `null` when both complete; one line naming only the partial side |
| `featuredMealClaims` | 141 | `proteinLabel`, `costLabel`, `note` + both completeness flags |

`featuredMealClaims` derives both breakdowns from `computeNutritionBreakdown` /
`computeCostBreakdown`, so `nutritionComplete` and `costComplete` are the engine's own coverage
results, not a second opinion.

### 3.2 Both hero call sites use it

- `HomeScreen.tsx:354-357` — `featuredClaims` memo → `FeaturedMeal` (line 570-584) receives
  `proteinLabel`, `costLabel`, `estimateNote`.
- `HomeScreen.tsx:921-926` — the "Find my meal" result card computes
  `featuredMealClaims(best.recipe, people)` for the same component.
- `FeaturedMeal`'s prop type requires pre-qualified claims (comment at 1250-1253); it no longer
  derives availability or cost itself.

Cards receive the evidence summary instead of a boolean:
`HomeScreen.tsx:1154-1156, 1192-1194`, `KitchenScreen.tsx:162`, `DiscoverScreen.tsx:375`,
consumed at `RecipeCard.tsx:181-185`.

### 3.3 The six required combinations

| # | Combination | `proteinLabel` | `costLabel` | `note` | Assessment |
|---|---|---|---|---|---|
| 1 | nutrition complete + cost complete | `27g protein` | `~₹26` | `null` | clean presentation preserved |
| 2 | partial nutrition only | `~27g protein` | `~₹26` | "nutrition leaves out…" | correct |
| 3 | partial cost only | `27g protein` | `from ₹26` | "cost leaves out…" | correct |
| 4 | both partial | `~27g protein` | `from ₹26` | "nutrition and cost leave out…" | correct |
| 5 | nutrition unavailable | `— protein` | `from ₹26` | set by completeness | correct — never `0` |
| 6 | cost unavailable | `27g protein` | **`from ₹0`** | "cost leaves out…" | **incorrect — a missing cost renders as zero** |

Combination 6 is reachable at builder level: a recipe whose every line is unmeasurable makes
`computeCostBreakdown` return `total: 0, perServing: 0, complete: false`, and the builder turns
that into `from ₹0`. Nutrition has an availability channel that yields `—`; cost has none, and
the builder has no "no price at all" branch. The F-02 test asserts `proteinLabel` for the
`UNKNOWN` recipe but never asserts its `costLabel`.

**Reachability today:** none. Only `src/lib/data/ingredients.ts:340` (dosakaya) carries
`dataStatus: "unavailable"`, and every recipe that uses it has other, priced lines. So no
shipped recipe renders `from ₹0` — this is a latent builder defect, not a live one. Severity
Low (R-03).

### 3.4 Builder-level vs. DOM verification

Every statement above is verified by reading the builder and its call sites and by the 5 F-02
tests. **No rendered DOM was inspected.** React Testing Library is not installed, no component
render test exists, no browser run was performed in this review, and M0.2's own attempt failed
(its preview browser returned `chrome-error://chromewebdata/` for loopback). The JSX that prints
these strings is therefore **typechecked, not observed**.

### 3.5 Verdict — F-02: **PARTIAL**

Five of six combinations are handled correctly, complete recipes keep their presentation,
unavailable nutrition never becomes `0`, and both hero call sites go through one builder. The
sixth (cost entirely unavailable ⇒ `from ₹0`) is wrong in principle and unreachable in the
current catalog, and no visual verification exists.

---

## 4. F-03 — Savings integrity, including the server data flow

### 4.1 Client surfaces — all gated

| Surface | Evidence | Result |
|---|---|---|
| The gate | `src/lib/personality.ts:223-231` — `costComplete` is a **required** argument; returns `null` unless true | correct |
| Meal detail | `MealDetailScreen.tsx:88-90` (`costComplete`, `save`) + `437-470` ("at least ₹X", saving row only when `save !== null`, footnote explaining why none is claimed) | correct |
| Cooking completion | `CookingMode.tsx:225, 317-322` + `913, 1027-1031` (renders `₹X estimated saved` only when defensible; otherwise states no saving is claimed) | correct |
| Analytics | `CookingMode.tsx:317-325` — `saved` key omitted entirely when not defensible | correct |
| Weekly total | `src/lib/store/index.ts:1842` — `defensibleSavings(..., m.costComplete === true)` | correct |
| Per-meal (profile) | `ProfileScreen.tsx:89-96` — `savedNow` returns 0 unless `costComplete === true` | correct |

No caller of `defensibleSavings` exists outside `store/index.ts`, `MealDetailScreen`,
`CookingMode` and tests, so no unguarded path remains on the client. Unresolved lines are never
priced as free: `computeCostBreakdown` (`nutrition.ts:472-507`) pushes them to `unresolved` and
adds nothing.

### 4.2 Server data flow — traced end to end

**Step 1 — what the client computes.** `CookingMode.tsx:289-291` builds `costTotals` from
`computeCostBreakdown`; `cooked.cost` is the *floor* for a partial recipe. `finishCook`
(`CookingMode.tsx:296-308`) logs `cost`, `deliveryCompareCost` and both completeness markers.

**Step 2 — write path A (session log).** `store/index.ts:1148-1158`
→ `recordCookingCompletion` (`supabase-data.ts:312-325`) → RPC `p_cost_inr`,
`p_delivery_compare_inr`. The RPC signature
(`supabase/migrations/0003_cooking_stats.sql`, `record_cooking_completion(...)`) has **no
completeness parameter**, and `savings_inr` is
`generated always as (greatest(0, delivery_compare_inr - cost_inr)) stored`
(`0003_cooking_stats.sql:48`). Every row's saving is therefore derived from whatever cost the
client sent — partial included.

**Step 3 — write path B (legacy mirror).** `syncMeals` (`store/index.ts:437-452`) →
`insertCompletedMeals` (`supabase-data.ts:184-198`), which computes
`savings_inr: Math.round(Math.max(0, e.deliveryCompareCost - e.cost))` **in TypeScript with no
completeness gate** (`supabase-data.ts:195`) and writes it to a plain `int` column
(`0001_ruchi_init.sql:49`). This is a second server writer that F-03's client-side gate does not
cover.

**Step 4 — SQL aggregation.** `0007_cooking_stats_dedupe.sql:38-100` unions
`cooking_completions` and the deduped `completed_meals`, then
`coalesce(sum(r.savings_inr), 0)::int as total_saved` (line 88).

**Step 5 — response.** `fetchCookingStats` (`supabase-data.ts:330-353`) maps
`totalSaved: Number(row.total_saved ?? 0)` (line 348) into `cloudStats`.

**Step 6 — display.**

| Location | Rendered text | Completeness qualifier |
|---|---|---|
| `HomeScreen.tsx:467, 546-551` | `keptInPocket(cloudStats.totalSaved)` → **"₹1,840 kept in your pocket."** (from `personality.ts:96-98`) | **none** — a definite rupee amount |
| `HomeScreen.tsx:623-631` | `₹1,840` with the label `estimated saved` | "estimated", but still includes partial costs |
| `ProfileScreen.tsx:411` → `1231-1233` | `est. ₹1,840 saved` (all-time, signed in) | "est." only |

`hasRealStats` (`HomeScreen.tsx:467`) is `!!cloudStats && mealsCooked > 0` — one cook of any
kind is enough to show the figure.

### 4.3 The seven questions the mission asked

| # | Question | Finding |
|---|---|---|
| 1 | Where is `savings_inr` created/updated? | Two places: generated from `cost_inr`/`delivery_compare_inr` in `cooking_completions` (`0003:48`), and computed in the client and inserted into `completed_meals` (`supabase-data.ts:195`). Neither is editable after insert (append-only by policy/design). |
| 2 | Can its source `cost_inr` represent a partial cost? | **Yes.** `CookingMode` sends `costTotals.total`, which excludes every unresolved line. With 162 of 163 recipes partial, that is the normal case, not an edge. |
| 3 | Does a completeness flag exist anywhere in the server flow? | **No.** `grep -r "cost_complete\|costComplete\|nutrition_complete" supabase/` returns **0 matches**. Every column in both tables is a number or a timestamp; `profiles.extras` is per-user, not per-meal. |
| 4 | Does `totalSaved` include rows of unknown completeness? | **Yes, all of them** — there is no way to express completeness, so every row is included unconditionally. |
| 5 | Can the server distinguish complete from partial costs? | **No.** Not from `cost_inr`, not from any other column, not from a join. |
| 6 | Can existing SQL conditions safely exclude unknown records? | **No.** There is no predicate that identifies them. A date cutoff or a `cost_inr = 0` test would each *label* rows rather than identify them, and both are false: partial costs exist in every period, and a genuine cost of 0 is legal (`check (cost_inr between 0 and 100000)`). |
| 7 | Can historical data be interpreted safely? | **No.** Existing rows are indistinguishable from one another. No historical completeness value can be recovered, and inventing one is forbidden. |
| 8 | Is a migration genuinely required? | **Yes** — see §4.4. |

### 4.4 Alternatives evaluated (none implemented)

| Option | Verdict |
|---|---|
| Reuse existing metadata | **Impossible.** No per-meal JSON column, no free text, `servings`/`protein_g`/`calories`/`cost_inr`/`delivery_compare_inr` are all CHECK-constrained numerics. |
| Safe SQL view/query change using existing fields | **Impossible.** A view can only test what exists; no column encodes completeness. |
| Exclude "unknown" records | **Impossible to do honestly.** Any predicate would be a guess that mislabels real rows. |
| Stop sending cost/delivery for partial cooks (write-side only) | Requires changing the RPC body — itself a migration — and cannot repair historical rows, and zeroing a real cost would fabricate a value. Rejected. |
| Temporary suppression of the aggregate | Possible **only in the client** without a migration: stop rendering `cloudStats.totalSaved`. That silences the claim but leaves the server's authoritative figure wrong (and it is asserted by `supabase/tests/e2e-sim.mjs:285-295, 317-319, 344`). Suppressing it *in SQL* (`total_saved = 0`) is again a migration. |
| New completeness column + migration | **The only option that both stops new bad data and makes the aggregate defensible.** Needs: `cost_complete boolean not null default false` (default `false` = unknown, never `true`), written by the RPC and by `insertCompletedMeals`, and the 0007 view summing `savings_inr` only `where cost_complete`. Historical rows stay `false` and therefore stop contributing — the same fail-closed direction M0.2 already chose locally. |

### 4.5 Acceptance principle applied

> *A partial cost must never contribute to a figure presented as complete verified savings.*

`HomeScreen.tsx:548` prints a definite rupee amount labelled "kept in your pocket" that is the
sum of `greatest(0, delivery_compare_inr − cost_inr)` over rows whose `cost_inr` is a floor. For
any partial recipe the subtraction is too large, so the aggregate **systematically overstates**
what the user kept. The word "estimated" appears on the strip variant and the profile line, but
not on the `keptInPocket` sentence, and no surface states that the figure excludes unmeasured
ingredients. This is the F-03 defect, moved from the meal to the account aggregate.

### 4.6 Verdict — F-03: **NOT RESOLVED**

Resolved on every client surface and in the local store. **Open on the server aggregate**, which
is user-visible on Home (two places) and Profile (all-time). Not a regression: M0.2 declared the
gap and did not claim otherwise.

---

## 5. F-05 — Partial-data explanations

### 5.1 Classification comes from the resolver

`src/lib/food/measurement-types.ts:96-110` defines
`MissingEvidenceKind = density | capacity | piece_mass | conversion | composition | unknown_ingredient`,
and `MeasurementResult.reasonKind` (line 121).

`src/lib/food/measurement-resolver.ts` sets it on **every** `unresolved` return:

| Line | Branch | Kind |
|---|---|---|
| 269 | volume unit, no density | `density` |
| 282 | household measure, no ingredient (so no density is even reachable) | `density` |
| 290 | household measure, no explicit capacity | `capacity` |
| 298 | capacity resolved, no density | `density` |
| 314 | piece unit, no ingredient | `piece_mass` |
| 328 | piece unit, no piece-mass entry | `piece_mass` |
| 343 | conversion confidence `unknown` | `conversion` |
| 355, 371 | edible-portion failures | `conversion` |

`src/lib/engine/units.ts:165-171` propagates it; `src/lib/engine/nutrition.ts:367` sets
`unknown_ingredient` where the id is absent from the catalog and `380` sets `composition` where
the ingredient exists without composition data.

### 5.2 The required distinctions

| Required distinction | Evidence |
|---|---|
| density ≠ piece mass | `tsp/tbsp/ml` → `density`; `piece/clove/packet` → `piece_mass`. Separate branches, separate phrases ("no density on record" / "no piece weight on record"). Test: `m0-2-trust.test.ts` "names a missing density, not a piece weight" + "names a missing piece mass". |
| capacity ≠ density | capacity is tested **before** density for `cup/katori/glass` (line 286 before 294), so a cup with no capacity reports `capacity`, not `density`. Correct ordering. |
| composition ≠ conversion | `composition` only from `nutrition.ts:380`; `conversion` only from resolver confidence/edible-portion. |
| unknown ingredient identifiable | `unknown_ingredient` from `nutrition.ts:367`; `recipePartialEvidence` keeps `originalIngredientId` and the display name. |
| message reflects the actual reason | `REASON_PHRASE` in `partial-data.ts` is keyed by kind; the sentence is assembled per group. |
| no component parses prose | Searched every `reasonKind` consumer: the *only* classifier is `reasonKind`. `line.reason` is carried but never read to infer a cause; `partial-data.ts` reads `reasonKind` only. |

### 5.3 One fallback

`partial-data.ts:73` uses `line.reasonKind ?? "conversion"`. `invalid_input` results
(`measurement-resolver.ts:230-241`, 247-253, 335-337) carry no `reasonKind`, so an invalid
quantity/size/unit would be displayed as "no supported conversion". Recipe data is static and
valid, so this is unreachable from the catalog, but it means "every message names the actual
cause" is true for the six real causes and *defaulted* for the seventh (invalid input).
Severity Low (R-04).

### 5.4 Verdict — F-05: **RESOLVED**

The classification is produced where the evidence was checked, the six causes are distinct,
the surfaces share one sentence, and nothing parses prose. The `invalid_input` fallback is a
latent wording issue, not a misclassification of measurement evidence.

---

## 6. F-06 — Persisted completeness

### 6.1 The marker

`src/lib/types/index.ts:375-387` — `MealHistoryEntry` gains **optional**
`nutritionComplete?: boolean` and `costComplete?: boolean`, documented as "absent = unknown,
never complete".

### 6.2 Writer

`CookingMode.tsx:306-307` — `nutritionComplete: breakdown.complete`,
`costComplete: costTotals.complete`. Both are the engine's own coverage flags for the exact
values being stored.

### 6.3 Serialization

`envelope.ts:209-217` — each marker is copied only when `typeof === "boolean"`; a non-boolean is
dropped and the row stays readable. Nothing is synthesised. Verified by
`m0-2-trust.test.ts` "keeps the markers through persistence hydration" and "leaves a historical
row's completeness unknown rather than inventing one".

### 6.4 Readers

| Reader | Behaviour on absent/`false` |
|---|---|
| `weeklyProgress` (`store/index.ts:1842`) | contributes 0 to `saved`; meal/protein/streak unaffected |
| `ProfileScreen.savedNow` (`ProfileScreen.tsx:89-96`) | returns 0 |
| Anything else | none — no other reader consults the markers |

No consumer assumes missing metadata means complete. Historical rows are not relabelled: the
envelope preserves absence, and no migration or backfill touches them.

### 6.5 Server-side records — the separate persistence path

- `insertCompletedMeals` (`supabase-data.ts:184-198`) sends no completeness information; the
  tables have no column for it (§4.3 #3). Server rows are structurally completeness-blind.
- `mapMealRow` (`supabase-data.ts:202-215`) rebuilds `MealHistoryEntry` from a server row
  **without** either marker. So a history restored on a new device is entirely "unknown": every
  restored meal contributes 0 to `saved`, which is the correct fail-closed direction.
- `syncMeals` (`store/index.ts:437-462`) only *adds* remote rows for dish-days the device does
  not already hold, so a device's own rows keep their markers across a sync.
- `toHistoryEntries` (`pipeline.ts:141-153`) likewise carries no markers into the notification
  engine. No notification path calls `defensibleSavings`, so no savings claim is built there.

### 6.6 Observation — nutrition totals are not gated

`weeklyProgress` sums `m.proteinG` for **every** row regardless of `nutritionComplete`
(`store/index.ts:1843`), and `CookingStatsCard` renders it as `protein tracked`
(`ProfileScreen.tsx:1163-1168`), with the caveat "Protein is what the recipe provides, not a
record of what you ate. Savings are estimates…". No claim of completeness is made in words, but
the `nutritionComplete` marker exists and this display does not consume it — cost is gated,
nutrition is not. M0.2 chose this deliberately ("only the money claim is withheld") and it is
defensible, but it is an asymmetry the register records as R-07 (Low).

### 6.7 Verdict — F-06: **RESOLVED within its stated scope** (client store)

Marker written, preserved, never invented, never read as complete, historical rows untouched.
Server records carry no equivalent metadata — that is the same schema gap as F-03, not a defect
in the client implementation.

---

## 7. Regression and verification evidence

| Item | Independently verified |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npx vitest run` | exit 0 · 95 passed / 1 skipped files (96) · 1,471 passed / 1 skipped tests (1,472) |
| `npx next lint` / `npx next build` | **not re-run** — M0.2 reports exit 0; accepted as reported |
| Browser verification | **none.** Attempted by M0.2 and failed (loopback unreachable from the preview browser, `chrome-error://`). Not re-attempted here: this phase is read-only and must not start servers |
| Live Supabase | **none performed** |
| Test counts vs baseline | +26 tests (1,445 → 1,471) — consistent with 24 new M0.2 tests plus 2 added to existing suites |

`src/lib/food/__tests__/m0-2-trust.test.ts` contains 24 tests: F-01 ×6, F-02 ×5, F-03 ×4,
F-05 ×5, F-06 ×4. Counted from source, matching the dispatch and the report.

### 7.1 Do the tests exercise production entry points?

Yes, for the logic: `evaluateRecipe`, `evaluateCooking`, `filterForUser`, `browseCatalog`,
`dietAllows`, `searchRecipes`, `discoverCategories`, `computeCostBreakdown`,
`computeNutritionBreakdown`, `weeklyProgress`, `logCookedMeal`, `normalizeSnapshot`,
`featuredMealClaims`, `featuredEstimateNote`, `recipePartialEvidence`, `partialEstimateNotice`,
`defensibleSavings`. Nothing is a reimplementation of the behaviour under test.

### 7.2 Coverage by required area

| Area | Covered | Gap |
|---|---|---|
| Allergy policy defaults | yes — primitive, every policy entry point, browsing, cooking block, unknown ids, confirmed users | no test for `normalizeAllergyStatus` with an unknown id + confirmed marker (§2.5) |
| Hero claims | yes — 5 combinations | **combination 6 (`costLabel` when cost is entirely unavailable) untested**, and no DOM assertion |
| Client savings | yes — complete/partial/no-comparison + weekly + persisted partial | no test that `ProfileScreen.savedNow` or the JSX branches render nothing |
| Partial-data explanations | yes — density, piece mass, composition, unknown id, complete | no test for the `invalid_input` fallback; `capacity` is not exercised end to end |
| Persistence completeness | yes — round-trip, absent stays absent, partial cook, weekly count | protein display not covered |
| **Server aggregate savings** | **no** | no test touches `insertCompletedMeals`, `cooking_stats`, `total_saved` or `record_cooking_completion` |

The last row is decisive for the verdict: the one behaviour that fails has no test at all, and
`supabase/tests/e2e-sim.mjs:285-295` *asserts* exact savings values derived from partial-cost
inputs, i.e. the existing server tests would actively defend the current behaviour.

---

## 8. M0.2 implementation reconciliation

| Claim | Independent finding |
|---|---|
| 21 production files, 1 new | **Consistent.** All 21 paths exist and contain the described change. |
| 10 test files, 1 new | **Consistent** with the paths cited; the individual diffs are not separable (below). |
| Two new source/test files | Both exist. `src/lib/food/partial-data.ts` and `src/lib/food/__tests__/m0-2-trust.test.ts`. |
| Three new reports | Present and unmodified. |
| Five findings resolved | **Four of five.** F-01, F-05 resolved; F-06 resolved in scope; F-02 partial; F-03 not resolved. |
| `git status` 326 → 331 | **Count matches, attribution does not.** |

**Attribution problem.** `git status --short` reports `?? src/lib/food/` — the whole directory is
untracked, and it existed untracked before M0.2 (it holds `allergens.ts`,
`recommendation-policy.ts`, `measurement-*.ts` from earlier phases). Adding two files *inside* an
already-untracked directory therefore adds **zero** status entries. The delta is instead:

```
331 − 326 = +5  =  3 required M0.2 documents  +  2 entries this review cannot attribute
```

`RUCHI_M0_2_IMPLEMENTATION_REPORT.md` §9 states the delta was "exactly the two new source files"
(326 → 328). That is arithmetically impossible given how git counts untracked directories, and
it disagrees with `RUCHI_M0_2_CLOSURE_REPORT.md` §6, which says 326 → 331. The 328 figure looks
like a snapshot taken before the three documents were written, but as written it is a false
attribution. The two unattributed entries cannot be identified without a baseline file list,
which does not exist (several pre-existing untracked dirs — `tmp/`, `review/`, `scripts/`,
`docs/product/` — could account for them). Severity Low (R-08): a documentation defect, not a
product one.

**Exact per-file attribution of M0.2 versus pre-existing dirty work is not establishable** for
any *modified* file: `git diff` against HEAD mixes both, because the pre-M0.2 worktree was never
committed. The M0.2 file list is credible and matches the code, but the boundary between M0.2
and B0.8/P1/Phase-3 work on the same files (e.g. `HomeScreen.tsx`, `store/index.ts`,
`supabase-data.ts`) cannot be independently reconstructed.

---

## 9. Final verdict

# NOT APPROVED

The decisive condition is the mission's own definition:

> *NOT APPROVED: Any user-visible complete savings claim can still include partial or unknown
> cost data, or another critical trust defect remains.*

That condition is met. `HomeScreen.tsx:548` prints **"₹X kept in your pocket."** — a definite,
unqualified rupee amount — from `cloudStats.totalSaved`, which is
`sum(greatest(0, delivery_compare_inr − cost_inr))` over rows whose `cost_inr` is a *floor* for
any partial recipe. 162 of 163 recipes are partial, so this is the normal case. The same figure
appears as `est. ₹X saved` on Profile all-time. No completeness flag exists anywhere in the
server schema (0 grep matches in `supabase/`).

This is not a criticism of the client work: M0.2's client-side gating is thorough, correct, and
consistently applied, and M0.2 explicitly disclosed this remainder rather than hiding it. The
verdict follows from the acceptance principle, applied to the surface M0.2 could not fix.

**What would change the verdict to APPROVED:**
1. A migration adding `cost_complete boolean not null default false` to the completion records,
   written by `record_cooking_completion` and by `insertCompletedMeals`, with the 0007 view
   summing `savings_inr` only where it is true (historical rows stay `false` = excluded); **and**
2. `total_saved` either excluded from the payload or rendered with an explicit
   "excludes ingredients we can't price" qualifier until the backfill question is settled; **and**
3. R-03 (`from ₹0`) and R-07 (ungated protein total) dispositioned.

**APPROVED WITH CONDITIONS was considered and rejected**, because that grade requires "no
misleading savings claim is exposed", and the Home sentence is exactly such a claim.

---

## 10. Method and limitations

- Everything above was derived by reading production source and running the typechecker and
  test suite. No claim rests on the M0.2 reports.
- **Not verified:** any rendered UI (no browser, no DOM test), any Supabase query or RLS
  behaviour, any notification delivery, any cron, any save/load against a real database, any
  behaviour behind a signed-in session.
- **Not re-run:** `next lint`, `next build`.
- Line numbers refer to the worktree state at HEAD `9bb67bd…` plus uncommitted changes.
- The two unattributed `git status` entries (§8) and the M0.2 report's own count discrepancy are
  recorded, not resolved.
