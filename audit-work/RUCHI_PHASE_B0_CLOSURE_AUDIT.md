# RUCHI — Phase B0 Closure Audit
## Food Safety & Recommendation Correctness

Date: 2026-11-14
Audited against: the Phase B0 brief (scope 1–10, required tests, engineering requirements, restrictions, verification, deliverables).
Implementation report: `audit-work/RUCHI_PHASE_B0_IMPLEMENTATION_REPORT.md`

Verdict: **PASS with documented limitations.** Every scoped item is implemented and evidenced; the limitations are recorded in §6 and none of them leaves a known unsafe recommendation reachable.

---

## 1. Scope items

| # | Requirement | Evidence | Verdict |
|---|---|---|---|
| 1 | Audit the existing allergy preference model | Pre-B0: `prefs.allergies` existed in store + `profiles.extras.allergies`, sync read/write existed, **no editor and no enforcement**. Recorded in implementation report §2. | PASS |
| 2 | Identify how ingredients/recipes represent allergens | Ingredients are canonical ids with no allergen field; recipes reference ids only; no derived-form/cross-contact data. Registry now classifies all 93 ids (`INGREDIENT_ALLERGENS`). | PASS |
| 3 | Identify missing/unknown/ambiguous allergen info | Unknown = id absent from registry; ambiguous ids handled conservatively (coconut → tree nut, rava/atta/maida/bread/papdi/pani-puri shells → wheat, soy-sauce → soy+wheat, sambar-powder → mustard); generic `oil` documented as a residual gap. | PASS |
| 4 | Explicit allergy editing experience | Profile → ALLERGIES: ten chips, labelled group, `aria-pressed`, explanatory copy, `setPrefs({allergies})`; verified in Chromium (single and multiple selections persisted). | PASS |
| 5 | Conservative allergen filtering | `assessRecipeAllergens` + `filterForUser`; optional add-ins count; unknown status excludes when ≥1 allergy; coconut/derived forms handled conservatively. | PASS |
| 6 | Enforce before recommendations display | `match.ts`, `search.ts`, `taxonomy.ts`, Home, Discover, Kitchen, MealDetail, notifications all gate before rendering/fetching results. | PASS |
| 7 | Audit every recommendation entry point | Home editorial + quick rows + demo hero; Discover shelves, grid, search; engine `recommend`/`nearRecipes`/`chooseForMe`; Kitchen; direct recipe open; notification opportunities/plans/nudges/best-recipe. See implementation report §5. | PASS |
| 8 | Fix diet filtering (eggetarian receiving chicken) | Root cause was Home editorial bypassing prefs; fixed via policy. Engine semantics unchanged. Browser: guest eggetarian Home shows no chicken; engine diet tests still pass. | PASS |
| 9 | Unknown allergen info never silently safe | `assessRecipeAllergens` returns `unknown`; `evaluateRecipe` excludes with kind `unknown_allergen`; tested with synthetic `mystery-powder` and with absent registry entries; registry completeness test prevents future drift. | PASS |
| 10 | Clear explanations for exclusion / unconfirmed safety | `allergyExclusionNote` → "Hidden for you: N dishes containing your allergens." on Home and Discover; `unsafeRecipeReason` → named-allergen or "can't confirm every ingredient" banner on direct open; decision `reason` strings tested. | PASS |

---

## 2. Required tests

| Required area | Covering tests | Verdict |
|---|---|---|
| Vegetarian | `diet gates › vegetarian excludes egg and meat`; `Discover categories are filtered per preference`; browser Home check | PASS |
| Eggetarian | `diet gates › eggetarian includes egg but excludes meat`; Home editorial guest-default test; browser Home check | PASS |
| Vegan (if supported) | `diet gates › fails closed for an unsupported diet value (vegan is not supported)` — confirmed **not supported** in type or catalog, and fails closed to vegetarian | PASS (documented as unsupported) |
| Non-vegetarian | `diet gates › non-vegetarian allows everything` | PASS |
| Single allergies | milk exclusion, peanut-only exclusion, `filterRecipes({allergies:["milk"]})`, browser milk-only selection | PASS |
| Multiple allergies | milk+peanut → empty pool; milk+egg browser selection and Home/Discover notes | PASS |
| Recipes with known allergens | paneer, egg, peanut, soy-sauce, mustard-oil, fish, prawn classification + conflict detail | PASS |
| Recipes with unknown allergen info | synthetic `mystery-powder` (excluded with allergy, allowed without), unknown-id surfacing | PASS |
| Ingredient aliases and canonical IDs | `uses canonical ids only` (`"Paneer"`/`"dairy"` are not ids; unknown stored strings are ignored); registry covers every catalog id and recipe line | PASS |
| Home, Discover, search and all entry points | `entry points` block: `recommend`, `nearRecipes`, `chooseForMe`, `filterRecipes`, `searchRecipes`, `discoverCategories`, editorial simulation, direct-open reason | PASS |
| Empty recommendation results | `recommend() returns nothing rather than an unsafe dish` (empty array); `searchRecipes("paneer", …)` → `[]`; `empty results produce an explanation, not silence` | PASS |
| Guest and authenticated behavior | Guest defaults asserted (`eggetarian`, `[]`, 10 allergens); guest browser flow verified; authenticated path uses the same per-owner prefs and existing `extras.allergies` contract — no live account tested (documented) | PASS with noted limitation |

