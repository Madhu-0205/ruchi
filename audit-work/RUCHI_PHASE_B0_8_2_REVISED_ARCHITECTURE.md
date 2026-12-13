# RUCHI — Phase B0.8.2 Revised Architecture

## Authoritative Domain Model, Glossary and Invariants

Date: 2026-11-15<br>
Phase: B0.8.2<br>
Status: authoritative design, supersedes B0.8 design content, not implementation approval

This document is the single authoritative source for **terms and invariants**. Every other B0.8.2 document uses these names and must not redefine them.

---

## 1. Architecture in one paragraph

Food preferences (diet and allergies) are stored in one server-authoritative row per account, `public.user_food_preferences`. Writes go through a database function that takes an **expected revision**, validates the submitted document, rejects stale bases, assigns the next revision itself, and records an idempotent mutation receipt in the same transaction. Clients keep a local draft and a durable outbox of pending mutations, keyed per account and per mutation, and resolve conflicts explicitly through a server operation that also clears the notification guard. Notifications read exactly one committed row and pass an atomic claim function that revalidates the document and its allergen identifiers immediately before claiming a ledger slot. The legacy `profiles.diet_preference` and `profiles.extras` food fields remain as a read-only-for-new-clients mirror for old clients, with a database trigger that detects any legacy food write and suppresses notifications until the user reviews it.

---

## 2. Glossary (authoritative)

Terms are listed once. Other documents reference this section instead of defining their own.

| Term | Definition |
|---|---|
| **Authoritative document** | The `public.user_food_preferences` row for an account. The only source for household recommendations and notifications. |
| **Legacy mirror** | `profiles.diet_preference` plus `extras.allergies` and `extras.allergyStatus`. Retained for old clients. Never read by the new client or by notification eligibility. |
| **Server revision** | `user_food_preferences.revision`, a `bigint >= 1`, assigned only by `food_preference_commit_core`. Monotonic per account. Never accepted from a client. |
| **Expected revision** | The revision the caller believes is current. `0` means "I expect no row". `>= 1` means "I expect exactly this revision". |
| **Creation** | A commit with `expected_revision = 0` against an account with no row. Produces revision `1`. |
| **Update** | A commit with `expected_revision >= 1` against a row at that revision. Produces `revision + 1`. |
| **Stale commit** | A commit whose expected revision does not match the current row, other than the `preference_exists` case. |
| **Mutation id** | A client-generated UUID v4 identifying one logical write attempt. Scope is `(user_id, mutation_id)`. |
| **Mutation receipt** | A row in `food_preference_mutations` storing the outcome and response for a mutation id. |
| **Request fingerprint** | SHA-256 hex of the canonical request string, computed **server-side only**. Used to detect a reused mutation id with different content. |
| **Content hash** | SHA-256 hex of the canonical committed document. Diagnostic and equality aid; not a security boundary. |
| **Review state** (`allergy_status`) | Persisted: `needs_review`, `confirmed_none`, `confirmed_selection`, `unrecognized`. |
| **Confirmation generation** | Persisted provenance counter `0`, `1`, `2`. See §4. |
| **Explicit confirmation** | A commit with `p_confirm = true` and a confirmed review state. The only way generation becomes `2`. |
| **Conflict guard** | `user_food_preferences.conflict_blocked` plus `conflict_blocked_at`. Suppresses notifications. Cleared only by a successful commit or a successful conflict resolution. |
| **Legacy food write** | Any change to `profiles.diet_preference`, `extras.allergies` or `extras.allergyStatus` performed outside the RPC. Recorded in `profiles.food_preferences_legacy_written_at`. |
| **Legacy change pending** | Read state meaning a legacy food write is newer than the authoritative revision. Notifications suppress; the user must review. |
| **Outbox** | The durable, owner-scoped collection of pending mutations. Stored per mutation, never as one blob. |
| **Draft** | The user's uncommitted intended preferences. Last-writer-wins local UI state. |
| **Sync state** | Derived client state: `local`, `synced`, `pending`, `syncing`, `offline`, `conflict`, `storage_unavailable`. Never persisted as a value. |
| **Claim** | The atomic act of reserving a notification-ledger slot for one user and dedup key, conditioned on the authoritative document. |
| **Dedup key** | A non-empty string identifying one notification opportunity for one user. Unique with `user_id` in `notification_ledger`. |
| **Notification eligibility** | The full predicate set in `REVISED_SECURITY_NOTIFICATION_DESIGN.md` §7. Not any single flag. |
| **Registry version** | An integer identifying the state of the active allergen registry. Stamped onto a preference row at confirmation. |
| **Resolution** | An explicit server-side conflict choice: `use_server` or `use_local`. |
| **Owner partition** | The local storage partition keyed by account (or the unowned/guest partition). |
| **Backfill** | The one-time mapping of legacy `profiles` food fields into `user_food_preferences`. |

