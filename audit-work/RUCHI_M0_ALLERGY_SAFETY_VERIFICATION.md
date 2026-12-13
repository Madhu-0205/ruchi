# RUCHI — M0 Allergy Safety Verification

**Question answered:** can a user whose allergy preferences have not been confirmed receive a
personalised dish recommendation, a dish-specific notification, or start cooking an unverified dish?

**Answer:** No — for every application path audited. Direct recipe inspection and diet-compatible
catalogue browsing remain available by design.

---

## 1. Finding vs. audit: one discrepancy recorded

The audit stated that notification builders do not pass the allergy review state.

**What the source actually showed (before M0):** `generateOpportunities()` in
`src/lib/notifications/opportunities.ts` already began with

```ts
if (signals.preferences.status !== "ok") return [];
```

so the public entry point was fail-closed for `legacy`, `needs_review`, `unavailable` and
`unrecognized` reads. The audit's claim is **not reproducible at that entry point**.

**What was nevertheless true and unsafe:** the individual builders were individually unsafe if
reused — `bestRecipeFor()` and three `evaluateRecipe()` calls omitted the review state, so a new
caller (or a future refactor that bypassed the outer gate) would have treated the user as
"no allergies". Those latents were fixed rather than adding a second redundant outer gate.

---

## 2. Path inventory and state handling after M0

| Path | Entry | Review state used | needs_review behaviour |
|---|---|---|---|
| Home primary picks | `HomeScreen` → `recommend(filters)` | `prefs.allergyStatus ?? "needs_review"` | No picks |
| Home "near" picks | `HomeScreen` → `nearRecipes(filters)` | same filter object | No picks |
| Home hero/demo card | `HomeScreen` selection memo | same | No card selected |
| Kitchen "what can I make" | `KitchenScreen` → `recommend(...)` | `prefs.allergyStatus ?? "needs_review"` | Picks hidden + explanatory note |
| Engine ranking | `matchRecipes` | required `MatchFilters.allergyStatus`, runtime default `needs_review` | Empty list |
| Engine choose | `chooseForMe` | same | `null` |
| Discover structured filter | `filterRecipes(filters)` | `filters.allergyStatus ?? "needs_review"` | Empty when a filter is applied |
| Discover search | `searchRecipes(q, filters)` | `filters.allergyStatus ?? "needs_review"` | Empty when allergies are applied |
| Catalogue browsing | `browseCatalog` / `generalCatalogNotice` | `allergyPreferenceState` | Diet-compatible list + explicit "can't mark safe" note |
| Direct recipe page | `unsafeRecipeReason` | policy | Banner explaining review is pending |
| Cooking start | `evaluateCooking` | policy | Blocked with reason |
| Notification generation | `generateOpportunities` | outer gate + `preferenceStatusOf` | `[]` |
| Notification builder helpers | `bestRecipeFor`, `preferenceSliceFor` | `preferenceStatusOf(signals)` | No dish-specific candidate |

Server preference availability maps as: `ok` + 0 allergens → `confirmed_none`;
`ok` + allergens → `confirmed_selection`; `legacy`/`unavailable`/`needs_review` → `needs_review`;
`unrecognized` → `unrecognized` (both fail closed; `unrecognized` additionally hides direct
inspection safety claims).

---

## 3. Type-level enforcement

`MatchFilters.allergyStatus` changed from optional to **required**. This turned every omission into
a TypeScript error (17 errors surfaced across 8 test files), each resolved by stating the intended
state explicitly. The engine still applies `?? "needs_review"` at runtime so untyped JavaScript
callers cannot widen eligibility.

---

## 4. Test scenarios and results

All executed in `src/lib/food/__tests__/m0-safety.test.ts` (37 tests, passing) unless noted.

| Scenario | Assertion | Result |
|---|---|---|
| `needs_review` engine recommend / near / choose | all empty | PASS |
| `unrecognized` engine recommend / near / choose | all empty | PASS |
| Status omitted at runtime (simulated JS caller) | empty, `chooseForMe` null | PASS |
| `confirmed_none` | recommendations returned, choose non-null | PASS |
| `confirmed_selection` + milk | no paneer/milk/curd lines in results | PASS |
| Unknown allergen id | policy denies, recommend empty | PASS |
| Discover `filterRecipes`/`searchRecipes` with milk | milk excluded; omitted status → empty | PASS |
| Direct inspection under review | browse allowed, notice + reason non-null | PASS |
| Cooking under review | `evaluateCooking().allowed === false` | PASS |
| Cooking with `confirmed_none` | allowed | PASS |
| Notifications for legacy/needs_review/unavailable/unrecognized | `[]` for each | PASS |
| `bestRecipeFor` omitted state | `null` | PASS |
| `preferenceStatusOf` mapping for all five reads | exact expected states | PASS |
| Engine paths via existing suites | `match.test.ts`, `match-product-flow.test.ts`, `allergen-policy.test.ts`, `allergy-preferences.test.ts`, `allergy-confirmation.test.ts` | PASS |

Not tested by rendering: the Kitchen note and Home screen were verified through their engine calls
and source review; the repository has no React Testing Library, so no component render test exists.

---

## 5. Remaining risks

1. `allergyPreferenceState` (policy primitive) still maps a missing `allergyStatus` to confirmed.
   All app call sites and the engine now supply a state, but the primitive itself is unchanged.
   Recommended follow-up: make the primitive fail closed and re-baseline its tests.
2. `peanut`-class indirect allergens are handled by the existing explicit ingredient classification;
   foods without classification (e.g. `dosakaya`) are excluded from every allergy user's
   recommendations rather than assumed safe. This is intended, not a gap.
3. Notification de-duplication and cooldowns were untouched; only eligibility changed.
