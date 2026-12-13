# RUCHI — Phase B0.8.5 Implementation Gate

## Readiness of the Complete Food-Preference Architecture for Controlled Implementation

Date: 2026-11-15<br>
Phase: B0.8.5<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`<br>
Mode: read-only final review

Inputs: `RUCHI_PHASE_B0_8_5_FINAL_INDEPENDENT_REVIEW.md`, `RUCHI_PHASE_B0_8_5_FINAL_FINDINGS_REGISTER.md`.

---

## 1. Answer

The architecture is coherent and the three B0.8.3 blockers are genuinely closed. It is ready for **controlled, staged** implementation — schema and backfill first — once four localised document corrections land.

It is not ready for unrestricted implementation. One B0.8.4 correction is false as written (the `localStorage` nonce "compare-and-set"), and two behavioural gaps (adoption into a `legacy` account; the `authored` flag never reset) would surface in the first weeks of a staged rollout.

Nothing here is unsafe in the sense of producing an allergy recommendation from a superseded or uninterpretable list. The remaining defects are about losing a user's edit, showing a spurious panel, or believing a storage guarantee that does not exist.

---

## 2. What is closed

| Area | Evidence |
|---|---|
| Null-revision bypass | rejected before any read; `IS DISTINCT FROM`; three conflict kinds with defined guard effects |
| Claim revalidation | array shape, element form, status/array invariant, registry membership, confirmation state, conflict state, revision — in one transaction, no ledger row on rejection |
| Legacy write detection | trigger fires for every writer, compares food keys, overwrites client-supplied values |
| Legacy marker clearing | only through a token-checked reconciliation whose clear is atomic with the new revision |
| Conflict payload | one serializer, 14 keys, built from `UPDATE ... RETURNING *`, guard pair always consistent |
| Guest adoption | authorship classification; explicit conflict; no default discard; partition retained until acknowledgement |
| Outbox (IDB path) | per-mutation records, atomic transactions, ack re-read |
| Idempotency | `(user_id, mutation_id)` with a canonical fingerprint; replay returns the stored response |
| Backfill | idempotent, count-exact, per-class validation |
| Rollback | non-destructive; corrective migration rather than truncation |

---

## 3. Conditions

### 3.1 Must be satisfied before any implementation starts

| ID | Condition | Why | Effort |
|---|---|---|---|
| **P1** | Replace the `localStorage` nonce "CAS" with an honest design: delete the nonce claim, delete "the sender repeats this check before transmitting" as a safety argument, and choose one of — (a) durability requires IndexedDB with `storage_unavailable` otherwise, (b) lease-before-read single writer, (c) per-mutation append-only with a stated residual | The algorithm is not atomic; two tabs both conclude they won and an acked record can be resurrected undetected. Implementing it as written creates a false guarantee | document |
| **P2** | Adoption case `legacy` must **defer**, never create: creation from a guest draft requires account state `missing` | Otherwise a guest adoption can create a row that omits the account's legacy allergy data (V-09) | document |
| **P3** | Applying a `committed`/`resolved` document equal to the draft sets `authored = false`, `origin = "server"` | Otherwise `isEmptyDraft` is false forever after the first edit and every later adoption shows a spurious conflict (V-10) | document |
| **P4** | Fix the 63-character `contentHash` example to 64 characters | A normative contract that violates its own validator | one line |

These are documentation edits to the B0.8.4 set. No re-architecture is required.

### 3.2 Must be satisfied before the named stage

| ID | Condition | Stage |
|---|---|---|
| **P5** | Decision D-V05 (unknown-allergen eligibility policy) recorded | before stage 5 |
| **P6** | `authored` reset implemented and tested | stage 5 |
| **P7** | Adoption deferral for `legacy` implemented and tested | stage 5 |
| **P8** | Fallback storage behaviour implemented per the P1 choice, with the lease or the non-durable warning | stage 6 |
| **P9** | Reconciliation implemented, including `legacy_changed_since_review` and the no-row path (V-12) | stage 7 |
| **P10** | Eleven operational decisions recorded (below) | before their named stages |

---

## 4. Open operational decisions

None of these is a design defect. Each needs an owner's decision before a named stage; none blocks stages 1–2.

| ID | Decision | Why it matters | Blocks | Safe default | Owner | Acceptance criteria |
|---|---|---|---|---|---|---|
| O1 | Mutation receipt retention: 90 or 180 days | Too short allows a lost-response retry to create a guard update without a receipt; too long grows the ledger | stage 1 (schema comment) | 180 days | backend lead | A retry after the maximum offline window still finds its receipt; a purge job exists and is tested |
| O2 | Backfill batch threshold | One transaction may lock too long at production volume | stage 2 | batch 5,000 rows above 50,000 profiles | database owner | Dry run measured; a batched run is resumable and reports exact inserted counts |
| O3 | Suppression counter retention | Aggregate table grows unbounded | stage 7 | 90 days | backend lead | A prune job exists; no user identifiers are stored |
| O4 | Drop `confirmation_generation` after stage 9 | Keeping it means a permanent provenance column with no gate | post-rollout | keep one release, then evaluate | product + backend | Gate lowered to 1 before any drop; claim updated in the same change |
| S1 | Edge rate limit for repeated stale commits | A modified client can churn the guard and suppress itself | stage 5 | 10/hour/account, then 429 | platform | Limit applied at the edge, not in the RPC; legitimate conflict flows unaffected |
| A1 | Coalesce multiple offline edits before send | Fewer mutations, fewer conflicts | stage 6 | yes, before the record is created | mobile lead | An in-flight payload is never mutated; the record count matches the user's sessions |
| C1 | Conflict-copy retention | Local storage growth | stage 5 | until resolved, plus 30 days | mobile lead | A resolved conflict is removable; an unresolved one is never evicted silently |
| C2 | One stale write blocks notifications indefinitely | Fail-closed but can feel punitive | stage 5 | yes, until commit or resolution | product + security | A user who never resolves stays suppressed; the UI explains why |
| C4 | Legacy review panel auto-opens on sign-in | Interruptive vs discoverable | stage 5 | no; banner with a badge | product | The banner is visible on Profile and Kitchen; no modal on launch |
| N-03 | `requires_reconfirmation` in the operations runbook | A forgotten toggle leaves stale confirmations eligible | stage 7 | add to runbook | operations | The runbook names the flag, its effect and its reversal |
| D-V05 | Unknown-allergen eligibility policy | Decides whether thousands of users are permanently suppressed | stage 5 | accept suppression with honest copy (option a) | product + security | Copy reviewed; no path lets an unknown id pass the claim |

**On D-V05**, the two options and their trade-offs:

- **(a) Accept suppression.** Safest. The user is told their allergy is not supported yet and that personalised recommendations are paused. Browsing remains diet-compatible; cooking stays blocked. Recovery requires removing the identifier or the registry adding it. Cost: a user with a real, unsupported allergy gets nothing.
- **(b) Acknowledged-unknown state.** Allows diet-only, explicitly non-allergy-aware notifications. Requires a new persisted state, a new eligibility row, new copy and a separate review, because it deliberately weakens an allergy gate.

Recommendation: **(a) for B0.9**, with (b) as a separately reviewed product change once the registry coverage is known. Do not weaken the gate inside this phase.

---

## 5. Staged approval

| Stage | May proceed when | Notes |
|---|---|---|
| 0 — approval and backup | now | P1–P4 applied first |
| 1 — schema, registry, functions, trigger | P1–P4 applied; O1 decided | No application change |
| 2 — backfill and audit | stage 1 verified; O2 decided | Assert no row has `last_mutation_id` before CAS is enabled |
| 3 — shadow comparison | stage 2 verified | Read-only |
| 4 — server read path (flagged) | stage 3 clean | Flag off is a full no-op |
| 5 — CAS writes, adoption UI | P3, P5, P6, P7 applied; S1, C1, C2, C4 decided | Adoption is the highest-risk UI in the project |
| 6 — durable outbox and offline | P1 implemented as chosen (P8); A1 decided | IDB is the only durable path; fallback must be honest |
| 7 — notification integration | P9; N-03, O3 decided | Legacy marker predicate is a hard gate |
| 8 — legacy profile handling | stage 7 stable | No food fields in profile upserts |
| 9 — retire the old write path | support window closed | Threshold may drop to 1 only here |

---

## 6. What this gate does not certify

1. No SQL was executed; every function, constraint and trigger is an unexecuted sketch.
2. No test was run; the matrices from B0.8.2–B0.8.4 are plans.
3. No live Supabase; RLS, trigger-through-PostgREST and CAS under load are UNVERIFIED.
4. No browser; storage, locking and multi-tab behaviour is assessed from documented semantics.
5. Same-author risk: the corrections and this review share an author. A human reviewer should independently re-derive the V-04 interleaving, the V-09 adoption case and the V-10 reset rule before P1–P3 are signed off.
6. UI composition is specified behaviourally, not visually.

A documentation review is not proof of production readiness.

---

## 7. Residual risk after all conditions

| Risk | Residual | Accepted by |
|---|---|---|
| Old client changes an allergy | Detected and suppressed; not prevented until stage 9 | Documented limitation |
| Push delivered after a preference change | Cannot be recalled | Documented limitation |
| Offline draft invisible to the server | Notifications use the committed revision | Documented limitation |
| Unknown allergen | Permanent suppression until resolved (if D-V05 = a) | Product decision |
| Registry rename event | Mass suppression until users re-confirm; no tooling | Operational decision |
| Fallback storage | Duplicate send absorbed by the receipt | Bounded, stated |
| Draft regression across tabs | Display-only; queued payloads immutable | Accepted (N-01) |

---

## 8. Verdict

The design has converged. The three blockers are closed and re-derived; the remaining defects are four local document/behaviour corrections, one product decision and eleven operational decisions — not architectural problems.

Implementation may begin at stage 0–1 once P1–P4 are applied. Stages 5–7 carry the conditions above and must not proceed until their named decisions are recorded.

## Verdict

APPROVED WITH CONDITIONS
