# RUCHI M0.3 — SQL and Migration Verification

**Migration under test:** `supabase/migrations/0008_cost_completeness.sql`
**Harness:** `supabase/tests/verify-0008.sh`
**Head:** `9bb67bd0226d3d258589e26681e07a724ae04eb1`
**Date:** 2026-11-28

**Result: 59 assertions, 59 PASS, 0 FAIL, exit code 0.**

```
$ bash supabase/tests/verify-0008.sh
…
ALL 0008 CHECKS PASSED
EXIT=0        PASS=59   FAIL=0
```

Isolation: the script creates a database named `ruchi_verify_0008_$$` on the **local** Postgres
socket, applies the Supabase emulation (`supabase/tests/local_emulation.sql`), runs the
migrations, and drops the database in a `trap cleanup EXIT`. It never reads a connection string
from the environment and contains no project URL or key. No remote system was contacted.

**Existing harness unaffected:** `bash supabase/tests/verify-0007.sh` still passes
(`ALL 0007 CHECKS PASSED`, exit 0) — it applies a fixed list ending at 0007, so its six-column
assertion and ten-argument RPC helper remain correct.

---

## 1. Method

1. Create the throwaway database, apply the emulation, apply `0001→0007`.
2. Assert the baseline view is the 0007 six-column shape, and record the policy and grant counts.
3. **Seed history before 0008** — one RPC completion (ten-argument form) plus its legacy mirror,
   and two legacy-only rows — then snapshot every stored value of those rows and the pre-migration
   aggregates.
4. Apply `0008` with **`psql -1`** (one transaction), then apply it a second time for idempotency.
5. Assert the schema, the view shape, `security_invoker`, the grants, and that every pre-existing
   value is byte-identical with completeness `NULL`.
6. Seed new rows through **both** writers with each of the three completeness states and assert
   the aggregate arithmetic.
7. Assert isolation and anonymous refusal.
8. Roll back to the 0007 view and the 0003 function, assert the old numbers return and that an
   eleven-argument call fails, then re-apply 0008 and assert the verified numbers return.

Step 3 is the only way to *prove* "nothing was rewritten" rather than assert it: the expected
strings are computed before the DDL and compared after.

---

## 2. Coverage against the required checks (mission §10)

| §10 | Requirement | Assertion(s) | Result |
|---|---|---|---|
| 1 | Historical records survive unchanged | `pre-existing completion rows are byte-identical`, `pre-existing legacy rows are byte-identical` | PASS |
| 2 | Historical completeness remains NULL | `all 4 historical rows are NULL completeness (no backfill, no inference)` | PASS |
| 3 | Complete cost rows contribute | `UA complete cost → verified saving → 1\|221\|…\|0\|1` | PASS |
| 4 | Partial cost rows do not contribute | `UB partial cost → nothing verified, full amount unverified → 1\|0\|…\|221\|0` | PASS |
| 5 | Unknown cost rows do not contribute | `UC unknown cost → nothing verified → 1\|0\|…\|221\|0` | PASS |
| 6 | Unverified aggregate preserves the amount | `UH`/`UI`/`UB`/`UC`/`UG` `unverified_saved` equals the exact stored savings | PASS |
| 7 | Cooking counts intact | `UH`/`UI` meals identical to the 0007 view; `UD` accumulates 2 | PASS |
| 8 | Streak calculations intact | `UH`/`UI` streaks identical to the 0007 view; `UD` longest 2; old-client cook still advances a streak | PASS |
| 9 | New RPC signature is unique | `exactly one record_cooking_completion exists` + re-check after re-apply | PASS |
| 10 | Old-client calls still work | `old-client 10-argument call still records the cook` (ten-argument call after the migration) | PASS |
| 11 | Explicit TRUE persists | `11-argument call with TRUE records`, `TRUE is persisted verbatim` | PASS |
| 12 | Explicit FALSE persists | `FALSE is persisted verbatim` | PASS |
| 13 | Explicit NULL remains unverified | old-client row is `NULL` completeness and lands in `unverified_saved` | PASS |
| 14 | Grants and execute permissions | `authenticated retains SELECT on the view`, `anon has no grant`, anonymous read refused, table grants/policies unchanged | PASS |

## 3. Coverage against the migration acceptance criteria (proposal §9)

