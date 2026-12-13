# RUCHI — Phase B0.8.3 Findings Verification

## Per-Finding Verification of the B0.8.2 Remediation

Date: 2026-11-15<br>
Phase: B0.8.3<br>
Input: `RUCHI_PHASE_B0_8_1_FINDINGS_REGISTER.md` (18 findings)<br>
Subject: `RUCHI_PHASE_B0_8_2_*` (9 documents)

Every finding is verified against its **contract**, not its prose. Status vocabulary is the one mandated for this phase.

---

## 1. Status summary

| # | Finding | B0.8.1 severity | B0.8.3 status | Basis |
|---|---|---|---|---|
| F-01 | Null expected revision bypass | CRITICAL | **RESOLVED IN DESIGN** | guard before read + `IS DISTINCT FROM`; new V-01 is a separate defect in the same correction |
| F-02 | Claim skipped allergen revalidation | CRITICAL | **RESOLVED IN DESIGN** | full predicate set in-transaction |
| F-03 | Legacy write left row eligible | CRITICAL | **PARTIALLY RESOLVED** | trigger works; `use_server` clears the marker (V-03) |
| F-04 | Conflict document incomplete | HIGH | **PARTIALLY RESOLVED** | type/serialisation fixed; emitted payload violates it (V-02) |
| F-05 | No generation-1 promotion path | HIGH | **RESOLVED IN DESIGN** | explicit confirm + configurable threshold + UI contract |
| F-06 | "Use account" cannot clear guard | HIGH | **RESOLVED IN DESIGN** | resolution RPC, revision-checked, idempotent, guard cleared atomically |
| F-07 | Outbox clobbered by stale tab | HIGH | **PARTIALLY RESOLVED** | IDB path sound; localStorage fallback lacks CAS (V-04) |
| F-08 | `content_hash` length vs algorithm | MEDIUM | **RESOLVED IN DESIGN** | SHA-256, 64 hex, constrained |
| F-09 | No registry version | MEDIUM | **PARTIALLY RESOLVED** | versioning + stamped row + operator flag; no automatic materiality |
| F-10 | Null dedup key | MEDIUM | **RESOLVED IN DESIGN** | rejected in claim; `NOT NULL` + non-blank check |
| F-11 | Backfill audit count wrong | MEDIUM | **RESOLVED IN DESIGN** | `GET DIAGNOSTICS`, separate existing count, malformed counter |
| F-12 | Quota behaviour undefined | MEDIUM | **RESOLVED IN DESIGN** | `storage_unavailable`, no false "saved", explicit memory-only |
| F-13 | Fingerprint under-specified | MEDIUM | **RESOLVED IN DESIGN** | one canonical string, SHA-256, server-only |
| F-14 | Rejections unrecorded | MEDIUM | **RESOLVED IN DESIGN** | daily aggregate counters |
| F-15 | `Syncing` not in the type | LOW | **RESOLVED IN DESIGN** | declared, derived, never persisted |
| F-16 | No element-level JSON validation | LOW | **RESOLVED IN DESIGN** | `IMMUTABLE` validator in table `CHECK` |
| F-17 | Guest draft after sign-in unmentioned | LOW | **RESOLVED IN DESIGN** | explicit copy requirement |
| F-18 | No guard/timestamp consistency check | LOW | **RESOLVED IN DESIGN** | table `CHECK`, satisfiable by the update |

**Totals:** 14 resolved in design, 4 partially resolved, 0 not resolved, 0 accepted risk (of the 18).

---

## 2. CRITICAL

### F-01 — Null expected revision bypass

**Status: RESOLVED IN DESIGN.**

