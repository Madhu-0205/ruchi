-- ═════════════════════════════════════════════════════════════
-- RUCHI — cost completeness for verified savings (migration 0008)
-- ═════════════════════════════════════════════════════════════
-- Problem (M0.2.1 R-01, High):
--   Both savings writers store a rupee figure derived from the engine's cost
--   estimate, but neither records whether that estimate covered every
--   ingredient. 162 of 163 recipes carry at least one unpriced line, so
--   cost_inr is usually a FLOOR, and delivery_compare − cost_inr therefore
--   overstates the saving. The aggregate summed every row into one
--   `total_saved`, so a partial-cost estimate was presented as money saved.
--
-- Fix (server side, authoritative):
--   One nullable completeness marker on both write paths, and one aggregate
--   rule: a saving is counted only when the row says its cost was complete.
--
--   cost_complete boolean            -- NULLABLE, NO DEFAULT
--     true  → every recipe line contributed to cost_inr        → counted
--     false → at least one line had no price (a floor)         → not counted
--     NULL  → unknown: written before this column existed, or
--             by a client that did not state it                 → not counted
--
--   • Nullable with no default is deliberate. A NOT NULL default would have
--     to be either `true` (a lie for every writer that omits it) or `false`
--     (which relabels all history as "known partial"). Omitting the default
--     means every omission is NULL — unknown — by the column's shape rather
--     than by every writer's discipline.
--   • ADD COLUMN of a nullable column leaves every existing row NULL, so
--     history becomes unknown with no UPDATE, no backfill and no inference
--     from a non-zero cost, a recipe id, a date or the current catalog.
--   • No row-level CHECK. Any "a saving requires completeness" constraint
--     must hold for existing rows, which have NULL completeness and non-zero
--     savings_inr; enforcing it would require rewriting history. The claim is
--     made at the aggregate, so that is where it is enforced.
--   • Stored savings_inr is NOT altered. It is still the row's own estimate,
--     and completed_meals.savings_inr is also the delivery comparison basis
--     that mapMealRow reconstructs (deliveryCompareCost = cost_inr + savings_inr).
--     Zeroing it would destroy that basis and delete evidence.
--
-- Transaction: this migration drops and recreates record_cooking_completion,
-- so a partial application would leave the write path missing or ambiguous.
-- Apply it as ONE transaction (`supabase db push` wraps each migration file);
-- `supabase/tests/verify-0008.sh` applies it with `psql -1` for that reason.
--
-- Compatibility: older deployed clients that omit the new parameter still
-- record completions — the parameter defaults to NULL, which is unknown and
-- can never contribute to a verified total. Their savings are understated,
-- never overstated.

-- ── 1. Completeness markers ──────────────────────────────────
alter table public.cooking_completions
  add column if not exists cost_complete boolean;

alter table public.completed_meals
  add column if not exists cost_complete boolean;

comment on column public.cooking_completions.cost_complete is
  'TRUE = every recipe line contributed to cost_inr. FALSE = cost_inr is a floor '
  '(at least one line had no price). NULL = unknown: written before this column '
  'existed, or by a client that did not state it. Only TRUE may be aggregated as '
  'a verified saving.';

comment on column public.completed_meals.cost_complete is
  'Same three-state contract as cooking_completions.cost_complete. NULL and FALSE '
  'must never contribute to a verified saving total.';

-- ── 2. Writer A: record_cooking_completion gains a completeness parameter ──
-- CREATE OR REPLACE cannot add a parameter, and leaving both signatures would
-- make a 10-argument call ambiguous ("function ... is not unique"), which would
-- break EVERY completion write. Both known signatures are dropped first, so the
-- replacement is idempotent and exactly one function remains.
drop function if exists public.record_cooking_completion(
  text, text, text, timestamptz, date, int, int, int, int, int);

drop function if exists public.record_cooking_completion(
  text, text, text, timestamptz, date, int, int, int, int, int, boolean);

create function public.record_cooking_completion(
  p_session_token text,
  p_recipe_id text,
  p_recipe_name text,
  p_completed_at timestamptz,
  p_local_date date,
  p_servings int,
  p_protein_g int,
  p_calories int,
  p_cost_inr int,
  p_delivery_compare_inr int,
  -- NULL = unknown, FALSE = cost is a floor, TRUE = cost is complete.
  -- The default is what keeps older deployed clients recording cooks.
  p_cost_complete boolean default null
)
returns text -- 'recorded' | 'duplicate'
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

  -- Idempotency gate: the unique(session_id) constraint deduplicates.
  -- p_cost_complete is written verbatim: coalescing it to false here would
  -- relabel a legacy client's unknown write as a known-partial one and lose
  -- the only evidence that distinguishes them.
  insert into public.cooking_completions
    (user_id, session_token, session_id, recipe_id, recipe_name,
     completed_at, local_date, servings, protein_g, calories,
     cost_inr, delivery_compare_inr, cost_complete)
  values
    (v_user, p_session_token, v_session_id, p_recipe_id, p_recipe_name,
     coalesce(p_completed_at, now()), p_local_date, p_servings,
     p_protein_g, p_calories, p_cost_inr, p_delivery_compare_inr, p_cost_complete)
  on conflict (session_id) do nothing
  returning true into v_inserted; -- NULL when the insert was skipped

  -- plpgsql sets the INTO target to NULL when RETURNING yields no rows,
  -- so the check must be "is not true", never "is not .../not v_inserted".
  if v_inserted is not true then
    return 'duplicate';
  end if;

  -- Same transaction: advance the streak from the completion's LOCAL DATE.
  -- Byte-identical to 0003 — completeness never affects a streak or a count.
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
  -- same-day or older dates intentionally leave streaks untouched

  return 'recorded';
