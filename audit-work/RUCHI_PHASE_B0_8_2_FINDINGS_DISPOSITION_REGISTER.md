# RUCHI — Phase B0.8.2 Findings Disposition Register

## Every B0.8.1 Finding, Its Disposition and Its Evidence

Date: 2026-11-15<br>
Phase: B0.8.2<br>
Input: `RUCHI_PHASE_B0_8_1_FINDINGS_REGISTER.md` (18 findings: 3 CRITICAL, 4 HIGH, 7 MEDIUM, 4 LOW)

Disposition vocabulary: **RESOLVED IN DESIGN**, **PARTIALLY RESOLVED**, **NOT RESOLVED**, **ACCEPTED RISK**.

A finding is marked RESOLVED IN DESIGN only where the corrected design is concrete: named objects, named predicates, named error codes and matching tests. A vague intention does not qualify.

---

## 1. Summary

| Disposition | Count | IDs |
|---|---|---|
| RESOLVED IN DESIGN | 17 | F-01, F-02, F-03, F-04, F-05, F-06, F-07, F-08, F-10, F-11, F-12, F-13, F-14, F-15, F-16, F-17, F-18 |
| PARTIALLY RESOLVED | 1 | F-09 |
| NOT RESOLVED | 0 | — |
| ACCEPTED RISK | 0 | — |

Blocking findings from B0.8.1 (F-01 … F-07) are all resolved in design. No finding was dropped without a disposition.

---

## 2. CRITICAL

### F-01 — Null expected revision bypassed the claim CAS check

**Disposition: RESOLVED IN DESIGN.**

**Correction.** Two independent guards, in two functions:

- `commit_food_preferences` / `resolve_food_preference_conflict` reject `p_expected_revision` when it is null, negative, or greater than `2^53-1`, **before** any read, returning `expected_revision_invalid` or `revision_out_of_range`.
- `claim_notification_with_preferences` rejects `p_expected_preference_revision is null or < 1` with `expected_revision_invalid` before reading the row.
- The comparison itself is `v_pref.revision is distinct from p_expected_preference_revision`, so a null can never fall through even if a future refactor removes the parameter guard.

Revision semantics are now explicit: `0` = expect no row; `>= 1` = expect exactly that revision; three distinct conflict kinds with defined guard effects.

**Evidence.** `REVISED_DATABASE_DESIGN.md` §5.1 (table), §6.3 (core, steps 1 and 5); `REVISED_SECURITY_NOTIFICATION_DESIGN.md` §6.2 (claim, step 1 and step 2); `REVISED_ARCHITECTURE.md` §5.4.

**Tests.** U20–U27, D20–D30, D91–D93, N9–N11, D23–D24 (`preference_exists` does not set the guard).

**Residual.** None for safety. The `preference_exists` guard exemption is a deliberate product decision, documented with its rationale in Database §5.2 and Conflict §3.

---

### F-02 — Claim did not revalidate allergen IDs or array shape

**Disposition: RESOLVED IN DESIGN.**

**Correction.** The claim now validates, inside its own transaction and before the ledger insert:

1. `food_preference_allergy_array_valid(allergies)` — array type, ≤ 64 entries, every element a 1–64 character string (`preferences_malformed`);
2. `confirmed_none` ⇒ empty array; `confirmed_selection` ⇒ non-empty array (`preferences_not_eligible`);
3. `not exists (… jsonb_array_elements_text … where not is_known_food_allergen(id))` (`unknown_allergen`);
4. registry re-confirmation flag (`registry_reconfirmation_required`);
5. legacy-write marker (`legacy_change_pending`).

The table additionally enforces element validity and the status/array invariant via `CHECK` (F-16), so a privileged writer cannot store a shape the claim would have to reject silently.

Each rejection writes no ledger row and is retryable.

**Evidence.** `REVISED_SECURITY_NOTIFICATION_DESIGN.md` §6.2 steps 4–6, §6.3 reason codes, §7 eligibility table; `REVISED_DATABASE_DESIGN.md` §3.2 constraints, §4 `food_preference_allergy_array_valid`.

**Tests.** U6, D5, D98–D101, N6, N12–N14.

**Residual.** Registry drift between the read and the claim is closed because the claim reads the registry itself; drift between the client's UI list and the server registry remains possible and fails closed as `unrecognized`.

---

### F-03 — Legacy-client food writes left a generation-2 row notification-eligible

**Disposition: RESOLVED IN DESIGN.**

**Correction.** Three parts, all enforceable:

