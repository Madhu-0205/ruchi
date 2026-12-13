# RUCHI — Phase B0.4 Implementation Report

## Local Allergy Confirmation and Server–Client Preference Reconciliation

Date: 2026-11-15  
Scope: Phase B0.4 only  
Status: Implemented and verified locally; stopped for independent review before B1

---

## 1. Objective and constraints

B0.4 closes the remaining ambiguity in allergy preferences:

- an empty allergy array no longer means "confirmed none";
- persisted users without a confirmation marker must review;
- unknown identifiers stay preserved and block recommendations;
- server and device allergy values are reconciled explicitly instead of one side silently replacing the other;
- personalized recommendations fail closed whenever the authoritative state is unknown or unreviewed.

No database migration, cloud schema change, authentication change, dependency installation, Docker, commit, push, deployment or B1 work was performed.

---

## 2. State model

Added explicit type:

`src/lib/types/index.ts:260`

```ts
export type AllergyPreferenceStatus =
  | "needs_review"
  | "confirmed_none"
  | "confirmed_selection"
  | "unrecognized";
```

`UserPreferences` now carries an optional `allergyStatus` (`src/lib/types/index.ts`, around line 267). It is optional at the type level so existing test/domain fixtures remain source-compatible; every persisted store snapshot is normalized to an explicit value.

Derivation is centralized in:

`src/lib/food/allergens.ts:93` — `allergyPreferenceState(prefs)`

Rules, in order:

1. Any unknown identifier in `allergies` forces `unrecognized`.
2. `confirmed_none` is honored only when the recognized selection is empty.
3. `confirmed_selection` is honored only when the recognized selection is non-empty.
4. A missing/invalid marker becomes `needs_review`.
5. For backwards-compatible non-store callers only, a missing marker on a non-empty list is treated as a legacy selection; persisted store values always carry a marker.

The last rule is an internal compatibility affordance, not a user-facing transition. It is covered in section 9.

---

## 3. Exact state transitions

| Starting state | User action | Resulting allergies | Resulting status |
|---|---|---|---|
| `needs_review` / `[]` | "I have no allergies" | `[]` | `confirmed_none` |
| `needs_review` / recognized selection | "Confirm selected allergies" | unchanged | `confirmed_selection` |
| `needs_review` / `[]` | Select a known allergen | `[knownId]` | `confirmed_selection` |
| `confirmed_none` / `[]` | Select a known allergen | `[knownId]` | `confirmed_selection` |
| `confirmed_selection` / one or more known | Deselect a known allergen, leaving one or more | remaining known IDs | `confirmed_selection` |
| `confirmed_selection` / one known | Deselect the final known allergen | `[]` | `needs_review` (requires explicit "no allergies" confirmation) |
| `unrecognized` / known + unknown | Remove an unknown chip | remaining IDs | `needs_review` (never auto-confirms the remainder) |
| `unrecognized` / only unknown | Remove the final unknown chip | `[]` | `needs_review` |
| any local state with a server conflict | "Use account values" | server IDs | `needs_review` |
| any local state with a server conflict | "Keep device values" | device IDs | `confirmed_none` if empty, otherwise `confirmed_selection` |
| any unresolved conflict | any chip edit or explicit confirmation | user-edited IDs / status | conflict marker cleared; explicit local values may sync |

Persisted snapshots:

| Stored input | Normalized result |
|---|---|
| prefs without `allergyStatus` | `needs_review` |
| `confirmed_none` + `[]` | `confirmed_none` |
| `confirmed_selection` + known IDs | `confirmed_selection` |
| `confirmed_selection` + `[]` | `needs_review` |
| `confirmed_none` + known IDs | `needs_review` |
| `unrecognized` + IDs | `unrecognized`; IDs preserved verbatim |

Normalization lives at `src/lib/store/persistence/envelope.ts:141` and is applied at `...:172`.

Defaults: `src/lib/store/persistence/defaults.ts:14` sets `allergyStatus: "needs_review"` for a new/local user.

---

## 4. Store and persistence

### Local persistence

- `UserPreferences.allergyStatus` is written inside each owner partition.
- Existing partitions without the field normalize to `needs_review` on load.
- No new storage key, partition shape or migration was introduced.
- Unknown identifiers are never rewritten during normalization.

Relevant source:

