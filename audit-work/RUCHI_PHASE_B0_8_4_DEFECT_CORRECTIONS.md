# RUCHI — Phase B0.8.4 Defect Corrections

## Targeted Correction of V-01, V-02 and V-03

Date: 2026-11-15<br>
Phase: B0.8.4<br>
Mode: documentation-only<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`

Terms are those of `RUCHI_PHASE_B0_8_2_REVISED_ARCHITECTURE.md` §2. This phase corrects three defects and changes nothing else. Where B0.8.4 and B0.8.2 differ, B0.8.4 governs; B0.8.2 remains on disk unmodified.

---

## 1. Scope

| Defect | Origin | Correction |
|---|---|---|
| V-01 | B0.8.3 §4 | Adoption no longer uses `expected_revision = 0` against an existing row to decide what to do with a guest draft. A guest draft is classified as empty or user-authored, and a user-authored draft against an existing row becomes an explicit adoption conflict. |
| V-02 | B0.8.3 §5 | The conflict response is built from a single post-update row returned by `UPDATE ... RETURNING`, never from a pre-update copy with hand-overridden fields. |
| V-03 | B0.8.3 §6 | Ordinary commits never clear `food_preferences_legacy_written_at`. Only an explicit, revision-checked, token-checked reconciliation clears it. |

Out of scope and unchanged: revision semantics, the claim, the outbox, RLS, backfill, rollout staging, retention.

---

## 2. V-01 — Preserve dirty guest drafts

### 2.1 The defect, restated precisely

B0.8.2 gives `expected_revision = 0` two meanings at once: "I expect no row" and "my draft has no base". Guest adoption sets `baselineRevision = 0` while holding real edits. When the account already has a row, `preference_exists` is returned and the client mapping says "adopt `current`, discard the empty-base draft, **no** conflict UI".

"Empty-base" describes the revision, not the draft. A draft with base 0 can contain a complete, deliberate allergy selection.

### 2.2 Design rule

> A draft is empty only if the user has not authored it. Base revision zero says nothing about draft content.

This must be recorded as a property of the draft itself, never inferred.

```ts
interface FoodPreferenceDraft {
  diet: Diet | null;
  allergies: string[];
  review: Review;
  schemaVersion: 1;
  confirm: boolean;

  /**
   * Set true by every user edit path (allergy toggle, diet change, confirm).
   * Never set by adoption, hydration, normalization or a server read.
   * A draft with authored = false is empty regardless of its contents.
   */
  authored: boolean;

  /** Where the current contents came from. */
  origin: "user" | "server" | "legacy-review" | "none";
}
```

Rules:

1. `authored = false` and `origin = "none" | "server"` → empty draft.
2. `authored = true` → user-authored draft, whatever the contents.
3. Envelope normalisation (an envelope predating the sync block) produces `authored: false, origin: "none"`. That is what makes the upgrade path adopt cleanly.
4. Adoption copies the guest draft **verbatim, including `authored`**, so an authored guest draft survives the transition and cannot be mistaken for empty.
5. A server read that populates a clean draft sets `origin: "server"`, `authored: false`.
6. Nothing may set `authored: false` except: discarding the draft, or adopting a server document into a draft the user has not edited.

### 2.3 Adoption sequence

The client must never send `expected_revision = 0` before it has read the account.

```
adopt(guestPartition, account):
  1. read authoritative document for account            → R0 (ok | missing | legacy*)
  2. classify the guest draft                            → empty | authored
  3. branch:

     A. empty + R0 = ok        → copy server document into the draft
                                  (origin "server", authored false)
                                  release guest partition after verified copy
                                  no commit, no conflict, no guard

     B. empty + R0 = missing   → nothing to adopt; the next user edit creates
                                  revision 1 with expected 0

     C. authored + R0 = missing → legitimate creation:
                                  commit expected 0 → revision 1
                                  (same path as any first write)

     D. authored + R0 = ok      → ADOPTION CONFLICT:
                                  preserve both, do not send, do not discard
                                  show the adoption panel
