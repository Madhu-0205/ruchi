# RUCHI — Phase B0.5 Closure Audit

## Independent closure review of recipe discovery availability restoration

Date: 2026-11-15  
Audited scope: Phase B0.5  
Verdict: **Closure supported for the local/browser scope. Stop before B1.**

---

## 1. Audit basis

Reviewed:

- the B0.5 policy additions and every call site;
- Home, Discover, recipe detail and cooking entry paths;
- the existing B0.4 confirmation states and tests;
- full-suite, typecheck, lint, build and diff results;
- guest browser behavior for `needs_review`.

Not available:

- a live authenticated Supabase session;
- production deployment;
- B1 scope.

---

## 2. Requirement closure matrix

### 1. Separate discovery from personalized recommendations

| Requirement | Status | Evidence |
|---|---|---|
| Audit where `needs_review` blocked the catalog | **Met** | `evaluateRecipe` blocked every recipe; Home/Discover fed it the whole catalog |
| Introduce general catalog browsing | **Met** | `isGeneralCatalogBrowsing` / `browseCatalog` at `recommendation-policy.ts:165–176` |
| Keep personalized recommendations distinct | **Met** | `recommend`, `filterForUser`, `searchRecipes(prefs)` remain closed for `needs_review` |
| Keep allergy-confirmed recommendations distinct | **Met** | Confirmed states delegate to the existing policy |
| Distinguish cooking eligibility | **Met** | `evaluateCooking` at `:252`; CookingMode gate |
| Do not equate browsing with allergen safety | **Met** | `generalCatalogNotice` explicitly says no dish is marked personally safe |

### 2. Home

| Requirement | Status | Evidence |
|---|---|---|
| Friendly allergy-review notice | **Met** | Browser showed the review notice |
| Allow general catalog exploration | **Met** | `browseCatalog` used for editorial rows; cards rendered |
| Do not describe recipes as personally safe | **Met** | Notice says the opposite; no safety badges added |
| Do not generate personalized recommendations | **Met** | `recommend(filters)` still empty; no personalized featured pick |
| Do not hide the whole catalog | **Met** | Home rendered “Cook something good” and “Quick meals” cards |

### 3. Discover

| Requirement | Status | Evidence |
|---|---|---|
| General catalog browsing | **Met** | Full catalog policy/categories in `DiscoverScreen.tsx:106` |
| Category exploration | **Met** | Browser showed full category counts and `64 dishes` |
| Search | **Met** | `paneer` returned `20 dishes`, including Paneer Egg Bhurji |
| Show ingredient information | **Met** | Recipe cards and detail page remain available |
| Safety-review notice | **Met** | Browser showed the notice |
| No personalized safety claims | **Met** | No "safe for you" language; notice disclaims it |
| Cooking restricted | **Met** | Detail buttons disabled; cooking screen gate |

### 4. Recipe detail and cooking

| Requirement | Status | Evidence |
|---|---|---|
| Recipe information inspectable | **Met** | Detail page rendered while `needs_review` |
| Communicate compatibility not established | **Met** | Warning text at `MealDetailScreen.tsx:135` |
| Do not claim safe | **Met** | No safe claim; warning states otherwise |
| Keep cooking gate | **Met** | `evaluateCooking` blocks; both buttons disabled; `CookingMode` gate at `:326` |

### 5. Confirmed states

| State | Status | Evidence |
|---|---|---|
| `confirmed_none` normal policy | **Met** | `browseCatalog` delegates; cooking respects diet; tests |
| `confirmed_selection` applies allergies | **Met** | Confirmed selection still excludes milk recipes; tests |
| `unrecognized` personalized paused | **Met** | Browse and personalized policy remain closed; tests |
| `needs_review` general discovery allowed, personalized paused | **Met** | Policy and browser evidence |
| No silent state conversion | **Met** | B0.4 transitions untouched; no write added in B0.5 |

### 6. Tests

