# RUCHI — Phase B0.2 Implementation Report
## Notification Preference Failure Safety and Final B0 Closure

Date: 2026-11-14
Status: Implemented and verified locally. No commit, push, deploy, migration, Docker or dependency install was performed.
Next phase: **not started** (B1 awaits independent review).

---

## 1. Outcome

B0.1 left one notification-safety ambiguity: `fetchAllergies` returned `[]` for both "the user has no allergies" and "the preference read failed", so a failed read could be interpreted as permission. B0.2 makes the retrieval state explicit end-to-end:

- `fetchAllergies` now returns `PreferenceRead<string[]>`: `{status:"ok", value}` or `{status:"unavailable", reason}`.
- `fetchDiet` returns the same shape, so a diet read failure cannot silently fall back to a guessed preference either.
- `processUser` combines both reads into `signals.preferences`. If either read is unavailable, `generateOpportunities` returns **no candidates**, so no personalized notification is built, no recipe is evaluated, no ledger row is claimed and no push is delivered.
- Missing profile, DB error, network rejection and malformed preference data are distinguished from a successful empty set. Missing allergy field and legacy diet field remain successful defaults (documented).
- All notification opportunity builders are behind the central guard; recipe-bearing builders additionally re-check `evaluateRecipe`.
- Repository state was audited without changing it.

---

## 2. P0 — preference retrieval semantics

### Types (`src/lib/notifications/pipeline.ts`)

```ts
export type PreferenceFailureReason =
  | "missing_profile" | "db_error" | "network_error" | "malformed";

export type PreferenceRead<T> =
  | { status: "ok"; value: T }
  | { status: "unavailable"; reason: PreferenceFailureReason };
```

### `fetchAllergies`

| Stored state | Result |
|---|---|
| `extras.allergies: []` | `ok, []` |
| `extras.allergies: ["milk"]` | `ok, ["milk"]` |
| `extras.allergies: ["milk","peanut"]` | `ok, ["milk","peanut"]` |
| `extras` present, `allergies` absent/null | `ok, []` (legacy profile, never set) |
| `extras` absent/null | `ok, []` (legacy profile, never set) |
| profile row absent | `unavailable: missing_profile` |
| PostgREST error | `unavailable: db_error` |
| client throws (network) | `unavailable: network_error` |
| `allergies` not an array | `unavailable: malformed` |
| any non-string element | `unavailable: malformed` |
| `extras` not an object (or an array) | `unavailable: malformed` |
| unknown allergen ids, e.g. `["dairy"]` | `ok`; the policy ignores ids it does not know |

Ownership is unchanged: `.from("profiles").select("extras").eq("id", userId).maybeSingle()`.

### `fetchDiet`

Returns `PreferenceRead<"vegetarian" | "eggetarian" | "non-vegetarian">`:
- valid stored value → `ok`
- missing field → `ok, "eggetarian"` (historic legacy default)
- missing profile → `unavailable: missing_profile`
- DB error → `unavailable: db_error`
- network throw → `unavailable: network_error`
- unrecognised value (e.g. `"vegan"`) → `unavailable: malformed`

### `processUser`

```ts
const [history, dietRead, allergiesRead] = await Promise.all([...]);
const preferenceFailure = dietRead.status === "unavailable" ? dietRead.reason
  : allergiesRead.status === "unavailable" ? allergiesRead.reason : null;
// ...
preferences: preferenceFailure
  ? { status: "unavailable", reason: preferenceFailure }
  : { status: "ok" },
```

`diet`/`allergies` are only populated from successful reads; they are `undefined` on failure. No guessed value is passed to the policy.

---

## 3. Fail-closed propagation

`ServerSignals` now requires `preferences: PreferenceAvailability` (`src/lib/notifications/opportunities.ts`). Making it required means a caller cannot construct signals and forget the check.

```ts
export function generateOpportunities(signals: ServerSignals): Opportunity[] {
  if (signals.preferences.status !== "ok") return [];
  // ...builders...
}
```

