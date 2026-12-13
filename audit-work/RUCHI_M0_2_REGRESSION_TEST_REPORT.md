# RUCHI M0.2 — Regression Test Report

**Branch / HEAD:** `main` @ `9bb67bd0226d3d258589e26681e07a724ae04eb1` (unchanged)
**Date:** 2026-11-28

---

## 1. Result summary

| Check | Command | Exit | Result |
|---|---|---|---|
| Typecheck | `npx tsc --noEmit` | 0 | no errors |
| Tests | `npx vitest run` | 0 | **95 files passed, 1 skipped (96)** · **1471 tests passed, 1 skipped (1472)** |
| Lint | `npx next lint` | 0 | "No ESLint warnings or errors" |
| Build | `npx next build` | 0 | compiled, 12 routes emitted |

Test-count movement against the M0.1 baseline (94 passed / 1 skipped files, 1,445 passed /
1 skipped tests):

| | Files | Tests |
|---|---|---|
| Baseline | 95 total (94 pass, 1 skip) | 1,446 total (1,445 pass, 1 skip) |
| Final | 96 total (95 pass, 1 skip) | 1,472 total (1,471 pass, 1 skip) |
| Delta | +1 file | **+26 tests** (24 new suite + 1 in `real-data` + 1 in `allergy-confirmation`) |

No test was deleted, skipped or weakened. Tests that encoded the behaviour M0.1 called unsafe were
**re-pointed at the correct expectation**, and the reasoning is recorded per file in §3.

---

## 2. New suite — `src/lib/food/__tests__/m0-2-trust.test.ts` (24 tests)

Synthetic recipes are built by overriding one catalog recipe's ingredient lines, so each test
asserts a code path rather than today's evidence:

| Fixture | Lines | Why |
|---|---|---|
| `COMPLETE` | `rice 100 g` | mass-only: every line resolves and is priced |
| `PARTIAL` | `rice 100 g` + `oil 1 tsp` | real totals **and** partial totals at once |
| `PIECE_GAP` | `onion 1 clove` | countable food with no clove mass |
| `COMPOSITION_GAP` | `dosakaya 100 g` | catalogued, no composition |
| `UNKNOWN` | `mystery-powder 100 g` | not in the catalog |

### F-01 — allergy policy (6 tests)
- the primitive itself fails closed for `[]`, `["milk"]` and `null` markers;
- every policy entry point (`evaluateRecipe`, `evaluateCooking`, `filterForUser`,
  `searchRecipes`, `discoverCategories`) refuses a marker-less preference set, and
  `evaluateRecipe` reports `preferences_review_required`;
- confirmed users are unaffected: `confirmed_none` allows, `confirmed_selection` blocks a
  paneer dish with `kind: "allergen"`;
- unknown identifiers stay fail-closed (`unrecognized`, empty browsing);
- general browsing remains available and diet-filtered while review is pending;
- cooking remains blocked while review is pending.

### F-02 — featured hero (5 tests)
- complete data → bare `27g protein` / `~₹26`, `note === null`;
- partial data → `~27g protein`, `from ₹26`, note naming **both** nutrition and cost;
- the note states each limitation alone (`featuredEstimateNote` × 4 combinations);
- an unavailable nutrient renders `— protein` and never `0g`;
- the real catalog still produces partial recipes, and the hero qualifies them.

### F-03 — savings (4 tests)
- complete cost → a real saving (₹114);
- partial cost → `null`, whatever the gap looks like;
- no delivery comparison → `null`;
- an unresolved ingredient is unpriced, **not free**: `unresolved` contains it, `complete` is
  false, no saving is claimable, and the measurable part is still reported for "at least ₹X".

### F-05 — partial-data explanations (5 tests)
- missing density → `density`, copy says "no density on record" and **not** "piece weight";
- missing piece mass → `piece_mass`, "no piece weight on record";
- missing composition → `composition`, "no nutrition composition…";
- uncatalogued ingredient → `unknown_ingredient`, "not in the ingredient catalog";
- a complete recipe returns `null`.

