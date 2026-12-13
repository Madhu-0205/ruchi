# RUCHI — Phase 2.7: B1 release-readiness review

Review only. No application code, migration, schema, config, dependency or production
data was modified. The only file created is this one.

---

## 1. Executive decision

**READY WITH CONDITIONS.**

The B1 correction is technically sound, contract-preserving and cheap to roll back. It
is not yet *release-ready* for two reasons, neither of which is a defect in the view:

1. **The repository's own migration harness does not cover 0007.** `npm run verify:db`
   (`supabase/tests/verify-local.sh:63`) applies only `0001`; `verify-0006.sh` covers
   migration 0006. 0007's verification currently lives only in a scratch database that
   was created and dropped during Phase 2.6. It must be promoted into `supabase/tests/`
   before the migration can be considered gated.
2. **Cross-version behaviour is asymmetric and cannot be fixed by the migration.** New
   builds stop mirroring RPC-recorded meals into `completed_meals`; old builds read only
   that table. The fix is a one-release compatibility mirror (§3), and it is a client
   change that needs its own approval.

Everything else passes: the view preserves its six-column contract, `security_invoker`,
RLS isolation, streaks and `last_completed_at`; the client change cannot lose a record;
and rollback is a single `create or replace view`.

**Production state cannot be verified from this environment.** There is no linked
Supabase project (`supabase/` contains only `migrations/` and `tests/`; no
`config.toml`, no project ref), credentials live in an env file that must not be read,
and no remote command was run in this session. Evidence that 0007 is unapplied: the file
is **untracked** (`git status` → `?? supabase/migrations/0007_cooking_stats_dedupe.sql`),
no deployment was performed in any phase, and every SQL statement in Phase 2.6 ran
against throwaway local databases. Confirmation still requires one read-only query
(§5.1) run by an authorised operator.

---

## 2. Confirmed findings vs unresolved assumptions

### Confirmed (evidence in this repo)

| # | Finding | Evidence |
|---|---|---|
| C1 | The pre-0007 view counted a meal recorded in both tables twice | `0003:62-69` (`union all` over both tables) |
| C2 | Every signed-in cook wrote both tables | `index.ts:564` (RPC) + `:343-345` (legacy mirror against a legacy-only read) |
| C3 | 0007 removes that double count and nothing else | Phase 2.6 scratch DB, measured 9→6 meals, ₹379→₹279, columns/types/streaks identical |
| C4 | `completed_meals` has no uniqueness, so legacy duplicates are possible | `0001:38-54` (only `completed_meals_user_recent_idx`) |
| C5 | The session token never survives a reload | `session-token-persistence.test.ts`; `cookingSessionToken` absent from `partialize` (`index.ts:885-900`) |
| C6 | Migrated history is uploaded to `completed_meals` only | `syncMeals` → `insertCompletedMeals` (`supabase-data.ts:150`) |
| C7 | Home's "recently cooked" strip reads `cooking_completions` only | `supabase-data.ts:321`, `HomeScreen.tsx:592-607` |
| C8 | Profile's week, header count and recent list read local `history`; all-time reads the server view | `ProfileScreen.tsx:105-113`, `:380-392`, `:507` |
| C9 | No `UPDATE`/`DELETE` exists on either meal table anywhere in the client | grep of `insertCompletedMeals`, RPC only; RLS grants are `select, insert` (`0001:108`, `0003:113-115`) |
| C10 | A failed RPC is never retried; there is no queue | `index.ts:564` (`void`ed), `:584` (sync after), no persisted pending set |

### Unresolved assumptions

| # | Assumption | Why it is unresolved |
|---|---|---|
| A1 | Production has 0003–0006 applied | Requires one read-only check by an operator; the client union read assumes `cooking_completions` is queryable |
| A2 | No old-build installs will persist beyond one release | Product/ops knowledge; drives the §3 recommendation |
| A3 | Production contains few or no duplicate legacy rows | Phase 2.6 measured on synthetic data; the pre-check query quantifies reality |
| A4 | Per-dish-day duplication in production is rare | Cannot be inferred without the read-only pre-check |
| A5 | A user with >200 cook rows accepts the 200-row window | Existing cap, unchanged by 0007; affects cross-device restore only |

---

## 3. Cross-version compatibility matrix

Definitions: **Old** = build from `HEAD` (RPC + legacy mirror; reads `completed_meals`
only). **New** = working tree (RPC + union read; mirrors only meals absent from the
union). Server = whichever view is deployed — the matrix assumes **0007 applied**, which
is required for the numbers to be right for either client.