end;
$$;

-- The privileges belonged to the function that was dropped: re-issue them.
--
-- Privilege posture (rationale: audit-work/RUCHI_M0_3_1_PERMISSION_REVIEW.md):
--   • PostgreSQL grants EXECUTE on a newly created function to PUBLIC by default. 0003's
--     `revoke … from anon` did not remove that default, so before this migration every role
--     (anon, service_role, any future role) could REACH the function and was stopped only by
--     the `auth.uid() is null` guard inside it.
--   • The `revoke … from public` below makes 0003's stated intent real: only `authenticated`
--     and the owner may execute the write path.
--   • No application requirement exists for any other role. The single caller is the browser
--     client (src/lib/auth/supabase-data.ts), which acts as `authenticated`. The service-role
--     client is used for TABLE access in the notification cron and never calls this RPC, so no
--     grant to `service_role` is added. If a server-side caller is ever added, grant EXECUTE to
--     that role explicitly in a migration and extend supabase/tests/verify-0008.sh.
--   • The rollback procedure (RUCHI_M0_3_MIGRATION_PROPOSAL.md §10) re-issues all three
--     statements, so a rollback does not reopen the PUBLIC path.
grant execute on function public.record_cooking_completion(
  text, text, text, timestamptz, date, int, int, int, int, int, boolean)
  to authenticated;
revoke execute on function public.record_cooking_completion(
  text, text, text, timestamptz, date, int, int, int, int, int, boolean)
  from anon;
revoke execute on function public.record_cooking_completion(
  text, text, text, timestamptz, date, int, int, int, int, int, boolean)
  from public;

-- ── 3. Aggregate: verified-only savings ──────────────────────
-- Same dedupe semantics as 0007 (a legacy row is read only when the session
-- log has no completion for the same dish on the same local day), same
-- streak derivation, same counts. Only the money expressions change, and two
-- columns are APPENDED so ordinals 1-6 keep their names and types.
create or replace view public.cooking_stats as
with completions as (
  select user_id, completed_at, local_date, recipe_id, savings_inr, cost_complete
    from public.cooking_completions
),
legacy as (
  -- One row per dish-day; the newest record wins if duplicates exist.
  select distinct on (user_id, recipe_id, local_date)
         user_id, completed_at, local_date, recipe_id, savings_inr, cost_complete
    from public.completed_meals
   order by user_id, recipe_id, local_date, completed_at desc
),
-- A legacy row is superseded by any session-log completion of the same dish
-- on the same day: the completion carries the same meal, once.
rec as (
  select user_id, completed_at, local_date, savings_inr, cost_complete
    from completions
  union all
  select l.user_id, l.completed_at, l.local_date, l.savings_inr, l.cost_complete
    from legacy l
   where not exists (
     select 1
       from completions c
      where c.user_id = l.user_id
        and c.recipe_id = l.recipe_id
        and c.local_date = l.local_date
   )
),
dated as ( -- distinct local days on which at least one meal was completed
  select distinct user_id, local_date as day from rec
),
islands as ( -- consecutive days share a group: day − rank is constant
  select user_id, day,
         day - (row_number() over (partition by user_id order by day))::int as grp
    from dated
),
spans as (
  select user_id, max(day) as end_day, count(*)::int as len
    from islands
   group by user_id, grp
),
per_user as (
  select r.user_id,
         count(*)::int as meals_cooked,
         -- VERIFIED ONLY. A row whose cost is unknown (NULL) or a floor
         -- (false) contributes nothing; greatest(0, …) also disposes of a
         -- missing or negative stored estimate.
         coalesce(sum(case when r.cost_complete is true
                           then greatest(0, r.savings_inr) else 0 end), 0)::int
           as total_saved,
         max(r.completed_at) as last_completed_at,
         coalesce((select max(s.len) from spans s where s.user_id = r.user_id), 0)
           as longest_streak,
         -- current streak: the latest span, only if it reaches today/yesterday
         coalesce((
           select s.len from spans s
            where s.user_id = r.user_id and s.end_day >= current_date - 1
            order by s.end_day desc limit 1
         ), 0) as current_streak,
         -- APPENDED (7): the amount preserved outside the verified total.
         -- Retained as data only — no surface may present it as a saving.
         coalesce(sum(case when r.cost_complete is not true
                           then greatest(0, r.savings_inr) else 0 end), 0)::int
           as unverified_saved,
         -- APPENDED (8): how many records the verified total is built from.
         -- 0 means "no verified savings data", which is not the same as ₹0.
         count(*) filter (where r.cost_complete is true)::int as verified_meals
    from rec r
   group by r.user_id
)
select * from per_user;

-- CRITICAL, re-asserted after the replace: without security_invoker the view
-- would run with its OWNER's rights and bypass RLS on the source tables.
alter view public.cooking_stats set (security_invoker = true);

-- Grants survive a view replace (same object), re-asserted only for clarity
-- and idempotency of a re-apply.
grant select on public.cooking_stats to authenticated;
revoke all on public.cooking_stats from anon;
