# RUCHI — Phase B0.7 Threat and Failure Analysis

## Cross-Device Allergy Preference Consistency

Date: 2026-11-15<br>
Mode: analysis only — no implementation

---

## 1. Scope and trust boundaries

### In scope

- One user with multiple devices, tabs and sessions.
- Local owner partitions and guest-to-account adoption.
- The `profiles` row and its `extras` JSON.
- Scheduled and user-triggered notification pipelines.
- Offline edits, concurrent writes and stale clients.
- Legacy rows and unknown allergen identifiers.
- Account switching and sign-out.

### Out of scope

- Cross-user authorization attacks (RLS remains the boundary).
- Compromise of the Supabase service-role key.
- Push-provider compromise.
- Recipe or nutrition correctness.
- Authentication redesign.

### Assets

| Asset | Why it matters |
|---|---|
| Allergy identifiers | Wrong values can produce an unsafe personalized recommendation |
| Confirmation state | Distinguishes “no allergies” from “never reviewed” |
| Diet preference | Part of the same personalized food decision |
| Revision / sync metadata | Proves which document is authoritative |
| Owner partition | Prevents account data crossing identities |
| Notification eligibility | Prevents sending during ambiguity |
| Conflict copies | Allows safe recovery without data loss |

### Trust assumptions

- The browser and localStorage are controlled by the user and can be stale, corrupted or modified.
- A client-supplied timestamp, device id or revision is not authoritative.
- The authenticated `auth.uid()` is the only identity the server trusts.
- The notification cron runs with service role but must apply the same eligibility rules.
- A user can only harm their own data through a modified client; they must not be able to affect another user.

---

## 2. Current failure summary

| # | Failure | Current behavior | Severity |
|---|---|---|---|
| F1 | Stale device overwrites newer confirmation | Unconditional profile upsert | Critical |
| F2 | Concurrent writes on two devices | Last write wins; no conflict | Critical |
| F3 | Client clock skew | `profiles.updated_at` is client-set | High |
| F4 | Offline edit lost on reload | Debounced write, no durable outbox | High |
| F5 | Offline edit conflicts with remote change | No detection until a later sign-in | High |
| F6 | Remote change while app stays open | No refetch; next edit can overwrite | Critical |
| F7 | Markerless legacy profile | Notifications suppress (B0.6) | Safe |
| F8 | Server marker ignored by profile load | Fresh device always `needs_review` while notifications may send | High |
| F9 | Two tabs, same partition | Envelope revision detects some stale writes, not same-partition lost updates | Medium |
| F10 | A→B switch with pending write | Captured account id guard prevents most sends | Low |
| F11 | Guest adoption into existing account | Adoption requires empty destination; race still possible | Medium |
| F12 | Unknown allergen ID | Notifications suppress; profile UI shows unrecognized | Safe |
| F13 | Notification combines diet and allergies | Read from two sources, no shared revision | High |
| F14 | Read failure | Suppresses notifications | Safe |
| F15 | Duplicate retry | No mutation id; duplicate profile writes are idempotent by row but not auditable | Medium |
| F16 | Conflict resolution is implicit | Any allergy edit clears the conflict marker | High |
| F17 | Local confirmation vs server confirmation | Fresh device forces review even when server is confirmed | High |
| F18 | Storage corruption | Envelope recovery preserves bytes; preference revision absent | Medium |

---

## 3. Detailed threats and scenarios

### T1 — Stale device silently overwrites a newer confirmed preference

**Scenario**

1. Device A confirms `peanut`, revision 12, notifications eligible.
2. Device B was last online at revision 9, holding `milk` and `confirmed_selection`.
3. B edits the budget. Its debounced profile push sends the **whole captured prefs object**, including the stale `milk` array and marker.
4. The server performs an unconditional upsert.
5. Revision becomes 13 with `milk`; A's `peanut` confirmation is gone. Notifications now use `milk`.

