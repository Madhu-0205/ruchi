# RUCHI — Phase B0.6 Implementation Report

## Dietary Preference Preservation and Notification Safety Consistency

Date: 2026-11-15  
Scope: Phase B0.6 only  
Status: Implemented and verified locally; stopped for independent review before B1

---

## 1. Objective

B0.5 restored general browsing for `needs_review` but browsed the whole catalog without diet filtering. B0.6 corrects that and closes the notification gap where a server-side allergy array could be treated as reviewed when no confirmation existed.

Two policy decisions now hold:

1. **General browsing preserves dietary compatibility.** Allergy compatibility is still unconfirmed; personalized recommendations remain paused.
2. **Server notifications require an explicit server-side confirmation marker.** A successful allergy array read alone is not enough.

No recipe quantities or nutrition were changed. No database migration or cloud schema change was made.

---

## 2. Dietary browsing policy

### Decision table

| Allergy state | Personalized recommendations | General browsing | Cooking |
|---|---|---|---|
| `needs_review` | Paused | Diet-compatible catalog | Blocked |
| `unrecognized` | Paused | Empty / fail closed | Blocked |
| `confirmed_none` | Normal diet policy | Normal diet policy | Allowed when diet policy passes |
| `confirmed_selection` | Diet + declared allergens | Diet + declared allergens | Allowed only when diet + allergens pass |

### Diet rules in general browsing

| Stored diet | Browsing pool |
|---|---|
| `vegetarian` | `recipe.diet === "veg"` only |
| `eggetarian` | `veg` and `egg`; no `nonveg` |
| `non-vegetarian` | All recipes |
| Unknown/unsupported value | Conservative `veg` fallback (existing behavior) |

### Policy changes

`src/lib/food/recommendation-policy.ts:170` — `browseCatalog` now returns `recipes.filter(recipe => dietAllows(recipe, prefs.diet))` for `needs_review` instead of the unfiltered catalog.

`src/lib/data/taxonomy.ts:284` — new `discoverBrowsingCategories(prefs)`:
- returns `[]` unless the state is `needs_review`;
- otherwise resolves shelves from the diet-compatible pool only;
- category counts and membership therefore match the diet-filtered catalog.

`src/components/screens/DiscoverScreen.tsx`:
- uses `discoverBrowsingCategories` for pending-review shelves;
- keeps `allowedIds` from `browseCatalog` (diet-filtered);
- search in browse mode calls `searchRecipes` with the user's diet, an empty allergy set, and `confirmed_none` **only as the internal search filter** — this is not written to state and does not assert allergy safety;
- UI still displays the “allergy preferences haven’t been confirmed” notice.

Home editorial rows use `browseCatalog`, so they inherit the same diet filter automatically.

### What is not claimed

Diet compatibility is not allergy safety. The UI notice remains:

> Allergy preferences haven't been confirmed, so we can't mark any dish as personally safe. You can browse recipes that fit your diet; cooking stays blocked until you review your allergies in Profile → Allergies.

---

## 3. Notification safety consistency

### Problem trace

Before B0.6:

- `fetchAllergies` returned `{ status: "ok" }` for any valid `extras.allergies` array.
- `processUser` mapped that to `preferences: { status: "ok" }`.
- `generateOpportunities` then produced recipe candidates.
- An account with a valid server array but **no explicit review** could receive a personalized food notification.

### Server marker

The existing `profiles.extras` JSON now carries an explicit marker:

`src/lib/auth/supabase-data.ts:125`

```ts
extras: {
  allergies: patch.prefs.allergies,
  allergyStatus: patch.prefs.allergyStatus ?? "needs_review",
  cuisines: ...,
  equipment: ...,
}
```

This is a JSON property inside the existing column, not a schema migration.

### Server read

`src/lib/notifications/pipeline.ts` — `fetchAllergies`:

- `extras.allergies` missing → `legacy`;
- array present but no matching marker → `needs_review`;
- `confirmed_none` with `[]` → `ok`;
- `confirmed_selection` with a non-empty array → `ok`;
- unknown identifiers still return `ok` with raw IDs, then the pipeline inspection marks `unrecognized` and suppresses;
- malformed data / DB error / network failure → `unavailable`.

`PreferenceRead` and `PreferenceAvailability` now include `needs_review`.

`processUser` maps a `needs_review` allergy read to `preferences: { status: "needs_review" }`. `generateOpportunities` already returns `[]` for every non-`ok` preference state, so:

- scheduled `/api/notifications/run`;
- user-triggered `/api/notifications/check-now`;

both use the same `processUser` pipeline and both suppress personalized food notifications.

No unfiltered fallback recommendation is generated.

### Failure modes

| Server condition | Notification behavior |
|---|---|
| Marker matches confirmed state | Eligible for normal pipeline evaluation |
| Valid array, no marker | Suppressed (`needs_review`) |
| Marker `needs_review` | Suppressed |
| Missing allergy field | Suppressed (`legacy`) |
| Unknown IDs | Suppressed (`unrecognized`) |
| DB/network/malformed | Suppressed (`unavailable`) |
| Missing profile | Suppressed (`unavailable`) |

---

## 4. Cooking eligibility audit