| Check | Evidence | Result |
|---|---|---|
| Null rejected before read | DB §5.1 table row 1; §6.3 step 1 (`p_expected_revision is null or < 0`); Security §6.2 step 1 | pass |
| Negative rejected | same | pass |
| Overflow rejected | `> 9007199254740991` → `revision_out_of_range`; core raises if `v_next` would exceed | pass |
| Creation semantics defined | `expected 0` + no row → revision 1 | pass |
| Update semantics defined | `expected R` + row at R → R+1 | pass |
| Comparison cannot pass through null | `v_pref.revision is distinct from p_expected_revision` | pass |
| CAS atomicity | advisory lock then `FOR UPDATE`, revision assigned inside the function | pass |
| Stale never modifies values | conflict helper touches only the guard | pass |
| Deterministic error codes | `expected_revision_invalid`, `revision_out_of_range`, `stale_expected_revision`, `preference_exists`, `no_current_document` | pass |
| Client cannot choose the next revision | no such parameter exists in any signature | pass |
| Tests specified | U20–U27, D20–D30, D91–D93, N9–N11 | pass |

**Remaining failure conditions.** The new `preference_exists` client branch discards a dirty draft — recorded separately as **V-01**, because that is a defect in the client mapping this correction introduced, not a failure of the null-revision guard itself.

---

### F-02 — Incomplete notification claim validation

**Status: RESOLVED IN DESIGN.**

| Check | Evidence | Result |
|---|---|---|
| Schema version validated | Security §6.2 step 3 (`schema_version <> 1`) | pass |
| Revision validated | step 1 and step 2, before any eligibility test | pass |
| Status validated | step 3 (`not in ('confirmed_none','confirmed_selection')`) | pass |
| Array type validated | step 4 via `food_preference_allergy_array_valid` | pass |
| Every id validated | step 4 `jsonb_array_elements_text` + `is_known_food_allergen` | pass |
| Status/array consistency | steps 4 (both directions) | pass |
| Unknown/retired rejected | `unknown_allergen`; retired = not active | pass |
| Malformed rejected | `preferences_malformed` | pass |
| Confirmation state validated | `confirmation_generation < min_confirmation_generation` | pass |
| Conflict state validated | `conflict_blocked` | pass |
| Eligibility validated | full table, Security §7 | pass |
| Reads authority, not the mirror | one read of `user_food_preferences` + marker lookup; no mirror fields | pass |
| One transaction | validation and ledger insert in one function call | pass |
| Concurrent update cannot bypass | `FOR SHARE` + revision compared first | pass |
| Missing row | `missing_preferences` | pass |
| Diet null | `diet_unavailable` | pass |
| DB read failure | raises; transaction aborts; no ledger row | pass |
| No recall claim | Security §8 states the post-claim limit | pass |
| Tests | U6, D98–D101, N6, N12–N14 | pass |

**Remaining failure conditions.** A registry *rename* (retire + add) mass-suppresses until users re-confirm (V-05/V-09 operational note). Fail-closed, not unsafe.

---

### F-03 — Legacy-client write safety

**Status: PARTIALLY RESOLVED.**

| Check | Evidence | Result |
|---|---|---|
| Detects an allergy change | trigger compares `extras -> 'allergies'` | pass |
| Detects a diet change | compares `diet_preference` | pass |
| Detects a full `extras` rewrite | compares the food keys inside `extras`, not the blob | pass |
| Detects an unconditional profile upsert | row-level `BEFORE UPDATE`, all writers | pass |
| Client cannot clear the marker | trigger overwrites `NEW.… := now()` on a food change | pass |
| RPC does not raise the marker | `ruchi.legacy_mirror_write` GUC honoured by the trigger | pass |
| Sign-in after deployment | mirror not read for eligibility | pass |
| New allergy preserved | stays in `profiles.extras`, offered in the review draft | pass |
| Claim suppresses while pending | `legacy_change_pending` predicate | pass |
| Marker cleared only by a superseding commit | **fails for `use_server`**: it clears unconditionally | **fail (V-03)** |
| Tests | D70–D78, D106, N15, N16 | pass for the trigger path; none for resolution |

**Remaining failure conditions.**