**Current result:** Silent overwrite. The user is not told.

**Target mitigation:**

- B's write carries `expected_revision = 9`.
- The server sees current revision 12 and rejects with `409` plus the current document.
- B preserves its draft and shows a conflict.
- No revision advances until B's user chooses.
- A's revision 12 remains notification-authoritative.
- Non-allergy edits (budget, display name) never carry the food slice in their request.

**Residual:** A modified client can lie about its expected revision, but the server still assigns and checks the revision. It cannot forge acceptance.

---

### T2 — Concurrent writes at the same revision

**Scenario**

A and B both read revision 12. A confirms `peanut`; B confirms `milk` at the same time.

**Current result:** Both upserts succeed in some order. The later network arrival wins, independent of user intent.

**Target mitigation:**

- Both submit `expected_revision = 12`.
- The row lock serializes them. One receives revision 13; the other receives a conflict showing revision 13.
- The loser's draft is preserved locally.

**Acceptance test:** exactly one acceptance, one conflict, never two revisions from the same base.

---

### T3 — Clock skew or forged timestamp

**Scenario**

A device with a clock two days fast writes `updated_at` in the future.

**Current result:** Any timestamp-based merge would treat it as newest. The schema itself does not order by it today, so the current path is “last arrival wins,” not “newest timestamp wins.”

**Target mitigation:**

- Server revision is the only ordering authority.
- `committed_at` is server-generated and displayed only.
- Client clock values may be stored as diagnostics but never compared.

---

### T4 — Offline edit then remote confirmation

**Scenario**

1. B goes offline at revision 9 with `milk`.
2. B changes to `milk + peanut` and confirms offline.
3. A, online, confirms `sesame` and reaches revision 13.
4. B reconnects.

**Current result:** B's eventual full push may overwrite revision 13. If B never returns, the edit is lost on reload because no durable outbox exists.

**Target mitigation:**

- B's local draft and outbox survive restart and sign-out.
- On reconnect, B commits with `expected_revision = 9`.
- Server rejects; B shows revision 13 and the local draft.
- B's user either adopts revision 13 or explicitly replaces it with a new revision.

**Residual:** While B is offline, the server can still send notifications for revision 13. The server cannot know about an uncommitted draft on an offline device. This is unavoidable without connectivity and is documented as a boundary, not silently “solved.”

---

### T5 — Remote change while a device remains signed in

**Scenario**

A remains open for days. B changes allergies. A edits a non-allergy preference and pushes.

**Current result:** A never refetches, so its captured prefs include the old allergy array. The push can overwrite B's newer values.

**Target mitigation:**

- Every commit is conditional on the revision A last read.
- A's stale base is rejected; A refetches and shows either a clean server state (if A had no local allergy edit) or a conflict.
- Periodic/focus refresh keeps the local revision reasonably current, but correctness does not depend on refresh timing.

---

### T6 — Confirmation marker is valid but not authoritative

**Scenario**

Server extras contain `{ allergies: ["milk"], allergyStatus: "confirmed_selection" }`, written by a stale or old client.

**Current result:** B0.6 notification eligibility accepts it. There is no way to know it is stale.

**Target mitigation:**

- Notification eligibility requires a committed revision row, not a marker in an unversioned JSON blob.
- A legacy/marker-only row is `needs_review` for notifications.
- A stale revision cannot overwrite the newer row.

---

### T7 — Fresh device shows review while notifications are active

**Scenario**

The account has a valid server confirmation. A new device signs in.

**Current result:** `serverPrefsForReview` forces `needs_review`; cooking and personalized recommendations are blocked locally. Notifications may still send because the server marker is valid. The device and server disagree by design.

**Target mitigation:**

- A clean device adopts the authoritative committed revision, including its confirmed review state.
- The UI may say “Confirmed on another device.”
- Local review is required only when the committed state is `needs_review`/`unrecognized`, or when the device has a dirty draft.

---

### T8 — Conflict resolution is implicit

