# RUCHI M0.3 — Migration Proposal

**Companion to:** `RUCHI_M0_3_SERVER_SAVINGS_ARCHITECTURE.md`
**Head:** `9bb67bd0226d3d258589e26681e07a724ae04eb1`
**Status:** **proposed — not executed, not applied, not run against any database**
**Date:** 2026-11-28

Nothing in this document has been executed. No SQL was sent to a local, staging or production
database; no schema file was modified; `supabase/migrations/` is unchanged.

---

## 1. Filename and scope

| Item | Value |
|---|---|
| Proposed file | `supabase/migrations/0008_cost_completeness.sql` |
| Convention | `NNNN_snake_case_name.sql`, matching 0001-0007 |
| Predecessors | 0007 (view dedupe) |
| Tables altered | `public.cooking_completions`, `public.completed_meals` (one nullable column each) |
| Functions replaced | `public.record_cooking_completion(...)` (signature change) |
| Views replaced | `public.cooking_stats` |
| Rows rewritten | **none** |
| Data deleted | **none** |
| RLS policies changed | **none** |
| Grants changed | one `grant execute` re-issued for the new function signature |

The migration is **purely additive plus one derived-view change and one function replacement**.
It never reads historical values into new ones.

---

## 2. Exact schema changes

```sql
-- 1. Completeness markers. Nullable, no default: existing rows become NULL (unknown),
--    and any writer that omits the value produces NULL rather than a guess.
alter table public.cooking_completions
  add column if not exists cost_complete boolean;

alter table public.completed_meals
  add column if not exists cost_complete boolean;

comment on column public.cooking_completions.cost_complete is
  'TRUE = every recipe line contributed to cost_inr. FALSE = cost_inr is a floor '
  '(at least one line had no price). NULL = unknown: written before this column existed '
  'or by a client that did not state it. Only TRUE may be aggregated as a saving.';

comment on column public.completed_meals.cost_complete is
  'Same three-state contract as cooking_completions.cost_complete. NULL and FALSE must never '
  'contribute to a verified saving total.';
```

**Why `if not exists`:** re-applying the migration is safe (0007 is likewise idempotent, and
`verify-0007.sh` asserts that property for its own migration).

**Why no `DEFAULT` and why nullable:** see architecture §2.2. In short — a `NOT NULL DEFAULT
FALSE` column cannot distinguish *known partial* from *unknown history*, and a default would
either relabel history (`false`) or lie (`true`).

**Why no CHECK constraint:** any row-level constraint of the form "a saving requires
completeness" must hold for existing rows, which carry `NULL` completeness and non-zero
`savings_inr`. Enforcing it would require rewriting history, which this phase forbids. The
enforcement point is the aggregate (§4).

**Why not also add a unique/per-meal identity:** out of scope; 0007 documents that gap for dedupe.

---

## 3. RPC signature change

