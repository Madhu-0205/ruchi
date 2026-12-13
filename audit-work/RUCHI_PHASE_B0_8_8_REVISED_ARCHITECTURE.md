# RUCHI — Phase B0.8.8 Revised Architecture

## The Consolidated, Corrected Architecture for Revision-Controlled Food Preferences

Date: 2026-11-19<br>
Phase: B0.8.8 — specification only<br>
Status: normative for architecture. Supersedes the corresponding sections of B0.8.2–B0.8.6 where this document says so. Does **not** supersede their historical record.<br>
Companions: `RUCHI_PHASE_B0_8_8_REMEDIATION_REPORT.md` (audit trail), `…REVISED_DATABASE_DESIGN.md`, `…REVISED_API_OUTBOX_DESIGN.md`, `…REVISED_SECURITY_NOTIFICATION_DESIGN.md`, `…REVISED_TEST_MATRIX.md`, `…CLOSURE_REPORT.md`

---

## 1. Purpose and standing

This document reconstructs the complete preference architecture after the B0.8.7 findings, so that B0.9 has one coherent statement of what it is building rather than a correction layered over six prior documents.

**Standing rules.**

1. Where this document and a B0.8.2–B0.8.6 document disagree, this document is normative and the older statement is superseded *for forward implementation* while remaining valid as history.
2. Every normative claim below is either mechanically checkable against `…REVISED_DATABASE_DESIGN.md` or is explicitly marked as a product or operational decision.
3. No component may invent a second source of truth. §3 states the only source of truth for each fact.
4. Nothing in this document is evidence that anything works. No code exists, no SQL was executed.

## 2. Preference authority

### 2.1 The single source of truth

| Fact | Sole authority | Never authoritative |
|---|---|---|
| The user's diet, allergies, review status | `public.user_food_preferences` row for `auth.uid()` | Drafts, IndexedDB records, `profiles.extras`, display documents |
| The revision a write is based on | `user_food_preferences.revision` | Client `baselineRevision` (a cached copy only) |
| Whether a mutation was applied | `food_preference_mutations` receipt keyed `(user_id, mutation_id)` | Client outbox `status` |
| Whether a legacy write is unreviewed | `profiles.food_preferences_legacy_written_at` | Any client flag |
| Which legacy value a revision was validated against | `user_food_preferences.legacy_marker_ack` | Client draft provenance |
| Notification eligibility | The claim statement's own predicate (`…REVISED_SECURITY_NOTIFICATION_DESIGN.md` §3) | Any earlier read, any cached value |

### 2.2 Authoritative document shape

```ts
interface FoodPreferenceDocument {
  userId: string;
  revision: number;                 // >= 1
  schemaVersion: 1;
  hashVersion: 2;                   // NEW in B0.8.8
  diet: "vegetarian" | "eggetarian" | "non-vegetarian" | null;
  allergies: string[];              // registry ids, no duplicates, server order
  review: "needs_review" | "confirmed_none" | "confirmed_selection" | "unrecognized";
  confirmationGeneration: 0 | 2;
  registryVersion: number;
  contentHash: string;              // 64 lower-case hex, computed per §6 of the API document
  lastMutationId: string;           // uuid
  legacyMarkerAck: string | null;   // NEW: marker value this revision was validated against
  legacyRemoved: string[];          // NEW: legacy ids explicitly removed by the user
  createdAt: string;
  updatedAt: string;
  conflictBlocked: boolean;
  conflictBlockedAt: string | null;
}
```

`hashVersion` is added because RF-03/RF-10 force a canonical-encoding change. A digest is only comparable to another digest produced under the same `hashVersion`; the client's drift detector must compare `(hashVersion, contentHash)` as a pair.

### 2.3 Which operations clear the legacy marker (RF-05)

Exhaustive. No other operation clears it.

| Operation | Clears? | Precondition |
|---|---|---|
| `commit_food_preferences` (create or update) | **Yes** | The preservation predicate in `…REVISED_DATABASE_DESIGN.md` §3.3 passes; the mirror `UPDATE` matches the marker CAS; the trigger's ack-row check passes |
| `resolve_food_preference_conflict` (`use_local` or `use_server`) | **Yes** | Same three conditions; a resolution is a commit |
| Adoption (`ADOPTION` §3 flow, guest → created account) | **No** | Adoption creates local state and a first commit; the *commit* clears, not adoption |
| A read | **No** | Never writes |
| A legacy write by an old client | **No** | The trigger *sets* it |
| An audited corrective migration with a reviewed record | **Yes** | Out-of-band, requires its own review; must insert the ack row |
| Anything in the client | **No** | Not granted; not reachable |

