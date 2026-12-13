# RUCHI — Phase B0.5 Implementation Report

## Recipe Discovery Availability Restoration

Date: 2026-11-15  
Scope: Phase B0.5 only  
Status: Implemented and verified locally; stopped for independent review before B1

---

## 1. Objective

B0.4 correctly stopped personalized recommendations when allergy preferences were unconfirmed, but it also suppressed the entire catalog on Home and Discover. That made first use look empty.

B0.5 separates four ideas:

1. **General catalog browsing** — recipes can be explored for information while allergy preferences need review.
2. **Personalized recommendations** — still paused while review is pending.
3. **Allergy-confirmed recommendations** — confirmed states keep the existing policy.
4. **Cooking eligibility** — cooking stays blocked until allergy preferences are confirmed.

General browsing is explicitly **not** a claim that a recipe is allergen-safe.

No recipe data, quantities or nutrition were changed.

---

## 2. Policy changes

`src/lib/food/recommendation-policy.ts`

### General browsing

- `isGeneralCatalogBrowsing(prefs)` (`:165`) is true only for `needs_review`.
- `browseCatalog(recipes, prefs)` (`:170`) returns the complete catalog for `needs_review`, and otherwise delegates to `filterForUser`.
- `generalCatalogNotice(prefs)` (`:179`) returns the safety-review copy:
  > Allergy preferences haven't been confirmed, so we can't mark any dish as personally safe. You can browse the full catalog; cooking stays blocked until you review your allergies in Profile → Allergies.

`unrecognized` does **not** open general browsing. Unknown identifiers keep the B0.4 fail-closed behavior.

### Cooking

`evaluateCooking(recipe, prefs)` (`:252`) returns:

| Allergy state | Cooking | Reason surface |
|---|---|---|
| `needs_review` | Blocked | Compatibility not established; review required before cooking |
| `unrecognized` | Blocked | Saved entries need review; cannot establish safety |
| `confirmed_none` | Normal policy | Diet and allergen policy as before |
| `confirmed_selection` | Normal policy | Declared allergens still block |

`hiddenFromPersonalized` distinguishes a general review block from a personalized exclusion. The recipe detail warning uses the former without claiming the dish was hidden from recommendations.

Personalized `evaluateRecipe`, `filterForUser`, `isRecipeAllergenSafe`, `recommend()` and `searchRecipes(prefs)` are unchanged in their fail-closed behavior for `needs_review` and `unrecognized`.

---

## 3. Home

`src/components/screens/HomeScreen.tsx:358`

- When `needs_review`, editorial rows use `browseCatalog` instead of `filterForUser`.
- The personalized recommendation path (`recommend(filters)`) still produces no picks.
- A friendly review notice is shown above the catalog rows; it does not call any dish personally safe.
- "Cook something good" and "Quick meals" are no longer empty.
- Confirmed states continue through the existing policy.

This means Home is useful on first use without generating personalized meal recommendations.

---

## 4. Discover

`src/components/screens/DiscoverScreen.tsx:106`

When `needs_review`:

- category shelves use the full catalog (`discoverCategories(undefined)`);
- category counts are full catalog counts;
- structured filters omit allergy gates;
- search uses `searchRecipes(query, undefined)`, so catalog search returns results;
- the safety-review notice is displayed in the header;
- no personalized safety claim is made.

When confirmed, the previous policy narrowing remains. When `unrecognized`, shelves remain empty/fail closed.

---

## 5. Recipe detail and cooking

### Recipe detail

`src/components/screens/MealDetailScreen.tsx:135`

- Recipe information and ingredients remain visible for `needs_review`.
- The warning states that allergy compatibility has not been established.
- It no longer appends "We've hidden this dish from your recommendations" for a general review block.
- Both desktop and sticky mobile Start Cooking buttons are disabled while blocked.

### Cooking screen

`src/components/screens/CookingMode.tsx`

- `evaluateCooking` gates the cooking screen at `:326`.
- A blocked screen shows why cooking is paused and offers:
  - "Review allergy preferences" → Profile;
  - "Back to the recipe".
- The cooking-session token is not minted on mount when the recipe is not cookable (`useEffect` guard).
- This covers direct entry paths such as history, kitchen cards, paused sessions and deep links, not just the detail-screen button.

---

## 6. Tests

Added to `src/lib/food/__tests__/allergy-confirmation.test.ts`:

