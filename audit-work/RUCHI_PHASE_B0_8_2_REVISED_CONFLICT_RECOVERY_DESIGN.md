# RUCHI — Phase B0.8.2 Revised Conflict and Recovery Design

## Conflict Kinds, Resolution, Legacy-Change Review and Generation-1 Promotion

Date: 2026-11-15<br>
Phase: B0.8.2<br>
Status: authoritative design, not implementation approval

Terms: `RUCHI_PHASE_B0_8_2_REVISED_ARCHITECTURE.md` §2. Schema: `RUCHI_PHASE_B0_8_2_REVISED_DATABASE_DESIGN.md`. Client contract: `RUCHI_PHASE_B0_8_2_REVISED_API_OUTBOX_DESIGN.md`.

---

## 1. What changed from B0.8

| Item | B0.8 | B0.8.2 | Finding |
|---|---|---|---|
| Conflict kinds | one | three, with different guard effects | F-01 |
| "Use account" | local adoption only | `use_server` resolution RPC that increments the revision and clears the guard | F-06 |
| Conflict payload | incomplete document | complete document | F-04 |
| Generation-1 users | no path | review banner + explicit confirmation | F-05 |
| Old-client allergy change | unnoticed | `legacy_change_pending` review flow | F-03 |
| Draft after resolution | implicit | preserved until the response is acknowledged | F-06 |

---

## 2. Model

Three independent concepts:

| Concept | Meaning |
|---|---|
| Server revision | authoritative, monotonic, server-assigned |
| Local base revision | the revision the draft was built on |
| Local draft | the user's uncommitted intent (last-writer-wins) |

A conflict exists when a commit's expected revision does not match the row, or when a clean read reveals a newer revision than a dirty draft's base.

No conflict is ever resolved by timestamp, union, intersection or silent replacement.

---

## 3. Conflict kinds and their guard effect

| Kind | Condition | Guard | Why |
|---|---|---|---|
| `stale_expected_revision` | row at `S`, expected `R`, `R >= 1`, `R != S` | **set** | the client held a real base and lost a race |
| `preference_exists` | expected `0`, row exists | **not set** | upgrade/migration event: an envelope without a sync block normalises to base 0 |
| `no_current_document` | expected `R >= 1`, no row | not applicable | nothing to guard; notifications already suppressed by the missing row |

The middle row is the important correction. Treating `expected 0 against an existing row` as a stale write would suppress notifications for the entire upgraded population in the release that ships the sync block.

A conflict never changes a preference value and never increments a revision.

---

## 4. Detection paths

1. **Commit response.** Authoritative and atomic. Covers stale devices, remote changes while open, two tabs, two devices.
2. **Read before write.** A dirty draft whose base is behind the read revision must not attempt a commit against the old base.
3. **Local baseline ahead.** Another tab advanced `meta.baselineRevision`; a dirty draft in this tab is stale. This is advisory — it improves the message, it does not replace the server CAS.
4. **Server guard.** A stale commit sets `conflict_blocked`; notifications suppress until a successful commit or resolution clears it.

---

## 5. Resolution operations (F-06)

### 5.1 `use_server`

```
resolve_food_preference_conflict(
  p_mutation_id := new UUID,
  p_expected_revision := conflict.server.revision,
  p_choice := 'use_server',
  p_diet := conflict.server.diet,        -- supplied for signature uniformity
  p_allergies := conflict.server.allergies,
  p_confirm := false
)
```

Server behaviour: re-commits the **current row's own** diet, allergies, status and generation as revision `R+1`; clears the guard; preserves the generation (a generation-2 row stays 2, so notifications resume without a phoney re-confirmation); records a `resolved` receipt with `resolution = 'use_server'`; returns the complete document.

The client discards its draft only after this response is acknowledged. A crash before the acknowledgement restores the conflict panel with both copies intact.

### 5.2 `use_local`

```
resolve_food_preference_conflict(
  p_mutation_id := new UUID,
  p_expected_revision := conflict.server.revision,
  p_choice := 'use_local',
  p_diet := draft.diet,
  p_allergies := draft.allergies,
  p_confirm := draft.confirm
)
```

Full validation as for a commit, including `confirmation_required`, allergen identifiers and the status/array invariant. Generation becomes `2` only with `p_confirm = true`. Clears the guard, increments the revision, returns the document.

### 5.3 Manual selection

