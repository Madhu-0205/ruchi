# RUCHI M0.2.1 — Closure Report

**Phase:** M0.2.1 — independent closure review of M0.2
**Branch:** `main` · **HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1`
**Date:** 2026-11-28
**Execution:** strictly read-only
**Documents:** this report · `RUCHI_M0_2_1_INDEPENDENT_REVIEW.md` ·
`RUCHI_M0_2_1_FINDINGS_REGISTER.md` · `RUCHI_M0_2_1_M1_READINESS_GATE.md`

---

## 1. Verdict

# NOT APPROVED

M0.2 fixed four of the five findings it was scoped for, and fixed the fifth incompletely. One
user-visible money claim — the account-level savings total shown on Home and Profile — is still
built entirely from costs that exclude ingredients the engine could not measure, and nothing in
the round trip records which costs were complete. That is the exact condition the mission
defines for NOT APPROVED:

> *Any user-visible complete savings claim can still include partial or unknown cost data.*

The client-side work is sound and is not the reason for the verdict. M0.2 disclosed this gap
openly instead of hiding it; the review reaches the same conclusion it did.

**APPROVED WITH CONDITIONS was considered and rejected:** that grade requires "no misleading
savings claim is exposed". `HomeScreen.tsx:548` prints *"₹1,840 kept in your pocket."* — a
definite amount, no qualifier — computed from partial costs.

---

## 2. Finding-by-finding status

| ID | M0.2 finding | Severity | Independent status | Basis |
|---|---|---|---|---|
| **F-01** | Allergy policy default hardening | High (latent) | **RESOLVED** | `allergens.ts:96` fails closed on missing/null/malformed/contradictory input; marker required on trusted state (`types:286`); optional only at the untrusted policy edge; every producer and all 17 callers inspected; browsing preserved diet-filtered with an explicit no-safety-claim notice; recommendations, cooking and notifications blocked |
| **F-02** | Featured hero completeness | Medium | **PARTIAL** | Both hero call sites use `featuredMealClaims` (`partial-data.ts:141`); 5 of 6 combinations correct; unavailable nutrition renders `—`, never `0`; complete recipes unchanged. **Open:** a recipe with no priced line at all renders `from ₹0` instead of `—` (R-03, unreachable in the current catalog). No rendered-DOM check exists (R-09) |
| **F-03** | Savings integrity | High | **NOT RESOLVED** | Every client surface gated (`personality.ts:223-231` requires `costComplete`; MealDetail, CookingMode, weekly total, per-meal, analytics). **Open:** server `savings_inr` is derived from `cost_inr` with no completeness input (`0003:48`), a second client writer inserts savings with no gate (`supabase-data.ts:195`), the 0007 view sums both (`0007:88`), and Home/Profile render the total unqualified |
| **F-05** | Partial-data explanations | Medium | **RESOLVED** | Six distinct `MissingEvidenceKind` values set where the evidence is checked (`measurement-resolver.ts` 269-371, `nutrition.ts` 367/380), propagated through `units.ts:165-171`; density ≠ piece mass; capacity tested before density; composition ≠ conversion; unknown ids named; one shared sentence; no consumer parses prose. Only the `invalid_input` default is imperfect (R-04, Low) |
| **F-06** | Persisted completeness (client) | Medium | **RESOLVED within scope** | Optional markers (`types:375-387`), written from the engine's own flags (`CookingMode:306-307`), preserved-but-never-invented by the envelope (`envelope.ts:209-217`), and consumed fail-closed by both readers. Historical rows untouched; nothing relabelled. Server records carry no equivalent metadata (R-02) |

Unchanged, out of scope, still open from M0.1: **F-04** (Telugu alias coverage), **F-07**
(`check-now` route test), **F-08** (stale authored `nutritionPerServing`, unused), **F-11**
(`discoverCategories` naming). M0.2 did not touch them, correctly.

---

## 3. The full server-side savings data flow

Traced end to end from the cook to the pixel:

```
CookingMode.finishCook
  CookingMode.tsx:289-291   computeCostBreakdown → costTotals.total (a FLOOR: unresolved lines add nothing)
                            markers: nutritionComplete / costComplete (306-307)

logCookedMeal
  store/index.ts:1125+      local history entry keeps cost + both markers

  ├─ write A: store/index.ts:1148-1158 → recordCookingCompletion
  │    supabase-data.ts:312-325   p_cost_inr = floor, p_delivery_compare_inr
  │    0003_cooking_stats.sql     record_cooking_completion(...)   ← NO completeness parameter
  │    0003_cooking_stats.sql:48  savings_inr GENERATED = greatest(0, delivery_compare_inr - cost_inr)
  │
  └─ write B: store/index.ts:437-452 → insertCompletedMeals
       supabase-data.ts:195       savings_inr = max(0, deliveryCompareCost - cost)   ← NO gate, computed in TS
       0001_ruchi_init.sql:49     completed_meals.savings_inr int

