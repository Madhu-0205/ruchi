# RUCHI M0.2.1 — M1 Readiness Gate

**Companion to:** `RUCHI_M0_2_1_INDEPENDENT_REVIEW.md` and
`RUCHI_M0_2_1_FINDINGS_REGISTER.md`
**Branch:** `main` · **HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1`
**Date:** 2026-11-28
**Status of M1:** **not started, and gated** (see §2)

This gate answers one question per area: *can M1 build on this without inheriting a defect that
would make the new work untrustworthy?* It does not plan M1, and no M1 code, migration or
schema was written.

---

## 1. How each area was judged

| Grade | Meaning |
|---|---|
| **READY** | The mechanism fails closed, is verified, and M1 may rely on it as ground truth |
| **READY WITH CONDITIONS** | The mechanism is correct, but the *data* or *evidence* behind it is thin; M1 may proceed only for the stated scope, and must not present the area as complete |
| **NOT READY** | A defect would propagate into any M1 feature that reads this area; M1 work depending on it is blocked |

---

## 2. Gate summary

| # | Area | Grade | Blocks M1? | Carried findings |
|---|---|---|---|---|
| 1 | Allergy safety | **READY** | no | R-05, R-06 (Info) |
| 2 | Food identity | **NOT READY** | yes, for identity/alias work | F-04 (M0.1) |
| 3 | Measurement engine | **READY WITH CONDITIONS** | no, within stated scope | — |
| 4 | Nutrition integrity | **READY WITH CONDITIONS** | no, within stated scope | F-08 (M0.1, dormant) |
| 5 | Client-side savings | **READY** | no | — |
| 6 | Server-side savings | **NOT READY** | **yes — hard block** | **R-01**, R-02, R-10 |
| 7 | Inventory & grocery arithmetic | **NOT READY** | **yes — hard block** | — (design, not a defect) |

**Overall: M1 is BLOCKED** for anything that depends on money, basket cost, quantity arithmetic
or food-identity expansion. Allergy, measurement and client-trust work could run in parallel
without inheriting R-01.

---

## 3. Area assessments

### 3.1 Allergy safety — READY

**Mechanism.** `src/lib/food/allergens.ts:96` fails closed on every non-explicit marker;
`src/lib/types/index.ts:286` requires the marker on trusted state;
`src/lib/food/recommendation-policy.ts` keeps it optional only at the untrusted edge where the
primitive, not the type, decides. `evaluateRecipe` refuses before diet/allergen evaluation;
`evaluateCooking` refuses `needs_review` and `unrecognized`; `CookingMode` refuses to mint a
session; `pipeline.ts:255-266` refuses to build notification signals without a matching server
marker.

**Verified.** All 17 production producers/callers traced (review §2.3), including persistence
normalisation, server load, profile conflict handling, `search.ts`, `match.ts`, `taxonomy.ts` and
every screen. Defence is layered: even a storage marker that contradicts the identifiers is
caught again by `inspectAllergySelection` in both `allergyPreferenceState` and
`isRecipeAllergenSafe`.

**Conditions.** None blocking. Two Info observations: browsing search synthesises a
`confirmed_none` marker for its own no-safety-claim call (R-05 — safe only while its result stays
intersected with the browsable pool), and the storage normaliser validates the marker but not the
identifiers (R-06 — safe because both policy functions re-validate).

**Verdict.** M1 may build on this as-is. Any new recommendation surface must route through
`evaluateRecipe`; any new persistence writer must state the marker explicitly.

---

### 3.2 Food identity — NOT READY

**Mechanism.** Canonical food identity (Phase 1B.1) and the catalog are deterministic; unknown
input fails safe rather than guessing.

**Blocking condition.** F-04 from M0.1 is unchanged: Telugu alias coverage is thin. M0.2
correctly did not touch it. A user typing a legitimate Telugu ingredient name that has no alias
gets no match — safe, but wrong from the user's point of view, and a food-identity feature built
on top would silently under-recognise.

**Verdict.** M1 identity/alias work must first establish coverage and a test that names the
expected vocabulary. Not a safety defect; a completeness one.

---

### 3.3 Measurement engine — READY WITH CONDITIONS

**Mechanism.** One resolver (`src/lib/food/measurement-resolver.ts`): mass converts exactly;
`ml/l/tsp/tbsp` need an ingredient density; `cup/katori/glass` need an explicit capacity *and* a
density; `piece/clove/packet` need a sourced piece mass. Nothing falls back to 1 gram, and there
is no implicit cup size. Every failure now carries a `MissingEvidenceKind`, so consumers explain
the real cause (F-05, resolved).

**Data condition — this is the real limit.** `createMeasurementCatalog`
(`measurement-resolver.ts:82-160`) builds evidence only from what the ingredient catalog
actually carries, and returns `householdCapacities: []` and `ediblePortions: []`
unconditionally. The result: exactly **one** density (water, from its SI definition), no
household capacities at all, and piece masses that are partly verified and partly legacy
`avgPieceG` marked `estimated`. Consequently 1 of 163 recipes measures completely.

**Verdict.** M1 may rely on the engine's *behaviour* (deterministic, fail-closed, correctly
classified). It may not treat measurement coverage as adequate, and any M1 feature that needs
volumes or household measures will hit the same one-density wall. Expanding coverage requires
sourced densities and capacities — a data-approval task, not a code task.

---

### 3.4 Nutrition integrity — READY WITH CONDITIONS

**Mechanism.** Unresolved lines contribute nothing and are reported, never zeroed
(`nutrition.ts:407-461`); `dataStatus: "unavailable"` ingredients are excluded with a reason
(`ingredients.ts:340`, dosakaya only); availability channels render `—` rather than `0`
(`formatNutrient`, `nutrition.ts:268-275`); the legacy-authoring path can only claim
`estimated`.

**Conditions.**

- 1 complete / 162 partial recipes. Honest, and deliberately unchanged by M0.2.
- **F-08 is dormant but live:** stale authored `nutritionPerServing` values still exist in the
  data and are still unused by every surface. M1 must not begin reading them; that would
  reintroduce authored numbers beside engine-computed ones with no provenance.
- Protein totals are summed without consulting `nutritionComplete` (R-07). Low, and M0.2 chose
  it deliberately.

**Verdict.** M1 may build on engine-computed nutrition. It must keep authored values dormant and
must not present partial totals as complete.

---

### 3.5 Client-side savings — READY

**Mechanism.** One gate, `defensibleSavings(cost, deliveryCost, costComplete)`
(`personality.ts:223-231`), with `costComplete` **required** so no caller can omit it. Every
surface passes the engine's own coverage flag: meal detail (`MealDetailScreen.tsx:88-90`),
completion (`CookingMode.tsx:225, 317-322, 913`), weekly total
(`store/index.ts:1842`), per-meal profile (`ProfileScreen.tsx:89-96`), and the analytics `saved`
property is omitted rather than faked (`CookingMode.tsx:317-325`). Unresolved ingredients are
never priced as free.

**Verified.** No caller of `defensibleSavings` exists outside those four production files and
tests, so there is no unguarded client path. 24 M0.2 tests plus 5 pre-existing call sites updated
for the required argument.

**Verdict.** M1 may treat the client's savings display as trustworthy. It must not introduce a
second, independent savings calculation.

---

### 3.6 Server-side savings — NOT READY (hard block)

**Defect.** `cooking_stats.total_saved` is `sum(savings_inr)` over rows whose `cost_inr` is a
floor whenever the recipe is partial (`0007_cooking_stats_dedupe.sql:88`; `savings_inr` generated
at `0003_cooking_stats.sql:48`; a second client-computed write at `supabase-data.ts:195`). No
completeness column exists anywhere in `supabase/` (0 grep matches). It is displayed unqualified
on Home (`HomeScreen.tsx:548`, `623-631`) and Profile (`ProfileScreen.tsx:411, 1231-1233`).

**Consequence for M1.** Any M1 figure derived from server money — value per cook, monthly
savings, ROI, "money kept", basket savings — inherits an overstatement that grows with usage.
This is not a small numeric drift: for 162 of 163 recipes the subtraction is systematically too
large.

**Why M1 cannot work around it.** No predicate identifies a partial row (§4 of the review);
no historical completeness value is recoverable; a write-side change cannot repair existing rows.

**Resolution required before M1 money work:** one migration adding
`cost_complete boolean not null default false`, written by the completion RPC and by
`insertCompletedMeals`, with the view summing only where true, plus the test in R-10. A
migration-free interim is possible only as *display* suppression, which hides the claim without
correcting the stored figure.

**Verdict.** Hard block. No M1 savings, value or ROI work may start until this is closed.

---

### 3.7 Inventory and grocery arithmetic — NOT READY

**Evidence.** Inventory is presence-only by design: `KitchenItem` carries
`qtyKnown?: boolean; // MVP: track presence, not quantity` (`src/lib/types/index.ts:296-301`).
There is no quantity on a kitchen item, so no arithmetic can be done on it. The nearest existing
surface is a per-recipe missing-ingredient list (`src/components/MissingIngredientList.tsx`),
which is name-level. A repository-wide search finds the word "grocery" **only in documentation**
— no source file implements a basket, aggregation or price roll-up.

