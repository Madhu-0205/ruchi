# RUCHI — Phase B0.8.5 Final Findings Register

## Consolidated Status of Every Finding Across B0.8.1 – B0.8.5

Date: 2026-11-15<br>
Phase: B0.8.5<br>
Mode: read-only final review

Statuses: **RESOLVED IN DESIGN**, **PARTIALLY RESOLVED**, **NOT RESOLVED**, **ACCEPTED RISK**, **CONDITIONAL** (resolved subject to a named condition).

---

## 1. Summary

| Population | Resolved | Partial | Not resolved | Accepted risk | Conditional |
|---|---|---|---|---|---|
| 18 original B0.8.1 findings | 16 | 2 (F-07, F-09) | 0 | 0 | 0 |
| 3 B0.8.2-introduced findings | 0 | 0 | 0 | 3 | 0 |
| 8 B0.8.3 findings (V-01…V-08) | 5 | 0 | **1 (V-04)** | 2 (V-05, N-01/N-02 merged) | 0 |
| 4 B0.8.5 findings (V-09…V-12) | 0 | 0 | 4 | 0 | 0 |

Reconciliation of the counts: B0.8.3 listed seven risks plus N-01/N-02. Here N-02 is folded into V-01 (closed by adoption), so the B0.8.3 population above is V-01…V-08 plus N-01/V-05, which is what the table counts.

**Bottom line:** the three implementation blockers (F-01, F-02, F-03 lineage) are closed. One bounded risk (V-04) is unresolved and must not be implemented as written. Four new low/medium documentation or behaviour gaps exist.

---

## 2. Original 18 findings — final status

| # | Finding | B0.8.3 | B0.8.5 | Note |
|---|---|---|---|---|
| F-01 | Null expected revision bypass | RESOLVED | **RESOLVED IN DESIGN** | Re-derived: rejected before read, `IS DISTINCT FROM`, three conflict kinds with defined guard effects |
| F-02 | Claim skipped allergen revalidation | RESOLVED | **RESOLVED IN DESIGN** | Full predicate set in-transaction; no ledger row on rejection |
| F-03 | Legacy write left row eligible | PARTIAL | **RESOLVED IN DESIGN** | V-03 closes the resolution path; reconciliation requires the reviewed token |
| F-04 | Conflict document incomplete | PARTIAL | **RESOLVED IN DESIGN** | One serializer, `RETURNING *`, consistent guard pair |
| F-05 | No generation-1 promotion path | RESOLVED | **RESOLVED IN DESIGN** | Explicit confirm; configurable threshold; removal criteria |
| F-06 | "Use account" cannot clear guard | RESOLVED | **RESOLVED IN DESIGN** | `use_server` increments revision, preserves generation, clears guard atomically |
| F-07 | Outbox clobbered by stale tab | PARTIAL | **PARTIALLY RESOLVED** | IDB path sound; fallback unsound (V-04) |
| F-08 | `content_hash` length vs algorithm | RESOLVED | **RESOLVED IN DESIGN** | SHA-256, 64 hex, constrained |
| F-09 | No registry version | PARTIAL | **PARTIALLY RESOLVED** | Version + stamp + operator flag; no automatic materiality. Safety holds via membership |
| F-10 | Null dedup key | RESOLVED | **RESOLVED IN DESIGN** | Rejected; `NOT NULL` + non-blank check |
| F-11 | Backfill audit count wrong | RESOLVED | **RESOLVED IN DESIGN** | `GET DIAGNOSTICS`; per-class validation after V-07 |
| F-12 | Quota behaviour undefined | RESOLVED | **RESOLVED IN DESIGN** | `storage_unavailable`; never a false "saved" |
| F-13 | Fingerprint under-specified | RESOLVED | **RESOLVED IN DESIGN** | One canonical string; charset constrained after V-06 |
| F-14 | Rejections unrecorded | RESOLVED | **RESOLVED IN DESIGN** | Daily aggregate counters |
| F-15 | `Syncing` not in type | RESOLVED | **RESOLVED IN DESIGN** | Declared derived state |
| F-16 | No element-level JSON validation | RESOLVED | **RESOLVED IN DESIGN** | `IMMUTABLE` validator in table `CHECK` |
| F-17 | Guest draft after sign-in | RESOLVED | **RESOLVED IN DESIGN** | Copy requirement; adoption handled by V-01 |
| F-18 | No guard/timestamp check | RESOLVED | **RESOLVED IN DESIGN** | Table `CHECK`; serializer consistent |

