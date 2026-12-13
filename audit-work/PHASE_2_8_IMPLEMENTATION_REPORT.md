# RUCHI — Phase 2.8: B1 harness + one-release client compatibility

Local implementation and verification only. No production SQL, no remote database
connection, no migration application, no commit/push/deploy, no new dependency.

---

## 1. Exact files changed

| File | Change |
|---|---|
| `supabase/tests/verify-0007.sh` | **New, executable.** Checked-in 0007 verification harness. |
| `package.json` | +1 script: `"verify:stats": "bash supabase/tests/verify-0007.sh"` (alongside `verify:db`, `verify:ledger`). |
| `src/lib/auth/supabase-data.ts` | `fetchCompletedMeals()` now returns `CompletedMealsResult` = the union entries **plus `legacyKeys`** (keys physically present in `completed_meals`). Added `mapMealRow` split, `CompletedMealsResult`, and a narrowed `DataFailure` return type for `fail()`. `insertCompletedMeals`, `recordCookingCompletion`, `fetchRecentCookedMeals` unchanged. |
| `src/lib/store/index.ts` | `syncMeals()`: mirror eligibility is now legacy-key based (temporary compatibility), with an explicit REMOVE-after-window comment. Nothing else in the file touched. |
| `src/lib/store/__tests__/sync.test.ts` | Compatibility-model mocks (`remoteLegacyKeys`), reworked the 0007 block into 8 tests. |
| `src/lib/auth/__tests__/supabase-data.test.ts` | `legacyKeys` assertions on the union read (4 tests). |
| `audit-work/PHASE_2_8_IMPLEMENTATION_REPORT.md` | This report. |

**Deliberately untouched:** `supabase/migrations/0007_cooking_stats_dedupe.sql` (still
untracked and byte-identical to Phase 2.6), `verify-local.sh`, `verify-0006.sh`,
`src/lib/auth/supabase-auth.ts`, session-token generation/persistence
(`CookingMode.tsx`, `makeSessionToken`, `partialize`), every UI file, and all other
uncommitted auth/Profile/statistics work.

---

## 2. Harness design and invocation

```bash
npm run verify:stats        # or: bash supabase/tests/verify-0007.sh
```

Design mirrors `verify-local.sh` / `verify-0006.sh` exactly:

- **Scratch database** `ruchi_verify_0007_$$` on the local Postgres (17.10), created and
  dropped by a `trap EXIT` that also removes the temp dir. No Supabase project, no
  network, no credentials.
- **Supabase emulation** via the existing `supabase/tests/local_emulation.sql`
  (`auth.users`, `auth.uid()` from `request.jwt.claim.sub`, `authenticated`/`anon`
  roles) — reused, not modified.
- **Migrations** 0001→0007 applied in order through the real files, then 0007 applied a
  second time to prove idempotency.
- **Client posture**: every write runs as the non-owner role `authenticated` with a JWT
  claim in a *committed* transaction (`tx`), i.e. one PostgREST request per call — so day
  N+1 and the view's read genuinely see earlier commits. RPC writes go through
  `record_cooking_completion` (the only completion write path); legacy mirrors go through
  a plain `insert into completed_meals`, which is what `insertCompletedMeals` sends.
- **Rollback** extracts the pre-0007 view body from the committed
  `0003_cooking_stats.sql` with `awk` (from `create or replace view public.cooking_stats as`
  through the `security_invoker` line) rather than duplicating SQL, so rollback is always
  what 0003 actually shipped.
- **Deterministic fixtures**: 5 fixed uuids, fixed dates and savings; every expectation
  is arithmetic, not a guess.

32 PASS/FAIL assertions; exit 1 on any FAIL, like the other two harnesses.

---

## 3. SQL scenarios — expected vs actual

Seeded data (all users distinct, so cross-user aggregates are also isolation checks):

| User | Rows seeded |
|---|---|
| A `1111…` | RPC session `paneer-egg-bhurji` 2026-09-16 (cost 82, delivery 303 → saving 221) **+ legacy mirror of the same meal, 221** |
| B `2222…` | legacy only: `dal-tadka` 09-10 (100), `poha` 09-11 (50) |
| C `3333…` | legacy only: `aloo-paratha` 09-12 at 08:00 and 09:00, 40 each (duplicate upload) |
| D `4444…` | two RPC sessions, `khichdi` 09-13, tokens `tok-ud-1` (60) / `tok-ud-2` (55) |
| E `5555…` | RPC session `upma` 09-14 (15) **+ legacy-only second cook of `upma` that day (15)** |