| Required case | Status | Evidence |
|---|---|---|
| Marker-less legacy guest can browse | **Met** | New test normalizes a marker-less prefs snapshot and browses |
| Home is not empty | **Met** | Browser + `browseCatalog` test |
| Discover is not empty | **Met** | Browser `64 dishes`; `discoverCategories()` test |
| Search returns catalog results | **Met** | Browser `paneer` → `20 dishes`; `searchRecipes("", undefined)` test |
| Unknown identifiers preserved | **Met** | B0.4 tests unchanged; `browseCatalog` refuses unknown state |
| Personalized recommendations paused | **Met** | B0.4 tests unchanged; `filterForUser` remains empty |
| Direct recipe access warning | **Met** | Browser warning; `evaluateCooking` test |
| Cooking blocked until confirmation | **Met** | Disabled buttons + cooking gate + tests |
| Confirmed-none unchanged | **Met** | `evaluateCooking`/browse tests |
| Confirmed-selection unchanged | **Met** | Allergen cooking test; B0.4 suite |

### 7. Restrictions

| Restriction | Status |
|---|---|
| Preserve uncommitted changes | **Met** — no reset/stash/clean; only listed files edited |
| Do not delete/regenerate recipe data | **Met** — no recipe data touched |
| Do not alter quantities/nutrition | **Met** — no data/engine nutrition edits |
| Do not weaken allergy filtering | **Met for confirmed states** — confirmed filtering unchanged; `unrecognized` still fails closed |
| No migrations | **Met** |
| No commit/push/deploy | **Met** |
| No B1 | **Met** |

---

## 3. Verification evidence

| Check | Result |
|---|---|
| `npm run typecheck` | Pass, exit 0 |
| `npx vitest run` | 93 files passed, 1 skipped; **1395 tests passed, 1 skipped (1396)** |
| Focused B0.5 test file | 18 passed |
| `npx eslint` on touched files | Pass, exit 0 |
| `npm run build` | Pass, exit 0; 9 static pages |
| `git diff --check` | Pass, exit 0 |

One intermediate full-suite run had a transient timeout in `src/lib/store/__tests__/store-shape-check.test.ts` under load. It passed alone (7/7) and the rerun passed all tests. This was infrastructure timing, not a B0.5 failure.

Skipped test: the pre-existing environment-gated `src/lib/ai/__tests__/live-inference.smoke.test.ts`.

---

## 4. Browser evidence

Guest, `needs_review`:

- Home: review notice + populated “Cook something good” and “Quick meals” rows.
- Discover: review notice, full categories, `64 dishes`.
- Search `paneer`: `20 dishes`, Paneer Egg Bhurji present.
- Recipe detail: warning that compatibility is not established; both Start Cooking buttons disabled; no “hidden from recommendations” claim.
- Cooking gate: blocked screen is implemented for direct entries; the cooking-session token is not minted when blocked.

No screenshot files were produced.

---

## 5. Residual risks

1. **Full-catalog browsing is intentionally unfiltered by diet.** A user whose diet is eggetarian can encounter chicken dishes in Home/Discover while review is pending. This is general browsing, not a personalized recommendation, and the notice says no dish is marked personally safe. Product review may still prefer a diet-narrowed catalog.
2. **`unrecognized` users still see an empty catalog.** B0.5 restores discovery only for `needs_review`; unknown identifiers remain fail-closed. This is deliberate safety behavior, but it can still feel like an empty app to a legacy user with an alias value.
3. **Cooking gate at direct entries is implemented in CookingMode**, not centrally in the screen router. Any future entry mechanism that bypasses CookingMode would need its own gate.
4. **The general-catalog notice is text-only.** No persistent banner on every card; a user may forget the caveat while scrolling.
5. **Server/notification paths were not changed.** B0.5 is local presentation/policy work.
6. **No live authenticated browser check.** Guest state only.

---

## 6. Closure decision

B0.5 meets its stated goal: users with `needs_review` can browse Home and Discover, search the catalog, inspect recipes, and see why cooking is blocked, while personalized recommendations and cooking remain paused and confirmed allergy filtering is unchanged.

**Closure is supported for the local/browser scope.** Independent review should confirm the full-catalog product choice and decide whether `unrecognized` users need a separate recovery path.

No B1 work was started.
