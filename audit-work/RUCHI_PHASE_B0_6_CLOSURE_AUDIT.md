# RUCHI — Phase B0.6 Closure Audit

Date: 2026-11-15  
Auditor: implementation review pass (source, tests, rendered UI)  
Verdict: **B0.6 is implemented and internally consistent. No blocking defects found.**

---

## 1. Audit scope

Reviewed:

- general browsing policy and every entry point;
- dietary filtering for `needs_review`;
- allergy confirmation and cooking gates;
- notification preference retrieval, opportunity generation and both delivery entry points;
- profile synchronization of the confirmation marker;
- focused and full test evidence;
- rendered Home/Discover behavior.

Out of scope: B1, redesign, recipe data, migrations, cloud schema, auth.

---

## 2. P0 dietary preservation — PASS

### Source

`browseCatalog` no longer returns the whole catalog for `needs_review`:

```ts
if (isGeneralCatalogBrowsing(prefs)) {
  return recipes.filter((recipe) => dietAllows(recipe, prefs.diet));
}
return filterForUser(recipes, prefs).allowed;
```

### Entry-point matrix

| Entry point | Diet filter | Allergy claim |
|---|---|---|
| Home editorial row (`browseCatalog`) | Yes | None |
| Home quick rows (`browseCatalog`) | Yes | None |
| Discover shelves (`discoverBrowsingCategories`) | Yes | None |
| Discover category counts | Yes, from the same filtered pool | None |
| Discover structured filters | Intersected with diet-filtered `allowedIds` | None |
| Discover search | Diet-filtered search pool, then intersected | None |
| Recipe detail | Browsable | Warning shown; not called safe |
| Cooking | Diet + review gate | Blocked |

### Diet matrix

| Diet | Result | Evidence |
|---|---|---|
| Vegetarian | `veg` only | Unit test + rendered Home had no egg/chicken |
| Eggetarian | `veg` + `egg`, no `nonveg` | Unit test + rendered Home had egg and paneer, no chicken |
| Non-vegetarian | Full catalog | Unit test |
| Unknown value | Conservative `veg` | Unit test; `dietAllows` fallback |

### Browser evidence

Guest, `needs_review`, `allergies: []`:

- Eggetarian Home: notice present, `Egg Maggi` present, `Paneer Egg Bhurji` present, “Chicken” absent.
- Eggetarian Discover: `63 dishes`; no Chicken category; no chicken dish.
- Vegetarian Home: notice present, egg dishes absent, chicken absent, paneer/veg dishes present.

The reduction from 64 to 63 dishes is consistent with a one-chicken-recipe category falling below the shelf minimum. No empty shelves were observed.

### Findings

- **No diet bypass found.** All general browsing paths that render recipe lists derive from `browseCatalog` or `discoverBrowsingCategories`.
- The browse notice was tightened from “full catalog” to “recipes that fit your diet” so the copy matches behavior.
- Search uses `confirmed_none` internally only as a filter argument; it is not persisted and does not assert allergy safety.

---

## 3. P0 notification safety — PASS with documented residual gap

### Confirmation chain

1. Local preferences carry `allergyStatus`.
2. `upsertProfile` writes `extras.allergyStatus` alongside `extras.allergies`.
3. `fetchAllergies` requires a marker that matches the array shape:
   - `confirmed_none` + `[]` → `ok`;
   - `confirmed_selection` + non-empty → `ok`;
   - anything else → `needs_review`.
4. `processUser` maps the read to `ServerSignals.preferences`.
5. `generateOpportunities` returns no candidates for any state other than `ok`.
6. `processUser` returns `skipped` without calling the delivery adapter.

Both `/api/notifications/run` (scheduled) and `/api/notifications/check-now` (user-triggered) call `processUser`. There is no second notification path.

### Failure matrix

| Condition | State | Delivery |
|---|---|---|
| Matching confirmed marker | `ok` | Eligible |
| Valid array, no marker | `needs_review` | Suppressed |
| Marker `needs_review` | `needs_review` | Suppressed |
| Missing allergy field | `legacy` | Suppressed |
| Unknown allergen IDs | `unrecognized` | Suppressed |
| Malformed extras | `unavailable` | Suppressed |
| Missing profile | `unavailable` | Suppressed |
| DB error | `unavailable` | Suppressed |
| Network rejection | `unavailable` | Suppressed |