Total new tests: **35**, all passing.

---

## 3. Engineering requirements

| Requirement | Evidence | Verdict |
|---|---|---|
| Preserve canonical food identity | Policy reads `ingredientId` only; no renames, aliases or id rewriting; registry keyed by canonical ids | PASS |
| Preserve nutrition/measurement provenance | No changes to `engine/nutrition`, evidence registry or recipe data; test asserts `computeNutrition` output identical before/after filtering | PASS |
| One authoritative filtering policy | `recommendation-policy.ts`; all surfaces call it (directly or via engine functions); no screen compares diet/allergens itself | PASS |
| Do not duplicate recommendation logic | Diet/ allergen decisions live once; engines and screens reuse; `grep` shows no parallel gate | PASS |
| Fail closed when safety cannot be established | `unknown_allergen` exclusion; unsupported diet value → vegetarian; missing notification allergy read → `[]` (no restriction, matching "no allergies selected") | PASS |
| Do not silently change user preferences | Editor only writes the id being toggled and preserves unknown stored ids; browser check confirmed diet changes leave allergies intact and vice versa | PASS |
| Preserve guest/account ownership boundaries | No auth/sync code touched; prefs read from the active owner partition; notifications read the same server profile | PASS |

---

## 4. Restrictions compliance

| Restriction | Status |
|---|---|
| Do not redesign Home | Compliant — one explanatory note inserted; layout otherwise untouched |
| Do not introduce photography | Compliant — no images added |
| Do not change recipe quantities or nutrition calculations | Compliant — no recipe/nutrition files modified |
| Do not start inventory implementation | Compliant |
| Do not modify authentication or cloud persistence | Compliant — no auth/sync/RLS changes (notifications only read an existing column) |
| Do not install dependencies | Compliant |
| Do not apply migrations | Compliant — none created or applied |
| Do not start Docker | Compliant |
| Do not commit, push or deploy | Compliant — working tree only |
| Preserve all existing uncommitted work | Compliant — pre-B0 modifications remain; only listed files added/modified |
| Stop after B0; do not begin B1 | Compliant — no B1 work started |

---

## 5. Verification results (actual commands)

| Check | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npx vitest run src/lib/food/__tests__/allergen-policy.test.ts` | 35 passed |
| `npx vitest run` | 90 files passed, 1 skipped; **1301 passed, 1 skipped (1302)** |
| `npx eslint` on all 13 changed files | exit 0, 0 problems |
| `npm run build` | exit 0, "Compiled successfully" |
| `git diff --check` | exit 0 (no whitespace errors) |

Skipped: `src/lib/ai/__tests__/live-inference.smoke.test.ts` (1 test, environment-gated live inference). **Not counted as passing.** Same skip existed pre-B0.

Browser: real Chromium interaction at 390×844 against `next dev` on port 3017 — allergy editor (single + multiple), Home exclusion note and safe rows, Discover note/counts/grid, search returning 0 for an excluded ingredient, vegetarian switch, reload persistence, and restoration of guest defaults. Details in implementation report §9.

---

## 6. Known limitations / remaining risks

1. Vegan diet unsupported (fails closed, not honoured).
2. No cross-contamination / "may contain" data.
3. Composite ingredients classified by convention (sambar powder, soy sauce, bread products).
4. Generic `oil` is treated as allergen-free; source-specific oils are a data follow-up.
5. Coconut classified as tree nut (conservative over-exclusion).
6. No proactive "contains:" badges on cards/detail (explanations only).
7. Notification allergy fetch not exercised against live Supabase.
8. Search empty-state hint is allergen-blind (mentions "egg"/"paneer" even when excluded); the exclusion note explains the emptiness.
9. Direct-open safety banner not triggerable through the UI because all surfaces are gated; covered by unit tests only.
10. Production build and `next dev` share `.next`; dev server was restarted and preview re-registered after the build.

None of these permits a recipe with a selected allergen, a diet conflict, or an unknown ingredient (when allergies are selected) to reach a recommendation surface.

---

## 7. Exit criteria

- [x] Allergy editing exists and persists per owner.
- [x] Conservative, fail-closed filtering implemented once and reused everywhere.
- [x] Diet bug fixed at the real source.
- [x] All recommendation entry points audited and gated.
- [x] Explanations shown when dishes are hidden or cannot be confirmed.
- [x] Required test matrix covered; focused/full/typecheck/lint/build/diff all pass.
- [x] Browser verification of editor and recommendation behavior.
- [x] Both deliverables written.
- [x] B1 not started.

**Closure decision:** Phase B0 is complete locally and ready for review. No commit, migration, deployment or phase transition was performed.