| ID | Criterion | Result |
|---|---|---|
| A1 | `0001→0008` apply cleanly in order; 0008 re-applies | PASS |
| A2 | Both `cost_complete` columns are `boolean`, nullable, **no default** | PASS |
| A3 | View has 8 columns; ordinals 1–6 identical in name and type | PASS |
| A4 | `security_invoker = true`; `authenticated` SELECT; `anon` refused | PASS |
| A5 | `true` counts, `false` and `NULL` do not; `verified_meals = 1` | PASS |
| A6 | A ten-argument call still succeeds and writes `cost_complete = NULL` | PASS |
| A6b | `pg_proc` count for the name is 1, never 2 | PASS |
| A7 | Eleven-argument `true`/`false` persist; duplicate token returns `'duplicate'` and writes nothing | PASS |
| A8 | `meals_cooked`, `last_completed_at`, `longest_streak`, `current_streak` numerically identical to 0007 | PASS |
| A9 | Existing rows `NULL` afterwards; no `savings_inr`/`cost_inr` value changed | PASS |
| A10 | Legacy-only history still counts, with its completeness respected | PASS (`UF` true → verified; `UI` `NULL` → unverified) |
| A11 | User isolation; identityless session sees nothing; `anon` refused | PASS |
| A12 | Rollback → re-apply returns to the exact verified numbers | PASS |
| A13 | RLS policies and table grants unchanged | PASS (4 policies, 18 grants, identical before and after) |
| A14 | `total_saved = 0` with `verified_meals > 0` is distinct from "no records" | PASS (`UH2`, plus an explicit `verified_meals=0` check on `UF`) |

## 4. Deterministic seed and the arithmetic it proves

Fixed UUIDs and fixed dates; every expected number is arithmetic, not a guess.

| User | Rows | Verified | Unverified | `verified_meals` | Proves |
|---|---|---|---|---|---|
| `UH` (pre-0008) | RPC 10-arg + legacy mirror, cost 82 / delivery 303 | 0 | 221 | 0 | history survives, stays unknown, dedupe intact |
| `UI` (pre-0008) | two legacy-only rows, savings 100 + 50 | 0 | 150 | 0 | migrated history counted, savings unverified |
| `UA` | RPC `true`, 82 / 303 | 221 | 0 | 1 | complete cost is verified |
| `UB` | RPC `false`, 82 / 303 | 0 | 221 | 0 | a floor is excluded but preserved |
| `UC` | RPC 10-arg **after** migration | 0 | 221 | 0 | an old client is safe and unknown |
| `UD` | RPC `true` ×2 on two days | 120 | 0 | 2 | verified rows accumulate; streak 2 |
| `UE` | RPC `true` + legacy mirror of the same dish-day | 221 | 0 | 1 | 0007 dedupe preserved |
| `UF` | legacy-only row stating `true` | 221 | 0 | 1 | Writer B obeys the same rule |
| `UG` | RPC `false` + legacy `true`, same dish-day | 0 | 221 | 0 | the session row wins, so partial governs |
| `UH2` | RPC `true`, cost 200 / delivery 100 | 0 | 0 | 1 | a clamped saving is not a ₹0 claim |
| `UR` | 10-arg call written during the rollback window | 0 | 221 | 0 | rollback-window writes stay unverified |

## 5. The rollback finding (D-13)

The approved design said rollback re-applies 0007's view body verbatim. Applied literally it
**fails**:

```
ERROR: cannot drop columns from view "cooking_stats"
```

`CREATE OR REPLACE VIEW` may append or modify columns but cannot remove them, so an eight-column
view cannot be replaced by a six-column body. The working rollback is:

```sql
drop view if exists public.cooking_stats;             -- terminal read surface: no dependents
-- apply supabase/migrations/0007_cooking_stats_dedupe.sql view body
grant select on public.cooking_stats to authenticated;
revoke all on public.cooking_stats from anon;
```

Dropping the view loses only its grants, which the rollback re-issues. Re-applying `0008`
afterwards works because that direction *appends* columns.

The harness proves the whole sequence: six-column shape restored, pre-0008 totals restored
(`UA` = 221, `UI` = 150), the `cost_complete` column and its recorded values retained, an old
client still recording cooks, an eleven-argument call failing with "function … does not exist",
and every row written during the run still present (6 legacy, 10 sessions).

## 6. Not verified here

| Item | Why | Consequence |
|---|---|---|
| PostgREST argument resolution (named ten vs eleven args) | the emulation exercises PostgreSQL, not PostgREST | must be confirmed on staging before the client release |
| PostgREST schema-cache reload after DDL (D-04) | no Supabase instance | a transient "function not found" is possible; remedy `notify pgrst, 'reload schema'` |
| Behaviour against the real project's data volume | no remote access authorized | arithmetic is row-count independent, but spot-check on staging |
| RLS under real JWT claims | emulated via `request.jwt.claim.sub` | the mechanism is identical; the transport is not |
| `supabase db diff` / `gen types` | no generated types exist; no remote access | regenerate only if the project adopts generated types |
| Migration applied anywhere | **explicitly not authorized** | the file exists and nothing else |

Nothing above is claimed as a pass. The migration is verified as a **local, disposable-database**
artifact, which is the strongest claim this phase is authorised to make.
