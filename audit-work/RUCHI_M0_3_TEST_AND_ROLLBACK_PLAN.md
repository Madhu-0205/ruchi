# RUCHI M0.3 — Test and Rollback Plan

**Companion to:** `RUCHI_M0_3_SERVER_SAVINGS_ARCHITECTURE.md`,
`RUCHI_M0_3_MIGRATION_PROPOSAL.md`
**Head:** `9bb67bd0226d3d258589e26681e07a724ae04eb1`
**Status:** plan only — **no test was added or modified in this phase**

---

## 1. Existing harnesses and conventions (inspected, not changed)

| Harness | Path | What it does | Convention |
|---|---|---|---|
| Migration verifier (0001) | `supabase/tests/verify-local.sh` | throwaway Postgres DB, Supabase emulation, asserts security model | `pass()`/`fail()` lines, `FAILS` counter, `exit 1` on any failure, `trap cleanup EXIT` drops the DB |
| Migration verifier (0006) | `supabase/tests/verify-0006.sh` | same pattern for the ledger | same |
| Migration verifier (0007) | `supabase/tests/verify-0007.sh` | applies a **fixed list** 0001→0007, asserts view shape, dedupe arithmetic, RLS isolation, and rollback→re-apply | same; asserts exact numbers derived from seeded rows (`EXPECTED_SHAPE`, `expect_stats "label" user "meals\|saved\|last\|longest\|current"`) |
| Supabase emulation | `supabase/tests/local_emulation.sql` | `auth.users`, `auth.uid()` from `request.jwt.claim.sub`, fake `authenticated`/`anon` roles | applied first by every verifier |
| End-to-end simulation | `supabase/tests/e2e-sim.mjs` | `pg.Client`, `request(user, fn)` opening a transaction with `set local role authenticated` + claim, "app-shaped operations" mirroring `supabase-data.ts` | applies **0001→0004 only** (pre-0007 behaviour) |
| Client unit tests | `src/lib/auth/__tests__/supabase-data.test.ts` | vitest + a mocked `supabase` client; asserts RPC argument names/values and insert payload keys (e.g. `expect(Object.keys(call!.args as object)).not.toContain("p_savings_inr")`) | vitest, mocked client |
| Store tests | `src/lib/store/__tests__/*.test.ts` | vitest, module mocks for `supabase-data` | fixtures build `CookingStatsRow` literals |

**Baseline suite (independently re-run in M0.2.1):** `npx tsc --noEmit` exit 0;
`npx vitest run` exit 0 — 95 passed / 1 skipped files (96), 1,471 passed / 1 skipped tests (1,472).
It was **not** re-run in this design phase because no source or test file changed; the number is
carried as the last known green baseline and must be re-established after implementation.

**Nothing in this section was modified.** No test file was created, edited or deleted.

---

## 2. The twelve required tests, mapped

Each mission requirement maps to at least one concrete case. "U" = unit/vitest, "S" = SQL
(`verify-0008.sh`).

