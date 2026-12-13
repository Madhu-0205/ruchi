# RUCHI M0.3 — Implementation Report

**Phase:** M0.3 — server-side savings integrity (implementation)
**Remediates:** M0.2.1 **R-01** (High), **R-02** (Medium), **R-10** (Medium)
**Branch:** `main` · **HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1` (unchanged)
**`git status --short`:** 339 at start → **343** at the end (4 new files)
**Date:** 2026-11-28
**Database changes executed:** **none on any remote or production system.** One throwaway
local Postgres database, created and dropped by `verify-0008.sh`, was used for verification.

Companion documents: `RUCHI_M0_3_SQL_AND_MIGRATION_VERIFICATION.md`,
`RUCHI_M0_3_REGRESSION_TEST_REPORT.md`, `RUCHI_M0_3_CLOSURE_REPORT.md`.
The four design documents from the previous phase are untouched:
`RUCHI_M0_3_SERVER_SAVINGS_ARCHITECTURE.md`, `RUCHI_M0_3_MIGRATION_PROPOSAL.md`,
`RUCHI_M0_3_TEST_AND_ROLLBACK_PLAN.md`, `RUCHI_M0_3_READINESS_REPORT.md`.

---

## 1. The contract that was implemented

```
cost_complete boolean        -- NULLABLE, NO DEFAULT, on both writers
  true  → every recipe line contributed to cost_inr                      → the only value
                                                                           that may be aggregated
                                                                           as a saving
  false → at least one line had no price; cost_inr is a floor            → never aggregated
  NULL  → unknown: written before the column existed, or by a client
          that did not state it                                          → never aggregated
