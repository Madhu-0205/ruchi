# RUCHI — Phase B0.8.2 Remediation Report

## Complete Architecture Remediation of the B0.8.1 Findings

Date: 2026-11-15<br>
Phase: B0.8.2<br>
Mode: documentation-only architecture correction<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`<br>
Predecessor: B0.8 (8 specification documents), B0.8.1 (4 review documents)

---

## 1. What this phase did

B0.8.1 found 18 defects in the B0.8 server-authoritative food-preference design: 3 CRITICAL, 4 HIGH, 7 MEDIUM and 4 LOW. Seven of them blocked implementation.

B0.8.2 corrects every finding in design. It does not implement anything. It produces a revised architecture that is internally consistent, enforceable where B0.8 was only advisory, and testable.

The original eight B0.8 documents and the four B0.8.1 documents are preserved unmodified as historical evidence. This phase adds nine documents that supersede the *design content* of those documents while leaving them on disk as the audit trail.

| Layer | Documents | Status |
|---|---|---|
| B0.8 specification | 8 files | **Preserved, unmodified, superseded** |
| B0.8.1 review | 4 files | **Preserved, unmodified, historical** |
| B0.8.2 remediation | 9 files (this set) | **Authoritative design** |

Where a B0.8 document and a B0.8.2 document disagree, the B0.8.2 document wins. The disposition register (`RUCHI_PHASE_B0_8_2_FINDINGS_DISPOSITION_REGISTER.md`) records which finding forced each change.

---

## 2. Headline decisions

Six decisions drive most of the corrected design.

### D1 — Revision `0` means "expect no row", and the two conflict kinds are not equal

B0.8 left `expected_revision` semantics ambiguous between "first write" and "update". B0.8.2 fixes them:

- `expected_revision = 0` → the caller expects **no row**.
- `expected_revision >= 1` → the caller expects exactly that revision.
- `NULL`, negative, or greater than `2^53-1` → rejected before any read, error `expected_revision_invalid`.

The two "row exists when I expected none" and "row revision differs" cases produce the same `conflict` outcome but are **not treated identically for the notification guard**:

- `stale_expected_revision` (I had a base, someone else won) → **sets** `conflict_blocked`;
- `no_current_document` (I expected a row, there is none) → no guard can be set, nothing to guard;
- `preference_exists` (I expected no row, a row exists) → **does not** set the guard.

The last case matters. An upgraded client whose local envelope predates the sync block normalises to `serverRevision = 0`. Against a backfilled row at revision 1, that is a normal migration event, not a stale write. Treating it as a conflict that sets the guard would suppress notifications for the entire upgraded population at once. B0.8 had no rule here; B0.8.2 does, with the reason written down.

### D2 — Confirmation is an explicit, revision-checked act, and its gate is rollout configuration

`confirmation_generation` is **retained**, because the alternative (a boolean) loses the distinction between "backfilled from a legacy marker" and "never confirmed", which is exactly the diagnostic an operator needs during rollout.

It is tightened:

- `0` — never confirmed, or legacy with no valid marker, or legacy with an unrecognisable state;
- `1` — backfilled from a valid B0.6 marker;
- `2` — the user pressed an explicit confirmation control in a B0.8 client.

`2` is reachable only through a commit carrying `p_confirm = true` with a confirmed status. It never decreases except to `0` when the derived status becomes `needs_review` or `unrecognized`. Conflict resolution and guard changes never touch it.

The *eligibility threshold* is not hard-coded at 2. It is `food_allergen_registry_meta`-style configuration: `food_preference_settings.min_confirmation_generation`, default `2`. It may be lowered to `1` only after the legacy write path is closed (stage 9). This resolves B0.8.1's objection that a rollout guard was being made a permanent domain invariant.

### D3 — The legacy-client gap is closed by a trigger, not by a recommendation

B0.8.1's most serious product finding: an old client can add a real allergy, and the generation-2 row stays notification-eligible.

B0.8.2 makes it enforceable:

- `profiles.food_preferences_legacy_written_at timestamptz` is added.
- A `BEFORE UPDATE` trigger on `profiles` sets it whenever `diet_preference`, `extras.allergies` or `extras.allergyStatus` actually change.
- The notification claim suppresses while a legacy write is newer than the authoritative revision.
- The new client surfaces the legacy change as a review state and requires an explicit confirmation to supersede it.

The trigger overrides any client-supplied value of that column, so a modified client cannot clear it by sending `null`. Only the definer RPC clears it, inside the commit that supersedes the legacy value.

The unavoidable limitation is stated, not hidden: the old client's write is **not prevented**; it is preserved in `profiles`, surfaced to the user, and blocks notifications until resolved. See §6.

### D4 — The outbox leaves the owner partition

B0.8 nested `inFlight` inside `OwnerSnapshot`, which `writeEnvelope` rewrites wholesale from a tab's in-memory snapshot. A stale tab could erase another tab's unsent allergy change.

B0.8.2 moves the outbox to record-per-mutation storage:

- primary: IndexedDB `ruchi-sync-v1`, store `mutations`, key `[ownerKey, mutationId]`;
- fallback: one `localStorage` key per mutation, `ruchi.food.outbox.<ownerKey>.<mutationId>`, enumerated by prefix;
- never a single blob, never a read-modify-write of a collection;
- acknowledgement is a state transition on the record, and a record that is acknowledged is never sent again.

`FoodPreferenceSync` stays in the envelope for the *draft* and the *server baseline*, because those are genuinely last-writer-wins UI state. `inFlight` does not.

### D5 — "Use account" becomes a real server operation

`resolve_food_preference_conflict` commits the resolution as a new revision, clears the guard, is idempotency-checked by the same mutation ledger, and returns the authoritative document. It has two choices: `use_server` (re-commit the server's own values) and `use_local` (commit the user's draft). Adoption is therefore never a local-only action that leaves notifications suppressed forever.

Both choices share the internal validator and the internal commit core with `commit_food_preferences`, so the two write paths cannot drift.

### D6 — Every stored document satisfies one type, including the conflict payload

`FoodPreferenceDocument` is returned complete in every committed and conflict response, with all timestamps, `lastMutationId` and `conflictBlockedAt`. Serialisation is specified once: camelCase keys, ISO-8601 UTC with milliseconds, revision as a JSON number within the safe integer range, allergies as an ordered array of strings. There is no second "snapshot" type to fall out of sync.

---

## 3. Corrections by finding

| ID | Severity | B0.8 state | B0.8.2 correction | Primary document |
|---|---|---|---|---|
| F-01 | CRITICAL | `revision <> NULL` skipped the CAS check | Explicit parameter validation, `IS DISTINCT FROM`, defined 0/≥1 semantics, overflow bound | `REVISED_DATABASE_DESIGN.md` §5, §6 |
| F-02 | CRITICAL | Claim checked status only | Full document revalidation in the claim transaction: shape, elements, invariant, registry | `REVISED_SECURITY_NOTIFICATION_DESIGN.md` §6 |
| F-03 | CRITICAL | Legacy guard was an open decision | Trigger + stored marker + eligibility predicate + review state | `REVISED_DATABASE_DESIGN.md` §8, `REVISED_SECURITY_NOTIFICATION_DESIGN.md` §11 |
| F-04 | HIGH | Conflict `current` omitted three fields | One complete document type, specified serialisation, key-set test | `REVISED_API_OUTBOX_DESIGN.md` §3, §4 |
| F-05 | HIGH | No generation-1 promotion path | Review state, explicit confirm UI, server transition, removal criteria | `REVISED_CONFLICT_RECOVERY_DESIGN.md` §7 |
| F-06 | HIGH | "Use account" had no server operation | `resolve_food_preference_conflict`, revision-checked, idempotent, clears guard | `REVISED_CONFLICT_RECOVERY_DESIGN.md` §5 |
| F-07 | HIGH | Outbox nested in a rewritten blob | Record-per-mutation outbox, IDB transactions, Web Locks, ack state | `REVISED_API_OUTBOX_DESIGN.md` §6, §7 |
| F-08 | MEDIUM | 32-char hash, algorithm open | SHA-256 hex, 64-char check, canonical hash input | `REVISED_DATABASE_DESIGN.md` §3.3 |
| F-09 | MEDIUM | No registry version | Registry version + meta row + stamped confirmation + operator flag | `REVISED_DATABASE_DESIGN.md` §3.1, §3.2 |
| F-10 | MEDIUM | Null dedup key defeated dedup | Rejected in the claim, `NOT NULL` in the ledger | `REVISED_SECURITY_NOTIFICATION_DESIGN.md` §6 |
| F-11 | MEDIUM | Audit counted total rows as inserted | `GET DIAGNOSTICS` row count, separate existing count | `REVISED_DATABASE_DESIGN.md` §10 |
| F-12 | MEDIUM | Quota behaviour undefined | `storage_unavailable` state, edit blocked unless in-memory accepted, honest copy | `REVISED_API_OUTBOX_DESIGN.md` §9 |
| F-13 | MEDIUM | Fingerprint canonicalisation vague | One canonical string, SHA-256, server-computed only | `REVISED_API_OUTBOX_DESIGN.md` §5 |
| F-14 | MEDIUM | Rejections unrecorded | Daily aggregate suppression counters, no user id, no allergens | `REVISED_SECURITY_NOTIFICATION_DESIGN.md` §9 |
| F-15 | LOW | `Syncing` in diagram, not in type | Declared derived state | `REVISED_API_OUTBOX_DESIGN.md` §7 |
| F-16 | LOW | Table accepted non-string elements | `IMMUTABLE` validator in a table `CHECK` | `REVISED_DATABASE_DESIGN.md` §3.2 |
| F-17 | LOW | Guest draft after sign-in unmentioned | Explicit "not applied to this account" copy | `REVISED_API_OUTBOX_DESIGN.md` §10 |
| F-18 | LOW | No guard/timestamp consistency check | Table `CHECK` tying the pair | `REVISED_DATABASE_DESIGN.md` §3.2 |

Dispositions, including the one partial, are in `RUCHI_PHASE_B0_8_2_FINDINGS_DISPOSITION_REGISTER.md`.

---

## 4. New contracts introduced by this phase

| Contract | Purpose | Document |
|---|---|---|
| `p_confirm boolean` on the commit | Distinguishes an explicit confirmation from a routine edit | Database §5 |
| `resolve_food_preference_conflict` | Server-side conflict resolution that clears the guard | Database §7 |
| `food_preference_commit_core` (internal) | Single validator and writer shared by commit and resolution | Database §5.3 |
| `profiles.food_preferences_legacy_written_at` + trigger | Enforceable legacy-write detection | Database §8 |
| `food_allergen_registry_meta` + `food_preference_settings` | Registry version and rollout thresholds without code changes | Database §3.1 |
| `notification_suppression_daily` | Suppression observability without storing allergens | Security §9 |
| `developing_outbox_storage` (IDB) | Multi-tab-safe mutation storage | API §6 |

---

## 5. What did **not** change, and why

Recorded so the remediation is not mistaken for a redesign.

- **Advisory lock + row lock.** Both remain, with B0.8's scoping. The advisory lock serialises the no-row creation; the row lock serialises updates. B0.8.1 found this correct.
- **Mutation ledger keyed by `(user_id, mutation_id)`.** Correct, unchanged.
- **Receipts and preference writes in one transaction.** Correct, unchanged.
- **No automatic union or intersection.** Policy unchanged; conflict resolution is explicit.
- **Direct client writes revoked on the authoritative table.** Unchanged.
- **Legacy profile columns retained.** Unchanged; the mirror now has an explicit detector.
- **One notification document, read once.** Unchanged; the claim is stricter.
- **No claim that an already-delivered push can be recalled.** Unchanged and re-stated.

---

## 6. Residual risks and honest limitations

These are not findings that were dodged. They are properties that cannot be removed in this design.

1. **An old client can still change the legacy mirror.** It cannot advance authority, but it can create a state that suppresses notifications until the user reviews. Prevention would require revoking a column grant that old clients need for unrelated profile fields; that is evaluated and rejected in Database §8.3.
2. **A new allergy entered on an old client is not automatically applied to the authoritative row.** It blocks notifications, is preserved in `profiles`, and is surfaced for confirmation. The alternative — auto-importing a legacy write into authority — would let an unvalidated writer set the safety-critical value.
3. **A push already delivered cannot be recalled** if a preference changes after the claim commits. Re-stated in Security §8.
4. **An offline uncommitted draft is invisible to the server.** Notifications use the last committed revision.
5. **A client can suppress its own notifications** by repeatedly producing stale commits that set the guard. Rate limiting is an edge concern; the impact is limited to the account itself.
6. **Browser storage can be unavailable or evicted.** The design fails visibly instead of silently claiming a save, but the data can still be lost.
7. **The registry version does not automatically diff taxonomy semantics.** It records a version and exposes an operator flag; automatic material-change diffing is deferred (see F-09 disposition, PARTIALLY RESOLVED).

---

## 7. Repository state

- Branch `main`, HEAD `9bb67bd0226d3d258589e26681e07a724ae04eb1` — unchanged.
- No application source file, migration or existing document was edited by this phase.
- No SQL was executed; no executable SQL file was created; no database, RLS, auth, environment or dependency was changed.
- The pre-existing dirty working tree was preserved.
- Nine new documents were created; verification results are in `RUCHI_PHASE_B0_8_2_CLOSURE_REPORT.md`.

No test was executed in this phase, and none is claimed to have passed.

---

## 8. What must happen next

1. Independent review of the nine B0.8.2 documents against the B0.8.1 findings register.
2. Review specifically of the four items that carry residual judgement: the trigger-based legacy guard (D3), the guard exemption for `preference_exists` (D1), the configurable confirmation threshold (D2), and the IndexedDB outbox (D4).
3. Approval of the three open decisions listed in the closure report.
4. Only then: migration authoring, application implementation, and B0.9.

**Architecture remediation is not implementation approval.**