```

Case D is the correction. It is not a CAS conflict and must not be presented as one; no server write has been attempted, so no guard is set.

### 2.4 Adoption conflict panel

The panel shows:

| Column | Content |
|---|---|
| This device (guest) | diet, allergy chips, review state, "not yet saved to an account" |
| This account | diet, allergy chips, review state, revision and `updatedAt` |

Actions:

| Action | Effect |
|---|---|
| **Keep account settings** | discard the guest draft **after explicit confirmation**, adopt the server document. No write. |
| **Keep device settings** | resolution commit at the account's current revision, `use_local`, with `p_confirm = true` if the draft is a confirmed state. |
| **Choose manually** | the panel edits the guest draft; the user selects the identifiers; then the same resolution commit. |

Prohibited: automatic union, automatic intersection, "newest wins", silent replacement. The rule is unchanged from B0.8 §5.4 and B0.8.2 Conflict §5.4.

The merged proposal is a **draft edit**, not a server operation. The client may pre-fill nothing: the panel starts with neither column preselected as the result.

### 2.5 Required behaviours

| # | Situation | Behaviour |
|---|---|---|
| 1 | Empty guest state + existing account preference | Adopt `current`, no commit, no conflict, no guard. Guest partition released after the copy is verified. |
| 2 | Dirty guest state + existing account preference | Adoption conflict. Both copies persisted. No server write until the user chooses. |
| 3 | Guest allergy edit + account `confirmed_none` | Adoption conflict. The account column shows "No allergies confirmed"; the device column shows the guest selection. "Keep account" discards the guest edit **only after confirmation**. |
| 4 | Guest `confirmed_selection` + account `confirmed_selection` | Adoption conflict even when the sets are disjoint or identical; the panel shows both. Identical sets may be resolved by one tap, but the tap is required. |
| 5 | Unknown allergen in the guest draft | Preserved. The panel lists it as unresolved; it cannot be confirmed until removed or corrected; the resolution commit is blocked (`unrecognized_not_requestable` if the client tries to force it). |
| 6 | User cancels adoption | Guest partition unchanged, draft intact, no server write, no partial copy. State returns to guest with the draft intact. |
| 7 | Server response lost | The resolution commit uses one mutation id stored **before** sending; a retry returns the original response; if the response was lost after commit, the retry yields `resolved` with the same revision. The guest draft is cleared only on an acknowledged response. |
| 8 | User switches accounts during adoption | The adoption is abandoned: timers cancelled, the pending record stays under the guest owner key, no request is issued under the new account, and the new account's adoption starts from its own read. |

### 2.6 Adoption state machine

```mermaid
stateDiagram-v2
  [*] --> GuestIdle
  GuestIdle --> Classifying: sign-in with a guest partition
  Classifying --> AdoptEmpty: draft authored=false and row exists
  Classifying --> CreateFromGuest: draft authored=true and row missing
  Classifying --> AdoptionConflict: draft authored=true and row exists
  AdoptEmpty --> Done: server document copied
  CreateFromGuest --> Committing: commit expected 0
  Committing --> Done: committed (revision 1)
  Committing --> CreateFromGuest: network failure (same mutation id)
  AdoptionConflict --> Committing: keep device / manual
  AdoptionConflict --> Done: keep account (guest draft discarded after confirmation)
  AdoptionConflict --> Cancelled: user cancels
  Committing --> AdoptionConflictAgain: stale revision
  AdoptionConflictAgain --> AdoptionConflict: refresh account column, keep draft
  Cancelled --> GuestIdle: guest draft intact
  Done --> [*]
  GuestIdle --> Abandoned: account switch
  Adopted --> [*]
```

Invariant for the whole machine: **no transition discards an `authored = true` draft without an explicit user confirmation recorded in the same action.**

### 2.7 Server side

`preference_exists` remains a legitimate outcome and still sets no guard. But it is no longer the adoption discriminator:

- with the corrected client, case D never sends `expected 0` at all — it reads first and goes to the panel;
- `preference_exists` remains as a safety net for a client that races a row created between its read and its send. In that case the client applies the same classification rule: empty → adopt; authored → adoption conflict refreshed against `current`.

This keeps the guard exemption that prevents mass suppression on upgrade, while removing the data loss.

---

## 3. V-02 — One consistent conflict snapshot

### 3.1 The defect, restated precisely

B0.8.2 §6.4 builds the conflict document from `v_current`, the row copy read before the guard update, and then overrides `conflictBlocked` to true. `conflictBlockedAt` stays `null`, producing a payload that the table `CHECK`, the API serialisation rule and the client validator all reject.

### 3.2 Design rule

> A response is built from the row as committed, in the same statement, or it is not returned.

Implementation shape:

```sql
-- 1. Set the guard and take the committed row in one statement.
update public.user_food_preferences
   set conflict_blocked = true,
       conflict_blocked_at = coalesce(conflict_blocked_at, now())
 where user_id = p_user
returning * into v_conflict;

-- 2. Build the document from v_conflict, the post-update row.
v_doc := public.food_preference_snapshot(v_conflict);