The guard runs before every builder (`resume`, `explicit_followup`, `cook_again`, `contextual_meal`, `discover`, engine mapping, `personality`). The recipe-bearing builders also still call `evaluateRecipe` for the recipe they name (added in B0.1), so a stored recipe that no longer matches changed preferences is rejected even when the read succeeded.

Consequences on failure: `pickWinner([])` is null → `processUser` returns `"skipped"` before `loadPolicyLedgerState`, `recordNotification`, copy generation or `adapter.deliver`. No ledger noise, no push, no unfiltered recommendation.

---

## 4. P1 — pipeline trace (every entry point)

| Entry point | File | Path | Can it bypass? |
|---|---|---|---|
| Scheduled cron (`GET`/`POST /api/notifications/run`) | `src/app/api/notifications/run/route.ts` | Bearer `CRON_SECRET` → opted-in batch → `processUser` per row | No — same `processUser`; preference guard applies. |
| User-initiated "Check now" (`POST /api/notifications/check-now`) | `src/app/api/notifications/check-now/route.ts` | validated user token → caller's own prefs row → `processUser` | No — same `processUser`; ownership from validated uid. |
| Per-user pipeline | `src/lib/notifications/pipeline.ts` | `fetchHistory` + `fetchDiet` + `fetchAllergies` → signals → `generateOpportunities` → `pickWinner` → policy → copy → ledger → deliver | No — the only producer of opportunities; `preferences` is required. |
| Opportunity builders | `src/lib/notifications/opportunities.ts` | `generateOpportunities` | No — central guard plus per-recipe `evaluateRecipe`. |
| Recommendation engine within notifications | `src/lib/engine/match.ts` via `bestRecipeFor`/`buildFromEngine` | receives `diet` + `allergies` | No — engine policy gate. |
| Discover opportunity | `discoverCategories({diet, allergies})` | filtered taxonomy | No — policy-filtered before counting. |

No other production caller of `generateOpportunities` or `processUser` exists (`grep` across `src`).

**Live Supabase was not exercised** (no service-role credentials in this environment). The route/pipeline are verified by unit tests and code trace only; this is marked unverified, not passed.

---

## 5. P1 — repository change audit

Observed at the time of this audit:

- Branch: **`main`**
- HEAD: **`9bb67bd0226d3d258589e26681e07a724ae04eb1`**
  `feat(brand): make the ingredient-first USP legible on Home and the scanner, refine the premium system` (2026-11-06 01:05:29 +0530)
- No commit was created by B0, B0.1 or B0.2; `git reflog` still tops out at the same commit.
- Worktree: **227** porcelain entries — **68 modified**, **9 deleted**, **150 untracked**.
- The 9 deletions are pre-existing (`audit-work/.keep`, `.note`, `FINDINGS-DETAIL.md`, `NEEDS-VALIDATION.md`, `PLATFORM.md.bak`, `REPORT.md`, `architecture.md`, `coverage-ledger.json`, `findings.json`). B0.2 did not delete anything.
- No stash, reset, clean, checkout, or revert was run.

### Clarification of the earlier report wording

The B0.1 report says "no recipe data, nutrition math, measurement evidence, auth, sync, migration or dependency changes" and separately lists modified existing application files. It does **not** claim that no existing files changed. The intended statement was: **no files outside the listed set were changed**. To remove any ambiguity: B0/B0.1/B0.2 modified existing application files, and those files are listed below.

### Files touched by B0, B0.1 and B0.2

New (untracked):
- `src/lib/food/allergens.ts`
- `src/lib/food/recommendation-policy.ts`
- `src/lib/food/__tests__/allergen-policy.test.ts`
- `src/lib/notifications/__tests__/preference-retrieval.test.ts`
- `audit-work/RUCHI_PHASE_B0_*` and `RUCHI_PHASE_B0_1_*` / `B0_2_*` reports (documentation)

