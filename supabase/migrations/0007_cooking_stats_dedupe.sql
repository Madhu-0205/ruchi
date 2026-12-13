-- ═════════════════════════════════════════════════════════════
-- RUCHI — cooking_stats: stop double counting a meal (migration 0007)
-- ═════════════════════════════════════════════════════════════
-- Problem (found in the Phase 2 verification pass):
--   Every signed-in cook writes TWO records for the same meal —
--     • cooking_completions, via record_cooking_completion() (the RPC), and
--     • completed_meals, via the legacy client mirror (syncMeals →
--       insertCompletedMeals).
--   The 0003 view unions both tables with `union all`, so a post-migration
--   meal was counted twice in meals_cooked and total_saved. Migrated
--   history (uploaded before the RPC existed) was counted once, which also
--   made the server's all-time figure impossible to reconcile with the
--   device's own week.
--
-- Fix (server side, authoritative):
--   `completed_meals` keeps its rows — nothing is deleted and no data is
--   rewritten — but a legacy row is now read only when the session log has
--   no completion for the same dish on the same local day. cooking_completions
--   remains the record of a cooking session, so two genuine sessions of the
--   same dish on one day still count twice, exactly as 0003 documented.
--
--   completed_meals is also collapsed to one row per (user, dish, local day)
--   defensively: its rows originate from the client's local history, which
--   already replaces same-day repeats, so this removes only accidental
--   duplicates (two devices uploading the same local meal concurrently).
--
-- KNOWN EDGE CASE (accepted for this short-term correction):
--   The mapping is a dish-day heuristic, not a session identity. If the same
--   dish is genuinely cooked twice in one local day and only one of those
--   sessions reached this server — the other exists only as a legacy mirror
--   because its RPC failed, or was written by a client that predates the
--   session log — the legacy row is treated as the mirror of the recorded
--   session and the day counts once instead of twice. Nothing is deleted:
--   both rows remain, and the day's meal is still counted. The long-term fix
--   (a persisted per-meal id shared by both write paths) removes the guess.
--   Quantified on a scratch database: 2 cooks (1 session + 1 legacy row) on
--   one dish-day report 1 meal / ₹15 saved where the true total is 2 / ₹30.
--   This is strictly safer than the pre-0007 behaviour, which guaranteed a
--   double count for every cook recorded both ways.
--
-- No table, policy, grant or column changes. The view keeps its shape and
-- stays security_invoker so RLS on the base tables still applies.

create or replace view public.cooking_stats as
with completions as (
  select user_id, completed_at, local_date, recipe_id, savings_inr
    from public.cooking_completions
),
legacy as (
  -- One row per dish-day; the newest record wins if duplicates exist.
  select distinct on (user_id, recipe_id, local_date)
         user_id, completed_at, local_date, recipe_id, savings_inr
    from public.completed_meals
   order by user_id, recipe_id, local_date, completed_at desc
),
-- A legacy row is superseded by any session-log completion of the same dish
-- on the same day: the completion carries the same meal, once.
rec as (
  select user_id, completed_at, local_date, savings_inr
    from completions
  union all
  select l.user_id, l.completed_at, l.local_date, l.savings_inr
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
         coalesce(sum(r.savings_inr), 0)::int as total_saved,
         max(r.completed_at) as last_completed_at,
         coalesce((select max(s.len) from spans s where s.user_id = r.user_id), 0)
           as longest_streak,
         -- current streak: the latest span, only if it reaches today/yesterday
         coalesce((
           select s.len from spans s
            where s.user_id = r.user_id and s.end_day >= current_date - 1
            order by s.end_day desc limit 1
         ), 0) as current_streak
    from rec r
   group by r.user_id
)
select * from per_user;

-- CRITICAL, re-asserted after the replace: without security_invoker the view
-- would run with its OWNER's rights and bypass RLS on the source tables.
alter view public.cooking_stats set (security_invoker = true);
