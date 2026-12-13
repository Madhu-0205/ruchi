# RUCHI — Phase B0.3 Closure Audit
## Allergy Preference Integrity and Fail-Closed Finalization

Date: 2026-11-14
Audited against: the Phase B0.3 brief (P0 unknown identifiers, P1 legacy states, P1 all surfaces, P1 tests, P2 regression, deliverables, restrictions).
Implementation report: `audit-work/RUCHI_PHASE_B0_3_IMPLEMENTATION_REPORT.md`

Verdict: **PASS with documented limitations.** Unknown identifiers now suppress every personalized recommendation and notification; no live Supabase integration was claimed.

---

## 1. P0 requirement-to-evidence matrix

| # | Requirement | Evidence | Verdict |
|---|---|---|---|
| 1 | Define authoritative supported set | `SUPPORTED_ALLERGEN_IDS` derived from `ALLERGENS` (10 ids); test asserts exact set. | PASS |
| 2 | Validate every stored identifier | `inspectAllergySelection` called by `evaluateRecipe`, `isRecipeAllergenSafe`, Profile, and `processUser`. | PASS |
| 3 | Never silently discard unknown ids | `inspection.unknown` preserves raw values; fetch returns them; `preferences.unknownIds` carries them; Profile displays them. | PASS |
| 4 | Preserve unknown ids in storage/display | No write/rewrite path; Profile shows removable `dairy ✕`; browser storage remained `["dairy","milk"]` until user removed one. | PASS |
| 5 | Mark set unrecognized | `status: "unrecognized"`, policy kind `unrecognized_preferences`, notification state `unrecognized`. | PASS |
| 6 | Suppress recommendations/notifications | Policy excludes all; engine/search/taxonomy return empty; `generateOpportunities` returns `[]`. | PASS |
| 7 | Require explicit review before restoring | Profile warning + removal; no automatic conversion; recommendations resume only after unknown removed (browser verified). | PASS |
| 8 | No automatic conversion unless exact alias | No alias table; comment documents; tests assert `"dairy"`, `"gluten"`, `"groundnut"`, `"nuts"` stay unknown. | PASS |
| 9 | Tests for misspellings/old/case/unknown/mixed/malformed | `allergy-preferences.test.ts` covers all six categories. | PASS |

### P0 test mapping

| Required case | Test |
|---|---|
| Misspellings | `marks misspellings, old ids, case differences and unknown values unrecognized` (`peanuts`, `tree-nuts`, `soy_sauce`) |
| Old identifiers | same (`dairy`, `gluten`, `groundnut`, `nuts`) |
| Case differences | same (`Milk`, `MILK`) |
| Unknown values | same (`unknown-allergen`, `""`) |
| Mixed known/unknown | `preserves mixed known and unknown values instead of discarding` |
| Malformed arrays | `treats malformed arrays as unrecognized` |
| No alias conversion | `does not auto-convert any alias` |

---

## 2. P1 — preference states

| State | Detection | Behaviour | Test |
|---|---|---|---|
| Explicitly confirmed empty | `extras.allergies: []` | `ok, []`; normal policy | `keeps an explicit empty array as a successful empty selection` |
| Valid non-empty | canonical strings | `ok, values`; policy applied | `returns ok with one allergy`, `…multiple allergies` |
| Legacy profile, no allergy field | extras/allergies absent | `legacy`; notifications suppressed | `marks a missing allergy field as legacy…`, `…missing extras object as legacy` |
| Malformed field | non-array/non-string/non-object | `unavailable: malformed`; suppressed | `rejects malformed allergy data…`, diet equivalent |
| Unknown ids | string array with non-canonical ids | `ok` read → `preferences: unrecognized`; suppressed | `retrieves unknown allergen identifiers without discarding them`, `suppresses delivery for unknown allergy identifiers` |
| Retrieval failure | missing profile/DB/network | `unavailable`; suppressed | missing-profile, DB-error, network tests |

Legacy missing field is **not** treated as an explicit empty list. No migration was introduced; stored data is not modified.

---

## 3. P1 — all recommendation surfaces

| Surface | Test / evidence | Verdict |
|---|---|---|
| Home | `Home/Discover policy pool is empty`; browser Home showed no cards + review note | PASS |
| Discover | `Discover categories are empty`; browser 0 dishes, no crash | PASS |
| Search | `search returns nothing, including an empty query` | PASS |
| Ingredient-based recommendations | `engine recommend/near/choose return nothing` | PASS |
| Meal recommendations | same engine tests; Kitchen uses `recommend` | PASS |
| Notifications | `processUser`/`generateOpportunities` suppression tests | PASS |
| Direct recipe access | `explains the direct-open banner`; `unsafeRecipeReason` returns review reason; cook guard from B0.1 | PASS |
| Other entry points | `filterRecipes`, `filterForUser`, `discoverCategories`, engine helpers covered | PASS |

No recommendation or notification leaks with unknown ids. Removal of the unknown value restores normal behaviour (`still works normally once the unknown id is removed`).

---

## 4. P2 — regression

| Check | Result |
|---|---|
| Typecheck | exit 0 |
| Focused allergy/preference suites | 3 files, 98 passed |
| Notification tests | 8 files, 165 passed |
| Complete suite | **92 files passed, 1 skipped; 1364 passed, 1 skipped (1365)** |
| ESLint (changed files) | exit 0, 0 problems |
| Production build | exit 0, "Compiled successfully" |
| `git diff --check` | exit 0 |

Skipped: `src/lib/ai/__tests__/live-inference.smoke.test.ts` (1 test, environment-gated). Not counted as passing.

---

## 5. Restrictions

| Restriction | Status |
|---|---|
| Preserve pre-existing uncommitted changes | Compliant — targeted edits only; no reset/stash/clean/revert |
| No DB migrations | Compliant |
| No auth/cloud-persistence changes | Compliant — reads only; no write path changed |
| No dependency installs | Compliant |
| No Docker | Compliant |
| No commit/push/deploy | Compliant |
| No B1 work | Compliant |

---

## 6. Remaining limitations

1. No alias conversion; users with old ids must reselect manually (deliberate friction).
2. Server-only legacy rows suppress notifications but are not surfaced by an in-app prompt.
3. Local `allergies: []` has no explicit "confirmed" marker; only the server path distinguishes legacy.
4. Unknown server ids are preserved for suppression but displayed only if also present locally.
5. `assessRecipeAllergens` remains an ingredient-level helper; gates use `evaluateRecipe`/`isRecipeAllergenSafe`.
6. Generic oil, composite/cross-contact uncertainty, vegan support and allergen badges remain as in B0.1.
7. Live Supabase/route integration unverified.

None of these allows a recommendation or notification to be produced from an unrecognized allergy preference set.

---

## 7. Exit criteria

- [x] Authoritative set defined.
- [x] Unknown ids preserved and marked unrecognized.
- [x] All recommendation surfaces and notifications fail closed.
- [x] Explicit review/correction experience (Profile warning + removable chips).
- [x] No automatic aliasing; no stored preference rewrite.
- [x] All preference states distinguished and tested.
- [x] Focused, notification, full suite, typecheck, lint, build and diff checks pass.
- [x] Skipped test disclosed separately.
- [x] Both deliverables written.
- [x] B1 not started.

**Closure decision:** Phase B0.3 is complete locally and ready for review. No commit, migration, deployment or phase transition was performed.