| Situation | Server rows created | Device A (Old) shows | Device B (New) shows |
|---|---|---|---|
| B completes one meal once | 1 completion (no legacy mirror, `index.ts:343`) | Stats: includes it (view). Home "recently cooked": includes it (`fetchRecentCookedMeals`). **Profile week / profile recent list: missing** — `fetchCompletedMeals` (old) sees nothing | Everything, once |
| A refreshes history after B's cook | none | Adds only legacy rows; B's cook stays out of A's `history` | Unaffected |
| A completes another meal | 1 completion + 1 legacy row (A mirrors) | Its own meal appears everywhere; count correct | Sees A's meal once (union read, `supabase-data.ts:202-236`); no legacy write for it |
| A completes while offline, reconnects | 1 legacy row (RPC unreachable), no completion | Local + stats (legacy path) | Sees it once via the union read |
| B completes while offline, reconnects | 1 legacy row (RPC unreachable) | Sees it (legacy) | Sees it once |
| Both cook the same recipe independently, same day | 2 completions (+1 legacy from A, suppressed by the anti-join) | Week 1, all-time 2 | Week 1, all-time 2 |
| Same dish twice on one day, only one RPC reached the server | 1 completion + 1 legacy | all-time **1** (true 2) — documented edge case | same |

**Can data be overwritten?** No. Every write path is `INSERT` (`0001:108`,
`0003:113`); `logCookedMeal` replaces only the local row (`index.ts:547-551`); the RPC
is `on conflict (session_id) do nothing` (`0003:174`). There is no code path that can
update or delete another device's server record.

**Can data be hidden?** Yes, in one direction and only in the *history* read: an Old
device cannot see a New device's RPC-only meal in its local history, so Profile's week,
header count and recent list omit it while Home's "recently cooked" and the all-time
stat include it — a visible inconsistency inside a single old-build session. Nothing is
lost server-side; a rebuild of that device's history (sign-out/in) changes nothing until
it upgrades.

### Smallest safe compatibility solution (recommended, **not implemented**)

For **one release cycle**, keep writing the legacy mirror even for RPC-recorded meals,
while keeping the union read and the deduplicating view:

- restore the write-side comparison to `completed_meals` keys only
  (one query, or expose `legacyKeys` from `fetchCompletedMeals`), so
  `missingRemotely` (`index.ts:343`) still includes completion-recorded meals;
- keep `fetchCompletedMeals` returning the union (restore correctness);
- keep 0007 (statistics correctness).

Result: old devices see everything again, statistics remain single-counted by the view,
and the only cost is duplicated rows in `completed_meals` until the transition ends.
That is the minimum change that removes the cross-version gap without touching the
authority model. A follow-up release drops the mirror and the rows can be left in place.

---

## 4. Retry and reconciliation proposal (design only)

**Current state of an RPC-failed completion**

- Locally: a normal `MealHistoryEntry` in `history` (persisted), plus `syncError: true`
  (`index.ts:584-588`). There is no retry marker — the app cannot tell a failed write
  from a successfully synced one.
- Server: possibly nothing, or possibly a committed row if the response was lost
  after commit.
- On refresh: the local row survives; the session token does not (C5).

**Can it be retried safely today?** No. A retry needs the original token; after a
refresh a new one is minted, so a retry of a cook that *did* commit creates a second
session. Within one mount the retry is safe (same token → `'duplicate'`), but nothing
retries within a mount.

**Can the legacy record be reconciled with a later RPC success?** For statistics, yes —
0007's anti-join treats the legacy row as the mirror of the completion on the same
dish-day. For identity, no: the server cannot connect the two rows, so the completion
log and the legacy log can both claim the same meal.

