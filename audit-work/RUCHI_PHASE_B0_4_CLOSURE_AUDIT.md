# RUCHI — Phase B0.4 Closure Audit

## Independent closure review of local allergy confirmation and server–client reconciliation

Date: 2026-11-15  
Audited scope: Phase B0.4  
Verdict: **Closure supported for the stated local/mocked scope, with limitations recorded below. Stop before B1.**

---

## 1. Audit basis

Reviewed:

- the B0.4 implementation in the working tree;
- the state model and every transition path that writes `allergies` or `allergyStatus`;
- server profile read/write mapping;
- recommendation policy and each recommendation surface;
- Profile, Home and Discover review UX;
- focused and full test results;
- local browser behavior for guest states;
- `git diff --check`, typecheck, lint and production build results.

Not reviewed/available:

- a live authenticated Supabase session on two devices;
- production deployment or cloud state;
- B1 scope.

---

## 2. Requirement closure matrix

### P0 — Explicit local confirmation state

| Requirement | Status | Evidence |
|---|---|---|
| Introduce explicit status distinguishing `needs_review`, `confirmed_none`, `confirmed_selection`, `unrecognized` | **Met** | `src/lib/types/index.ts:260`; derivation at `src/lib/food/allergens.ts:93` |
| Existing persisted users without a marker enter `needs_review` | **Met** | `normalizeAllergyStatus` defaults missing to `needs_review` (`envelope.ts:141`); envelope tests; initial guest browser state |
| Never infer `confirmed_none` from an empty array alone | **Met** | Missing marker → `needs_review`; only explicit action writes `confirmed_none`; policy blocks review state |
| Explicit confirmation required for `confirmed_none` | **Met** | Profile "I have no allergies" action; browser persisted state changed to `confirmed_none` only after click |
| Non-empty valid selection becomes `confirmed_selection` only through explicit action | **Met** | Chip selection and "Confirm selected allergies" write the status; no automatic derivation from data |
| Unknown IDs preserved and force `unrecognized` | **Met** | `allergyPreferenceState` checks unknown first; normalization preserves raw IDs; tests and browser `dairy` chip |
| Removing an unknown does not silently confirm the remainder | **Met** | Unknown removal writes `needs_review` (`ProfileScreen.tsx:515`); browser showed review panel after removal |
| Clearing the final recognized allergy requires explicit confirmation | **Met** | Chip toggle to empty writes `needs_review`; explicit "I have no allergies" required |
| Do not silently change identifiers | **Met** | No alias conversion; raw strings preserved in store, server mapping and tests |
| Preserve guest/account ownership | **Met** | Status lives inside the owner partition; server fields are session-only and cleared at boundaries; existing owner-isolation tests pass |

### P1 — Server and local reconciliation

| Requirement | Status | Evidence |
|---|---|---|
| Preserve server preference retrieval status | **Met** | `ProfileRow.allergyState` (`legacy` / `ready` / `unrecognized`) derived in `fetchProfile` |
| Surface server legacy/unknown state in Profile | **Met** | Reconciliation panel at `ProfileScreen.tsx:540`; store tests for legacy and unknown |
| Explain why recommendations are paused for server review | **Met** | Panel copy states recommendations stay paused until the user chooses |
| Do not silently overwrite local with server | **Met** | Returning owner conflict preserves local IDs; only new-owner initial load adopts server values, with `needs_review` |
| Do not silently overwrite server with local | **Met** | `scheduleProfilePush` refuses while `serverAllergyStatus` is set; user must explicitly resolve |
| Handle conflicting states explicitly | **Met** | Both values displayed; "Use account values" / "Keep device values"; tests assert both sides preserved and no push during conflict |
| Fail closed when authoritative state cannot be established | **Met** | Profile read failure sets local `needs_review` and `syncError`; policy blocks all personalized recommendations |
| Preserve original identifiers until explicit review | **Met** | Conflict leaves `prefs.allergies` and `serverAllergies` unchanged; UI only changes them on explicit action |
| No migration or cloud schema change | **Met** | No SQL/schema files changed; server uses existing `extras.allergies` |

### P1 — Recommendation enforcement

| Surface | Status | Evidence |
|---|---|---|
| Home | **Met** | Status passed into `recommend` and editorial policy; browser showed note and no cards |
| Discover | **Met** | Status passed into policy, categories, filters; browser showed `0 dishes` |
| Search | **Met** | `searchRecipes` receives status; unit test returns empty |
| Kitchen | **Met** | `MatchFilters.allergyStatus` passed to `isRecipeAllergenSafe`; unit test `recommend` empty |
| Direct recipe access | **Met** | `unsafeRecipeReason(recipe, prefs)` includes status; review reason |
| Meal recommendations | **Met** | Same match/recommend path |
| Notifications | **Met for server-side states** | Existing server `legacy`/`unavailable`/unrecognized suppression retained; local review is not a server cron input |

Safe static educational content remains reachable. Recipes are not presented as personally safe while review is pending.

### P1 — User experience

| Requirement | Status | Evidence |
|---|---|---|
| Explain why recommendations are paused | **Met** | Profile review panel; Home/Discover notes |
| Show which entries need review | **Met** | Unknown chips and server-value panel |
| Explain whether the problem is local or server-side | **Met** | Distinct local review panel and server reconciliation panel |
| Explain what action resolves it | **Met** | "I have no allergies", "Confirm selected allergies", "Use account values", "Keep device values" |
| Non-alarming, non-guilt-inducing language | **Met** | Neutral copy; no blame or alarm language |