| # | Requirement | Cases |
|---|---|---|
| 1 | Complete cost written by RPC | **S-A1** `p_cost_complete = true` → row `cost_complete = true`, `savings_inr = delivery − cost`; **U-1** `recordCookingCompletion` sends `p_cost_complete: true` |
| 2 | Partial cost written by RPC | **S-A2** `false` → `cost_complete = false`, excluded from `total_saved`, present in `unverified_saved`; **U-2** sends `false` |
| 3 | Missing completeness metadata | **S-A3** 10-argument call → `cost_complete IS NULL`, `total_saved` unaffected; **U-3** `insertCompletedMeals` omits the key when `costComplete` is undefined |
| 4 | Historical rows | **S-A4** rows seeded pre-migration are `NULL` after 0008 and contribute 0 to `total_saved` while still counting in `meals_cooked`; **S-A5** no `savings_inr` / `cost_inr` value changed for any pre-existing row |
| 5 | TypeScript writer | **U-4** `insertCompletedMeals` sends `cost_complete: true` for a complete entry, `false` for a partial one, and no key for an unknown one; **U-5** `savings_inr` still equals `max(0, delivery − cost)` (unchanged behaviour, pinned so a future change is deliberate) |
| 6 | SQL aggregate excludes partial | **S-B1** one `true` + one `false`, same user → `total_saved` = the complete row only |
| 7 | SQL aggregate excludes unknown | **S-B2** one `true` + one `NULL` → `total_saved` = the complete row only; `verified_meals = 1` |
| 8 | Both writers consistent | **S-B3** the same three states written through **RPC** and through a direct `completed_meals` insert produce identical `total_saved` / `unverified_saved` / `verified_meals` for two users seeded the same way |
| 9 | Existing cooking history intact | **S-C1** `meals_cooked`, `last_completed_at`, `longest_streak`, `current_streak` are byte-identical to the 0007 view for the same seed; **S-C2** `fetchCompletedMeals`-equivalent `select *` still returns every row |
| 10 | Home/Profile handle unavailable totals | **U-6** the display selector returns `{kind:"none"}` for `verifiedMeals === undefined`, for `verifiedMeals === 0`, and for `totalSaved === 0` with `verifiedMeals > 0`; `{kind:"verified"}` only when `verifiedMeals > 0 && totalSaved > 0`; **U-7** `{kind:"unverifiedOnly"}` never renders "kept in your pocket" |
| 11 | Older client response compatibility | **S-A3** (10-arg RPC), **S-D1** (view returns 8 columns; a `select` of the original six still succeeds), **U-8** `fetchCookingStats` leaves the new fields `undefined` when the response omits them |
| 12 | No unrelated statistics lost | **S-C1** (streaks/meals identical), **S-C3** `cooking_streaks` table untouched, **S-C4** both base-table row counts unchanged by the migration |

---

## 3. SQL verification script design — `supabase/tests/verify-0008.sh`

Modelled exactly on `verify-0007.sh` (same helpers, same PASS/FAIL contract, same throwaway-DB
lifecycle, same `trap cleanup EXIT`). It applies a fixed list **0001→0008**.

### 3.1 Contract assertions

```
EXPECTED_SHAPE="1:user_id:uuid,2:meals_cooked:integer,3:total_saved:integer,\
4:last_completed_at:timestamp with time zone,5:longest_streak:integer,6:current_streak:integer,\
7:unverified_saved:integer,8:verified_meals:integer"
```
- A3: exact 8-column shape, first six unchanged.
- A4: `security_invoker=true` in `pg_class.reloptions`; `authenticated` SELECT = 1; `anon` = 0 and
  a real anonymous read fails with "permission denied".
- A2: `information_schema.columns` shows `cost_complete` as `boolean`, `is_nullable = YES`,
  `column_default IS NULL` on both tables.
- A13: policies and grants on `completed_meals` / `cooking_completions` unchanged (count + names).

### 3.2 Deterministic seed

Fixed UUIDs and fixed dates, as in 0007, so every expected number is arithmetic:

| User | Rows | Intent |
|---|---|---|
| `UA` | RPC `true`, cost 82 / delivery 303 | verified saving 221 |
| `UB` | RPC `false`, cost 82 / delivery 303 | partial: 0 verified, 221 unverified |
| `UC` | RPC with 10 args (no completeness) | unknown: 0 verified, saving in unverified |
| `UD` | RPC `true` ×2 on different days | verified streak + 2 verified meals |
| `UE` | RPC `true` + legacy mirror of the same dish-day | dedupe still counts once |
| `UF` | legacy `completed_meals` rows only (migrated history) | unknown, still counted as meals |
| `UG` | RPC `false` + legacy mirror `true` for the same dish-day | the RPC row wins (0007 rule) and is partial → 0 verified |
| `UH` | RPC `true` with delivery < cost | clamp still 0 savings, `verified_meals = 1` |

