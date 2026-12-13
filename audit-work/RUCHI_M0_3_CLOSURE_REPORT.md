# RUCHI M0.3 — Closure Report

**Phase:** M0.3 — server-side savings integrity (implementation)
**Remediates:** M0.2.1 **R-01** (High), **R-02** (Medium), **R-10** (Medium)
**Branch:** `main` · **HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1` (unchanged)
**Date:** 2026-11-28

---

## 1. Verdict

# READY FOR INDEPENDENT CLOSURE REVIEW

Every acceptance criterion in the mission's gate is met at the level this phase can verify. The
migration exists as a reviewed local file, executes and reverses cleanly on a disposable
database, and the client now carries one consistent completeness contract through both writers,
the aggregate, and every savings surface.

**M0.3 is not closed.** It closes when an independent review confirms it (§7 lists exactly what
that review should attack). Nothing was applied to staging or production, and no rendered UI was
inspected.

---

## 2. Acceptance gate (mission §15)

| # | Criterion | Status | Evidence |
|---|---|---|---|
| 1 | Both writers preserve cost completeness | **PASS** | `p_cost_complete` persisted verbatim (`0008` §2); `cost_complete` key added conditionally in `insertCompletedMeals`; 6 unit tests + SQL `UA`/`UB`/`UC`/`UF` |
| 2 | Missing completeness remains unknown | **PASS** | nullable column, no default; client omits the key/parameter; SQL `old-client row is NULL completeness`; unit test `omits the parameter entirely` |
| 3 | Historical records remain unchanged and unverified | **PASS** | byte-identical snapshot assertions; `all 4 historical rows are NULL completeness`; no `UPDATE`/`DELETE`/backfill in the migration |
| 4 | Verified aggregate includes only TRUE records | **PASS** | `sum(case when r.cost_complete is true …)`; SQL `UA` (counted), `UB`/`UC`/`UG`/`UH`/`UI` (excluded) |
| 5 | Unverified historical savings are not displayed | **PASS** (source), **NOT VERIFIED** (pixels) | one selector, unit-tested in all five states; Home hero, Home strip and Profile all-time now read it; `unverified_saved` is read by no surface. **No rendered UI was inspected** |
| 6 | Old clients continue recording meals safely | **PASS** | ten-argument call after migration records a cook with `NULL` completeness and still advances the streak; `pg_proc` count = 1 (no ambiguous overload). PostgREST name resolution **NOT VERIFIED** (needs staging) |
| 7 | New clients use the updated contract | **PASS** | store passes the engine's own flag (tri-state); unit tests pin both payload shapes |
| 8 | No old response fallback produces an unqualified savings claim | **PASS** | `verifiedMeals` absent → `none`; the mapper keeps it `undefined` rather than `0`; 8 selector tests |
| 9 | Cooking counts and streaks remain intact | **PASS** | same CTEs; `UH`/`UI`/`UD` aggregates identical to the 0007 view; old-client streak advance tested |
| 10 | Migration and RPC grants are correctly specified | **PASS** | `grant execute … to authenticated`, `revoke … from anon`, `revoke … from public`; view `grant select` re-asserted; `anon` read refused; 4 policies and 18 table grants unchanged |
| 11 | Required automated tests pass | **PASS** | tsc 0 · vitest 0 (1,491 passed / 1 skipped) · lint 0 · build 0 · `verify-0008.sh` 59/59 · `verify-0007.sh` still green |
| 12 | No unrelated project work is overwritten | **PASS** | 4 new files + 5 targeted edits; `git status` 339 → 343; no commit, push, reset, clean, stash or rebase; no dependency, config, env or auth change |

## 3. What changed

**Created (4)**

- `supabase/migrations/0008_cost_completeness.sql`
- `supabase/tests/verify-0008.sh`
- `src/lib/engine/savings-display.ts`
- `src/lib/engine/__tests__/savings-display.test.ts`

**Modified (5)**

- `src/lib/auth/supabase-data.ts` — both transports, the row mapper, the stats row type, the stats reader
- `src/lib/store/index.ts:1167` — passes the completeness flag to Writer A
- `src/components/screens/HomeScreen.tsx:42, 472, 551-556, 630` — savings claim and money cell gated
- `src/components/screens/ProfileScreen.tsx:12, 143, 417` — all-time saved gated
- `src/lib/auth/__tests__/supabase-data.test.ts` — +12 tests

**Not changed:** the four M0.3 design documents, `0001`–`0007`, every other migration, every
other test file, `package.json`, the lockfile, any env or auth configuration, `CookingMode`,
`MealDetailScreen`, `defensibleSavings`, `weeklyProgress`, `savedNow`, the notification pipeline.

## 4. The contract, restated in one place

```
cost_complete boolean            -- nullable, no default, both tables
  true  → cost covered every recipe line          → counts toward total_saved
  false → cost is a floor (a line was unpriced)   → excluded, preserved in unverified_saved
  NULL  → unknown (history, or a client that did not say) → excluded, preserved
