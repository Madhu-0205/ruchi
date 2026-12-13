# RUCHI — Phase B0.8.4 Adoption and Reconciliation Design

## Guest Adoption State Machine and Legacy Reconciliation Operation

Date: 2026-11-15<br>
Phase: B0.8.4<br>
Status: authoritative for these flows; supersedes the corresponding sections of B0.8.2<br>
No SQL executed. No implementation performed.

Companion: `RUCHI_PHASE_B0_8_4_DEFECT_CORRECTIONS.md` (rationale), `RUCHI_PHASE_B0_8_4_CONFLICT_RESPONSE_CONTRACT.md` (payloads), `RUCHI_PHASE_B0_8_4_REGRESSION_TEST_MATRIX.md` (evidence plan).

---

## 1. Why this document exists

Two flows were underspecified in a way that could lose a user's allergy data:

1. **Guest adoption** — the client treated "draft base revision 0" as "draft is empty" and discarded a real selection (V-01).
2. **Legacy reconciliation** — the ordinary commit cleared the legacy-write marker, so resolving a conflict discarded an allergy entered on an old client (V-03).

Both are corrected here as complete flows, not as one-line patches, because the failure modes live in the transitions.

---

## 2. Vocabulary for this document

| Term | Meaning |
|---|---|
| Guest partition | Local storage for the signed-out user |
| Authored draft | A draft the user edited (`authored = true`) |
| Empty draft | `authored = false`; contents, if any, came from a server read or from normalisation |
| Adoption | Copying a guest partition's state into a signed-in account |
| Adoption conflict | A guest draft and an account document both contain user intent; neither may be discarded automatically |
| Legacy marker | `profiles.food_preferences_legacy_written_at` |
| Reconciliation | The only operation that clears the legacy marker, using the reviewed marker value as a token |

---

## 3. Draft authorship

### 3.1 Fields

```ts
interface FoodPreferenceDraft {
  diet: "vegetarian" | "eggetarian" | "non-vegetarian" | null;
  allergies: string[];
  review: "needs_review" | "confirmed_none" | "confirmed_selection" | "unrecognized";
  schemaVersion: 1;
  confirm: boolean;

  authored: boolean;
  origin: "user" | "server" | "legacy-review" | "none";
  authoredAt: number | null;   // diagnostics only
}
```

### 3.2 Rules

1. Every user edit path sets `authored = true`, `origin = "user"`, `authoredAt = now`, including: allergy toggle, allergen removal, diet change, and either confirmation action.
2. A server read into a clean draft sets `origin = "server"`, `authored = false`.
3. Envelope normalisation for an envelope that predates the sync block produces `{ authored: false, origin: "none" }`. This is the state that makes the upgrade path adopt cleanly.
4. Adoption copies the draft **verbatim**, including `authored`. An authored guest draft therefore remains authored inside the account.
5. Only two operations may set `authored = false`: discarding the draft after an explicit user action, and adopting a server document into a draft that was not authored.
6. `review` is never inferred from the presence or absence of allergies for adoption purposes. An empty array with `authored = true` is still an authored state ("I cleared my selection"), not an empty draft.

### 3.3 Classification

```
isEmptyDraft(d) = d === null || d.authored === false
```

Nothing else. Not the array length. Not the base revision. Not `review`.

---

## 4. Adoption flow

### 4.1 Preconditions

- The user has just signed in, and a guest partition exists for the same device.
- The account is a **created/verified** account (the existing adoption policy); linked and unverified identities never adopt.
- The client has not yet sent any preference mutation for this account.

### 4.2 Sequence

```
1. read account document                    → ok | missing | legacy* | unavailable
2. if unavailable: abort adoption, keep guest partition, retry later
3. classify guest draft                     → empty | authored
4. branch (see 4.3)
5. on any commit: generate the mutation id BEFORE sending, persist it,
   then send; retry the same id on loss
6. clear the guest partition only after an acknowledged outcome
```

### 4.3 Branches

