# RUCHI M0.3 — Independent Closure Report

**Review:** independent, read-only implementation closure review
**Subject:** M0.3 server-side savings integrity — `0008_cost_completeness.sql`, the client
completeness contract, the display selector, the harness, and the reporting set
**Branch / HEAD:** `main` / `9bb67bd0226d3d258589e26681e07a724ae04eb1`
**Date:** 2026-11-28

---

## 1. Verdict

# APPROVED WITH CONDITIONS

The implementation genuinely does what the approved architecture requires. I re-derived the
aggregate by hand, re-ran the migration harness (59/59), the prior harness (green), the typecheck
(exit 0) and the M0.3 test files (47/47), and searched the tree for money claims independently of
the reports. Three states survive every transport, the aggregate partitions rows without overlap,
history is untouched by construction and by test, the RPC is replaced safely and reversibly, and
every **live** savings surface passes through one selector.

It is **not** an unconditional approval, for four reasons that are about readiness rather than
arithmetic:

1. the **approved** rollback instruction still fails as written, and the correction exists only in
   the implementation reports and the harness (**F-02**, blocks production migration);
2. a **dead** money-claim template outside the selector exists in the nudges engine, and the
   reports' money-surface sweep does not mention it (**F-03**);
3. the new `revoke … from public` is an untested posture change that also **closes** a latent 0003
   hole — its consequence for `service_role` has not been checked on a real project
   (**F-01**, **F-04**);
4. one of four independent full-suite runs **failed a test** I could not name, so the "all tests
   pass" evidence is reproducible but not deterministic (**F-09**).

No finding makes a wrong rupee amount reachable today.

---

## 2. Acceptance gate — re-graded independently

| # | Criterion | My grade | Basis |
|---|---|---|---|
| 1 | Both writers preserve cost completeness | **PASS** | `0008:126-129` writes the parameter verbatim; `supabase-data.ts:202` omits the key when unknown; 12 payload/mapping tests; SQL rows `UA`/`UB`/`UC`/`UF` |
| 2 | Missing completeness remains unknown | **PASS** | nullable, no default; no `coalesce` anywhere; client omits parameter/key; ten-argument call asserted NULL |
| 3 | Historical records remain unchanged and unverified | **PASS** | pre-DDL snapshot compared byte-for-byte; all rows NULL; no `UPDATE`/`DELETE`/`DEFAULT` in the file. *Snapshot covers 9 of 12 columns — F-05* |
| 4 | Verified aggregate includes only TRUE records | **PASS** | hand-derived `case when cost_complete is true …`; `false` and `NULL` land in `unverified_saved`; split is exhaustive and non-overlapping |
| 5 | Unverified historical savings are not displayed | **PASS** (source) / **NOT VERIFIED** (rendered) | both money render sites gate on `kind === "verified"`; `unverifiedSaved` has no consumer; **no browser was run** |
| 6 | Old clients continue recording meals safely | **PASS** (PostgreSQL) / **NOT VERIFIED** (PostgREST) | ten-argument call records a cook, NULL completeness, streak advances; `pg_proc` = 1; PostgREST resolution untested |
| 7 | New clients use the updated contract | **PASS** | `store/index.ts:1167` → `supabase-data.ts:357-359`; tri-state passes through unchanged |
| 8 | No old response fallback produces an unqualified claim | **PASS** | `verifiedMeals` left `undefined`; selector returns `none`; 8 selector tests |
| 9 | Cooking counts and streaks remain intact | **PASS** | identical CTEs; asserted against pre-migration values; old-client streak advance tested |
| 10 | Migration and RPC grants are correctly specified | **PASS with caveats** | `authenticated` re-granted, `anon`/`PUBLIC` revoked, view `SELECT` re-asserted, `security_invoker` re-asserted. *F-01 posture change; F-04 untested* |
| 11 | Required automated tests pass | **PASS with caveat** | tsc 0; M0.3 files 47/47; full suite 3 of 4 runs green; `verify-0008` 59/59; `verify-0007` green. *F-09* |
| 12 | No unrelated project work is overwritten | **PASS** | 4 files created, 5 modified; new identifiers confined to the expected files; nothing staged; no commit/push/reset/stash |

---

## 3. Conditions

**Closing conditions** (satisfy these and M0.3 may be closed; none requires a code change to the
money path):

