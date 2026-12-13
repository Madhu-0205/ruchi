# RUCHI — Cooking data integrity investigation (Phase 2.5)

Investigation only. No schema, RPC, sync or auth change was made for this document,
no SQL was executed against the project database, no record was modified, and
nothing was committed or deployed.

> **Working-tree note, disclosed up front.** The immediately preceding task
> ("fix the server double count") already produced an uncommitted candidate
> correction in the working tree: migration `supabase/migrations/0007_cooking_stats_dedupe.sql`
> and a union read in `fetchCompletedMeals()`. It has **not** been applied to
> Supabase. This document evaluates that direction as option B below and asks
> for a decision before anything further is done. Nothing has been reverted.

---

## 1. The write lifecycle, end to end

### 1.1 Call graph

```
CookingMode (per recipe screen)
  :116  useEffect → beginCookingSession()          // one random token per mount
  :229  finishCook()
  :230    if (!recipe || celebrated) return        // UI-level single-fire guard
  :231    setCelebrated(true)                      // set synchronously, before writes
  :235    logCookedMeal({recipe, nutrition, cost, deliveryCompareCost})

store.logCookedMeal                                   src/lib/store/index.ts:541
  :547-551  find existing history row for (recipeId, local day)
  :552-556  replace it, else prepend            → zustand persist writes localStorage
  :557      mirrorLastActionToServer()          (last_action only, not a meal)
  :559-561  if signed in: token = cookingSessionToken ?? makeSessionToken()
  :564-577  void recordCookingCompletion({ token, recipe, cookedAt, ... })  ← fire & forget
              .then(r => {
  :578-579      await syncMeals(get)             // runs whether the RPC succeeded or not
  :580-583      if (!ok) syncError = true; return
  :585-590      fetchCookingStats() + fetchRecentCookedMeals(8)
              })

server: record_cooking_completion()                  0003_cooking_stats.sql:135
  :163    session_id = 's_' || auth.uid() || ':' || token
  :166    insert … on conflict (session_id) do nothing   // unique, 0003:51
  :176    if not inserted → return 'duplicate'
  :181-201  advance cooking_streaks for p_local_date

store.syncMeals                                       src/lib/store/index.ts:324
  :328    remote = await fetchCompletedMeals()        // the read that decides everything
  :343-345  missing = local history rows whose (recipe, local day) is not remote
            → insertCompletedMeals(missing)
              → INSERT INTO completed_meals            (supabase-data.ts:150)
  :346-349  recordStreakDay() per migrated meal        (legacy RPC, 0001)
  :353-361  pull cloud-only rows into local history
  :370    cloudSyncAt = now

Sync entry points: sign-in / session restore (`handleSignedIn`, index.ts:465),
the Profile "Back up now" button (`syncNow`, index.ts:846), and after each cook
(index.ts:579).
```

There is **no write queue**: `recordCookingCompletion` is `void`ed, not awaited by
the caller, not persisted, and not retried. `syncMeals` is the only background path
and it is re-entrant — two callers can be inside it concurrently.

### 1.2 Sequence — one healthy signed-in cook (pre-fix behaviour)

```
CookingMode      Store                 Supabase                       UI
    │ finishCook()  │                      │                            │
    ├───────────────► logCookedMeal        │                            │
    │               │ history += meal      │                            │
    │               │ (localStorage)       │                            │
    │               ├─ RPC record_cooking_completion ─►                 │
    │               │                      │ cooking_completions += 1   │
    │               │                      │ (session_id unique)        │
    │               ◄──────────────── 'recorded' ──────────────────────┤
    │               ├─ syncMeals ──────────►                           │
    │               │   fetchCompletedMeals() → completed_meals (EMPTY for this meal)
    │               │   missing = [this meal]                          │
    │               ├─ INSERT completed_meals ─────► completed_meals += 1  ← DUPLICATE
    │               │   fetchCookingStats() ──────►                    │
    │               │                      │ cooking_stats = 2 meals   │
    │               │                      │ (union of both tables)    │
    ◄───────────────┤ cloudStats.mealsCooked = 2 for ONE cook           │
```

---

## 2. Exact source of the duplicate

**Confirmed, deterministic, and not a race: one meal, two tables, by design.**

