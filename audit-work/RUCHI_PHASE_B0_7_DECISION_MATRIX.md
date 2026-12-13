# RUCHI — Phase B0.7 Decision Matrix

## Cross-Device Allergy Preference Consistency

Date: 2026-11-15<br>
Mode: decision support only — no implementation

---

## 1. Options compared

| Option | Summary |
|---|---|
| **Current baseline** | B0.6 marker in `profiles.extras`; unconditional profile upsert; conflict check only at sign-in |
| **A — Server-authoritative revision** | New preference row + server-assigned revision + compare-and-swap commit RPC; notifications read the committed row |
| **B — Versioned JSON envelope** | Revision/hash/mutation metadata inside `extras`; conditional update for CAS; no new table |
| **C — Conservative suppression** | Keep last-write-wins; disable personalized food notifications unless a current confirmation can be proven |

The brief requires at least three designs; the current baseline is included as the control.

---

## 2. Criteria and weights

Weights reflect B0.7’s stated objective: correctness and notification safety dominate; migration and complexity matter, but not enough to justify a knowingly unsafe design.

| Criterion | Weight | Why |
|---|---:|---|
| Correctness under stale/concurrent writes | 25 | The central failure to eliminate |
| Server notification safety | 20 | A wrong notification is the user-visible harm |
| Offline support | 15 | Explicit requirement |
| Migration burden | 10 | Cloud schema change is expensive and risky |
| Implementation complexity | 10 | Long-term maintenance and bug surface |
| Legacy and rollout safety | 10 | Existing accounts and old clients must not break |
| Account isolation | 10 | A→B and guest adoption must remain strict |

Scores are 1 (poor) to 5 (excellent). A score of 5 on “migration burden” means the least migration.

---

## 3. Scores

| Criterion | Weight | Current | A | B | C |
|---|---:|---:|---:|---:|---:|
| Correctness under stale/concurrent writes | 25 | 1 | **5** | 3 | 1 |
| Server notification safety | 20 | 2 | **5** | 2 | 5 |
| Offline support | 15 | 1 | **4** | 4 | 2 |
| Migration burden | 10 | 5 | 2 | **5** | **5** |
| Implementation complexity | 10 | 4 | 2 | 3 | **4** |
| Legacy and rollout safety | 10 | 2 | 4 | 2 | 4 |
| Account isolation | 10 | 4 | **5** | 4 | 3 |
| **Weighted total (out of 500)** | **100** | **230** | **415** | **315** | **315** |
| **Normalized (out of 100)** | | **46** | **83** | **63** | **63** |

### Calculation

- Current: 25 + 40 + 15 + 50 + 40 + 20 + 40 = **230** → **46**
- A: 125 + 100 + 60 + 20 + 20 + 40 + 50 = **415** → **83**
- B: 75 + 40 + 60 + 50 + 30 + 20 + 40 = **315** → **63**
- C: 25 + 100 + 30 + 50 + 40 + 40 + 30 = **315** → **63**

The current baseline is the lowest: it has good migration/complexity scores only because it does nothing.

---

## 4. Detailed comparison

### 4.1 Correctness under stale and concurrent writes

| Option | Assessment |
|---|---|
| Current | Unconditional upsert. Any stale client can overwrite a newer confirmation. Concurrent writes are resolved by network arrival. **1/5** |
| A | Server assigns revision under a row lock; writes must match the expected revision; one winner per revision. **5/5** |
| B | Conditional update can reject honest stale clients, but the client computes the next revision and old clients can erase metadata. Atomicity depends on PostgREST/JSON filter semantics. **3/5** |
| C | No ordering change. Suppression does not prevent overwrite. **1/5** |

### 4.2 Server notification safety

| Option | Assessment |
|---|---|
| Current | B0.6 marker suppresses missing confirmation, but a stale confirmed snapshot is accepted. Diet and allergies are read from separate fields. **2/5** |
| A | One committed row carries diet, allergies, review and revision. Notifications read that row and suppress on any ambiguity. **5/5** |
| B | Marker plus hash can suppress many unsafe cases, but a stale confirmed envelope with a valid hash is accepted. No server-authoritative revision. **2/5** |
| C | Suppresses aggressively; safe, but does not fix synchronization and may suppress all notifications. **5/5** for safety, **1/5** for product viability |

