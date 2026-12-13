# RUCHI — Phase B0.8.1 Implementation Readiness

## Can B0.9 begin against the B0.8 specification as written?

Date: 2026-11-15<br>
Phase: B0.8.1<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`<br>
Mode: read-only review — no implementation, no SQL execution, no database change

Companion documents:

- `RUCHI_PHASE_B0_8_1_INDEPENDENT_REVIEW.md`
- `RUCHI_PHASE_B0_8_1_FINDINGS_REGISTER.md`
- `RUCHI_PHASE_B0_8_1_CLOSURE_REPORT.md`

---

## 1. Question

Is the B0.8 architecture safe, internally consistent, implementable and production-ready enough that B0.9 may begin implementing it without re-opening design decisions?

## 2. Answer

**No.** The architecture is directionally correct and its CAS/idempotency core is credible, but seven findings must be resolved *in the documents* before implementation. Three of them (F-01, F-02, F-03) are safety defects that would ship unsafe allergy notifications. Two (F-05, F-06) leave defined user populations permanently broken with no recovery operation. Two (F-04, F-07) are contract defects that produce broken conflict handling and silent loss of an unsent allergy change.

Implementing B0.9 against the current text would either implement the defects or force the implementer to invent the missing contracts — which is design work that belongs in B0.8, reviewed, rather than in an implementation phase.

---

## 3. Readiness by area

| Area | Ready? | Basis |
|---|---|---|
| Table and column naming consistency | Yes | Consistent across all eight documents |
| Revision semantics (server-assigned, monotonic) | Yes | Consistent; CAS shape correct |
| Mutation idempotency (concept and ledger) | Yes with conditions | F-13 (canonicalisation), F-10 (dedup key) |
| CAS atomicity (advisory + row lock) | Yes | Locks correctly scoped and both necessary |
| Ownership / RLS / grants | Yes | `auth.uid()` derived in definer; direct writes revoked |
| Backfill mapping | Yes with conditions | F-11 (audit count), §4.2 partial-failure evidence |
| Rollback | Yes with conditions | Non-destructive; truncate path must stay forbidden |
| Notification read path | No | F-01, F-02, and read validation not specified |
| Notification claim helper | **No** | F-01, F-02, F-10 |
| Legacy-client compatibility | **No** | F-03; rollout guard is an open decision, not enforced |
| Confirmation generation semantics | **No** | F-05; promotion path undefined |
| Conflict contract | **No** | F-04, F-06 |
| Local outbox durability | **No** | F-07; F-12 |
| Test matrix as evidence plan | No | Missing coverage for every blocking finding |
| Rollout sequencing | Partially | Stages exist; the safety gate at stage 7 is advisory |

---

## 4. Blocking findings and required corrections

Each must be corrected in the named document. None may be deferred to implementation.

### Blocking set

| ID | Severity | Correction required in |
|---|---|---|
| F-01 | CRITICAL | `SECURITY_AND_NOTIFICATION_DESIGN.md` §6 |
| F-02 | CRITICAL | `SECURITY_AND_NOTIFICATION_DESIGN.md` §6, §7 |
| F-03 | CRITICAL | `ROLLOUT_AND_ROLLBACK_PLAN.md` §13 → schema + eligibility table |
| F-04 | HIGH | `DATABASE_MIGRATION_DESIGN.md` §5.1 and/or `API_AND_OUTBOX_CONTRACT.md` §3 |
| F-05 | HIGH | `IMPLEMENTATION_SPEC.md` §3.2 + UI contract + `TEST_ACCEPTANCE_MATRIX.md` B5 |
| F-06 | HIGH | `CONFLICT_AND_RECOVERY_DESIGN.md` §5.1 + API §11 |
| F-07 | HIGH | `API_AND_OUTBOX_CONTRACT.md` §5, §9 |

### F-01 — Null expected revision (CRITICAL)

Add an explicit null/low guard before reading, and use `IS DISTINCT FROM` for the revision comparison so the null case cannot fall through. Add the null-revision test row. The current `revision <> NULL` → `NULL` → check skipped path is a concrete, deterministic bypass of the notification safety guarantee.

### F-02 — Claim does not revalidate allergen IDs or array shape (CRITICAL)

The claim helper must enforce the full §8 eligibility table inside its own transaction: array type, string elements, status/array invariant, and unknown-ID rejection via `is_known_food_allergen`. The read function must apply the same predicate set so the two cannot drift. The table should gain a string-element `CHECK` as defence-in-depth.

### F-03 — Legacy-client food writes (CRITICAL)

Promote the `legacy_food_write_at` guard from an open decision to a required part of the schema and the eligibility table. Alternatively, keep notifications off for all users until old clients cannot write food, stated as a rollout gate rather than a recommendation. The documents may not claim cross-device allergy safety while knowingly leaving a path where an old client's allergy change is invisible and the user remains notification-eligible.

### F-04 — Conflict `current` shape (HIGH)

Either return the complete `FoodPreferenceDocument` (`createdAt`, `lastMutationId`, `conflictBlockedAt` included) or narrow the API type. One document type should be used everywhere; a contract test must assert key-set equality.

### F-05 — Generation-1 promotion (HIGH)

Define the operation (recommended: ordinary CAS commit re-stamps generation 2), the UI affordance, and the acceptance path from generation 1 to eligible. Existing users must not be permanently and invisibly notification-ineligible.

### F-06 — “Use account” clears the server guard (HIGH)

Define a server operation that clears `conflict_blocked` with a revision check (no-op CAS commit or explicit resolve RPC). Reconcile test D35 and C27 with that single operation.

### F-07 — Outbox clobbered by a second tab (HIGH)

Give the outbox its own owner-scoped key with its own CAS, or merge-on-write under a single-writer token. State the choice explicitly in §5 and §9, and add a two-tab acceptance test.

---

## 5. Non-blocking corrections required before specific sub-steps

These do not block the start of implementation but must be resolved before the step named.

| ID | Resolve before |
|---|---|
| F-08 | The first `content_hash` computation (choose and constrain the algorithm) |
| F-09 | Any registry change after first confirmation (version column and stamping) |
| F-10 | Enabling the claim helper in production |
| F-11 | Running the backfill |
| F-12 | Shipping the offline editor |
| F-13 | Freezing the fingerprint format |
| F-14 | Stage 8 observability review |
| F-15–F-18 | Code review of the affected module |

---

## 6. Evidence status

- **Inspected:** all eight B0.8 documents; `supabase/migrations/0001…0007`; `src/lib/auth/supabase-data.ts`; `src/lib/store/index.ts`; `src/lib/store/persistence/storage.ts`; `src/lib/store/persistence/envelope.ts`; `src/lib/store/persistence/adoption.ts`; `src/lib/notifications/pipeline.ts`, `opportunities.ts`, `ledger.ts`; both notification API routes; `src/components/screens/ProfileScreen.tsx`; relevant tests.
- **Inferred:** all PostgreSQL and PL/pgSQL semantics (including the null-comparison bypass). Not executed.
- **Tested:** nothing. No SQL was run, no database was touched, no test suite was executed, no browser session was opened.
- **UNVERIFIED:** live Supabase RLS behavior, actual backfill volume and duration, real browser storage timing, push-provider delivery timing.

No claim in this report depends on live-environment evidence.

---

## 7. Conditions for approval at the next review

The next review can approve implementation when:

1. F-01 through F-07 are corrected in the documents (not in code), with the corrected SQL sketches and contracts included.
2. The eligibility table, the read function's validation and the claim helper's validation are stated as one predicate set in one place, and the other document references it.
3. The test matrix gains a row for every blocking finding.
4. The rollout plan states the legacy-client gate as an enforced mechanism with a named schema object and a named eligibility predicate, or as a hard “notifications off” gate.
5. No new contradiction is introduced between the eight documents.

Items F-08 through F-18 may remain open if they are explicitly assigned to a B0.9 step.

---

## 8. Recommendation

The B0.8 design is the right architecture and should not be discarded. Its CAS, locking, ledger and backfill concepts are sound, and its honesty about the post-claim race is a strength. But the specification as it stands is not safe to implement: the notification claim can be bypassed with a null revision, it does not revalidate allergen IDs, and an old client can change a real allergy while the user remains notification-eligible.

Correct the seven blocking findings in the documents, add the matching tests, and re-review. Implementation should not start before that.

---

## Recommendation

NOT APPROVED
