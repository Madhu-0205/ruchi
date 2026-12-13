# RUCHI M0.3 — Readiness Report

**Phase:** M0.3 — server-side savings integrity (implementation-readiness and migration design)
**Remediates:** M0.2.1 **R-01** (High), **R-02** (Medium), **R-10** (Medium)
**Branch:** `main` · **HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1`
**Date:** 2026-11-28
**Documents:** this report · `RUCHI_M0_3_SERVER_SAVINGS_ARCHITECTURE.md` ·
`RUCHI_M0_3_MIGRATION_PROPOSAL.md` · `RUCHI_M0_3_TEST_AND_ROLLBACK_PLAN.md`

---

## 1. Verdict

# READY WITH CONDITIONS

The design is complete, the migration is fully specified and locally testable, and no decision is
left implicit. Four conditions remain before implementation is authorized — none is a design gap;
all are approvals or order-of-operations constraints that this phase was not authorized to resolve
unilaterally.

**Not "READY FOR MIGRATION IMPLEMENTATION"** because:

1. the semantic change to `total_saved` needs the owner's explicit acceptance (D-01);
2. already-deployed clients will show a reduced or zero figure, which needs acceptance (D-02);
3. the display rule for unverified history needs approval (D-07);
4. the rollback window is order-dependent (client-before-schema in one direction only), which must
   be acknowledged before any production application.

**Not "NOT READY"** because there is no unresolved technical question: the data flow is traced,
the contract is decided, both writers are specified, the view is written, the historical rule is
provably non-destructive, and every acceptance criterion is checkable on a throwaway database.

---

## 2. The full server-side data flow (reconstructed)

```
CookingMode.finishCook            CookingMode.tsx:289-291
  cost    = computeCostBreakdown(...).total            ← a FLOOR when any line is unresolved
  flags   = { nutritionComplete, costComplete }        ← written to LOCAL history only (306-307)

┌─ Writer A: session log ─────────────────────────────────────────────────────────┐
│ store/index.ts:1148-1158   void recordCookingCompletion({...})                  │
│ supabase-data.ts:298-328   rpc("record_cooking_completion", 10 named args)      │
│ 0003_cooking_stats.sql     record_cooking_completion(p_…, p_cost_inr,           │
│                                                    p_delivery_compare_inr)      │
│                            → NO completeness parameter                          │
│ 0003:48                    savings_inr GENERATED = greatest(0, delivery − cost) │
└──────────────────────────────────────────────────────────────────────────────────┘

┌─ Writer B: legacy mirror ───────────────────────────────────────────────────────┐
│ store/index.ts:437-453     syncMeals → insertCompletedMeals(missingRemotely)    │
│ supabase-data.ts:178-199   direct table insert into completed_meals             │
│ :195                       savings_inr = max(0, deliveryCompareCost − cost)     │
│                            ← computed in TypeScript, NO completeness gate;      │
│                              e.costComplete is in hand and ignored               │
│ 0001:49                    completed_meals.savings_inr int not null default 0   │
└──────────────────────────────────────────────────────────────────────────────────┘

Aggregation   0007_cooking_stats_dedupe.sql:38-100
              completions ∪ legacy(−mirrored dish-days)
              coalesce(sum(r.savings_inr), 0)::int AS total_saved          ← line 88
              six columns; security_invoker re-asserted

Response      supabase-data.ts:331-353
              select("*") → totalSaved = Number(row.total_saved ?? 0)      ← line 348

Display       HomeScreen.tsx:467 (hasRealStats = meals > 0)
              HomeScreen.tsx:546-551  keptInPocket(totalSaved)
                                      → "₹X kept in your pocket."  (personality.ts:96-98)
              HomeScreen.tsx:623-631  "₹X" under "estimated saved"
              ProfileScreen.tsx:411 → CookingStatsCard:1229-1234 "est. ₹X saved"
```

**Both writers independently produce an overstated saving, and neither records that the cost was a
floor.** `grep -r "cost_complete\|costComplete\|nutrition_complete" supabase/` → **0 matches**.

**No notification path makes a savings claim** (`pipeline.ts:141-153` only reconstructs
`deliveryCompareCost`; `opportunities.ts` never calls `defensibleSavings`). The aggregate display is
the only unguarded money claim in the product.

---

## 3. The proposed completeness contract

```
cost_complete boolean        -- NULLABLE, NO DEFAULT
  true  → every recipe line contributed to cost_inr                     → may be aggregated
  false → at least one line had no price (cost_inr is a floor)          → never aggregated
  NULL  → unknown: pre-migration row, or a client that did not state it → never aggregated