-- 3. Store the receipt with the same JSON that is returned.
insert into public.food_preference_mutations (...)
values (..., 'conflict', v_conflict.revision, v_response);
```

Rules:

1. `coalesce(conflict_blocked_at, now())` preserves the **first** detection time; a second stale commit does not move it. The guard's meaning is "conflicts have existed since T".
2. `returning *` gives the committed row inside the same statement, so the flag and the timestamp cannot disagree.
3. `food_preference_snapshot(row)` is the single serializer used by `committed`, `resolved`, `conflict.current` and any future read. It is the only place that maps columns to JSON keys.
4. No field is overridden after the snapshot is built.

### 3.3 Failure behaviour

| Failure | Result |
|---|---|
| Guard `UPDATE` raises | whole transaction rolls back; no receipt; client sees a transport error and retries the same mutation id |
| Receipt insert raises | same rollback; the guard update is undone with it, so the committed state never disagrees with a returned payload |
| Snapshot raises (impossible for a well-formed row) | rollback; transport error; retry |
| Row acquired no lock (should not happen after `FOR UPDATE`) | `UPDATE` still serialises; no divergent payload |

There is no path that returns a payload describing a state the database does not hold, because the payload is derived from the returned row and the receipt stores the identical JSON.

### 3.4 Client-side loop prevention

A malformed response must not cause an endless retry:

1. validate every response with `assertDocument`;
2. on failure, do **not** apply and do **not** retry immediately: mark the record `failed` with `malformed_response`, retry at most 3 times with backoff, then stop and surface recovery;
3. a `conflict` received from a retry of the same mutation id is the stored response and is treated identically.

---

## 4. V-03 — Preserve the legacy marker

### 4.1 The defect, restated precisely

The commit core sets `food_preferences_legacy_written_at = null` on every write. `use_server` therefore clears a marker raised by an old-client allergy change while re-committing the pre-existing values, and the claim becomes eligible again on a list that excludes the new allergy.

### 4.2 Design rule

> The legacy marker is cleared only by an operation that proves the user reviewed the legacy values, and only against the exact marker version that was reviewed.

Consequences:

1. An ordinary `commit_food_preferences` **never** clears the marker. It writes the new revision and leaves the marker in place. The account stays ineligible until reconciliation.
2. `use_server` is **rejected** while a marker is pending: `invalid` / `legacy_review_required`. Adopting stale authority is precisely the action that discards the evidence.
3. `use_local` is **rejected** while a marker is pending unless it carries the reviewed marker token: `invalid` / `legacy_review_required`.
4. The only clearing path is `reconcile_legacy_food_preferences`, which takes `p_legacy_written_at` as an optimistic-concurrency token and fails closed if the stored marker has moved.

### 4.3 The reconciliation operation

```sql
public.reconcile_legacy_food_preferences(
  p_mutation_id uuid,
  p_expected_revision bigint,
  p_legacy_written_at timestamptz,   -- the exact marker the user reviewed
  p_diet text,
  p_allergies jsonb,
  p_confirm boolean
) returns jsonb
```

Sequence, all in one transaction:

1. `auth.uid()` required; advisory lock; mutation receipt check (idempotent).
2. `SELECT ... FOR UPDATE` the preference row; `SELECT ... FOR SHARE` the profile row.
3. Reject `p_expected_revision` mismatch → `conflict` / `stale_expected_revision`.
4. Compare `profiles.food_preferences_legacy_written_at` with `p_legacy_written_at`:
   - stored is `null` → nothing to reconcile → `invalid` / `no_legacy_change`;
   - stored is **distinct from** the token → `conflict` / `legacy_changed_since_review` (a newer legacy write arrived; the user must re-review);
   - equal → proceed.
5. Validate the submitted document with the same core validator (status/array invariant, ids, confirm flag).
6. Write revision `R+1`, clearing the marker **in the same statement** as the preference write (`update profiles set food_preferences_legacy_written_at = null, ... where id = ...`).
7. Write the receipt (`outcome = 'resolved'`, `resolution = 'legacy_reconciliation'`).
8. Return the complete document plus `legacyReconciled: true`.

Because the marker comparison and the clear are in one transaction under a `FOR SHARE` lock on the profile row, a trigger firing concurrently either happens before (the token no longer matches → conflict) or is blocked until the transaction ends (and then sets the marker again, correctly re-suppressing).

### 4.4 Required behaviours

| # | Situation | Behaviour |
|---|---|---|
| 1 | `use_server`, no pending marker | Proceeds: revision `R+1`, guard cleared, generation preserved, marker untouched (already null). |
| 2 | `use_server`, pending marker | Rejected `legacy_review_required`, guard unchanged, marker unchanged. UI routes to the review panel. |
| 3 | `use_local`, pending marker, no token | Rejected `legacy_review_required`. The panel must be shown first. |
| 4 | Manual reconciliation | Panel lists the legacy values as the starting draft; user edits and confirms; `reconcile_legacy_food_preferences` with the reviewed token → revision `R+1`, marker cleared, generation 2. |
| 5 | Second legacy write during reconciliation | Token mismatch → `legacy_changed_since_review`; the panel refreshes with the new legacy values; the draft is preserved. |
| 6 | Reconciliation response lost after commit | Retry with the same mutation id returns the stored `resolved` response; no second revision. If the retry is sent with a new id, the expected revision is stale → `conflict`, which is safe. |
| 7 | Claim racing with reconciliation | Claim holds `FOR SHARE` on the preference row and reads the marker; reconciliation takes `FOR UPDATE` on the preference row. They serialise: before → suppressed; after → eligible on the new revision. |

### 4.5 Marker lifecycle

| Event | Marker |
|---|---|
| Old client writes a food key | set to `now()` by the trigger |
| Ordinary commit on the new client | unchanged (may still be pending) |
| `use_server` while pending | rejected; unchanged |
| Reconciliation with the matching token | cleared in the same transaction as the new revision |
| Reconciliation with a stale token | unchanged; conflict returned |
| Backfill | untouched |

---

## 5. Cross-path invariant review

Invariant under test:

> A preference update, conflict resolution, guest adoption or legacy reconciliation must never discard user-authored allergy information, bypass the authoritative revision check, or clear an unresolved legacy safety marker.

| Path | Discards authored info? | Bypasses revision check? | Clears unresolved marker? |
|---|---|---|---|
| Create (expected 0, no row) | no | no | no |
| Ordinary commit (expected R) | no (draft preserved on failure) | no | **no — corrected** |
| Conflict response (stale) | no (no write at all) | no | no |
| `use_server` | no (no user data involved) | no | **no — rejected while pending** |
| `use_local` | no (it *is* the user's data) | no | **no — token required** |
| Adoption, empty + row | no (draft empty by definition) | no write | no |
| Adoption, authored + row | **no — corrected** (conflict panel) | no | no |
| Adoption, authored + no row | no | no (creation) | no |
| Reconciliation | no (panel pre-fills legacy values) | no | **clears only the exact reviewed token** |
| Legacy trigger | no (preserves in `profiles`) | n/a | sets it |
| Backfill | no | n/a | leaves it |
| Claim | n/a | n/a | reads it, suppresses while pending |
| Account switch mid-flight | no (partition frozen) | no (assertion) | n/a |

No path in the corrected design satisfies any of the three prohibited conditions.

### 5.1 Paths reviewed beyond the three defects

- **Second tab committing while a panel is open**: draft preserved, revision checked → another conflict.
- **Adoption onto an account that gains a revision mid-panel**: resolution commit conflicts, panel refreshes, draft kept.
- **Reconciliation while a panel is open on another device**: token mismatch or stale revision, whichever applies.
- **Sign-out during adoption or reconciliation**: record stays under the owner key; no send under another account.
- **Crash between write and response**: same mutation id on retry; receipt returns the original.
- **Envelope normalisation**: `authored: false`, never a confirmation.

---

## 6. What changed in the contracts

| Item | B0.8.2 | B0.8.4 |
|---|---|---|
| Draft shape | no authorship marker | `authored`, `origin` |
| Adoption with authored draft + existing row | adopt, discard | adoption conflict |
| `expected 0` used as adoption discriminator | yes | no (read first) |
| Conflict document source | pre-update row + override | post-update `RETURNING` row via one serializer |
| `conflict_blocked_at` on repeat conflict | overwritten to `now()` | preserved first-detection time |
| Ordinary commit clears legacy marker | yes | **no** |
| `use_server` with pending marker | proceeds, clears marker | rejected `legacy_review_required` |
| `use_local` with pending marker | proceeds | rejected without the reviewed token |
| Marker clearing | implicit | `reconcile_legacy_food_preferences` with a token, atomic |
| Malformed response handling | "do not apply" | bounded retries, then terminal |

New error codes: `legacy_review_required`, `legacy_changed_since_review`, `no_legacy_change`, `malformed_response` (client-side record state).

New function: `reconcile_legacy_food_preferences(uuid, bigint, timestamptz, text, jsonb, boolean)`.

New helper: `food_preference_snapshot(public.user_food_preferences)` returning the document JSON.

---

## 7. Unchanged and deliberately not revisited

Server revision semantics; the advisory + row lock pair; the mutation ledger and fingerprint; the claim's predicate set; RLS and grants; the outbox storage model; backfill classification; rollout stages; retention values. The three corrections are localised to one client branch, one serializer and one predicate.

---

## 8. Evidence status

All corrections are design-level. No SQL was executed, no function was created, no test was run, no browser was driven. The adoption and reconciliation flows were derived by reading the B0.8.2 contracts and the trigger semantics, not by observation.
