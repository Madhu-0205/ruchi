# RUCHI — Phase B0.8 Conflict and Recovery Design

## Multi-Device, Offline, Restart and Account-Transition Scenarios

Date: 2026-11-15<br>
Status: design only

---

## 1. Model

Three separate concepts:

| Concept | Meaning |
|---|---|
| **Server revision** | Monotonic authoritative version assigned by the RPC |
| **Local base revision** | The server revision the local draft was based on |
| **Local draft** | The user's uncommitted intended food preferences |

A conflict occurs when a commit is attempted with `expectedRevision != current revision`, or when a clean client reads a revision ahead of its base while holding a dirty draft.

A conflict is **never** resolved by timestamp, array union/intersection, or silent replacement.

---

## 2. Conflict detection paths

### Path 1 — commit response

```
client has baseRevision 8
server is at 9
commit(expected 8) → conflict { current: rev 9 }
```

This is authoritative and atomic. It covers stale devices, remote changes while open, two tabs and concurrent writes.

### Path 2 — read before write

```
client has dirty draft based on 8
refresh reads rev 9
```

The client must not commit against 8. It stores rev 9 as the conflict server copy.

### Path 3 — local storage ahead

```
tab A stored baseRevision 9
tab B in-memory baseRevision 8 and a dirty draft
```

Tab B sees the stored revision ahead and enters conflict locally. The server CAS remains the final check.

### Path 4 — server guard

A stale commit sets `conflict_blocked = true` on the server row. Notifications suppress until a later successful commit clears it. This is a server-visible guard; it does not change the revision.

---

## 3. Review/sync state machine

```mermaid
stateDiagram-v2
  [*] --> Clean
  Clean --> Dirty: local edit
  Dirty --> Sending: outbox send
  Sending --> Clean: committed
  Sending --> Conflict: 409
  Sending --> Offline: network/5xx
  Offline --> Sending: retry
  Conflict --> Clean: use account
  Conflict --> Sending: explicit replace
  Clean --> Conflict: remote ahead + dirty
  Clean --> Clean: remote ahead + clean adopt
```

`Clean` can still be `needs_review` or `unrecognized`; review state and sync state are separate.

---

## 4. Required scenarios

### Scenario 1 — Device A updates allergies online

**Before**

- A: base revision 8, `milk`, `confirmed_selection`.
- B: base revision 8, `milk`, `confirmed_selection`.
- Server: revision 8, `milk`, confirmed.

**Event**

A removes `milk`, adds `peanut`, explicitly confirms, and commits.

**Expected transition**

- A sends `expected_revision = 8`.
- Server accepts revision 9.
- A: server document rev 9, draft clean, `synced`.
- B is still at rev 8 until it refreshes or writes.

**Persisted result**

A stores rev 9, `peanut`, `confirmed_selection`, `confirmationGeneration = 2`, `conflictBlocked = false`.

**UI**

A shows “Synced to your account.” B still shows its rev 8 state; no claim that it is current.

**Notification eligibility**

Rev 9 is eligible if all other conditions hold. B's local state is not consulted.

**Recovery**

B refreshes on focus/sign-in; if clean, adopts rev 9. If B has a dirty draft, conflict.

---

### Scenario 2 — Device B remains open with stale revision

**Before**

- B: base revision 8, unchanged.
- Server: revision 9 from A.

**Event**

B edits budget (a non-food field) and then edits an allergy.

**Expected transition**

- The budget edit must not carry the food slice.
- The allergy edit creates a draft based on 8.
- On send, server rejects with rev 9.
- B stores both copies and enters `conflict`.

**Persisted result**

B: `serverDocument = rev 9`, `draft = local edit`, `baseRevision = 8`, `conflict = {server, draft}`.

**UI**

Conflict panel:

```
Account: peanut, confirmed 2h ago (revision 9)
This device: milk + peanut, confirmed just now (based on revision 8)
[Use account] [Review and replace]
```

**Notification eligibility**

Server rev 9 remains authoritative. Server notifications may send from rev 9. B's draft is not authority.

**Recovery**

B chooses account or explicitly replaces at expected revision 9.

---

### Scenario 3 — Device B edits allergies offline

**Before**

- B: base revision 8, online state.
- Server: revision 9 from A (unknown to B).
- Network drops.

**Event**

B removes `milk`, adds `sesame`, confirms offline.

**Expected transition**

- Local draft updates.
- `draftDirty = true`.
- `inFlight` is not created until a send is attempted; on offline attempt, a mutation id is stored and state becomes `offline`.
- No server change.
- Local browsing/cooking may use the explicit local confirmation, but UI says “Saved on this device — we’ll sync when you’re online.”

**Persisted result**

`draft = {diet, ['sesame'], confirmed_selection}`, `baseRevision = 8`, `inFlight` with id/payload, `nextRetryAt`.

**UI**

“Saved on this device — not synced.”

**Notification eligibility**

Unchanged server rev 9. B's offline draft cannot affect it.

**Recovery**

Reconnect and attempt commit.

---

### Scenario 4 — Device B reconnects

**Before**

B as in Scenario 3; server at rev 9.

**Event**