```sql
-- 2. Replace the write path. The old signature must be dropped first: CREATE OR REPLACE
--    cannot add a parameter, and leaving both would make a 10-argument call ambiguous.
drop function if exists public.record_cooking_completion(
  text, text, text, timestamptz, date, int, int, int, int, int);

create function public.record_cooking_completion(
  p_session_token        text,
  p_recipe_id            text,
  p_recipe_name          text,
  p_completed_at         timestamptz,
  p_local_date           date,
  p_servings             int,
  p_protein_g            int,
  p_calories             int,
  p_cost_inr             int,
  p_delivery_compare_inr int,
  p_cost_complete        boolean default null   -- NULL = unknown, FALSE = floor, TRUE = complete
) returns text                                   -- 'recorded' | 'duplicate'
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_session_id text;
  v_last date;
  v_current int;
  v_inserted boolean := false;
begin
  if v_user is null then
    raise exception 'authentication required';
  end if;

  v_session_id := 's_' || v_user::text || ':' || p_session_token;

  insert into public.cooking_completions
    (user_id, session_token, session_id, recipe_id, recipe_name,
     completed_at, local_date, servings, protein_g, calories,
     cost_inr, delivery_compare_inr, cost_complete)
  values
    (v_user, p_session_token, v_session_id, p_recipe_id, p_recipe_name,
     coalesce(p_completed_at, now()), p_local_date, p_servings,
     p_protein_g, p_calories, p_cost_inr, p_delivery_compare_inr, p_cost_complete)
  on conflict (session_id) do nothing
  returning true into v_inserted;

  if v_inserted is not true then
    return 'duplicate';
  end if;

  -- streak advance: byte-identical to 0003, unchanged by this migration
  insert into public.cooking_streaks (user_id) values (v_user)
  on conflict (user_id) do nothing;

  select s.last_completed_local_date, s.current_streak
    into v_last, v_current
  from public.cooking_streaks s
  where s.user_id = v_user
  for update;

  if v_last is null or p_local_date > v_last then
    if v_last is not null and p_local_date = v_last + interval '1 day' then
      v_current := v_current + 1;
    else
      v_current := 1;
    end if;
    update public.cooking_streaks
       set current_streak = v_current,
           longest_streak = greatest(longest_streak, v_current),
           last_completed_local_date = p_local_date,
           updated_at = now()
     where user_id = v_user;
  end if;

  return 'recorded';
end;
$$;

grant execute on function public.record_cooking_completion(
  text, text, text, timestamptz, date, int, int, int, int, int, boolean) to authenticated;
revoke execute on function public.record_cooking_completion(
  text, text, text, timestamptz, date, int, int, int, int, int, boolean) from anon;
revoke execute on function public.record_cooking_completion(
  text, text, text, timestamptz, date, int, int, int, int, int, boolean) from public;
```

**Notes that matter**

- `p_cost_complete` is written **verbatim** (no `coalesce`). Coalescing to `false` would relabel
  a legacy client's unknown write as "known partial" and lose the distinction.
- `security definer` + `set search_path = public` retained — dropping and recreating without them
  would silently weaken the function.
- The `auth.uid()` gate, the session-id derivation, the `on conflict` idempotency and the
  `is not true` check on `RETURNING` are all preserved exactly. The comment in 0003 explaining why
  the check must be `is not true` still applies.
- `grant`/`revoke` must be re-issued: the privileges belonged to the dropped function.

---

## 4. Aggregate view replacement

```sql
-- 3. Verified-only aggregation. Appends two columns; the first six keep name, type, ordinal.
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
  select user_id, completed_at, local_date, savings_inr, cost_complete
    from completions
  union all
  select l.user_id, l.completed_at, l.local_date, l.savings_inr, l.cost_complete
    from legacy l
   where not exists (
     select 1 from completions c
      where c.user_id = l.user_id
        and c.recipe_id = l.recipe_id
        and c.local_date = l.local_date)
),
dated as (
  select distinct user_id, local_date as day from rec
),
islands as (
  select user_id, day,
         day - (row_number() over (partition by user_id order by day))::int as grp
    from dated
),
spans as (
  select user_id, max(day) as end_day, count(*)::int as len
    from islands group by user_id, grp
),
per_user as (
  select r.user_id,
         count(*)::int as meals_cooked,
         coalesce(sum(case when r.cost_complete is true
                           then greatest(0, r.savings_inr) else 0 end), 0)::int as total_saved,
         coalesce(sum(case when r.cost_complete is not true
                           then greatest(0, r.savings_inr) else 0 end), 0)::int as unverified_saved,
         count(*) filter (where r.cost_complete is true)::int          as verified_meals,
         max(r.completed_at)                                            as last_completed_at,
         coalesce((select max(s.len) from spans s where s.user_id = r.user_id), 0)
           as longest_streak,
         coalesce((select s.len from spans s
                    where s.user_id = r.user_id and s.end_day >= current_date - 1
                    order by s.end_day desc limit 1), 0) as current_streak
    from rec r
   group by r.user_id
)
select * from per_user;

-- 4. Re-assert the invariant: without it the view runs as its owner and bypasses RLS.
alter view public.cooking_stats set (security_invoker = true);
```

