# RUCHI M0.2 — Implementation Report

**Phase:** M0.2 (nutrition trust & allergy policy hardening)
**Scope:** remediation of M0.1 findings F-01, F-02, F-03, F-05, F-06 only
**Branch:** `main` · **HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1` (unchanged)
**Worktree:** dirty before and after (326 → 328 entries; see §9)
**Date:** 2026-11-28

---

## 1. Starting point

Inspected before any edit:

- the four M0.1 audit documents (`RUCHI_M0_1_INDEPENDENT_REVIEW.md`,
  `RUCHI_M0_1_FINDINGS_REGISTER.md`, `RUCHI_M0_1_CLOSURE_REPORT.md`,
  `RUCHI_M0_1_M1_READINESS_GATE.md`);
- the five M0 reports (`RUCHI_M0_*`);
- the exact source cited for F-01/F-02/F-03/F-05/F-06;
- `git rev-parse --abbrev-ref HEAD`, `git rev-parse HEAD`, `git status --short` (326 entries).

No M0.2 claim below rests on those reports: every finding was re-confirmed in the source before
being changed, and the unchanged findings (F-04, F-07, F-08, F-11) were left alone.

## 2. Design constraints honoured

| Constraint | How |
|---|---|
| No redesign, no new engine | Same decision functions, same math, same data |
| No fabricated data | No density, piece mass, price or nutrient value was added |
| No recipe edits to raise completeness | 1 complete / 162 partial is **unchanged** |
| No measurement-engine replacement | Resolver only gained a classification field on failures |
| No universal conversions reintroduced | Still one delegated `resolveMeasurement` path |
| No schema change / migration | F-06 handled inside the existing JSON recovery-tolerant envelope |
| No B0.8 / auth / env / dependency changes | Sync, Clerk, `.env*`, `package.json` untouched |
| Nothing destructive | No reset/clean/stash/checkout/commit/push |

---

## 3. F-01 — allergy policy fails closed

### 3.1 The primitive

`src/lib/food/allergens.ts` — `allergyPreferenceState`.

The legacy branch that mapped an **absent** marker to `confirmed_none` / `confirmed_selection`
is gone. The function now returns, in order:

1. `unrecognized` when any stored identifier is not a supported canonical id (unchanged);
2. `confirmed_none` only for an explicit marker **and** an empty valid list;
3. `confirmed_selection` only for an explicit marker **and** at least one valid id;
4. `unrecognized` when the marker explicitly says so;
5. **`needs_review` for everything else** — missing, `null`, malformed, contradictory.

So the safe state is now the default, not the caller's memory.

### 3.2 The type boundary

`src/lib/types/index.ts` — `UserPreferences.allergyStatus` is now **required** (it was optional
"for backwards compatibility"). Every producer must state the user's confirmation. Since
`PreferenceSlice` was `Pick<UserPreferences, …>`, the policy's *trusted* inputs are covered by
construction.

The policy boundary itself stays deliberately permissive:

```ts
// src/lib/food/recommendation-policy.ts
export type PreferenceSlice = Pick<UserPreferences, "diet" | "allergies"> & {
  allergyStatus?: unknown;
};
```

This is the **untrusted** edge (persisted payload, server row, partial caller). It remains
optional on purpose — the policy, not the type, decides what an absent marker means, and it now
means `needs_review`. Making it required would have forced a cast at that edge and still not
proven anything.

### 3.3 Producers and callers inspected

| Location | Change |
|---|---|
| `src/lib/auth/supabase-data.ts` `loadProfile` | Prefs literal now carries `allergyStatus: "needs_review"` — a server array cannot prove a device confirmation. This used to depend on `serverPrefsForReview` wrapping it; it is now safe by construction. |
| `src/lib/engine/search.ts` `searchRecipes` | The untrusted slice is passed through `allergyPreferenceState` instead of `allergyStatus ?? "needs_review"` (a cast that hid `unknown`). |
| `src/lib/notifications/opportunities.ts` `discoverOpportunity` | `discoverCategories` now receives `preferenceStatusOf(signals)`. It previously passed `{diet, allergies}` only, so the shelf query relied on the deleted fallback. |
| `src/lib/store/persistence/defaults.ts`, `envelope.ts`, `store/index.ts`, `match.ts` | Already explicit; verified unchanged and still explicit. |
| `src/components/screens/ProfileScreen.tsx` | Reads the primitive; unchanged behaviour, now fail-closed. |

### 3.4 Behaviour preserved (verified by tests)

General catalog browsing for review-required users, diet filtering during browsing, no
personalized recommendations before confirmation, no cooking before confirmation, unknown
identifiers fail closed, and confirmed users keep their selections and normal results.

---

## 4. F-02 — the featured hero states its uncertainty

### 4.1 New shared builder

`src/lib/food/partial-data.ts` (new) — `featuredMealClaims(recipe, servings)` returns the hero's
numbers **with** their completeness, so the most prominent surface cannot compute its own
optimistic version:

```ts
{ protein, proteinAvailable, costPerServing,
  nutritionComplete, costComplete,
  proteinLabel,   // "27g protein" | "~27g protein" | "— protein"
  costLabel,      // "~₹26" | "from ₹26"
  note }          // null when both are complete
