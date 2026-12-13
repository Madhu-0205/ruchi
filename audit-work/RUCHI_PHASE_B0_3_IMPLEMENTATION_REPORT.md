# RUCHI — Phase B0.3 Implementation Report
## Allergy Preference Integrity and Fail-Closed Finalization

Date: 2026-11-14
Status: Implemented and verified locally. No commit, push, deploy, migration, Docker or dependency install was performed.
Next phase: **not started** (B1 awaits review).

---

## 1. Outcome

B0.2 made notification preference reads explicit but still let an unknown stored allergy id be silently ignored by the policy. B0.3 closes that hole:

- The authoritative supported set is `ALLERGENS` (10 canonical ids).
- `inspectAllergySelection` validates a stored selection without rewriting it and returns `confirmed` or `unrecognized`, preserving every unknown raw identifier.
- `evaluateRecipe` and `isRecipeAllergenSafe` now fail closed on an unrecognized selection with kind `unrecognized_preferences`; no surface can get a recipe through.
- Home, Discover, search, ingredient/meal recommendations, engine recommendations, direct recipe access and notifications all inherit that gate.
- Profile shows the unknown entries and a review warning, and lets the user remove them; recommendations resume only after correction.
- Notification preference reads now distinguish explicit empty, valid non-empty, legacy missing field, malformed field, unknown ids and retrieval failure. Legacy/malformed/unknown/unavailable all suppress personalized notifications.
- No alias conversion is performed; no stored preference is rewritten.

---

## 2. Authoritative set and validation

`src/lib/food/allergens.ts`

```ts
export const SUPPORTED_ALLERGEN_IDS: ReadonlySet<string>; // the 10 canonical ids

export interface AllergySelectionInspection {
  status: "confirmed" | "unrecognized";
  known: AllergenId[];
  unknown: string[]; // raw values, never discarded
}

export function inspectAllergySelection(values: unknown): AllergySelectionInspection;
```

Semantics:

| Stored value | Result |
|---|---|
| `[]` | `confirmed`, known `[]`, unknown `[]` |
| `["milk","peanut"]` | `confirmed`, known both |
| `["milk","dairy"]` | `unrecognized`, known `["milk"]`, unknown `["dairy"]` |
| `["Milk"]`, `["MILK"]` | `unrecognized` (case differences are not silently normalised) |
| `["dairy"]`, `["gluten"]`, `["groundnut"]`, `["nuts"]`, `["peanuts"]`, `["tree-nuts"]` | `unrecognized` (no alias table) |
| `["soy_sauce"]`, `["shellfish "]`, `[""]` | `unrecognized` |
| non-array (`undefined`, `"milk"`) | `unrecognized` |
| array with non-strings (`[1, null]`) | `unrecognized`, unknown `["1","null"]` |

No alias conversion is defined. A comment records the decision: converting a string into a different allergen would be a silent safety decision, so the user is asked to review instead. This satisfies the "unless an exact, unambiguous, documented alias exists" clause by defining none.

---

## 3. Policy integration

`src/lib/food/recommendation-policy.ts`

- `ExclusionKind` adds `unrecognized_preferences`.
- `evaluateRecipe` checks the selection before diet/allergen evaluation and returns:
  - `allowed: false`, `kind: "unrecognized_preferences"`,
  - reason: "Your saved allergy preferences need review before we can recommend food."
- `isRecipeAllergenSafe` returns `false` for an unrecognized selection, so engine/search paths that use it directly cannot leak.
- `allergyExclusionNote` returns "Your saved allergy preferences need review before personalized recommendations can resume." when any exclusion is `unrecognized_preferences`.
- `allergyExclusionCount` includes the new kind.
- `recipeSafety`/`assessRecipeAllergens` remain ingredient-level helpers; the policy is the layer that validates the selection. This is explicit in the updated test that distinguishes the two.

---

## 4. Surfaces