- marker-less legacy guest normalizes to `needs_review` and can browse the catalog while personalized filtering remains empty;
- general browsing returns the full catalog and uses non-safety-claim copy;
- `unrecognized` does not open general browsing;
- confirmed states remain on the personalized policy;
- catalog search and Discover categories are non-empty in general mode;
- `evaluateCooking` blocks `needs_review` and `unrecognized`;
- confirmed-none cooking still respects diet;
- confirmed-selection cooking still blocks declared allergens;
- existing B0.4 tests for personalized pause and unknown preservation remain.

The test file now has 18 tests.

---

## 7. Verification

| Check | Command | Result |
|---|---|---|
| TypeScript | `npm run typecheck` | Pass, exit 0 |
| Full test suite | `npx vitest run` | **93 files passed, 1 skipped; 1395 tests passed, 1 skipped (1396)** |
| Focused B0.5 suite | `npx vitest run src/lib/food/__tests__/allergy-confirmation.test.ts` | **18 passed** |
| ESLint (touched source/tests) | `npx eslint …` | Pass, exit 0 |
| Production build | `npm run build` | Pass, exit 0; 9 static pages |
| Diff check | `git diff --check` | Pass, exit 0 |

One intermediate full-suite run hit a transient 5 s timeout in `store-shape-check.test.ts` while the machine was under load. That test passed alone (7/7) and the subsequent full run passed all 1395 tests. It is not a B0.5 assertion failure.

Skipped test remains the pre-existing environment-gated live-inference smoke test:

`src/lib/ai/__tests__/live-inference.smoke.test.ts`

No B0.5 test is skipped.

---

## 8. Browser evidence

Guest partition at `http://localhost:3017`, `allergyStatus: "needs_review"`.

### Home

Observed:

- review notice: "Allergy preferences haven't been confirmed, so we can't mark any dish as personally safe…";
- "Cook something good" populated with catalog cards;
- "Quick meals" populated;
- no personalized featured recommendation (the personalized path stayed empty).

### Discover

Observed:

- the same safety-review notice;
- category shelves present with full counts (`Quick & Easy 64`, `High Protein 57`, `Comfort Food 74`, etc.);
- `64 dishes` in the active shelf, not `0`;
- no "This shelf is empty right now" state.

### Search

Entered `paneer`.

Observed:

- `20 dishes`;
- Paneer Egg Bhurji present in the results.

### Recipe detail

Opened Paneer Egg Bhurji.

Observed:

- title and recipe information rendered;
- warning: "Allergy compatibility hasn't been established for this dish…";
- no claim that the dish was hidden from personalized recommendations;
- both Start Cooking buttons reported `disabled: true`.

### Cooking gate

The cooking screen uses the same `evaluateCooking` decision; a blocked entry shows the review prompt instead of starting the session. The detail-screen browser check confirms the primary path, and the cooking-screen gate is covered by the same decision logic plus the session-token guard.

The guest state was left at `allergies: []`, `allergyStatus: "needs_review"`.

---

## 9. Limitations

1. **General browsing is deliberately the full catalog.** It does not apply the user's diet preference or allergy selection, because it is not personalized. Diet/allergy chips remain available in Discover; Home shows the catalog rows with a clear notice. If product review prefers diet-narrowed browsing, that is a separate decision.
2. **`unrecognized` remains closed.** Unknown identifiers still prevent browsing because the app cannot establish what they mean. This preserves B0.4 fail-closed behavior.
3. **No live authenticated server run.** B0.5 changes are local presentation and policy only; server reconciliation behavior is unchanged from B0.4.
4. **No screenshots.** Evidence is from rendered accessibility text, DOM state and persisted-state inspection.
5. **Notifications unchanged.** Server-driven notifications still do not know about a device's local `needs_review` marker.
6. **Recipe data untouched.** No recipes were deleted, regenerated, or edited; quantities and nutrition are unchanged.

---

## 10. Files changed for B0.5

- `src/lib/food/recommendation-policy.ts`
- `src/components/screens/HomeScreen.tsx`
- `src/components/screens/DiscoverScreen.tsx`
- `src/components/screens/MealDetailScreen.tsx`
- `src/components/screens/CookingMode.tsx`
- `src/lib/food/__tests__/allergy-confirmation.test.ts`

No migration, schema, auth, dependency, Docker, commit, push or deployment change.
