# RUCHI — M0 Closure Report

**Phase:** M0 — Critical Safety & Food-Data Integrity Remediation
**Branch / HEAD:** `main` @ `9bb67bd0226d3d258589e26681e07a724ae04eb1` (unchanged; nothing committed)
**Verdict:** M0 is implemented and verified. One deliberate product consequence (partial recipe
nutrition without density evidence) is documented as the next phase's first dependency.

---

## 1. Acceptance gates

| Gate | Condition | Status | Evidence |
|---|---|---|---|
| M0-1 | Allergy review status enforced across all relevant recommendation paths | **PASS** | `MatchFilters.allergyStatus` required; engine routes through `evaluateRecipe` with runtime default `needs_review`; Home/Discover/Kitchen all pass an explicit state; 11 M0-A tests + existing allergy suites |
| M0-2 | Dish-specific notification safety verified | **PASS** | Outer `generateOpportunities` gate already existed (audit discrepancy recorded); the latent builder holes (`bestRecipeFor`, three `evaluateRecipe` calls) now derive `preferenceStatusOf`; blocked-read tests for legacy/needs_review/unavailable/unrecognized |
| M0-3 | Dosakaya has distinct canonical identity | **PASS** | New catalog record with Telugu + English aliases; resolves to `dosakaya`; zero alias collisions |
| M0-4 | Existing cucumber aliases preserved | **PASS** | `cucumber`, `keera`, `kheera` all resolve to `cucumber`; recipes unchanged |
| M0-5 | Unsafe universal volume→mass conversions removed | **PASS** | `resolveGrams` delegates to `resolveMeasurement`; tsp/tbsp/ml/cup/packet/clove without evidence return `null` + reason; water's SI density is the only positive case |
| M0-6 | Ingredient identity resolution consolidated | **PASS** | `canonical-food.ts` sole implementation; `identity-map.ts` re-export shim; `parse.ts` delegates per token; shared Unicode-aware normalizer |
| M0-7 | Nutrition handles unresolved quantities honestly | **PASS** | Unresolved lines carry reasons and contribute nothing; `dataStatus: "unavailable"` excluded from totals, cost and provenance; no placeholder zero becomes an estimate |
| M0-8 | Existing recipe and scanning workflows preserved | **PASS (with documented product impact)** | All recipes remain browsable, cookable and scannable; `parseIngredientText` still finds every mention; nutrition/cost for 162 of 163 recipes are now partial because densities are not sourced |
| M0-9 | Regression coverage added | **PASS** | 37 new tests in `m0-safety.test.ts` driving real call paths; 19 existing test files updated for the new contracts |
| M0-10 | Typecheck, lint and full tests pass, or failures documented | **PASS** | `tsc --noEmit` exit 0 · `next lint` 0 warnings/errors · `vitest run` 94 files / 1445 tests passed, 1 skipped · `next build` exit 0 |

No gate is marked passed merely because code changed: each is backed by an executed command or a
named test that fails on the pre-M0 behaviour.

---

## 2. Behaviour deltas shipped

1. A user whose allergy review is pending sees no personalised picks in Home, Kitchen, Discover
   filtered search or notifications, cannot start cooking, but can still browse the diet-compatible
   catalogue and open any recipe with an explicit "not asserted safe" reason.
2. An omitted review state now fails closed at every recommendation entry point, and a compile error
   at every typed call site.
3. A teaspoon/tablespoon/cup/packet/clove no longer becomes a gram weight without evidence; water is
   exact by definition.
4. Dosakaya is a distinct food with no invented nutrition, measurement, price or allergen claims.
5. Nutrition and cost totals exclude unresolved lines instead of inventing them, and say which lines
   are missing.

---

## 3. Remaining blockers and known limitations

| # | Item | Impact | Owner action |
|---|---|---|---|
| 1 | **No sourced density/household-capacity dataset** | 162/163 recipes report partial nutrition and cost; ranking signals (protein, ₹) are computed on resolved lines only | Next phase: source densities with provenance (same bar as `measurement-evidence.ts`), starting with oil, dairy, flours and the most-used spices |
| 2 | **Dosakaya composition, piece mass, allergen class** | Dosakaya is unbudgeted/unpriced and excluded from allergy users' recommendations | Source a reference (ICAR/NIN/USDA) before any value is added |
| 3 | **Declared `nutritionPerServing` in recipe data are stale** | Not displayed (UI reads the engine), but the dataset no longer reproduces them | Regenerate after (1) lands |
| 4 | **`allergyPreferenceState` still treats a missing status as confirmed** | A future direct `evaluateRecipe` caller that omits the field would be treated as confirmed | Small follow-up: fail closed inside the primitive and re-baseline its tests |
| 5 | **No component-render tests** | Kitchen note / Home gating verified through engine calls + source review only | Add RTL or Playwright coverage when the toolchain is approved |
| 6 | Historical pantry rows that stored dosakaya as `cucumber` | Silently wrong identity for those users | Manual confirmation flow (migration design in the Food-Data report) — not executed |

Nothing in this list was worked around with a placeholder value; each is an explicit dependency.

---

## 4. Deferred dependencies (by design)

- Full nutrition integration beyond honest partials (requires #1).
- Regeneration of declared recipe nutrition (#1, #3).
- B0.8 preference synchronization: untouched — no M0 change required it.
- Any database migration, environment, auth or deployment change: none performed.

---

## 5. Recommended next phase

**M1 — Measurement Evidence & Nutrition Completeness.** Populate a sourced density / household
capacity dataset with the same provenance discipline already used for piece masses, then re-measure
`buildCatalogMigration().summary.recipesNutritionComplete` (currently 1/163) as the acceptance
metric. In parallel, harden `allergyPreferenceState` so the review gate has no legacy default left
anywhere in the codebase.

---

## 6. Worktree accounting

- **Modified by M0:** 15 production files and 19 test files (see Implementation Report §2).
- **Created by M0:** `src/lib/food/__tests__/m0-safety.test.ts` and the five M0 reports in
  `audit-work/`.
- **Pre-existing and untouched:** all other tracked modifications (recipes data, UI, auth, store,
  notification pipeline, docs, config) and pre-existing untracked files, including the eight Phase A
  audit reports. No pre-existing file was reverted, overwritten or cleaned.
- **Git operations performed:** none beyond read-only inspection (`rev-parse`, `status`).
