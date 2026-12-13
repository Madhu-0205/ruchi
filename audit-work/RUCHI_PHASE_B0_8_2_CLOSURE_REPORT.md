# RUCHI — Phase B0.8.2 Closure Report

## Architecture Remediation of the B0.8.1 Findings

Date: 2026-11-15<br>
Phase: B0.8.2<br>
Mode: documentation-only<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`

---

## 1. Outcome

All 18 B0.8.1 findings received an explicit disposition: **17 RESOLVED IN DESIGN**, **1 PARTIALLY RESOLVED** (F-09), **0 NOT RESOLVED**, **0 ACCEPTED RISK**. All seven blocking findings (F-01 … F-07) are resolved in design with concrete schema objects, contracts and tests.

Nine documents were created. No application source, migration, environment, dependency, database or pre-existing document was modified. No SQL was executed. No test was executed.

**Architecture remediation is not implementation approval.**

---

## 2. Deliverables

| # | Document | Content |
|---|---|---|
| 1 | `RUCHI_PHASE_B0_8_2_REMEDIATION_REPORT.md` | Six headline decisions, finding→document map, residual risks, repository state |
| 2 | `RUCHI_PHASE_B0_8_2_REVISED_ARCHITECTURE.md` | Authoritative glossary, layers, lifecycles, invariants, document map, migration shape |
| 3 | `RUCHI_PHASE_B0_8_2_REVISED_DATABASE_DESIGN.md` | Schema, constraints, revision semantics, commit core, resolution RPC, legacy trigger, backfill, rollback |
| 4 | `RUCHI_PHASE_B0_8_2_REVISED_API_OUTBOX_DESIGN.md` | Transport, result contracts, document serialisation, fingerprint, outbox storage, multi-tab, storage failure |
| 5 | `RUCHI_PHASE_B0_8_2_REVISED_SECURITY_NOTIFICATION_DESIGN.md` | RLS matrix, definer hardening, claim function, eligibility table, reason codes, observability, threat table |
| 6 | `RUCHI_PHASE_B0_8_2_REVISED_CONFLICT_RECOVERY_DESIGN.md` | Conflict kinds, resolution operations, legacy-change review, generation-1 promotion, 12 scenarios |
| 7 | `RUCHI_PHASE_B0_8_2_REVISED_TEST_MATRIX.md` | 8 test categories, ~180 ids, traceability for every finding |
| 8 | `RUCHI_PHASE_B0_8_2_FINDINGS_DISPOSITION_REGISTER.md` | Per-finding disposition with evidence and tests |
| 9 | `RUCHI_PHASE_B0_8_2_CLOSURE_REPORT.md` | This document |

The eight B0.8 documents and the four B0.8.1 documents remain on disk, unmodified, as historical evidence. They are superseded by this set where designs differ.

---

## 3. Final acceptance criteria

| # | Criterion | Status |
|---|---|---|
| 1 | All 3 CRITICAL findings have concrete corrected designs | Met: F-01, F-02, F-03 |
| 2 | All 4 HIGH findings have concrete corrected designs | Met: F-04, F-05, F-06, F-07 |
| 3 | Every MEDIUM finding has an explicit disposition | Met: F-08, F-09 (partial), F-10 … F-14 |
| 4 | Every LOW finding has an explicit disposition | Met: F-15 … F-18 |
| 5 | No contradictory API or database contracts remain | Met within the nine documents; see §5 for the single cross-set check |
| 6 | Notification safety is explicitly defined | Met: Security §6–§8, one eligibility table, one enforcement point |
| 7 | Legacy-client safety is enforceable, not merely recommended | Met: trigger + marker + claim predicate + review flow (Database §8, Security §11) |
| 8 | Multi-tab outbox persistence is technically sound | Met: per-mutation records, atomic transactions, locks, ack re-read (API §6–§8) |
| 9 | Every unresolved limitation is documented | Met: Remediation §6, Database §8.4, Conflict §3 |
| 10 | Every finding has regression coverage in the test matrix | Met: test matrix §11 traceability table |

---

## 4. Summary counts

| Metric | Count |
|---|---|
| Original findings (B0.8.1) | 18 |
| Resolved in design | 17 |
| Partially resolved | 1 (F-09) |
| Not resolved | 0 |
| Accepted risk | 0 |
| New findings raised by this remediation | 3 (N-01 MEDIUM accepted, N-02 MEDIUM accepted, N-03 LOW mitigated) |
| Blocking design issues remaining | 0 |
| Open decisions requiring approval | 11 (see §6) |
| Tests specified | ~180 across 8 categories |
| Tests executed | **0** |

---

## 5. Cross-document consistency audit

Verified by inspection across the nine documents:

| Element | Consistent value |
|---|---|
| Tables | `user_food_preferences`, `food_preference_mutations`, `food_allergen_registry`, `food_allergen_registry_meta`, `food_preference_settings`, `food_preference_migration_audit`, `notification_suppression_daily`, `notification_ledger` |
| Preference columns | `user_id, revision, schema_version, diet, allergies, allergy_status, confirmation_generation, registry_version, content_hash, last_mutation_id, conflict_blocked, conflict_blocked_at, created_at, updated_at` |
| Profiles addition | `food_preferences_legacy_written_at` |
| Client RPCs | `commit_food_preferences(uuid, bigint, smallint, text, jsonb, text, boolean)`, `resolve_food_preference_conflict(uuid, bigint, text, text, jsonb, boolean)` |
| Service RPC | `claim_notification_with_preferences(uuid, bigint, text, text, text, text, text, text)` |
| Revision semantics | `0` = expect no row; `>= 1` = exact; `<= 2^53-1`; `IS DISTINCT FROM` |
| Mutation identity | `(user_id, mutation_id)`; fingerprint SHA-256 hex of one canonical string |
| Hash | SHA-256, 64 lower-case hex, `content_hash` constraint |
| Confirmation | generation `0/1/2`; `p_confirm` required for confirmed statuses; threshold from `food_preference_settings` |
| Conflict kinds | `stale_expected_revision` (guard set), `preference_exists` (no guard), `no_current_document` |
| Outbox | per-mutation records, `[ownerKey, mutationId]`, IDB + per-key fallback, states `queued/sending/acked/failed/discarded` |
| Read states | `ok, missing, legacy, legacy_unconfirmed, legacy_change_pending, unsupported_schema, unavailable` |
| Sync states | `local, synced, pending, syncing, offline, conflict, storage_unavailable` |
| Eligibility | one table, Security §7; claim is its only enforcement point |
| RLS | own-row SELECT; no client writes; ledger and meta unreachable |
| Backfill | classification table, `GET DIAGNOSTICS` counts, `on conflict do nothing` |
| Rollback | non-destructive; corrective migration instead of truncation |

One deliberate asymmetry is documented rather than contradiction: the B0.8 documents still say `confirmation_generation >= 2` unconditionally, while B0.8.2 uses a configurable threshold with default 2. The B0.8 text is preserved as history; the B0.8.2 text governs.

---

## 6. Open decisions requiring approval

| ID | Decision | Recommended default | Blocking for |
|---|---|---|---|
| O1 | Mutation receipt retention | 180 days | migration authoring |
| O2 | Backfill batch threshold | 5,000 rows if > 50,000 profiles | migration authoring |
| O3 | Suppression counter retention | 90 days | stage 7 |
| O4 | Drop `confirmation_generation` after stage 9 | evaluate one release later | nothing now |
| S1 | Edge rate limit for stale commits | 10/hour/account | stage 5 |
| A1 | Coalesce offline edits before send | yes | stage 6 |
| C1 | Conflict-copy retention | until resolved + 30 days | stage 5 |
| C2 | One stale write blocks notifications indefinitely | yes | stage 5 |
| C4 | Legacy review auto-opens on sign-in | no, banner | stage 5 |
| N-02 | Accept the `preference_exists` guard exemption | yes | stage 5 |
| N-03 | Add the `requires_reconfirmation` toggle to the runbook | yes | stage 7 |

None of these blocks **design approval**; each blocks the named implementation step.

---

## 7. Repository verification

| Check | Result |
|---|---|
| Branch unchanged | `main` |
| HEAD unchanged | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| Application source modified by this phase | No |
| Existing SQL migration modified | No |
| SQL migration file created | No |
| Executable SQL file created | No |
| SQL executed | No |
| Supabase / RLS / auth changed | No |
| Environment or configuration changed | No |
| Dependencies installed | No |
| Docker started | No |
| Existing B0.8 documents modified by **this phase** | No. All 8 mtimes predate B0.8.2 (latest 14:55). Note for the record: two of them (`SECURITY_AND_NOTIFICATION_DESIGN.md` 14:55, `TEST_ACCEPTANCE_MATRIX.md` 14:53) were edited earlier in the same session at the explicit request "Revise the B0.8 notification claim design", **before** B0.8.2 began. That edit added the null-revision guard, allergen revalidation, reason codes and tests N21–N25. It is disclosed here rather than presented as untouched. |
| Existing B0.8.1 documents modified by this phase | No. All 4 mtimes predate B0.8.2 (latest 14:56). The B0.8.1 findings register carries a post-revision status note on F-01/F-02 added at that same earlier step. |
| New documents created by this phase | Exactly 9 |
| Commit / push / rebase / reset / stash / clean / deploy | None |
| Pre-existing dirty working tree | Preserved |
| `git diff --check` | Run; result recorded in the phase summary |
| Trailing whitespace in new documents | Checked; none |
| Tests run | None |

`git diff --check` does not inspect untracked files; the nine new documents were checked separately for trailing whitespace.

---

## 8. What is still unproven

1. **No SQL was executed.** Every schema, function and constraint is a reviewed sketch.
2. **No test was run.** The matrix is a plan; its ~180 ids are unexecuted.
3. **No live Supabase was inspected.** RLS, CAS under load, trigger behaviour through PostgREST and push delivery remain unverified.
4. **No browser was driven.** IndexedDB, Web Locks, BroadcastChannel and the multi-tab guarantees are designed against documented semantics, not observed.
5. **No production volume was known.** The batched-backfill threshold is a guess pending measurement.
6. **The Profile UI panel is specified behaviourally**, not visually.

Any claim in these nine documents is design plus inspection.

---

## 9. What needs independent review

Reviewers should focus on the four judgement calls, because they carry residual risk rather than being mechanical corrections:

1. **The legacy-write trigger (F-03).** Is a `BEFORE UPDATE` trigger that overwrites a client-supplied marker an acceptable enforcement boundary, given it does not prevent the write?
2. **The `preference_exists` guard exemption (F-01).** Is it correct that `expected 0` against an existing row suppresses nothing, in exchange for not suppressing the entire upgrade population?
3. **The configurable confirmation threshold (F-05).** Is `min_confirmation_generation` with an operator-driven lowering a safe substitute for a permanent invariant?
4. **The IndexedDB outbox (F-07).** Are the lease fallback and the ack re-read sufficient where Web Locks is unavailable?

Also worth review: the claim function's full predicate order, the `use_server` generation-preservation rule, and the `registry_reconfirmation_required` flag.

---

## 10. Stop condition

This phase stops here.

- No fix was implemented in application code.
- No migration was authored or applied.
- No database was touched.
- B0.9 has not started.

**Architecture remediation is not implementation approval.**

The next step is independent review of these nine documents. Implementation, migration authoring and B0.9 begin only after that review approves the corrected specification.