### Findings

- **No unfiltered fallback found.** `generateOpportunities` is the single candidate producer and gates on `preferences.status === "ok"`.
- The marker is additive JSON, so no migration or schema change was required.
- A legacy account is now conservatively suppressed rather than assumed allergy-free.
- `upsertProfile` defaults the marker to `needs_review` when the caller omits it, so a write cannot accidentally certify an unreviewed state.

### Residual gaps

1. **No live server run.** All evidence is mocked/unit-level; no real Supabase account or cron execution was performed.
2. **Cross-device divergence.** A server `confirmed_*` marker can exist while a different device still holds local `needs_review`. The server notification follows the server marker. The local UI still blocks cooking and personalized recommendations on that device.
3. **Pre-B0.6 rows.** Existing profiles without the marker are suppressed until a client writes it.
4. **JSON, not a typed column.** Shape validation is application-level only.

These are architecture limits, not regressions. Fixing them needs a synchronization/versioning design and likely cloud schema work, explicitly outside B0.6.

---

## 4. P1 cooking audit — PASS

| Scenario | Result |
|---|---|
| `needs_review` browse | Allowed |
| `needs_review` cook | Blocked with review reason |
| `unrecognized` personalized | Blocked |
| `unrecognized` cook | Blocked |
| `confirmed_none` | Normal diet policy |
| `confirmed_selection` | Diet + allergens |
| Direct recipe navigation | Does not bypass the detail warning |
| Direct CookingMode entry | Gate renders review prompt |
| Cooking session on blocked recipe | `beginCookingSession` not called at mount |
| Paused-session resume | Passes through the same CookingMode gate |
| Notification cooking deep link | Passes through the same CookingMode gate |

The mount effect checks `evaluateCooking(...).allowed` before minting the session token, so a blocked recipe cannot create a session even when the URL points straight at it.

---

## 5. Test audit — PASS

Focused:

- `allergy-confirmation.test.ts` — 20 passed.
- `preference-retrieval.test.ts` — 51 passed.
- `supabase-data.test.ts` — 27 passed.

Full suite:

- **93 files passed, 1 skipped.**
- **1406 tests passed, 1 skipped (1407).**
- Skipped: `src/lib/ai/__tests__/live-inference.smoke.test.ts` (pre-existing environment-gated smoke test).

Coverage against the brief:

| Required case | Covered |
|---|---|
| Eggetarian + needs_review | Yes |
| Vegetarian + needs_review | Yes |
| Non-vegetarian + needs_review | Yes |
| Unknown diet + needs_review | Yes |
| Home editorial and quick rows | Yes (shared `browseCatalog`) |
| Discover categories and counts | Yes |
| Search | Yes |
| Recipe detail | Yes |
| Direct cooking entry | Yes |
| Scheduled notifications | Shared `processUser` plus pipeline tests |
| User-triggered notifications | Shared `processUser`; route delegates to it |
| Local/server conflicts | Existing account-switch/sync tests plus marker tests |
| Missing server confirmation | Yes |
| DB/network failure | Yes |

No B0.6 test is skipped.

---

## 6. Build and hygiene — PASS

| Check | Result |
|---|---|
| Typecheck | Pass |
| ESLint (touched files) | Pass |
| Production build | Pass |
| `git diff --check` | Pass |

No dependency was installed. No recipe quantity or nutrition data changed. No migration, auth change, commit, push, deployment or Docker action was performed.

---

## 7. Findings summary

### Blocking

None.

### Non-blocking observations

1. Browse notice copy was corrected to avoid implying an unfiltered full catalog.
2. Server-confirmed state can be newer or older than a given device's local review state; this is the main residual limitation.
3. Legacy server profiles remain silent until a client writes the marker.
4. `unrecognized` users still see an empty catalog and no cooking, consistent with B0.5 fail-closed behavior.
5. No screenshots were taken; browser evidence is DOM text and state inspection.

---

## 8. Closure decision

B0.6 meets its stated goals:

- dietary preferences are preserved during general browsing;
- allergy compatibility remains explicitly unconfirmed;
- personalized recommendations and cooking remain gated;
- server notifications fail closed without a matching confirmation marker;
- confirmed allergy filtering was not weakened;
- tests, typecheck, lint, build and diff checks pass.

**Stop here for review. Do not begin B1.**