### 4.3 Offline support

| Option | Assessment |
|---|---|
| Current | Local edit persists, but the server push is a single debounce with no durable outbox. A reload can lose the pending write. **1/5** |
| A | Draft and outbox live in the owner partition; reconnect commits with expected revision; mutation id makes replay idempotent. **4/5** (offline draft is invisible to server until sync) |
| B | Same local outbox model; conditional update works offline. **4/5** |
| C | Local edits still work, but no reliable synchronization; suppression may last until a manual confirmation. **2/5** |

### 4.4 Migration burden

| Option | Assessment |
|---|---|
| Current | None. **5/5** |
| A | New table, mutation log, RPC, RLS/grants, backfill, dual-write window. **2/5** |
| B | No new table; app protocol and JSON CAS. **5/5** (if the conditional-update assumption holds) |
| C | None; configuration/feature flag only. **5/5** |

### 4.5 Implementation complexity

| Option | Assessment |
|---|---|
| Current | Low, but accumulates correctness debt. **4/5** |
| A | Highest: schema, function, local envelope v3, conflict UI, rollout. **2/5** |
| B | Medium-high: JSON CAS, metadata preservation, unknown-field handling, older clients. **3/5** |
| C | Low. **4/5** |

### 4.6 Legacy and rollout safety

| Option | Assessment |
|---|---|
| Current | B0.6 suppresses markerless rows, but profile load and notifications disagree. **2/5** |
| A | Additive table; backfill maps markers; old clients cannot advance revision; notifications ignore legacy columns once a row exists. **4/5** |
| B | Old clients overwrite the whole `extras` object and erase revision metadata. **2/5** |
| C | No schema change; easy to roll out, but leaves the underlying problem. **4/5** |

### 4.7 Account isolation

| Option | Assessment |
|---|---|
| Current | Owner partitions and captured account-id checks are strong. **4/5** |
| A | Outbox is owner-scoped and revalidates the account at commit. **5/5** |
| B | Same owner scoping, but revision metadata inside a shared JSON row is easier to clobber. **4/5** |
| C | Same as current. **3/5** because it does not improve isolation and may hide stale state |

---

## 5. Failure-mode comparison

| Failure | Current | A | B | C |
|---|---|---|---|---|
| Stale device writes old array | Accepted | Rejected | Rejected (honest client) | Accepted |
| Two devices write same revision | Last arrival wins | One wins, one conflict | One wins if CAS is atomic | Last arrival wins |
| Client clock ahead | Ignored today; dangerous if used | Irrelevant | Irrelevant | Irrelevant |
| App reload before debounce | Pending write lost | Draft/outbox survives | Draft/outbox survives | Pending write lost |
| Offline edit after remote confirmation | Overwrites later | Conflict, both preserved | Conflict, both preserved | Overwrites later |
| Unknown allergen ID | Suppressed | Suppressed, server-derived | Suppressed if hash/marker checked | Suppressed |
| Legacy profile | Notifications suppressed; UI may disagree | Revision 1 needs_review | Needs marker/hash migration | Suppressed |
| Old client after rollout | Can overwrite marker | Cannot advance revision | Can erase metadata → suppress | Can overwrite |
| Server read failure | Suppressed | Suppressed | Suppressed | Suppressed |
| Conflict UI after crash | Lost | Persisted | Persisted | N/A |

---

## 6. Decision

**Choose Design A.**

It is the only option that satisfies all of the following at once:

- server-assigned monotonic revisions;
- stale-write rejection under concurrency;
- a single authoritative document for diet + allergies + review;
- durable offline drafts;
- fail-closed notification eligibility;
- legacy and old-client safety;
- account-scoped recovery.