The user edits the draft, then chooses `use_local`. There is no third server operation: manual merge is a draft edit followed by the same call.

### 5.4 Prohibited operations

| Operation | Why prohibited |
|---|---|
| Union | can add an allergen the user never confirmed |
| Intersection | can remove an allergen the user did select — the dangerous direction |
| Newest timestamp wins | timestamps are not authority |
| Server wins silently | discards a deliberate offline change |
| Device wins silently | overwrites a newer confirmed list |
| Clear the guard without a new revision | would make notifications eligible while the server still holds a document the user was told to resolve against |

### 5.5 Idempotency and staleness

- The resolution uses the same mutation ledger; replaying the same id and payload returns the identical `resolved` response.
- A resolution whose expected revision is already superseded returns `conflict` / `stale_expected_revision`, leaves the guard set, and never clears a newer guard.
- Another revision landing while the panel is open therefore produces another conflict, which is the required behaviour.

---

## 6. State machine

```mermaid
stateDiagram-v2
  [*] --> Clean
  Clean --> Dirty: local edit
  Dirty --> Sending: outbox send
  Sending --> Clean: committed
  Sending --> Conflict: stale_expected_revision
  Sending --> Clean: preference_exists (adopt)
  Sending --> Offline: network/5xx
  Offline --> Sending: retry
  Conflict --> Sending: resolve use_server / use_local
  Sending --> Clean: resolved
  Clean --> Review: legacy_change_pending / legacy_unconfirmed / needs_review
  Review --> Sending: explicit confirmation
  Review --> Clean: adopt (no confirmation of others' data)
  Clean --> Clean: remote ahead + clean adopt
  Clean --> Conflict: remote ahead + dirty draft
```

`Review` is a first-class state for this revision: a user can be clean (no unsaved edit) and still require review before notifications are eligible.

---

## 7. Legacy-change review and generation-1 promotion (F-03, F-05)

Both produce the same user-visible treatment: an explicit confirmation act, never a default.

### 7.1 Trigger

| Source | Read state | Panel |
|---|---|---|
| Backfilled confirmed row (generation 1) | `legacy_unconfirmed` | "We saved your allergy settings from before. Please confirm them." |
| Legacy simulator write newer than the revision | `legacy_change_pending` | "Your allergy settings were changed on an older version of RUCHI. Please review." |
| Row `needs_review` | `ok` with review `needs_review` | "Choose your allergies" |
| Row `unrecognized` | `ok` with review `unrecognized` | unknown entries listed, cannot confirm until removed |

### 7.2 Rules for the confirmation panel

1. **Never preselect `confirmed_none`.** The panel starts with no status chosen. Two explicit actions: "I have no food allergies" and "Save selected allergies".
2. Existing known allergies are shown pre-selected **as a draft**, visibly marked as unconfirmed.
3. Unknown identifiers are listed separately as unresolved. Confirmation is blocked while any remain; the user must remove or correct them.
4. Copy states that cross-contamination is not guaranteed to be covered by the filter.
5. The panel states what confirmation does: "This enables allergy-aware recommendations and notifications."
6. The confirmation sends `p_confirm = true` with `confirmed_none` or `confirmed_selection`, against the current `revision`. A concurrent change produces a conflict, not a silent overwrite.
7. For `legacy_change_pending`, the legacy values are offered as the starting draft, so a newly supplied allergy is **never silently dropped**; the user sees it and either keeps it or removes it deliberately.

### 7.3 What the server does on confirmation

- writes a new revision;
- sets `confirmation_generation = 2` and stamps `registry_version = current`;
- clears `conflict_blocked` and `profiles.food_preferences_legacy_written_at`;
- updates the legacy mirror to the confirmed values.

### 7.4 Removal criteria for the generation gate

The gate exists to protect the transition, not as a permanent property of a confirmed allergy:

1. stage 9 closes the legacy write path;
2. telemetry shows no `legacy_change_pending` suppressions for 30 days;
3. the legacy trigger remains installed as a backstop;
4. then `min_confirmation_generation` may be lowered to `1`.

A later migration may remove the column entirely; that is out of scope here and must be a separate reviewed change.

---

## 8. Required scenarios

Each scenario states initial state, event, expected database state, local state, UI, notification behaviour and recovery. No scenario here has been executed; these are design expectations.

### S1 — Two devices, stale base

