# RUCHI — Phase B0.8.8 Revised Security and Notification Design

## Identity, the Eligibility Predicate, the Unknown-Allergen Gate, and the Atomic Claim

Date: 2026-11-19<br>
Phase: B0.8.8 — specification only<br>
Standing: normative for eligibility. Supersedes the eligibility statements in `RUCHI_PHASE_B0_8_6_HASH_AND_RECONCILIATION_CORRECTIONS.md` §3.10 and the marker wording in B0.8.2 §9. Does not supersede B0.8.2's RLS, which is correct as written.<br>
Companions: `RUCHI_PHASE_B0_8_8_REVISED_ARCHITECTURE.md` §7, `…REVISED_DATABASE_DESIGN.md` §8, `…REVISED_TEST_MATRIX.md` NT rows

---

## 0. Scope

The notification path is where a preference defect becomes a safety defect. This document states the single predicate that must be true before any preference-based notification is claimed, why the marker test is sufficient after the RF-01 correction, how unknown allergens are treated, and what the claim must never do.

## 1. Threat model

| # | Threat | Actor | Mitigation |
|---|---|---|---|
| T1 | Claim for an account whose legacy allergy was never reviewed | Server bug or stale read | Marker test inside the claim statement (§3) |
| T2 | Claim on a document that omitted a legacy allergen | Stale client | RF-01 gate refuses the commit, so the row cannot exist in that state |
| T3 | Claim on a document containing an unknown allergen id | Client-supplied id or legacy inheritance | `allergy_status = 'unrecognized'` forces ineligibility (§4) |
| T4 | Claim while a conflict is unresolved | Concurrent writer | `conflict_blocked = false` required |
| T5 | Claim against another user's preferences | Malicious client | Identity is `auth.uid()`; RLS on both tables |
| T6 | Read another user's preferences | Malicious client | RLS `using (auth.uid() = user_id)`; no broad grant |
| T7 | Forge a marker clear | Malicious client | Trigger rejects; column not granted; clear requires a transaction-local token set only inside the definer function |
| T8 | Replay a receipt to double-apply | Malicious client | Receipt keyed `(user_id, mutation_id)`; payload fingerprint compared |
| T9 | Infer allergens from logs | Insider or log reader | Telemetry allow-list forbids ids and documents (§7) |
| T10 | Downgrade eligibility by editing the profile mirror | Old client | The mirror is never read for eligibility |

## 2. Identity and authorisation

| Surface | Rule |
|---|---|
| Both RPCs | `security definer`, `set search_path = public`, identity from `auth.uid()` only |
| `user_food_preferences` | RLS enabled; `select` own only; `insert/update/delete` revoked from `authenticated` |
| `food_preference_mutations` | RLS enabled; all revoked from `authenticated` and `anon` |
| `food_allergen_registry` | `select` to `authenticated`; writes revoked |
| `food_allergen_registry_meta`, `food_preference_settings`, `notification_suppression_daily`, `food_preference_migration_audit` | All revoked from `authenticated` and `anon` |
| `profiles` food columns | Not separately granted; the marker is written only by the trigger |

A user id is **never** accepted as a parameter on any preference RPC. This is what makes a leaked outbox record useless across accounts.

## 3. The eligibility predicate

### 3.1 Statement

A preference-based notification may be claimed only if, evaluated inside the claiming statement:

```sql
and p.food_preferences_legacy_written_at is null                     -- (a) no unreviewed legacy write
and u.conflict_blocked = false                                       -- (b) no unresolved conflict
and u.allergy_status <> 'unrecognized'                               -- (c) I16 / D-V05 (a)
and u.confirmation_generation >= s.min_confirmation_generation       -- (d) confirmed
and u.registry_version = public.food_preference_registry_version()   -- (e) registry current
and u.content_hash is not null                                       -- (f) well-formed document
```

Any single false conjunct suppresses. There is no score, no partial eligibility, and no override flag reachable from a client.

### 3.2 Why (a) is sufficient after RF-01

The concern is "marker null, but the document never absorbed the legacy value". Only three transitions produce a null marker:

1. **No marker ever existed.** No legacy value to absorb; nothing to preserve.
2. **A validated commit cleared it.** The RF-01 gate proved every legacy id was either carried or explicitly acknowledged, and the row stored `legacy_marker_ack` equal to the cleared marker.
3. **A corrective migration cleared it.** Permitted only with an audit record and with `legacy_marker_ack` set (`…REVISED_DATABASE_DESIGN.md` §9).