The B0.8.6 sentence "reconciliation is the only operation that clears the legacy marker" is withdrawn. Reconciliation is one of two *application-level* paths (the other being an ordinary validated commit, including a creation); both are instances of the same preservation gate, and neither is privileged.

### 2.4 Revision and conflict invariants

| ID | Invariant |
|---|---|
| I1 | Exactly one authoritative document per user; it is the server row. |
| I2 | The `profiles` mirror is never the source of truth once a row exists. |
| I3 | The legacy marker clears only in a transaction that (a) wrote a new authoritative revision, (b) recorded `legacy_marker_ack` equal to that marker, and (c) accounted for every legacy allergen id. |
| I4 | While the marker is non-null, the account is ineligible for preference-based claiming. |
| I5 | Every write is revision-guarded; a stale write produces a conflict and never overwrites. |
| I6 | A replayed mutation is never applied twice: `(user_id, mutation_id)` is the idempotency key. |
| I7 | The outbox never loses a user edit across crash, reload, multi-tab use or account switch. |
| I8 | Adoption is idempotent and converges to the same state from any tab, device or retry. |
| I9 | `authored` reflects unsaved user intent; `authoredAt` is a diagnostic, never a live claim. |
| I10 | `contentHash` is a deterministic function of the semantic tuple under a stated `hashVersion`. |
| I11 | Every safety invariant is enforced by the server; client conformance is never load-bearing. |
| I12 | The conflict response is complete for every reachable divergence. |
| I13 | Every test row is satisfiable, and each negative control fails when removed. |
| I14 | Package documents agree on identifiers, counts and normative statements. |
| I15 | **NEW** — A legacy allergen cannot be discarded without an explicit, recorded user acknowledgement of that specific id. |
| I16 | **NEW** — No unknown allergen id can reach notification claiming, whether inherited from legacy data or supplied by a client. |

## 3. Adoption

### 3.1 Account states

| State | Definition | Adoption permitted? |
|---|---|---|
| `missing` | No row, no marker, no food in `profiles.extras` | **Yes** |
| `legacy` | Marker non-null, or food values present in `profiles` without a row | **No — defer** |
| `present` | Row exists | **No adoption; conflict flow instead** |
| `unreadable` | Read failed or malformed | **No — defer, then retry** |
| `unknown` | Any state the client cannot classify | **No — treat as `unreadable`** |

### 3.2 Rules

1. Creation from a guest draft requires `missing`. `legacy` always defers (B0.8.6 §3.3, unchanged and correct).
2. Deferral retains the guest draft on the device, marked unconfirmed, and surfaces it (§4.6).
3. Unknown allergen ids in a guest draft are preserved verbatim. They do not accelerate creation and they force `review = unrecognized`, generation 0 on commit.
4. A guest draft is never transferred to a different account. Signing into an account that already has a document discards nothing locally and adopts nothing remotely.
5. Adoption copies the draft verbatim, including `authored`, `origin` and `authoredAt`.
6. Adoption is idempotent: running it twice, from two tabs, converges, because the final state is a function of the server revision.

### 3.3 Adoption conflict

A guest draft and an existing document both containing user intent is a conflict, resolved explicitly by the user: keep account, keep device, or merge by hand. No automatic loser. `…REVISED_API_OUTBOX_DESIGN.md` §3.4 defines the payloads.

## 4. Outbox, degradation and guest-draft surfacing

### 4.1 Model

Durability rests on IndexedDB alone; there is no localStorage outbox and no silent memory-only downgrade. Each record carries a `mutationId` generated once, a `seq`, and the payload it will send. Full specification: `…REVISED_API_OUTBOX_DESIGN.md` §4.

### 4.2 The corrected guarantee (RF-02)

> An acknowledged record **can** be resurrected locally by a stale tab, because IndexedDB provides no conditional write. Two independent mechanisms make that harmless: a monotone `meta.highestAckedSeq` lets the resurrected record be discarded without a network call, and — if that fails — the server deduplicates on `(user_id, mutation_id)` and returns the recorded outcome. **No absolute claim is made about IndexedDB.**

### 4.3 Crash safety

The ack, the baseline advance and the creation of any follow-on record are a single `readwrite` transaction (RF-11). A `sending` record left by a crash is reset to `queued` after 60 s and retried with the same `mutationId`; if the server had committed, the retry returns the receipt.

### 4.4 Degraded mode

