# RUCHI M0.3 — Regression Test Report

**Phase:** M0.3 — server-side savings integrity (implementation)
**Head:** `9bb67bd0226d3d258589e26681e07a724ae04eb1`
**Date:** 2026-11-28

---

## 1. Results at a glance

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | **exit 0**, no output |
| Unit/integration suite | `npx vitest run` | **exit 0** — 96 passed / 1 skipped files (97), **1,491 passed / 1 skipped tests (1,492)** |
| Lint | `npx next lint` | **exit 0** — "✔ No ESLint warnings or errors" (plus Next's own `next lint` deprecation notice) |
| Production build | `npx next build` | **exit 0** — all routes compiled, middleware bundled |
| Migration verification | `bash supabase/tests/verify-0008.sh` | **exit 0** — 59 PASS / 0 FAIL |
| Prior migration harness | `bash supabase/tests/verify-0007.sh` | **exit 0** — ALL 0007 CHECKS PASSED (unaffected) |

**Suite delta:** previous green baseline (independently re-run in M0.2.1) was 95 passed files /
1,471 passed tests. This phase adds **1 test file and 20 tests** → 1,491. No test was deleted,
skipped, or weakened.

---

## 2. New tests

### 2.1 `src/lib/auth/__tests__/supabase-data.test.ts` — +12 tests, four new `describe` blocks

**Writer A — `record_cooking_completion` (3)**

| Test | Asserts |
|---|---|
| sends an explicit TRUE when the cost covered every line | `p_cost_complete === true` in the RPC payload |
| sends an explicit FALSE when the cost is a floor | `p_cost_complete === false` |
| omits the parameter entirely when completeness is unknown | `Object.keys(args)` does **not** contain `p_cost_complete`, so the SQL default (`NULL`) applies |

**Writer B — `completed_meals` insert (3)**

| Test | Asserts |
|---|---|
| persists TRUE and FALSE verbatim | the inserted row carries the boolean |
| omits the column when completeness is unknown | the payload has no `cost_complete` key, so the column stays `NULL` |
| leaves the stored estimate untouched | `savings_inr === 221` and `cost_inr === 82` even for a partial row — the gate removes a claim, it does not rewrite a value |

**Row mapping (4)**

| Test | Asserts |
|---|---|
| restores a marker the row actually carries | `costComplete === true`, and `deliveryCompareCost` reconstruction is unchanged (100 from 40 + 60) |
| keeps a FALSE marker false | `costComplete === false` — evidence, not a missing value |
| leaves an unmarked historical row unknown | `costComplete === undefined` |
| maps the recent-cooked reader through the same rule | `fetchRecentCookedMeals` also restores the marker |

**Aggregate response (2)**

| Test | Asserts |
|---|---|
| maps `verified_meals` and `unverified_saved` when sent | values mapped; `mealsCooked`, `currentStreak`, `longestStreak` unchanged by the money rule |
| leaves the new fields `undefined` when the response predates 0008 | defines "cannot verify", not "zero verified meals" |

### 2.2 `src/lib/engine/__tests__/savings-display.test.ts` — 8 tests

| Test | Asserts |
|---|---|
| claims nothing for an older response shape | `{totalSaved: 421}` → `none`; `verifiedMeals: null` → `none` |
| claims nothing when there are no stats | `null` / `undefined` → `none` |
| separates unverified historical savings from a claim | `verifiedMeals: 0, unverifiedSaved: 421` → `unverifiedOnly(421)` |
| claims nothing for a brand-new account | `verifiedMeals: 0` with no unverified amount → `none` |
| never renders a verified zero as a saving | `verifiedMeals: 3, totalSaved: 0` → `none` |
| claims the verified amount when verified rows carry value | → `verified(421)`, and not 421 + 900 |
| never lets an unverified amount leak into the claim | `verified(120)`, explicitly not 5,120 |
| ignores non-finite values | `NaN` totals and `NaN` counts → `none`; a `NaN` unverified amount does not break a valid claim |

---

## 3. Existing tests: unchanged, none weakened

No existing test was edited. Two pre-existing tests are worth noting because they now also pin
the compatibility contract:

- `supabase-data.test.ts:466` `expect(r.data.totalSaved).toBe(862)` — its fixture has no
  `verified_meals` key, so it still passes *and* documents that a pre-0008 row keeps mapping
  `totalSaved` as before (the selector, not the mapper, is responsible for suppressing it).
- `real-data.test.ts:142` `keptInPocket(2845)` still contains "kept in your pocket" — the copy
  itself is unchanged; only the gate that reaches it changed.

All eight `cloudStats` literals in the store tests still compile, because
`CookingStatsRow.verifiedMeals` / `unverifiedSaved` are **optional**. That was a deliberate
constraint: these fixtures describe server plumbing (fetch/clear/scope), not the display rule, so
forcing them to state completeness would have changed their meaning rather than their coverage.

## 4. Store and integration suites

Unchanged and green. Relevant to this change:

- `src/lib/store/__tests__/cooking-stats.test.ts` — `cloudStats` is server-only and cleared on
  sign-out; still passes.
- `src/lib/store/__tests__/sync.test.ts`, `real-data.test.ts` — the mirror/sync paths still pass;
  the extra `cost_complete` key is additive to the insert payload.
- `src/lib/__tests__/real-data.test.ts:223` — a completion refresh through the mocked RPC still
  yields `cloudStats.mealsCooked === 1`.

## 5. What these tests do and do not establish

**Established**

- Both writers transmit the three-state value correctly, and neither can produce `true` from an
  omitted value.
- `fetchCookingStats` cannot turn a missing contract into a zero.
- The display selector refuses a claim in every state except verified-with-a-positive-total.
- The SQL migration produces the verified-only aggregate, preserves history byte-for-byte, keeps
  counts and streaks identical, resolves old and new call shapes with one function signature, and
  is reversible.

**Not established (and not claimed)**

| Gap | Why |
|---|---|
| Rendered Home / Profile output | no browser was run in this phase, and the dev-server preview has been unreachable since M0.2.1 (`chrome-error://chromewebdata/`). The rule is verified as a pure function plus two source-level render gates — **not** as pixels |
| React component behaviour | the repository has no DOM test harness (no React Testing Library, no jsdom component tests); adding one would be a new dependency |
| PostgREST argument resolution and schema-cache reload | needs a Supabase instance (D-04) |
| Live database behaviour | no remote access is authorized in this phase |
| `e2e-sim.mjs` | it applies only `0001→0004` and asserts pre-0007 arithmetic; it must not be cited as evidence about 0008 (D-11) |

## 6. Determinism and repeatability

`verify-0008.sh` is self-contained: fresh database per run, fixed UUIDs and dates, every expected
value arithmetic, `trap cleanup EXIT` drops the database, and the exit code is non-zero on any
failed assertion. It was run three times during this phase: the first run exposed the rollback
defect (C-1) with 4 failures, the fix turned those into passes, and the final two runs produced
59/59 with exit 0.
