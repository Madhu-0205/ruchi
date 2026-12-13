# RUCHI — Phase B0.8.6 Findings Disposition

## Disposition of the Four Conditions (P1–P4) and the Four B0.8.5 Findings (V-09–V-12)

Date: 2026-11-15<br>
Phase: B0.8.6<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`<br>
Input: `RUCHI_PHASE_B0_8_5_FINAL_FINDINGS_REGISTER.md` §5; `RUCHI_PHASE_B0_8_5_IMPLEMENTATION_GATE.md` §3.1; `RUCHI_PHASE_B0_8_4_RISK_DISPOSITION.md` §2; `RUCHI_PHASE_B0_8_4_ADOPTION_AND_RECONCILIATION_DESIGN.md`; `RUCHI_PHASE_B0_8_4_CONFLICT_RESPONSE_CONTRACT.md`; `RUCHI_PHASE_B0_8_2_REVISED_API_OUTBOX_DESIGN.md`; `RUCHI_PHASE_B0_8_6_FINAL_CONDITION_REMEDIATION.md`.<br>
Mode: documentation-only<br>
No SQL executed. No migration authored. No source modified.

---

## 0. Status vocabulary

- **RESOLVED IN DESIGN** — the condition/finding is addressed by a corrected design that is specified in this phase's deliverables, with acceptance criteria and regression tests.
- **NOT RESOLVED** — the condition/finding is not addressed; the prior analysis stands.
- **REJECTED** — a prior proposed correction is rejected; the replacement is specified.
- **ACCEPTED RISK** — the condition/finding is a risk, not a defect, and is accepted with stated bounds.
- **CONDITIONAL** — resolved subject to a named condition that is itself recorded here.

A disposition is not claimed closed unless it has a specified corrected design, acceptance criteria, and regression tests in this phase's deliverables.

---

## 1. P1 — Non-atomic localStorage nonce coordination

| Field | Value |
|---|---|
| Original | B0.8.5 gate §3.1: replace the non-atomic localStorage nonce "CAS" with an honest design; delete the nonce claim; delete "the sender repeats this check before transmitting" as a safety argument. |
| Prior proposed correction | B0.8.4 Risk §2.3: add a nonce compare-and-set to the localStorage fallback. |
| Disposition | **REJECTED** (the prior correction) → **RESOLVED IN DESIGN** (the replacement). |
| Replacement | B0.8.6 Remediation §1; B0.8.6 Outbox. IndexedDB is the only outbox store; no localStorage outbox; Web Locks for collision reduction; BroadcastChannel for notification only; re-read from IndexedDB before send; `storage_unavailable` on IDB absence; no silent fallback; no nonce. |
| Why the prior correction is rejected | B0.8.5 §6.1–§6.2 and B0.8.6 Remediation §1.2: the nonce read-write-re-read sequence is not atomic; it detects a competing write only if it lands between one tab's write and that same tab's re-read; the ack-resurrection case (B0.8.5 §6.2) is not prevented by the nonce. |
| State transition | B0.8.6 Outbox §4: creation + `seq` bump in one transaction; re-read from IDB in the same transaction as the `sending` write; `acked`/`failed`/`discarded` not sent. |
| Failure cases | B0.8.6 Outbox §9 and §10: IDB absent → `storage_unavailable`; quota → `storage_unavailable`; record unreadable → discarded; crash with `sending` → reset after threshold; two tabs both send → server idempotency absorbs duplicate. |
| Acceptance criteria | B0.8.6 Outbox §14; B0.8.6 Test Matrix BR1–BR18. |
| Regression tests | B0.8.6 Test Matrix BR1–BR18. |
| Remaining limitations | B0.8.6 Outbox §16: server receipt is the ultimate guard; IDB unavailability is a real degradation; Web Locks reduce but do not eliminate two-sender case. |
| Traceability | B0.8.5 FINAL_INDEPENDENT_REVIEW §6; B0.8.5 FINAL_FINDINGS_REGISTER §5 (V-04); B0.8.5 IMPLEMENTATION_GATE §3.1 (P1); B0.8.4 RISK_DISPOSITION §2. |

### 1.1 Note on V-04

V-04 was the B0.8.3/B0.8.4 designation for the same defect (the non-atomic fallback). B0.8.5 left V-04 NOT RESOLVED. B0.8.6 resolves it by replacing the design rather than by fixing the nonce. The disposition of V-04 is therefore folded into P1: V-04 is RESOLVED IN DESIGN via the replacement in B0.8.6 Outbox, with the prior nonce correction REJECTED.

---

## 2. P2 and V-09 — Defer adoption for legacy accounts

| Field | Value |
|---|---|
| Original | B0.8.5 gate §3.1 (P2): adoption case `legacy` must defer, never create; creation from a guest draft requires account state `missing`. |
| Finding | B0.8.5 FINAL_FINDINGS_REGISTER §5 (V-09): adoption into a `legacy` account can create revision 1 ignoring account data (MEDIUM). |
| Disposition | **RESOLVED IN DESIGN** (both). |
| Corrected design | B0.8.6 Remediation §2; B0.8.6 Adoption §3.3 (case E deferred) and §5 (unknown IDs); B0.8.6 Adoption §6 (account-switch isolation). |
| State transition | B0.8.6 Adoption §3.5 and §4: case E → DeferredLegacy; retry re-evaluates from a fresh read; guest draft retained; no mutation id created at deferral stage; creation requires account `missing`. |
| Failure cases | B0.8.6 Adoption §9: read unavailable → defer; `legacy`-class → defer; unknown IDs in draft → preserve, do not accelerate; account switch → abandon, draft retained under guest key. |
| Acceptance criteria | B0.8.6 Adoption §12 (adoption); B0.8.6 Test Matrix AR1–AR14. |
| Regression tests | B0.8.6 Test Matrix AR1–AR14. |
| Remaining limitations | B0.8.6 Adoption §14: deferral depends on the read returning a `legacy`-class state; if the read is `unavailable`, the implementation must defer conservatively (treat as not-`missing`), not create; a race between read and a legacy write arriving just after the read is handled by retry. |
| Traceability | B0.8.5 FINAL_INDEPENDENT_REVIEW §3.5; B0.8.5 FINAL_FINDINGS_REGISTER §5 (V-09); B0.8.5 IMPLEMENTATION_GATE §3.1 (P2); B0.8.4 ADOPTION §4.3 case E. |

---

## 3. P3 and V-10 — Correct the authored lifecycle

| Field | Value |
|---|---|
| Original | B0.8.5 gate §3.1 (P3): applying a `committed`/`resolved` document equal to the draft sets `authored = false`, `origin = "server"`. |
| Finding | B0.8.5 FINAL_FINDINGS_REGISTER §5 (V-10): `authored` is never reset after a successful commit (MEDIUM). |
| Disposition | **RESOLVED IN DESIGN** (both). |
| Corrected design | B0.8.6 Remediation §3; B0.8.6 Adoption §2.2 (rule 5 correction) and §10 (timeline and edge cases). |
| State transition | B0.8.6 Adoption §2.2 rule 5: applying a matching committed/resolved document sets `authored = false`, `origin = "server"`, `authoredAt = null`; applying a differing document leaves `authored = true` and enqueues a new mutation. |
| Failure cases | B0.8.6 Adoption §11: lost response retry returns stored committed and applies as above; two commits in flight apply one at a time; crash after commit before apply → retry applies; modified client lies about authored (harms only client). |
| Acceptance criteria | B0.8.6 Adoption §12 (authored lifecycle); B0.8.6 Test Matrix LR1–LR20. |
| Regression tests | B0.8.6 Test Matrix LR1–LR20. |
| Remaining limitations | B0.8.6 Adoption §14: deep equality of diet, allergies, review, schemaVersion, confirm is the trigger; a weaker comparison mis-clears or mis-retains; `authoredAt` is diagnostic-only; modified client can lie about authored (harms only client). |
| Traceability | B0.8.5 FINAL_INDEPENDENT_REVIEW §7.1; B0.8.5 FINAL_FINDINGS_REGISTER §5 (V-10); B0.8.5 IMPLEMENTATION_GATE §3.1 (P3); B0.8.4 ADOPTION §3.2 rule 5. |

---

## 4. P4 and V-11 — Correct the hash example

| Field | Value |
|---|---|
| Original | B0.8.5 gate §3.1 (P4): fix the 63-character `contentHash` example to 64 characters. |
| Finding | B0.8.5 FINAL_FINDINGS_REGISTER §5 (V-11): a normative `contentHash` example is 63 characters (LOW). |
| Disposition | **RESOLVED IN DESIGN** (both). |
| Corrected design | B0.8.6 Remediation §4; B0.8.6 Hash §1 (consolidated specification) and §2 (example correction). |
| Specification | B0.8.6 Hash §1: SHA-256; UTF-8; canonical input `v1|coalesce(diet,'')|allergies::text|status`; output lower-case hex, exactly 64 characters; covers semantic document, not revision/timestamps. |
| Example correction | B0.8.6 Hash §2.2: §5.6 example replaced with a 64-character illustrative value labelled illustrative; not claimed as the digest of the payload. |
| Failure cases | B0.8.6 Hash §7: illustrative value not used in a digest-asserting test; validator accepts any 64-hex string; fallback `pgcrypto` recorded in migration. |
| Acceptance criteria | B0.8.6 Hash §5; B0.8.6 Test Matrix HC1–HC9. |
| Regression tests | B0.8.6 Test Matrix HC1–HC9. |
| Remaining limitations | B0.8.6 Hash §7: illustrative value is not the digest; the hash does not cover revision/timestamps/guard (intentional); `pgcrypto` fallback recorded in migration. |
| Traceability | B0.8.5 FINAL_INDEPENDENT_REVIEW §4.2; B0.8.5 FINAL_FINDINGS_REGISTER §5 (V-11); B0.8.5 IMPLEMENTATION_GATE §3.1 (P4); B0.8.4 CONFLICT_RESPONSE §5.6. |

---

## 5. V-12 — Reconciliation with marker but no row

| Field | Value |
|---|---|
| Finding | B0.8.5 FINAL_FINDINGS_REGISTER §5 (V-12): reconciliation with no preference row is undefined (LOW). |
| Disposition | **RESOLVED IN DESIGN**. |
| Corrected design | B0.8.6 Remediation §5; B0.8.6 Hash §3 (no-row recovery path). |
| State transition | B0.8.6 Hash §3.2–§3.4: marker with no row → read returns `legacy_change_pending` with no authoritative document (or legacy-mirror display document); first confirming commit (creation, expected 0) clears the marker via mirror write only if values supersede legacy write; `reconcile_legacy_food_preferences` with no row returns `no_current_document` (or `legacy_no_current_document`) without creating a row or clearing the marker. |
| Failure cases | B0.8.6 Hash §4: commit omitting legacy values does not clear marker (or is rejected); lost response after first commit returns stored committed; sign-out during review preserves draft and marker; another legacy write during review re-sets marker if values do not supersede. |
| Acceptance criteria | B0.8.6 Hash §5; B0.8.6 Test Matrix NR1–NR8. |
| Regression tests | B0.8.6 Test Matrix NR1–NR8. |
| Remaining limitations | B0.8.6 Hash §7: "values must supersede" constraint enforced by requiring legacy values as the starting draft; if implementation allows omission without user seeing them, V-09 re-applies; marker stale after corrective migration is a migration-recovery edge case. |
| Traceability | B0.8.5 FINAL_INDEPENDENT_REVIEW §5.2; B0.8.5 FINAL_FINDINGS_REGISTER §5 (V-12); B0.8.4 ADOPTION §5.3 (no-row gap). |

---

## 6. Consolidated disposition table

| ID | Type | Severity | Disposition | Where corrected |
|---|---|---|---|---|
| P1 | Condition | — | RESOLVED IN DESIGN (prior nonce correction REJECTED) | B0.8.6 Remediation §1; B0.8.6 Outbox |
| V-04 | Finding (same defect as P1) | MEDIUM | RESOLVED IN DESIGN via P1 replacement | B0.8.6 Outbox |
| P2 | Condition | — | RESOLVED IN DESIGN | B0.8.6 Remediation §2; B0.8.6 Adoption §3 |
| V-09 | Finding | MEDIUM | RESOLVED IN DESIGN | B0.8.6 Remediation §2; B0.8.6 Adoption §3, §5, §6 |
| P3 | Condition | — | RESOLVED IN DESIGN | B0.8.6 Remediation §3; B0.8.6 Adoption §2.2, §10 |
| V-10 | Finding | MEDIUM | RESOLVED IN DESIGN | B0.8.6 Remediation §3; B0.8.6 Adoption §2.2, §10 |
| P4 | Condition | — | RESOLVED IN DESIGN | B0.8.6 Remediation §4; B0.8.6 Hash §1, §2 |
| V-11 | Finding | LOW | RESOLVED IN DESIGN | B0.8.6 Remediation §4; B0.8.6 Hash §1, §2 |
| V-12 | Finding | LOW | RESOLVED IN DESIGN | B0.8.6 Remediation §5; B0.8.6 Hash §3 |

---

## 7. Open items that remain open after B0.8.6

B0.8.6 does not resolve operational decisions or the product decision. These remain open from B0.8.2/B0.8.5:

| ID | Decision | Recommended | Stage |
|---|---|---|---|
| O1 | Mutation receipt retention (90 vs 180 days) | 180 days | stage 1 (schema comment) |
| O2 | Backfill batch threshold | 5,000 rows if > 50,000 profiles | stage 2 |
| O3 | Suppression counter retention | 90 days | stage 7 |
| O4 | Drop `confirmation_generation` after stage 9 | keep one release, then evaluate | post-rollout |
| S1 | Edge rate limit for stale commits | 10/hour/account, then 429 | stage 5 |
| A1 | Coalesce offline edits before send | yes, before record creation | stage 6 |
| C1 | Conflict-copy retention | until resolved + 30 days | stage 5 |
| C2 | One stale write blocks notifications indefinitely | yes, until commit or resolution | stage 5 |
| C4 | Legacy review auto-opens on sign-in | no; banner with badge | stage 5 |
| N-03 | `requires_reconfirmation` in runbook | add to runbook | stage 7 |
| D-V05 | Unknown-allergen eligibility policy | accept suppression with honest copy (option a) for B0.9 | stage 5 |

These are not design defects and are not resolved by B0.8.6. They are recorded here so the implementation gate can reference them.

---

## 8. Traceability of every disposition

| Disposition | Traced to |
|---|---|
| P1 / V-04 REJECTED→RESOLVED | B0.8.5 FINAL_INDEPENDENT_REVIEW §6.1–§6.5; B0.8.5 FINAL_FINDINGS_REGISTER §5; B0.8.5 IMPLEMENTATION_GATE §3.1; B0.8.4 RISK_DISPOSITION §2.3; B0.8.6 Remediation §1; B0.8.6 Outbox |
| P2 / V-09 RESOLVED | B0.8.5 FINAL_INDEPENDENT_REVIEW §3.5; B0.8.5 FINAL_FINDINGS_REGISTER §5; B0.8.5 IMPLEMENTATION_GATE §3.1; B0.8.4 ADOPTION §4.3 case E; B0.8.6 Remediation §2; B0.8.6 Adoption §3, §5, §6 |
| P3 / V-10 RESOLVED | B0.8.5 FINAL_INDEPENDENT_REVIEW §7.1; B0.8.5 FINAL_FINDINGS_REGISTER §5; B0.8.5 IMPLEMENTATION_GATE §3.1; B0.8.4 ADOPTION §3.2 rule 5; B0.8.6 Remediation §3; B0.8.6 Adoption §2.2, §10 |
| P4 / V-11 RESOLVED | B0.8.5 FINAL_INDEPENDENT_REVIEW §4.2; B0.8.5 FINAL_FINDINGS_REGISTER §5; B0.8.5 IMPLEMENTATION_GATE §3.1; B0.8.4 CONFLICT_RESPONSE §5.6; B0.8.6 Remediation §4; B0.8.6 Hash §1, §2 |
| V-12 RESOLVED | B0.8.5 FINAL_INDEPENDENT_REVIEW §5.2; B0.8.5 FINAL_FINDINGS_REGISTER §5; B0.8.4 ADOPTION §5.3; B0.8.6 Remediation §5; B0.8.6 Hash §3 |

---

## 9. What this disposition does not claim

- No SQL executed; the functions, triggers, constraints, and outcomes discussed are referenced from B0.8.2–B0.8.4 and are specified, not executed.
- No test executed; the matrices are specifications.
- No live Supabase; RLS, trigger-through-PostgREST, CAS under load, and the no-row reconciliation path are UNVERIFIED.
- No browser; storage, locking, and multi-tab behaviour are assessed from documented semantics.
- Same-author risk: the corrections and this disposition share an author. An independent human reviewer should re-derive P1 (the nonce rejection), P2 (the deferral logic), P3 (the authored reset rule), and V-12 (the no-row recovery path) before sign-off.
- The thirteen operational/product decisions above are not resolved by this disposition.

---

## 10. Original 18 findings — traceability and B0.8.6 impact

Every original B0.8.1 finding retains its identity and its earlier status. B0.8.6 does not re-open any of them; it records what this phase changes about their standing, if anything.

| # | Finding (B0.8.1) | B0.8.5 status | B0.8.6 impact | Where |
|---|---|---|---|---|
| F-01 | Null expected revision bypass | RESOLVED IN DESIGN | none — unchanged | B0.8.2 DB §5.1, §6.3; B0.8.3 verification §2 |
| F-02 | Claim skipped allergen revalidation | RESOLVED IN DESIGN | none — unchanged | B0.8.2 Security §6.2; B0.8.3 verification §2 |
| F-03 | Legacy write left row eligible | RESOLVED IN DESIGN | **reinforced** by V-12: the no-row path also keeps the account suppressed until a superseding confirm | B0.8.6 Hash §3.10; B0.8.4 Adoption §5 |
| F-04 | Conflict document incomplete | RESOLVED IN DESIGN | **reinforced** by P4/V-11: the normative payload examples are now self-consistent | B0.8.6 Hash §1, §2 |
| F-05 | No generation-1 promotion path | RESOLVED IN DESIGN | none — unchanged | B0.8.2 Conflict §7 |
| F-06 | "Use account" cannot clear guard | RESOLVED IN DESIGN | none — unchanged | B0.8.2 DB §7; B0.8.4 Conflict §5 |
| F-07 | Outbox clobbered by stale tab | PARTIALLY RESOLVED (B0.8.5) | **RESOLVED IN DESIGN** — the unsound fallback is removed entirely, not repaired | B0.8.6 Outbox §1, §4, §6 |
| F-08 | `content_hash` length vs algorithm | RESOLVED IN DESIGN | **reinforced** by P4/V-11 | B0.8.6 Hash §1.4 |
| F-09 | No registry version | PARTIALLY RESOLVED | unchanged — materiality remains operator-driven; no B0.8.6 work | B0.8.2 DB §3.1; B0.8.5 register §2 |
| F-10 | Null dedup key | RESOLVED IN DESIGN | none — unchanged | B0.8.2 Security §6.2 |
| F-11 | Backfill audit count wrong | RESOLVED IN DESIGN | none — unchanged | B0.8.2 DB §10.2 |
| F-12 | Quota behaviour undefined | RESOLVED IN DESIGN | **extended** by P1: quota failure now also covers IndexedDB and forbids a silent fallback | B0.8.6 Outbox §9 |
| F-13 | Fingerprint under-specified | RESOLVED IN DESIGN | none — unchanged | B0.8.2 API §5.2 |
| F-14 | Rejections unrecorded | RESOLVED IN DESIGN | none — unchanged | B0.8.2 Security §9 |
| F-15 | `Syncing` not in type | RESOLVED IN DESIGN | **reinforced** by P3: `synced` now also requires the draft to be clean | B0.8.6 Test Matrix §7 (U66) |
| F-16 | No element-level JSON validation | RESOLVED IN DESIGN | none — unchanged | B0.8.2 DB §3.2, §4 |
| F-17 | Guest draft after sign-in | RESOLVED IN DESIGN | **corrected** by P2/V-09: adoption can no longer create against a `legacy` account | B0.8.6 Adoption §3, §5 |
| F-18 | No guard/timestamp consistency check | RESOLVED IN DESIGN | none — unchanged | B0.8.4 Conflict §4 |

**Corrected counts for the original population after B0.8.6:** 17 resolved in design, 1 partially resolved (F-09), 0 not resolved, 0 accepted risk.

This differs from B0.8.5 (16 resolved, 2 partial: F-07 and F-09) for exactly one reason: F-07's residual was the outbox fallback, and B0.8.6 does not patch that fallback — it removes it (P1). F-09 is untouched: registry materiality was never an outbox or adoption question, and no B0.8.6 deliverable claims otherwise.

---

## 11. Cross-document coverage of P1–P4 and V-04, V-09–V-12

The brief requires the conditions and findings to be addressed consistently across all seven deliverables. The first three deliverables were completed before this one and are preserved byte-for-byte, so this table records where each item is **specified authoritatively** and where it is **referenced**, including inside the frozen files.

Legend: **A** = authoritative specification in this document; **R** = referenced or applied; **—** = not applicable to that document's scope.

| Item | Remediation | Outbox | Adoption | Hash | Test Matrix | Disposition | Closure |
|---|---|---|---|---|---|---|---|
| P1 / V-04 | A | A | — | — | R | A | R |
| P2 / V-09 | A | — | A | R | R | A | R |
| P3 / V-10 | A | R | A | — | R | A | R |
| P4 / V-11 | A | — | — | A | R | A | R |
| V-12 | A | — | R | A | R | A | R |

Reading of the two frozen documents' internal structure, for auditability without modifying them:

- `RUCHI_PHASE_B0_8_6_OUTBOX_AND_DEGRADED_MODE.md` §1.1 states the nonce rejection and §1.2 the corrected mechanism; §14 and §15 carry the acceptance criteria and BR tests. This is the authoritative home of P1.
- `RUCHI_PHASE_B0_8_6_ADOPTION_AND_AUTHORED_LIFECYCLE.md` §3.3 defines case E deferral and §3.4 the deferred states (P2/V-09); §2.2 rule 5 and §10 define the authored reset (P3/V-10); §6 defines account-switch isolation; §12 and §13 carry the acceptance criteria and AR/LR tests.

No condition is specified twice with differing content: where two documents touch one item, one is authoritative and the other applies it.

---

## 12. Statement required by the brief

The four conditions and four findings are remediated **in design only**. No SQL was executed, no migration was authored, no test was run, and no database, browser or live Supabase project was used.

Final condition remediation is not implementation approval.