```

### 4.2 Surfaces

`src/components/screens/HomeScreen.tsx`

- the main hero (`FeaturedMeal`) now takes `proteinLabel`, `costLabel`, `estimateNote` — it no
  longer derives availability or cost on its own;
- the second hero (the "Find my meal" result card, which had the same defect) uses the same
  builder;
- a partial dish renders `~27g protein · from ₹26` plus one line:
  *"Partial estimate — nutrition and cost leave out ingredients we can't measure yet."*
  When only one side is partial, only that side is named. Complete recipes are unchanged.

An unavailable nutrient still renders `— protein`; a missing value is never shown as `0`.

---

## 5. F-03 — no saving claim from an incomplete cost

### 5.1 One gate, one helper

`src/lib/personality.ts` — `defensibleSavings(cost, deliveryCost, costComplete)` now takes the
cost completeness as a **required** third argument and returns `null` unless it is true. Every
caller is forced to pass it, so no surface can silently compare a partial cost to a full
delivery price.

### 5.2 Surfaces

| Surface | Before | After |
|---|---|---|
| `MealDetailScreen.tsx` | `save = delivery − partial total`, always rendered (₹0 included) | Uses `computeCostBreakdown`; the saving row renders **only** when `costComplete`; per-person/batch copy becomes "at least ₹X"; a footnote says no saving is claimed and why |
| `CookingMode.tsx` completion | `defensibleSavings(cost, deliveryCost)` with partial cost | `costComplete` passed from the same cost breakdown; a partial cook shows "Cost covers only the ingredients we can measure, so no saving is claimed" |
| `CookingMode.tsx` `meal_completed` analytics | `saved: Math.max(0, delivery − partial)` | `saved` property omitted entirely when the comparison is not defensible |
| `src/lib/store/index.ts` `weeklyProgress.saved` | summed every row | only rows with `costComplete === true` |
| `ProfileScreen.tsx` per-meal `savedNow` | always computed | returns 0 unless `costComplete === true` |

Unresolved ingredients are never treated as free and no price is invented: the cost total is
reported as a **floor** ("at least ₹X"), which is what a partial sum actually is.

---

## 6. F-05 — the copy names the real missing input

### 6.1 The reason comes from the resolver

`src/lib/food/measurement-types.ts` gained `MissingEvidenceKind`
(`density | capacity | piece_mass | conversion | composition | unknown_ingredient`) and
`MeasurementResult.reasonKind`. `src/lib/food/measurement-resolver.ts` sets it on every
`unresolved` return, `src/lib/engine/units.ts` propagates it through `GramResolution`, and
`src/lib/engine/nutrition.ts` sets `composition` / `unknown_ingredient` where those causes
originate.

No message string is parsed: the classification is produced where the evidence was checked.

### 6.2 One sentence, four surfaces

`partialEstimateNotice(summary)` renders e.g.

> Partial estimate — excluded: Oil (no density on record). The numbers above leave them out.

Used by `RecipeCard`, `MealDetailScreen`, and the `CookingMode` completion screen; the phrases
are `no density on record`, `no household capacity on record`, `no piece weight on record`,
`no supported conversion`, `no nutrition composition on record`, `not in the ingredient catalog`.
The old "some countable ingredients need a weight" / "still need a verified piece weight" copy is
gone. Names are capped (`+N more`) so cards stay short.

`RecipeCard`'s prop changed from `nutritionIncomplete: boolean` to
`nutritionGap: PartialEvidenceSummary | null`, and all four call sites
(Home ×2, Kitchen, Discover) now pass the real summary.

---

## 7. F-06 — a persisted total carries its completeness

`src/lib/types/index.ts` — `MealHistoryEntry` gains two **optional booleans**:
`nutritionComplete`, `costComplete`.

Why optional rather than a new required field: the store's history lives inside the versioned,
recovery-tolerant JSON envelope (`ruchi.store.v2`), not SQL, so no migration is involved — and
optional is the honest representation of a historical row. Absent means **unknown**, which is
never treated as complete.

| Reader / writer | Change |
|---|---|
| `CookingMode.finishCook` | passes `nutritionComplete: breakdown.complete` and `costComplete: costTotals.complete` |
| `src/lib/store/persistence/envelope.ts` | preserves both when they are booleans; never synthesises them; a non-boolean is dropped and the row stays readable |
| `src/lib/store/index.ts` `logCookedMeal` / store shape | unchanged signature (`Omit<MealHistoryEntry, "id"|"cookedAt">`), fields flow through |
| `weeklyProgress.saved`, `ProfileScreen.savedNow` | fail closed on unknown/absent (see §5) |

Historical rows remain readable and still count as meals, protein and streak days; only the
**money claim** is withheld, because it is the claim that cannot be defended.

**Not done (documented, not executed):** the server-side `cooking_stats` view derives
`savings_inr` in SQL from `cost_inr`, and `Home` prints `cloudStats.totalSaved`. Carrying
completeness there needs a column and a migration — explicitly out of M0.2's authorised scope.
Proposal in §10.

---

## 8. Exact files modified

### Production (21 files, 1 new)

| File | Change |
|---|---|
| `src/lib/food/allergens.ts` | policy primitive fails closed |
| `src/lib/food/measurement-types.ts` | `MissingEvidenceKind`, `MeasurementResult.reasonKind` |
| `src/lib/food/measurement-resolver.ts` | sets `reasonKind` on every unresolved return |
| `src/lib/food/partial-data.ts` | **new** — evidence summary, notice, hero claims |
| `src/lib/food/recommendation-policy.ts` | `PreferenceSlice` documented as the untrusted edge with optional marker |
| `src/lib/engine/units.ts` | `GramResolution.reasonKind` propagated |
| `src/lib/engine/nutrition.ts` | `ResolvedRecipeLine.reasonKind`; composition/unknown classification |
| `src/lib/engine/search.ts` | derives the state through the primitive |
| `src/lib/types/index.ts` | `allergyStatus` required; `MealHistoryEntry` completeness markers |
| `src/lib/auth/supabase-data.ts` | server-loaded prefs carry `needs_review` |
| `src/lib/store/persistence/envelope.ts` | preserves history completeness markers |
| `src/lib/store/index.ts` | `weeklyProgress.saved` gated on a complete cost |
| `src/lib/personality.ts` | `defensibleSavings(cost, deliveryCost, costComplete)` |
| `src/lib/notifications/opportunities.ts` | discovery shelf uses the explicit review state |
| `src/components/RecipeCard.tsx` | names the real gap instead of "needs a weight" |
| `src/components/screens/HomeScreen.tsx` | hero takes qualified claims; both hero call sites; cards pass the gap |
| `src/components/screens/MealDetailScreen.tsx` | cost completeness, gated saving, real reason notice |
| `src/components/screens/CookingMode.tsx` | cost completeness, persisted markers, gated saving, real reason notice |
| `src/components/screens/KitchenScreen.tsx` | passes the real gap |
| `src/components/screens/DiscoverScreen.tsx` | memoised gap per card |
| `src/components/screens/ProfileScreen.tsx` | per-meal saving gated on completeness |

### Tests (1 new file, 9 updated)

See `RUCHI_M0_2_REGRESSION_TEST_REPORT.md`.

---

## 9. Git state

| | Baseline (before M0.2) | Final |
|---|---|---|
| Branch | `main` | `main` |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| `git status --short` entries | 326 | 328 |

The two new entries are exactly the two new source files
(`src/lib/food/partial-data.ts`, `src/lib/food/__tests__/m0-2-trust.test.ts`). No existing file
was deleted, renamed or reverted; no staged changes; nothing committed, pushed, reset, cleaned,
stashed or checked out. Pre-existing dirty work (B0.8 sync, auth, docs, earlier audit
documents) is untouched, and no earlier audit document was modified.

---

## 10. Remaining limitations

1. **Server-side savings are still completeness-blind.** `cooking_stats.savings_inr` and
   `cloudStats.totalSaved` (shown by `keptInPocket` on Home) derive money in SQL from `cost_inr`
   with no completeness input. Proposal: add `cost_complete boolean not null default false` to
   the cooked-meals table, write it from the client completion payload, and only sum
   `delivery_compare_inr - cost_inr` where it is true. **Not executed** — it is a schema change
   and needs explicit authorisation.
2. **Legacy local rows stop contributing to savings.** A row written before the markers existed
   is unknown, so it claims no saving. Meal counts, protein totals and streaks are unchanged.
   This lowers a historical "saved" number; it does not relabel any stored value.
3. **`chooseForMe` / `nearRecipes` are untouched** — they consume `MatchFilters`, whose
   `allergyStatus` was already required.
4. **Not fixed in this phase (unchanged from M0.1, all out of scope):** F-04
   (Telugu alias coverage), F-07 (`check-now` route test), F-08 (stale authored
   `nutritionPerServing`, unused), F-11 (`discoverCategories` naming). F-09/F-10 remain
   informational.
5. **No component-render tests.** The repository has no React Testing Library; the hero, card,
   detail and completion copy is verified through the pure builders they consume, not through a
   rendered DOM.
6. **No browser verification was possible** — see `RUCHI_M0_2_CLOSURE_REPORT.md` §4.
7. **162/163 recipes remain partial by data, not by code.** That is the honest state and was
   deliberately not changed.