**Differences from 0007, exhaustively:**

| Element | Change |
|---|---|
| `completions` / `legacy` CTEs | project one extra column (`cost_complete`) |
| `rec` CTE | carries `cost_complete` through both branches |
| `meals_cooked` | unchanged |
| `total_saved` | now `sum(...)` over `cost_complete is true` only |
| `unverified_saved` | **new**, appended (col 7) |
| `verified_meals` | **new**, appended (col 8) |
| `last_completed_at`, `longest_streak`, `current_streak` | unchanged |
| `dated` / `islands` / `spans` | unchanged |
| dedupe semantics | unchanged |
| `security_invoker` | re-asserted |
| grants on the view | unchanged (`select` to `authenticated` already exists) |

---

## 5. Application (non-SQL) changes required — not applied

| File | Change | Why |
|---|---|---|
| `src/lib/auth/supabase-data.ts:298-328` `recordCookingCompletion` | input gains `costComplete: boolean`; RPC payload gains `p_cost_complete` | Writer A must state completeness |
| `src/lib/store/index.ts:1155-1164` | pass `costComplete: full.costComplete === true` | the flag comes from the engine at completion time |
| `src/lib/auth/supabase-data.ts:178-199` `insertCompletedMeals` | add `...(typeof e.costComplete === "boolean" ? { cost_complete: e.costComplete } : {})` | Writer B must state completeness, omit when unknown |
| `src/lib/auth/supabase-data.ts:202-215` `mapMealRow` | restore `costComplete` when the row carries a boolean | a restored history can know its own completeness (closes R-02 client-side) |
| `src/lib/auth/supabase-data.ts:283-289` `CookingStatsRow` | add **optional** `verifiedMeals?: number`, `unverifiedSaved?: number` | optional so the 8 existing `cloudStats` fixtures keep compiling |
| `src/lib/auth/supabase-data.ts:340-352` `fetchCookingStats` | map the two new columns as `number \| undefined` (present only when the response carried them) | a missing key must mean "cannot verify", never `0` |
| `src/components/screens/HomeScreen.tsx:467, 546-551, 623-631` | gate the savings claim on `verifiedMeals > 0`; never `keptInPocket(0)`; never `keptInPocket(unverified)` | §6 display rule |
| `src/components/screens/ProfileScreen.tsx:411, 1229-1234` | same gate for `allTime.saved` | §6 display rule |

**Not changed:** `CookingMode`, `MealDetailScreen`, `weeklyProgress`, `ProfileScreen.savedNow`,
`defensibleSavings` — all already gated client-side by M0.2 and correct as they stand.

---

## 6. Generated types

There are **no generated database types** in this repository (`find` for `database.types.ts` is
empty; `supabase/.temp` holds only `cli-latest`). The client is untyped (`Record<string, unknown>`
plus hand-written interfaces). Therefore:

- No `supabase gen types` output to regenerate.
- The "generated type update" step becomes: update `CookingStatsRow` (optional fields) and, if a
  typed client is introduced later, regenerate then.
- If the project adopts generated types before this migration ships, the regeneration command is
  `supabase gen types typescript --project-id <id> > src/lib/auth/database.types.ts` and the
  view's new columns will appear as `number | null`.

---

## 7. Historical-data treatment

| Concern | Treatment |
|---|---|
| Existing rows | `cost_complete` becomes `NULL` by the `ADD COLUMN`. No `UPDATE`. |
| Existing `savings_inr` | untouched, still readable, now exposed as `unverified_saved` |
| Retroactive certification | **none possible or attempted** — no date cutoff, no `cost_inr = 0` test, no recipe list, no catalog inference |
| Existing cooking history | fully available (`meals_cooked`, `last_completed_at`, `fetchCompletedMeals`, `fetchRecentCookedMeals`) |
| Cooking counts, streaks | computed from the same CTEs; numerically identical |
| Deletion / relabelling | none; `total_saved` decreases for partial-heavy accounts because the *rule* changed, not the data |
| Reprint/backfill from device partitions | explicitly rejected: not attributable to server rows (no shared per-meal id), capped at 200 rows, and not the server's record |