`storage_unavailable` is an explicit state with an explicit user choice. A preference edit is never silently downgraded, and "saved" is never reported when no record was written.

### 4.5 Account switching

Records are keyed by `ownerKey`; a record is never sent under another account, and the commit RPC derives identity from `auth.uid()`, never from a parameter. A cross-account replay is structurally impossible even if a record leaked.

### 4.6 Guest-draft surfacing (F-17 / RF-09)

F-17 is addressed here on its own terms, not by citation.

| Sign-in case | Draft exists? | Required surfacing |
|---|---|---|
| Guest → created account, adoption succeeds | Yes | The adopted values appear in the preference screen. If the guest draft differed from the account's defaults, one banner: "Your device-only preferences were applied to this account." |
| Guest → existing linked account, no adoption | Yes | Banner, not a modal: "Your device-only preferences were not applied to this account." Actions: *Keep on this device* / *Discard*. The draft stays in the unowned partition either way. |
| Guest → account in `legacy` state, adoption deferred | Yes | Banner: "You have device-only preferences. This account has older preference data that needs review first." Action: *Review account preferences*. The draft is retained. |
| Guest → account, no draft | No | Nothing surfaced. |
| Re-sign-in with a retained draft after a previous deferral | Yes | The banner from the original case reappears until the user acts. |

**Acceptance:** no path retains a guest draft after sign-in without a visible affordance naming it and letting the user act. Test `AD-09`.

## 5. Conflict recovery

### 5.1 Triggers

| Trigger | Detection | Response outcome |
|---|---|---|
| Stale base revision | `expectedRevision != current` | `conflict` / `stale_expected_revision`, guard set |
| Document already exists at creation | expected `0`, row at `R` | `conflict` / `preference_exists` (guard **not** set) |
| Creation against a missing row with `expectedRevision >= 1` | no row | `conflict` / `no_current_document` |
| Legacy preservation unsatisfied | legacy ids unaccounted | `conflict` / `legacy_preservation_required` (guard **not** set; the marker suppresses) |
| Mutation id reused with different payload | fingerprint mismatch | `mutation_reused` |

### 5.2 The server always wins the arbitration, the user always wins the content

A conflict never deletes a local draft. The response carries the complete authoritative document plus the reason, so the client can render keep-account / keep-device / merge without a second read. Resolution is a normal revision-guarded commit (`…REVISED_DATABASE_DESIGN.md` §6).

### 5.3 Repeated resolution

Resolving a conflict that has already been superseded produces another conflict and never clears a newer guard. Retrying a resolution replays its receipt.

### 5.4 Legacy reconciliation

`reconcile_legacy_food_preferences` is optional sugar over the same gate: it requires `expected_revision >= 1`, takes the reviewed marker as a token, and returns `no_current_document` when there is no row (it never creates one, and never clears a marker it cannot bind to a revision). With no row, the first confirming commit performs the reconciliation.

### 5.5 Lost response

Every outcome is receipt-backed. A lost success response is recovered by replaying the same `mutationId`; a lost conflict response is recovered by re-reading. Neither path can produce an unvalidated state.

## 6. Authored-state lifecycle (RF-12)

`authored` records **unsaved user intent**, nothing else.

| # | Rule |
|---|---|
| 1 | Every user edit sets `authored = true`, `origin = "user"`, `authoredAt = now()`, including allergy removal and clearing to `[]`. |
| 2 | A server read into a clean draft sets `authored = false`, `origin = "server"`, `authoredAt = null`. |
| 3 | Envelope normalisation for a pre-sync envelope yields `authored = false`, `origin = "none"`. |
| 4 | Adoption copies the lifecycle verbatim. |
| 5a | Applying `committed`/`resolved` to a **clean** draft: `authored = false`, `origin = "server"`, `authoredAt = null`. |
| 5b | Applying it to a **dirty** draft whose content deep-equals the document: `authored = false`, `origin = "server"`, `authoredAt = null`, and the prior `authoredAt` is retained as `lastAuthoredAt` (diagnostic only). No record is enqueued. |
| 5c | Applying it to a **dirty** draft that differs: `authored = true` stays, `authoredAt` unchanged, baseline advances, a new record is enqueued. |
| 6 | Explicit discard: `authored = false`, `origin = "none"`. |
| 7 | A server read never erases a pending local change. |
| 8 | Resolution never clears a newer edit. |
| 9 | Restart and account switch preserve `authored`, `origin`, `authoredAt`. |