**Scenario**

The device has a detected conflict. The user taps an allergy chip. `setPrefs({ allergies: next, allergyStatus: "confirmed_selection" })` clears `serverAllergyStatus`, so the next debounce pushes the device values.

**Current result:** A single chip tap can resolve a conflict and overwrite the account, without an explicit “use this device” decision.

**Target mitigation:**

- A conflict is a separate state, not a flag cleared by any edit.
- Allergy edits update the local draft.
- Leaving the conflict state requires an explicit choice:
  - adopt server; or
  - review and replace with the draft.
- The server commit still uses the current revision, so the choice is explicit and ordered.

---

### T9 — Account switch with a pending write

**Scenario**

A edits preferences; within 1.2 s B signs in.

**Current result:** `cancelPendingProfilePush` runs on sign-out and the timer re-checks the captured account id. The write is generally prevented.

**Risk:** A direct A→B transition without the sign-out path could leave the timer alive. The account-id check is the backstop; the payload is the captured one.

**Target mitigation:**

- Cancel pending work on every owner transition, not only sign-out.
- The outbox is owner-scoped and revalidates `account.id === mutation.accountId` immediately before the RPC.
- A conflict or error from A's mutation must never be applied to B's UI.

**Acceptance test:** A→B with a pending dirty draft produces zero RPC calls for A while B is active.

---

### T10 — Guest-to-account adoption race

**Scenario**

Guest confirms allergies on device D. D signs into a newly created account. The account already received a revision from another device between creation and adoption.

**Current result:** Adoption requires an empty local destination; it does not know about the server. A later profile push could overwrite the other device.

**Target mitigation:**

- Adoption starts at `serverRevision = 0` with a local draft.
- The first commit expects 0.
- If the server already has revision > 0, the commit conflicts and both documents are shown.
- No implicit merge.

---

### T11 — Two tabs on the same device

**Scenario**

Tab A and Tab B both edit prefs.

**Current result:** The local envelope revision detects a stored envelope going backwards, but a normal newer envelope write from Tab B still replaces the active partition from Tab B's stale in-memory snapshot. The “stale revision” check does not compare the same partition's content.

**Target mitigation:**

- Preference edits use the same server CAS when online.
- Locally, the owner partition gains `prefsSync.baseRevision` and `localSequence`; a tab whose base is behind the current stored revision becomes a conflict rather than overwriting.
- BroadcastChannel or `storage` events may refresh the UI, but correctness comes from CAS, not event timing.

---

### T12 — Unknown allergen identifiers

**Scenario**

A newer client stores `sesame_oil`; the server registry does not know it.

**Current result:** B0.6 preserves the ID, marks the selection `unrecognized`, and suppresses notifications.

**Target mitigation:**

- Same behavior, enforced server-side.
- `requested_review = confirmed_selection` becomes stored `unrecognized`.
- The ID is never dropped, coerced or silently mapped to a known allergen.
- The client must remove it or update the registry.

---

### T13 — Legacy profile

**Scenario**

A pre-B0.6 row has `extras: { allergies: [] }` with no marker.

**Current result:** Notification read returns `needs_review`; profile load treats it as `ready` if the array is canonical, because `fetchProfile` does not read the marker.

**Risk:** The two subsystems disagree about whether review exists.

**Target mitigation:**

- One authoritative review state, computed by the server.
- Migration maps missing/mismatched markers to `needs_review` revision 1.
- Profile load and notifications read the same committed document.

---

### T14 — Diet and allergy split across sources

**Scenario**

Diet is updated to `non-vegetarian`; allergies remain at an older confirmed value.

**Current result:** Notifications read `diet_preference` and `extras` separately. There is no revision coupling.

**Target mitigation:**

- The versioned document contains both.
- A commit writes them atomically with one revision.
- Notification eligibility reads the same row.

**Residual:** Other preferences (budget, cuisines) can remain outside the versioned food slice if they never influence safety.