### 3.3 The historical test (A4/A5) needs a pre-migration state

`verify-0008.sh` must seed history **before** applying 0008:

```
apply 0001→0007 → seed legacy + RPC rows (10-arg form) → snapshot every row
→ apply 0008 → assert:
    every pre-existing row has cost_complete IS NULL
    every cost_inr / savings_inr / completed_at value is byte-identical to the snapshot
    meals_cooked / streaks identical to the 0007 view
    total_saved for those users == 0, unverified_saved == old total_saved
```
This is the only way to prove "nothing was rewritten" rather than assert it.

### 3.4 Compatibility assertions

- **A6** — call the 10-argument form *after* migration:
  `select public.record_cooking_completion('tok','r','R','2026-09-16 12:00Z','2026-09-16',1,20,400,82,303)`
  must return `recorded`, and the row must have `cost_complete IS NULL`. This is the single most
  important test: it is what a deployed client will do.
- **A6b** — assert the old function no longer exists:
  `select count(*) from pg_proc where proname='record_cooking_completion'` must be **1** (not 2).
  Two would mean an ambiguous call and a total write outage.
- **A7** — 11-argument calls with `true` / `false`; duplicate token returns `'duplicate'` and the
  row count does not change.
- **A12** — rollback → re-apply, per §6.

### 3.5 Isolation and refusal

- `UA` reads exactly one view row, its own.
- An identityless session (`reset request.jwt.claim.sub`) reads 0 rows.
- `set local role anon; select …` raises permission denied.
- A user cannot insert a `cooking_completions` row for another user (session-id CHECK + RLS) —
  carried over from `e2e-sim.mjs` step 9g, which already proves the mechanism.

### 3.6 `e2e-sim.mjs` decision (required)

`supabase/tests/e2e-sim.mjs` applies only 0001-0004 and asserts the **0003** double-count
behaviour, with hard-coded savings (`221`, `139`, …). It cannot validate 0008 and must not be
cited as doing so. Two acceptable dispositions, to be chosen at implementation time:

1. **Pin it** — leave it applying 0001-0004 as a historical harness (add a header note saying so),
   and rely on `verify-0008.sh` for current behaviour; or
2. **Extend it** — apply 0001-0008, add `cost_complete` to `appInsertMeal` / `appRecordCompletion`,
   and re-baseline `expectedA.saved` to the verified-only value.

Whichever is chosen, the change is to a **test file**, made in the implementation phase, not here.

---

## 4. Unit (vitest) test design

Extend — not replace — `src/lib/auth/__tests__/supabase-data.test.ts`, whose mock already asserts
RPC argument keys.

**U-1 / U-2 — Writer A transport.**
```
recordCookingCompletion({ ..., costComplete: true  }) → rpc args include p_cost_complete === true
recordCookingCompletion({ ..., costComplete: false }) → p_cost_complete === false
```

**U-3 — Writer B omission.**
```
insertCompletedMeals([entry without costComplete]) → insert payload has NO cost_complete key
```
(An absent key is what leaves the column `NULL`; sending `undefined` explicitly would also work
in PostgREST but is less explicit — pin the chosen form.)

**U-4 / U-5 — Writer B values.**
```
costComplete: true  → payload.cost_complete === true
costComplete: false → payload.cost_complete === false
savings_inr unchanged: max(0, deliveryCompareCost - cost)
```

**U-6 / U-7 / U-8 — display selector and response mapping.**
Extract the display decision from the JSX into a pure function (e.g.
`src/lib/engine/savings-display.ts`) so it is testable without a DOM, matching how M0.2 handled
copy (`partial-data.ts`). Cases:

