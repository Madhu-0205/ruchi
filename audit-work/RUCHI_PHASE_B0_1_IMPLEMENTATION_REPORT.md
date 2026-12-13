# RUCHI — Phase B0.1 Implementation Report
## Allergy Safety Closure and Independent Verification

Date: 2026-11-14
Status: Implemented and verified locally. No commit, push, deploy, migration, Docker or dependency install was performed.
Next phase: **not started** (B1 awaits review of this report and the closure audit).

---

## 1. Outcome

B0 left three safety gaps open (generic oil, classification evidence, cross-contact wording) and two verification gaps (direct recipe access, notification pipeline). B0.1 closes or explicitly contains all of them:

1. Generic `oil` is no longer treated as allergen-free. It is `unknown` for peanut, sesame and mustard allergies and fails closed for those; for other allergies it carries no declared allergen. Named oils keep their own entries.
2. A complete 93-row classification evidence matrix exists (`RUCHI_PHASE_B0_1_CLASSIFICATION_AUDIT.md`) with ingredient id, canonical name, allergen ids, source/rationale, confidence, composite status and review status. No classification was upgraded to verified without evidence.
3. Cross-contact / composite uncertainty is now explicit in code comments, the classification audit, the Profile UI ("filter, not a guarantee") and MealDetail banners. The app no longer implies filtering guarantees an allergy-safe meal.
4. Direct recipe access was exercised in a real browser for unsafe, unknown and safe recipes, including an attempted cook from an excluded recipe, back navigation and refresh.
5. The notification pipeline was audited and hardened: `resume_cooking`, `cook_again`, `explicit_followup` and `bestRecipeFor` now apply the same policy gate; missing preferences and query errors fail closed; no unfiltered recommendation fallback remains.
6. All B0 tests retained (40 in the allergen suite now); focused + full suite, typecheck, lint, build and diff check pass.

---

## 2. Generic oil

`src/lib/food/allergens.ts`

- `IngredientAllergenProfile` gained `unknown?: boolean` (fail closed for every selected allergen) and `unknownFor?: readonly AllergenId[]` (fail closed only for the listed allergens).
- `oil` changed from `{ allergens: [], note: "Assumed refined neutral oil…" }` to `{ allergens: [], unknownFor: ["peanut","sesame","mustard"], note: "Unspecified oil: source identity unknown…" }`.
- `assessRecipeAllergens` now treats an ingredient as unknown when `profile.unknown` is true **or** `profile.unknownFor` intersects the selected allergens.
- Named oils (`mustard-oil`, `coconut-oil`) keep their own entries, so an identified oil is not penalised.

Rationale: generic `oil` in the catalog aliases "sunflower oil", "refined oil" and "nune" but carries no source identity. It can be peanut, sesame or mustard oil, so it cannot be promised safe for those allergies; it is never milk or egg, so it does not need to exclude dishes for those users. This avoids making almost every recipe disappear for milk/egg-allergic users while still failing closed where the ambiguity actually matters.

---

## 3. MealDetail safety closure

`src/components/screens/MealDetailScreen.tsx`

- `startCooking` now returns early when `unsafeReason` is set.
- Both "Start cooking" buttons (desktop and sticky mobile) receive `disabled` and `aria-disabled` when the recipe fails the policy.
- The existing banner already named the conflict ("Contains milk & dairy.") or the unconfirmed case ("We can't confirm this dish is free of your allergens yet.").

---

## 4. Cross-contact / composite uncertainty

- `src/components/screens/ProfileScreen.tsx`: added "This is a filter, not a guarantee: recipes can contain composite ingredients, traces or cross-contact we don't know about. Always check labels and the ingredient list before cooking."
- `RUCHI_PHASE_B0_1_CLASSIFICATION_AUDIT.md` § "Composite ingredients and cross-contact" documents what the registry does **not** model (may-contain, shared equipment, brand composition) and states the app must not claim a guarantee.
- MealDetail banners remain the per-recipe statement.

---

## 5. Notification verification and hardening

`src/lib/notifications/opportunities.ts`

Audit findings before the fix:
- `fetchAllergies` (`pipeline.ts`) reads `profiles.extras.allergies` filtered to strings; missing/unreadable data yields `[]`; query errors leave `data` undefined and therefore also `[]`. No throw.
- `ServerSignals.allergies` was plumbed into `buildFromEngine` filters and `bestRecipeFor`/`discoverCategories`/`contextualMealOpportunity`.
- **Gap:** `resume_cooking`, `cook_again`, `explicit_followup` (view_recipe branch) and the `best` lookup inside `explicit_followup` called `getRecipe` and emitted a notification without re-checking the policy. A user who added an allergy after cooking/viewing a now-excluded dish could still receive a nudge for it.

Fix applied: each of those paths now calls `evaluateRecipe(recipe, { diet, allergies })` and returns `null` when the recipe is not allowed. `engineToOpportunity`'s recipes come from the already-gated `recommend`, so they remain safe.

Ownership: every query uses `.eq("id", userId)` / `.eq("user_id", userId)`; no cross-user reads were introduced. No credentials or cloud config were touched.