| Case | Guest draft | Account | Action | Server write | Guest partition |
|---|---|---|---|---|---|
| A | empty | `ok` | copy server document into the account partition | none | released after verified copy |
| B | empty | `missing` | nothing to adopt | none | released after verified copy |
| C | authored | `missing` | creation: commit `expected 0` | revision 1 | released after `committed` |
| D | authored | `ok` | **adoption conflict** | none until the user chooses | retained until acknowledged |
| E | any | `legacy` | treat account as having no document for adoption purposes; show review-required | none | retained |

Case B does not "adopt" anything: there is no server document and no user intent, so there is nothing to copy. The next user edit is an ordinary creation.

### 4.4 Case D — the adoption conflict

The panel:

```
This device:   vegetarian · milk, peanut · not yet saved
This account:  vegetarian · milk · confirmed 2 h ago · revision 4
[ Keep account settings ]  [ Keep device settings ]  [ Choose manually ]
```

Rules:

1. Neither column is preselected as the result.
2. No automatic union or intersection is computed or offered.
3. "Keep account settings" discards the guest draft **only** after an explicit confirmation step (a second tap or a dialog), because it destroys user intent.
4. "Keep device settings" issues `resolve_food_preference_conflict` with `choice = 'use_local'`, `expected_revision = account.revision`, and `p_confirm = true` only if the draft's review state is a confirmed one.
5. "Choose manually" edits the draft (the user selects identifiers), then performs the same `use_local` call. The client may offer a *visual* combination but must not submit a union implicitly; the user's selection is the submitted array.
6. If the account document's review is `unrecognized` or `needs_review`, the panel states it, so "keep account" is not a blind choice.
7. If the guest draft contains unknown identifiers, they are listed as unresolved and block confirmation until removed or corrected.
8. If the account document changes while the panel is open (another device commits), the `use_local` call returns `stale_expected_revision`: the panel refreshes the account column, keeps the draft, and asks again.

### 4.5 Adoption state machine

```mermaid
stateDiagram-v2
  [*] --> GuestActive
  GuestActive --> Reading: sign-in (created/verified account)
  Reading --> AdoptEmpty: draft empty and doc ok
  Reading --> NoAdoptionNeeded: draft empty and doc missing
  Reading --> CreateFromGuest: draft authored and doc missing
  Reading --> AdoptionConflict: draft authored and doc ok
  Reading --> Deferred: read unavailable
  Deferred --> Reading: retry
  AdoptEmpty --> Acknowledged: copy verified
  NoAdoptionNeeded --> Acknowledged
  CreateFromGuest --> Sending: commit expected 0
  Sending --> Acknowledged: committed rev 1
  Sending --> CreateFromGuest: network (same mutation id)
  Sending --> AdoptionConflict: preference_exists (row appeared) — reclassify, never discard
  AdoptionConflict --> Sending: keep device / manual (use_local at current rev)
  AdoptionConflict --> Acknowledged: keep account (explicit confirm)
  AdoptionConflict --> AdoptionConflict: stale revision (refresh, keep draft)
  AdoptionConflict --> Cancelled: cancel
  Sending --> Sending: response lost (same id)
  Acknowledged --> [*]: guest partition released
  Cancelled --> GuestActive: draft intact
  GuestActive --> Abandoned: account switch
```

Every transition into `Acknowledged` requires an acknowledged server outcome **or** an explicit user decision in `AdoptionConflict`. Neither happens implicitly.

### 4.6 Required behaviours (mapped to the brief)

| # | Requirement | Where satisfied |
|---|---|---|
| 1 | Empty guest + existing account preference | §4.3 A |
| 2 | Dirty guest + existing account preference | §4.3 D, §4.4 |
| 3 | Guest allergy edit + account `confirmed_none` | §4.4 rule 1–3; the account column states "No allergies confirmed" |
| 4 | Guest confirmed selection + account confirmed selection | §4.4 rule 2; conflict even when the sets match |
| 5 | Unknown allergen in guest draft | §4.4 rule 7; preserved, blocks confirmation |
| 6 | User cancels adoption | §4.5 `Cancelled`; guest partition untouched |
| 7 | Server response lost | §4.2 step 5; same mutation id, receipt returns the original |
| 8 | Account switch during adoption | §4.5 `Abandoned`; pending record stays under the guest owner key |

