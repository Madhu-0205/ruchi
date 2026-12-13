# RUCHI M0.3 — Server-Side Savings Architecture

**Phase:** M0.3 — server-side savings integrity (design only)
**Defect under remediation:** M0.2.1 findings **R-01** (High), **R-02** (Medium), **R-10** (Medium)
**Branch:** `main` · **HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1`
**`git status --short` at start:** 335 entries · nothing staged
**Date:** 2026-11-28
**Database changes executed:** **none**

Every statement below was re-derived from the current worktree. M0.2.1's line references were
treated as leads, not facts; several have shifted and are corrected here.

---

## 1. The server-side data flow, reconstructed

### 1.1 Schema inventory (as it actually is)

`supabase/migrations/` contains seven migrations and **no** ingredient, recipe or price table:

```
0001_ruchi_init.sql            profiles, completed_meals, cooking_streaks, record_completed_meal_day
0002_beta_feedback.sql
0003_cooking_stats.sql         cooking_completions, cooking_stats view, record_cooking_completion
0004_notification_prefs.sql
0005_notification_send_log.sql
0006_notification_ledger.sql
0007_cooking_stats_dedupe.sql  replaces the cooking_stats view (dedupe)
```

There is **no generated types file** in the repository (`find` for `database.types.ts` returns
nothing); the Supabase client is untyped (`Record<string, unknown>` + hand-written interfaces).
Two consequences run through this design: the server cannot recompute a cost (§3.2), and
"generated type updates" means hand-edited TypeScript interfaces (§8.8).

### 1.2 Writer A — the session log (`record_cooking_completion`)

| Stage | Evidence |
|---|---|
| Cost computed on the device | `src/components/screens/CookingMode.tsx:289-291` → `computeCostBreakdown(...).total`; `nutrition.ts:472-507` excludes every unresolved line and returns `complete: unresolved.length === 0` |
| Completeness known at that moment | `CookingMode.tsx:306-307` writes `costComplete: costTotals.complete` into the **local** history entry only |
| Caller | `src/lib/store/index.ts:1148-1158` (`void recordCookingCompletion({...})`, fire-and-forget) |
| Transport | `src/lib/auth/supabase-data.ts:298-328` — `supabase.rpc("record_cooking_completion", { p_session_token, p_recipe_id, p_recipe_name, p_completed_at, p_local_date, p_servings, p_protein_g, p_calories, p_cost_inr, p_delivery_compare_inr })` — **10 named arguments, no completeness** |
| RPC contract | `0003_cooking_stats.sql` — `record_cooking_completion(p_session_token text, p_recipe_id text, p_recipe_name text, p_completed_at timestamptz, p_local_date date, p_servings int, p_protein_g int, p_calories int, p_cost_inr int, p_delivery_compare_inr int)` returns `'recorded' \| 'duplicate'` |
| Persistence | inserts into `public.cooking_completions` (10 columns + `savings_inr` + `id` + `created_at`), `on conflict (session_id) do nothing` |
| Savings | `savings_inr int generated always as (greatest(0, delivery_compare_inr - cost_inr)) stored` (`0003:48`) |
| Constraints | `unique (session_id)`; `check (session_id = 's_' \|\| user_id::text \|\| ':' \|\| session_token)`; ranges on servings/protein/calories/cost/delivery |
| Side effect | same transaction advances `cooking_streaks` (unchanged by this design) |

**Reading:** the saving is *already* fully server-derived — the client never sends one — but the
only input that could make the derivation defensible (whether `cost_inr` covered every
ingredient) is never transmitted. The server faithfully subtracts a floor from a full price.

### 1.3 Writer B — the legacy mirror (`insertCompletedMeals`)

| Stage | Evidence |
|---|---|
| Caller | `src/lib/store/index.ts:437-453` (`syncMeals` → `insertCompletedMeals(missingRemotely)`) |
| Transport | `src/lib/auth/supabase-data.ts:178-199` — a direct PostgREST **table insert** into `completed_meals` |
| Row shape | `user_id, recipe_id, recipe_name, completed_at, local_date, servings, protein_g, calories, cost_inr, savings_inr` |
| Savings | `savings_inr: Math.round(Math.max(0, e.deliveryCompareCost - e.cost))` (`:195`) — computed **in TypeScript, on the client, with no completeness gate** |
| Table | `0001_ruchi_init.sql` — `savings_inr int not null default 0, -- vs delivery compare price, app-computed` |
| Grants / policy | `select, insert` to `authenticated`; RLS `auth.uid() = user_id`; **append-only** (no update/delete policy or grant) |

**Reading:** this path is strictly worse than Writer A. The number is not even derived by the
database; it is a client-computed integer inserted verbatim, and `e.costComplete` is available
right there in the same object and is ignored.

### 1.4 Aggregation (`cooking_stats`)

`0007_cooking_stats_dedupe.sql:38-100` (current definition):

```
completions = select ... savings_inr from cooking_completions
legacy      = distinct on (user_id, recipe_id, local_date) ... from completed_meals
rec         = completions ∪ legacy-minus-mirrored-dish-days
dated/islands/spans  → streak derivation
per_user    = count(*) as meals_cooked,
              coalesce(sum(r.savings_inr), 0)::int as total_saved,
              max(completed_at) as last_completed_at,
              longest_streak, current_streak