| Path | Behavior |
|---|---|
| Recipe detail | `evaluateCooking` blocks `needs_review` / `unrecognized`; Start Cooking buttons disabled |
| Direct cooking screen | `evaluateCooking` gate renders a review prompt instead of the cooking UI |
| Cooking session token | Not minted on mount when the recipe is blocked |
| Home history / paused-session entry | Enters CookingMode, which applies the same gate |
| Kitchen recommendation entry | Same CookingMode gate |
| Deep link | Same CookingMode gate |
| `confirmed_none` | Normal diet policy; cooking allowed when diet passes |
| `confirmed_selection` | Diet and declared allergen policy; cooking blocked on conflict |

No cooking session is created for a blocked recipe.

---

## 5. Tests

### Diet-preserving browsing

`src/lib/food/__tests__/allergy-confirmation.test.ts` now covers:

- eggetarian + `needs_review`: no non-vegetarian recipes, egg recipes present;
- vegetarian + `needs_review`: only vegetarian recipes;
- non-vegetarian + `needs_review`: full catalog;
- unknown/unsupported diet + `needs_review`: conservative vegetarian fallback;
- Home editorial / quick-row source policy (`browseCatalog`);
- Discover browsing categories and counts;
- search over the diet-compatible catalog;
- unknown allergy identifiers remain closed;
- personalized recommendations remain paused;
- direct recipe warning and blocked cooking;
- confirmed-none and confirmed-selection behavior unchanged.

### Notifications

`src/lib/notifications/__tests__/preference-retrieval.test.ts` now covers:

- marker-less valid array → `needs_review`;
- explicit `confirmed_none` + `[]` → `ok`;
- explicit `confirmed_selection` + non-empty → `ok`;
- missing field → `legacy`;
- DB/network/malformed → `unavailable`;
- unknown IDs preserved then suppressed;
- `processUser` skips marker-less arrays and does not call the delivery adapter;
- `generateOpportunities` returns `[]` for `needs_review` across resume, explicit follow-up, cook-again, contextual, discover, ingredient and personality candidates.

Both notification entry points share `processUser`; the tests exercise that shared function.

### Focused run

`src/lib/food/__tests__/allergy-confirmation.test.ts` + `src/lib/notifications/__tests__/preference-retrieval.test.ts` + `src/lib/auth/__tests__/supabase-data.test.ts`:

**98 passed**.

---

## 6. Verification

| Check | Result |
|---|---|
| `npm run typecheck` | Pass, exit 0 |
| Full test suite | **93 files passed, 1 skipped; 1406 tests passed, 1 skipped (1407)** |
| Focused B0.6 suites | **98 passed** |
| ESLint on touched files | Pass, exit 0 |
| `npm run build` | Pass, exit 0; 9 static pages |
| `git diff --check` | Pass, exit 0 |

Skipped test remains the pre-existing environment-gated:

`src/lib/ai/__tests__/live-inference.smoke.test.ts`

No B0.6 test is skipped.

---

## 7. Browser evidence

Guest, `allergyStatus: "needs_review"`, `http://localhost:3017`.

### Eggetarian

- Home showed the allergy-review notice, `Paneer Egg Bhurji`, and `Egg Maggi`.
- Home did **not** contain “Chicken”.
- Discover showed `63 dishes` (down from the unfiltered 64), no “Chicken” category and no chicken dish.
- Search/detail browsing remained available.

### Vegetarian

- Home showed the allergy-review notice and vegetarian paneer dishes.
- Home did not contain egg dishes (`Egg Maggi` absent) or chicken.
- This confirms the dietary gate applies before allergy confirmation.

Non-vegetarian and unknown-diet behavior were verified through policy tests.

State was restored to eggetarian, `allergies: []`, `allergyStatus: "needs_review"`.

---

## 8. Remaining limitations

1. **Server marker is new for existing rows.** Accounts whose `extras` predate B0.6 have no `allergyStatus`; their notifications are suppressed until a client confirms and syncs the marker.
2. **Cross-device local review vs server confirmation.** A device can hold `needs_review` while the account's server marker is `confirmed_*` from another device. Notifications use the server marker; the local device may still show its own review state. There is no per-device notification preference in the current architecture.
3. **Marker is in JSON extras, not a typed column.** It is shape-checked on read, but it is not enforced by a database constraint.
4. **No live Supabase run.** Notification behavior is verified with mocked clients and pipeline tests, not a real account + cron run.
5. **`unrecognized` users still see an empty catalog.** B0.6 preserves fail-closed behavior for unknown identifiers.
6. **No screenshots.** Browser evidence is rendered text and DOM-state based.

---

## 9. Files changed for B0.6

Source:

- `src/lib/food/recommendation-policy.ts`
- `src/lib/data/taxonomy.ts`
- `src/components/screens/DiscoverScreen.tsx`
- `src/lib/notifications/pipeline.ts`
- `src/lib/notifications/opportunities.ts`
- `src/lib/auth/supabase-data.ts`

Tests:

- `src/lib/food/__tests__/allergy-confirmation.test.ts`
- `src/lib/notifications/__tests__/preference-retrieval.test.ts`
- `src/lib/auth/__tests__/supabase-data.test.ts`

No recipe data, quantity or nutrition changes. No migration, auth change, dependency, Docker, commit, push or deployment.