- **Initial:** both at revision 8, `milk`, confirmed. Server at 8.
- **Event:** A removes `milk`, adds `peanut`, confirms, commits. B later commits against 8.
- **Database:** revision 9 from A. B's commit sets `conflict_blocked = true`, `conflict_blocked_at`, writes no values, stores a `conflict` receipt, returns `stale_expected_revision` with the full rev-9 document.
- **Local B:** draft preserved, `conflict = {server: rev9, draft}`, sync state `conflict`.
- **UI:** both columns, revisions, explicit choices; B never shows its draft as current.
- **Notification:** suppressed while the guard is set.
- **Recovery:** B resolves; guard clears on the new revision.

### S2 — Client expected no row, row exists (migration case)

- **Initial:** backfilled row at revision 1, generation 1. Client envelope without a sync block → baseline 0.
- **Event:** client commits `expected 0`.
- **Database:** `conflict` / `preference_exists`, `current` = rev 1, **guard unchanged (false)**.
- **Local:** adopt the server document, discard the empty-base draft, no conflict panel.
- **UI:** the generation-1 review panel (§7.1), not a conflict panel.
- **Notification:** suppressed because generation 1 < threshold, not because of a guard.
- **Recovery:** user confirms → revision 2, generation 2.

### S3 — Offline edit, restart, reconnect

- **Initial:** base 8, server at 9 (unknown to the device). Network drops.
- **Event:** user adds `sesame`, confirms offline; app restarts; network returns.
- **Local:** draft and outbox record persist (per-mutation store); `sending` reset to `queued` after the stale-send threshold; same mutation id retried.
- **Database:** commit with expected 8 → conflict, guard set.
- **UI:** "Saved on this device" → conflict panel on reconnect.
- **Notification:** suppressed from the moment the guard is set.
- **Recovery:** resolution.

### S4 — Server commits, response lost

- **Initial:** base 8. Client sends mutation M.
- **Event:** server commits revision 9; the response is lost.
- **Database:** revision 9, receipt for M.
- **Local:** record stays `queued`; retry with M.
- **Server on retry:** returns the stored `committed` response; no revision 10.
- **UI:** "waiting to sync" then "synced".
- **Notification:** revision 9 is eligible as soon as it commits, subject to guard and legacy marker.
- **Recovery:** automatic.

### S5 — Resolution while another device commits

- **Initial:** B in conflict against rev 9.
- **Event:** A commits rev 10 while B's panel is open. B chooses `use_server` against 9.
- **Database:** resolution rejected `stale_expected_revision`; guard remains set; rev 10 unchanged.
- **Local:** `conflict.server` refreshed to rev 10; draft unchanged.
- **UI:** account column updates, device column preserved, revision labels refresh.
- **Notification:** still suppressed.
- **Recovery:** repeat against 10.

### S6 — Use server after a conflict

- **Initial:** B in conflict against rev 9; server gen 2 confirmed, guard set.
- **Event:** B chooses `use_server` with a new mutation id and expected 9.
- **Database:** revision 10 with the same values, generation still 2, guard cleared, `resolved` receipt with `resolution = 'use_server'`.
- **Local:** draft discarded after acknowledgement; baseline 10; synced.
- **UI:** "Synced to your account."
- **Notification:** eligible again immediately (no re-confirmation needed).
- **Recovery:** none.

### S7 — Old client changes allergies while confirmed

- **Initial:** server rev 5, `milk`, confirmed, generation 2. An old client is signed in on another device.
- **Event:** old client adds `peanut` and saves (profile-only write).
- **Database:** preference row unchanged (rev 5); `profiles.extras.allergies` now includes `peanut`; `food_preferences_legacy_written_at = now()` via trigger.
- **Read:** `legacy_change_pending`, document rev 5.
- **UI (new client):** "Your allergy settings were changed on an older version of RUCHI. Review and confirm." `peanut` is offered in the draft.
- **Notification:** claim rejects with `legacy_change_pending`; counter incremented.
- **Recovery:** confirm → revision 6 includes `peanut`, generation 2, marker cleared.

### S8 — Legacy change, user chooses not to keep it

- **Initial:** as S7.
- **Event:** user reviews and deliberately removes `peanut`, then confirms.
- **Database:** revision 6 without `peanut`, generation 2, marker cleared.
- **Notification:** eligible again.
- **Note:** the removal is explicit and recorded as a user action, not a silent drop.

### S9 — Generation-1 user opens Profile