select * from per_user
alter view public.cooking_stats set (security_invoker = true)
```

Six columns in fixed ordinals, asserted by `supabase/tests/verify-0007.sh:83`
(`EXPECTED_SHAPE`). `coalesce(...,0)` means "no rows" and "no savings" are indistinguishable
in the response — which is exactly the confusion §6 of the mission forbids.

### 1.5 Response mapping

`src/lib/auth/supabase-data.ts:331-353` — `select("*").eq("user_id", …).maybeSingle()`, then:

```ts
{ mealsCooked: Number(row.meals_cooked ?? 0),
  totalSaved:  Number(row.total_saved  ?? 0),
  lastCompletedAt, currentStreak, longestStreak }
```

`?? 0` converts an absent column into a confident zero. `CookingStatsRow`
(`supabase-data.ts:283-289`) is the store's `cloudStats` type
(`src/lib/store/index.ts:118, 165`).

### 1.6 Display

| Surface | Code | Rendered |
|---|---|---|
| Home hero | `HomeScreen.tsx:467` `hasRealStats = !!cloudStats && cloudStats.mealsCooked > 0`; `:546-551` `keptInPocket(cloudStats.totalSaved)` | **"₹1,840 kept in your pocket."** (`personality.ts:96-98`) — no qualifier |
| Home strip | `HomeScreen.tsx:623-631` | `₹1,840` under the label `estimated saved`, footnote "Counted from meals you actually finished, synced from your account." |
| Profile all-time | `ProfileScreen.tsx:411` → `CookingStatsCard` `:1229-1234` | `est. ₹1,840 saved` |
| Profile week | `store/index.ts:1842` `defensibleSavings(..., m.costComplete === true)` | already gated (client) |

**No notification path makes a savings claim.** `src/lib/notifications/pipeline.ts:141-153,160`
carries `savings_inr` only to reconstruct `deliveryCompareCost`; `opportunities.ts` never calls
`defensibleSavings` and has no savings copy. The aggregate display is the only unguarded claim.

### 1.7 The two failure modes, stated precisely

1. **Overstatement.** For a partial recipe, `cost_inr` excludes unmeasured ingredients, so
   `delivery − cost_inr` exceeds `delivery − true cost`. 162 of 163 recipes are partial, so this
   is the normal case.
2. **Undifferentiated history.** Nothing distinguishes a row whose cost was complete from one
   whose cost was a floor, and both are summed into one integer.

### 1.8 Secondary integrity observation (not in scope, must not be made worse)

`mapMealRow` (`supabase-data.ts:202-215`) reconstructs
`deliveryCompareCost = cost_inr + savings_inr`. Because `savings_inr` is clamped at 0 when
delivery < cost, the reconstructed basis is **wrong** for those rows. This is pre-existing. It is
recorded here because one obvious-looking fix for the savings defect — writing
`savings_inr = 0` on partial rows — would silently destroy the delivery basis for every partial
row and make this worse. **The design therefore does not alter any stored `savings_inr`.**

---

## 2. The completeness contract

### 2.1 Rejected first option

`cost_complete boolean not null default false` — the shape suggested in the mission — was
**rejected** after inspecting the requirement it cannot meet: §2 requires the contract to
distinguish *complete*, *partial* and *unknown historical*. A `NOT NULL` boolean collapses
"known partial" and "never recorded" into one value, which is fine for arithmetic but destroys
the only evidence that would let a later phase present a *labelled historical estimate*, and
makes it impossible to tell a pre-0008 client's write from a genuinely partial one.

### 2.2 Adopted contract

```
cost_complete boolean          -- NULLABLE, no DEFAULT
```

| Value | Meaning | Contributions to a verified claim |
|---|---|---|
| `true` | every selected recipe line contributed to `cost_inr` | **yes** |
| `false` | at least one selected line had no price; `cost_inr` is a floor | no |
| `NULL` | unknown: written before the column existed, or by a client that did not state it | no |

Three states, one column, no invented values. An `ALTER TABLE … ADD COLUMN` of a nullable column
leaves **every existing row at `NULL`** — historical rows become unknown by construction, with no
`UPDATE` and no data transformation, satisfying §5 without touching history.

**No `DEFAULT`.** A default would have to be either `true` (a lie for any writer that omits it)
or `false` (which would relabel historical rows as "known partial"). Omitting the default means
every writer that does not state completeness produces `NULL`, i.e. unknown — requirement 3 of
the mission, enforced by the column's shape rather than by discipline.

**Name.** `cost_complete`, not `cost_is_complete` / `cost_verified`: the RUCHI SQL convention is
snake_case noun phrases with no `is_` prefix (the only boolean parameter precedent in the schema
is `p_actioned boolean default false`, `0006:96`), and `cost_complete` is the client's own field
name (`MealHistoryEntry.costComplete`, `types/index.ts:386`). One vocabulary on both sides is the
requirement that "client and server completeness semantics remain aligned".

### 2.3 How each mission requirement is met

| # | Requirement | Mechanism |
|---|---|---|
| 1 | New complete costs can be explicitly marked | RPC parameter `p_cost_complete`; `completed_meals.cost_complete` column |
| 2 | Partial costs cannot be marked complete | The *meaning* of `true` is "no line was skipped". The view only trusts `is true`; a client that lies about completeness produces the same class of error it already could with `cost_inr` itself (§3.2) — but it cannot produce a `true` *by accident*: omitting the value yields `NULL` |
| 3 | Missing metadata never means complete | Nullable column, no default; `NULL` ≠ `true`; the aggregate tests `is true` |
| 4 | Historical rows conservatively incomplete | `ADD COLUMN` without default ⇒ `NULL` for every existing row |
| 5 | Both writers use the same contract | Same column name, same three values, same meaning (§3) |
| 6 | All aggregate consumers respect it | The view gates with `cost_complete is true`; it is the only aggregate reader (§4) |
| 7 | Client and server semantics aligned | Same name (`costComplete` / `cost_complete`) and the same three-state rule used by the local store (`MealHistoryEntry` absent = unknown) |

**Not duplicated, not reinterpreted.** The policy is stated once — in the migration's comments and
in the view expression — and the client sends the engine's own flag rather than computing a second
opinion. There is no "server completeness heuristic" to drift.

### 2.4 Constraints the database should and should not enforce

**Should not (and cannot) add a row-level CHECK.** Any CHECK added to `cooking_completions` or
`completed_meals` must hold for every *existing* row. Existing rows have `cost_complete = NULL`
and non-zero `savings_inr`, so any constraint of the form "a saving requires completeness" would
fail on the existing data and force a historical rewrite — forbidden by §5 and by the M0.3
boundary. This is not a compromise: the row value `savings_inr` is *an estimate*, and the defect
was never that estimates exist, it was that they were **aggregated as a claim**.

**Should** be enforced at the aggregate, which is the only place a claim is made:

```sql
sum(case when r.cost_complete is true then greatest(0, r.savings_inr) else 0 end)
```

The `greatest(0, …)` guard also disposes of the "missing or invalid savings data" case required by
§4 (a negative or `NULL` `savings_inr` contributes 0 rather than corrupting the total).

**Optional, stronger, not recommended now.** `cooking_completions.savings_inr` is a *generated*
column, so its expression could itself be gated:

```sql
savings_inr generated always as (
  case when cost_complete then greatest(0, delivery_compare_inr - cost_inr) else 0 end
) stored
```

This would make a partial row physically incapable of carrying a saving. Postgres cannot alter a
generated expression in place (`ALTER TABLE … ALTER COLUMN … SET EXPRESSION` does not exist), so
it requires dropping and re-adding the column — a table rewrite and a temporary view dependency
problem inside the same transaction. Given that the view is the only aggregate reader, the extra
risk buys little. **Deferred**; revisit only if a direct reader of `savings_inr` appears.

---

## 3. Writer review

### 3.1 Writer A — `record_cooking_completion`

**Change.** Add one parameter and one inserted column; everything else identical.

```sql
drop function if exists public.record_cooking_completion(text,text,text,timestamptz,date,int,int,int,int,int);
create function public.record_cooking_completion(
  p_session_token text, p_recipe_id text, p_recipe_name text,
  p_completed_at timestamptz, p_local_date date, p_servings int,
  p_protein_g int, p_calories int, p_cost_inr int, p_delivery_compare_inr int,
  p_cost_complete boolean default null          -- NULL = unknown, false = floor, true = complete
) returns text ...
  insert into public.cooking_completions
    (..., cost_inr, delivery_compare_inr, cost_complete)
  values (..., p_cost_inr, p_delivery_compare_inr, p_cost_complete)