aggregation
  0007_cooking_stats_dedupe.sql:38-100   union(completions, deduped legacy) → sum(savings_inr) → total_saved (88)

response
  supabase-data.ts:330-353      fetchCookingStats → cloudStats.totalSaved = total_saved (348)

display
  HomeScreen.tsx:467, 548       hasRealStats (mealsCooked > 0) → "₹X kept in your pocket."   ← no qualifier
  HomeScreen.tsx:623-631        "₹X" under the label "estimated saved"
  ProfileScreen.tsx:411, 1231   "est. ₹X saved" (all-time, signed in)
```

**The seven determinations the mission asked for**

1. **Where it is created/updated** — two independent writers, both append-only; the derived
   column in `cooking_completions` and a client-computed int in `completed_meals`.
2. **Can `cost_inr` represent a partial cost?** Yes, and normally does: 162 of 163 recipes have
   at least one unmeasurable line, and the client sends the sum of what it could price.
3. **Does a completeness flag exist anywhere server-side?** No.
   `grep -r "cost_complete\|costComplete\|nutrition_complete" supabase/` → **0 matches**. Both
   tables are numeric/timestamp only; `profiles.extras` is per-user, not per-meal.
4. **Does `totalSaved` include rows of unknown completeness?** Yes — every row, unconditionally;
   there is no expression for completeness to test.
5. **Can the server distinguish complete from partial?** No, from any column or join.
6. **Can existing SQL conditions safely exclude unknown records?** No. Any predicate
   (`cost_inr = 0`, a date cutoff, a recipe allowlist) would *assign* completeness rather than
   detect it, and each is false for real rows. Both tables permit a genuine cost of 0
   (`check (cost_inr between 0 and 100000)`).
7. **Can historical data be interpreted safely?** No. Existing rows are mutually
   indistinguishable and no completeness value is recoverable without inventing one.

**Net effect for a real user.** The stored saving is `delivery − (cost of the ingredients we can
price)`, which is larger than `delivery − (true cost)`. The aggregate therefore overstates what
the user kept, every time a partial recipe is cooked, and Home states it as money in their pocket.

---

## 4. Is a database migration genuinely required?

**Yes — to resolve it. No migration-free option corrects the stored figure.**

| Alternative evaluated | Result |
|---|---|
| Reuse metadata that already exists | **Not possible.** No per-meal JSON/text column; all value columns are CHECK-constrained numerics. |
| Exclude unknown-completeness records via SQL | **Not possible honestly.** No column identifies them; a heuristic would mislabel genuine rows. |
| Safe view/query adjustment using existing fields | **Not possible.** A view can only test what exists. |
| Temporary suppression of the aggregate | **Partial, client-only, and not a resolution.** Hiding `cloudStats.totalSaved` removes the false claim from the UI but leaves `cooking_stats.total_saved` wrong (it is read by `supabase/tests/e2e-sim.mjs:285-295, 317, 344`). Suppressing it *in SQL* is itself a migration. |
| Write-side change instead of a schema change (stop sending cost/delivery for partial cooks) | Requires a new RPC body (a migration), cannot repair already-stored rows, and would fabricate a zero cost. |
| New completeness column + migration | **The only correct option:** `cost_complete boolean not null default false` (default `false` = unknown, never `true`), written by `record_cooking_completion` and `insertCompletedMeals`, with the 0007 view summing `savings_inr` only where true. Historical rows stay `false` and stop contributing — the same fail-closed direction M0.2 already chose locally. |

The historical-data question is what forces the migration. A write-side change fixes the future;
only a new field can separate the past, and nothing in the present schema can.

**Not executed.** No schema change, no migration, no DDL and no data write was performed in this
phase, and none should be without explicit authorisation.

---

## 5. What remains blocked

| Blocked | Why |
|---|---|
| M0.2 closure | F-03 is not resolved; R-01 (High) is open |
| Any M1 work that treats savings, "money kept", ROI or value-per-cook as ground truth | The only server-side money figure is wrong in the user's favour |
| M1 grocery/basket cost intelligence | Cost completeness is unsolved downstream; basket totals would inherit the same defect |
| Any claim that the product never overstates savings | It still does, on Home and Profile |
| Regression protection for the server path | R-10: no test covers `insertCompletedMeals`, the view or `total_saved`, and the existing server e2e asserts today's behaviour |

**Not blocked:** the client-side trust work (F-01, F-05, F-06, client F-03), which is complete and
verified; F-02 fix-up (R-03) which is a two-line builder change plus one assertion.

---

## 6. M1 readiness

Full assessment in `RUCHI_M0_2_1_M1_READINESS_GATE.md`. Summary:

| Area | Readiness |
|---|---|
| Allergy safety | **READY** — fail-closed primitive, required type, every caller gated |
| Food identity | **NOT READY** — F-04 alias coverage unchanged; unknown input fails safe but coverage is thin |
| Measurement engine | **READY WITH CONDITIONS** — deterministic and correctly classified, but the evidence base is one density (water) and no household capacities |
| Nutrition integrity | **READY WITH CONDITIONS** — 1 of 163 recipes complete; F-08 stale authored values still present (unused) |
| Client-side savings | **READY** |
| Server-side savings | **NOT READY — blocking** |
| Inventory and grocery arithmetic | **NOT READY** — inventory is presence-only (`qtyKnown?: boolean // MVP: track presence, not quantity`); quantity arithmetic has no data to stand on |

