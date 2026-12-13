# RUCHI M0.3 — Independent Implementation Review

**Review type:** strict, read-only, independent. The implementation reports were treated as
claims to test, not as evidence.
**Subject:** M0.3 server-side savings integrity (`0008_cost_completeness.sql` + client contract)
**Branch / HEAD at review start:** `main` / `9bb67bd0226d3d258589e26681e07a724ae04eb1`
**`git status --short` at review start:** 347 entries
**Date:** 2026-11-28

---

## 0. Method

1. Re-read the four approved design documents, then the four implementation reports, and recorded
   every falsifiable claim.
2. Read the actual artifacts: the migration, both writers, both readers, the selector, the render
   gates, both test harnesses, the M0.2-era code that the new contract depends on.
3. Re-derived the aggregate's arithmetic from the SQL by hand, including the cases the harness
   does not seed (negative savings, NULL savings, empty aggregates).
4. Searched the whole tree for every money-claim surface, not just the ones the reports list.
5. Re-ran the read-only checks independently: `tsc`, targeted Vitest, the full Vitest suite four
   times, `verify-0008.sh`, `verify-0007.sh`.
6. Checked Git scope and confirmed nothing outside the declared file set carries the new
   identifiers.

Nothing was modified. No migration was applied to any persistent schema. No remote system was
contacted. The only databases touched were the throwaway ones the two harnesses create and drop
themselves (fresh name per run, `trap cleanup EXIT`, local socket only) — isolation verified by
reading both scripts before running them.

---

## A. Completeness contract — PASS

**Both writers.** Writer A (`0008_cost_completeness.sql:126-129`) inserts `p_cost_complete`
**verbatim** into `cost_complete`; there is no `coalesce` anywhere on that expression, so `NULL`
survives as `NULL`. Writer B (`supabase-data.ts:202`) spreads the key **only** when
`typeof e.costComplete === "boolean"`, so an unknown value omits the column and the row stays
`NULL`. Neither path can produce `true` from an absent value.

**RPC payload.** `supabase-data.ts:357-359` omits `p_cost_complete` entirely when the input is not
a boolean. This is a deliberate improvement on the approved proposal, which said to pass
`costComplete === true` — that would have collapsed *unknown* into *known partial*, destroying a
distinction mission §3 requires. **The deviation is correct and strengthens the contract**; I
verified the only production caller (`store/index.ts:1167`) passes `full.costComplete`, which
`CookingMode.finishCook()` always sets to a boolean (`CookingMode.tsx:307`), so behaviour is
identical where it matters.

**Row mapping.** `mapMealRow` (`supabase-data.ts:222`) restores the marker only when the row
carries a boolean; a legacy row therefore has **no** `costComplete` property rather than a
fabricated one. Both readers (`fetchCompletedMeals`, `fetchRecentCookedMeals`) go through it.

**Client response.** `fetchCookingStats` (`:390-393`) spreads `verifiedMeals` / `unverifiedSaved`
only when the response column is non-null. `verified_meals = 0` is preserved as `0` (meaningful);
a missing key stays `undefined`. `?? 0` was correctly avoided — that single choice is what keeps
"cannot verify" from becoming "verified zero".

**Three states stay distinct end to end.** `true` / `false` / absent survive: RPC parameter →
column → view predicate → client field → selector branch. No stage normalises.

Two independent confirmations: the 12 payload/mapping tests in `supabase-data.test.ts:505-666`, and
SQL rows `UA`/`UB`/`UC`/`UF` in the harness.

---

## B. RPC compatibility — PASS in PostgreSQL, NOT VERIFIED through PostgREST

**Signatures.** Only two ever existed: 0003's ten-argument form, and 0008's eleven-argument form.
Argument order is identical for the first ten; `p_cost_complete` is appended with
`default null` (`0008:90`), which is what lets a ten-argument call resolve.