---

### T15 — DB or network failure during read

**Scenario**

The notification worker cannot read the preference row.

**Current result:** `unavailable` → no candidates → no delivery.

**Target mitigation:** unchanged; suppression remains the only fallback.

**Acceptance test:** 500/network rejection/timeout/malformed JSON all produce zero deliveries.

---

### T16 — DB or network failure during write

**Scenario**

The client commits; the request times out after the server may have committed.

**Current result:** `syncError`; a later push may duplicate the write.

**Target mitigation:**

- Mutation id is unique per attempt.
- A retry with the same id returns the stored receipt.
- If the receipt is missing and the commit succeeded, the next read discovers the newer revision; the client reconciles rather than blindly re-sending.
- Never fall back to an unconditional write.

---

### T17 — Crash during conflict

**Scenario**

The app crashes after detecting a conflict and before the user chooses.

**Current result:** Conflict state is in-memory only; a restart loses it. The local partition has `needs_review`, but the server copy may not be shown.

**Target mitigation:**

- Persist `conflict.server` and `conflict.localDraft` in the owner partition.
- On restart, re-fetch the current server revision. If it still differs from the saved server revision, refresh the copy; if it matches, restore the conflict view.
- Never discard the draft on crash.

---

### T18 — Account deletion or sign-out with dirty data

**Scenario**

A user signs out with an unsynced confirmed draft, then deletes the account.

**Current result:** Sign-out freezes the partition; deletion removes that owner's partition.

**Target mitigation:**

- The same deletion path purges the outbox and sync metadata.
- No retry may fire after account deletion.
- A different account never inherits the draft.

---

### T19 — Modified client forges confirmation/revision

**Scenario**

A user modifies their own client to send `confirmed_none` with `peanut`, or a revision of 999.

**Current result:** No server validation; the client controls `extras` and timestamp.

**Target mitigation:**

- The server validates review/array shape.
- The server assigns the revision.
- Unknown IDs become `unrecognized`.
- Direct writes are revoked; the RPC is the only path.
- The user can still lie about their own allergies if they deliberately choose a false confirmation. That is a self-harm/consent boundary, not a cross-user security failure. The server can enforce shape, not truthfulness.

---

### T20 — Notification during an unresolved local conflict

**Scenario**

Device B has a conflict; server revision 13 remains confirmed and eligible.

**Current result:** Notifications may send based on revision 13 while B shows a conflict.

**Target mitigation decision:**

- The server's committed revision is authoritative and B's draft is explicitly uncommitted. Sending based on the committed revision is allowed.
- B's UI must not claim the draft is active.
- If the product wants zero notifications while any device has an unresolved conflict, the client must be online to mark it; that is a stronger, separate requirement and cannot cover offline devices.

---

### T21 — Registry drift between client and server

**Scenario**

The client ships a new allergen ID before the server registry is updated.

**Current result:** Client can store it; notification pipeline sees `unrecognized` and suppresses.

**Target mitigation:** same, with an explicit server registry version. A mismatch suppresses rather than guesses.

---

### T22 — Rollback to a pre-revision client

**Scenario**

After rollout, a user opens an old build that writes only legacy columns.

**Current result:** Old client can overwrite `extras` and erase sync metadata.

**Target mitigation:**

- Old clients do not write `profile_food_preferences`.
- Notifications read only the revisioned row and ignore legacy columns once it exists.
- The old client's write cannot change the authoritative revision.
- If the old client is the only active one, its changes are not reflected in notifications until a new client commits. That is fail-closed, not unsafe.

---

## 4. Attack/failure matrix