1. `profiles.food_preferences_legacy_written_at` plus `BEFORE UPDATE` trigger `profiles_track_legacy_food_write`, which sets the marker on any change to `diet_preference`, `extras.allergies` or `extras.allergyStatus`, for every writer, and **overwrites** any client-supplied value including `NULL`.
2. The claim reads the marker and rejects with `legacy_change_pending` when it is newer than `updated_at`.
3. The new client exposes `legacy_change_pending` and offers the legacy values for explicit review; confirmation writes a new revision and clears the marker inside the RPC (under the `ruchi.legacy_mirror_write` flag, which the trigger honours).

The newly supplied allergy is never silently dropped: it is preserved in `profiles.extras` and presented for review.

**Evidence.** `REVISED_DATABASE_DESIGN.md` §8 (trigger, behaviour table, rejected alternatives, limitation); `REVISED_SECURITY_NOTIFICATION_DESIGN.md` §11; `REVISED_CONFLICT_RECOVERY_DESIGN.md` §7, scenario S7.

**Tests.** D70–D78, D106, N15, N16, R13, scenario S7/S8.

**Residual (documented, not accepted as a defect).** The write is detected and suppressed, not prevented. Preventing it requires retiring old clients (stage 9) or breaking their non-food profile edits; both are rejected in Database §8.3 with reasons. This is stated as a limitation in Remediation §6.

---

## 3. HIGH

### F-04 — Conflict `current` was not a valid `FoodPreferenceDocument`

**Disposition: RESOLVED IN DESIGN.**

**Correction.** One document type, returned complete in `committed`, `resolved` and `conflict.current`. `createdAt`, `lastMutationId` and `conflictBlockedAt` are included; the response is built from the **stored row** after writing, by the same builder used for the success path, so key sets cannot diverge. Serialisation is normative: camelCase, ISO-8601 UTC with milliseconds, ordered arrays, hash format, guard/timestamp coupling.

**Evidence.** `REVISED_API_OUTBOX_DESIGN.md` §3.2, §4.1–§4.3; `REVISED_DATABASE_DESIGN.md` §6.4.

**Tests.** U40–U46, D35–D40.

**Residual.** None.

---

### F-05 — Generation-1 users had no promotion path

**Disposition: RESOLVED IN DESIGN.**

**Correction.** `confirmation_generation` is retained with a defined lifecycle (Architecture §4) and a **configurable** eligibility threshold (`food_preference_settings.min_confirmation_generation`, default 2). Promotion is an ordinary revision-checked commit with `p_confirm = true`; a confirmed status without `p_confirm` is rejected (`confirmation_required`), which is what makes generation 2 mean "the user confirmed in this client".

The UI is specified: a review panel for `legacy_unconfirmed`, no preselected `confirmed_none`, two explicit actions, unknowns blocking confirmation, a cross-contamination disclaimer, and a concurrent-edit conflict path. Removal criteria for the gate are defined (stage 9, 30 days without suppressions, trigger retained).

**Evidence.** `REVISED_ARCHITECTURE.md` §4 (lifecycle, invariants, removal); `REVISED_CONFLICT_RECOVERY_DESIGN.md` §7; `REVISED_DATABASE_DESIGN.md` §6.3 step 2; `REVISED_API_OUTBOX_DESIGN.md` §2.

**Tests.** U12, D55–D61, N2, scenario S9.

**Residual.** The Profile component work is application implementation, not design; the panel's exact visual composition is a UI task, but its required behaviour and copy intent are specified.

---

### F-06 — "Use account" had no server operation to clear the guard

**Disposition: RESOLVED IN DESIGN.**

**Correction.** `resolve_food_preference_conflict(p_mutation_id, p_expected_revision, p_choice, p_diet, p_allergies, p_confirm)` with `use_server` and `use_local`. Both delegate to the shared `food_preference_commit_core`, so validation cannot drift from the commit path. Both increment the revision, clear the guard atomically, record a `resolved` receipt with the resolution, are idempotent, reject a stale expected revision, and return the complete document.

`use_server` preserves the existing generation, so a generation-2 user resumes notifications without a phoney re-confirmation. There is no path that clears the guard without a revision increment.

**Evidence.** `REVISED_DATABASE_DESIGN.md` §7; `REVISED_CONFLICT_RECOVERY_DESIGN.md` §5, §5.4, §5.5.

**Tests.** D55–D62, C25–C31; D35 and C27 from B0.8 are replaced by these.