Two partials remain, both documented and bounded: F-07 because of V-04, F-09 because materiality is operator-driven.

---

## 3. B0.8.2-introduced findings

| ID | Status | Note |
|---|---|---|
| N-01 | **ACCEPTED RISK** | A stale tab can regress the local draft. Bound: no committed state derives from the draft; queued payloads are immutable. |
| N-02 | **RESOLVED IN DESIGN** | Folded into V-01: server keeps the guard-free `preference_exists`; client classifies authorship. |
| N-03 | **ACCEPTED RISK** | `requires_reconfirmation` is operator-set; a forgotten toggle leaves stale confirmations eligible. Mitigated by per-ID membership checks; runbook item. |

The B0.8.2 summary reported `Accepted risk: 0`, which counted only the original findings. Two accepted risks exist in this population; the closure reports are corrected by this register.

---

## 4. B0.8.3 findings (V-series)

### V-01 — Guest draft discarded — **RESOLVED IN DESIGN**

Re-derived: authorship is set by every mutating path, cleared only by a server read into a clean draft or by normalisation, copied verbatim by adoption, and persisted in the owner partition. Eight scenarios pass. Residual: a modified client can misreport `authored`, which harms only itself.

### V-02 — Conflict payload inconsistent — **RESOLVED IN DESIGN**

Re-derived: one `UPDATE ... RETURNING *`, one serializer with 14 literal keys, `coalesce` for first detection, receipt stores the same JSON, three-retry bound on malformed responses. One normative example has a malformed hash (V-11), which is cosmetic.

### V-03 — `use_server` cleared the legacy marker — **RESOLVED IN DESIGN**

Re-derived three interleavings (trigger first, reconciliation first, write between read and send). In each, the marker is either preserved or re-set; no order restores eligibility on an unreviewed legacy write.

### V-04 — localStorage compare-and-set — **NOT RESOLVED**

The nonce algorithm is not atomic. Proven by interleaving in the final review §6.1–§6.2: two tabs both conclude they won; an acked record can be resurrected with no tab detecting it. The failure is bounded (duplicate send absorbed by the receipt) but the guarantee is false and would be implemented as written.

Required: choose one of three honest options (IDB-only durability, lease-before-read single writer, per-mutation append-only with a stated residual) and delete the nonce claim.

### V-05 — Unknown-only ineligibility — **ACCEPTED RISK** (product decision pending)

Bounded, fail-closed, pre-existing. Recommendation in the gate document; decision required before stage 5.

### V-06 — Fingerprint charset — **RESOLVED IN DESIGN**

`^[a-z0-9_]{1,64}$` on registry ids and draft validation; a non-conforming id is a validation error, not an `unrecognized` state.

### V-07 — Audit proves counts only — **RESOLVED IN DESIGN**

Per-class expected counts computed from the source; `validation_ok` requires each class to match.

### V-08 — `revision < 1` transitive — **RESOLVED IN DESIGN**

Explicit predicate added to the claim.

### N-01 / N-02

See §3.

---

## 5. Findings raised by B0.8.5

### V-09 — Adoption into a `legacy` account can create a row that ignores account data (MEDIUM)

**Evidence.** `ADOPTION_AND_RECONCILIATION_DESIGN.md` §4.3 case E: "treat account as having no document for adoption purposes". Case C then permits creation at revision 1 from the guest draft. `legacy` means no usable row exists while `profiles.extras` holds food data.