Modified existing application/test files:
- `src/lib/engine/match.ts`
- `src/lib/engine/search.ts`
- `src/lib/data/taxonomy.ts`
- `src/components/screens/HomeScreen.tsx`
- `src/components/screens/DiscoverScreen.tsx`
- `src/components/screens/KitchenScreen.tsx`
- `src/components/screens/MealDetailScreen.tsx`
- `src/components/screens/ProfileScreen.tsx`
- `src/lib/notifications/opportunities.ts`
- `src/lib/notifications/pipeline.ts`
- `src/lib/notifications/__tests__/opportunities.test.ts` (+1 line: `preferences: {status:"ok"}` fixture)
- `src/lib/notifications/__tests__/policy.test.ts` (+1 line fixture)
- `src/lib/notifications/__tests__/opportunities-characterization.test.ts` (+1 line fixture)
- `src/lib/store/screens.ts` (temporary dev handle added then removed; file is back to its pre-B0.1 content, `git diff --check` clean)

### Were pre-existing changes overwritten?

**No pre-existing change was intentionally removed or reverted.** Every edit to an existing file was a targeted string replacement or an appended block; no existing file was rewritten wholesale. However, because the worktree was already dirty before B0 (73 tracked modifications at B0 start), git alone cannot attribute every hunk to a phase. The files above are the exact set this work touched; unrelated pre-existing modifications remain in the working tree. This attribution limit is recorded in the closure audit.

Note: `ProfileScreen.tsx` (542-line diff) and `MealDetailScreen.tsx` (246-line diff) include substantial pre-existing work from earlier phases, so their diff size is not a measure of B0 changes.

---

## 6. Tests

New `src/lib/notifications/__tests__/preference-retrieval.test.ts` — **24 tests**:

- `fetchAllergies`: successful empty, one, multiple; missing profile; missing allergy field; DB error; network throw; 4 malformed shapes; unknown ids (accepted and ignored by policy); preference change between reads; ownership `.eq("id", user)`.
- `fetchDiet`: valid; legacy default; missing profile; DB error; malformed.
- `processUser`: failed profile read → `"skipped"`, adapter never called.
- `generateOpportunities`: suppression for every opportunity type (`resume_cooking`, `explicit_followup`, `cook_again`, `contextual_meal`, `discover_opportunity`, `ingredient_opportunity`, `personality`) when preferences are unavailable.
- Positive control: a readable preference set still produces candidates.
- No recipe emitted for a diet/allergy the user did not choose.

All B0/B0.1 tests retained.

| Check | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | exit 0 |
| Focused notification suite | `npx vitest run src/lib/notifications` | 8 files, 147 passed |
| Focused new suite | `npx vitest run src/lib/notifications/__tests__/preference-retrieval.test.ts` | 24 passed |
| Focused allergen suite | `npx vitest run src/lib/food/__tests__/allergen-policy.test.ts` | 40 passed |
| Complete suite | `npx vitest run` | **91 files passed, 1 skipped; 1330 passed, 1 skipped (1331)** |
| ESLint (changed files) | `npx eslint <11 files>` | exit 0, 0 problems |
| Production build | `npm run build` | exit 0, "Compiled successfully" |
| Diff hygiene | `git diff --check` | exit 0 |

Skipped: `src/lib/ai/__tests__/live-inference.smoke.test.ts` (1 test, environment-gated). Not counted as passing.

---

## 7. Known limitations

1. Live Supabase/route integration was not executed; unit tests use a fake client. The route trace is code-level only.
2. Legacy profiles with no `extras`/`allergies` field are treated as "no allergies" (successful empty), not as a retrieval failure. This preserves existing accounts but means a legacy row cannot distinguish "never set" from "cleared".
3. `fetchDiet` now suppresses notifications for a missing profile instead of defaulting to eggetarian. This is intentionally fail-closed and is a behavior change for profile-less rows.
4. Unknown allergen ids are preserved in the retrieved value and ignored by the policy; they are not surfaced to the user.
5. The worktree was already dirty; per-hunk attribution between pre-existing work and B0/B0.1/B0.2 cannot be proven from git.
6. Generic oil, composite ingredients, cross-contact, vegan support and proactive allergen badges remain as documented in B0.1.

---

## 8. Recommendation

B0.2 closes the notification preference-failure ambiguity and makes the retrieval state explicit from the database read through opportunity generation. Repository state is documented without mutation. Recommend reviewing this report with `RUCHI_PHASE_B0_2_CLOSURE_AUDIT.md` before authorizing B1.