- **Initial:** backfilled row, generation 1, `confirmed_selection` with known IDs.
- **Event:** user opens Profile.
- **UI:** review panel; existing selection pre-selected as an unconfirmed draft; no "no allergies" preselected; cross-contamination disclaimer; unknown entries (if any) block confirmation.
- **Database:** unchanged until confirmation.
- **Notification:** suppressed (`legacy_unconfirmed`).
- **Recovery:** explicit confirmation.

### S10 — Conflict, then crash

- **Initial:** conflict persisted in the envelope, rev 9.
- **Event:** app crashes and restarts.
- **Local:** conflict restored; on load, read the current revision.
- **Branches:** equal to 9 → restore panel; newer → refresh server copy, keep draft; older (should not happen) → treat as malformed and suppress.
- **Recovery:** resolution.

### S11 — Two tabs, one pending mutation

- **Initial:** tab A has a queued record for mutation m1; tab B has a stale envelope snapshot.
- **Event:** tab B writes an unrelated store field.
- **Local:** B rewrites the envelope (draft/baseline only). A's record lives in the per-mutation store and is untouched.
- **Outcome:** no loss. If B also sends, the Web Lock serialises; if the lock is unavailable, the server CAS plus idempotency makes a duplicate send harmless.
- **Notification:** unaffected until a commit changes the revision.

### S12 — Unknown identifier received from the server

- **Initial:** row `unrecognized` with `sesame_oil`, generation 0.
- **Event:** client reads it.
- **UI:** unknown entries listed as unresolved; cooking blocked; confirmation blocked until removed.
- **Database:** unchanged.
- **Notification:** suppressed (`unrecognized`, and generation below threshold).
- **Recovery:** remove the unknown, confirm; or the registry adds the id.

---

## 9. Crash and corruption

| Situation | Behaviour |
|---|---|
| Envelope corrupt | preserve unreadable bytes, start clean, never infer confirmation, re-read server |
| Outbox record corrupt | discard that record; surface "a pending change could not be read"; draft retained |
| Conflict state missing after crash | re-derive from a dirty draft plus a newer server revision |
| Mutation receipt expired | CAS rejects a stale base; no duplicate revision |
| Server row malformed | read `unavailable`, notifications suppress, no automatic rewrite |
| Monotonic revision violated (server older than client) | treat as malformed, suppress, do not apply |

---

## 10. Recovery decision table

| State | Automatic | User action | Preserved |
|---|---|---|---|
| `offline` | retry with backoff | none | record + draft |
| `pending` | send in order | none | record |
| `syncing` | complete or time out | none | record |
| `conflict` (stale) | none | use server / use local | both copies |
| `conflict` (preference_exists) | adopt | none | server document |
| `legacy_unconfirmed` | none | confirm | raw values |
| `legacy_change_pending` | none | review + confirm | legacy values |
| `unrecognized` | none | remove/confirm ids | raw ids |
| `storage_unavailable` | none | accept memory-only or cancel | draft in memory |
| `mutation_reused` | none | support; preserve draft | draft |
| `unavailable` read | retry on focus | retry | draft |
| account switch | freeze old | sign back in | old partition + records |
| delete account | purge | none | none by request |

---

## 11. Acceptance criteria

- [ ] A stale commit never changes preference values.
- [ ] A stale commit sets the guard; `preference_exists` does not.
- [ ] Both conflict copies survive a crash.
- [ ] `use_server` clears the guard with a revision increment and preserves generation.
- [ ] `use_local` validates the full document and requires `p_confirm` for a confirmed status.
- [ ] A resolution against a superseded revision produces another conflict.
- [ ] No union/intersection exists anywhere in the code path.
- [ ] A generation-1 user can reach generation 2 in at most two taps after opening Profile.
- [ ] A legacy allergy change is offered for review and never silently dropped.
- [ ] A legacy allergy change suppresses notifications before any client opens.
- [ ] The conflict document has the complete key set.
- [ ] Drafts survive sign-out and restart.
- [ ] A→B never sends or applies A's record.

---

## 12. Open conflict decisions

| ID | Decision | Recommended |
|---|---|---|
| C1 | Conflict-copy retention | until resolved, plus 30 days |
| C2 | Whether one detected stale write blocks notifications indefinitely | yes, until commit or resolution |
| C3 | Whether repeated stale commits are rate-limited at the edge | yes, 10/hour/account |
| C4 | Whether the legacy review panel auto-opens on sign-in | no; banner with a badge |