```

**Why `drop` + `create` rather than `create or replace`.** `CREATE OR REPLACE FUNCTION` cannot
add a parameter — it would create a *second* function and leave the 10-argument one in place.
With a `default`, both would then accept a 10-argument call and PostgREST/Postgres would raise
*"function is not unique"*. The old signature must be dropped. This happens inside one migration
transaction, so no client ever observes the gap.

**Why a `DEFAULT null`.** It is what makes older deployed clients keep working unchanged: their
10-argument call resolves to the new function, `p_cost_complete` is `NULL`, and the row is
recorded as *unknown* — excluded from verified savings, still counted as a meal and a streak day.
Without the default, every older client would receive *"function not found"* and **stop recording
cooks entirely** — a far worse outcome than an unverified saving.

**Grants.** `grant execute … to authenticated` must be re-issued for the new signature (the grant
dies with the dropped function); `revoke … from anon` and `from public`, matching the 0006
convention (`0006:118-120`).

**Client change.** `recordCookingCompletion` (`supabase-data.ts:298-328`) gains
`costComplete: boolean` on its input and `p_cost_complete: input.costComplete` in the RPC payload.
Its caller (`store/index.ts:1155-1164`) passes `full.costComplete === true`.

### 3.2 Can the server validate a client-supplied boolean? No — and here is the evidence

The mission asks whether a client boolean can be independently checked. It cannot, for a
concrete reason:

- The measurement engine and the price catalog (`src/lib/data/ingredients.ts`, `costPer100`,
  densities, piece masses) exist **only in the client bundle**.
- The database contains **no ingredient, recipe or price table** (§1.1). `recipe_id` is opaque
  text; nothing joins it to anything.
- Recomputing completeness server-side would mean reimplementing the measurement resolver,
  the evidence catalog and the price model in PL/pgSQL — i.e. a second source of truth, precisely
  what the mission forbids ("Do not duplicate or independently reinterpret the cost-completeness
  policy").

**So the server's position is unchanged in kind from today:** it already trusts `p_cost_inr` and
`p_delivery_compare_inr` as client-supplied numbers. `p_cost_complete` is a claim *about how that
number was computed*. What changes is the **failure mode**: a client that does not state
completeness, or lies by omission, produces `NULL` — which never contributes to a claim. A client
that lies deliberately could mark a floor as complete; that is a self-harm (it inflates its own
user's figure) and is no worse than the client already sending a fabricated `cost_inr`.

**Rejected sanity checks** (recorded so a later reviewer does not "improve" the design into a
heuristic): `cost_complete = true` requires `cost_inr > 0`; requires
`delivery_compare_inr ≥ cost_inr`; requires `recipe_id` to be in a known list. Each is an
inference about completeness drawn from a proxy, which §4 explicitly forbids.

### 3.3 Writer B — `insertCompletedMeals`

**Change.** State completeness explicitly, and omit the key when it is unknown (so the column
stays `NULL` rather than being coerced):

```ts
const rows = entries.map((e) => ({
  ...,
  cost_inr: Math.round(e.cost),
  savings_inr: Math.round(Math.max(0, e.deliveryCompareCost - e.cost)),   // unchanged
  ...(typeof e.costComplete === "boolean" ? { cost_complete: e.costComplete } : {}),
}));
```

`...({})` for an unknown entry leaves `cost_complete` at its column value — `NULL`. It cannot be
`true` by accident.

**Why `savings_inr` is left alone.** Two reasons, both load-bearing: writing 0 on partial rows
would destroy the delivery basis that `mapMealRow` reconstructs (§1.8), and it would delete an
estimate that a later labelled-historical view may legitimately want to show. The claim is
removed at the aggregate, where it was made.

**Read-back.** `mapMealRow` (`supabase-data.ts:202-215`) should restore the marker:

```ts
...(typeof r.cost_complete === "boolean" ? { costComplete: r.cost_complete } : {}),
```

This also closes M0.2.1 **R-02** for the client: a history restored on a new device can now know
which of its rows were complete, instead of treating all of them as unknown.

### 3.4 Both writers, side by side

| | Writer A (RPC) | Writer B (table insert) |
|---|---|---|
| Cost source | engine, on device | engine, on device (same value) |
| Savings computed by | **database** (generated) | **client** (TS) — unchanged by this design |
| Completeness transport | `p_cost_complete boolean default null` | `cost_complete` column, omitted when unknown |
| Value written | `true` / `false` / `NULL` | `true` / `false` / `NULL` |
| Old client behaviour | `NULL` (unknown) | `NULL` (unknown) |
| Aggregate treatment | `is true` only | `is true` only |

Same name, same three values, same meaning, same aggregate rule. No second policy exists.

---

## 4. Aggregate view design

### 4.1 New definition

```sql
create or replace view public.cooking_stats as
with completions as (
  select user_id, completed_at, local_date, recipe_id, savings_inr, cost_complete
    from public.cooking_completions
),
legacy as (
  select distinct on (user_id, recipe_id, local_date)
         user_id, completed_at, local_date, recipe_id, savings_inr, cost_complete
    from public.completed_meals
   order by user_id, recipe_id, local_date, completed_at desc
),
rec as (
  select user_id, completed_at, local_date, savings_inr, cost_complete from completions
  union all
  select l.user_id, l.completed_at, l.local_date, l.savings_inr, l.cost_complete
    from legacy l
   where not exists (
     select 1 from completions c
      where c.user_id = l.user_id
        and c.recipe_id = l.recipe_id
        and c.local_date = l.local_date)
),
dated as (select distinct user_id, local_date as day from rec),
islands as (select user_id, day,
                   day - (row_number() over (partition by user_id order by day))::int as grp
              from dated),
