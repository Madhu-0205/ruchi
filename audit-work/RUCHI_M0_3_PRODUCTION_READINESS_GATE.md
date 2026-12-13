# RUCHI M0.3 — Production Readiness Gate

**Applies to:** applying `supabase/migrations/0008_cost_completeness.sql` to a real project, then
releasing the client that consumes it.
**Head:** `9bb67bd0226d3d258589e26681e07a724ae04eb1` · **Date:** 2026-11-28
**Audit stance:** nothing in M0.3 authorises a production apply. This gate states what must be true
*before* an operator may ask for that authorisation, and what is still unknown.

**Gate result: NOT CLEARED FOR PRODUCTION.** Staging is ready to be attempted after two edits
(F-02, F-01 decision); production is not reachable until staging has actually been run, because
three items below cannot be verified from a repository.

---

## 1. Verified from the repository (done)

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | Migration file exists, numbered next in sequence, and applies cleanly in order after 0007 | **PASS** | `0001→0008` in `verify-0008.sh`; re-run by this audit, 59/59 |
| 2 | Migration is idempotent (re-applies) | **PASS** | harness applies it twice; `drop … if exists` for both signatures, `add column if not exists` |
| 3 | Exactly one `record_cooking_completion` signature after apply | **PASS** | `pg_proc` count = 1 asserted after apply and again after a rollback/re-apply cycle |
| 4 | Ten-argument (old client) call still records, with `NULL` completeness | **PASS** | harness asserts the row, its NULL marker, and the streak advance |
| 5 | Verified aggregate counts only `cost_complete is true` | **PASS** | hand-derived from `0008:220-247` and asserted across five seeded states |
| 6 | History untouched and unverified | **PASS** | pre-migration snapshot compared after DDL; all rows `NULL`; no `UPDATE`/`DELETE`/`DEFAULT` in the file |
| 7 | Counts, streaks and `last_completed_at` unchanged | **PASS** | identical CTEs; asserted against pre-migration values |
| 8 | View keeps ordinals 1-6 and appends 7-8 | **PASS** | exact `EXPECTED_SHAPE` string assertion |
| 9 | `security_invoker = true` after the replace | **PASS** | reloption asserted after apply and after rollback/re-apply |
| 10 | RLS policies and table grants unchanged on both base tables | **PASS** | counts captured before, compared after (4 policies, 18 grants) |
| 11 | Rollback sequence works and loses no data | **PASS (corrected)** | drop view → 0007 body → grants → 0003 function → re-grant; round trip asserted |
| 12 | Client cannot claim savings without a verified record | **PASS** | selector unit-tested in 8 states; both render sites gate on `kind === "verified"` |
| 13 | Old server shape produces no claim | **PASS** | `verifiedMeals` stays `undefined`; selector returns `none` |
| 14 | `0007` harness remains valid (not invalidated by 0008) | **PASS** | applies a fixed list ending at 0007; re-run by this audit |

## 2. Must be fixed before staging (repository-side)

| # | Item | Finding | Status |
|---|---|---|---|
| 15 | Supersede the failing rollback instruction in the approved proposal, or ship `supabase/migrations/0008_rollback.sql` | **F-02** | **OPEN — blocks production** |
| 16 | Record the `revoke … from public` posture change in the migration header (or remove it) | **F-01** | **OPEN — small doc edit** |
| 17 | Add the `anon`-cannot-EXECUTE assertion so the revoke is protected | **F-04** | OPEN — test gap |
| 18 | Re-indent `ProfileScreen.tsx:414` | **F-07** | OPEN — cosmetic |

None of 16-18 blocks a staging attempt; 15 does, because rolling back a staging apply is the first
thing an operator may need to do.

## 3. Must be verified on staging (cannot be verified from a repository)

| # | Item | Why it cannot be local | Status |
|---|---|---|---|
| 19 | **PostgREST resolves a ten-named-argument call against the eleven-parameter function** (default applied, no "function not found") | the emulation exercises PostgreSQL name resolution, not PostgREST's | **NOT VERIFIED** |
| 20 | **PostgREST schema cache reloads** after the DDL; no stale "function not found" window | needs a real PostgREST | **NOT VERIFIED** — remedy `notify pgrst, 'reload schema'` (D-04) |
| 21 | The anon-key client path can still `EXECUTE` the function (F-01's privilege posture) | grants depend on the target project's default privileges | **NOT VERIFIED** |
| 22 | Concurrent real writes during the apply: no completion lost in the window between the drop and the create | requires the transactionality of the real runner (`supabase db push` batches a file into one transaction) plus live traffic | **NOT VERIFIED** |
| 23 | An account with real mixed-vintage data produces sane numbers (`total_saved` falls, `verified_meals` grows) | needs real rows | **NOT VERIFIED** |
| 24 | Anonymous role cannot read the view on the real project | local emulation only | **NOT VERIFIED** |

## 4. Deployment sequence (approved order, unchanged)

```
1. Fix F-02 (rollback artifact) and decide F-01 (privilege posture)
2. Apply 0008 to STAGING as one transaction            ← requires explicit authorization
3. Re-run the acceptance queries there (items 19-24)
4. Ship the client release: writer + reader + display gate
5. Only then consider PRODUCTION                        ← requires separate explicit authorization
6. Observe: meals/streaks unchanged, total_saved lower, verified_meals climbing
```

**Database first, client second — do not invert.** A client that sends `p_cost_complete` or
`cost_complete` before the column and parameter exist fails its inserts (`function not found` /
`column does not exist`), and the store would raise `syncError`. After the migration an old client
works unchanged, so the DB-first order has no failure window.

**Rollback direction is the opposite: client first.** Rolling the schema back while a new client is
live breaks that client's completion writes (proven in the harness: an eleven-argument call fails
with "function … does not exist"). Roll the client back, confirm no new client is writing, then
roll the schema back.

## 5. Expected user-visible transition (must be announced, not discovered)

Immediately after the migration every existing row is `NULL`, so **every account shows no savings
figure at all** — `total_saved = 0`, `verified_meals = 0`, and the amount moved to
`unverified_saved`. Home and Profile render nothing for money during that period (they never print
`₹0`). Savings reappear only as new complete-cost cooks are recorded by the new client.

Already-deployed clients built before this phase will render `keptInPocket(0)` →
"₹0 kept in your pocket." until the client release lands. That is D-02, accepted by the owner, and
cannot be fixed for installed builds. **The gap should be measured in hours, not days.**

## 6. Go / no-go

| Question | Answer |
|---|---|
| Is the migration safe to apply to staging today? | **Yes, after F-02 is fixed** — the file itself is verified |
| Is the migration safe to apply to production today? | **No.** Items 19-24 are unverified and F-02 is open |
| Does the client release depend on anything unverified? | Yes — items 19 and 21. It must follow a staging apply, not precede it |
| Is there a working rollback? | Yes, **corrected** — and it must be reachable from the document an operator would open (F-02) |
| Can the migration be reversed after new clients write? | Only with the client rolled back first (D-12) |
| Is the money claim correct on every live surface? | Yes for the aggregate path; `nudge.ts` is a dead bypass that must be removed before any inbox revival (F-03) |