---

## 8. Deployment order and compatibility

### 8.1 Order (mandatory)

```
1. Write + review 0008_cost_completeness.sql
2. Run verify-0008.sh on a throwaway local Postgres          (no remote contact)
3. Apply to Supabase staging; re-run the acceptance queries
4. Apply to production                     ← requires explicit authorization, NOT granted here
5. Ship the client release (writer + reader + display gate)
6. Observe: meals/streaks unchanged, total_saved reduced, verified_meals growing
```

**Database first, client second.** A client that sends `cost_complete` / `p_cost_complete` before
the column and parameter exist receives *"column does not exist"* / *"function not found"* — meal
inserts would fail and the store would flag `syncError`. After the migration, an old client keeps
working unchanged (§8.2), so the DB-first order has no failure window.

### 8.2 Older deployed clients

| Old client action | After migration | Safe? |
|---|---|---|
| `rpc("record_cooking_completion", {10 args})` | resolves to the new function, `p_cost_complete` defaults to `NULL` → row recorded, unknown completeness | **yes** — meal and streak still recorded |
| `insert into completed_meals (10 cols)` | `cost_complete` omitted → `NULL` | **yes** |
| `select * from cooking_stats` | 8 columns returned; the client maps the 6 it knows | **yes** (PostgREST returns all columns; unknown keys ignored) |
| displays `total_saved` | smaller or 0 → may print "₹0 kept in your pocket." | **degrades safely** (understates); fixed by the client release (architecture D-02) |

**The one hard compatibility requirement:** the old 10-argument function must be dropped. If both
signatures exist, `select record_cooking_completion(...)` with 10 arguments raises
*"function … is not unique"* and **every** completion write fails. This is why the migration does
`drop function` before `create function`, inside one transaction, and why the acceptance test
calls the 10-argument form explicitly (§9 A6).

### 8.3 PostgREST schema cache

Supabase reloads its schema cache on DDL, but the window is not instantaneous. Verification must
confirm that, after applying, both call shapes resolve:
`{10 args}` (default applied) and `{11 args}` (explicit). If the cache is stale, the symptom is a
transient "function not found"; `notify pgrst, 'reload schema'` is the standard remedy. Recorded
as **D-04**.

### 8.4 Test-harness compatibility

| Harness | Applies | Effect of 0008 |
|---|---|---|
| `supabase/tests/verify-local.sh` | 0001 | unaffected (stops before 0003) |
| `supabase/tests/verify-0007.sh` | 0001→0007 | **unaffected** — it applies a fixed list ending at 0007, so its six-column assertion and 10-argument RPC helper remain correct |
| `supabase/tests/verify-0006.sh` | 0001→0006 | unaffected |
| `supabase/tests/e2e-sim.mjs` | **0001→0004 only** | already tests *pre-0007* behaviour (it asserts the 0003 double count). It must either stay pinned as a historical harness or be extended to 0001→0008 and re-baselined — **decision required**, see test plan §3 |

`e2e-sim.mjs` booting only 0001-0004 is a pre-existing staleness, not caused by this proposal, but
it must not be used as evidence about post-0008 behaviour.

---

## 9. Acceptance criteria

All are checkable on a throwaway local database via `verify-0008.sh` (§ test plan). The migration
is accepted only when every line passes.