- `src/lib/store/persistence/envelope.ts:141` — `normalizeAllergyStatus`
- `src/lib/store/persistence/envelope.ts:172` — normalized prefs
- `src/lib/store/persistence/defaults.ts:14` — default review state

### Store actions

`setPrefs` (`src/lib/store/index.ts`, around line 1113) now:

- writes the preference patch;
- treats an explicit allergy edit or confirmed status as resolution of a local/server conflict;
- clears `serverAllergyStatus` / `serverAllergies` only on that explicit action;
- then schedules the existing debounced profile push.

`scheduleProfilePush` (`src/lib/store/index.ts:370`) refuses to push while a server/device conflict is unresolved. This prevents an automatic background write from silently replacing account values.

### Session-only reconciliation state

`RuchiState` adds:

- `serverAllergyStatus: "legacy" | "ready" | "unrecognized" | null`
- `serverAllergies: string[] | null`

(`src/lib/store/index.ts:173`.)

These fields are not persisted and are cleared by owner neutralization, sign-out (`sessionResetPatch`) and account-deletion cleanup. They never enter another owner's partition.

---

## 5. Server representation and reconciliation

### Server read shape

`ProfileRow` gains `allergyState` (`src/lib/auth/supabase-data.ts:54`):

- `legacy` — `extras.allergies` is absent;
- `unrecognized` — at least one value is outside the canonical registry;
- `ready` — the field is present and canonical.

`fetchProfile` derives this from the existing `extras.allergies` field without a schema change and preserves all raw identifiers (`src/lib/auth/supabase-data.ts`, profile mapping around lines 60–90).

`upsertProfile` still writes only `extras.allergies` and does not send the local marker, so the cloud schema is unchanged.

### New owner

A new owner's empty partition adopts the account's allergy values as an initial load, not an overwrite. Adoption always sets:

- `unrecognized` if the server has unknown IDs;
- otherwise `needs_review`.

The user must still confirm on this device.

### Returning owner

`src/lib/store/index.ts:934–951`

- Server field absent → `serverAllergyStatus = "legacy"`, device IDs preserved, local status becomes `needs_review`.
- Server IDs differ from device IDs → both sides are preserved; device IDs stay in `prefs`, server IDs stay in `serverAllergies`; local status becomes `needs_review` (or `unrecognized` if the device already has unknown IDs).
- Server IDs equal device IDs → no conflict marker; the device's explicit status is kept.
- Profile read failure → local status becomes `needs_review`, `syncError` is set; recommendations fail closed.

The user resolves a conflict in Profile by choosing account values or device values. Only that explicit action clears the conflict and permits a push.

---

## 6. Recommendation enforcement

The central policy (`src/lib/food/recommendation-policy.ts`) now blocks:

- `needs_review` → new exclusion kind `preferences_review_required` (`...:37`, decision at `...:114`);
- `unrecognized` → existing `unrecognized_preferences`;
- unknown identifiers even if a marker claims confirmation;
- `confirmed_none` with a non-empty array.

`isRecipeAllergenSafe` accepts an optional status and fails closed for review states. `filterForUser`, `unsafeRecipeReason` and `allergyExclusionNote` inherit the same decisions.

Surfaces checked:

| Surface | Path | Behavior |
|---|---|---|
| Home recommendations | `HomeScreen.tsx` | status passed into `MatchFilters`; no cards while review is pending; review note shown |
| Home editorial rows | `HomeScreen.tsx` | status passed into policy |
| Home demo/hero pick | `HomeScreen.tsx` | status passed into `recommend` |
| Discover grid/counts | `DiscoverScreen.tsx` | status passed into `filterForUser`, `discoverCategories`, `filterRecipes` |
| Search | `DiscoverScreen.tsx` | status passed into `searchRecipes`; empty while pending |
| Kitchen/matching | `match.ts` | `allergyStatus` filter; empty while pending |
| Direct recipe | `MealDetailScreen.tsx` | passes the full `prefs` object into `unsafeRecipeReason`; review reason displayed |
| Meal recommendations | `match.ts` / `HomeScreen.tsx` | same fail-closed path |
| Notifications | server-side pipeline | server `legacy` / `unavailable` / unrecognized suppression retained from B0.3; local review state does not affect server cron users |

Safe static educational content remains reachable; recipes are not presented as personally safe while review is pending.

---

## 7. Profile UX