Network returns; outbox retries the stored mutation with expected 8.

**Expected transition**

- Server rejects stale base.
- B receives rev 9.
- B enters conflict; no automatic overwrite.
- `conflict_blocked` becomes true on the server until a successful commit clears it.

**Persisted result**

`serverDocument = rev 9`, `draft = sesame`, `conflict`, `inFlight = null`.

**UI**

Both copies, explicit choices.

**Notification eligibility**

Suppressed while `conflict_blocked = true`, even though rev 9 was previously eligible. This is a conservative response to a detected stale writer.

**Recovery**

User chooses. If “Use account,” no commit is needed; the server guard remains blocked until an explicit successful commit? **Decision required:** if “Use account” only adopts locally, the server guard would stay blocked. The resolution flow must either:
- call a `resolve_food_preference_conflict(p_expected_revision, p_use_account: true)` RPC that clears the guard without changing the document; or
- require the user to re-confirm the account values, producing a new revision that clears the guard.

Recommended: explicit “Use account values” calls a resolution RPC that clears `conflict_blocked` only if the expected revision matches the current revision. It does not change the document. This is an open API decision.

---

### Scenario 5 — Both devices edit simultaneously

**Before**

Both read revision 8.

**Event**

A confirms `peanut`; B confirms `sesame`; both send expected 8.

**Expected transition**

- One acquires the row lock first, commits rev 9.
- The other sees current 9, writes no preference, sets guard, receives conflict.
- The loser preserves its draft.

**Persisted result**

Server rev 9 = winner's document. Loser conflict copy. Guard true.

**UI**

Winner: synced. Loser: conflict.

**Notification eligibility**

Suppressed by guard until resolution.

**Recovery**

Loser chooses account or explicitly replaces at expected 9. If both users are the same person on two devices, this is an intentional conflict, not an error.

---

### Scenario 6 — Device restarts while a mutation is pending

**Before**

`inFlight = {id, expected 8, draft}`, request sent or about to send.

**Event**

App/device restarts.

**Expected transition**

- The owner partition is rehydrated with the same `inFlight`.
- Outbox retries the same mutation id/payload after a bounded delay.
- If the server committed before the crash, it returns the stored success.
- If it did not, it commits once.

**Persisted result**

No change until response; then clean or conflict.

**UI**

“Waiting to sync” / “Synced” / conflict.

**Notification eligibility**

If server committed, the new revision may be eligible (unless guard). If not, old revision remains.

**Recovery**

Automatic; no user action unless conflict.

---

### Scenario 7 — User signs out before synchronization completes

**Before**

A has `inFlight`, account A active.

**Event**

Sign-out.

**Expected transition**

- Cancel retry timer.
- Freeze A's partition including `inFlight`.
- Switch to unowned partition.
- Do not discard the mutation.
- In-flight response, if it arrives, is ignored for the active UI because account/owner changed.

**Persisted result**

A partition retains `inFlight`, draft and server revision.

**UI**

Guest kitchen. A's pending state is not shown as B's.

**Notification eligibility**

If the request committed before sign-out, server revision is authoritative and may be eligible. If not, old revision remains. No A draft is visible to B.

**Recovery**

Sign back into A; resume outbox.

---

### Scenario 8 — Server commits but the response is lost

**Before**

A sends mutation id M, expected 8.

**Event**

Server commits revision 9; network drops before the response.

**Expected transition**

- A sees a timeout, keeps `inFlight` M.
- Retry M.
- Server finds the mutation receipt and returns the original committed response.
- No revision 10 is created.

**Persisted result**

A applies rev 9; clean.

**UI**

Temporary “waiting to sync,” then “synced.”

**Notification eligibility**

Rev 9 is eligible as soon as committed, even before A receives the response, subject to guard and other checks.

**Recovery**

Idempotent retry.

---

### Scenario 9 — Server has an unknown allergy identifier

**Before**

A stores `sesame_oil`, which is not in the server registry.

**Event**

A confirms selection and commits.

**Expected transition**

- Server preserves `sesame_oil`.
- Server derives `unrecognized`.
- `confirmation_generation = 0`.
- Commit succeeds with `review = unrecognized`, or the server may return a validation warning in the document. It must not silently drop the ID.
- B reads `unrecognized`.

**Persisted result**

Revision advances, raw ID preserved, review unrecognized.

**UI**

“Some saved allergy entries aren’t recognised.” Remove or correct; confirmation remains blocked.

**Notification eligibility**

Suppressed.

**Recovery**

User removes the unknown ID or the registry adds it. Removing the last unknown requires explicit confirmation.

---

### Scenario 10 — A newer revision arrives while reviewing a conflict

**Before**

B conflict: server rev 9, draft based on 8.

**Event**

A commits rev 10 while B's conflict panel is open.

**Expected transition**

- B chooses “replace” and commits with expected 9.
- Server rejects with current 10.
- B refreshes `conflict.server` to rev 10, keeps the same draft, and shows the new account values.
- No silent retry, no discard.

**Persisted result**

`conflict.server = rev 10`, draft unchanged, base still 8/9 as recorded.

**UI**

Refresh the account column and the revision label; keep the device column.

