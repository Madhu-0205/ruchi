# RUCHI M0.3 — Findings Register (Independent Review)

**Review:** independent, read-only audit of the M0.3 savings-integrity implementation
**Head:** `9bb67bd0226d3d258589e26681e07a724ae04eb1` · **Date:** 2026-11-28
**Totals:** 10 findings — 0 Critical, 0 High, 2 Medium, 5 Low, 1 Trivial, 2 Informational
**Blocking:** F-02 blocks **production migration** only. No finding blocks **closure**.

Severity scale: Critical (wrong money or data loss reachable) · High (silent integrity failure) ·
Medium (operational or trust hazard, no wrong amount reachable today) · Low (test/doc/robustness
gap) · Trivial (cosmetic).

---

## F-01 — `revoke execute … from public` changes the function's privilege posture, and the change
## is untested

| Field | Value |
|---|---|
| **Severity** | Low |
| **Location** | `supabase/migrations/0008_cost_completeness.sql:162-170` (grants) vs `supabase/migrations/0003_cooking_stats.sql:213-216` |
| **Blocks** | No (closure or production), provided the staging check below is done |

**Evidence.** 0003 granted `EXECUTE` to `authenticated` and revoked it from `anon`, leaving the
default `EXECUTE … TO PUBLIC` in place. 0008 re-issues the `authenticated` grant and additionally
runs `revoke execute … from anon` **and** `… from public`.

**Reasoning.** In PostgreSQL a role holds a privilege if it is granted to the role, to a role it is
a member of, **or to `PUBLIC`**. So 0003's `revoke … from anon` did not actually refuse `anon` at
the privilege system — `anon` could reach the function and would then be stopped by the
`auth.uid() is null` guard. 0008's `revoke … from public` closes that latent hole. The mirror-image
consequence is the real content of this finding: a role that is neither `authenticated` nor the
owner — notably Supabase's `service_role` — now loses `EXECUTE` unless it also holds an explicit
grant (Supabase's default-privilege setup normally supplies one, but that is an assumption about
the target project, not something this repository proves).

**Impact.** No in-repo caller is affected. Grep across the tree finds exactly one caller of
`record_cooking_completion` — `src/lib/auth/supabase-data.ts:343`, the browser client acting as
`authenticated`. The service-role client (`src/lib/auth/api-auth.ts:59-66`,
`src/app/api/notifications/run/route.ts:29-41`) is used for **table** reads/writes only. The risk
is a future server-side caller, and the risk that a staging/production project lacks the default
grant.

**Remediation.** On staging, after applying, confirm both call shapes still succeed through the
anon-key client. Decide deliberately whether to keep the `PUBLIC` revoke (it is an improvement —
record it as an intentional posture change in the migration header, which currently does not
mention it). If any server-side path is ever added, grant `EXECUTE` to that role explicitly.

---

## F-02 — The approved design's rollback SQL fails as written, and no rollback artifact exists

| Field | Value |
|---|---|
| **Severity** | Medium |
| **Location** | `audit-work/RUCHI_M0_3_MIGRATION_PROPOSAL.md:378-420` (esp. `:387` "restore the 0007 view body verbatim"); corrected only in prose in the implementation reports (D-13) and in `supabase/tests/verify-0008.sh:352-375` |
| **Blocks** | **Production migration — yes.** Closure — no |

**Evidence.** Proposal §10 instructs: re-apply 0007's view body verbatim, then recreate the
ten-argument function. Applied literally against an eight-column view, the first step fails:

```
ERROR: cannot drop columns from view "cooking_stats"
```

The harness reproduced exactly that on its first run (4 failing assertions) before the sequence was
corrected to `drop view public.cooking_stats` → apply the 0007 body → re-issue its grants →
recreate the ten-argument function → re-grant.

**Reasoning.** `CREATE OR REPLACE VIEW` may append or modify columns but may not remove them. The
view is a terminal read surface (verified: nothing in `supabase/` selects from it; the only reader
is `supabase-data.ts:373`), so dropping it is safe, but the drop also discards its grants, which
must be re-issued.

**Impact.** During an incident, an operator following the *approved* document hits an error
partway through rollback — the view is left at eight columns with `total_saved` still
verified-only, while the operator believes a rollback is in progress. The technically correct
information exists, but in a different document from the one an operator would reach for, and there
is no `supabase/migrations/0008_rollback.sql` to run.

**Remediation.** Either (a) supersede §10 of the approved proposal with the corrected sequence and
mark the old text as superseded (an owner-approved documentation edit — this audit may not make
it), or (b) add a reviewed `0008_rollback.sql` containing the drop → 0007 body → grants → 0003
function → grants sequence. Keep the harness's round-trip assertions either way.

---

## F-03 — A monetary savings claim outside the selector exists in the nudges engine