`syncMeals` decided what to upload by reading **only** `completed_meals`
(`index.ts:328`, pre-change), while `logCookedMeal` had just written the same meal
to `cooking_completions` through the RPC (`index.ts:564`). Because the RPC row is
invisible to that read, every signed-in cook was classified as "missing remotely"
(`index.ts:343`) and mirrored into `completed_meals` (`index.ts:345`).
`cooking_stats` then summed both tables with `union all` (`0003:62-69`).

Two data-model facts make this structural rather than incidental:

1. **`completed_meals` has no uniqueness** — only `completed_meals_user_recent_idx`
   on `(user_id, completed_at)` (`0001:53`). `INSERT` cannot be idempotent.
2. **The two tables have no shared identity.** `completed_meals` rows are keyed by
   generated uuid; `cooking_completions` rows carry `session_id`/`session_token`.
   Neither references the other. The only join available is a heuristic
   `(user_id, recipe_id, local_date)`.

A third, quieter asymmetry: `session_token` is **in-memory only** —
`cookingSessionToken` is absent from `partialize` (`index.ts:885-900`) and is set
only by `beginCookingSession()` on mount (`index.ts:752`, `CookingMode.tsx:116`).
It is the *only* true idempotency key the product has, and it does not survive a
reload.

---

## 3. Duplicate behaviour per scenario

Legend: **C** = confirmed from code, **S** = suspected/conditional, **N/A** = the
path does not exist.

| Scenario | Duplicate? | Evidence |
|---|---|---|
| **Normal completion, signed in** | **C — yes, always** | RPC row + legacy mirror row for the same meal; view unions both. `index.ts:564` then `:578` → `:328`, `:343-345` |
| **Double-click / repeated completion** | **C — UI prevents it; store does not** | `finishCook` sets `celebrated` synchronously (`CookingMode.tsx:230-231`) so a second click is a no-op. Called twice programmatically: local history stays one row (`:547-551`), RPC returns `'duplicate'` for the same token, but both `syncMeals` runs can read *before* either insert → two `completed_meals` rows. No unique index to stop it (`0001:38-54`) |
| **Network failure, then retry** | **C — yes, cross-table** | `syncMeals` runs before `r.ok` is checked (`:578-580`); if PostgREST is reachable but the RPC is not, the legacy row lands while the RPC later succeeds on the same token → both tables hold the meal |
| **App refresh mid-sync** | **C — conditional duplicate** | Local history is persisted synchronously, the token is not. If the RPC committed before unload, boot → `handleSignedIn` → `syncMeals` (`:465`) sees nothing in `completed_meals` and inserts a legacy copy. If the RPC did not commit, the meal exists only in `completed_meals` — no duplicate but the session log now has a permanent hole |
| **Offline completion → reconnect** | **C — no duplicate, but a coverage gap** | RPC fails, legacy insert fails too (same network); on reconnect `syncNow` (`:846`) writes the legacy row. Nothing ever retries the RPC: `void`ed call, no queue, token lost on reload. The completion log can never contain that meal |
| **Duplicate queue processing** | **N/A** | There is no queue and no persisted pending-write set. `void recordCookingCompletion(...)` is fire-and-forget (`:564`) |
| **Historical migrated records** | **S — conditional double count** | Anonymous history is uploaded once to `completed_meals` (deduped by `(recipe, day)` against the remote set). Cook the *same dish again* the same day and the local record is replaced (no second legacy row), but the RPC writes a completion → view counts 2 for one visible meal |
| **Two devices, same account, same dish, same day** | **S** | Each device writes its own completion (different tokens) → 2. Each device also mirrors to legacy → `completed_meals` grows 2 rows with the same dish-day (no uniqueness). View counts 4 pre-fix |

**Why timestamps and recipe IDs are not a session identity** (as the brief warns):
`completed_at` differs by construction between the two writes (client clock for the
RPC, ISO of the same `cookedAt` for the legacy row — close but not guaranteed equal),
and `(recipe_id, local_date)` deliberately collapses two genuine sessions of the same
dish on one day. Anything keyed on them silently merges distinct meals or misses
duplicates depending on clock skew. Only `session_id` identifies a *session*; the
product has no identifier for "this logical meal" that spans both tables.

---

## 4. Options

