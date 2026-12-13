# RUCHI — Phase B0.8.3 Implementation Gate

## May B0.9 Begin Against the B0.8.2 Remediation?

Date: 2026-11-15<br>
Phase: B0.8.3<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`<br>
Mode: read-only verification

Inputs: `RUCHI_PHASE_B0_8_3_INDEPENDENT_REVIEW.md`, `RUCHI_PHASE_B0_8_3_FINDINGS_VERIFICATION.md`.

---

## 1. Answer

The B0.8.2 remediation is a genuine improvement and is close to implementable. Fourteen of eighteen original findings are resolved in design, the null-revision bypass and claim revalidation are genuinely closed, the legacy detector is real, and the outbox no longer lives in a rewritten blob.

But three defects in the corrections themselves would be implemented exactly as written:

- a dirty guest draft is discarded with no conflict and no guard;
- the conflict payload cannot satisfy its own validator;
- "Use account" silently discards an allergy entered on an old client and resumes notifications.

All three are documentation-level and localised. None requires rethinking the architecture. All three must be fixed **in the documents** before a migration is authored, because a migration and client written from the current text would encode the defects.

---

## 2. Blocking defects

### B1 — V-01: `preference_exists` discards a dirty guest draft (CRITICAL)

**Documents to correct:** `REVISED_DATABASE_DESIGN.md` §5.1/§6.3 (outcome only), `REVISED_API_OUTBOX_DESIGN.md` §3.3 and §7.4, `REVISED_CONFLICT_RECOVERY_DESIGN.md` §3, `REVISED_TEST_MATRIX.md` C36.

**Required:**

1. Keep the server outcome `preference_exists` with **no** guard.
2. Branch on the client: no draft, or a draft equal to `current` → adopt, no conflict; a non-empty differing draft → **local** conflict with both copies preserved, no server guard, resolved through `resolve_food_preference_conflict` at the current revision.
3. Replace the phrase "empty-base draft" with "no draft exists" wherever it appears.
4. Restore the B0.8 criterion: split C36 into C36a (no draft → adopt) and C36b (dirty guest draft → local conflict, edits preserved). Record why B0.8's C31 was amended rather than silently reversed.

**Why blocking:** it silently destroys a user's allergy edits, contradicts an explicit B0.8 acceptance criterion without saying so, and the disposition register currently claims "Residual: None for safety".

---

### B2 — V-02: conflict payload violates its own contract (HIGH)

**Documents to correct:** `REVISED_DATABASE_DESIGN.md` §6.4 (builder), `REVISED_API_OUTBOX_DESIGN.md` §4.3 (add the explicit pairing test).

**Required:**

1. Build `current` from a **post-update read** of the row, or set `conflictBlocked` and `conflictBlockedAt` from the same `now()` value used in the `UPDATE`.
2. State in §6.4 that the conflict document is never built from a pre-update row copy.
3. Add a test asserting the emitted payload passes `assertDocument`, including `conflictBlocked = true ⇒ conflictBlockedAt non-null`.

**Why blocking:** the emitted `conflictBlocked: true` + `conflictBlockedAt: null` is forbidden by the table `CHECK`, API serialisation rule 5 and validator rule U45. The client would classify its own server's conflict as malformed, retry, and loop the guard — with the user notification-suppressed throughout.

---

### B3 — V-03: `use_server` discards a pending legacy allergy change (HIGH)

**Documents to correct:** `REVISED_DATABASE_DESIGN.md` §6.4 step 3 and §7, `REVISED_CONFLICT_RECOVERY_DESIGN.md` §7.3, `REVISED_TEST_MATRIX.md` (add the combination case).

**Required (choose one, document it):**

- **(a) Preferred.** `use_server` is illegal while a legacy change is pending: return `invalid` / `legacy_review_required` and route to the review panel, which offers the legacy values in the draft.
- **(b)** `use_server` may proceed but must **preserve** `food_preferences_legacy_written_at`, leaving the account ineligible until the user reviews.

Plus, either way: the resolution must apply the same legacy predicate the claim applies; the marker is cleared only by a commit whose values supersede the legacy write; add tests for "resolution with a pending marker" on both paths.

**Why blocking:** it reopens F-03 through a normal user action, and the outcome is an unsafe allergy recommendation — the highest-consequence failure in this design.

---

## 3. Conditions (non-blocking, but required before the named step)

| # | Condition | Before |
|---|---|---|
| C1 | Weaken §6.4's absolute resurrection claim to the IDB path, or add a nonce CAS to the `localStorage` fallback (V-04) | stage 6 |
| C2 | Add the "unrecognised entries acknowledged" product decision, or accept permanent suppression explicitly (V-05) | stage 5 |
| C3 | Record the allergen-id charset in the canonical fingerprint spec (V-06) | migration authoring |
| C4 | State the audit's limits (counts, not classification) in §10.2 (V-07) | stage 2 |
| C5 | State the `revision < 1` eligibility row's transitive enforcement explicitly (V-08) | migration authoring |
| C6 | Correct the B0.8.2 disposition register's "Residual: None for safety" for F-01 | B0.8.4 |
| C7 | Record in B0.8.2 that C31 was amended, with the rationale | B0.8.4 |
| C8 | Resolve the accepted-risk accounting described in §5 | B0.8.4 |

---

## 4. Three distinct categories

The phase brief asks to separate implementation blockers from design risks and from operational decisions. They are not interchangeable.

### 4.1 Implementation blockers (must fix before any code)

| ID | Defect | Blocks |
|---|---|---|
| V-01 | dirty guest draft discarded | migration + client |
| V-02 | conflict payload self-invalidating | RPC implementation |
| V-03 | `use_server` clears the legacy marker | resolution RPC + stage 7 |

### 4.2 Design risks (acceptable, but must be stated, not hidden)

| ID | Risk | Why acceptable |
|---|---|---|
| V-04 | localStorage fallback lacks CAS | duplicate send only; server idempotency bounds it; no double revision |
| V-05 | permanent ineligibility with only-unknown allergens | fail-closed; pre-existing; needs a product answer, not a design change |
| V-06 | `|`-joined fingerprint with unconstrained charset | no practical collision because JSON text quotes elements |
| V-07 | audit proves counts, not classification | classification is covered by G4–G9 |
| V-08 | `revision < 1` enforced transitively | sound in effect |
| N-01 | stale tab can overwrite the draft | draft is last-writer-wins UI state; no committed data depends on it |
| N-02 | `preference_exists` sets no guard | necessary to avoid mass suppression on upgrade — **but see V-01**: the exemption is right, the client's handling of it is not |

### 4.3 Operational decisions (approval needed, not design work)

| ID | Decision | Recommended |
|---|---|---|
| O1 | Mutation receipt retention | 180 days |
| O2 | Backfill batch threshold | 5,000 rows if > 50,000 profiles |
| O3 | Suppression counter retention | 90 days |
| O4 | Drop `confirmation_generation` after stage 9 | evaluate one release later |
| S1 | Edge rate limit for stale commits | 10/hour/account |
| A1 | Coalesce offline edits before send | yes |
| C1 | Conflict-copy retention | until resolved + 30 days |
| C2 | One stale write blocks notifications indefinitely | yes |
| C4 | Legacy review auto-opens on sign-in | no, banner |
| V-05 | Unknown-allergen acknowledgement | decide before stage 5 |
| F-09 | Registry rename handling | decide before any registry change |

---

## 5. Accepted-risk accounting (reporting discrepancy resolved)

B0.8.2 reported `Accepted risk: 0` while its register marked N-01 and N-02 "accepted by design". Both were true of different populations, and neither document said so.

The corrected accounting:

| Population | Resolved | Partial | Not resolved | Accepted risk |
|---|---|---|---|---|
| 18 original B0.8.1 findings | 14 | 4 (F-03, F-04, F-07, F-09) | 0 | 0 |
| 3 B0.8.2-introduced findings | 0 | 0 | 0 | **3** (N-01, N-02, N-03) |
| 8 B0.8.3 findings | 0 | 5 risks (V-04…V-08) | **3 defects** (V-01, V-02, V-03) | 0 |

N-02 deserves a note: it was accepted as "a client that lost a race with base 0 will not suppress notifications". V-01 shows the real cost of that acceptance is not notification suppression but **draft loss on the client**, which was never assessed when N-02 was accepted. The server decision (no guard) stands; the client decision (adopt and discard) must change.

---

## 6. What this gate cannot certify

1. No SQL was executed. The schema, the trigger, the claim and both RPCs are unexecuted sketches.
2. No test was run. The ~180 specified ids are a plan.
3. No live Supabase was available, so RLS across real accounts, trigger behaviour through PostgREST and CAS under load are UNVERIFIED.
4. No browser was driven; IndexedDB, Web Locks and `BroadcastChannel` behavior is assessed from documented semantics.
5. **Structural limitation:** the B0.8.2 documents and this review were produced in the same repository by the same agent. Three defects were found by attacking each contract rather than re-reading it; an independent human or second agent may find more. A second reviewer should specifically re-derive V-01, V-02 and V-03 independently before accepting this gate's verdict.

---

## 7. Path to approval

1. Correct B1, B2, B3 in the B0.8.2 documents (or a B0.8.4 revision set).
2. Add the three combination tests (dirty guest draft; conflict payload pairing; resolution with a pending legacy marker).
3. Fix the F-01 residual claim and the C31 amendment record.
4. Apply conditions C1–C5 to the affected documents.
5. Re-verify: if all three blockers close with no new contradiction, the gate can move to **APPROVED WITH CONDITIONS**, with C6–C8 and the operational decisions as the conditions.

No re-architecture is required. The three corrections are localised to one client branch, one JSON builder and one predicate.

---

## 8. Verdict

The remediation is not yet safe to implement. Fourteen original findings are genuinely closed, and the direction is right, but a normal user action can still lose an allergy edit (V-01) or resume notifications on a list that excludes an allergy entered on an old client (V-03), and the conflict response mechanism itself emits a document that its own validator rejects (V-02).

Fix those three in the documents, add the three tests that would have caught them, and re-verify.

## Verdict

NOT APPROVED