---

## 3. Layers

| Layer | Owns | Never does |
|---|---|---|
| Database | revision, validation, guard, receipts, legacy-write detection, eligibility inputs | trust client-supplied revision, timestamps or status derivation |
| API/RPC surface | outcome contract, idempotency, conflict payloads | allow a partial document to be returned |
| Client store | draft, sync state, conflict copies, UI messaging | claim that an uncommitted draft is synced |
| Outbox | durable pending mutations, retry, ordering, acknowledgement | store mutations in a rewritten blob |
| Notification pipeline | single read, mapping to availability, claim | fall back to the legacy mirror or to a split read |

---

## 4. Confirmation generation — lifecycle and invariants

Retained from B0.8, with a defined lifecycle. The B0.8.1 review asked whether it is necessary; the answer is **yes, but only as provenance, and its gate must be configurable.**

| Value | Meaning | Set by |
|---|---|---|
| `0` | Never confirmed under any version, or legacy state that cannot be trusted | backfill, or a commit whose derived status is `needs_review` / `unrecognized` |
| `1` | Backfilled from a valid B0.6 marker (`extras.allergyStatus` matching the array) | backfill only |
| `2` | The user pressed an explicit confirmation control in a B0.8 client | `commit_food_preferences` / `resolve_food_preference_conflict` with `p_confirm = true` and a confirmed status |

Invariants:

1. `2` requires `p_confirm = true` and `allergy_status in ('confirmed_none','confirmed_selection')`. A request for a confirmed status without `p_confirm` is rejected (`confirmation_required`).
2. Generation never decreases from `2` to `1`. It becomes `0` only when the derived status becomes `needs_review` or `unrecognized`.
3. A conflict, a guard change, a mutation receipt write or a legacy profile write never changes generation.
4. Generation is per account, not per device.
5. Eligibility uses `confirmation_generation >= min_confirmation_generation`, read from `food_preference_settings`. Default `2`.
6. Lowering the threshold to `1` is permitted only after the legacy write path is closed (rollout stage 9) **and** the legacy-write trigger remains installed. It is a rollout decision, not a schema change.
7. Once no client can write legacy food fields, a later migration may drop the generation column and replace the gate with the explicit-confirmation boolean. That migration is out of scope here.

Why not a boolean: a boolean cannot distinguish "backfilled from a marker" (safe to promote with one confirmation) from "never confirmed" (must be reviewed from scratch), and that distinction drives the UI copy and the migration audit.

---

## 5. State models

### 5.1 Review state (persisted)

```
needs_review ──confirm none──────────► confirmed_none
needs_review ──confirm selection─────► confirmed_selection
confirmed_*  ──unknown id appears────► unrecognized
confirmed_*  ──user edits, unconfirmed► needs_review
unrecognized ──user removes unknowns─► confirmed_* (with p_confirm)
```

`unrecognized` is always derived by the server; a client cannot request it.

### 5.2 Sync state (derived, client)

```
local               guest, no server document
syncing             a send is in progress (derived: inFlight && request active)
pending             draft dirty or a mutation queued
offline             pending with a network-class last error
conflict            an unresolved conflict exists (local or server-flagged)
storage_unavailable durable storage failed; edits are in memory only
synced              clean, baseline equals server
```

`local` is guest-only and never notification-eligible. `syncing` is derived and never persisted.

### 5.3 Read state (derived, client and server)

| State | Meaning | Notifications |
|---|---|---|
| `ok` | Row exists, schema supported, document valid, no pending legacy change | eligible if the full predicate holds |
| `missing` | No row | suppressed |
| `legacy` | No usable row but the profile has legacy food data | suppressed |
| `legacy_unconfirmed` | Row exists below the confirmation threshold | suppressed |
| `legacy_change_pending` | A legacy food write is newer than the revision | suppressed |
| `unsupported_schema` | `schema_version` not supported by this client | suppressed |
| `unavailable` | Read failed, malformed, or database error | suppressed |

`missing` is not "no allergies". `legacy` is not "unconfirmed none".

### 5.4 Conflict kinds

| Kind | Trigger | Guard set | Client action |
|---|---|---|---|
| `stale_expected_revision` | row exists, expected ≠ revision | yes | resolve |
| `preference_exists` | no local row expected, row exists | **no** | adopt server document |
| `no_current_document` | expected ≥ 1, no row | no (no row to guard) | re-read, restart draft |