```

Three states, one column, no invented values, and no default — so an omission produces `NULL`
by the column's shape rather than by every writer's discipline. `true` means *complete under
RUCHI's own cost-calculation contract*; it is never described as independently audited or
externally verified financial data.

**What the boolean is not derived from.** Nothing in the migration or the client infers
completeness from a non-zero cost, a recipe id, a date, the current catalog, a previously
calculated saving, or a client version. The only producer is the measurement engine's own
`computeCostBreakdown(...).complete` flag (`CookingMode.tsx:291`, `:307`), which is exactly the
value M0.2 already persists in local history as `MealHistoryEntry.costComplete`.

---

## 2. Files created (4)

| File | Size | Purpose |
|---|---|---|
| `supabase/migrations/0008_cost_completeness.sql` | new | Adds the nullable markers, replaces the RPC transactionally, replaces the aggregate view |
| `supabase/tests/verify-0008.sh` | new | 59-assertion local verification of the migration, both writers, the aggregate, compatibility and rollback |
| `src/lib/engine/savings-display.ts` | new | The pure selector that decides whether a rupee amount may be claimed |
| `src/lib/engine/__tests__/savings-display.test.ts` | new | 8 tests for that selector |

`0008` is the correct next migration number: `supabase/migrations/` held `0001`–`0007` and the
sequence is dense with no gaps.

## 3. Files modified (5)

| File | Change |
|---|---|
| `src/lib/auth/supabase-data.ts` | Writer B states completeness; `mapMealRow` restores it; `CookingStatsRow` gains two optional fields; Writer A sends the new parameter; `fetchCookingStats` maps the new columns as optional |
| `src/lib/store/index.ts:1167` | passes the engine's own flag to Writer A (`costComplete: full.costComplete`) |
| `src/components/screens/HomeScreen.tsx:42, 472, 551-556, 630` | savings claim and money cell gated on the verified selector |
| `src/components/screens/ProfileScreen.tsx:12, 143, 417` | all-time saved figure gated on the verified selector |
| `src/lib/auth/__tests__/supabase-data.test.ts` | +12 tests in four new `describe` blocks |

No other file was created, edited or deleted. No dependency, configuration, environment or auth
file was touched.

---

## 4. Migration contents, summarised

`supabase/migrations/0008_cost_completeness.sql`, in order:

1. `alter table public.cooking_completions add column if not exists cost_complete boolean;`
2. `alter table public.completed_meals add column if not exists cost_complete boolean;`
3. `comment on column` for both — the three-state contract is stated on the schema itself.
4. `drop function if exists public.record_cooking_completion(…10 args);`
   `drop function if exists public.record_cooking_completion(…11 args);`
   — both known signatures, so a re-apply is idempotent and exactly one function can exist.
5. `create function public.record_cooking_completion(…, p_cost_complete boolean default null)`
   — `security definer`, `set search_path = public`, `auth.uid()` gate, session-id derivation,
   `on conflict (session_id) do nothing`, the `is not true` check on `RETURNING`, and the streak
   advance are all byte-identical to 0003.
6. `grant execute … to authenticated`, `revoke execute … from anon`, `… from public` — privileges
   died with the dropped function and must be re-issued.
7. `create or replace view public.cooking_stats` — same CTEs and same dedupe as 0007, with
   `cost_complete` carried through and two columns appended.
8. `alter view public.cooking_stats set (security_invoker = true);` plus a re-asserted
   `grant select … to authenticated` / `revoke all … from anon`.

**No `UPDATE`, no `DELETE`, no default, no backfill, no data rewrite of any kind.** Adding a
nullable column leaves every existing row `NULL`, so history becomes unknown by construction.

### 4.1 Transactionality

The database has no explicit `begin`/`commit`, matching the repository's convention for
`0001`–`0007`, and avoiding the hazard of a nested `BEGIN` inside a runner that already wraps
each migration. Atomicity is a property of how it is applied: `supabase db push` sends each
migration file as one batch, and `verify-0008.sh` applies it with `psql -1` for exactly that
reason. The migration header states the requirement, and the test proves the file applies and
re-applies cleanly as one transaction.

---

## 5. Writer A — `record_cooking_completion`

**SQL side (migration 0008).** One parameter, one inserted column; every other statement is the
0003 body verbatim.

```sql
p_cost_complete boolean default null    -- NULL = unknown, false = floor, true = complete
...
insert into public.cooking_completions (..., cost_inr, delivery_compare_inr, cost_complete)
values (..., p_cost_inr, p_delivery_compare_inr, p_cost_complete)
```

- Written **verbatim** — no `coalesce`. Coalescing to `false` would relabel a legacy client's
  unknown write as "known partial" and destroy the distinction the contract exists for.
- `DEFAULT null` is what keeps older deployed clients recording cooks: their ten-argument call
  resolves to this function, completeness becomes `NULL`, and the save is *unverified* rather
  than the write failing.
- Dropping before creating is mandatory: `CREATE OR REPLACE FUNCTION` cannot add a parameter, and
  two signatures would make a ten-argument call ambiguous — every completion write would fail.
  Verified: `pg_proc` count for the name is exactly **1** after the migration.

**Client side** (`supabase-data.ts`):

```ts
costComplete?: boolean;                       // input: omit when unknown
...
...(typeof input.costComplete === "boolean" ? { p_cost_complete: input.costComplete } : {}),
```

The key is present only when the engine actually knows the answer. An absent key lets the SQL
default apply, so an unknown submission stays unknown.

**Caller** (`store/index.ts:1167`) passes `costComplete: full.costComplete` — the value
`CookingMode.finishCook` already persisted into the local history entry.

> **Correction to the design proposal.** The proposal's §5 said to pass
> `costComplete: full.costComplete === true`. That converts `undefined` (unknown) into `false`
> (known partial) and loses a state the approved contract requires. The implemented form passes
> the tri-state through unchanged. Behaviour for the only production caller is identical
> (`CookingMode` always sets a boolean); the difference matters only for a caller that cannot
> state completeness.

---

## 6. Writer B — the direct `completed_meals` insert

```ts
const rows = entries.map((e) => ({
  ...,
  cost_inr: Math.round(e.cost),
  savings_inr: Math.round(Math.max(0, e.deliveryCompareCost - e.cost)),   // unchanged
  ...(typeof e.costComplete === "boolean" ? { cost_complete: e.costComplete } : {}),
}));
```

- A known completeness is persisted exactly; an unknown one omits the key, so the column stays
  `NULL`. It can never become `true` by accident, and it is never coerced to `false`.
- **Stored `savings_inr` is untouched.** Two load-bearing reasons: `mapMealRow` reconstructs
  `deliveryCompareCost = cost_inr + savings_inr`, so zeroing a partial row would destroy the
  delivery basis for it (a pre-existing defect that this phase must not worsen, D-05); and the
  value is the row's own estimate, which a later labelled-historical surface may legitimately
  want. The claim is removed at the aggregate, where it was made.

**Read-back** (`mapMealRow`):

```ts
...(typeof r.cost_complete === "boolean" ? { costComplete: r.cost_complete } : {}),
```

A restored row that carries the marker knows its own completeness — this closes M0.2.1 **R-02**
on the client. A row without one simply has no property, which every consumer already treats as
unknown. `fetchCompletedMeals` and `fetchRecentCookedMeals` both go through this mapper, so both
readers behave identically.

### 6.1 Every writer and reader of `completed_meals`

| Site | Behaviour |
|---|---|
| `insertCompletedMeals` | the only writer; now states completeness or omits it |
| `fetchCompletedMeals` | reads both stores through `mapMealRow`; restores the marker |
| `fetchRecentCookedMeals` | reads `cooking_completions`; restores the marker |
| `notifications/pipeline.ts:141-160` | reads `savings_inr` **only** to reconstruct `deliveryCompareCost`; makes no savings claim |
| `cooking_stats` view | the only aggregator; gates on `is true` |

---

## 7. Aggregate behaviour

`total_saved` keeps its name and tightens its meaning — deliberately, because a parallel
`total_saved_verified` would leave every already-deployed client showing the inflated figure,
which is the defect itself.

```sql
total_saved =
  coalesce(sum(case when r.cost_complete is true
                    then greatest(0, r.savings_inr) else 0 end), 0)::int