**Consequence.** M1 grocery arithmetic would start from zero quantity data and would also need
cost completeness (R-01) to price a basket honestly. Any basket total would inherit both gaps.

**Verdict.** Hard block, and the larger of the two M1 gaps: it is missing capability rather than a
defect. It needs its own design phase (quantity model, aggregation rules, completeness rules)
before implementation.

---

## 4. Cross-cutting blockers

| Blocker | Areas affected | Clears when |
|---|---|---|
| R-01 server savings completeness | 6, 7, and any money-bearing M1 surface | migration + view + write paths + test |
| R-02 no server-side completeness metadata | 6, 7 | same migration |
| R-10 no server savings test | 6 | test added with the migration |
| F-04 alias coverage | 2 | identity coverage work |
| Measurement evidence (1 density, 0 capacities) | 3, and any volume-based M1 feature | sourced data approval |
| Inventory has no quantities | 7 | quantity model designed and stored |

---

## 5. What M1 may start on now

Permitted in parallel with the R-01 remediation, because none of it inherits a wrong claim:

- allergy-surface hardening and new recommendation entry points that route through
  `evaluateRecipe` / `evaluateCooking`;
- measurement-quality work that adds **sourced** densities or household capacities (data
  approval, no engine change);
- nutrition display work that consumes the existing availability channels;
- the small client fix-ups: R-03 (`from ₹0`), R-04 (`invalid_input` kind), R-07 (protein
  qualification);
- recipe-content work that keeps authored `nutritionPerServing` dormant.

**Not permitted:** any M1 savings/value/ROI figure, any basket or grocery arithmetic, any surface
that reads `cooking_stats.total_saved` as truth, and any migration outside the one described in
§3.6.

---

## 6. What this gate did not assess

- Rendered behaviour of any screen (no browser, no DOM test) — so "the gate holds in code" is
  not the same as "the user sees the blocked state".
- Live Supabase behaviour, RLS on `cooking_stats`, RPC permissions, notification delivery, cron.
- Any performance, accessibility or offline behaviour.
- Correctness of the recipe/nutrition dataset beyond the counts already established (94
  ingredients, 163 recipes, 1 complete).

---

## 7. Sign-off conditions

The M1 gate may be re-graded **OPEN (with conditions)** when:

1. R-01/R-02 are closed by an applied migration and the view sums only complete costs;
2. R-10's test exists and passes;
3. no surface renders an unqualified aggregate during the interim (or the interim is explicitly
   labelled);
4. R-03 and R-07 are dispositioned;
5. the inventory quantity model is designed before any grocery arithmetic is scheduled.

Areas 1, 3, 4 and 5 may proceed under their stated scopes today.