spans as (select user_id, max(day) as end_day, count(*)::int as len
            from islands group by user_id, grp),
per_user as (
  select r.user_id,
         count(*)::int as meals_cooked,
         -- VERIFIED ONLY: a row with cost_complete NULL or false contributes nothing.
         coalesce(sum(case when r.cost_complete is true
                           then greatest(0, r.savings_inr) else 0 end), 0)::int as total_saved,
         -- Preserved, explicitly separated, never a claim.
         coalesce(sum(case when r.cost_complete is not true
                           then greatest(0, r.savings_inr) else 0 end), 0)::int as unverified_saved,
         -- How many rows the verified total is built from: 0 ⇒ "no verified savings data".
         count(*) filter (where r.cost_complete is true)::int as verified_meals,
         max(r.completed_at) as last_completed_at,
         coalesce((select max(s.len) from spans s where s.user_id = r.user_id), 0) as longest_streak,
         coalesce((select s.len from spans s
                    where s.user_id = r.user_id and s.end_day >= current_date - 1
                    order by s.end_day desc limit 1), 0) as current_streak
    from rec r
   group by r.user_id
)
select * from per_user;

alter view public.cooking_stats set (security_invoker = true);
```

### 4.2 What each requirement maps to

| §4 requirement | Mechanism |
|---|---|
| Exclude partial cost records | `cost_complete is true` fails for `false` |
| Exclude unknown/historical | same predicate fails for `NULL` |
| Exclude missing/invalid savings | `greatest(0, r.savings_inr)`; `NULL` savings ⇒ `greatest` returns `NULL` ⇒ the `case` yields 0 |
| No date cutoffs / `cost_inr = 0` tests / recipe identity / catalog inference | none used — the only predicate is the explicit marker |
| Historical rows remain unknown unless independently evidenced | nothing is backfilled; `NULL` stays `NULL` |

### 4.3 Column order and shape

`CREATE OR REPLACE VIEW` may only **append** columns. The new columns are appended after the six
existing ones, so ordinals 1-6 keep their names and types exactly:

```
1 user_id uuid · 2 meals_cooked integer · 3 total_saved integer
4 last_completed_at timestamptz · 5 longest_streak integer · 6 current_streak integer
7 unverified_saved integer · 8 verified_meals integer
```

`select("*")` clients map by name, so the appended columns are invisible to code that does not
know them. `verify-0007.sh` asserts six columns but applies only migrations 0001→0007, so it
continues to pass unchanged; `verify-0008.sh` asserts eight.

### 4.4 `total_saved` keeps its name and changes its meaning — deliberately

An alternative was considered: leave `total_saved` as the old (inflated) figure and add
`total_saved_verified`. **Rejected.** It would leave every already-deployed client showing the
inflated number, which is the defect. Redefining the column means an old client reading it after
the migration shows a *smaller* number — the safe direction (understatement, never
overstatement).

### 4.5 Dependents

| Object | Effect |
|---|---|
| `fetchCookingStats` (`supabase-data.ts:331-353`) | reads by name; unaffected, needs new field mapping |
| `CookingStatsRow` + `cloudStats` | hand-edited interface; new fields **optional** so the eight existing test fixtures keep compiling |
| Home / Profile display | must consume `verified_meals` / `unverified_saved` (§6 of the mission; §6 below) |
| RLS / grants on the view | unchanged; the view keeps `security_invoker = true` (re-asserted after the replace) |
| Any other view/function/policy | **none.** No object in 0001-0007 selects from `cooking_stats`; it is a terminal read surface |
| `record_completed_meal_day` | untouched |
| Streaks, meals counts | untouched — the `dated`/`islands`/`spans` CTEs are unchanged, and only the money expression changes |

---

## 5. Historical-data strategy

### 5.1 The three options, evaluated

| Option | Assessment |
|---|---|
| **A. Exclude from verified savings** (plus retain the row value and expose it separately) | **Recommended.** Nothing is deleted, nothing is relabelled, existing history stays readable, meals/streaks untouched, and the unverified amount remains available in `unverified_saved` for a future labelled surface. Satisfies every bullet in §5 of the mission |
| B. Retain as a separate, explicitly labelled historical estimate in the UI | Not yet: "explicitly labelled" needs copy and a design decision (what is it called? what does it mean to the user?). The *data* for it is preserved by A, so B remains a pure UI addition later at zero migration cost. Deferring costs nothing |
| C. Suppress until an explanation is designed | Adopted as the *display* rule for the transition (see §6), not as the data rule. Suppressing the data would be the only irreversible choice, and it is unnecessary |

### 5.2 What the migration does to history, exactly

- **Nothing.** No `UPDATE`, no `DELETE`, no backfill, no default.
- `ALTER TABLE … ADD COLUMN cost_complete boolean` leaves all existing rows `NULL` (unknown).
- No existing `savings_inr`, `cost_inr`, `protein_g`, `calories`, `completed_at` or
  `local_date` value is read or written.
- `meals_cooked`, `longest_streak` and `current_streak` are computed from the same CTEs as
  before, so they are numerically identical before and after.
- `total_saved` **decreases** for every user with partial-cost rows — the intended correction.
  It is not a data change; it is the same rows read under a stricter rule.

### 5.3 What must never happen

- No historical row may be marked `true`, by migration or by script. There is no evidence to
  support it, and every inference route (date, recipe, `cost_inr = 0`, current catalog
  completeness) is explicitly forbidden and wrong (§4).
- No "migration backfill from the client's local history": a device's local partition contains
  markers, but it is not the server's record, it is capped at 200 rows, and it cannot be
  attributed to server rows without a shared per-meal id — which does not exist (0007 documents
  the same limitation for dedupe).

### 5.4 Expected visible transition

Immediately after the migration every existing row is `NULL`, so `total_saved = 0`,
`verified_meals = 0`, and `unverified_saved` holds the old amount. The product therefore has **no
verified savings** until new cooks are recorded by a client that sends completeness. That is the
honest state and must be displayed as such (§6), not hidden behind a zero.

---

## 6. Client display and compatibility

### 6.1 The five states, and what each surface must do

| State | Server values | Home | Profile |
|---|---|---|---|
| **No verified savings data at all** (new user, or every row unknown) | `verified_meals = 0`, `total_saved = 0`, `unverified_saved = 0` | render nothing | render nothing |
| **Verified savings exist** | `verified_meals ≥ 1`, `total_saved > 0` | `keptInPocket(total_saved)` — unchanged copy | `est. ₹X saved` — unchanged |
| **₹0 verified savings, verified rows exist** (`total_saved = 0` because every verified cook cost more than delivery, or all were clamped) | `verified_meals ≥ 1`, `total_saved = 0` | render nothing (never "₹0 kept in your pocket") | omit the money cell |
| **Unverified historical savings only** | `verified_meals = 0`, `unverified_saved > 0` | render **nothing** during the transition; optional later: a labelled line that is not "kept in your pocket" | same rule |
| **Server unavailable / older response shape** | `fetchCookingStats` failed, or `verified_meals` absent | render nothing (as today on failure) | omit the cell |

### 6.2 The rule that must not be broken

> An unverified total may never be rendered as "kept in your pocket", and an absent total may
> never be rendered as ₹0.

**Why "older response shape" needs `verified_meals` to be absent-checked.** A client released
before the server migration will receive `total_saved` = the old inflated figure with no
`verified_meals` key. The new client must treat a **missing** `verified_meals` as "cannot verify"
and suppress — never as zero-verified-with-a-total. Concretely:

```ts
const canClaimSavings = cloudStats.verifiedMeals != null && cloudStats.verifiedMeals > 0;
```

`fetchCookingStats` must therefore map the new columns as `number | undefined` (present only when
the response carried them), not `?? 0`:

```ts
verifiedMeals:   row.verified_meals   == null ? undefined : Number(row.verified_meals),
unverifiedSaved: row.unverified_saved == null ? undefined : Number(row.unverified_saved),
```

### 6.3 Distinguishing the three money states in code

```ts
// ₹0 verified, no data, and unverified-but-present are three different things.
type SavingsDisplay =
  | { kind: "none" }                          // nothing to say
  | { kind: "verified"; amount: number }       // may be claimed
  | { kind: "unverifiedOnly"; amount: number | undefined }; // historical, never claimed