**Why 5b does not "discard an assertion".** In 5b the content the user is asking to save is already the server's content. There is no unsaved intent, so there is nothing for `authored` to record; keeping it `true` would make the draft permanently dirty and re-enqueue forever. The newer `authoredAt` is not lost — it moves to `lastAuthoredAt`.

**Coalescing basis (A1).** A coalesced record's payload is the **last** pending draft payload. That payload — not any intermediate draft — is the comparison basis for 5b/5c. Intermediate drafts live in `draftHistory` (bounded, last 5) purely so the revert test can be explained to the user. Coalescing never mutates an in-flight record, and never merges across a `resolution`.

## 7. Notifications

One predicate, evaluated inside the claim statement, over the committed row:

```
marker is null                      -- I3/I4: no unreviewed legacy write
and conflict_blocked = false        -- I5
and review <> 'unrecognized'        -- I16, D-V05 option (a)
and confirmation_generation >= min_confirmation_generation
and registry_version = food_preference_registry_version()
```

No fallback to the live profile document, to a legacy display document, or to any cached value. Full statement, including why the marker-null test is sufficient (the trigger guarantees no clear without an ack row), is `…REVISED_SECURITY_NOTIFICATION_DESIGN.md` §3.

## 8. Component authority summary

| Component | May read | May write | Never |
|---|---|---|---|
| Preference screen | Server document, draft | Draft, outbox record | `profiles` food columns |
| Outbox sender | IndexedDB record, `meta` | Its own record, `meta` | Another owner's records; server state directly |
| Commit RPC | Preference row, `profiles` row, registry, settings | Preference row, `profiles` mirror, receipt | Clear a marker without the gate |
| Conflict RPC | Same | Same | Bypass the gate |
| Claim | Preference row + `profiles` marker | Claim ledger, suppression counters | Fall back to a stale document |
| Trigger | `profiles` row | Marker | Be bypassed by a client |
| Corrective migration | Anything | Marker (audited) | Run without review |

## 9. The authoritative decision register — eleven decisions

Verbatim titles from `RUCHI_PHASE_B0_8_5_IMPLEMENTATION_GATE.md` §4. **Count: eleven.** The "thirteen" figure in B0.8.6 Findings Disposition §7, its closure report and the FINAL summary is withdrawn (RF-06).

| ID | Exact question | Options | Recommendation | Owner | Blocks implementation | Blocks production | Safe deferral boundary |
|---|---|---|---|---|---|---|---|
| O1 | Mutation receipt retention: 90 or 180 days | 90 / 180 | 180 | backend lead | **Yes** (stage 1 schema comment) | Yes | Until stage 1 |
| O2 | Backfill batch threshold | single tx / 5,000 rows | 5,000 above 50,000 profiles | database owner | No | Yes | Until stage 2 |
| O3 | Suppression counter retention | 30 / 90 days | 90 | backend lead | No | Yes | Until stage 7 |
| O4 | Drop `confirmation_generation` after stage 9 | drop / keep | keep one release, then evaluate | product + backend | No | No | Post-rollout |
| S1 | Edge rate limit for repeated stale commits | 10/h / 60/h | 10/h then 429 | platform | **Yes** (stage 5) | Yes | Until stage 5 |
| A1 | Coalesce multiple offline edits before send | yes / no | yes, before record creation | mobile lead | **Yes** (stage 6) | No | Until stage 6 |
| C1 | Conflict-copy retention | until resolved / +30 days | until resolved, plus 30 days | mobile lead | No | No | Until stage 5 |
| C2 | One stale write blocks notifications indefinitely | yes / timeout | yes until commit or resolution | product + security | No | Yes | Until stage 5 |
| C4 | Legacy review panel auto-opens on sign-in | modal / banner | banner with badge | product | No | No | Until stage 5 |
| N-03 | `requires_reconfirmation` in the operations runbook | add / omit | add | operations | No | Yes | Until stage 7 |
| D-V05 | Unknown-allergen eligibility policy | (a) suppress / (b) acknowledged-unknown | **(a) suppress, honest copy** | product + security | **Yes** (stage 5) | Yes | Until stage 5 |

**D-V05 retains the B0.8.7 position.** Option (b) requires a new persisted state, a new eligibility row, new copy and its own review; it must not be introduced inside B0.9. Nothing here approves it.

## 10. What remains outside this architecture

| Item | Why |
|---|---|
| Visual design | Specified behaviourally only. |
| Performance and index tuning | No workload data. |
| Retiring the old client write path | Stage 9. |
| Registry content coverage | A data operation, not a schema decision; it determines how many users D-V05 affects. |
| Any claim that the above works | No code, no execution, no runtime observation. |