### P2 — Tests

| Required case | Status | Evidence |
|---|---|---|
| Existing guest with `allergies: []` and no marker | **Met** | Envelope normalization test; browser initial guest state |
| Existing guest with recognized selections | **Met** | Policy tests and browser `milk` confirmed state |
| Existing guest with unknown IDs | **Met** | State/policy tests; browser `dairy` scenario |
| Newly created guest | **Met** | Default `needs_review`; browser initial guest |
| Explicit confirmation of no allergies | **Met** | Policy/state tests; browser click and persisted `confirmed_none` |
| Explicit confirmation of selected allergies | **Met** | Policy tests; store `setPrefs` path; browser confirmed selection |
| Removing the last unknown identifier | **Met** | State test; browser removal left `needs_review` |
| Clearing the final recognized allergy | **Met** | State test; Profile handler writes `needs_review` |
| Local/server conflict | **Met** | Store conflict test preserves both sides and suppresses push |
| Server-only unknown identifiers | **Met** | Store test shows `serverAllergyStatus: unrecognized`; mapping test |
| Server legacy missing allergy field | **Met** | Store legacy test; mapping test |
| Preference retrieval failure | **Met** | Store test sets `needs_review` and `syncError` |
| Sign-out and account switching | **Met** | Sign-out clears server state; existing A→B isolation tests plus new reconciliation tests |
| Persistence and reload | **Met** | Envelope tests; browser reloads retained status |
| No partition adopts another user's allergy state | **Met** | Existing owner-partition and account-switch suites pass; new fields are session-only and cleared at boundaries |

---

## 3. Verification evidence

| Check | Result |
|---|---|
| `npm run typecheck` | Pass, exit 0 |
| `npx vitest run` | 93 files passed, 1 skipped; 1387 tests passed, 1 skipped (1388) |
| Focused B0.4 suites | 86 passed |
| `npx eslint` on touched files | Pass, exit 0, no warnings |
| `npm run build` | Pass, exit 0; 9 static pages |
| `git diff --check` | Pass, exit 0 |

Skipped test:

- `src/lib/ai/__tests__/live-inference.smoke.test.ts` — pre-existing environment-gated live-inference smoke test. Not a B0.4 test.

No B0.4 test is skipped, disabled or weakened.

---

## 4. Browser evidence summary

Guest, `http://localhost:3017`, partition `local:unowned`:

1. Marker-less/local empty state → Home review note, no cards; Discover review note, `0 dishes`; Profile review panel.
2. "I have no allergies" → persisted `confirmed_none`; Home and Discover resumed.
3. `["dairy"]` / `unrecognized` → Profile unknown chip and alert; no recommendations.
4. Remove `dairy` → warning cleared, status persisted `needs_review`, recommendations still paused.
5. `["milk"]` / `confirmed_selection` → recommendations resumed; milk-containing card absent.
6. Reloads retained each persisted state.

State was restored to `allergies: []`, `allergyStatus: "needs_review"`.

---

## 5. Residual risks and limitations

1. **Live server path not exercised.** Reconciliation is verified with mocked profile reads and unit mapping tests, not a real signed-in Supabase session. The `allergyState` derivation and conflict behavior should be confirmed in an authenticated two-device test before relying on it in production.
2. **Server cannot express confirmation.** Because no schema changed, `extras.allergies` has no marker. A server array is always treated as requiring review when adopted on a device; a server empty array cannot establish `confirmed_none`. This is a consequence of the no-migration constraint, not an oversight.
3. **Local marker is not uploaded.** A second device will require review even after the first device confirms. This is intentional and documented, but it is a UX cost.
4. **Legacy compatibility in `allergyPreferenceState`.** A missing marker is treated as a legacy confirmed selection for non-store callers. Persisted store values always carry a marker, and production surfaces pass it. Future callers must not rely on the fallback; this is a code-level footgun worth removing in a later phase.
5. **No visual screenshot evidence.** Browser evidence is text/accessibility and persisted-state based; layout was not independently visually audited.
6. **Notifications were not changed for local review.** They consume server signals; a user who is locally `needs_review` but has a valid server preference could still receive server-driven notifications. This phase did not redefine notification behavior for local-only review, because the notification pipeline has no local store access.
7. **Pre-existing dirty worktree.** The repository already contained extensive uncommitted changes before B0.4. No reset, stash, clean, commit or deployment was performed. The audit covers B0.4 behavior in the current worktree, not a clean-room diff.

---

## 6. Closure decision

All P0, P1 and P2 requirements are implemented and verified to the extent possible without a live cloud session or migration. The local state machine is explicit and fail-closed, server/device conflicts preserve both sides, unknown identifiers are preserved, and recommendation surfaces and the Profile experience reflect the new state.

**Closure is supported for the local/mocked scope.** Before production reliance, perform an authenticated two-device reconciliation test and decide whether a future phase should persist a confirmation marker server-side. No B1 work was started.

Recommended next action: independent review of this closure audit and the implementation report, then explicit authorization before any B1 work.