**`drop` before `create` (`0008:71-75`).** Both known signatures are dropped with their exact type
lists, then one function is created. `CREATE OR REPLACE` could not have added the parameter, and
coexistence would make a ten-argument call ambiguous ("function is not unique") — a total write
outage. The harness asserts `pg_proc` count = 1 both after the migration and after re-apply, and
performs a real ten-argument call (`verify-0008.sh:251-253`, `:263-270`).

**Security posture preserved.** `language plpgsql`, `security definer`,
`set search_path = public`, the `auth.uid()` gate, the `s_v_user:token` derivation, the
`on conflict (session_id) do nothing` idempotency and the `is not true` check on `RETURNING` are
byte-identical to 0003. I diffed the bodies statement by statement; the only additions are the
parameter and the inserted column.

**Grants.** `grant execute … to authenticated` is re-issued for the new signature (privileges died
with the dropped function), and `revoke … from anon` + `revoke … from public` follow
(`0008:162-170`).

> **Correction to my own prior assumption, recorded because it changes the meaning of that revoke.**
> New functions receive `EXECUTE` to `PUBLIC` by default. 0003's `revoke … from anon` did **not**
> remove that default, so `anon` could still *reach* the function pre-0008 (it would then raise
> `authentication required`, but it was not refused by the privilege system). 0008's
> `revoke … from public` therefore **closes a latent 0003 gap** rather than narrowing a working
> path. The consequence to check is the mirror image: a role that is neither `authenticated` nor
> the owner — notably `service_role` — now loses `EXECUTE` unless it holds an explicit grant.
> No in-repo caller is affected: the only caller of this RPC is the browser client acting as
> `authenticated` (`supabase-data.ts:343`); the service-role client is used for table reads in the
> notification cron (`app/api/notifications/run/route.ts:29-41`) and never for this RPC. See F-01.

**Old clients.** Two paths, both safe and both tested:
- ten-argument RPC → `cost_complete = NULL`, cook recorded, streak advanced
  (`verify-0008.sh:263-272`);
- `completed_meals` insert without the column → `NULL` (rows `UH`/`UI`, seeded pre-migration and
  asserted NULL afterwards).
A NULL row is excluded from `total_saved` by the view predicate, so an old client can never become
eligible for a verified saving.

**Not verified:** PostgREST's resolution of ten named arguments against an eleven-parameter
function with a default, and the schema-cache reload after DDL. The emulation exercises
PostgreSQL. **I claim no PostgREST compatibility.**

---

## C. Aggregate correctness — PASS (re-derived by hand)

`0008:177-249`. My independent derivation, case by case:

| Case | Expression | Result |
|---|---|---|
| **Complete** (`true`, savings 221) | `case when true then greatest(0,221) else 0 end` | 221 → `total_saved`; `verified_meals` +1 |
| **Partial** (`false`, savings 221) | first `case` → 0; second → 221 | `total_saved` 0; `unverified_saved` 221 |
| **Historical** (`NULL`, savings 221) | `NULL is true` → false; `NULL is not true` → true | `total_saved` 0; `unverified_saved` 221 |
| **Zero saving** (`true`, delivery < cost) | generated `greatest(0, 100-200)` = 0 | `total_saved` 0; **`verified_meals` 1** — the distinction the mission requires |
| **Negative** (`false`/`NULL`, savings −50) | `greatest(0,-50)` = 0 in **both** aggregates | contributes 0 to both; cannot corrupt a total |
| **NULL savings** (theoretically) | `greatest(0, NULL)` = NULL inside a `CASE` arm | `sum` skips NULL → no contribution |
| **Empty** (no rows) | `group by user_id` yields no row | no view row at all; client gets `null`, selector → `none` |
| **Duplicate** | `distinct on (user_id, recipe_id, local_date)` + `not exists` against `completions` | one meal; the session row wins (§ dedupe below) |
| **Two real sessions, same dish/day** | distinct `session_id`s both survive `rec` | counted twice — unchanged from 0007 |