### A — `cooking_completions` authoritative for new records; `completed_meals` legacy-only

Stop writing `completed_meals` for any meal the RPC recorded; keep reading it for
pre-RPC history (and for clients on old builds).

| Axis | Assessment |
|---|---|
| Data loss | None — no rows deleted; the write simply stops. A cook whose RPC fails would need the legacy mirror kept as a fallback, or it is lost until a retry path exists |
| Migration impact | None server-side. Client-only change |
| Backward compatibility | **Weak alone**: an app build that predates the RPC, or a session where the RPC failed, still writes `completed_meals` only. The old view (and any client reading only legacy) then sees two different histories |
| Offline sync | Unchanged (still local-first), but it removes the only fallback that currently preserves RPC-failed meals |
| RLS | None — same grants, fewer inserts |
| Rollback | Revert one client file; legacy writes resume |

### B — dedupe `cooking_stats` on a reliable identity or mapping

Two variants:

- **B1, table mapping (what `0007` does):** read `completed_meals` once per
  `(user_id, recipe_id, local_date)` and only when no completion exists for that
  dish-day.
- **B2, true identity:** add a nullable `session_token` to `completed_meals` with a
  partial unique index, so the mirror and the RPC share one idempotency key and the
  view can dedupe exactly.

| Axis | B1 | B2 |
|---|---|---|
| Data loss | None; rows kept, only the read changes | None; one nullable column, old rows stay null |
| Migration impact | View replacement only (`create or replace`), no table change | Table + index + backfill policy (nulls stay null) |
| Backward compatibility | Good: old clients keep writing legacy rows and are absorbed | Good, but old clients cannot send a token → those rows remain token-null and fall back to B1 rules |
| Offline sync | No effect | No effect (token would need to persist across reload to help) |
| RLS | None; must re-assert `security_invoker` after replacing the view | None; column inherits table policies |
| Rollback | Re-apply the 0003 view body; no data to undo | Drop index + column; safe, nothing depends on it |
| Residual risk | **Merges two genuine sessions of one dish on one day when only one of them reached the RPC** (under-count by 1) | None from the mapping, but requires a client change to send the token, and does not fix rows already written |

### C — another explicit idempotency strategy

Move completions to a single upsert path keyed on a **persisted client meal id**:
generate a uuid per logical completion (`crypto.randomUUID()`), persist it with the
local history entry, send it as the RPC's idempotency key, and use the same value as
the legacy row's primary key. Then one meal has one durable identity across reloads,
retries and tables.

| Axis | Assessment |
|---|---|
| Data loss | None, but existing rows have no such id — needs a backfill or a documented legacy window |
| Migration impact | Largest: persisted field in `MealHistoryEntry`, a column on both tables (or a mapping table), an RPC signature change |
| Backward compatibility | Old clients keep writing unkeyed rows; they must remain readable (B1 stays as the compatibility floor) |
| Offline sync | **Best** — the token survives reload, so an offline cook can be retried safely and lands exactly once |
| RLS | None beyond existing policies; the RPC signature change needs a new `grant execute` |
| Rollback | Harder: RPC overload and column must both be reverted; the extra column can stay nullable and unused, making the rollback effectively free |

---

## 5. Recommendation

**B1 now, C as the durable fix, A as a client-side tightening — in that order.**

- B1 is the only change that fixes the numbers already stored, needs no table
  mutation, is idempotent to apply, and has a one-statement rollback. It is the
  minimum safe correction.
- A alone is wrong today: it removes the fallback that preserves RPC-failed meals
  and leaves old builds writing into a table nothing reconciles.
- C is the correct long-term model because `session_token` is the only real session
  identity and it must survive a reload. It is a bigger change (RPC signature,
  columns, persisted field) and should be scheduled, not improvised.

**Residual risk of the recommendation, stated plainly:** B1 maps a completion to a
legacy row by `(user, recipe, local day)`. If one dish is cooked twice in a day and
only one of those sessions reached the RPC, the other legacy row is suppressed and
all-time under-counts by one. That is strictly better than the current guaranteed
over-count of every single cook for every signed-in user, and C removes it.

---

## 6. Safe migration and rollback plan

### If B1 is approved (migration 0007, already drafted)