| # | Criterion |
|---|---|
| A1 | 0001→0008 apply cleanly in order; 0008 re-applies without error |
| A2 | `cooking_completions.cost_complete` and `completed_meals.cost_complete` exist, are `boolean`, nullable, with no default |
| A3 | The view has 8 columns; ordinals 1-6 identical in name and type to 0007's |
| A4 | `security_invoker = true`; `authenticated` has `SELECT` on the view; `anon` has none and is refused |
| A5 | One verified completion (`true`) + one partial (`false`) + one unknown (`NULL`) → `total_saved` counts only the first; `unverified_saved` counts the other two; `verified_meals = 1` |
| A6 | A 10-argument `record_cooking_completion` call still succeeds and writes `cost_complete = NULL` |
| A7 | An 11-argument call with `true` writes `true`; with `false` writes `false`; duplicate `session_token` returns `'duplicate'` and writes nothing |
| A8 | `meals_cooked`, `longest_streak`, `current_streak`, `last_completed_at` are **numerically identical** to the 0007 view for the same seeded data |
| A9 | Existing rows are `NULL` after migration (no backfill), and no `savings_inr`/`cost_inr` value changed |
| A10 | Legacy-only history (0007 dedupe) still counts, with its completeness respected and its old savings in `unverified_saved` |
| A11 | A user cannot read another user's aggregate; an identityless session sees no rows |
| A12 | Rollback → re-apply returns to the exact starting numbers (§10) |
| A13 | RLS policies and table grants on both tables are unchanged |
| A14 | `total_saved` for a fixture with only partial/unknown rows is `0`, and `verified_meals` is `0` — distinct from "no records", which yields no view row at all |

---

## 10. Rollback strategy

Rollback restores **0007 semantics** — an unqualified `total_saved` and the ten-argument write
path — while keeping every row the migration added. It is reversible, but only in one exact
order, and the first version of this section got that order wrong. The correction is recorded
here, in place, because this document is the procedure an operator will actually open during an
incident. The same sequence is executed and asserted by `supabase/tests/verify-0008.sh` §9; there
is deliberately no second, competing rollback script.

### 10.1 Why `CREATE OR REPLACE VIEW` cannot undo this migration

`0008` **appended** columns 7 and 8 to `public.cooking_stats`. PostgreSQL's
`CREATE OR REPLACE VIEW` may append new columns or change a column's default, but it may **not**
remove a column, and it may not rename or reorder existing ones. Re-applying the six-column 0007
body against the eight-column view therefore fails:

```
ERROR:  cannot drop columns from view "cooking_stats"
DETAIL:  The view cannot be replaced, ALTER VIEW ... DROP COLUMN may be used instead.
```

`ALTER VIEW … DROP COLUMN` is not a workaround here: it would remove the two output columns while
leaving `total_saved` gated by `cost_complete`, and replacing the body in the same breath is
exactly what PostgreSQL blocks. `DROP VIEW` + `CREATE VIEW` is the supported path.

### 10.2 Why the view must be dropped first

Dropping the view discards three things at once: its definition, its `security_invoker` reloption,
and its `SELECT` grant. That is what allows the six-column body to be created cleanly, and it is
why steps 3 and 5 below exist — **none of the three comes back on its own.**

### 10.3 Dependencies to check before dropping the view

`cooking_stats` is a terminal read surface: nothing in SQL selects from it, no policy or other
view/function references it, and its only reader is the client
(`src/lib/auth/supabase-data.ts`, `from("cooking_stats")`). Confirm both facts are still true
before dropping:

```sql
-- must return no rows: nothing depends on the view
select dependent_ns.nspname, dependent_view.relname, dependent_view.relkind
  from pg_depend d
  join pg_rewrite r on r.oid = d.objid
  join pg_class dependent_view on dependent_view.oid = r.ev_class
  join pg_namespace dependent_ns on dependent_ns.oid = dependent_view.relnamespace
 where d.refobjid = 'public.cooking_stats'::regclass
   and dependent_view.oid <> 'public.cooking_stats'::regclass;

-- must return exactly the two grants this procedure re-issues
-- (authenticated SELECT; nothing for anon)
select grantee, privilege_type
  from information_schema.role_table_grants
 where table_schema = 'public' and table_name = 'cooking_stats';
```