| Surface | Gate | Behaviour with unknown ids |
|---|---|---|
| Home editorial / quick rows | `filterForUser` | no recipes; review note |
| Home demo/hero card | `recommend` | no card (`HeroVisual` returns null) |
| Discover shelves/counts | `discoverCategories` | no categories; screen handles empty state |
| Discover grid/search | `filterRecipes` + `searchRecipes` | 0 results; review note |
| Kitchen | `recommend` | no recommendations |
| Meal detail / direct access | `unsafeRecipeReason`/`evaluateRecipe` | review banner; cook buttons disabled |
| Engine `recommend`/`nearRecipes`/`chooseForMe` | `isRecipeAllergenSafe` | empty / null |
| Notifications | `processUser` + `generateOpportunities` | no candidates, no delivery |
| Search engine empty query | `searchRecipes` | empty |

Discover required a small guard because unrecognized preferences can empty the whole category list (`activeCategory` is now optional; the items memo returns `[]` and the header falls back to "All recipes").

---

## 5. Preference states (server)

`src/lib/notifications/pipeline.ts`

`PreferenceRead<T>` now has three outcomes:

```ts
| { status: "ok"; value: T }
| { status: "legacy" }
| { status: "unavailable"; reason: "missing_profile"|"db_error"|"network_error"|"malformed" }
```

| State | Detection | Notification behaviour |
|---|---|---|
| Explicitly confirmed empty | `extras.allergies: []` | `ok, []`; normal policy (no allergy restriction) |
| Valid non-empty | all strings, all canonical | `ok, values`; policy applied |
| Legacy profile with no allergy field | `extras` absent, or `allergies` absent/null | `legacy`; notifications suppressed |
| Malformed field | non-array, non-string element, non-object extras | `unavailable: malformed`; suppressed |
| Unknown ids | string array containing non-canonical ids | `ok` read, then `preferences: unrecognized`; suppressed |
| Retrieval failure | missing profile / DB error / network throw | `unavailable`; suppressed |

`processUser` derives a single `preferences` state and `generateOpportunities` returns `[]` unless it is `ok`. Recipe-bearing builders still call `evaluateRecipe`. `processUser` therefore returns `"skipped"` before ledger claim, copy generation or `adapter.deliver`.

Local store: `prefs.allergies: []` is the app's explicit empty default; unknown values are preserved and marked unrecognized by the same inspector. A server-only legacy row suppresses notifications but cannot be surfaced in the local UI without fetching server profile state; documented as a limitation.

---

## 6. Review experience

`src/components/screens/ProfileScreen.tsx`

- Existing ten allergen chips remain.
- When `inspectAllergySelection(prefs.allergies).unknown.length > 0`:
  - a `role="alert"` panel says: "Some saved allergy entries aren't recognised, so personalized recommendations are paused."
  - copy says nothing was changed automatically and tells the user to remove the entry or select the correct allergen.
  - a labelled `role="group" aria-label="Unrecognised allergies"` shows each raw id as a removable chip (`aria-label="Remove unrecognised allergy <id>"`).
- Removing the last unknown returns the set to `confirmed`; recommendations resume immediately.
- Unknown ids are never rewritten to a guessed allergen.

---

## 7. Files changed (B0.3)

Modified:
- `src/lib/food/allergens.ts` — supported set, `inspectAllergySelection`.
- `src/lib/food/recommendation-policy.ts` — `unrecognized_preferences` kind, safety helper, note.
- `src/lib/engine/match.ts` — allergen gate no longer short-circuits on empty/malformed length.
- `src/lib/engine/search.ts` — same gate in `filterRecipes`/`searchRecipes`.
- `src/components/screens/ProfileScreen.tsx` — review warning + removable unknown chips.
- `src/components/screens/DiscoverScreen.tsx` — empty-category guard.
- `src/lib/notifications/pipeline.ts` — legacy state, unrecognized detection, preference derivation.
- `src/lib/notifications/opportunities.ts` — `PreferenceAvailability` adds `legacy`/`unrecognized`.
- `src/lib/food/__tests__/allergen-policy.test.ts` — updated unknown-id expectation.
- `src/lib/notifications/__tests__/preference-retrieval.test.ts` — legacy semantics, unknown suppression, state matrix.