**Split is exhaustive and non-overlapping.** `total_saved + unverified_saved` = Σ `greatest(0,
savings_inr)` over all `rec` rows exactly, because the two predicates (`is true` / `is not true`)
partition the rows. No row is double-counted across the two columns.

**Counts, streaks, timestamps unchanged.** `meals_cooked` = `count(*)`, `last_completed_at` =
`max(completed_at)`, `longest_streak`/`current_streak` from the untouched `dated`/`islands`/`spans`
CTEs. I compared the 0007 and 0008 bodies: the ONLY differences are the two `cost_complete`
projections and the two appended columns. The harness asserts the four non-money fields against
pre-migration values.

**Column types.** `count(*) filter (…)::int` yields `integer`; the harness's `EXPECTED_SHAPE`
asserts `verified_meals:integer` and `unverified_saved:integer`, which passed — so the cast binds
to the aggregate, not a row value.

**Dedupe preserved.** The `legacy`/`rec` CTEs are character-for-character 0007's, plus one
projected column. Rows `UE` (session + mirror = 1 meal), `UG` (partial session + `true` mirror →
the session governs) and `UD` (two sessions = 2) confirm it.

---

## D. Historical data — PASS

`ADD COLUMN` of a nullable column writes no row. The migration contains **no** `UPDATE`, `DELETE`,
`DEFAULT`, or inference rule; I searched the file for each. The harness seeds its history *before*
applying 0008 and compares a pre-captured snapshot afterwards, which is the only way to prove
"nothing was rewritten" rather than assert it — it passes.

`unverified_saved` is mapped into `CookingStatsRow.unverifiedSaved` (`supabase-data.ts:311-313`,
`:392-394`) and returned by the selector as `unverifiedOnly`. **No consumer renders it**: the only
two money surfaces gate on `savings.kind === "verified"`, and Profile converts anything else to
`0`. Grep for `unverifiedSaved` finds the type, the mapper and the tests — no component. See F-08
for the residual (convention-enforced, not type-enforced).

---

## E. UI integrity — PASS on the aggregate claim; one dead bypass found

Every money claim in the tree, located independently (grep for `₹`, `kept in your pocket`,
`estimated saved`, `saved`, `savedNow`, `defensibleSavings`, `keptInPocket`):

| Surface | Gate | Verdict |
|---|---|---|
| Home hero "₹X kept in your pocket" (`HomeScreen.tsx:551-556`) | `savings.kind === "verified"` | correct; the "N meals down" suffix is now gated separately so meal copy is not lost |
| Home strip "₹X / estimated saved" (`:630-637`) | `savings.kind === "verified"` | correct |
| Profile all-time "est. ₹X saved" (`ProfileScreen.tsx:1225-1229`) | fed `savings.kind === "verified" ? amount : 0`, then `> 0` | correct — cannot print ₹0 |
| Profile week "est. saved" (`:1177`) | `week.saved` from `weeklyProgress` → `defensibleSavings(…, costComplete === true)` | correct (M0.2 rule, stricter than the server) |
| Profile history card (`:761-762`) | `savedNow(h) > 0`, which requires `h.costComplete === true` | correct |
| CookingMode completion (`CookingMode.tsx:1021`) | `showSavings` from `defensibleSavings` | correct |
| MealDetail "Potential saving" (`MealDetailScreen.tsx:449-456`) | `save !== null` from `defensibleSavings` | correct |
| **`engine/nudge.ts:88-94` "You saved ₹X this week."** | `savedThisWeek > 0` only — **no selector** | **bypass, currently unreachable** (see below) |

**`nudge.ts` is dead but is a live money-claim template.** `buildNudges` has **no caller anywhere
in the repository** — grep finds only its definition, its `NudgeInput` type and its own body, and
`audit-work/PROFILE_AND_BRAND_REVIEW.md:909` records that the Profile effect which consumed it was
deliberately removed. So no user sees it today. It nevertheless constructs a rupee claim that
never passes through `savingsDisplay`, and that review explicitly leaves "retire the engine, or
rebuild the inbox" as an open decision. **F-03.**