**Residual.** None.

---

### F-07 — Nested outbox could be clobbered by a stale tab

**Disposition: RESOLVED IN DESIGN.**

**Correction.** The outbox leaves `OwnerSnapshot` entirely. One record per mutation, keyed `[ownerKey, mutationId]`, in IndexedDB with atomic `readwrite` transactions; a per-key `localStorage` fallback with no index blob; no collection is ever rewritten. Single-flight via Web Locks, with a lease fallback whose worst case is a duplicate send that server idempotency makes harmless. Acknowledgement is a state on the record, re-read before every send, so an acked mutation cannot be resurrected. Ordering is FIFO per owner with a settle rule.

`FoodPreferenceSync` keeps the draft and baseline only; those are genuinely last-writer-wins.

**Evidence.** `REVISED_API_OUTBOX_DESIGN.md` §6, §7, §8.

**Tests.** C1–C15, M1–M10.

**Residual.** A stale tab can still overwrite the *draft* (last-writer-wins by design) but cannot lose a queued mutation. Stated in API §6.1.

---

## 4. MEDIUM

### F-08 — `content_hash` length did not match the hash choice

**Disposition: RESOLVED IN DESIGN.**

**Correction.** SHA-256, lower-case hex, exactly 64 characters, enforced by `check (content_hash ~ '^[0-9a-f]{64}$')`. The algorithm is fixed in the document (`sha256(bytea)`, core since PostgreSQL 11; `pgcrypto` only as a recorded fallback), not left open. The hash input is a defined canonical string.

**Evidence.** `REVISED_DATABASE_DESIGN.md` §3.2, §3.3; `REVISED_API_OUTBOX_DESIGN.md` §4.1.

**Tests.** U34, U35, D3, D4.

---

### F-09 — No allergen registry version

**Disposition: PARTIALLY RESOLVED.**

**What is resolved.** `food_allergen_registry` gains a per-ID `version`; `food_allergen_registry_meta` holds `current_version` and an operator-controlled `requires_reconfirmation`; `user_food_preferences.registry_version` is stamped at confirmation; the claim rejects with `registry_reconfirmation_required` when the flag is set and the row predates the current version. Registry writes are denied to clients and readable only as active ids.

**What is not.** The design does not automatically diff a registry change to decide whether an existing confirmation is materially affected. That policy is operator-driven via `requires_reconfirmation`, not derived from the diff. Automatic material-change diffing (for example: "an id the user selected was retired" versus "an unrelated id was added") is deferred.

**Why partial rather than resolved.** The safety requirement is met without it (per-ID membership is checked at claim time, so a retired id the user selected always suppresses). The *policy* requirement — versioned taxonomy changes with automatic impact analysis — is only partially met.

**Evidence.** `REVISED_DATABASE_DESIGN.md` §3.1, §4; `REVISED_SECURITY_NOTIFICATION_DESIGN.md` §6.2 step 5; Remediation §6 item 7.

**Tests.** D80–D84, R9, N12.

**Follow-up.** A later phase should compute a per-row "material change" predicate; it is not required for B0.8 safety.

---

### F-10 — Null dedup key defeated deduplication

**Disposition: RESOLVED IN DESIGN.**

**Correction.** The claim rejects a null or blank `p_dedup_key` before the insert (`dedup_key_invalid`, no ledger row). The ledger column becomes `text not null` with `check (length(btrim(dedup_key)) > 0)`.

**Evidence.** `REVISED_SECURITY_NOTIFICATION_DESIGN.md` §6.2 step 1, §6.3; §6.2 note on the ledger constraint.

**Tests.** D10, D94–D97, N17.

---

### F-11 — Backfill audit counted total rows as inserted

**Disposition: RESOLVED IN DESIGN.**

**Correction.** The insert captures `get diagnostics v_inserted = row_count`; the audit records `inserted_count = v_inserted` and `existing_count = source_count - v_inserted`, and gains a `malformed_rows` counter. A rerun is required to report `inserted_count = 0`.

**Evidence.** `REVISED_DATABASE_DESIGN.md` §10.2, §3.5.

**Tests.** G10–G12.

---

### F-12 — Storage quota failure behaviour was undefined

**Disposition: RESOLVED IN DESIGN.**

**Correction.** New derived state `storage_unavailable`. A failed durable write is never reported as saved: a blocking banner offers "keep on screen only" or "cancel". Memory-only is an explicit user choice. Recovery does not silently promote the in-memory draft. Corrupt-read handling remains separate.