1. **V-03**: `use_server` re-commits the old values and clears the marker, so a pending legacy allergy change is discarded and eligibility resumes. This is the original finding's failure mode re-entering through a new door.
2. The write itself is not prevented. Documented as a limitation (DB §8.4) and acceptable, because prevention requires breaking old clients' non-food edits.

Because a changed legacy allergy **can** still end up notification-eligible (via resolution), the finding cannot be marked fully resolved.

---

## 3. HIGH

### F-04 — Conflict document typing

**Status: PARTIALLY RESOLVED.**

| Check | Evidence | Result |
|---|---|---|
| One type for commit and conflict | API §3.2, §4.1 | pass |
| No second snapshot type | none defined | pass |
| All fields present in the type | §4.1 lists 14 fields including `createdAt`, `lastMutationId`, `conflictBlockedAt` | pass |
| Serialisation specified | §4.2 rules 1–7 | pass |
| Validator specified | §4.3, incl. key-set equality both ways | pass |
| Key-set test | U40–U42, D35 | pass |
| Built from the stored row | committed path: §6.4 step 4 | pass |
| Built from the stored row — conflict path | §6.4 builder uses the **pre-update** `v_current` and overrides only `conflictBlocked` → `conflictBlocked: true` with `conflictBlockedAt: null` | **fail (V-02)** |

**Remaining failure condition.** V-02. The payload cannot satisfy the table `CHECK`, the API serialisation rule 5, or the validator's own consistency test. A client applying `assertDocument` classifies the conflict as malformed and retries, producing guard churn.

---

### F-05 — Generation-1 promotion

**Status: RESOLVED IN DESIGN.**

| Check | Evidence | Result |
|---|---|---|
| Legacy users can review diet and allergies | Conflict §7.2 | pass |
| Explicit confirmation action | two actions, `p_confirm = true` | pass |
| Confirm none OR confirm selection | both defined, both require `p_confirm` | pass |
| Not preselected `confirmed_none` | §7.2 rule 1 | pass |
| Cross-contamination disclaimer | §7.2 rule 4 | pass |
| Unknown ids preserved | §7.2 rule 3, blocked confirmation | pass |
| Unknowns visibly unresolved | `unrecognized` state, listed | pass |
| State communicated | API §11 copy table | pass |
| Server transition defined | generation 2 + registry stamp + marker clear | pass |
| Concurrent update handled | revision-checked commit → conflict | pass |
| `confirmation_generation` necessity reviewed | Architecture §4, retained as provenance with configurable gate | pass |
| Lifecycle and invariants defined | Architecture §4 invariants 1–7 | pass |
| Removal criteria | §4 item 6, stage 9 + 30 days | pass |
| No permanent block for generation 1 | one explicit confirm restores eligibility | pass |
| Tests | U12, D55–D61, N2, S9 | pass |

**Remaining failure conditions.** A user whose only entries are genuinely unknown cannot confirm (blocked by rule 3) and therefore remains ineligible indefinitely. This is a *different* condition from generation 1 and is recorded as **V-05**; B0.8 had the same property. It does not contradict this finding, which was about generation 1.

---

### F-06 — "Use account" cannot clear the guard

**Status: RESOLVED IN DESIGN.**

| Check | Evidence | Result |
|---|---|---|
| Server operation exists | `resolve_food_preference_conflict` | pass |
| Authenticated owner identity | `auth.uid()`, no user parameter | pass |
| Requires expected revision | `p_expected_revision >= 1` | pass |
| Identifies the selected document | `use_server` reads current row; `use_local` carries the draft | pass |
| Validates allergen ids | shared core | pass |
| Validates confirmation state | shared core, `confirmation_required` | pass |
| Increments revision | `revision + 1` via the core | pass |
| Clears guard atomically | same statement/transaction as the write | pass |
| Records the resolution | receipt `outcome = resolved`, `resolution` column | pass |
| Idempotent | shared `(user_id, mutation_id)` receipt | pass |
| Returns the document | `{ ok: true, outcome: 'resolved', document }` | pass |
| Rejects stale | `stale_expected_revision`, guard stays set | pass |
| Draft preserved until ack | Conflict §5.1 | pass |
| Other concurrent update → another conflict | §5.5 | pass |
| Tests | D55–D62, C25–C31 | pass |