**Scenario.** Backfill has not produced a row (failed run, or a row deleted). A guest with `peanut` signs in. Adoption creates revision 1 with `peanut` only; the account's legacy `milk` is never shown, never confirmed, and never blocks eligibility once the guest confirms.

**Consequence.** A real allergy recorded on the account is omitted from the authoritative list. Fail-open in the direction that matters.

**Correction.** Case E must **defer**: do not create, do not adopt; show "We're still preparing your account settings" and retry the read. Creation from a guest draft requires account state `missing`, not `legacy`.

**Blocks implementation?** Yes for stage 5 (adoption UI); not for stages 1–2.

### V-10 — `authored` is never reset after a successful commit (MEDIUM)

**Evidence.** `ADOPTION_AND_RECONCILIATION_DESIGN.md` §3.2 rule 5 permits `authored = false` only on discard or when adopting into a non-authored draft.

**Scenario.** A user edits, commits successfully, and later signs out and back in. The draft equals the server document but is still `authored = true`, so adoption reports a conflict between two identical documents, and `isEmptyDraft` is false forever for that user.

**Consequence.** Spurious conflict panels; the "empty draft" fast path never applies again after the first edit.

**Correction.** Applying a `committed` or `resolved` document that equals the draft sets `authored = false`, `origin = "server"`, `authoredAt = null`.

**Blocks implementation?** Yes for stage 5; trivial to fix.

### V-11 — A normative `contentHash` example is 63 characters (LOW)

**Evidence.** `CONFLICT_RESPONSE_CONTRACT.md` §5.6. Measured length 63; the contract requires 64 lower-case hex.

**Consequence.** None in behaviour; an implementer copying it fails their own validator, and a contract document that violates its own rule loses authority.

**Correction.** Replace with a 64-character value.

**Blocks implementation?** No, but fix before migration authoring to keep the contract internally consistent.

### V-12 — Reconciliation with no preference row is undefined (LOW)

**Evidence.** `ADOPTION_AND_RECONCILIATION_DESIGN.md` §5.3 requires `p_expected_revision >= 1`. A marker can exist with no row if an old client wrote food before any B0.8 creation.

**Consequence.** No explicit recovery sequence. Not unsafe: the claim suppresses on `missing_preferences`.

**Correction.** Document the path: commit normally (creating revision 1) to obtain a revision, then reconcile with the marker token. Alternatively return `no_current_document` and state that the client proceeds to creation first.

**Blocks implementation?** No.

---

## 6. Open decisions carried forward

Eleven from B0.8.2 plus the V-05 product decision. Full detail, recommended defaults, owners and acceptance criteria are in `RUCHI_PHASE_B0_8_5_IMPLEMENTATION_GATE.md` §4.

| ID | Decision |
|---|---|
| O1 | Mutation receipt retention |
| O2 | Backfill batch threshold |
| O3 | Suppression counter retention |
| O4 | Drop `confirmation_generation` after stage 9 |
| S1 | Edge rate limit for stale commits |
| A1 | Coalesce offline edits before send |
| C1 | Conflict-copy retention |
| C2 | One stale write blocks notifications indefinitely |
| C4 | Legacy review auto-opens on sign-in |
| N-03 | `requires_reconfirmation` in the runbook |
| D-V05 | Unknown-allergen eligibility policy |

---

## 7. What would make this register wrong

- A browser proving the nonce CAS works where I argue it cannot. The interleaving in §6.1 requires only that two writes land between one tab's write and its re-read, which `localStorage` permits.
- A guarantee elsewhere that adoption never runs against a `legacy` account, which would downgrade V-09 from a defect to a documented precondition. None exists in the B0.8.2–B0.8.4 set.
- Evidence that a committed draft is reset by some path I did not read. The B0.8.4 document names only two reset paths.

---

## 8. Evidence status

Every status is a design-inspection judgement. No SQL, test, browser or live project was used. No test was executed in this phase.