### F-06 — persisted totals (4 tests)
- the markers survive `normalizeSnapshot` hydration for both values;
- a historical row keeps them **absent** (not `false`, not `true`) and stays readable — the meal
  counts, the money claim does not;
- `logCookedMeal` persists a partial cook as partial (`costComplete: false`,
  `nutritionComplete: false`), then `weeklyProgress` counts it as a meal and claims no saving;
- a complete row contributes its saving, a partial row the same day does not (₹70, not ₹120).

---

## 3. Updated tests, file by file

### `src/lib/food/__tests__/allergy-confirmation.test.ts`
- The test that **locked F-01** (`allergyPreferenceState({ allergies: [] })` → `confirmed_none`)
  now asserts `needs_review`, extended to `undefined`, `null`, `"confirmed"` and a valid
  `confirmed_none` control. (1 → 2 tests.)
- New test: a missing or malformed allergy array is `unrecognized`, even when a marker claims
  confirmation.
- Nothing was removed; the legacy-hydration, browsing, cooking and direct-access tests in the
  same file are unchanged and still pass.

### `src/lib/food/__tests__/allergen-policy.test.ts` (11 sites)
These fixtures called the policy with `{diet, allergies}` only — i.e. they encoded the deleted
"missing marker = confirmed" default. Each now states the confirmation it was implicitly
assuming (`confirmed_none` with an empty list, `confirmed_selection` with a non-empty one).
One test's premise changed shape rather than intent: "Home editorial rows contain no meat for
the guest default" now asserts through **`browseCatalog`**, which is the actual Home path for a
`needs_review` guest (the old `filterForUser` call was reading the deleted default). The
assertion — no meat on Home for the guest default — is unchanged.

### `src/lib/food/__tests__/allergy-preferences.test.ts`
- "still works normally once the unknown id is removed" now passes `confirmed_none`, because
  removing an unknown id correctly requires a fresh confirmation rather than implying one.

### `src/lib/__tests__/real-data.test.ts`
- Five `defensibleSavings` calls updated for the required `costComplete` argument (all `true`);
- **new** test: `defensibleSavings(35, 190, false)` is `null` — a partial cost never produces a
  saving, however large the gap looks. (0 → 1 new test.)

### `src/lib/store/__tests__/weekly-progress.test.ts`, `weekly-progress-equivalence.test.ts`
- The history factories now set `nutritionComplete: true, costComplete: true`. Without the
  marker a row is unknown and claims nothing, so the fixture must state the completeness these
  tests are about. The arithmetic assertions (₹70, ₹80 saved) are unchanged.

### `src/lib/auth/__tests__/supabase-data.test.ts`
- The profile fixture now declares `allergyStatus: "confirmed_selection"`, and the upsert
  assertion follows it. Previously the fixture omitted the marker and the assertion expected the
  `?? "needs_review"` fallback — i.e. the test asserted that a confirmed user's state was
  silently downgraded. It now asserts the explicit state is uploaded.

### `src/lib/store/__tests__/account-switch-isolation.test.ts`, `storage.test.ts`
- `UserPreferences` fixtures gained `allergyStatus` (`confirmed_selection` /
  `needs_review`) as the type now requires.

---

## 4. What the suite does **not** prove

- **No DOM/render assertions.** React Testing Library is not installed and installing it is out
  of scope, so the hero/card/detail/completion wording is verified at the builder level
  (`featuredMealClaims`, `partialEstimateNotice`, `defensibleSavings`) plus by typechecking the
  call sites that consume them. A regression in JSX wiring would not be caught by these tests.
- **No browser or E2E run** (see closure report §4).
- **No Supabase, cron, push or notification delivery exercise.** `cooking_stats` /
  `cloudStats.totalSaved` remain unverified against a live backend, and their completeness gap is
  documented rather than fixed.
- **Synthetic fixtures are not the catalog.** They prove the code paths; the catalog-wide claim
  is separately asserted from real data in the F-02 test ("the normal case is partial") and by
  the unchanged M0 measurement of 1 complete / 162 partial recipes.