New:
- `src/lib/food/__tests__/allergy-preferences.test.ts` — 16 tests.

No recipe data, nutrition calculation, auth, sync, migration, dependency or Docker change. Pre-existing uncommitted work untouched.

---

## 8. Test evidence

| Check | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | exit 0 |
| Focused allergy/preference suites | `npx vitest run src/lib/food/__tests__/allergy-preferences.test.ts src/lib/food/__tests__/allergen-policy.test.ts src/lib/notifications/__tests__/preference-retrieval.test.ts` | 3 files, 98 passed |
| Notification suite | `npx vitest run src/lib/notifications` | 8 files, 165 passed |
| Complete suite | `npx vitest run` | **92 files passed, 1 skipped; 1364 passed, 1 skipped (1365)** |
| ESLint (changed files) | `npx eslint <15 files>` | exit 0, 0 problems |
| Production build | `npm run build` | exit 0, "Compiled successfully" |
| Diff hygiene | `git diff --check` | exit 0 |

Skipped: `src/lib/ai/__tests__/live-inference.smoke.test.ts` (1 test, environment-gated). Not counted as passing.

New coverage:
- misspellings, old ids, case differences, unknown values, mixed known/unknown, malformed arrays, canonical ids, no alias conversion;
- policy refusal, safety helper, pool exclusion, review note, direct-open reason;
- every recommendation entry point returns empty/null with unknown ids, and works after correction;
- legacy/malformed/missing-profile/network/DB states suppress notifications;
- unknown ids suppress delivery via `processUser`;
- every opportunity type suppressed for `unavailable`, `legacy` and `unrecognized` states.

---

## 9. Browser evidence

Chromium at 390×844 against `next dev` (`localhost:3017`), guest storage seeded with `allergies: ["dairy","milk"]`:

1. Home rendered "Your saved allergy preferences need review before personalized recommendations can resume. Manage this in Profile → Allergies."; no editorial or quick-meal cards.
2. Discover rendered the same review note, "0 dishes", and no crash despite an empty category list.
3. Profile rendered "Some saved allergy entries aren't recognised, so personalized recommendations are paused." with a removable `dairy ✕` chip under "Unrecognised allergies"; it explicitly said nothing was changed automatically.
4. Clicking the `dairy` chip removed only that value: storage became `["milk"]`, the warning disappeared, the Milk chip stayed pressed, and recommendations resumed with the milk filter (Home showed "Hidden for you: 57 dishes…" and 14 cards, no paneer).
5. Guest state was restored to `diet: "eggetarian"`, `allergies: []` afterwards.

The dev server was restarted after the production build overwrote `.next`; the preview was re-registered.

---

## 10. Known limitations

1. No alias conversion exists; users with legacy ids such as `"dairy"` must remove and reselect manually. This is deliberate but is friction.
2. Server-only legacy rows suppress notifications without an in-app prompt (the app cannot see the server field without a profile fetch); user must edit prefs to write the field.
3. Local `allergies: []` is treated as an explicit empty selection; the local store has no "confirmed" marker. Only the server path distinguishes a legacy missing field.
4. Unknown server ids are preserved and counted for suppression but are not displayed in the app unless they also exist in local prefs.
5. `assessRecipeAllergens` remains an ingredient-level helper that ignores unknown ids by design; all gates use `evaluateRecipe`/`isRecipeAllergenSafe`. Any future direct caller must validate the selection first.
6. Generic oil, composite/cross-contact uncertainty, vegan support and allergen badges remain as documented in B0.1.
7. Live Supabase/route integration still unverified.

---

## 11. Recommendation

B0.3 closes the unknown-identifier gap and makes every recommendation surface fail closed on an unrecognized preference set. The review experience is visible, accessible and non-destructive. Recommend reviewing this report with `RUCHI_PHASE_B0_3_CLOSURE_AUDIT.md` before authorizing B1.