**Notification eligibility**

Guard remains true, so notifications suppress until resolution.

**Recovery**

Repeat until the user's choice commits against the current revision.

---

## 5. Resolution rules

### 5.1 Use account values

- Adopt the current server document.
- Discard the local draft only after explicit confirmation.
- Clear the local conflict.
- Clear the server guard via a resolution RPC or a new confirmed commit.
- Do not copy the account document into the legacy profile if that would overwrite unrelated fields.

### 5.2 Review and replace

- Keep the local draft.
- Require explicit confirmation of the allergy list.
- Commit against `conflict.server.revision`.
- If another conflict arrives, refresh and repeat.
- Never auto-generate a second mutation id in a tight loop.

### 5.3 Manual merge

- User selects the intended identifiers.
- Explicitly confirms.
- Commits against the current revision.
- The system never unions or intersects on the user's behalf.

### 5.4 Why union/intersection are unsafe

| Operation | Problem |
|---|---|
| Union | Can add an allergen the user did not confirm; the confirmed list no longer reflects user intent |
| Intersection | Can remove an allergen the user selected; this is the dangerous direction |
| “Newest wins” | Timestamps are not authoritative |
| “Server wins” without review | Can silently discard a deliberate offline change |
| “Device wins” without revision | Can overwrite a newer confirmed preference |

---

## 6. Crash and corruption recovery

### Local envelope corrupt

- Existing storage preserves unreadable bytes under `ruchi.store.v2.unreadable.*`.
- Initialize a fresh owner partition with `FoodPreferenceSync` empty.
- Do **not** assume confirmation.
- Read server revision; if clean, adopt.
- If a pending mutation existed in the lost bytes, it cannot be recovered; surface “Some unsynced changes may have been lost on this device” and require review.

### Server row malformed

- Read returns `unavailable`/`unsupported_schema`.
- Notifications suppress.
- Client preserves local draft and shows recovery-needed.
- An admin can inspect the row; no automatic rewrite.

### Conflict persisted, app crashes

- `conflict` and draft are in the owner partition.
- On restart, read current server revision.
- If current equals saved `conflict.server.revision`, restore the panel.
- If current is newer, refresh the server copy, keep the draft.
- If current is older (should not happen with monotonic revisions), treat as malformed and suppress.

### Mutation receipt missing after expiry

- The client retries with an old expected revision.
- CAS rejects if the server has advanced.
- If the server is at the same revision and the original was never committed, the retry may commit. That is correct.
- If the original committed and the receipt expired, the revision would have advanced, so CAS rejects. No duplicate revision.

---

## 7. Notification interaction

- `conflict_blocked` is set on every stale commit rejection.
- Notifications require `conflict_blocked = false`.
- A successful commit clears it.
- A resolution RPC for “use account” must clear it explicitly; otherwise the account would stay notification-suppressed forever.
- A local conflict that has never attempted a commit is invisible to the server. The server continues to use its committed revision. This is an unavoidable limit of offline devices.
- A conflict attempt is a signal that a device is stale; blocking notifications is the conservative response.

---

## 8. Recovery decision table

| State | Automatic action | User action | Data preserved |
|---|---|---|---|
| `offline` | Retry with backoff | None | Draft + in-flight |
| `pending` | Send same mutation | None | Draft |
| `conflict` | None | Use account / replace / merge | Both copies |
| `mutation_reused` | None | Support/recovery; preserve draft | Draft |
| `unavailable` read | Retry on focus | Retry | Draft |
| `unsupported_schema` | Stop writes | Update app | Draft |
| `unrecognized` | None | Remove/confirm IDs | Raw IDs |
| `needs_review` | None | Confirm | Raw IDs |
| local corruption | Start clean | Review after server read | Unreadable backup |
| account switch | Freeze old | Sign back in | Old partition |
| delete account | Purge | None | None (by request) |

---

## 9. Acceptance criteria

- [ ] A stale commit never changes the preference row’s values.
- [ ] A stale commit sets the guard and suppresses notifications.
- [ ] A conflict preserves both documents across crash/restart.
- [ ] “Use account” clears the guard with a revision-checked resolution.
- [ ] “Replace” requires explicit confirmation and commits against the current revision.
- [ ] Another revision during resolution produces another conflict, not a silent retry.
- [ ] No automatic union/intersection exists.
- [ ] Offline drafts survive sign-out and restart.
- [ ] A→B never sends or applies A's mutation.
- [ ] Adoption conflicts if the server already has a revision.
- [ ] Unknown IDs survive and force `unrecognized`.
- [ ] Notifications suppress while guard is true.
- [ ] The UI never labels an uncommitted draft as synced.

---

## 10. Open decisions

1. Whether “Use account” needs a dedicated resolution RPC or a re-confirm commit.
2. How long conflict copies are retained.
3. Whether one detected stale write should block notifications indefinitely until commit/resolution (recommended: yes, fail closed).
4. Whether a stale attempt by a modified client should be rate-limited to avoid repeated guard churn.
5. Whether local `inFlight` resumes automatically on app launch or waits for the user to open Profile (recommended: automatic, bounded).