**Remaining failure conditions.** `use_server` clears the legacy marker (V-03). That is a defect in the resolution operation's interaction with F-03, not in its ability to clear the conflict guard, so this finding stands resolved.

---

### F-07 — Multi-tab outbox

**Status: PARTIALLY RESOLVED.**

| Check | Evidence | Result |
|---|---|---|
| Separate outbox persistence | per-mutation records, not `OwnerSnapshot` | pass |
| Atomic transactions (IDB) | create + seq bump in one `readwrite` txn | pass |
| CAS / versioning | not present on the localStorage fallback | **partial** |
| Mutation-level records | yes, `[ownerKey, mutationId]` | pass |
| Cross-tab coordination | Web Locks; lease fallback | pass |
| BroadcastChannel as notification only | §8 | pass |
| Recovery without coordination APIs | lease + server idempotency | pass |
| Stale tab cannot erase another's mutation | keys are per mutation; no blob rewrite | pass |
| Acked cannot be resurrected | re-read before send (IDB) | pass on IDB, **fails on fallback** (V-04) |
| Pending survive reload | persistent stores | pass |
| Correct owner per mutation | `ownerKey` in the key + assertions | pass |
| Tab cannot send another account's mutation | prefix isolation + assertion | pass |
| Fallback defined when storage unavailable | `storage_unavailable` | pass |
| Tests | C1–C15, M1–M10 | pass except a CAS case |

**Remaining failure condition.** V-04: read-then-write on a `localStorage` record can revive an acknowledged mutation. Impact is a duplicate send, bounded by the server's idempotent receipt; no revision is created twice. The absolute wording in §6.4 must be weakened, or a nonce CAS added.

---

## 4. MEDIUM

### F-08 — `content_hash` length vs algorithm

**Status: RESOLVED IN DESIGN.** `sha256(bytea)` fixed (core since PostgreSQL 11), 64 lower-case hex, `CHECK` `^[0-9a-f]{64}$`, canonical input string defined, `pgcrypto` fallback recorded. Tests U34, U35, D3, D4. No remaining failure condition: the earlier ambiguity is gone because the algorithm is chosen rather than left open.

### F-09 — Registry version

**Status: PARTIALLY RESOLVED.** Version column per id, `current_version` in the meta row, `requires_reconfirmation` flag, `registry_version` stamped at confirmation, claim rejects `registry_reconfirmation_required`. Not resolved: no automatic materiality analysis of a taxonomy diff.

Safety assessment: membership checking is sufficient for the safety property, because a retired id the user selected always suppresses and a newly added id cannot fabricate a selection. The gap is operational: a rename event mass-suppresses with no tooling. Tests D80–D84, R9, N12.

### F-10 — Null dedup key

**Status: RESOLVED IN DESIGN.** Rejected in the claim (`dedup_key_invalid`) before any insert; ledger column `NOT NULL` with a non-blank `CHECK`. Tests D10, D94–D97, N17.

### F-11 — Backfill audit counting

**Status: RESOLVED IN DESIGN.** `GET DIAGNOSTICS` row count, `existing_count = source - inserted`, `malformed_rows` added, rerun must report zero inserted. Residual (V-07, LOW): the audit proves counts, not classification; classification is covered by G4–G9.

### F-12 — Storage quota behaviour

**Status: RESOLVED IN DESIGN.** `storage_unavailable` state; a failed write is never reported as saved; memory-only is an explicit user choice; corrupt-read handling remains separate. Tests C20–C23, U65.

### F-13 — Fingerprint canonicalisation