```

- **Nullable, not `NOT NULL DEFAULT FALSE`**, because the mission requires three distinguishable
  states. A `NOT NULL` boolean merges "known partial" with "unknown", losing the evidence needed
  for any future labelled historical view and making a legacy client indistinguishable from a
  genuinely partial write.
- **No default**, because a default must be either `true` (a lie for any writer that omits the
  value) or `false` (which would relabel all history as "known partial"). Omitting the default
  makes every omission `NULL` — requirement 3 enforced by shape, not discipline.
- **`ALTER TABLE … ADD COLUMN` of a nullable column leaves every existing row `NULL`** — history
  becomes unknown with no `UPDATE`, satisfying requirement 4 with zero data transformation.
- **Same name on both sides** (`costComplete` / `cost_complete`) so client and server semantics
  cannot drift.
- **No row-level CHECK.** Any "a saving requires completeness" constraint must hold for existing
  rows, which have `NULL` completeness and non-zero savings; enforcing it would force a historical
  rewrite. Enforcement belongs at the aggregate, which is the only place a claim is made.

**Server-side validation of the boolean: not possible, and not attempted.** The measurement engine
and price catalog live only in the client bundle; the database has no ingredient, recipe or price
table. Recomputing completeness in SQL would be a second source of truth — explicitly forbidden.
The server already trusts the client's `cost_inr`; `cost_complete` is a claim about how that number
was computed, and the new failure mode is strictly safer: an omission yields `NULL`, which can
never contribute.

---

## 4. Both writer changes required

| | Writer A — `record_cooking_completion` | Writer B — `insertCompletedMeals` |
|---|---|---|
| Transport | `p_cost_complete boolean default null` (11th parameter) | `cost_complete` column, **key omitted** when unknown |
| Must drop first? | **yes** — `CREATE OR REPLACE` cannot add a parameter; both signatures would make a 10-arg call ambiguous and break **all** writes | n/a |
| Grants | re-issue `grant execute` to `authenticated`, `revoke` from `anon` **and** `public` | unchanged (table-level INSERT already granted) |
| Written value | `true` / `false` / `NULL` verbatim (no `coalesce`) | `true` / `false` / `NULL` |
| Old-client behaviour | 10 args → `NULL` (unknown), row still recorded | omitted column → `NULL` |
| Savings value | generated, untouched | TS-computed, untouched (§5) |
| Client change | input + payload gain `costComplete` | payload gains the conditional key; `mapMealRow` restores it on read |

**Why the stored `savings_inr` is not zeroed on partial rows.** `mapMealRow`
(`supabase-data.ts:202-215`) reconstructs `deliveryCompareCost = cost_inr + savings_inr`; writing 0
would destroy the delivery basis for every partial row and worsen a pre-existing defect (D-05). The
claim is removed where it is made — at the aggregate.

---

## 5. Aggregate view behaviour

- `total_saved` = `sum(case when cost_complete is true then greatest(0, savings_inr) else 0 end)`.
- Two columns appended (ordinals 7-8), so the first six keep name, type and position:
  `unverified_saved` (the preserved, explicitly unverified amount) and `verified_meals` (0 ⇒ "no
  verified savings data", which is not the same as ₹0).
- `greatest(0, …)` also disposes of missing/negative savings data.
- `meals_cooked`, `last_completed_at`, `longest_streak`, `current_streak` are computed from the same
  CTEs and are numerically identical.
- Dedupe semantics from 0007 are unchanged; `security_invoker = true` is re-asserted.
- **No dependent object exists** — nothing in 0001-0007 selects from `cooking_stats`; it is a
  terminal read surface. RLS and grants are untouched.

**`total_saved` keeps its name and tightens its meaning.** Adding a parallel
`total_saved_verified` was rejected: it would leave already-deployed clients showing the inflated
figure, which is the defect itself.

---

## 6. Historical-data strategy

**Recommended: exclude from verified savings, retain the value, expose it separately, and render
nothing during the transition.**

| Required behaviour | How |
|---|---|
| Existing rows receive an incomplete/unknown state | `ADD COLUMN` without default ⇒ `NULL` |
| No historical savings retroactively certified | no `UPDATE`, no backfill, no inference (date, `cost_inr = 0`, recipe, catalog — all explicitly rejected) |
| Existing cooking history remains available | `meals_cooked`, `last_completed_at`, `fetchCompletedMeals`, `fetchRecentCookedMeals` untouched |
| Cooking counts, streaks, unrelated stats intact | same CTEs; asserted equal in test S-C1 |
| Nothing deleted or relabelled as verified | `savings_inr` / `cost_inr` untouched; the old amount appears in `unverified_saved` |

Option B (a labelled "historical estimate" surface) is deferred at zero migration cost, because the
data it needs is preserved by `unverified_saved`. Option C (delete/suppress the data) is rejected as
the only irreversible choice and unnecessary. Device-partition backfill is rejected: not
attributable to server rows (no shared per-meal id), capped at 200 rows, and not the server's record.

**Expected transition:** immediately after the migration every row is `NULL`, so `total_saved = 0`
and `verified_meals = 0` for all users. The product has no verified savings until new cooks arrive
from a completeness-sending client. That is the honest state and must be shown as such.

---

## 7. Migration requirements

| Item | Value |
|---|---|
| File | `supabase/migrations/0008_cost_completeness.sql` |
| Schema | `cost_complete boolean` added to `cooking_completions` and `completed_meals`; nullable, no default; `if not exists` for idempotency |
| Constraints | none added (history makes row-level constraints unsafe); enforcement is the view predicate |
| Function | drop the 10-arg `record_cooking_completion`, create the 11-arg form with `p_cost_complete boolean default null`; re-grant/revoke |
| View | replace `cooking_stats` with the verified-only aggregate + two appended columns; re-assert `security_invoker` |
| Historical | no `UPDATE`, no backfill, no delete |
| Types | no generated types exist; hand-edit `CookingStatsRow` with **optional** new fields |
| Transaction | single transaction (required: the function drop and view replace must not be observable separately) |
| Order | migrate DB → verify → ship client (client-first would fail on a missing column/parameter) |
| Rollback | re-apply 0007's view body + recreate the 10-arg function; columns retained; no data change |
| Authorization | **not granted by this phase**; production application requires explicit approval |

---

## 8. Compatibility risks

| ID | Risk | Severity | Disposition |
|---|---|---|---|
| **D-03** | Old and new RPC coexisting ⇒ *"function is not unique"* ⇒ **every completion write fails** | **High if mishandled** | `drop` before `create` in one transaction; test asserts `pg_proc` count = 1 and a 10-arg call succeeds (A6/A6b) |
| **D-01** | `total_saved` changes meaning under the same name | Medium | Intentional; old clients under-report, never over-report |
| **D-02** | Already-deployed clients may print "₹0 kept in your pocket." | Medium | Bounded window; safe direction (false negative, not false positive); fixed by the client release; **cannot** be fixed for already-installed builds |
| **D-04** | PostgREST schema-cache staleness after DDL | Low | Verify both call shapes on staging; `notify pgrst, 'reload schema'` |
| **D-07** | Users see no savings until new complete cooks accumulate | Medium (product) | Display rule §9; not a workaround |
| **D-09** | A future reader reads `savings_inr` directly, bypassing the gate | Low | Column comments state the contract; optional generated-expression gate deferred |
| **D-10** | The Neon replacement plan must carry the column and gated view | Low | `audit-work/NEON_DATA_MIGRATION_PLAN.md` must be updated in that phase |
| **D-11** | `e2e-sim.mjs` applies only 0001-0004 and asserts pre-0007 behaviour | Low | Pre-existing staleness; must not be cited as evidence about 0008 |
| **D-05** | `mapMealRow` reconstructs a wrong `deliveryCompareCost` when a saving was clamped | Low (pre-existing) | Not made worse; recorded for a later phase |
| **D-12** | Rollback in the other direction (schema rolled back, new client still deployed) | Medium | New client's completion write fails with "function not found"; plan the rollback window; documented as a readiness condition |

---

## 9. Display rule (specified, not implemented)

| State | Home | Profile |
|---|---|---|
| No verified savings data (`verified_meals = 0`, nothing unverified) | nothing | nothing |
| Verified savings exist | `keptInPocket(total_saved)` — unchanged | `est. ₹X saved` — unchanged |
| ₹0 verified but verified rows exist | nothing (never "₹0 kept in your pocket") | omit the cell |
| Unverified historical only (`verified_meals = 0`, `unverified_saved > 0`) | nothing during the transition | nothing |
| Server failed / older response shape (no `verified_meals` key) | nothing | omit the cell |

The rule: **an unverified total is never "kept in your pocket", and an absent total is never ₹0.**
`fetchCookingStats` must map the new columns as `number | undefined` (present only when the response
carried them) rather than `?? 0`, so a missing key means "cannot verify".

**Not implemented in this phase.** The mission permits a temporary client-side suppression *only if
the exact scope is approved by the M0.3 implementation instructions*, which do not exist separately;
and §11 requires confirming that no source file was changed. The suppression is a small contained
change (one mapper, two render guards, one interface) to ship with the client release.

---

## 10. Test and rollback plan

Full detail in `RUCHI_M0_3_TEST_AND_ROLLBACK_PLAN.md`. Shape:

- **`supabase/tests/verify-0008.sh`**, modelled exactly on `verify-0007.sh` (throwaway DB, emulation,
  PASS/FAIL, `exit 1`, `trap cleanup EXIT`), applying 0001→0008, with seeded fixtures whose expected
  numbers are arithmetic: verified / partial / unknown / dedupe / migrated-history / clamp.
- 14 acceptance criteria (A1-A14) covering shape, nullability, security_invoker, grants, the three
  cost states, both write paths, 10-arg compatibility, unchanged meals/streaks, no rewritten history,
  isolation, and rollback→re-apply.
- The **history test seeds rows before applying 0008** and asserts every pre-existing value is
  byte-identical afterwards — the only way to prove "nothing was rewritten" rather than assert it.
- **Vitest additions** to `src/lib/auth/__tests__/supabase-data.test.ts` (writer payloads) plus a
  pure display-selector module so the five UI states are testable without a DOM.
- **Behaviour-preserving constraint:** `CookingStatsRow`'s new fields must be optional so the eight
  existing `cloudStats` fixtures keep compiling unchanged.
- **Rollback** re-applies 0007's view body (extracted with `awk`, as `verify-0007.sh` already does)
  and recreates the 10-arg function; columns are retained; no data changes; re-apply restores the
  verified-only numbers.

---

## 11. M1 dependencies on trustworthy server savings

| M1 feature | Depends on | Status after 0008 |
|---|---|---|
| **Shopping basket cost** | quantity model (inventory is presence-only, `qtyKnown?: boolean // MVP: track presence, not quantity`) **and** per-line price provenance **and** completeness | **still blocked** — 0008 fixes the money rule, not the quantity or price model |
| **Meal value comparison** (this dish vs delivery, per meal) | completeness of a single meal's cost | **unblocked** — `defensibleSavings` + `costComplete` already correct client-side; server rows now carry the marker |
| **Savings dashboards** (verified totals over time) | the gated aggregate | **unblocked by 0008**, but needs the labelled historical policy before showing any historical amount |
| **Grocery purchase totals** | actual purchase prices (no source exists) + quantities | **still blocked** — no purchase-price source anywhere in the codebase |
| **Inventory cost** | quantities + prices + completeness | **still blocked** — presence-only inventory |
| **Household budget insights** | all of the above + a budget baseline (`profiles.budget_preference` exists but is a per-meal preference) | **still blocked** |