---

## 6. End-to-end write lifecycle

```
user edits diet/allergies
  → draft updated locally (envelope)
  → outbox record created (per-mutation storage) with expected revision = baseline
  → send under a per-owner lock
      → success  : apply document, mark record acked, advance baseline
      → conflict : store server document + draft, mark record acked (outcome recorded), enter conflict
      → network  : keep record, back off, retry the same mutation id
      → invalid  : keep record?, surface validation error, do not auto-retry
```

`invalid` is a client bug or a version mismatch; the record is marked `failed` with the reason and the user is told, rather than being retried forever.

---

## 7. End-to-end notification lifecycle

```
cron / check-now
  → processUser (one read of user_food_preferences + profile legacy marker)
  → map to PreferenceAvailability
  → require status "ok" (unchanged gate)
  → build candidate opportunities from the same document
  → claim_notification_with_preferences(user, revision, opportunity, dedup, copy)
       validates: parameters, revision identity, guard, schema, generation,
                  status, diet, array shape, status/array invariant,
                  registry membership, legacy marker
       → claimed  : send
       → rejected : record the reason in the daily aggregate, do not send, do not retry in-cycle
```

---

## 8. Invariants that must hold everywhere

1. A stale commit never modifies a preference value.
2. A successful commit increments the revision by exactly one.
3. Only the database assigns a revision.
4. `(user_id, mutation_id)` identifies exactly one logical write attempt.
5. The same mutation id with different content never writes.
6. `confirmed_none` always has an empty array; `confirmed_selection` never has an empty array.
7. Unknown identifiers are never dropped, never aliased, never treated as safe.
8. An unconfirmed or unrecognised document is never notification-eligible.
9. The legacy mirror is never authoritative.
10. A pending legacy food write makes the account ineligible until reviewed.
11. Both notification entry points use the same read and the same claim.
12. A claim rejection writes no ledger row.
13. No log line contains an allergen identifier or a full preference document.
14. A local draft is never presented as synced.
15. An outbox record for account A is never sent under account B.

---

## 9. Document map

| Question | Document |
|---|---|
| Why did the design change, and to what? | `RUCHI_PHASE_B0_8_2_REMEDIATION_REPORT.md` |
| What do the terms mean, what must always be true? | this document |
| What exactly is the schema, the RPC and the backfill? | `RUCHI_PHASE_B0_8_2_REVISED_DATABASE_DESIGN.md` |
| What are the transport types, the outbox and the retry rules? | `RUCHI_PHASE_B0_8_2_REVISED_API_OUTBOX_DESIGN.md` |
| What are the RLS, claim and eligibility rules? | `RUCHI_PHASE_B0_8_2_REVISED_SECURITY_NOTIFICATION_DESIGN.md` |
| What happens on conflict, legacy change and generation-1 review? | `RUCHI_PHASE_B0_8_2_REVISED_CONFLICT_RECOVERY_DESIGN.md` |
| What must be proven before approval? | `RUCHI_PHASE_B0_8_2_REVISED_TEST_MATRIX.md` |
| What happened to each B0.8.1 finding? | `RUCHI_PHASE_B0_8_2_FINDINGS_DISPOSITION_REGISTER.md` |
| Is the remediation complete and verified? | `RUCHI_PHASE_B0_8_2_CLOSURE_REPORT.md` |

---

## 10. Migration and rollback shape (summary)

Ten stages, unchanged in order from B0.8, with one addition and one promotion:

| Stage | Change | New in B0.8.2 |
|---|---|---|
| 0 | Approval and backup | — |
| 1 | Schema, registry, functions, trigger | legacy-write trigger ships here |
| 2 | Backfill and audit | exact inserted/existing counts |
| 3 | Read-only shadow comparison | compares legacy marker too |
| 4 | Server read path, client shadow read | read states incl. `legacy_change_pending` |
| 5 | CAS writes and authoritative UI | `p_confirm` and the review banner |
| 6 | Durable outbox and offline | record-per-mutation storage |
| 7 | Notification integration | claim requires the legacy marker to be clear |
| 8 | Legacy profile handling | — |
| 9 | Retire the old write path | threshold may drop to 1 only here |

Rollback never deletes preference, mutation, registry or audit data, and never drops a table during an incident.

---

## 11. Non-goals

Unchanged from B0.8: no general preference platform, no meal-history migration, no authentication change, no Profile redesign, no recipe or nutrition change, no notification copy redesign, no deletion of legacy profile columns in this phase.