**"Unavailable" is never rendered as a verified zero.** The selector returns `none` for a missing
`verifiedMeals`, and both render sites require `kind === "verified"`. Home's `hasRealStats` still
uses `mealsCooked > 0`, which is a count, not a money claim — correct.

---

## F. Migration and rollback — PASS, with one documentation hazard

**Column ordering.** `create or replace view` appends ordinals 7 (`unverified_saved`) and 8
(`verified_meals`); 1-6 keep name, type and position. Asserted against an exact shape string, so a
reordering would fail loudly. No `create or replace` can remove columns, which is exactly why this
direction is legal.

**Dependencies.** `cooking_stats` has **no dependent object**: grep across `supabase/` and `src/`
finds only its definition sites (0003, 0007, 0008), the harnesses, and `supabase-data.ts:373` as
the single reader. Nothing selects from it inside SQL, no policy references it, no other view or
function does. That is what makes `drop view` safe on rollback.

**Permissions / security-invoker.** `alter view … set (security_invoker = true)` is re-asserted
after the replace (`0008:251`), then `grant select … to authenticated` and `revoke all … from anon`
(`:255-256`). Without `security_invoker` the view would run as its owner and by-pass RLS on both
source tables — the harness asserts the reloption both after the migration and after a
rollback/re-apply cycle.

**Rollback — the design's instruction was wrong, and the correction is real.** The approved
proposal's §10 said to re-apply 0007's view body verbatim. That **fails**: `CREATE OR REPLACE
VIEW` may not remove columns, so an eight-column view cannot be replaced by a six-column body. The
harness reproduces the failure (`cannot drop columns from view "cooking_stats"`) and the working
sequence is `drop view` → apply the 0007 body → re-issue its grants → recreate the ten-argument
function → re-grant. I re-derived this independently: `pg_class` reloptions, the six-column shape,
the restored pre-0008 totals, the retained `cost_complete` values and the still-present rows all
check out. The window it leaves open — a new client sending `p_cost_complete` against a restored
ten-argument function fails with "function … does not exist" — is also proven, and matches D-12.

**The hazard.** The corrected sequence exists only in the implementation reports (D-13) and the
harness. The **approved** `RUCHI_M0_3_MIGRATION_PROPOSAL.md` §10 still contains the version that
fails, and there is no `0008_rollback.sql`. An operator following the approved document during an
incident would hit that error mid-rollback. **F-02.**

---

## G. Test quality — good, not perfect

**What the SQL harness genuinely proves** (`verify-0008.sh`, 59 assertions, all string comparisons
against real query output — not re-statements of the implementation):
- history seeded *before* the DDL, then compared byte-for-byte (a real "nothing changed" test);
- the three cost states driven through **both** writers, including a legacy-only row that states
  `true` (Writer B obeys the same rule);
- one-function uniqueness via `pg_proc`, and a real ten-argument call after the migration;
- a real duplicate-token call that asserts both the reply and the unchanged row count;
- isolation with three mechanisms (own-row read, identityless session, `set role anon`);
- policy and table-grant counts captured before and compared after;
- a full rollback → re-apply round trip asserting numbers in both directions.

**Isolation and failure propagation are sound.** Fresh database name per run, `trap cleanup EXIT`
drops it, local socket only, no connection string or key read from the environment, `set -u`,
`ON_ERROR_STOP=1` on every `psql`, a `FAILS` counter and `exit 1`. A failed query yields an empty
string that cannot equal the expected value, so a broken query fails loudly rather than passing.

**Gaps I found** (all non-blocking, F-04/F-05/F-06):
- no assertion that a non-`authenticated` role cannot **EXECUTE** the RPC — so the new
  `revoke … from public` is unprotected by a test;
- the historical snapshot covers 9 of the row's columns (omits `session_token`, `session_id`,
  `recipe_name`, `delivery_compare_inr`, `created_at`);