| Field | Value |
|---|---|
| **Severity** | Medium |
| **Location** | `src/lib/engine/nudge.ts:88-94` (`savedThisWeek > 0` gate, `` `You saved ₹${…} this week.` ``) |
| **Blocks** | No — the code is unreachable today. Blocks any revival of the nudge inbox |

**Evidence.** The template builds a rupee claim from `NudgeInput.savedThisWeek`
(`nudge.ts:17`) with no reference to `savingsDisplay` and no notion of verified completeness.
`buildNudges` has **no caller anywhere in the repository**: a tree-wide grep finds only its
definition (`:22`), its input type (`:17`), its own body, and a reference in
`audit-work/PROFILE_AND_BRAND_REVIEW.md:909`, which records that the Profile effect consuming it
was deliberately removed ("`buildNudges`, `nudges`, `upsertNudges` and `markNudgesRead` now have
**no UI consumer** (dead surface, still exercised by tests)").

**Reasoning.** Mission §12 requires **every** user-facing money claim to follow the new contract.
This one does not; it merely happens to be disconnected. The M0.3 reports state that "no
notification path makes a savings claim" — true of the server pipeline (`notifications/pipeline.ts`
uses `savings_inr` only to reconstruct `deliveryCompareCost`), but it omits this in-app template,
which is the kind of gap an audit exists to find.

**Impact.** No user sees it today, so no wrong amount is reachable. If the inbox is rebuilt (the
brand review leaves that decision open) this becomes an unqualified "You saved ₹X this week"
generated from a local, possibly partial-cost figure — exactly the claim M0.3 removed.

**Remediation.** Delete the savings nudge, or route it through `savingsDisplay` when the inbox
returns; add a test asserting it cannot emit a rupee amount without a verified source.

---

## F-04 — The harness never asserts that a non-`authenticated` role cannot EXECUTE the RPC

| Field | Value |
|---|---|
| **Severity** | Low |
| **Location** | `supabase/tests/verify-0008.sh:192-199` (grants section) |
| **Blocks** | No |

**Evidence.** The harness asserts `authenticated` holds `SELECT` on the view, `anon` does not, and
that `set role anon` cannot read the view. It never attempts
`set local role anon; select public.record_cooking_completion(...)` to prove `permission denied`,
and never inspects `proacl` for the new function.

**Reasoning.** F-01's `revoke … from public` is the one privilege statement whose intent is
invisible to a `role_table_grants` query (function privileges live in `pg_proc.proacl`). Without an
assertion, a future edit that drops the revoke would pass every existing check.

**Impact.** A regression in execute grants goes unnoticed; the improvement of F-01 is unprotected.

**Remediation.** Add two assertions: `anon` executing the RPC raises `permission denied`, and
`proacl` for the new signature does not contain `=X/` (PUBLIC execute).

---

## F-05 — The "nothing was rewritten" snapshot does not cover every column

| Field | Value |
|---|---|
| **Severity** | Low |
| **Location** | `supabase/tests/verify-0008.sh:137-149` (`snapshot()`) |
| **Blocks** | No |

**Evidence.** The snapshot aggregates `id, recipe_id, cost_inr, savings_inr, completed_at,
local_date, servings, protein_g, calories`. It omits `session_token`, `session_id`, `recipe_name`,
`delivery_compare_inr` and `created_at` (and `user_id`, implied by the `where`).

**Reasoning.** The test is a genuine pre/post comparison, so it proves more than the reports claim
for the columns it covers. But a hypothetical rewrite of `delivery_compare_inr` or `created_at`
would pass, and `delivery_compare_inr` is the field that feeds the *stored* `savings_inr`
expression — the most sensitive of the omitted columns.

**Impact.** Weaker proof than the report implies. The migration contains no `UPDATE`, so the risk
is theoretical, but the evidence should match the claim.

**Remediation.** Snapshot whole rows instead: `select string_agg(t::text, ',' order by t.id) from
public.cooking_completions t`. Column-order independent and complete.

---

## F-06 — No negative or non-numeric savings row is exercised

| Field | Value |
|---|---|
| **Severity** | Low |
| **Location** | `supabase/tests/verify-0008.sh` (seed set); schema reference `supabase/migrations/0001_ruchi_init.sql:49` |
| **Blocks** | No |

**Evidence.** `completed_meals.savings_inr int not null default 0` has **no CHECK constraint**, and
the table grants `insert` to `authenticated`, so a client can store a negative value directly.
`cooking_completions.savings_inr` cannot be negative (generated `greatest(0, …)`).

**Reasoning.** I derived the behaviour by hand: with `savings_inr = -50`, the verified arm
`case when cost_complete is true then greatest(0,-50) else 0 end` yields 0, and the unverified arm
likewise yields 0, so a negative row contributes to neither total and cannot corrupt an aggregate.
The `greatest(0, …)` guard is present in **both** expressions (`0008:224-227`, `:238-241`).

**Impact.** Correct by construction but unpinned; a later edit that removes `greatest` would
silently let a negative "saving" reduce a total, and nothing would fail.