```

| Row state | `total_saved` | `unverified_saved` | `verified_meals` |
|---|---|---|---|
| `true` | counted | — | counted |
| `false` | excluded | counted | — |
| `NULL` | excluded | counted | — |
| negative or missing `savings_inr` | `greatest(0, …)` → 0 | 0 | still counted as a verified meal |

`greatest(0, …)` disposes of a missing or negative stored estimate without corrupting the total.

Column shape (ordinals 1–6 unchanged, two appended):

```
1 user_id uuid · 2 meals_cooked integer · 3 total_saved integer
4 last_completed_at timestamptz · 5 longest_streak integer · 6 current_streak integer
7 unverified_saved integer · 8 verified_meals integer
```

`meals_cooked`, `last_completed_at`, `longest_streak`, `current_streak` and the 0007 dedupe are
computed from unchanged CTEs, and are asserted numerically identical to the 0007 view for the
same seeded data. `security_invoker = true` is re-asserted after the replace — without it the
view would run as its owner and bypass RLS on both source tables.

**No dependent object exists.** Nothing in `0001`–`0007` selects from `cooking_stats`; it is a
terminal read surface. RLS policies and table grants on both base tables are unchanged
(verified: 4 policies, 18 grants, before and after).

---

## 8. Historical treatment

| Concern | Treatment |
|---|---|
| Existing rows | become `cost_complete = NULL` via `ADD COLUMN`; no `UPDATE` |
| Existing `savings_inr` / `cost_inr` / `completed_at` | untouched, byte-identical (asserted from a pre-migration snapshot) |
| Retroactive certification | none possible or attempted — no date cutoff, no `cost_inr = 0` test, no recipe list, no catalog inference, no client-version rule |
| Existing cooking history | fully available: `meals_cooked`, `last_completed_at`, streaks, `fetchCompletedMeals`, `fetchRecentCookedMeals` |
| Cooking counts and streaks | numerically identical before and after |
| Deletion or relabelling | none; `total_saved` falls for partial-heavy accounts because the *rule* changed, not the data |
| Where the old amount goes | `unverified_saved`, preserved as data only |

The expected transition is the honest one: immediately after the migration every row is `NULL`,
so `total_saved = 0` and `verified_meals = 0` for every account until new complete cooks arrive
from a client that states completeness.

---

## 9. Client compatibility (R-01/R-02 closure on the client)

### 9.1 Response mapping

```ts
verifiedMeals:   row.verified_meals   == null ? undefined : Number(row.verified_meals),
unverifiedSaved: row.unverified_saved == null ? undefined : Number(row.unverified_saved),
```

Deliberately **not** `?? 0`. A response from a server that predates `0008` has no
`verified_meals` key, and `?? 0` would turn "cannot verify" into "zero verified meals" — the
exact confusion §6 of the mission forbids. `CookingStatsRow`'s two new fields are optional, so
the eight existing `cloudStats` fixtures in the store tests keep compiling untouched.

### 9.2 The one display decision

`src/lib/engine/savings-display.ts` is the single place a money claim is decided:

```ts
type SavingsDisplay =
  | { kind: "none" }
  | { kind: "verified"; amount: number }
  | { kind: "unverifiedOnly"; amount: number };