The trigger rejects every other `not null → null` transition (`…REVISED_DATABASE_DESIGN.md` §5). So after RF-01, `marker is null` implies "no legacy value is unresolved" for every path that reaches the row. That implication is a property of the trigger, not of the claim: if the trigger were weakened, this predicate would become insufficient. That is why `LG-04` and `LG-05` are negative controls that must fail when the trigger check is removed.

### 3.3 Why the guard is not set by `legacy_preservation_required`

The marker already suppresses (conjunct a). Setting `conflict_blocked` as well would create a second suppression that survives the reconciliation and must then be cleared separately — a state the user could not escape by doing the correct thing. The refusal is a refusal; the marker is the suppression.

## 4. Unknown allergens and D-V05

### 4.1 Rule

Any allergen id in the committed document that is not in the registry forces `allergy_status = 'unrecognized'` and `confirmation_generation = 0`, regardless of what the client requested. `unrecognized` then fails conjunct (c).

Consequences:

- A user whose legacy data contains an unregistered id stays suppressed until the id is removed or the registry gains it.
- A user cannot request `unrecognized`; it is derived, never requested (`unrecognized_not_requestable`).
- Removing an unknown id is possible in exactly two ways: it is simply absent from `p_allergies` and was never a legacy id, or — if it *was* a legacy id — it appears in `legacyRemoved`. Both are explicit user actions.

### 4.2 D-V05 standing

Option **(a) accept suppression with honest copy** is the implemented behaviour. Option (b) — a persisted acknowledged-unknown state permitting diet-only notifications — is **not** implemented, **not** approved, and would require a new persisted state, a new eligibility row, new copy and its own security review. B0.8.7 recorded this position; B0.8.8 does not change it.

### 4.3 Honest limitation

A user with a real, unregistered allergy receives nothing beyond diet-compatible browsing. That is the cost of option (a), it is deliberate, and the UI must say so rather than implying the allergy is supported.

## 5. The atomic claim

The claim must:

1. Select a candidate **and** re-evaluate the predicate in the same statement — no read-then-decide gap (F-02).
2. Take `for update` on the preference row and read the profile marker in the same statement, so a concurrent commit or legacy write either completes first or waits.
3. Insert the claim and the suppression counter in the same transaction as the predicate evaluation.
4. Return the notification only after commit; a failed commit means no notification.
5. Never fall back: if the predicate fails at claim time, the candidate is skipped and **not** replaced by a stale copy or a profile-mirror-derived document.

The claim is the last place a preference defect can be caught. It must therefore be the strictest reader in the system, not the most permissive.

## 6. Prohibited behaviours

| Never | Why |
|---|---|
| Read eligibility from `profiles` alone | The mirror is not authoritative (I2) |
| Cache an eligibility decision across statements | The read-then-claim gap is exactly F-02 |
| Use a `legacy` display document for eligibility | It is unvalidated (I4) |
| Treat `unrecognized` as `needs_review` | It is the unknown-allergen gate (I16) |
| Let a client pass a `userId` | Identity is `auth.uid()` (I11) |
| Swallow a predicate error and default to eligible | Fail-closed is the only acceptable default |
| Log allergen ids, documents or receipt contents | T9 |

## 7. Telemetry

**Allowed:** outcome code, reason code, revision, expected revision, attempts, duration, opaque owner/account id, conflict count, outbox age bucket, suppression-reason aggregate, marker-present boolean.

**Forbidden:** allergen identifiers, legacy allergy arrays, documents, receipt payloads, notification titles containing an allergen name, hash inputs.

A suppression reason may be counted (`legacy_pending`, `conflict`, `unrecognized`, `needs_confirmation`, `registry_stale`) but never joined to a user-visible identifier in a way that reveals an allergen.

## 8. Acceptance criteria

- [ ] The predicate is evaluated inside the claim statement, over the committed row and the profile marker.
- [ ] A single false conjunct suppresses; no path bypasses any conjunct.
- [ ] `legacy_preservation_required` does not set `conflict_blocked`.
- [ ] Any unknown id in the committed document forces `unrecognized` and generation 0.
- [ ] D-V05 option (a) is implemented; option (b) is absent.
- [ ] No RPC accepts a user id parameter.
- [ ] Telemetry contains no allergen id and no document.
- [ ] Removing the trigger's marker check makes the claim-predicate test fail (negative control).

**None of these criteria has been executed.** No database was contacted and no test was run in this phase.