Design B is a reasonable **fallback** if a database migration cannot be approved in the required window. It should then be treated as an interim protocol with an explicit risk acceptance: it protects honest stale clients but cannot make notification eligibility fully authoritative.

Design C is the **containment policy** if A or B is delayed. It should be implemented as a hard suppression of personalized food notifications for any account whose committed review state cannot be proven, not as a permanent architecture.

---

## 7. Why not B

B looks attractive because it needs no table. The fatal detail is authority:

- the revision is computed by the client;
- the CAS depends on a JSON-path conditional update being atomic in the deployed stack;
- a stale confirmed envelope can still look valid;
- old clients that rewrite `extras` erase the metadata.

B can be a useful bridge, but it cannot be the final answer for a safety-sensitive notification decision.

---

## 8. Why not C alone

C is safe only by suppressing the feature. It does not:

- prevent stale overwrites;
- synchronize devices;
- preserve offline edits;
- distinguish an old confirmed snapshot from a new one;
- give the user a recovery path.

It is a valid **kill switch**, not a consistency architecture.

---

## 9. Rollout gates for Design A

### Gate 1 — Database review

- [ ] RLS and `security definer` function reviewed.
- [ ] Direct writes revoked.
- [ ] Revision assignment proven under concurrent transactions.
- [ ] Mutation-id replay returns the original result.
- [ ] Backfill dry-run produces expected review states.

### Gate 2 — Protocol review

- [ ] Every food-preference write uses `expected_revision`.
- [ ] No unconditional food-preference upsert remains in the path; unrelated profile writes cannot carry a stale food slice.
- [ ] Diet and allergies are in the same document.
- [ ] Unknown IDs are preserved and forced to `unrecognized`.
- [ ] Conflict copies and outbox are owner-scoped.

### Gate 3 — Notification review

- [ ] Scheduled and check-now use one eligibility function.
- [ ] Missing/legacy/malformed/unreadable rows suppress.
- [ ] Notifications never fall back to legacy columns when a revision row exists.
- [ ] A conflict does not produce a candidate from the local draft.

### Gate 4 — Rollout

- [ ] Shadow writes do not change user-visible behavior.
- [ ] Old clients can still function without advancing revisions.
- [ ] Rollback leaves the revisioned table intact and suppresses safely.
- [ ] Support can explain “confirmed on another device,” “needs review,” “unrecognized,” and “not synced.”

---

## 10. Open questions for review

1. **Scope of the document.** Include diet only, or all food preferences? Recommendation: diet + allergies + review only; budget/cuisines/equipment remain outside the safety slice.
2. **Confirmation expiry.** Should a confirmed state ever expire? Recommendation: no time-based expiry; re-review only when the allergen registry changes or the user edits.
3. **Notifications during an unresolved local conflict.** Recommendation: server sends from the committed revision; the local UI must clearly mark the draft as not active. A stronger “no notifications while any device has a conflict” rule is not implementable for offline devices.
4. **Mutation receipt retention.** Recommendation: 90 days or until the client support window closes; retain only the committed document needed for idempotency, with no additional health data.
5. **Device id.** Recommendation: random per-install UUID; not a fingerprint; rotatable on sign-out.
6. **Backfill of B0.6 markers.** Recommendation: trust only matching marker/array shapes; everything else becomes revision 1 `needs_review`.
7. **Legacy client support window.** Recommendation: notifications stop reading legacy columns as soon as the revisioned row exists; old clients remain usable for non-notification features.
8. **Conflict merge UI.** Recommendation: explicit choice only; no automatic union of allergen lists.

---

## 11. Recommended sequence (future work)

1. Approve Design A and the document scope.
2. Build the migration and RPC behind a review gate; no client behavior change.
3. Add shadow writes and the notification read path; keep suppression as default.
4. Add local envelope sync metadata and the outbox.
5. Add conflict UI with explicit choices.
6. Remove legacy writes after the support window.
7. Keep Design C as the operational fallback until step 3 is verified in production.

No step is authorized by this document. B0.7 ends here for review.