`src/components/screens/ProfileScreen.tsx` now provides:

1. **Review panel** (`role="status"`, around line 461)
   - explains that an empty list cannot distinguish "no allergies" from "not reviewed";
   - explains that personalized recommendations are paused while recipe pages remain available;
   - offers "I have no allergies" for an empty list;
   - offers "Confirm selected allergies" for a non-empty recognized list.

2. **Unknown-entry alert** (`role="alert"`)
   - lists removable unknown chips;
   - states that removal does not confirm the remainder;
   - removal sets `needs_review`.

3. **Confirmed states**
   - `confirmed_none`: "No allergies confirmed…"
   - `confirmed_selection`: "Allergy selection confirmed…"

4. **Server reconciliation panel**
   - distinguishes legacy, unknown and different server values;
   - shows account values and device values side by side;
   - states that recommendations stay paused and nothing changed automatically;
   - offers "Use account values" and, when the device selection is confirmable, "Keep device values".

5. **Allergen chips**
   - selecting/deselecting recognized allergens is an explicit action;
   - deselecting the final recognized allergen returns the state to `needs_review`.

Copy is non-alarming and does not assign blame.

Home and Discover show the review explanation and direct the user to Profile → Allergies.

---

## 8. Tests added or updated

### New

`src/lib/food/__tests__/allergy-confirmation.test.ts` — 10 tests

Covers:

- empty list without a marker is not automatically confirmed;
- `confirmed_none` / `confirmed_selection` shape validation;
- unknown IDs force `unrecognized` and are preserved;
- removing an unknown leaves `needs_review`;
- clearing the final recognized allergy leaves `needs_review`;
- `evaluateRecipe`, `filterForUser`, `searchRecipes`, `filterRecipes`, `recommend`, `isRecipeAllergenSafe`, `unsafeRecipeReason` and `discoverCategories` fail closed;
- confirmed states resume recommendations.

`src/lib/store/persistence/__tests__/envelope.test.ts` — 5 new tests

Covers legacy marker-less snapshots, explicit empty confirmation, confirmed selection, inconsistent markers, and preservation of unknown IDs.

`src/lib/store/__tests__/account-switch-isolation.test.ts` — 6 new reconciliation tests

Covers new-owner adoption with review, conflicting values preserving both sides and suppressing pushes, legacy server field, server-only unknown IDs, profile-read failure, and sign-out cleanup.

`src/lib/auth/__tests__/supabase-data.test.ts` — 2 new tests plus an assertion

Covers `allergyState` mapping for ready, legacy and unrecognized server data without rewriting IDs.

### Updated fixtures

- `src/lib/store/__tests__/owner-partitioning.test.ts` — device fixture now carries `confirmed_none`.
- `src/lib/store/__tests__/account-switch-isolation.test.ts` — server-adopted fixture now carries `needs_review`.
- `src/lib/food/__tests__/allergen-policy.test.ts` — guest-default assertion includes `needs_review`.

No existing assertion was weakened to accommodate the change.

---

## 9. Verification

| Check | Command | Result |
|---|---|---|
| TypeScript | `npm run typecheck` | Pass, exit 0 |
| Full test suite | `npx vitest run` | **93 files passed, 1 skipped; 1387 tests passed, 1 skipped (1388)** |
| Focused B0.4 / policy / store / envelope | `npx vitest run` on the four touched suites | **86 passed** |
| ESLint (touched source and tests) | `npx eslint …` | Pass, exit 0; no warnings after dependency-array fix |
| Production build | `npm run build` | Pass, exit 0; 9 static pages generated |
| Diff whitespace/conflict check | `git diff --check` | Pass, exit 0 |

The single skipped test is the pre-existing environment-gated live-inference smoke test:

`src/lib/ai/__tests__/live-inference.smoke.test.ts`

It was not run because it requires a live model/API environment. No B0.4 test is skipped.

Earlier focused run before the final dependency-array-only edit: 86/86. The full suite and build were run after all logic changes; the final lint fix changed only React dependency arrays.

---

## 10. Browser evidence (guest, local dev server)

Environment: `http://localhost:3017`, Chromium local preview, guest partition `local:unowned`, persisted under `ruchi.store.v2`.

### A. Existing guest with `allergies: []` and no confirmation marker

Observed:

- Profile rendered the review panel:
  - "Tell us about allergies before personalized recommendations resume."
  - explanation that an empty list cannot distinguish no allergies from not reviewed;
  - "I have no allergies" action.