```

| Input | Result | Rendered |
|---|---|---|
| no stats | `none` | nothing |
| `verifiedMeals` absent (older server) | `none` | nothing |
| `verifiedMeals = 0`, `unverifiedSaved > 0` | `unverifiedOnly` | nothing (owner-approved suppression) |
| `verifiedMeals = 0`, nothing unverified | `none` | nothing |
| `verifiedMeals > 0`, `totalSaved = 0` | `none` | nothing — never "₹0 kept in your pocket" |
| `verifiedMeals > 0`, `totalSaved > 0` | `verified(amount)` | the claim, unchanged copy |
| non-finite values | `none` / ignored | nothing |

### 9.3 Consumers

| Surface | Before | After |
|---|---|---|
| Home hero `keptInPocket` (`HomeScreen.tsx:551-556`) | `hasRealStats` only | `savings.kind === "verified"`; the "N meals down" suffix still renders independently, so meal copy is not lost |
| Home strip `estimated saved` (`:630`) | `cloudStats.totalSaved > 0` | `savings.kind === "verified"` |
| Profile all-time `est. ₹X saved` (`ProfileScreen.tsx:417`) | `cloudStats.totalSaved` | verified amount or `0`; the existing `> 0` guard then omits the cell |
| Profile week (`weeklyProgress`) | already gated | unchanged — `defensibleSavings(..., m.costComplete === true)` |
| Profile history card (`savedNow`) | already gated | unchanged — requires `h.costComplete === true`; now also benefits from the restored marker |
| CookingMode completion line | already gated | unchanged — `showSavings` from `defensibleSavings` |
| Notifications | no claim | no claim |

Meal counts and streaks keep working with both old and new response shapes: nothing in this
phase touched `mealsCooked`, `currentStreak`, `longestStreak` or `lastCompletedAt`.

**There is no fallback anywhere that revives the old unqualified `total_saved` meaning.** If
savings cannot be verified, the claim is suppressed rather than recomputed.

---

## 10. Corrections to the approved design (all discovered by testing it)

| # | Design said | Reality | Resolution |
|---|---|---|---|
| **C-1** | Rollback re-applies 0007's view body verbatim | `CREATE OR REPLACE VIEW` **cannot remove columns**, so an eight-column view cannot be replaced by a six-column body — the rollback statement fails | Rollback must `drop view public.cooking_stats` first, then apply the 0007 body, then re-issue its grants. Proven in `verify-0008.sh` §9. Recorded as **D-13** |
| **C-2** | Writer A input `costComplete: boolean`, caller passes `=== true` | that collapses unknown into known-partial | tri-state passed through; key omitted when unknown (§5) |
| **C-3** | `begin … commit` in the SQL | would nest inside a wrapping runner and produce a premature `COMMIT` | no explicit transaction block; atomicity enforced by the runner and proven with `psql -1` (§4.1) |

None of these changes the contract, the view semantics, or the approved decisions. C-1 is a real
operational correction that would have made the documented rollback fail.

---

## 11. Remaining risks

| ID | Risk | Severity | State |
|---|---|---|---|
| D-01 | `total_saved` changed meaning under the same name | Medium | Accepted by the owner; the change understates, never overstates |
| D-02 | Already-deployed clients will render a reduced or `₹0` figure until the client release ships | Medium | Accepted by the owner; bounded window; safe direction |
| D-03 | Old and new RPC coexisting → ambiguous call → all writes fail | High if mishandled | Mitigated: both signatures dropped, one function verified, ten-argument call tested |
| D-04 | PostgREST schema-cache staleness after DDL | Low | **Not verifiable locally**; `notify pgrst, 'reload schema'` is the remedy; both call shapes must be re-checked on staging |
| D-05 | `mapMealRow` reconstructs a wrong `deliveryCompareCost` for clamped rows | Low (pre-existing) | Not made worse; no stored value altered |
| D-07 | Users see no savings until new complete cooks accumulate | Medium (product) | Accepted; displayed as nothing rather than as ₹0 |
| D-09 | A future reader reads `savings_inr` directly, bypassing the gate | Low | Column comments state the contract; the generated-expression gate is still deferred |
| D-10 | The Neon replacement plan must carry the column and the gated view | Low | `NEON_DATA_MIGRATION_PLAN.md` must be updated in that phase |
| D-11 | `e2e-sim.mjs` applies only `0001→0004` and asserts pre-0007 arithmetic | Low | Pre-existing staleness; must not be cited as evidence about 0008 |
| D-12 | Rolling the schema back while a new client is deployed breaks that client's writes | Medium | Documented; client must be rolled back first |
| **D-13** | Rollback requires `DROP VIEW` first, losing the view's grants for the duration | Low | Documented and tested; grants re-issued in the rollback |
| D-14 | `unverified_saved` exists in the API and could be surfaced by a future screen | Medium | The display rule forbids it; no surface reads it today; documented on the client type |

---

## 12. What was not done, and is not claimed

- **No migration was applied to any database.** Not to staging, not to production, not to any
  remote Supabase project. `supabase/migrations/0008_cost_completeness.sql` exists as a file only.
- **No applied-schema verification.** `supabase db diff`, `supabase gen types` and any query
  against the real project were not run.
- **No PostgREST verification.** Argument resolution for ten vs eleven arguments, and the schema
  cache reload, were not exercised; only PostgreSQL name resolution was.
- **No rendered UI was inspected.** The dev-server preview has been unreachable in this
  environment since M0.2.1 (it returned `chrome-error://chromewebdata/`), and no browser was
  started in this phase. The display rule is verified as a pure function and as two render
  gates in source, **not** as pixels.
- **No production, staging or end-to-end behaviour is claimed.**

`RUCHI_M0_3_CLOSURE_REPORT.md` carries the per-criterion PASS / FAIL / NOT VERIFIED table, and
M0.3 is not closed until an independent review confirms it.
