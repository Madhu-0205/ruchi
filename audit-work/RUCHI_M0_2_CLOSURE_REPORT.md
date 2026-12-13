# RUCHI M0.2 — Closure Report

**Phase:** M0.2 — nutrition trust & allergy policy hardening
**Findings addressed:** F-01, F-02, F-03, F-05, F-06 (from M0.1)
**Branch:** `main` · **HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1` (unchanged)
**Date:** 2026-11-28
**Documents:** this report · `RUCHI_M0_2_IMPLEMENTATION_REPORT.md` ·
`RUCHI_M0_2_REGRESSION_TEST_REPORT.md`

---

## 1. Finding-by-finding disposition

| ID | Severity (M0.1) | Status | Evidence |
|---|---|---|---|
| **F-01** | High (latent) | **RESOLVED** | `allergyPreferenceState` returns `needs_review` for a missing/null/malformed marker; `UserPreferences.allergyStatus` is required; `loadProfile` and `discoverOpportunity` no longer rely on the deleted fallback; the test that locked the old behaviour now asserts the opposite |
| **F-02** | High | **RESOLVED** | `featuredMealClaims` feeds **both** hero call sites; partial dishes render `~27g protein · from ₹26` plus one qualifier line; complete dishes are unchanged; unavailable nutrients still render `—` |
| **F-03** | High | **RESOLVED on every client surface** (see §3) | `defensibleSavings` requires `costComplete`; MealDetail renders the saving only from a complete cost and says "at least ₹X"; completion screen states no saving is claimed when the cost is partial; `weeklyProgress.saved` and `ProfileScreen` withhold legacy/partial rows; the analytics `saved` property is omitted rather than faked |
| **F-05** | Medium | **RESOLVED** | The resolver now classifies each unresolved line (`density`, `capacity`, `piece_mass`, `conversion`, `composition`, `unknown_ingredient`); one shared sentence names the real cause on cards, the recipe page and the completion screen; the "piece weight" blame is gone |
| **F-06** | Medium | **RESOLVED for the client store** (see §3) | `MealHistoryEntry` carries optional `nutritionComplete` / `costComplete`; the completion writer sets them; the envelope preserves and never invents them; absent means unknown, and unknown claims nothing |

Not touched (unchanged from M0.1, all outside M0.2's authorised scope): F-04 (Telugu alias
coverage), F-07 (`check-now` route test), F-08 (stale authored `nutritionPerServing`, unused),
F-11 (`discoverCategories` naming). F-09 and F-10 remain informational.

---

## 2. Acceptance gate

| # | Condition | Result |
|---|---|---|
| 1 | Missing allergy status cannot silently become confirmed | **MET** — primitive, type and every inspected caller; two tests assert it |
| 2 | Existing valid allergy preferences continue working | **MET** — confirmed_none / confirmed_selection behaviour and selections preserved; covered by F-01 tests |
| 3 | Featured hero communicates partial nutrition and cost | **MET in code and builders; not visually viewed** (browser unavailable, §4) |
| 4 | Incomplete cost cannot produce a misleading complete savings claim | **MET on every client surface; NOT met for the server-derived aggregate** (§3) |
| 5 | Partial-data explanations reflect actual unresolved reasons | **MET** — classification comes from the resolver, never from parsing prose |
| 6 | Persisted cooked totals cannot be mistaken for complete | **MET for the client store; NOT yet for the server table** (§3) |
| 7 | All required tests pass | **MET** — tsc 0, 1,471 passed / 1 skipped, lint 0, build 0 |
| 8 | No fabricated measurement, nutrition or price data introduced | **MET** — no density, mass, price or nutrient value added; 1 complete / 162 partial is unchanged |
| 9 | Existing M0 functionality remains intact | **MET** — full suite green, including the 37-test M0 safety suite and the routing/search/persistence suites |

**Two conditions are met for the client and open for the server.** M0.2 therefore does not
declare itself closed; it is ready for an independent closure review that can rule on §3.

---

## 3. The one substantive remainder

The **client** no longer claims a saving it cannot defend. The **server** still can:

- `supabase/migrations/0003_cooking_stats.sql` derives `savings_inr` in SQL from `cost_inr` and
  `delivery_compare_inr`, with no completeness input;
- the completion RPC writes the same partial `cost_inr` the client computes;
- `HomeScreen` prints `cloudStats.totalSaved` through `keptInPocket`.

So a signed-in user can still be shown an aggregate "kept in your pocket" figure that includes
partial costs. Fixing it needs a column (`cost_complete boolean not null default false`), a
customer write path and a view change — a schema change and migration, which M0.2 was explicitly
forbidden to perform. **Proposed, not executed.** Until then the aggregate is the only
money claim in the product that is not completeness-gated, and it is the item a closure reviewer
should weigh.

Secondary note: local rows written before the marker existed are unknown, so they no longer
contribute to `weeklyProgress.saved` or the per-meal "saved" line. Meal counts, protein and
streaks are unaffected. This is the fail-closed direction — no stored value is relabelled, and no
historical total is re-interpreted as complete.

---

## 4. Verification actually performed

| Check | Exit | Result |
|---|---|---|
| `npx tsc --noEmit` | 0 | clean |
| `npx vitest run` | 0 | 95 files passed, 1 skipped (96) · 1,471 tests passed, 1 skipped (1,472) |
| `npx next lint` | 0 | no warnings or errors |
| `npx next build` | 0 | production build succeeded |

**Browser verification: NOT PERFORMED — unavailable in this environment.** A dev server was
started on `http://127.0.0.1:3111` and answered `200` to a direct HTTP probe, but the preview
browser returned `chrome-error://chromewebdata/` for both `127.0.0.1:3111` and
`localhost:3111`, i.e. that browser cannot reach this machine's loopback. The server was
subsequently stopped (verified: no response on the port). Consequently **no rendered UI was
inspected**: the hero wording, the meal-detail delivery-math card, the completion screen and the
review-state copy are verified through the pure builders and by typechecking their consumers,
not by eye. A human pass at those four surfaces is the outstanding visual check.