```

`total_saved` = verified only. `unverified_saved` = preserved, never a claim. `verified_meals`
distinguishes "no verified data" from "₹0 verified". Rows with `cost_complete is true` are the
only input to any rupee amount the product shows.

## 5. Corrections made to the approved design

| # | Correction | Why it mattered |
|---|---|---|
| C-1 | Rollback must `DROP VIEW` before applying 0007's six-column body | `CREATE OR REPLACE VIEW` cannot remove columns, so the documented rollback **failed** until fixed. Caught by the harness, not by review. Now proven in both directions (D-13) |
| C-2 | Writer A passes the completeness tri-state through, and the caller passes `full.costComplete` unchanged | the proposal's `=== true` would relabel *unknown* as *known partial*, collapsing two states the approved contract requires |
| C-3 | No explicit `begin`/`commit` in the SQL | a nested `BEGIN` inside a runner that already wraps a migration would produce a premature `COMMIT`; atomicity is enforced by the runner and proven with `psql -1` |

## 6. Residual risks

| ID | Risk | Severity | Disposition |
|---|---|---|---|
| D-01 | `total_saved` changed meaning under the same name | Medium | Owner-approved; understates, never overstates |
| D-02 | Deployed pre-0008 clients show a reduced or `₹0` figure until the client release lands | Medium | Owner-approved; bounded; safe direction; cannot be fixed for installed builds |
| D-03 | RPC overload ambiguity | High if mishandled | Mitigated and tested: both signatures dropped, one function, ten-argument call succeeds |
| D-04 | PostgREST schema-cache staleness after DDL | Low | **Unverified locally**; must be checked on staging; `notify pgrst, 'reload schema'` |
| D-05 | `mapMealRow` reconstructs a wrong comparison basis for clamped rows | Low (pre-existing) | Not worsened; no stored value altered |
| D-07 | No verified savings until new complete cooks accumulate | Medium (product) | Displayed as nothing, never as ₹0 |
| D-09 | A future reader bypasses the gate by reading `savings_inr` directly | Low | Contract stated on both columns; generated-expression gate still deferred |
| D-10 | The Neon replacement plan must carry the column and the gated view | Low | Update `NEON_DATA_MIGRATION_PLAN.md` in that phase |
| D-11 | `e2e-sim.mjs` covers only `0001→0004` | Low | Pre-existing; superseded by `verify-0008.sh`; must not be cited as evidence |
| D-12 | Schema rolled back while a new client is deployed breaks that client's writes | Medium | Roll the client back first (owner-approved order) |
| **D-13** | Rollback needs `DROP VIEW`, which briefly removes the view's grants | Low | Documented; grants re-issued inside the rollback; tested |
| **D-14** | `unverified_saved` is exposed in the API and could be surfaced later | Medium | No surface reads it; the display rule and the type's doc comment forbid it |

## 7. What an independent review should attack

1. **The display rule.** Try to construct a response shape that produces a rupee claim without a
   verified record: an old-shape row, `verifiedMeals: 0` with a large `total_saved`, a `NaN`, a
   negative, a missing `unverified_saved`.
2. **The writers.** Confirm no code path can write `cost_complete = true` from an omitted value,
   and that no path coerces `undefined` to `false`.
3. **The migration's history claim.** Re-run the snapshot assertions; confirm the file contains no
   `UPDATE`, no default, and no inference rule.
4. **The function replacement.** Confirm exactly one signature exists after the migration, and
   that a ten-argument call is not ambiguous.
5. **The rollback.** Confirm C-1 is real and that the corrected sequence loses no data and no
   grant.
6. **Scope.** Confirm the five modified files contain nothing beyond the completeness contract and
   its display gate, and that `git status` went 339 → 343.

## 8. Deployment position

Approved order and where the project actually stands:

| Step | Status |
|---|---|
| 1. Write and review `0008_cost_completeness.sql` | **done** |
| 2. Run `verify-0008.sh` on a throwaway local Postgres | **done — 59/59** |
| 3. Apply to Supabase staging; re-run the acceptance queries | **NOT DONE — not authorized** |
| 4. Apply to production | **NOT DONE — requires separate explicit authorization** |
| 5. Ship the client release (writer + reader + display gate) | **code ready, not released** |
| 6. Observe meals/streaks unchanged, `total_saved` reduced, `verified_meals` growing | **n/a** |

**The database migration must ship before the client.** A client that sends `p_cost_complete` or
`cost_complete` before the column and parameter exist would fail its inserts; after the migration
an old client keeps working unchanged, so the DB-first order has no failure window. The reverse
direction (rolling the schema back while a new client is live) breaks that client's writes — roll
the client back first.

## 9. Non-modification and non-contact confirmation

| Item | Value |
|---|---|
| Branch before / after | `main` / `main` |
| HEAD before / after | `9bb67bd0226d3d258589e26681e07a724ae04eb1` / identical |
| `git status --short` before | 339 |
| `git status --short` after | **343** (the four new files) |
| Staged changes | none |
| Commit / push / reset / clean / stash / rebase / checkout | **none run** |
| Dependencies installed | **none** |
| Auth / environment configuration changed | **none** |
| **Remote or production database modified** | **NO.** No connection to any Supabase project, no DDL or DML sent anywhere remote |
| Database contacted at all | one **local** Homebrew PostgreSQL 17 instance, in a database named `ruchi_verify_0008_$$` created and dropped by the harness |
| Rows rewritten anywhere | **none** — the migration contains no `UPDATE`, no `DELETE` and no backfill |
| Migration applied to any persistent schema | **none** — the file is not applied anywhere |

**Not claimed:** production or staging deployment, live migration success, PostgREST behaviour,
generated types, rendered UI, or any behaviour against real user data.