**M1 gate: BLOCKED** for anything that depends on money, basket cost or quantity arithmetic.
Allergy, measurement and client-trust work could proceed in parallel. No M1 implementation was
started and no migration was executed.

---

## 7. Verification actually performed

| Check | Command | Exit | Result |
|---|---|---|---|
| Typecheck | `npx tsc --noEmit` | **0** | clean |
| Full suite | `npx vitest run` | **0** | 95 files passed, 1 skipped (96) · 1,471 tests passed, 1 skipped (1,472) |
| M0.2 suite size | counted from source | — | 24 tests: F-01 ×6, F-02 ×5, F-03 ×4, F-05 ×5, F-06 ×4 |
| `next lint` / `next build` | not run | — | M0.2 reports exit 0 each; **accepted as reported, not re-verified** |

**Not performed, and not claimed:**

- **No browser or visual verification.** M0.2's attempt failed (`chrome-error://chromewebdata/`
  for both `127.0.0.1` and `localhost`), and this phase must not start servers. Every UI
  statement in these documents is a **builder-level** finding, and the JSX that prints it is
  typechecked but never rendered.
- **No live Supabase**, no RLS check, no RPC call, no notification delivery, no cron run, no
  signed-in session, no screenshot.
- **No migration application** and no database connection.

---

## 8. Read-only execution confirmation

| Item | Value |
|---|---|
| Branch before / after | `main` / `main` |
| HEAD before / after | `9bb67bd0226d3d258589e26681e07a724ae04eb1` / identical |
| `git status --short` before | 331 |
| `git status --short` after | 335 (the four review documents) |
| Staged changes | none |
| Commits / pushes | none |
| `reset` / `clean` / `stash` / `rebase` / `checkout` | none run |
| Dependencies installed | none |
| Application code, tests, config, schema, migrations modified | **none** |
| Files created | exactly the four documents named in §1 |

No earlier audit document was modified or overwritten. The three M0.2 reports remain exactly as
delivered.

---

## 9. Reconciliation of M0.2's own numbers

| Claim | Finding |
|---|---|
| 21 production files, 1 new | Consistent — all 21 paths exist with the described change |
| 10 test files, 1 new | Consistent with the cited paths |
| Three new reports | Present, unmodified |
| Five findings resolved | **Four (F-01, F-05, F-06-in-scope) plus one partial (F-02) and one open (F-03)** |
| `git status` 326 → 331 | **Count correct, attribution wrong.** The implementation report says 326 → 328 "exactly the two new source files", but `src/lib/food/` was already an untracked directory, so files added inside it add no status entries. 331 − 326 = +5 = the 3 required documents + 2 entries that cannot be attributed. Recorded as R-08 (Low, documentation) |

**Exact per-file attribution of M0.2 versus pre-existing dirty work is not establishable.** The
baseline was recorded as a count, not a file list, and `git diff` against HEAD mixes M0.2 with the
B0.8/Clerk/P1 work that already touched several of the same files. The M0.2 file list is credible
and matches the source; the boundary itself cannot be reconstructed.

---

## 10. Path to closure

1. **Authorise and apply one migration** adding `cost_complete boolean not null default false`
   to the completion records, write it from `record_cooking_completion` and
   `insertCompletedMeals`, default `false` for all existing rows, and sum `savings_inr` in the
   0007 view only where true. (R-01, R-02)
2. **Amend the server e2e expectations** and add a case proving a `cost_complete = false` row
   contributes 0. (R-10)
3. **Qualify or withhold the aggregate** until step 1 ships, so no release window shows an
   unqualified "kept in your pocket" figure.
4. **Disposition R-03** (`from ₹0`) and **R-07** (ungated protein total) — both small.
5. **Record R-05, R-06, R-08, R-09** as accepted follow-ups; none blocks.

After 1-3, F-03 becomes RESOLVED and the verdict can become APPROVED. No M1 work was started.