```

`verifiedMeals === undefined` → `{ kind: "none" }` (older shape). `verifiedMeals > 0 &&
totalSaved > 0` → `verified`. `verifiedMeals === 0` with `unverifiedSaved > 0` →
`unverifiedOnly` (rendered as nothing in the transition).

### 6.4 Should the client suppression be implemented in this phase?

**No.** The mission permits a temporary client-side suppression *only if the existing architecture
supports it and the exact scope is approved by the M0.3 implementation instructions*. No separate
implementation instructions exist, and §11 requires a confirmation that **no source file was
changed**. The suppression is therefore specified (§6.1-6.3) and not implemented. It is a small,
contained change: one mapping function, two render guards, one interface — and it must ship with
the client release that follows the migration.

---

## 7. Design risks and open decisions

| ID | Risk / decision | Severity | Note |
|---|---|---|---|
| **D-01** | `total_saved` changes meaning under the same name | Medium | Deliberate (§4.4). Old clients show a smaller or zero figure — understatement, never overstatement |
| **D-02** | Old clients render `keptInPocket(0)` → "₹0 kept in your pocket." after the migration | Medium | Bounded window until the client release; it is a *false negative* money claim, not a false positive. Mitigated by shipping the client promptly; cannot be fixed for already-deployed builds |
| **D-03** | RPC signature change; old and new must never coexist | **High if mishandled** | Requires `drop` before `create`, in one transaction (§3.1). Verified by a test that calls the 10-arg form after migration |
| **D-04** | PostgREST schema-cache staleness after DDL | Low | Supabase reloads on DDL; verification must confirm the RPC resolves with both 10 and 11 arguments |
| **D-05** | `mapMealRow` reconstructs a wrong `deliveryCompareCost` for clamped rows | Low (pre-existing) | Not made worse (§1.8); recorded for a later phase |
| **D-06** | Client that omits the column on `completed_meals` | none | Column is nullable, so an omission is legal and yields `NULL` |
| **D-07** | Users see no savings until new complete cooks accumulate | Medium (product) | The honest state; needs the §6 display rule, not a workaround |
| **D-08** | `nutrition_complete` is *not* added | Low | Deliberate scope boundary: the defect is money. Nutrition totals are already qualified client-side. Adding it now would repeat this whole migration for no trust gain |

### 7.1 Unresolved decisions requiring the owner

1. Accept the semantic change to `total_saved` (D-01) rather than adding a parallel column.
2. Accept that already-deployed clients will show a reduced or zero figure (D-02).
3. Approve the display rule that unverified history renders nothing in the transition (D-07).
4. Decide whether a later phase shows `unverified_saved` behind explicit copy (§5.1 option B).