1. **Pre-check on production, read-only:**
   ```sql
   select count(*) as duplicate_dish_days from (
     select user_id, recipe_id, local_date
       from public.completed_meals
      group by 1,2,3 having count(*) > 1
   ) d;
   select count(*) as pairs from public.completed_meals m
     join public.cooking_completions c
       on c.user_id = m.user_id and c.recipe_id = m.recipe_id
      and c.local_date = m.local_date;
   ```
   These two numbers are what the migration will stop counting; record them first so
   the post-deploy totals are explainable.
2. Apply in a transaction; `create or replace view` takes a brief lock but rewrites
   no rows. Re-assert `security_invoker = true` afterwards (in the file).
3. Verify: `select meals_cooked, total_saved from public.cooking_stats` per affected
   user matches the corrected expectation; check a user with only legacy rows is
   unchanged.
4. **Rollback:** re-run the `cooking_stats` view body from `0003:62-104` (a single
   `create or replace view` + `alter view … set (security_invoker = true)`). No data
   to restore — the migration only changed how rows are read.

### Client side (the union read)

Independent of the view, and safe in either order. Reverting it simply restores the
legacy double write; the view still controls the statistics. Keep both only if the
team accepts the dish-day mapping; otherwise ship B1 alone and leave the client
reading `completed_meals` + a follow-up union later.

### If C is approved later

Add nullable `session_token` to `completed_meals` with
`create unique index … on (user_id, session_token) where session_token is not null`,
add the field to `MealHistoryEntry` (persisted), pass it to both write paths, keep B1
as the fallback for token-null rows, and leave the column in place on rollback.

---

## 7. Required tests

Already possible with the current architecture (no DB mutation needed):

| Test | What it proves |
|---|---|
| RPC-per-session idempotency (unit, mocked RPC) | two completions with one token produce one row; a second token produces two |
| `syncMeals` does **not** upload a meal present only in `cooking_completions` | the cross-table duplicate cannot be recreated (needs the union read, B1 client half) |
| `syncMeals` **does** upload a meal whose RPC failed | no data loss when the session log is unreachable |
| Two concurrent `syncMeals` calls with an empty remote set | currently writes two legacy rows — documents the race A/B1 must not reintroduce |
| View semantics (SQL, scratch DB) | completion + legacy copy of one dish-day counts once; two completions count twice; legacy duplicates collapse; streaks and `last_completed_at` unchanged; `security_invoker` preserved |
| Refresh mid-cook | a re-mount mints a new token — proves the identity loss that motivates C |
| Local week vs server all-time for a fixture set | the two surfaces agree after the fix, and diverge only for the documented two-sessions-one-dish case |

---

## 8. Signed-in Profile verification

Still unavailable. The browser profile holds no Supabase session
(`localStorage` = `ruchi.store.v1`, `ruchi.analytics.v1`, `ruchi.content.v1`; no
`auth-token`), and `account` is deliberately excluded from persisted state
(`index.ts:885-900`), so it cannot be seeded. No credential or session token was
requested, fabricated or used. The signed-in Profile remains verified statically
only.

---

## 9. Decision requested

1. Approve **B1** as the corrective migration (0007 is drafted and verified on a
   scratch PostgreSQL 17 database; not applied to Supabase).
2. Approve the **client union read** that stops the legacy mirror for RPC-recorded
   meals, or ask for it to be reverted until C lands.
3. Decide whether **C** (persisted per-meal idempotency key) is scheduled next; until
   then, the dish-day mapping is the accepted residual risk.

---

# Phase 2.6 — B1 approved: review and verification record

## Phase A — pre-implementation review (passed)

| Check | Result |
|---|---|
| 0007 read in full | Yes — comments, both CTEs, unchanged `dated`/`islands`/`spans`/`per_user`, `alter view … security_invoker` |
| Diff vs 0003 | Only `rec` and its inputs changed (`completions`, `legacy`, anti-joined `rec`). `dated`, `islands`, `spans`, `per_user` are byte-identical |
| Output columns | Identical, verified by `information_schema.columns` before and after: `user_id uuid, meals_cooked integer, total_saved integer, last_completed_at timestamptz, longest_streak integer, current_streak integer`, same ordinals |
| `security_invoker` | Re-asserted in the file; `pg_class.reloptions = {security_invoker=true}` before and after |
| RLS | No grant, policy or ownership statement in 0007. Verified live with a stubbed `auth.uid()`: caller sees only their row; `anon` gets `permission denied for view cooking_stats` — identical under 0003 and 0007 |
| Streaks / last completion | `dated→spans→per_user` untouched. Measured: longest 5, current 0, `last_completed_at 2026-09-17` before and after |
| Heuristic suppression | **Yes, one case** — documented in the migration and quantified below |
| Client union read | Changes what "already synced" means; see Phase C |

