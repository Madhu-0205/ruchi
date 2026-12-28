# RUCHI — STAGE UX-1: Start Cooking Repair Report

## Root cause

Start Cooking was not broken by a single disabled attribute bug. The action was blocked by the deliberate allergy policy because a new/guest profile starts with `allergyStatus: "needs_review"` (`DEFAULT_PREFERENCES`). `evaluateCooking()` correctly refuses cooking until allergies are confirmed. The defect was in the recovery experience:

1. Recipe detail showed a text banner only; no control led to the allergy review.
2. Both Start cooking buttons were disabled with no `aria-describedby` link to the explanation.
3. Going to Profile lost the recipe and its chosen serving count; there was no way back to the recipe and no re-evaluation path.
4. The blocked Cooking overlay’s “Review allergy preferences” went to Profile without a return destination.
5. An actual allergy/diet conflict explained the reason but offered no eligible alternative.
6. Ingredient copy said “Missing N ingredients” even when the kitchen list was simply empty, which incorrectly assumed the user lacked every ingredient.

No safety gate was removed or weakened. `evaluateRecipe`, `evaluateCooking`, `isRecipeAllergenSafe` and allergen handling are unchanged.

## State machine and what the user sees now

| User state | Start Cooking | Explanation | Recovery / alternative | Verified |
|------------|---------------|-------------|-----------------------|----------|
| Allergy preferences `needs_review` | Disabled (hard block kept) | Gold banner with exact policy reason, linked with `aria-describedby` | “Review allergy preferences” → Profile, allergies section focused, return banner; confirm → “Return to <recipe>” → same recipe + same servings → Start cooking enabled | Browser (guest incognito flow) + unit test |
| Allergy preferences `unrecognized` | Disabled | Same banner; Profile shows unrecognised-entry cleanup | Same review action | Source + unit policy |
| Confirmed preferences, recipe safe | **Enabled** | No banner | Single tap opens Cooking mode with recipe + chosen servings | Browser (Paneer Bhurji, 4 servings) |
| Confirmed allergy/diet conflict | Disabled (hard block kept) | “Contains milk & dairy…” + hidden-from-recommendations note | “Try <eligible dish> instead” from `filterForUser(RECIPES, prefs)`; if none, “Browse dishes that fit your preferences” → Discover | Browser (milk → “Try Egg Bhurji instead”) + unit test |
| Missing ingredients | Not a cooking blocker (existing policy kept) | “Not in your kitchen yet · N ingredients” plus “RUCHI only knows what you added to your kitchen…” and “+ I have it” per item | Add items one by one; inventory updates live | Browser + rendered-markup test |
| Invalid recipe / runtime | Not applicable | Clear “We couldn't find that recipe” / blocked overlay with reason | Back to recipe / Go to Home | Browser invalid URL |

## Serving count preservation

- Recipe detail now reads `servings` from the route (`useScreen.servings`) and writes changes back with `syncRoute({ servings })` without adding history entries.
- Starting cooking passes `{ recipeId, servings, optionalIds }`.
- Back from Cooking or returning from allergy review restores the route entry with the same servings. Verified in browser: 4 servings selected on recipe detail, “Review allergy preferences”, confirm, return — 4 still selected and Start cooking worked with `servings=4`.

## Guest, auth and safety policy

- Guest-first behaviour is preserved: cooking still requires no account. No session was faked or bypassed.
- No auth wall was added; no allergy preference was selected on the owner's behalf. The allergy confirmation in browser verification was done in a separate incognito tab on guest test data.
- An actual allergy conflict still blocks cooking at the policy level; the alternative only links to a dish the same policy allows.

## Exact files changed for this repair

- `src/components/screens/MealDetailScreen.tsx` — route servings, `syncRoute`, not-found state, action banner, aria-describedby, alternative suggestion.
- `src/components/screens/CookingMode.tsx` — blocked-overlay title/actions and return destination; invalid-recipe fallback.
- `src/components/screens/ProfileScreen.tsx` — allergies focus on arrival, return-to-recipe banner and `navigateReturn`.
- `src/lib/store/screens.ts` — route `servings`, `section`, `returnTo`, `navigateReturn`.
- `src/components/MissingIngredientList.tsx` — unconfirmed-inventory wording.
- `src/components/screens/DiscoverScreen.tsx`, `KitchenScreen.tsx`, `MealPlannerScreen.tsx`, `SafeArea.tsx`, `src/lib/store/screen-memory.ts`, `src/lib/store/index.ts` — surrounding navigation/state fixes listed in the Regression report.

## Tests added

`src/lib/food/__tests__/cooking-start-states.test.ts` (6 tests): needs-review block + reason; confirmed-none allowed; milk conflict blocked with eligible alternative from the policy engine; diet conflict blocked; ingredient list wording rendered as real HTML.
`src/lib/store/__tests__/screens-navigation.test.ts` (11 tests): route/URL round-trip, invalid route sanitising, push/no-duplicate, Back/Forward, direct recipe URL + Home underneath, refresh stack, overlay Back, returnTo, owner change, screen memory.

Results: both files pass (see Regression report).