### 4.7 Invariants

1. No adoption transition sets `authored = false` on a draft the user authored, except "keep account" after explicit confirmation.
2. No adoption path sends `expected_revision = 0` after observing an existing row.
3. No adoption path computes a union or intersection.
4. The guest partition is released only after an acknowledged outcome or an explicit "keep account".
5. A pending adoption record is scoped to the guest owner key and is never sent under another account.
6. Identical documents still produce case D; equality is not consent.

---

## 5. Legacy reconciliation

### 5.1 Trigger conditions

The account is in `legacy_change_pending` when `profiles.food_preferences_legacy_written_at` is non-null and newer than `user_food_preferences.updated_at`. This is set by the trigger on any legacy food write (B0.8.2 Database §8.1).

### 5.2 Prohibited actions while pending

| Action | Result |
|---|---|
| `use_server` in conflict resolution | rejected `legacy_review_required` |
| `use_local` without the reviewed token | rejected `legacy_review_required` |
| Ordinary commit | **allowed**, writes a new revision, but **does not** clear the marker — the account remains ineligible |
| Claim | suppresses `legacy_change_pending` |

Note the asymmetry: an ordinary commit is allowed because the user may be editing something unrelated; it simply cannot restore eligibility. Only reconciliation can.

### 5.3 Operation

```sql
public.reconcile_legacy_food_preferences(
  p_mutation_id uuid,
  p_expected_revision bigint,
  p_legacy_written_at timestamptz,
  p_diet text,
  p_allergies jsonb,
  p_confirm boolean
) returns jsonb
```

Contract:

| Field | Rule |
|---|---|
| `p_mutation_id` | required; idempotency key |
| `p_expected_revision` | required, `>= 1`; must equal the current revision |
| `p_legacy_written_at` | required; must equal the stored marker exactly |
| `p_diet`, `p_allergies`, `p_confirm` | validated by the shared core |

Outcomes:

| Outcome | Reason |
|---|---|
| `resolved` | `resolution = "legacy_reconciliation"`; marker cleared; revision `R+1` |
| `conflict` | `stale_expected_revision` |
| `conflict` | `legacy_changed_since_review` (marker moved) |
| `invalid` | `no_legacy_change` (marker already null) |
| `invalid` | any core validation reason |
| `mutation_reused` | different payload for the same id |

### 5.4 Atomicity

The preference write and the marker clear are one `UPDATE` across two tables in one transaction:

```sql
update public.user_food_preferences set ... where user_id = p_user;
update public.profiles
   set food_preferences_legacy_written_at = null,
       diet_preference = ...,
       extras = ...,
       updated_at = now()
 where id = p_user
   and food_preferences_legacy_written_at = p_legacy_written_at;   -- token guard
```

If the second statement affects zero rows, the transaction raises and the whole reconciliation rolls back: a marker that moved mid-flight can never be cleared by a stale review.

### 5.5 Concurrency

| Race | Result |
|---|---|
| Trigger fires before the reconciliation's profile lock | token mismatch → `legacy_changed_since_review` |
| Trigger fires while the transaction holds the profile row | blocked; fires after commit, re-setting the marker → the account is suppressed again, correctly |
| Claim runs concurrently | `FOR SHARE` on the preference row serialises with the reconciliation's `FOR UPDATE`; the claim sees either the old revision (suppressed) or the new one (eligible) |
| Two reconciliations concurrently | advisory lock serialises; the second sees a different revision or a null marker |

### 5.6 UI

The review panel:

1. Loads the legacy values from the read (`legacy_change_pending` carries the document; the client also reads the legacy mirror for display only, never for eligibility).
2. States: "Your allergy settings were changed on an older version of RUCHI. Please review."
3. Offers the legacy values as the starting draft, marked unconfirmed.
4. Lists unknown identifiers as unresolved; blocks confirmation until removed.
5. Requires an explicit "Save selected allergies" or "I have no food allergies".
6. Carries the `legacyWrittenAt` value it displayed into the call as the token.
7. On `legacy_changed_since_review`, refreshes and restarts the review with the new values; the user's draft edits are preserved where they are still valid.

### 5.7 Required behaviours (mapped to the brief)

| # | Situation | Behaviour |
|---|---|---|
| 1 | `use_server`, no pending marker | proceeds; marker already null; nothing to preserve |
| 2 | `use_server`, pending marker | `legacy_review_required`; guard and marker unchanged |
| 3 | `use_local`, pending marker | `legacy_review_required` unless the call is a reconciliation with the token |
| 4 | Manual reconciliation | §5.3–§5.6 |
| 5 | Second legacy write during reconciliation | `legacy_changed_since_review`; draft kept; panel refreshes |
| 6 | Reconciliation response lost | same mutation id → stored `resolved`; one revision |
| 7 | Claim racing reconciliation | serialised by row locks; suppressed before, eligible after |

### 5.8 Invariants

1. The marker is cleared only by a transaction that also writes a newer revision and matched the reviewed token.
2. No operation clears the marker as a side effect of an unrelated action.
3. A rejected reconciliation changes nothing: no revision, no marker, no receipt for an `invalid` outcome.
4. The legacy values remain in `profiles.extras` until the reconciliation's own mirror write, which writes the reviewed result.
5. Generation becomes `2` only with `p_confirm = true` and a confirmed status.

---

## 6. Interaction between adoption and reconciliation

A guest adoption can target an account with a pending legacy marker. Order is defined:

1. Read the account: state is `legacy_change_pending`.
2. Adoption classification runs as normal.
3. Case A/B (empty guest draft): adopt the document; the account still shows the review panel, because adoption does not clear the marker.
4. Case C (authored guest, no row): creation; the marker can only exist if a profile row existed, so this case implies no marker.
5. Case D (authored guest, row exists): the adoption conflict panel is shown **with** a notice that the account has an unreviewed legacy change. Resolving with `use_local` at the current revision is an ordinary commit and does **not** clear the marker; the review panel follows. Resolving with reconciliation requires the token, which the UI has from the read.

Adoption never clears the legacy marker. Only reconciliation does.

---

## 7. Failure and recovery summary

| Failure | Recovery |
|---|---|
| Read unavailable during adoption | defer, keep guest partition, retry |
| Commit lost after success | same mutation id; receipt returns the original |
| Adoption conflict while offline | panel available, resolution queued as a record, sent on reconnect |
| Panel open while another device commits | stale revision → panel refreshes, draft kept |
| Reconciliation token stale | refresh and re-review |
| Reconciliation lost after success | same id → stored response |
| Storage unavailable | `storage_unavailable`; adoption does not proceed (a copy that cannot be persisted is not an adoption) |
| Account switch mid-panel | abandon; records stay under the original owner key |

---

## 8. Acceptance criteria

- [ ] An authored guest draft is never discarded without an explicit confirmation.
- [ ] An empty guest draft adopts without a conflict panel.
- [ ] Case D always shows both columns.
- [ ] No union or intersection is ever submitted.
- [ ] Unknown guest identifiers block confirmation and are preserved.
- [ ] The guest partition is released only after an acknowledged outcome.
- [ ] A lost response never produces two revisions.
- [ ] `use_server` with a pending marker is rejected.
- [ ] `use_local` with a pending marker is rejected without the token.
- [ ] The marker clears only with a matching token, atomically with the new revision.
- [ ] A second legacy write during reconciliation produces `legacy_changed_since_review`.
- [ ] Notification claims stay suppressed until reconciliation completes.

No test in this list was executed in this phase.