**Evidence.** `REVISED_API_OUTBOX_DESIGN.md` §9, §7.1; `REVISED_CONFLICT_RECOVERY_DESIGN.md` §10.

**Tests.** C20–C23, U65.

---

### F-13 — Fingerprint canonicalisation was under-specified

**Disposition: RESOLVED IN DESIGN.**

**Correction.** One canonical string `v1|schema|diet|allergies-json-text|requested_status|confirm|expected_revision|resolution`, SHA-256 hex, computed **server-side only** from the submitted payload (not the derived document). The client never sends a fingerprint. The hash format is constrained by a `CHECK`. A fixture test pins the string.

**Evidence.** `REVISED_API_OUTBOX_DESIGN.md` §5.2; `REVISED_DATABASE_DESIGN.md` §3.4.

**Tests.** U30–U36, D45–D51.

---

### F-14 — Rejected claims were not recorded

**Disposition: RESOLVED IN DESIGN.**

**Correction.** `notification_suppression_daily (day, reason, count)`, incremented by the caller for every rejected claim via `on conflict do update`. No user id, no document, no allergen, no dedup key. Retention 90 days.

**Evidence.** `REVISED_SECURITY_NOTIFICATION_DESIGN.md` §9; `REVISED_DATABASE_DESIGN.md` §3.6.

**Tests.** D107, N22.

---

## 5. LOW

### F-15 — `Syncing` appeared in the diagram but not in the type

**Disposition: RESOLVED IN DESIGN.**

**Correction.** `syncing` is declared in `FoodPreferenceSyncStatus` and explicitly documented as derived (`inFlight && requestActive`), never persisted.

**Evidence.** `REVISED_API_OUTBOX_DESIGN.md` §7.1–§7.2.

**Tests.** U61.

---

### F-16 — Preference table did not enforce element-level JSON validity

**Disposition: RESOLVED IN DESIGN.**

**Correction.** `public.food_preference_allergy_array_valid(jsonb)` is `IMMUTABLE` and used in a table `CHECK`: array type, length bound, every element a string of 1–64 characters. The claim and the RPC still validate independently (defence in depth, and because registry membership cannot be a table check).

**Evidence.** `REVISED_DATABASE_DESIGN.md` §3.2, §4.

**Tests.** U7, D5, D98–D100.

---

### F-17 — Guest draft after sign-in was not surfaced

**Disposition: RESOLVED IN DESIGN.**

**Correction.** On sign-in to an existing linked account, no adoption occurs and the UI must state "Your device-only preferences were not applied to this account", with a discard action.

**Evidence.** `REVISED_API_OUTBOX_DESIGN.md` §10; `REVISED_CONFLICT_RECOVERY_DESIGN.md` §10.

**Tests.** C37.

---

### F-18 — No `CHECK` tied `conflict_blocked` to `conflict_blocked_at`

**Disposition: RESOLVED IN DESIGN.**

**Correction.** `check ((conflict_blocked and conflict_blocked_at is not null) or (not conflict_blocked and conflict_blocked_at is null))`. The conflict update sets both in one statement, so the constraint is satisfiable and the pairs cannot drift.

**Evidence.** `REVISED_DATABASE_DESIGN.md` §3.2, §6.4.

**Tests.** D7–D9.

---

## 6. Findings raised by this remediation

Recorded so the next review has them, without inflating the original count.

| ID | Severity | Issue | Disposition |
|---|---|---|---|
| N-01 | MEDIUM | A stale tab can overwrite the local *draft* (not the outbox) with an older draft | Accepted by design: the draft is last-writer-wins UI state and no committed data depends on it (API §6.1) |
| N-02 | MEDIUM | The `preference_exists` guard exemption means a client that truly lost a race with base 0 will not suppress notifications | Accepted: base 0 cannot represent a real observed revision; suppressing would break the upgrade population (Database §5.2) |
| N-03 | LOW | `requires_reconfirmation` is operator-driven, so a forgotten toggle can leave stale confirmations eligible | Mitigated by per-ID membership checks; flagged for operations runbook |

---

## 7. Verification of this register

- Every B0.8.1 finding ID appears exactly once with a disposition.
- No finding is marked RESOLVED IN DESIGN without a named schema object or contract and at least one test ID.
- The single PARTIALLY RESOLVED finding states exactly what is and is not covered.
- No finding was closed by weakening an assertion, deleting a test, or redefining the original requirement.
- No test was executed; dispositions describe design corrections, not observed behaviour.