Live Supabase verification was **not available** (no service-role credentials in this environment). The behavior is therefore marked **unverified against a live database**; the fetch functions fail closed (`[]` / eggetarian default) on missing or errored reads, which is the safe default. This is recorded as a limitation, not a pass.

---

## 6. Direct recipe access verification (browser)

Tested against `next dev` on `http://localhost:3017` with a temporary dev-only `window.__ruchiScreen` handle (removed after verification; typecheck re-run).

| Scenario | Method | Result |
|---|---|---|
| Unsafe recipe direct open (milk allergy) | Open `paneer-butter-masala` while `allergies = ["milk"]` | Banner "Contains milk & dairy. We've hidden this dish from your recommendations." rendered; both "Start cooking" buttons `disabled` and `aria-disabled="true"`. |
| Unknown-allergen recipe direct open (peanut allergy) | Open `masala-omelette` (contains generic oil) while `allergies = ["peanut"]` | Banner "We can't confirm this dish is free of your allergens yet. We've hidden this dish from your recommendations."; cook buttons disabled. |
| Safe recipe direct open | Open `masala-omelette` with `allergies = []` | No banner; cook buttons enabled. |
| Attempted cooking from an excluded recipe | Click the disabled "Start cooking" button | No navigation to the cooking screen. |
| Back navigation | `useScreen.back()` from meal detail | Returns to Home. |
| Refresh | Reload while on Home | Resets to Home (no URL routing), no crash, prefs preserved in `ruchi.store.v2`. |

Every route that can reach a recipe (`recommend`, search, Discover, Kitchen, direct open, cooking entry) consults the same `evaluateRecipe`/`dietAllows`/`isRecipeAllergenSafe` policy; the cooking entry additionally refuses to start.

---

## 7. Files changed (B0.1)

Modified:
- `src/lib/food/allergens.ts` — `unknown`/`unknownFor` on `IngredientAllergenProfile`; `oil` reclassified; `assessRecipeAllergens` intersection logic.
- `src/lib/food/__tests__/allergen-policy.test.ts` — +5 tests (40 total), two existing expectations updated for the new oil semantics.
- `src/components/screens/MealDetailScreen.tsx` — cooking guard + disabled buttons.
- `src/components/screens/ProfileScreen.tsx` — cross-contact limitation copy.
- `src/lib/notifications/opportunities.ts` — policy gating on `resume`, `cook_again`, `explicit_followup`, `best`.
- `src/lib/store/screens.ts` — temporary dev handle added then removed (file content is back to its pre-B0.1 form except formatting; `git diff --check` clean).

New:
- `audit-work/RUCHI_PHASE_B0_1_CLASSIFICATION_AUDIT.md` (93-row matrix + ambiguous review + cross-contact section).
- `audit-work/RUCHI_PHASE_B0_1_IMPLEMENTATION_REPORT.md` (this file).
- `audit-work/RUCHI_PHASE_B0_1_CLOSURE_AUDIT.md`.

No recipe data, nutrition math, measurement evidence, auth, sync, migration or dependency changes.

---

## 8. Test evidence

| Check | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | exit 0 |
| Focused allergen suite | `npx vitest run src/lib/food/__tests__/allergen-policy.test.ts` | 40 passed |
| Focused notification/data/engine suites | `npx vitest run src/lib/notifications src/lib/food src/lib/engine src/lib/data` | 676 passed |
| Complete suite | `npx vitest run` | **90 files passed, 1 skipped; 1306 passed, 1 skipped (1307)** |
| Lint (changed files) | `npx eslint <14 files>` | exit 0, 0 problems |
| Production build | `npm run build` | exit 0, "Compiled successfully" |
| Diff hygiene | `git diff --check` | exit 0 |

Skipped: `src/lib/ai/__tests__/live-inference.smoke.test.ts` (1 test, environment-gated). Not counted as passing.

---

## 9. Known limitations after B0.1

1. Generic oil is still **unknown**, not identified. Recipes containing it are excluded for peanut/sesame/mustard users; supplier evidence would be needed to upgrade any oil to a named, verified entry.
2. Live Supabase notification path unverified (no credentials); fetch functions fail closed.
3. Composite ingredients and cross-contact remain unmodelled; the app states this explicitly and does not claim a guarantee.
4. Coconut, sambar powder, soy sauce, bread, papdi, pani puri shells, noodles, vinegar, oats, green chutney remain Medium (conservative) — no evidence supplied to upgrade them.
5. Vegan diet still unsupported.
6. No proactive "contains:" badges on cards/detail (explanation on exclusion only).
7. Dev server and preview were restarted after the production build overwrote `.next` (done before final verification).

---

## 10. Recommendation

B0.1 closes the oil, evidence, cross-contact, direct-access and notification-fallback gaps identified in B0. The remaining items are evidence/data-quality tasks, not enforcement gaps. Recommend reviewing this report with `RUCHI_PHASE_B0_1_CLASSIFICATION_AUDIT.md` and `RUCHI_PHASE_B0_1_CLOSURE_AUDIT.md` before authorizing B1.
EOF
echo done