**Durable retry design (recommended, requires C's identifier)**

1. Persist `pendingCompletions: { mealId, recipeId, cookedAtMs, sessionToken, payload,
   attempts, lastAttemptAt }[]` in the store (survives reload).
2. On boot, sign-in and reconnect, drain the queue with a single writer (single-flight
   promise, per account id, so a stale account's queue can never be flushed into a new
   session).
3. Retry with the **stored** token, not a new one. Idempotency requirements:
   - `(user_id, session_token)` unique server-side — already true (`0003:51`);
   - the token is generated once per logical cook and persisted with the queue item;
   - `'duplicate'` is success: clear the item, never re-send;
   - exponential backoff with a cap (e.g. 5 s → 5 min, max 6 attempts), then keep the
     item but stop automatic retries (visible as "not yet backed up").
4. Reconcile: when a queued item is recorded, the view's anti-join removes any legacy
   mirror already written for the same dish-day, so a retry can never raise the count.
5. Never retry a `'duplicate'` or a terminal validation failure.

Explicit non-goals: no retry may create a second session, and no retry may run while a
different account is signed in.

---

## 5. B1 rollout and rollback checklist

### 5.1 Preconditions (all required)

- [ ] 0001–0006 applied to the target project (verify `to_regclass('public.cooking_completions')`
      is not null, `select count(*) from supabase_migrations.schema_migrations` matches).
- [ ] 0007 **not** yet applied: `select 1 from supabase_migrations.schema_migrations where version = '0007'`
      returns nothing — and the view definition does not contain `completions`.
- [ ] Backup/PITR snapshot available; migration timing agreed (view replacement takes a
      brief lock).
- [ ] Read-only pre-check recorded per user:
      ```sql
      -- duplicates that B1 will stop counting (informational)
      select count(*) from (
        select user_id, recipe_id, local_date from public.completed_meals
        group by 1,2,3 having count(*) > 1) d;
      -- cross-table pairs (the double writes)
      select count(*) from public.completed_meals m
        join public.cooking_completions c
          on c.user_id = m.user_id and c.recipe_id = m.recipe_id
         and c.local_date = m.local_date;
      ```
- [ ] `supabase/tests/` extended with a 0007 harness (currently missing — §1 condition 1)
      and green locally.
- [ ] Client release containing the union read is either shipped together or held back
      deliberately (old clients are perfectly safe with 0007 applied).

### 5.2 Application order

1. **Server first**: apply `0007_cooking_stats_dedupe.sql`. It is safe for every client
   version: old clients keep writing both tables, and the view dedupes. Statistics
   become correct immediately, including for devices that never update.
2. **Client second** (new build): union read. Optionally ship it with the §3
   compatibility mirror for one release.
3. No data backfill is needed at any step.

### 5.3 Expected before/after statistics

For any user with `n` cross-table pairs, `meals_cooked` drops by exactly `n`, and
`total_saved` drops by the mirrored rows' `savings_inr`. Measured on the Phase 2.6
fixture: 9 → 6 meals and ₹379 → ₹279 for a user with 3 pairs and 1 duplicate legacy
row. Legacy-only users and users with no completions are unchanged. Streaks and
`last_completed_at` are unchanged in every case.

### 5.4 Post-deploy verification (read-only)

```sql
-- contract
select ordinal_position, column_name, data_type
  from information_schema.columns
 where table_schema='public' and table_name='cooking_stats' order by 1;
-- expect exactly: user_id uuid, meals_cooked integer, total_saved integer,
--                 last_completed_at timestamptz, longest_streak integer, current_streak integer

select reloptions from pg_class where relname = 'cooking_stats';
-- expect {security_invoker=true}

-- isolation: run as two authenticated test users and as anon
--   (set role authenticated; set request.jwt.claim.sub = '<uuid>';)
select user_id, meals_cooked from public.cooking_stats;   -- only the caller's row
--   (set role anon) select count(*) from public.cooking_stats;  -- permission denied

-- correctness: totals must equal the pre-check result minus the pairs
select user_id, meals_cooked, total_saved from public.cooking_stats
 where user_id = '<known-user>';
```

Application-level checks: sign in, confirm the Profile "all time" row equals the
pre-check count minus pairs; complete one cook and confirm the number rises by exactly 1;
confirm "Back up now" leaves the number unchanged.

### 5.5 Rollback

1. Re-run the view body from `0003_cooking_stats.sql:62-105`
   (`create or replace view` + `alter view … security_invoker = true`).
2. Verify `pg_class.reloptions` still shows `security_invoker=true` and totals return to
   the pre-migration values (measured in Phase 2.6: back to the original numbers exactly).
3. No data restore, no row repair, no client rollback needed. Rollback is independent of
   the client release: if only the client is rolled back, the view keeps statistics
   correct; if only the view is rolled back, the client still works but the old double
   count returns.
4. Re-applying 0007 after a rollback is safe (verified: idempotent).

### 5.6 Monitoring (first 72 h)

- Any change in `syncError` frequency after deploy (client telemetry already records
  `content_shown`; add nothing).
- Spot-check `cooking_stats` sums against `select count(distinct (recipe_id, local_date))`
  for a handful of users: they should now match.
- Watch for `permission denied` on `cooking_stats` (would indicate a lost
  `security_invoker` or grant).
- Watch insert error rate on `cooking_completions` (unaffected by 0007, but the same
  release window).

---

## 6. Long-term C architecture (proposal only)

**Principle:** one meal, one durable identity, minted on the device, accepted
idempotently by both write paths.

### Schema

```sql
alter table public.completed_meals      add column client_meal_id uuid;
alter table public.cooking_completions  add column client_meal_id uuid;

create unique index cooking_completions_client_meal
  on public.cooking_completions (user_id, client_meal_id)
  where client_meal_id is not null;

create unique index completed_meals_client_meal
  on public.completed_meals (user_id, client_meal_id)
  where client_meal_id is not null;
```

### RPC

```sql
record_cooking_completion(..., p_client_meal_id uuid default null)
```
- `insert … on conflict (user_id, client_meal_id) do nothing` when the id is present;
  fall back to the existing `session_id` gate when it is null (old clients).
- Keep the old signature as an overload so old builds keep working; grant execute on
  both.

### Client

- `MealHistoryEntry.clientMealId: string` (uuid, generated at completion, **persisted**).
- `logCookedMeal` mints it; the RPC sends it; the legacy mirror sends it.
- Offline queue (§4) is keyed by it, so retries and refreshes reuse it.
- `fetchCompletedMeals` merges on `clientMealId` when present, `mealKey` otherwise.

### View

`rec` unions both tables by `client_meal_id` when non-null, and keeps the 0007
dish-day anti-join only for rows where it is null (legacy). That makes the correction
exact for new records and preserves today's behaviour for old ones.

### Compatibility and migration

- Both columns nullable; no backfill required for correctness, only for tidiness.
- Old clients omit the parameter → null → current 0007 rules apply.
- Optional one-off backfill: for each `(user, recipe, local_date)` with exactly one
  completion and one legacy row, copy the completion's id to the legacy row; leave
  ambiguous groups null.
- Rollback: drop the two indexes and the two columns (nullable, unused by the view once
  the old body is restored); RPC overloads can remain.

### Multi-device

Ids are per *meal*, not per recipe-day, so two devices cooking the same dish on the same
day produce two ids and two sessions — correct by construction, with no heuristic
suppression anywhere.

---

## 7. Risks, ranked

| # | Risk | Severity | Likelihood | Mitigation |
|---|---|---|---|---|
| R1 | 0007 applied but no automated 0007 test exists in-repo | **High** (process) | certain | extend `supabase/tests/verify-local.sh` to apply 0007 and assert the cases in §5.4 before any production apply |
| R2 | Old-build devices cannot see new-build RPC-only meals in history (Home vs Profile inconsistency) | **Medium** (UX/data visibility) | high while old builds exist | §3 one-release compatibility mirror |
| R3 | Dish-day heuristic suppresses a genuine second session when only one reached the RPC | **Medium** (undercount by 1) | low | documented; removed by C |
| R4 | Duplicate legacy rows from concurrent syncs bloat `completed_meals` | Low (storage) | medium | view dedupes stats; single-flight sync as a later cleanup |
| R5 | RPC-failed cooks never reach the completion log | Low (log completeness) | medium | §4 durable retry |
| R6 | Union read makes restore depend on `cooking_completions` being queryable | Low | low if A1 holds | precondition A1; optional fallback to legacy on a completions-query error |
| R7 | Client union read deployed against a database missing 0003 | Low | low | precondition check in §5.1 |

---

## 8. Exact approvals required

1. **Add a 0007 migration harness** to `supabase/tests/` (new file + `package.json`
   script) — the only way to satisfy R1.
2. **Apply 0007 to production**, after §5.1 preconditions and the pre-check numbers are
   recorded. This is the migration approval.
3. **Deploy the client union read** (new build). Can be bundled with (2) or delayed; old
   clients are safe with the view alone.
4. **Approve the one-release compatibility mirror** (§3) if any old build remains in the
   field. Without this approval, accept R2 explicitly.
5. **Approve C architecture** (schema + RPC + client + offline queue) as a separate
   project; nothing in it is implemented here.

---

## 9. Review evidence

**Files inspected** (no modifications): `supabase/migrations/0001_ruchi_init.sql`,
`0003_cooking_stats.sql`, `0007_cooking_stats_dedupe.sql`; `src/lib/auth/supabase-data.ts`;
`src/lib/store/index.ts`; `src/lib/store/__tests__/sync.test.ts`,
`session-token-persistence.test.ts`, `src/lib/auth/__tests__/supabase-data.test.ts`;
`src/components/screens/ProfileScreen.tsx`, `HomeScreen.tsx`, `CookingMode.tsx`;
`supabase/tests/verify-local.sh`, `verify-0006.sh`; `package.json`; `README.md`; the full
working-tree diff (`git status`, `git diff`, `git show HEAD:…` for the pre-change
`fetchCompletedMeals`).

**Commands run** (all read-only or local-only): `git status --porcelain`, `git diff`,
`git show HEAD:<file>`, `grep`/`sed` over repo files, `npx tsc --noEmit`,
`npm run lint`, `npm test`. No SQL was executed in this phase; no database was created,
written to or dropped; nothing was applied, committed, pushed or deployed.

**Test results:** TypeScript clean · ESLint clean · 53 test files (52 passed, 1 skipped),
**721 passed / 1 skipped of 722**. Production build was last verified green in Phase 2.6
and was not re-run here to avoid recompiling `.next` under the running dev server.

**Files modified:** none, apart from creating this report.
