# RUCHI — Phase B0.8.6 Adoption and Authored Lifecycle

## Corrected Guest Adoption (Deferral for Legacy Accounts) and the Authored Flag Lifecycle

Date: 2026-11-15<br>
Phase: B0.8.6<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`<br>
Input: `RUCHI_PHASE_B0_8_6_FINAL_CONDITION_REMEDIATION.md` §2 and §3; `RUCHI_PHASE_B0_8_4_ADOPTION_AND_RECONCILIATION_DESIGN.md`; `RUCHI_PHASE_B0_8_4_CONFLICT_RESPONSE_CONTRACT.md` §3; `RUCHI_PHASE_B0_8_5_FINAL_INDEPENDENT_REVIEW.md` §3.5 and §7.1; `RUCHI_PHASE_B0_8_5_FINAL_FINDINGS_REGISTER.md` §5.<br>
Mode: documentation-only<br>
No SQL executed. No migration authored. No source modified.

---

## 0. What this document governs

Two related corrections:

1. **Adoption** — case E (account in a `legacy`-class state) must **defer**, never create. Creation from a guest draft requires account state `missing`. Unknown IDs in the guest draft are preserved but do not accelerate creation. Account switching does not transfer the guest draft to another account.
2. **Authored lifecycle** — applying a `committed` or `resolved` document equal to the draft sets `authored = false`, `origin = "server"`, `authoredAt = null`. Applying a differing document leaves `authored` true and enqueues a new mutation. The lifecycle is preserved across restart and account switch.

This document supersedes the corresponding sections of B0.8.4 Adoption where they conflict, and records the correction explicitly. B0.8.4 Adoption is preserved as a historical record.

---

## 1. Vocabulary

| Term | Meaning |
|---|---|
| Guest partition | Local storage for the signed-out user |
| Authored draft | A draft the user edited (`authored = true`) |
| Empty draft | `authored = false`; contents, if any, came from a server read or from normalisation |
| Adoption | Copying a guest partition's state into a signed-in account |
| Adoption conflict | A guest draft and an account document both contain user intent; neither may be discarded automatically |
| Deferred adoption | A guest draft exists but the account is not in a state that permits adoption; the draft is retained on the device |
| Legacy marker | `profiles.food_preferences_legacy_written_at` |
| Reconciliation | The only operation that clears the legacy marker, using the reviewed marker value as a token |

---

## 2. Draft fields and the authored rule

### 2.1 Fields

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

### 2.2 Rules (corrected)

1. Every user edit path sets `authored = true`, `origin = "user"`, `authoredAt = now`. Including: allergy toggle, allergen removal, diet change, and either confirmation action. Clearing all allergies to `[]` is still an authored state.
2. A server read into a clean draft sets `origin = "server"`, `authored = false`, `authoredAt = null`.
3. Envelope normalisation for an envelope that predates the sync block produces `{ authored: false, origin: "none", authoredAt: null }`. This is the upgrade path.
4. Adoption copies the draft **verbatim**, including `authored`, `origin`, and `authoredAt`.
5. **Applying a `committed` or `resolved` document:**
   - if the document equals the current draft (deep equality of diet, allergies, review, schemaVersion, confirm): set `authored = false`, `origin = "server"`, `authoredAt = null`.
   - if the document differs from the current draft (the user edited during flight): keep `authored = true`, `origin = "user"`, `authoredAt` unchanged; advance the server baseline; keep `draftDirty = true`; enqueue a new mutation for the remaining edit.
   - in both cases, clear the in-flight record only after the response is applied.
6. Discarding the draft after an explicit user action sets `authored = false`, `origin = "none"`, `authoredAt = null`.
7. A server read must not erase a pending local change. If `authored = true` and the user has a queued record, a server read updates the baseline but does not clear `authored`.
8. Conflict resolution must not clear a newer edit. If the user edited during the conflict, the resolution applies to the conflict's baseline; the newer draft is preserved as `authored = true` and a new record is enqueued (rule 5 case 2).
9. Restart and account switch preserve the lifecycle: `authored`, `origin`, and `authoredAt` travel with the draft in the partition; they are not recomputed on load.

### 2.3 Classification

```text
isEmptyDraft(d) = d === null || d.authored === false
```

Nothing else. Not the array length. Not the base revision. Not `review`.

---

## 3. Adoption flow (corrected)

### 3.1 Preconditions

- The user has just signed in, and a guest partition exists for the same device.
- The account is a **created/verified** account (the existing adoption policy); linked and unverified identities never adopt.
- The client has not yet sent any preference mutation for this account.

### 3.2 Sequence

```text
1. read account document                    → ok | missing | legacy* | legacy_change_pending | legacy_unconfirmed | unavailable | unsupported_schema
2. if unavailable or unsupported_schema: defer (see §3.4)
3. classify guest draft                     → empty | authored
4. branch (see §3.3)
5. on any commit: generate the mutation id BEFORE sending, persist it in one transaction with the envelope write, then send; retry the same id on loss
6. clear the guest partition only after an acknowledged outcome
```

### 3.3 Branches (corrected)

| Case | Guest draft | Account read | Action | Server write | Guest partition |
|---|---|---|---|---|---|
| A | empty | `ok` | copy server document into the account partition | none | released after verified copy |
| B | empty | `missing` | nothing to adopt; the next user edit creates revision 1 | none | released after verified copy |
| C | authored | `missing` | creation: commit `expected 0` | revision 1 | released after `committed` |
| D | authored | `ok` | **adoption conflict** | none until the user chooses | retained until acknowledged |
| E | any | `legacy` / `legacy_change_pending` / `legacy_unconfirmed` | **defer**: show "We're still preparing your account settings"; do not create; do not adopt; retain the guest draft | none | retained |
| F | any | `unavailable` | defer; retry later | none | retained |
| G | any | `unsupported_schema` | preserve local draft; show update-required | none | retained |

Case E now says, explicitly: "The account has food settings that have not yet been brought into the sync system. We're still preparing your account settings. Your device preferences are kept on this device until the account is ready."

Case E does **not** say "treat the account as having no document." It says the opposite: the account **does** have food data, it is simply not yet authoritative, and creating a row from the guest draft would omit it.

### 3.4 Deferral states

| State | Copy |
|---|---|
| Deferred legacy | "We're still preparing your account settings. Your device preferences are kept on this device until the account is ready." |
| Deferred unavailable | "We couldn't verify your account preferences. Your device preferences are kept on this device." |
| Deferred schema | "Your device preferences are kept on this device. Update the app to sync them." |

In all deferred states, the device preferences are described as **kept on this device**, not lost and not applied.

### 3.5 Case D — the adoption conflict (unchanged in substance)

The panel:

```text
This device:   vegetarian · milk, peanut · not yet saved
This account:  vegetarian · milk · confirmed 2 h ago · revision 4
[ Keep account settings ]  [ Keep device settings ]  [ Choose manually ]
```

Rules:

1. Neither column is preselected as the result.
2. No automatic union or intersection is computed or offered.
3. "Keep account settings" discards the guest draft **only** after an explicit confirmation step, because it destroys user intent.
4. "Keep device settings" issues `resolve_food_preference_conflict` with `choice = 'use_local'`, `expected_revision = account.revision`, and `p_confirm = true` only if the draft's review state is a confirmed one.
5. "Choose manually" edits the draft (the user selects identifiers), then performs the same `use_local` call. The client may offer a *visual* combination but must not submit a union implicitly; the user's selection is the submitted array.
6. If the account document's review is `unrecognized` or `needs_review`, the panel states it, so "keep account" is not a blind choice.
7. If the guest draft contains unknown identifiers, they are listed as unresolved and block confirmation until removed or corrected.
8. If the account document changes while the panel is open (another device commits), the `use_local` call returns `stale_expected_revision`: the panel refreshes the account column, keeps the draft, and asks again.

---

## 4. Adoption state machine (corrected)

```mermaid
stateDiagram-v2
  [*] --> GuestActive
  GuestActive --> AdoptionReading: sign-in (created/verified account)
  AdoptionReading --> AdoptEmpty: draft empty and read ok
  AdoptionReading --> NoAdoptionNeeded: draft empty and read missing
  AdoptionReading --> CreateFromGuest: draft authored and read missing
  AdoptionReading --> AdoptionConflict: draft authored and read ok
  AdoptionReading --> DeferredLegacy: read legacy / legacy_change_pending / legacy_unconfirmed
  AdoptionReading --> DeferredUnavailable: read unavailable
  AdoptionReading --> DeferredSchema: read unsupported_schema
  DeferredLegacy --> AdoptionReading: retry; read becomes ok/missing
  DeferredLegacy --> DeferredLegacy: retry; still legacy
  DeferredUnavailable --> AdoptionReading: retry; read becomes available
  DeferredSchema --> AdoptionReading: user updates app/schema
  AdoptEmpty --> Acknowledged: copy verified
  NoAdoptionNeeded --> Acknowledged
  CreateFromGuest --> Sending: commit expected 0
  Sending --> Acknowledged: committed rev 1
  Sending --> AdoptionConflict: preference_exists (row appeared) — reclassify, never discard
  Sending --> Sending: response lost (same id)
  AdoptionConflict --> Sending: keep device / manual (use_local at current rev)
  AdoptionConflict --> Acknowledged: keep account (explicit confirm)
  AdoptionConflict --> AdoptionConflict: stale revision (refresh, keep draft)
  AdoptionConflict --> Cancelled: cancel
  DeferredLegacy --> Abandoned: account switch
  DeferredUnavailable --> Abandoned: account switch
  DeferredSchema --> Abandoned: account switch
  Acknowledged --> [*]: guest partition released
  Cancelled --> GuestActive: draft intact
  Abandoned --> GuestActive: draft intact; retry later
  GuestActive --> Abandoned: account switch