| # | Scenario | Expected (0007) | Actual |
|---|---|---|---|
| 1 | View contract: 6 columns, names, types, ordinals | `1:user_id:uuid,2:meals_cooked:integer,3:total_saved:integer,4:last_completed_at:timestamp with time zone,5:longest_streak:integer,6:current_streak:integer` | identical |
| 2 | `security_invoker` + grants | `{security_invoker=true}`, `authenticated` SELECT, no `anon` grant | identical |
| 3 | **One RPC completion + its legacy mirror** | 1 meal / 221 / 2026-09-16 / longest 1 | `1|221|2026-09-16|1|0` |
| 4 | **Legacy-only history visible** | 2 / 150 / 2026-09-11 / longest 2 | `2|150|2026-09-11|2|0` |
| 5 | **Duplicate legacy rows collapse** | 1 / 40 | `1|40|2026-09-12|1|0` |
| 6 | **Two distinct sessions, same dish + day** | 2 / 115 | `2|115|2026-09-13|1|0` |
| 7 | **Known partial-RPC dish-day undercount** | 1 / 15 (truth 2 / 30) | `1|15|2026-09-14|1|0`, both physical rows retained (1 legacy, 1 session) |
| 8 | Isolation | A reads only `A:1`, exactly one row; B reads only `B:2` | identical |
| 9 | Anonymous | identityless session 0 rows; `set role anon` → `permission denied for view cooking_stats` | identical |
| 10 | **Rollback to the 0003 view** | A `2|442`, C `2|80`, B `2|150`, E `2|30` | identical |
| 11 | **Re-apply 0007** | A `1|221`, C `1|40`, B `2|150`; `security_invoker` intact | identical |
| 12 | Base tables after all of the above | 6 legacy rows, 4 session rows (nothing rewritten/deleted by a view swap) | identical |