**Status: RESOLVED IN DESIGN.** One canonical string, SHA-256 hex, server-computed only, hashes the submitted payload rather than the derived document, format constrained. Residual (V-06, LOW): `|` joining with an unconstrained id charset — no practical collision because `jsonb` text quotes elements. Tests U30–U36.

### F-14 — Rejected claims unrecorded

**Status: RESOLVED IN DESIGN.** `notification_suppression_daily(day, reason, count)`, incremented per rejection, no user id, no allergen. Tests D107, N22.

---

## 5. LOW

### F-15 — `Syncing` not in the type

**Status: RESOLVED IN DESIGN.** Declared in `FoodPreferenceSyncStatus`, documented as derived from `inFlight && requestActive`, never persisted. Test U61.

### F-16 — Element-level JSON validation

**Status: RESOLVED IN DESIGN.** `food_preference_allergy_array_valid` is `IMMUTABLE`, used in a table `CHECK`, checks array type, length bound and per-element string/length. Registry membership correctly remains in the RPC and claim, because it is data-dependent and cannot be a `CHECK`. Tests U7, D5.

### F-17 — Guest draft after sign-in

**Status: RESOLVED IN DESIGN** for the *linked-account* case: explicit "not applied to this account" copy plus a discard action (API §10, C37).

Note: the *created-account adoption* case is where V-01 lives. That is a different path (adoption is intentionally allowed), so it does not reopen F-17, but the same wording gap ("empty-base draft") appears in both places and should be fixed together.

### F-18 — Guard/timestamp consistency

**Status: RESOLVED IN DESIGN.** `CHECK` on the pair; the conflict update sets both in one statement, so the constraint is satisfiable. Tests D7–D9. V-02 is a *response* inconsistency, not a stored-state one.

---

## 6. Findings raised by this phase

| ID | Severity | Status | Summary |
|---|---|---|---|
| V-01 | CRITICAL | NOT RESOLVED | `preference_exists` adopts and discards a dirty guest draft; contradicts B0.8 C31 |
| V-02 | HIGH | NOT RESOLVED | Conflict payload is `conflictBlocked: true` + `conflictBlockedAt: null`, violating its own validator and table `CHECK` |
| V-03 | HIGH | NOT RESOLVED | `use_server` clears the legacy marker, discarding a pending old-client allergy change |
| V-04 | MEDIUM | NOT RESOLVED (bounded) | localStorage fallback has no CAS; acked record revivable |
| V-05 | MEDIUM | ACCEPTED RISK (product decision) | A user with only unknown allergens can never become eligible without deleting a real allergen |
| V-06 | LOW | ACCEPTED RISK | `|`-joined canonical string with an unconstrained id charset |
| V-07 | LOW | ACCEPTED RISK | Backfill audit proves counts, not classification |
| V-08 | LOW | ACCEPTED RISK | `revision < 1` eligibility row enforced only transitively |

---

## 7. Traceability of this phase

| V-01 | B0.8 test matrix line 238 (C31) vs B0.8.2 line 315 (C36); DB §5.1 line 327, §6.3 lines 529–533; API §3.3 line 152, §7.4 line 383 |
|---|---|
| V-02 | DB §6.4 lines 622–629; DB §3.2 `CHECK`; API §4.2 rule 5, §4.3; U41/U45 |
| V-03 | DB §6.4 step 3; DB §7 line 664; Conflict §7.3; trigger §8.1 |
| V-04 | API §6.3, §6.4, §7.3 |
| V-05 | Conflict §7.2 rule 3; Security §7 |
| V-06 | API §5.2 |
| V-07 | DB §10.2 |
| V-08 | Security §7 row 3 |

---

## 8. Verification statement

No test was executed in this phase. No SQL was executed. No database, browser or Supabase project was used. Every status above is a design-inspection judgement against the documents' own contracts, and the three blocking defects are derived from the documents' text, not from observed behaviour.