```

Every transition into `Acknowledged` requires an acknowledged server outcome **or** an explicit user decision in `AdoptionConflict`. Neither happens implicitly.

---

## 5. Unknown allergen IDs during deferred and actual adoption

The guest draft may contain unknown identifiers. They are:

- preserved in the draft (listed as unresolved, blocking confirmation);
- **not** a reason to treat the account as `missing`;
- **not** a reason to accelerate creation;
- **not** applied to the account until the user confirms a list that excludes them (or the registry adds them).

The account's legacy food data (which may itself contain unknown IDs from an older client) is preserved in `profiles.extras` until reconciliation; adoption does not touch it.

If the account is in a deferred legacy state and the guest draft contains unknown IDs, the deferral is unchanged: the account is deferred because of its legacy state, not because of the draft's unknown IDs. The draft's unknown IDs are preserved for when the account becomes adoptable.

---

## 6. Account switching and isolation

A guest draft is scoped to the guest owner key. Adoption is scoped to the account being signed into. The following are required:

- A guest draft is **never** transferred to another account on sign-in.
- If the user switches away from the account during a deferred adoption:
  - the deferred state is abandoned (timers cancelled, UI returns to guest);
  - the guest draft remains under the guest owner key;
  - the draft is not moved to the new account.
- If the user later signs back into the same account and the read is still in a deferred state, the deferral is re-evaluated from a fresh read.
- If the user signs in to a different account, the guest draft is evaluated against that account's read in the same way; it is not copied from the previous account.

### 6.1 Why this matters

Without this isolation, a guest draft authored on device X could be applied to account Y on a different device or session. That would transfer one user's (or one session's) allergy selection to another account. The corrected design forbids this: the draft is always read from the guest owner key, and always evaluated against the account being signed into at that moment.

---

## 7. Retry semantics

A deferred adoption is a read with a decision, not a mutation. There is no mutation id to idempotenize at this stage. If the user retries (e.g. on a fresh read after a deferral), each retry is a fresh read and the same branch is taken until the read state changes. The guest draft is not mutated by the retry.

If the account later becomes `missing` (e.g. after a reconciliation that migrates the legacy data and then the account has no row — rare but possible), the retry re-classifies and case C may apply. The mutation id is generated at creation time (case C), not at deferral time.

A retry while still deferred does not create a mutation id, does not send, and does not alter the draft.

---

## 8. Interaction with reconciliation

A guest adoption can target an account with a pending legacy marker. Order is defined:

1. Read the account: state is `legacy_change_pending` (or `legacy` / `legacy_unconfirmed`).
2. Adoption classification runs as normal.
3. Case E applies: defer. The guest draft is retained on the device.
4. The account's own legacy review flow (the review panel) is separate from adoption. Adoption does not race it and does not clear the marker.
5. When the account's legacy data is reconciled (stage 7), the read may become `ok` or `missing`. The next adoption retry re-classifies.
6. If the read becomes `missing` and the guest draft is authored, case C applies: creation at revision 1.
7. If the read becomes `ok` and the guest draft is authored, case D applies: adoption conflict.

Adoption never clears the legacy marker. Only a confirming commit (creation or reconciliation) clears it, and only when the written values supersede the legacy write.

---

## 9. Failure and recovery summary (adoption)

| Failure | Recovery |
|---|---|
| Read unavailable during adoption | defer, keep guest partition, retry |
| Read `legacy` / `legacy_change_pending` / `legacy_unconfirmed` | defer; guest draft retained; retry after reconciliation |
| Read `unsupported_schema` | defer; preserve local draft; show update-required |
| Commit lost after success (case C) | same mutation id; receipt returns the original; one revision |
| Adoption conflict while offline | panel available; resolution queued as a record; sent on reconnect |
| Panel open while another device commits | stale revision → panel refreshes, draft kept |
| Account switch during deferred adoption | abandon; guest draft retained under guest key |
| Account switch during adoption conflict | abandon; guest draft retained; record stays under guest key if created |
| Guest draft contains unknown IDs | preserved; block confirmation; do not accelerate creation |

---

## 10. The authored lifecycle in detail

### 10.1 What sets authored true

- allergy toggle (add or remove)
- diet change
- either confirmation action (confirm none, confirm selection)
- clearing all allergies to `[]` (still authored — the user made a deliberate choice)

### 10.2 What sets authored false

- a server read into a clean draft (origin = server)
- envelope normalisation (origin = none)
- applying a `committed` or `resolved` document that deep-equals the draft (origin = server) — the correction
- discarding the draft after an explicit user action (origin = none)

### 10.3 What leaves authored unchanged

- a server read when a queued record exists (baseline updates, authored unchanged)
- applying a `committed` or `resolved` document that differs from the draft (the user edited during flight)
- a conflict resolution that applies to the conflict's baseline while a newer draft exists
- restart, account switch (the draft travels with its authored state)

### 10.4 Timeline: two edits and one delayed acknowledgement

See B0.8.6 Remediation §3.4 for the full timeline. Summary:

- t0: server read → draft D0, authored=false, origin=server
- t1: user toggles peanut → D1, authored=true, origin=user, authoredAt=t1
- t2: send M1 (payload D1, expected R)
- t3: user edits diet to vegetarian → D2 (allergies still peanut, diet vegetarian), authored=true, origin=user, authoredAt=t3
- t4: server acks M1 → CD1 = D1 at R+1
- t5: apply CD1: CD1 != D2 → authored stays true; baseline to R+1; new mutation M2 enqueued with payload D2, expected R+1
- t6: server acks M2 → CD2 = D2 at R+2
- t7: apply CD2: CD2 == D2 → authored=false, origin=server, authoredAt=null; baseline to R+2; synced

If the acknowledgement at t4 had been delayed until after t6, the same logic applies: each acknowledgement is applied against the then-current draft, and the final one that matches clears authored.

### 10.5 Edge cases

| Situation | Effect on authored |
|---|---|
| Commit equals draft | authored = false, origin = server |
| Commit differs from draft (user edited during flight) | authored unchanged (true), origin unchanged (user) |
| `use_server` resolution returns the server document | applied like a commit: equals draft → authored false; differs → authored true, new record enqueued |
| `use_local` resolution returns a document the user submitted | same as commit semantics against the draft at resolution time |
| Conflict panel open; server advances; user edited | draft preserved as authored; resolution applies to conflict baseline; newer draft enqueued |
| Draft discarded by user | authored = false, origin = none |
| Restore from a queue record | record payload, not draft; draft lifecycle unchanged |
| Sign-out | draft frozen with its authored state |
| Sign-back-in; server read into a clean draft | authored = false only if the draft was not authored; if authored=true and a queued record exists, the read updates baseline but does not clear authored |

---

## 11. Failure cases (authored lifecycle)

| Failure | Effect | Recovery |
|---|---|---|
| Commit response lost; retry returns committed | applied as above when it arrives; if it equals the then-current draft, authored cleared | none |
| Two commits in flight (user edited twice); first differs from later draft | first applies (authored stays true); later applies against later draft | none |
| Crash after commit, before apply | on reload, record still `sending`/`queued`; retry returns stored response; applied as above | none |
| Draft equals server document but authored=true due to a bug | adoption conflict for identical content | corrected by rule 5; not auto-healed; the first corrected build clears it on the next matching commit |
| Modified client lies about authored | only the client's own data is affected; server cannot see authored | not a security boundary; harms only the client's own UI and draft lifecycle |

---

## 12. Acceptance criteria

### Adoption

- [ ] A guest draft is never used to create a row against a `legacy` / `legacy_change_pending` / `legacy_unconfirmed` account.
- [ ] Case E defers and retains the guest draft; it does not create and does not adopt.
- [ ] The guest draft is preserved across retries.
- [ ] Unknown IDs in the guest draft do not cause the account to be treated as `missing`.
- [ ] Account switching does not transfer the guest draft to another account.
- [ ] Re-sign-in to the same account re-evaluates deferral from a fresh read.
- [ ] The UI states the preference is kept on the device in all deferred states.
- [ ] Adoption never clears the legacy marker.

### Authored lifecycle

- [ ] A successful commit that equals the draft sets `authored = false`, `origin = "server"`, `authoredAt = null`.
- [ ] A successful commit that differs from the draft leaves `authored = true` and enqueues a new mutation for the remaining edit.
- [ ] `isEmptyDraft` becomes true after a commit that matches the draft.
- [ ] A resolution `use_server` is applied like a commit against the draft at resolution time.
- [ ] A server read does not clear `authored` when a queued record exists.
- [ ] Conflict resolution does not clear a newer local edit.
- [ ] `authored`, `origin`, and `authoredAt` survive restart and account switch.
- [ ] A draft discarded by the user is `authored = false`, `origin = "none"`.
- [ ] The deep-equality trigger is diet, allergies, review, schemaVersion, confirm.

---

## 13. Regression tests (spec, not executed)

### Adoption

| ID | Property | Environment |
|---|---|---|
| AR1 | Authored guest draft + account read `legacy_change_pending` → deferred, no creation | jsdom + fake storage |
| AR2 | Authored guest draft + account read `legacy_unconfirmed` → deferred | jsdom |
| AR3 | Authored guest draft + account read `legacy` → deferred | jsdom |
| AR4 | Authored guest draft + account read `missing` → case C, creation at revision 1 | jsdom + fake storage |
| AR5 | Deferred adoption retry while still `legacy` → same branch; draft preserved | jsdom |
| AR6 | Deferred adoption retry after read becomes `missing` → re-classify to case C | jsdom + fake storage |
| AR7 | Guest draft with unknown IDs + `legacy` account → deferred; unknowns preserved in draft | jsdom |
| AR8 | Sign-out during deferred adoption → abandoned; guest draft retained under guest key | jsdom + fake storage |
| AR9 | Sign-in to a different account → guest draft not transferred | jsdom + fake storage |
| AR10 | Re-sign-in to the same account → fresh read re-evaluates deferral | jsdom + fake storage |
| AR11 | Adoption never clears the legacy marker | throwaway Postgres (D) |

### Authored lifecycle

| ID | Property | Environment |
|---|---|---|
| LR1 | Commit equals draft → authored=false, origin=server | jsdom + fake storage |
| LR2 | Commit differs from draft → authored unchanged, new record enqueued | jsdom + fake storage |
| LR3 | Two edits, one delayed ack: first ack differs → authored stays true; second ack matches → authored=false | jsdom + fake storage |
| LR4 | `use_server` resolution equals draft → authored=false | jsdom + fake storage |
| LR5 | `use_server` resolution differs from draft → authored stays true, new record enqueued | jsdom + fake storage |
| LR6 | Server read while queued record exists → authored unchanged | jsdom |
| LR7 | Conflict panel open; server advances; user edited → draft preserved, new record enqueued | jsdom + fake storage |
| LR8 | Restart preserves authored, origin, authoredAt | jsdom + fake storage |
| LR9 | Account switch preserves authored in the frozen partition | jsdom + fake storage |
| LR10 | Discard draft → authored=false, origin=none | jsdom + fake storage |
| LR11 | `isEmptyDraft` true after matching commit | jsdom |
| LR12 | Identical draft/server after commit → no adoption conflict on later adoption | jsdom + fake storage |

---

## 14. Residual limitations

- Deep equality of diet, allergies, review, schemaVersion, confirm is the trigger. A weaker comparison would mis-clear or mis-retain authored. The acceptance criteria require deep equality of the documented fields.
- A modified client can lie about `authored`. That harms only the client's own UI and draft lifecycle; the server is unaffected.
- `authoredAt` is diagnostic only. If the implementation omits it, the rule still holds via `authored` and `origin`; `authoredAt` is not required for correctness.
- The deferred state is a UI/read decision, not a server mutation. There is no server idempotency concern at the deferral stage; the concern is that the UI does not create a row it should not.