| Threat | Current | Target | Detection | Residual |
|---|---|---|---|---|
| Stale overwrite | Silent | CAS reject | 409 + audit count | None for accepted writes |
| Concurrent write | Last wins | One wins, one conflict | Revision conflict metric | None |
| Clock skew | Irrelevant today, dangerous if used | Revisions only | Timestamp never compared | None |
| Offline loss | Possible | Durable outbox | Queue depth/retry age | No notification before sync |
| Offline unseen change | Possible send | Server sends committed state | UI copy | Uncommitted draft invisible to server |
| Remote change while open | Silent overwrite | CAS reject | 409 | None |
| Two tabs | Local lost update | Local base check + CAS | Sync-state metric | Browser storage races |
| A→B leak | Guarded | Owner-scoped outbox | Account assertion | Bug in transition |
| Guest adoption race | Possible overwrite | Expected 0 → conflict | 409 | None |
| Unknown IDs | Suppress | Server-derived unrecognized | Review state | Registry update needed |
| Legacy | Suppress (notifications), review (UI) | One state | Migration report | Old clients not updated |
| Read failure | Suppress | Suppress | Pipeline outcome | None |
| Replay | Duplicate attempt | Mutation receipt | Receipt hit count | None |
| Conflict crash | Lost conflict UI | Persisted copies | Recovery metric | Storage failure |
| Modified client | Can assert | Server validates shape/revision | Validation failures | User can lie about own allergies |
| Account deletion | Partition removed | Outbox purged | Deletion receipt | Local backup bytes |

---

## 5. Safe recovery rules

1. **Never delete the losing side automatically.**
2. **Never merge allergen lists without an explicit user confirmation.**
3. **A corrupt local envelope is preserved as unreadable bytes; the sync layer starts clean and asks for review.**
4. **A corrupt server preference row suppresses notifications and is surfaced as recovery-needed.**
5. **A missing server row is revision 0, not “no allergies.”**
6. **A conflict detected after a crash is reconstructed from the persisted server snapshot and draft.**
7. **A rollback keeps the revisioned row; old clients cannot advance it.**
8. **Account deletion purges the owner's outbox and conflict copies with the partition.**

---

## 6. Test plan implied by this analysis

| Area | Required tests |
|---|---|
| CAS | two writers, same base; stale base; concurrent duplicate mutation id |
| Offline | edit → restart → reconnect; sign-out → sign-in; A draft under B |
| Conflict | both copies preserved; use account; replace with explicit confirm; crash/restart |
| Legacy | no marker; mismatched marker; unknown IDs; invalid diet |
| Notification | missing row, malformed, read failure, unknown IDs, stale revision, conflict |
| Account | A→B; guest→created; guest→linked; delete with dirty draft |
| Tabs | base behind stored revision; simultaneous local edits |
| Client forge | revision ignored; invalid review/array rejected; unknown IDs preserved |
| Rollout | old client writes after new revision; notification ignores legacy columns |

---

## 7. Residual risks after the recommended design

1. **Offline drafts are invisible to the server.** A notification can reflect the last committed state while an offline device holds a different draft. The only mitigations are connectivity, low notification frequency and clear “not synced” UI.
2. **A user can intentionally confirm false allergy information.** The server can enforce shape and provenance, not truth.
3. **Browser storage can still be deleted or modified.** The server remains authoritative, so recovery is possible after sign-in; unsynced drafts can be lost with the device.
4. **Registry drift requires coordination.** A new allergen ID is not trusted until the server knows it.
5. **Push delivery is outside RUCHI.** Eligibility can be correct while the push provider fails; that is a delivery failure, not a safety failure.
6. **No design can guarantee notification freshness without a server read.** The cron already fails closed on read errors.

These residual risks are acceptable because each fails in the direction of fewer notifications, not more.

---

## 8. Conclusion

The current B0.6 marker prevents the simplest “missing confirmation” mistake, but it does not prevent a stale confirmed snapshot from replacing a newer one. The recommended revision-and-CAS architecture closes the stale-write and concurrent-write paths, makes offline behavior explicit, and gives notifications one authoritative row to read. Conservative suppression remains the correct fallback whenever that row is absent or ambiguous.

No source, database, migration, authentication or dependency change was made in this phase.