**Not claimed:** any Supabase query, notification delivery, push, cron or end-to-end run; any
screenshot; any signed-in session behaviour.

---

## 5. Data limitations (unchanged, deliberate)

- 1 complete / 162 partial recipes of 163. This is a missing-evidence gap, not a code defect, and
  raising it would require sourced densities and household capacities.
- Dosakaya remains `dataStatus: "unavailable"` with placeholder zeros, excluded from nutrition and
  cost with a reason. No value was invented for it.
- Authored `nutritionPerServing` values are still stale and still unused by any surface.
- Telugu identity coverage is still thin; unknown input still fails safe.

---

## 6. Files and repository state

- **21 production files** touched, 1 new (`src/lib/food/partial-data.ts`).
- **10 test files** touched, 1 new (`src/lib/food/__tests__/m0-2-trust.test.ts`, 24 tests).
- Branch `main`, HEAD `9bb67bd0226d3d258589e26681e07a724ae04eb1` — **identical to the baseline**
  recorded before any edit.
- `git status --short`: **326 → 328** entries. The delta is exactly the two new files. No file was
  deleted, reverted, renamed, staged, committed, pushed, reset, cleaned, stashed or checked out.
- **Nothing was overwritten.** All M0, M0.1, Phase A and earlier audit documents are intact and
  unmodified; this phase added three documents alongside them.
- No database schema change, no migration, no dependency install, no change to auth, notification
  sync (B0.8), environment configuration or the measurement engine's conversion behaviour.

---

## 7. Verdict

**M0.2 addresses all five findings it was scoped for, and meets 7 of the 9 acceptance conditions
in full.**

The two remaining conditions are met on every client surface and in the local store, but not in
the server-side savings aggregate, which needs a schema change this phase was not authorised to
make. That is a known, bounded, specified remainder — not an unknown risk.

**Ready for independent closure review: yes.** The reviewer should decide whether the
server-aggregate remainder blocks closure of M0.1's F-03/F-06, or is carried as an explicit M0.3
schema task. No M1 work was started.