- Home showed:
  - "Your allergy preferences need review before personalized recommendations can resume."
  - "Manage this in Profile → Allergies."
  - no recipe cards in the decision/editorial sections.
- Discover showed:
  - the same review explanation;
  - `0 dishes`;
  - "This shelf is empty right now."

This confirms the empty-array state no longer silently permits recommendations.

### B. Explicit confirmation of no allergies

Clicked "I have no allergies".

Observed persisted state:

```json
{"diet":"eggetarian","allergies":[],"allergyStatus":"confirmed_none", ...}
```

Profile then showed "No allergies confirmed…". Home showed recipe cards again (Paneer Egg Bhurji, Soya Chunks Curry, etc.). Discover content resumed.

### C. Unknown identifier

Seeded `allergies: ["dairy"]`, `allergyStatus: "unrecognized"` and reloaded.

Observed in Profile:

- alert: "Some saved allergy entries aren't recognised, so personalized recommendations are paused."
- unknown chip: `dairy ✕`;
- copy stating removal does not confirm the remainder.

Home remained gated with the review note and no cards.

Clicked `dairy ✕`.

Observed:

- warning disappeared;
- review panel reappeared with "I have no allergies";
- persisted state became `allergies: []`, `allergyStatus: "needs_review"`.

This confirms removing an unknown does not silently confirm the remaining/empty selection.

### D. Recognized confirmed selection

Seeded `allergies: ["milk"]`, `allergyStatus: "confirmed_selection"` and reloaded.

Observed:

- no review warning;
- recommendations resumed;
- a milk-containing card ("Paneer Egg Bhurji") was absent;
- other cards remained.

### E. Persistence and reload

The confirmation state survived reloads in every scenario above; the envelope retained the explicit marker and the original identifiers.

Final browser state was restored to the guest baseline:

```json
{"diet":"eggetarian","allergies":[],"allergyStatus":"needs_review", ...}
```

---

## 11. Unresolved limitations

1. **No live Supabase session was exercised.** Server reconciliation is verified through mocked `fetchProfile`/store tests and unit-level `supabase-data` mapping tests. A real authenticated cross-device run remains unverified in this phase.
2. **The server schema still has no confirmation marker.** Consequently, a server array cannot prove `confirmed_none`; adopting server values always requires review on the device. This is intentional under the no-migration constraint.
3. **`allergyStatus` is local-only.** It is not uploaded, because `upsertProfile` writes only `extras.allergies`. Another device will require review after adopting account values.
4. **`allergyPreferenceState` treats a missing marker as a legacy confirmed state only for non-store callers.** Persisted store snapshots always carry `needs_review`; all UI surfaces and policy call sites pass an explicit status. Any future caller that omits it must supply `confirmed_*` deliberately.
5. **Browser evidence is guest-only.** Signed-in server-conflict UI was verified by tests, not by a live account session.
6. **No screenshot files were produced.** Evidence above is from accessibility snapshots, persisted-state inspection, and rendered text.
7. Existing B0.x limitations remain: generic oil cross-contact handling, composite ingredients, vegan support, and allergen badges are unchanged.

---

## 12. Files changed for B0.4

Source:

- `src/lib/types/index.ts`
- `src/lib/store/persistence/defaults.ts`
- `src/lib/store/persistence/envelope.ts`
- `src/lib/store/index.ts`
- `src/lib/auth/supabase-data.ts`
- `src/lib/food/allergens.ts`
- `src/lib/food/recommendation-policy.ts`
- `src/lib/engine/match.ts`
- `src/lib/engine/search.ts`
- `src/components/screens/ProfileScreen.tsx`
- `src/components/screens/HomeScreen.tsx`
- `src/components/screens/DiscoverScreen.tsx`

Tests:

- `src/lib/food/__tests__/allergy-confirmation.test.ts` (new)
- `src/lib/food/__tests__/allergen-policy.test.ts`
- `src/lib/store/persistence/__tests__/envelope.test.ts`
- `src/lib/store/__tests__/owner-partitioning.test.ts`
- `src/lib/store/__tests__/account-switch-isolation.test.ts`
- `src/lib/auth/__tests__/supabase-data.test.ts`

No migration, schema, auth, dependency, Docker, commit, push or deployment change.