| Input | Expected |
|---|---|
| `verifiedMeals: undefined, totalSaved: 421` (older server) | `none` |
| `verifiedMeals: 0, totalSaved: 0, unverifiedSaved: 421` | `unverifiedOnly` |
| `verifiedMeals: 0, totalSaved: 0` | `none` |
| `verifiedMeals: 3, totalSaved: 0` | `none` (never "₹0") |
| `verifiedMeals: 3, totalSaved: 421` | `verified(421)` |
| `fetchCookingStats` row without the new keys | `verifiedMeals === undefined` |

**U-9 — existing fixtures still compile.** `CookingStatsRow`'s new fields must be optional so the
eight `cloudStats` literals in the store tests (`cooking-stats.test.ts:174`,
`real-data.test.ts:259`, etc.) keep type-checking without edits.

---

## 5. How the migration can be tested safely before deployment

| Step | Environment | Contact with any real database |
|---|---|---|
| 1 | Developer machine; throwaway DB created and dropped by the script (`ruchi_verify_0008_$$`) | **none** |
| 2 | `bash supabase/tests/verify-0008.sh` — real Postgres, real PL/pgSQL, real RLS via the emulation | **none** |
| 3 | `npx tsc --noEmit` and `npx vitest run` | **none** |
| 4 | Optional: `supabase db reset` / `supabase start` local stack | local only, never remote |
| 5 | Staging project | requires explicit authorization |
| 6 | Production | requires explicit authorization — **not granted by M0.3** |

The script must refuse to run without a local `psql`, must never read a connection string from the
environment, and must never contain a project URL or key. `verify-0007.sh` already establishes this
posture (it only ever connects to `-d "$DB"` on the default socket).

**Pre-flight checks against the real schema (read-only, authorized separately):** confirm on
staging that `record_cooking_completion` has exactly one signature, that the view has six columns,
and that no dependent object references it — the design asserts no dependent exists (§4.5 of the
architecture), and this must be *verified* on the real project before applying, since `create or
replace view` cannot drop or reorder columns.

---

## 6. Rollback test procedure (A12)

Mirrors `verify-0007.sh`'s rollback section, which extracts the old view body with `awk` from the
committed migration rather than duplicating it.

```
1. apply 0001→0008, seed, record every aggregate
2. rollback:
     re-apply 0007's view body (extracted with awk, exactly as verify-0007.sh does)
     drop the 11-arg function, recreate the 10-arg one from 0003, re-grant
3. assert:
     view has 6 columns again; total_saved returns to the pre-0008 (inflated) numbers
     a 10-arg RPC call succeeds; an 11-arg call now fails
     cost_complete columns still exist and still hold their values
     no row was deleted; row counts unchanged
4. re-apply 0008; assert the verified-only numbers return and the 11-arg call works again
```

**The rollback must also assert the one dangerous window:** after rollback, a *new* client that
sends `p_cost_complete` gets "function not found". The test should prove that this is the *only*
failure mode and that no data is lost — the completion simply is not recorded until the client is
rolled back or the migration re-applied.

---

## 7. What cannot be tested here, and must not be claimed

| Not testable in this phase | Why |
|---|---|
| Any behaviour against real Supabase (RLS under PostgREST, JWT claims, schema cache) | no remote access authorized |
| PostgREST argument resolution (10 vs 11 args, named vs positional) | the emulation exercises Postgres, not PostgREST; `rpc()` name resolution must be verified on staging |
| Rendered Home/Profile output | no browser run in this phase; M0.2.1 established the preview cannot reach loopback |
| Long-tail data behaviour (accounts with thousands of rows, mixed vintages) | needs a real dataset; the design is row-count independent but the arithmetic should be spot-checked on staging |
| `supabase gen types` output | no generated types exist in the repository |

Every item above must appear as **unverified** in the implementation report, not as a pass.

---

## 8. Non-modification statement

No test file, SQL file, migration, script or configuration was created, edited or deleted in this
phase. `supabase/tests/` and `supabase/migrations/` are byte-identical to their state at
`9bb67bd…`. The four M0.3 documents in `audit-work/` are the only files written.