| # | Condition | Finding |
|---|---|---|
| C1 | Correct or supersede the rollback instruction in `RUCHI_M0_3_MIGRATION_PROPOSAL.md` §10, **or** add a reviewed `supabase/migrations/0008_rollback.sql` | F-02 |
| C2 | Record the `revoke … from public` posture change in the migration header (it is an improvement, but it is currently undocumented) | F-01 |
| C3 | Remove `nudge.ts:88-94` or route it through `savingsDisplay`, so no money-claim template can bypass the contract when the nudge inbox is rebuilt | F-03 |
| C4 | Identify the intermittent test failure by re-running with full output captured; treat the suite as stable only after that | F-09 |
| C5 | Add the `anon`-cannot-EXECUTE assertion and (optionally) the negative-savings and whole-row-snapshot tests | F-04, F-05, F-06 |

**Additional condition on production migration** (not on closure):

| # | Condition |
|---|---|
| P1 | C1 must be complete before any production apply — an operator must not discover the failing rollback during an incident |
| P2 | Staging must confirm PostgREST resolution of the ten-argument call and the schema-cache reload (`RUCHI_M0_3_PRODUCTION_READINESS_GATE.md` items 19-24) |
| P3 | Staging must confirm the anon-key client still holds `EXECUTE` after the `PUBLIC` revoke (F-01) |

---

## 4. What this review independently reproduced

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **exit 0** |
| `npx vitest run` ×4 | **3 green** (96 passed / 1 skipped files; 1,491 passed / 1 skipped tests), **1 failure** (1 test, unnamed — F-09) |
| `npx vitest run` on the two M0.3 files | **exit 0** — 47/47 |
| `bash supabase/tests/verify-0008.sh` | **exit 0 — 59 PASS / 0 FAIL** |
| `bash supabase/tests/verify-0007.sh` | **exit 0 — ALL 0007 CHECKS PASSED** |
| Aggregate arithmetic | re-derived by hand for complete / partial / NULL / zero / negative / NULL-savings / empty / duplicate / two-session cases |
| Money-surface sweep | every `₹`, `keptInPocket`, `estimated saved`, `savedNow`, `defensibleSavings` site located and graded; one dead bypass found (F-03) |
| Dependency check | no SQL object depends on `cooking_stats`; the only reader is `supabase-data.ts:373` |
| Scope check | M0.3-only identifiers confined to 5 source files + migration + harness + reports |

**Not claimed:** PostgREST compatibility, staging or production behaviour, live data volume,
generated types, or any rendered UI. No browser was started; the loopback preview has been
unreachable in this environment since M0.2.1.

---

## 5. Verification of the safety restrictions

| Restriction | Compliance |
|---|---|
| Read-only audit | **Yes.** No source, test, migration or existing document was modified. The only files created are the four audit documents |
| Do not apply migrations | **Yes.** `0008` was applied only inside the throwaway database each harness creates and drops; no persistent schema was touched |
| Do not connect to remote/production Supabase | **Yes.** No network connection was made; both harnesses use a local socket and read no connection string |
| Do not install dependencies | **Yes.** None installed; installed tools only |
| No commit / push / reset / stash / clean / discard | **Yes.** None run; nothing staged |
| Preserve uncommitted work | **Yes.** The 347-entry worktree (now 351 with these four documents) is intact; every pre-existing modification and untracked file remains |

**Database-write disclosure.** Two existing harnesses were executed. Each creates a database named
`ruchi_verify_0007_$$` / `ruchi_verify_0008_$$` on the local Postgres socket, applies migrations
into it, and drops it via `trap cleanup EXIT`. I verified that isolation by reading both scripts
before running them: no connection string is read from the environment, no project URL or key
appears in either file, and every `psql` invocation names `-d "$DB"`. No other database was
contacted, and no project file was altered by those runs.

---

## 6. Git state comparison

| Item | At review start | At review end |
|---|---|---|
| Branch | `main` | `main` |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` | identical |
| `git status --short` entries | 347 | **351** (the four audit documents) |
| Staged changes | none | none |
| Source files changed by this audit | — | **none** |
| Commits / pushes / resets / stashes / cleans | — | **none** |
| Dependencies installed | — | **none** |

Implementation-phase comparison for the record: 339 entries before M0.3 implementation → 343 after
(4 new files) → 347 after its four reports → 351 after this review's four documents.

---

## 7. Closure statement

M0.3's implementation is **approved subject to C1-C5**. The savings-integrity defect it was
commissioned to fix — a partial-cost estimate presented as money saved — is closed on the server
and on every live client surface: the aggregate counts only rows whose cost was complete, history
and partial costs remain preserved as explicitly unverified data, no surface can print a rupee
amount without a verified record, no surface can print `₹0` as proof of no savings, and the server
never sees a completeness claim it was not given.

**Production migration is not authorised by this review** and is not ready: staging must run first,
and C1/P1 must be complete. An independent re-review is not required after C1-C5 if the fixes are
documentation and test additions only — but any change to the money expression, the writers, or the
selector reopens this review.