If either query surprises you, stop: a dependent object needs its own rollback first.

### 10.4 Exact order of operations

Step 0 is not SQL: **roll the client back first (§10.7).**

```sql
-- rollback 0008 → 0007 semantics
begin;

-- 1. Drop the eight-column view. This is the ONLY way to lose columns 7-8. It also discards
--    the view's grants and its security_invoker option; steps 3 and 5 restore them.
drop view public.cooking_stats;

-- 2. Recreate the SIX-COLUMN 0007 body, extracted from the migration file itself so no
--    hand-copied SQL can drift out of date.
--    `\i supabase/migrations/0007_cooking_stats_dedupe.sql` is NOT safe here: that file opens
--    with `create or replace view`, which is the statement that cannot remove columns.
--      awk '/^create or replace view public\.cooking_stats as$/{on=1} on{print}
--           on && /^alter view public\.cooking_stats set \(security_invoker = true\);$/{exit}' \
--        supabase/migrations/0007_cooking_stats_dedupe.sql > /tmp/0007_view.sql
\i /tmp/0007_view.sql

-- 3. Re-issue the view's grant (CREATE VIEW grants nothing). The extracted body's final
--    statement already re-asserts security_invoker — see §10.5.
grant select on public.cooking_stats to authenticated;
revoke all on public.cooking_stats from anon;

-- 4. Remove the eleven-argument write path.
drop function public.record_cooking_completion(
  text, text, text, timestamptz, date, int, int, int, int, int, boolean);

-- 5. Recreate the ten-argument function from 0003, same extraction technique:
--      awk '/^create or replace function public\.record_cooking_completion\(/{on=1} on{print}
--           on && /^\$\$;$/{exit}' supabase/migrations/0003_cooking_stats.sql > /tmp/0003_fn.sql
\i /tmp/0003_fn.sql

-- 6. Re-issue function privileges. `create function` grants EXECUTE to PUBLIC by default, so
--    all three statements are required — including the PUBLIC revoke that 0008 introduced.
--    Restoring only the anon revoke would return the pre-0008 posture, in which PUBLIC (and
--    therefore every role) still held EXECUTE.
grant execute on function public.record_cooking_completion(
  text, text, text, timestamptz, date, int, int, int, int, int) to authenticated;
revoke execute on function public.record_cooking_completion(
  text, text, text, timestamptz, date, int, int, int, int, int) from anon;
revoke execute on function public.record_cooking_completion(
  text, text, text, timestamptz, date, int, int, int, int, int) from public;

commit;
```

### 10.5 How grants and `security_invoker` are restored

| Object | What is lost by the drop | How it comes back |
|---|---|---|
| `cooking_stats` — definition | replaced by the six-column body | step 2 (`/tmp/0007_view.sql`) |
| `cooking_stats` — `security_invoker = true` | the reloption belongs to the dropped object | step 2's last statement, i.e. `alter view public.cooking_stats set (security_invoker = true);`, which is part of the extracted 0007 body |
| `cooking_stats` — `SELECT` grant | dropped with the view | step 3 (`grant select … to authenticated`; `revoke all … from anon`) |
| write path — signature | replaced by the ten-argument form | steps 4-5 |
| write path — privileges | dropped with the function; the recreated function gets `EXECUTE` to `PUBLIC` by default | step 6 (grant to `authenticated`, revoke from `anon` **and** `public`) |

Without step 2's `security_invoker` statement the view would run with its owner's rights and
bypass RLS on `cooking_completions` / `completed_meals` — the same defect 0003 and 0007 guard
against. Without the `from public` revoke in step 6, any role could reach the write path again.

### 10.6 How to verify the restored 0007 view