**Remediation.** Seed one legacy row with `savings_inr = -50` and assert both aggregates are
unchanged and `meals_cooked` still counts it.

---

## F-07 — Indentation damage in the ProfileScreen stats card

| Field | Value |
|---|---|
| **Severity** | Trivial |
| **Location** | `src/components/screens/ProfileScreen.tsx:414` |
| **Blocks** | No |

**Evidence.**

```
413:            ? {
414:                                  meals: cloudStats.mealsCooked,
415:                // Only the verified aggregate may be shown; anything else is
417:                saved: savings.kind === "verified" ? savings.amount : 0,
```

`meals:` sits at ~34 spaces where its sibling `saved:` uses 16.

**Reasoning.** Whitespace only. `tsc --noEmit` and `next lint` both pass; no behavioural effect.

**Impact.** Cosmetic; makes a reviewed diff harder to read.

**Remediation.** Re-indent the property.

---

## F-08 — `unverifiedSaved` is exposed to client state, guarded only by convention

| Field | Value |
|---|---|
| **Severity** | Low |
| **Location** | `src/lib/auth/supabase-data.ts:311-313` (type), `:392-394` (mapping); `src/lib/engine/savings-display.ts:35` (`unverifiedOnly`) |
| **Blocks** | No |

**Evidence.** The view exposes `unverified_saved`, `fetchCookingStats` maps it into
`CookingStatsRow.unverifiedSaved`, and the selector returns it as
`{ kind: "unverifiedOnly", amount }`. No component reads it (verified by grep across `src/`), and
its doc comment states it must never be presented as money saved.

**Reasoning.** The owner's decision — suppress unverified historical savings in the UI — is
enforced at two render sites and one pure function. Nothing in the type system stops a future
`₹{cloudStats.unverifiedSaved}`. That is acceptable for now but is a discipline boundary, not a
structural one.

**Impact.** A future surface could resurrect exactly the claim M0.3 removed, and it would look
like ordinary code.

**Remediation.** Keep the value (the design preserves it deliberately) but make misuse harder: e.g.
name the client field `historicalUnverifiedSaved`, or wrap it in a branded type that only
`unverifiedOnly` accepts. Document the rule at the mapping site as well as the type.

---

## F-09 — One of four independent full-suite runs failed a single test

| Field | Value |
|---|---|
| **Severity** | Low |
| **Location** | Suite-wide (exact test **not identified**); observed at 20:33 local during this audit |
| **Blocks** | No |

**Evidence.** Run 1 of 4 during this audit:

```
 Test Files  1 failed | 95 passed | 1 skipped (97)
      Tests  1 failed | 1490 passed | 1 skipped (1492)
   Duration  68.15s
```

The captured output was truncated to the last lines before the failing test's name, so I cannot
name it. Three subsequent full runs are green (96 passed / 1 skipped files, 1,491 passed / 1
skipped tests), and the two M0.3 test files pass **47/47** in isolation. The 68 s duration against
a ~30 s baseline suggests machine load rather than a logic defect.

**Reasoning.** A green suite is part of the acceptance gate, so an observed failure must be
reported even though it did not recur. It is not attributable to M0.3: the new tests are
deterministic pure-function and payload assertions, and they ran in every green run.

**Impact.** The implementation report's "1,491 passed" is reproducible but **not deterministic**; a
CI gate could intermittently fail for an unrelated reason.

**Remediation.** On recurrence, capture the full output (`npx vitest run > file 2>&1`) to identify
the test, then remove its time/load sensitivity. Do not treat the suite as stable until a flake is
either identified or shown to be environmental.

---

## F-10 — Informational: report claims I could verify, and one I could not

| Field | Value |
|---|---|
| **Severity** | Informational |
| **Location** | the four `RUCHI_M0_3_*` implementation reports |
| **Blocks** | No |

**Verified independently and accurate:** `tsc` exit 0; `verify-0008.sh` 59 PASS / 0 FAIL (re-run
by me); `verify-0007.sh` green (re-run by me); M0.3 test files 47/47; `git status` 339 → 343 at
implementation end; every file:line anchor I spot-checked resolved to the claimed code
(`HomeScreen.tsx:472, 551-556, 630`; `ProfileScreen.tsx:143, 417`; `store/index.ts:1167`;
`supabase-data.ts:202, 222, 337, 357-359, 390-393`; `0008` lines 71-90, 162-170, 177, 226, 240,
243, 251).

**Overstated:** "1,491 passed" is presented as a settled result; it is reproducible (3 of 4 runs)
but not deterministic (F-09).

**Incomplete:** the reports' money-surface sweep (`§12` of the mission, area E here) does not
mention `nudge.ts:91` (F-03). The statement "no notification path makes a savings claim" remains
true for the *server* pipeline, but reads as a complete sweep of money claims, which it is not.

**Remediation.** Correct the wording rather than the code: state the suite result with its
run count, and list `nudge.ts` as a known non-selector claim surface with its dead-code status.