The edge case (#7) is asserted as a PASS on the *documented* undercount, not hidden: the
harness proves the heuristic costs one meal in that shape and that no row is deleted.

---

## 4. Compatibility mirror behaviour

**Eligibility** (`syncMeals`): a local meal is mirrored into `completed_meals` unless the
**legacy table** already holds that dish-day.

```
missingRemotely = history.filter(e => !unionKeys.has(key) || !legacyKeys.has(key))
                      ↑ keeps pre-RPC / offline meals   ↑ new: keeps RPC-recorded meals mirrored
```

`legacyKeys` comes from the same single `fetchCompletedMeals()` call (no extra request, no
schema change): the reader already fetched both tables, so it now reports which keys came
from `completed_meals`. The union read itself is unchanged — one entry per `(recipe, local
day)`, session record winning.

Resulting behaviour:

| Situation | Server rows | Old client reads | Stats |
|---|---|---|---|
| New client cooks (RPC ok) | completion + legacy mirror | sees the meal (legacy) | 1 meal (view dedupes) |
| New client cooks (RPC fails) | legacy mirror only | sees it | 1 meal |
| Offline cook → reconnect | single legacy row, then one per sync (idempotent by read) | sees it | 1 meal |
| Migrated history upload | legacy only | sees it | 1 meal each |
| Already-mirrored meal | nothing new (`legacyKeys` contains it) | sees it | 1 meal |

Why this is safe: `completed_meals` and `cooking_completions` have no `UPDATE`/`DELETE`
path in the client, so the extra mirror rows cannot overwrite anything; the view reads a
legacy row as the mirror of the session on the same dish-day, so the mirror cannot inflate
`meals_cooked`/`total_saved`. The extra rows are storage-only until the window closes.

**Removal is explicit in source** (`src/lib/store/index.ts`, above `missingRemotely`):
the comment marks the block `TEMPORARY cross-version compatibility measure (one release
only)` and states the removal condition — restore `!remoteKeys.has(...)` after the
old-client support window ends.

---

## 5. Test results and commands

| Command | Result |
|---|---|
| `bash supabase/tests/verify-0007.sh` (new) | **32/32 PASS**, exit 0 — run twice, identical |
| `npm run verify:db` (0001) | ALL CHECKS PASSED, exit 0 |
| `npm run verify:ledger` (0006) | ALL 0006 CHECKS PASSED, exit 0 |
| `npx tsc --noEmit` | clean, exit 0 |
| `npm run lint` | no warnings or errors, exit 0 |
| `npm test` | 53 files (52 passed, 1 skipped), **725 passed / 1 skipped of 726**, exit 0 |
| `npm run build` | **not run** — see limitations |

Test delta: 721 → 725 passing. The `double-write guard` block (4 tests modelling the
previous B1 decision) became `one-release compatibility mirror` (8 tests):
RPC-recorded meal is mirrored once and is idempotent on the next sync · legacy-table
meals are never re-mirrored · a legacy-only reader sees the new build's cook · offline
reconnect uploads once · duplicate remote rows collapse · a mirrored copy adds no second
history row · a second genuine session writes no extra legacy row · RPC-failure fallback
(retained). `supabase-data.test.ts` now asserts `legacyKeys` reports the legacy table
only, in all four union-read cases.

Harness cleanup verified: `select datname from pg_database where datname like 'ruchi_verify%'`
returns nothing after the runs; the temp dir is removed by the same trap.

---

## 6. Known limitations

1. **`npm run build` was not run.** The dev server is live on `http://localhost:3100`
   (pid 50972, registered preview); `next build` rewrites `.next` and takes the dev server
   to a 500 until restarted, as documented in Phase 2.6/2.7. The change is library-only
   (types + one predicate), `tsc --noEmit` is clean, and the last full production build was
   green in Phase 2.6 — treated as historical evidence, not as this phase's verification.
   The dev server was re-checked afterwards: `GET /` → 200.
2. **The old client's code path is not executable here** — that build isn't in this
   workspace. Its read path is modelled honestly two ways: the SQL harness proves a
   legacy-only row is what the 0003 view sees and counts, and the store test asserts the
   mirror row is exactly what `insertCompletedMeals` sends to `completed_meals` (the only
   table an old build reads). Nothing claims the old binary was run.
3. **Client-side two-sessions collapse.** `mealKey` is `(recipe, local day)`, so two
   genuine sessions of one dish on one day remain one local history entry — pre-existing
   behaviour, unchanged by this phase; the server view (and the harness) keeps 2. Asserted
   explicitly in the suite rather than papered over.
4. **`completed_meals` grows again during the window.** That is the intended cost of
   compatibility; statistics are unaffected because 0007 dedupes on read.
5. **Duplicates are still possible** when two devices mirror the same meal concurrently
   (no unique index on the legacy table). Handled on read by `distinct on` in the view and
   by `freshLocally` dedupe on the client; a unique index belongs to the C architecture.
6. **Production is unverified** — no linked project, no remote query (out of scope).
7. The mirror is idempotent *by read*, not by a database constraint: a retry that races
   its own read could still write one duplicate row, which the view collapses.

---

## 7. Production untouched

No production SQL, no remote connection, no `supabase link`, no migration applied
anywhere, no secret or credential file read. Every SQL statement in this phase ran inside
a `ruchi_verify_0007_<pid>` database created and dropped by the harness on the local
machine. `supabase/migrations/0007_cooking_stats_dedupe.sql` is unchanged (still
`?? ` untracked, as it was). Nothing was committed, pushed or deployed, and no dependency
was installed.

---

## 8. Remaining approvals before production rollout

1. **Apply 0007 to production** — now gated by a checked-in harness, but still requires
   the §5.1 preconditions from Phase 2.7 (0001–0006 applied, 0007 absent, backup taken,
   duplicate pre-check numbers recorded) run by an authorised operator.
2. **Deploy the client release containing the compatibility mirror + union read.** Ship
   together, or the mirror alone is harmless but unnecessary.
3. **Record the old-client support window end date**, which is the trigger (and the only
   approval needed) for deleting the compatibility block and returning eligibility to the
   union read.
4. **Post-deploy verification** as specified in Phase 2.7 §5.4 (column contract,
   `security_invoker`, two-user isolation + anon denial, per-user totals vs the pre-check).
5. C architecture (per-meal id) remains a separate, unimplemented project.