```sql
-- (a) six columns, 0007 order and types
select string_agg(ordinal_position || ':' || column_name || ':' || data_type, ','
                  order by ordinal_position)
  from information_schema.columns
 where table_schema = 'public' and table_name = 'cooking_stats';
-- → 1:user_id:uuid,2:meals_cooked:integer,3:total_saved:integer,
--   4:last_completed_at:timestamp with time zone,5:longest_streak:integer,6:current_streak:integer

-- (b) RLS-safe view
select reloptions from pg_class where oid = 'public.cooking_stats'::regclass;
-- → {security_invoker=true}

-- (c) exactly one write path, ten arguments, correct privileges
select pg_get_function_identity_arguments(p.oid)
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'record_cooking_completion';
-- → p_session_token text, p_recipe_id text, p_recipe_name text, p_completed_at timestamp with time zone,
--   p_local_date date, p_servings integer, p_protein_g integer, p_calories integer,
--   p_cost_inr integer, p_delivery_compare_inr integer
select has_function_privilege('authenticated',
         'public.record_cooking_completion(text,text,text,timestamptz,date,int,int,int,int,int)'::regprocedure, 'EXECUTE'),
       has_function_privilege('anon',
         'public.record_cooking_completion(text,text,text,timestamptz,date,int,int,int,int,int)'::regprocedure, 'EXECUTE');
-- → t | f

-- (d) the old UNQUALIFIED aggregate is back: a single partial-cost meal counts its 221 again,
--     while count, timestamp and streaks are untouched
select meals_cooked, total_saved, longest_streak, current_streak
  from public.cooking_stats where user_id = '<user>';
-- → 1 | 221 | 1 | 0

-- (e) the completeness data is still stored, ready for a forward re-apply
select cost_complete from public.cooking_completions where user_id = '<user>';  -- → true
```

`verify-0008.sh` asserts exactly these five properties after performing the rollback, then
re-applies 0008 and asserts the verified-only numbers return.

**What rollback does not do:** it does not drop the two `cost_complete` columns. Dropping them
would destroy the completeness values already recorded by new clients, and leaving them is
harmless (unused columns, no grants change, no RLS change). A later forward migration can reuse
them.

**What rollback cannot fix:** rows written by a new client keep their `cost_complete` values; after
rollback they simply stop being consulted. No meal, streak or history row is affected in either
direction.

### 10.7 Why the client must be rolled back before the database

A client built after M0.3 sends `p_cost_complete`. Against the restored ten-argument function
that call fails with *"function … does not exist"*, so every completion write fails for every
user on that build — the meal, the streak and the history row are all lost for that cook. The
failure is silent to the user and visible only as a sync error.

Therefore the order is fixed:

1. ship the previous client release (or a build that omits the parameter);
2. confirm no post-M0.3 client is still writing — the RPC call fails loudly in that build's sync
   error path, but the safe signal is the release rollout, not the error log;
3. only then run §10.4.

The reverse order has no failure window to trade against: after the migration an **old** client
works unchanged with `NULL` completeness, which is precisely why the forward direction is
database-first and the reverse direction is client-first. This is the one genuinely
order-dependent operation in the phase and remains a **condition** of production readiness
(see `RUCHI_M0_3_PRODUCTION_READINESS_GATE.md` §4).

---

## 11. Residual risks

| ID | Risk | Mitigation |
|---|---|---|
| D-01 | `total_saved` semantic change under the same name | documented; the change is intentional and understates |
| D-02 | old clients render "₹0 kept in your pocket." | bounded window; safe direction; ship client promptly |
| D-03 | old/new RPC coexisting → ambiguous call → all writes fail | `drop` in the same transaction; A6 test |
| D-04 | PostgREST cache staleness | verify both call shapes; `notify pgrst, 'reload schema'` |
| D-09 | A future reader reads `savings_inr` directly and bypasses the gate | documented contract on the columns; optional generated-expression gate deferred |
| D-10 | Backend replacement (Neon migration plan) must carry the new column and the gated view | `audit-work/NEON_DATA_MIGRATION_PLAN.md` must be updated in that phase |
| D-11 | `e2e-sim.mjs` pinned to 0001-0004 cannot validate 0008 | superseded by `verify-0008.sh`; do not cite it as evidence |