**Conclusion:** 0008 removes the *money rule* blocker and nothing else. Every M1 feature that needs
quantities or purchase prices remains blocked on the data model, exactly as M0.2.1's readiness gate
found. No M1 implementation was started.

---

## 12. Read-only execution confirmation

| Item | Value |
|---|---|
| Branch before / after | `main` / `main` |
| HEAD before / after | `9bb67bd0226d3d258589e26681e07a724ae04eb1` / identical |
| `git status --short` before | 335 |
| `git status --short` after | 339 (the four M0.3 documents) |
| Staged changes | none |
| **Migration executed** | **no** — no DDL, no DML, no SQL sent to any database, local or remote |
| **Database contacted** | **no** |
| Source files changed | **none** |
| Schema / migration / SQL files changed | **none** — `supabase/migrations/` and `supabase/tests/` are byte-identical to HEAD |
| Configuration / env / auth changed | **none** |
| Dependencies installed | none |
| Tests added or modified | none |
| `commit` / `push` / `reset` / `clean` / `stash` / `rebase` / `checkout` | none run |
| Files created | exactly the four M0.3 documents |
| Baseline suite | **not re-run** (no source changed); last known green: tsc exit 0, 1,471 passed / 1 skipped |

**Not claimed:** any implementation, any database verification, any staging or production check,
any PostgREST behaviour, any rendered UI, any Supabase query.

---

## 13. Conditions for authorization

Implementation may begin when all four are met:

1. **Accept the `total_saved` semantic change** (D-01) — same column name, verified-only meaning.
2. **Accept that already-deployed clients will show a reduced or zero savings figure** (D-02) until
   the client release lands, and that this is the safe direction.
3. **Approve the display rule** (§9): unverified history renders nothing; `verified_meals` absent
   means "cannot verify", never ₹0.
4. **Acknowledge the rollback ordering** (D-12): rolling back the schema while a new client is
   deployed breaks that client's completion writes; the rollback plan must account for it.

Then: implement `0008_cost_completeness.sql`, run `verify-0008.sh` locally, ship the DB migration,
then the client. Production application requires a separate, explicit authorization that M0.3 does
not grant.