## Phase B — the correction

`supabase/migrations/0007_cooking_stats_dedupe.sql` (unchanged in intent; the
edge-case comment was added). Measured on a scratch PostgreSQL 17 database built
from the real `0001` and `0003` files, two users plus an edge-case user:

| Metric (user A) | 0003 | 0007 |
|---|---|---|
| meals_cooked | 9 | **6** |
| total_saved | ₹379 | **₹279** |
| longest / current streak | 5 / 0 | 5 / 0 |
| last_completed_at | 2026-09-17 | 2026-09-17 |
| legacy rows / session rows stored | 6 / 4 | 6 / 4 (untouched, md5 of legacy content identical) |
| legacy-only user (B) | 1 / ₹20 | 1 / ₹20 |
| two sessions, same dish, same day (via the real RPC) | 2 | 2 (preserved) |

**Documented undercount edge case.** User C: same dish cooked twice on one local
day, where only one cook reached the RPC (the other exists as a legacy row because
its RPC failed). Truth 2 meals / ₹30; 0007 reports **1 / ₹15**. Rows are intact —
only the read merges them. This is the accepted cost of a dish-day mapping; the
long-term (C) fix removes it.

## Phase C — client synchronization review

The change does **not** stop legacy writes. It changes the question `syncMeals`
asks: "is this meal already remote?" now reads both stores.

| Scenario | Outcome | Evidence |
|---|---|---|
| RPC success | one record (completion); no legacy mirror | `sync.test.ts` "does not mirror a meal the session log already holds" |
| RPC failure | legacy mirror preserves the meal | `sync.test.ts` "still preserves a meal whose session RPC failed" |
| Offline cook | nothing uploaded; local row kept; reconnect uploads once | `sync.test.ts` "recovers an offline meal on reconnect, exactly once" |
| App refresh | history persisted, token not — assert in `session-token-persistence.test.ts` | token absent from the persisted slice; a new mount mints a new token |
| Concurrent sync | both writers may insert the same dish-day (no unique index); the read collapses them and the view counts one | `sync.test.ts` "collapses duplicate rows the server may hold into one local meal"; 0007 `legacy` CTE |
| Repeated sync | idempotent | same test, second `syncNow` writes nothing |
| Old client | keeps working: writes legacy rows, reads legacy rows; those rows still count once | 0007 anti-join + `distinct on` |

One hardening added while proving the merge: `syncMeals` now also de-duplicates
`freshLocally` by `mealKey` (`src/lib/store/index.ts`), so a duplicated remote list
cannot append two local history rows even if a future reader loses the dedupe.

**Known cross-version gap (not a record loss):** a device still running a build that
reads only `completed_meals` will not see meals cooked by a new build on another
device, because the new build no longer mirrors them. Its own cooks, and every row
already stored, are unaffected; upgrading closes the gap.

## Phase D — tests

`npx tsc --noEmit` clean · `npm run lint` clean · `npm test` **722 tests (721 passed, 1 skipped)** · `npm run build` compiled.

Added in this phase: offline→reconnect recovery; duplicate-remote collapse;
`session-token-persistence.test.ts` (token never persisted, unique per session).
SQL verification ran entirely on the scratch `ruchi_stats_check` database, which was
dropped afterwards. No production SQL was executed.

## Phase E — rollback (verified)

Re-applying the `0003` view body (`0003_cooking_stats.sql:62-105`) restores the old
numbers exactly — measured: user A back to 9/₹379, user C back to 2/₹30, and
`security_invoker` survives the replace. 0007 itself is a `create or replace view`
plus an `alter view … set`, so it can be re-applied or rolled back repeatedly with no
data migration and no risk to stored rows.