- no negative-`savings_inr` row, even though `completed_meals.savings_inr int not null default 0`
  (`0001:49`) has no CHECK and can hold one. The SQL is correct here by construction; the guard is
  simply unpinned.

**Vitest coverage for the states that matter is complete**: `undefined` (missing key), `null`,
`0`, `false`, `true`, `NaN`, an old-shape response, an unverified-only response, and the
"verified rows but ₹0" case. The 8 selector tests and 12 payload/mapping tests are genuine
assertions, not duplicates of the implementation.

---

## H. Regression and scope — PASS

**0007 harness still valid.** `verify-0007.sh` applies a fixed list ending at 0007, so its
six-column `EXPECTED_SHAPE` and ten-argument RPC helper remain correct. I ran it: `ALL 0007 CHECKS
PASSED`, exit 0. It is unaffected, not merely "not updated".

**No scope expansion.** The M0.3-only identifiers (`savingsDisplay`, `verifiedMeals`,
`unverifiedSaved`) exist in exactly five files: `savings-display.ts`, its test, `supabase-data.ts`,
`HomeScreen.tsx`, `ProfileScreen.tsx` — plus the migration, the harness and the reports.
`costComplete` / `cost_complete` also appear in M0.2-era files (`CookingMode`, `MealDetailScreen`,
`partial-data`, `personality`, `types`, `persistence/envelope`); those predate this phase by design
("one vocabulary on both sides") and I confirmed each predates M0.3 by reading it against the M0.2
reports.

**Files touched by the implementation:** 4 created, 5 modified. No dependency, lockfile, config,
env, auth or unrelated migration change. `git status` moved 339 → 343 at implementation end, and
347 after the four implementation reports.

---

## I. Independent re-execution summary

| Check | Command | Independent result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | **exit 0** |
| M0.3 tests in isolation | `npx vitest run savings-display.test.ts supabase-data.test.ts` | **exit 0** — 2 files, **47 tests passed** |
| Full suite, run 1 | `npx vitest run` | **exit 1** — 1 file / 1 test failed (name lost to output truncation); 68.15 s |
| Full suite, runs 2-4 | `npx vitest run` | **exit 0** ×3 — 96 passed / 1 skipped files, 1,491 passed / 1 skipped tests |
| Migration harness | `bash supabase/tests/verify-0008.sh` | **exit 0** — **59 PASS / 0 FAIL** |
| Prior harness | `bash supabase/tests/verify-0007.sh` | **exit 0** — ALL 0007 CHECKS PASSED |

The single failure is recorded as **F-09**. It is not in the M0.3 files (those pass 47/47 in
isolation), it did not recur in three later full runs, and I could not name the test because the
captured output was truncated before the failure detail — that limitation is stated rather than
papered over. It means the implementation report's "1,491 passed" is **reproducible but not
deterministic**.

**Not claimed:** PostgREST behaviour, staging or production behaviour, rendered UI (no browser was
started; the loopback preview has been unreachable since M0.2.1), or any behaviour against real
user data.

---

## J. Verdict on the implementation

The contract is genuinely implemented rather than approximated: three states survive every
transport, the aggregate partitions rows without overlap, history is untouched by construction and
by test, the RPC is replaced safely and reversibly, and every live money surface passes through one
selector. The three design corrections (rollback `DROP VIEW`, tri-state pass-through, no explicit
transaction block) are all improvements I independently agree with.

The defects I found are **outside the money path as it ships**: a stale rollback instruction in the
approved document, a dead money-claim template, three test gaps, one privilege-posture change that
closes an older hole, and an intermittent suite failure I could not name. None of them makes a
wrong rupee amount reachable.

Full findings, with severity, remediation and blocking status, are in
`RUCHI_M0_3_FINDINGS_REGISTER.md`. Verdict in `RUCHI_M0_3_INDEPENDENT_CLOSURE_REPORT.md`:
**APPROVED WITH CONDITIONS**.
