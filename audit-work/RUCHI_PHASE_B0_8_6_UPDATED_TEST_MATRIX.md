# RUCHI — Phase B0.8.6 Updated Test Matrix

## Regression Coverage for the B0.8.6 Corrections (P1, P2/V-09, P3/V-10, P4/V-11, V-12)

Date: 2026-11-15<br>
Phase: B0.8.6<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`<br>
Input: `RUCHI_PHASE_B0_8_6_FINAL_CONDITION_REMEDIATION.md`; `RUCHI_PHASE_B0_8_6_OUTBOX_AND_DEGRADED_MODE.md` §15; `RUCHI_PHASE_B0_8_6_ADOPTION_AND_AUTHORED_LIFECYCLE.md` §13; `RUCHI_PHASE_B0_8_6_HASH_AND_RECONCILIATION_CORRECTIONS.md` §6; `RUCHI_PHASE_B0_8_2_REVISED_TEST_MATRIX.md`; `RUCHI_PHASE_B0_8_4_REGRESSION_TEST_MATRIX.md`.<br>
Mode: specification only. **No test was executed in this phase.**

---

## 0. Evidence rules (unchanged from B0.8.2)

A test passes only when it ran, its assertions cover the stated property, its exit status was 0, and its prerequisites existed. A test file existing is not evidence. A mocked green test does not prove live RLS, CAS or push delivery. Browser tests must run in two independent contexts when the property is cross-device. Multi-tab tests must use two real tabs of the same origin sharing storage. Any test marked **L** requires a live Supabase project; none was available in this phase, so all L rows are UNVERIFIED by definition until run.

---

## 1. New and updated categories

| Prefix | Category | Environment | Where it appears |
|---|---|---|---|
| BR | Outbox corrected (IndexedDB, degraded mode) | jsdom + fake IndexedDB; two real tabs (M) for M-tagged rows | new in B0.8.6 |
| AR | Adoption deferral and unknown-ID handling | jsdom + fake storage; throwaway Postgres (D) for DB rows | new in B0.8.6 |
| LR | Authored lifecycle | jsdom + fake storage; throwaway Postgres (D) for DB rows | new in B0.8.6 |
| HC | Hash specification and example correction | document inspection + throwaway Postgres (D) | new in B0.8.6 |
| NR | No-row reconciliation recovery | throwaway Postgres (D); jsdom + fake storage for sign-out rows | new in B0.8.6 |

Categories U, D, R, C, M, N, G, L from B0.8.2 remain in force; they are not re-listed here except where a B0.8.6 correction changes them.

---

## 2. Outbox corrected (BR)

### 2.1 IndexedDB as the only outbox store

| ID | Case | Expected |
|---|---|---|
| BR1 | Record created in one IndexedDB `readwrite` transaction with `seq` bump | record.status = queued; record.seq = meta.nextSeq (pre-bump); meta.nextSeq bumped in the same transaction |
| BR2 | Record state change is a `put` inside a `readwrite` transaction | no partial write visible; another tab's enumeration sees either the before or the after, never a torn state |
| BR3 | Before send, re-read from IndexedDB; `acked` not re-sent | record.status = acked → send() does not send; no duplicate RPC |
| BR4 | Re-read and `sending` write in one transaction | a concurrent read sees either queued or sending, never a send without a status |
| BR5 | `indexedDB` absent → `storage_unavailable`; no outbox key written | no `ruchi-sync-v1` database; state `storage_unavailable`; UI offers memory-only or cancel |
| BR6 | `QuotaExceededError` on `put`/`setVersion` → `storage_unavailable`; no false "saved" | same as BR5 |
| BR7 | Memory-only accept warns of reload loss; reload loses the change | accept → UI warns; reload → change gone; no "saved" assertion |
| BR8 | Crash with `sending` resets to `queued` after 60 s; same id retried | on load, record.status = sending and lastAttemptAt older than 60 s → queued; same mutation id eligible |
| BR9 | Crash with `queued` → same id sent on load | on load, queued record eligible; same mutation id |
| BR10 | Two tabs, same mutation id, one commit → second send returns stored response; one revision | server: one revision; receipt: identical response; client: no second revision |
| BR11 | Web Locks unavailable: two tabs may both send; server idempotency absorbs duplicate | both tabs may send; server: one revision; duplicate mutation id returns stored response |
| BR12 | BroadcastChannel absent: correctness unaffected; tab re-reads on send | no broadcast → send still re-reads from IDB; no correctness difference |
| BR13 | Account switch: A's records not sent under B; assertion prevents mid-flight send | A's records stay under A's keys; B does not enumerate or send them; mid-flight A record not applied to B |
| BR14 | Record unreadable on load → discarded; draft retained if readable | unreadable outbox record → discarded; envelope draft retained if readable; user informed |
| BR15 | Telemetry: no allergens, no documents, no dedup-key contents | logs/telemetry/counters contain no allergen id, no document, no dedup-key content |

### 2.2 Degraded mode outcomes

| ID | Case | Expected |
|---|---|---|
| BR16 | `storage_unavailable` state visible wherever the preference is shown | preference UI shows `storage_unavailable`; no "synced" assertion |
| BR17 | Record write fails but draft write in envelope succeeded | draft persists; no record queued; UI says "not saved for sync"; no fallback backend invented |
| BR18 | Outbox record GC after 7 days only if `status = acked` | acked record older than 7 days may be removed; non-acked record not removed |

---

## 3. Adoption deferral and unknown-ID handling (AR)

### 3.1 Deferred adoption

| ID | Case | Expected |
|---|---|---|
| AR1 | Authored guest draft + account read `legacy_change_pending` → deferred; no creation | no commit; no row created; guest draft retained |
| AR2 | Authored guest draft + account read `legacy_unconfirmed` → deferred | no commit; no row created; guest draft retained |
| AR3 | Authored guest draft + account read `legacy` → deferred | no commit; no row created; guest draft retained |
| AR4 | Authored guest draft + account read `missing` → case C, creation at revision 1 | commit expected 0; revision 1; guest draft released after committed |
| AR5 | Deferred adoption retry while still `legacy` → same branch; draft preserved | retry → still deferred; draft unchanged; no mutation id created |
| AR6 | Deferred adoption retry after read becomes `missing` → re-classify to case C | retry → read missing + authored draft → case C; creation at revision 1 |
| AR7 | Guest draft with unknown IDs + `legacy` account → deferred; unknowns preserved in draft | deferred; draft's unknown IDs preserved as unresolved; no creation |
| AR8 | Sign-out during deferred adoption → abandoned; guest draft retained under guest key | timers cancelled; UI returns to guest; guest draft under guest key unchanged |
| AR9 | Sign-in to a different account → guest draft not transferred | guest draft stays under guest key; not copied to the new account's partition |
| AR10 | Re-sign-in to the same account → fresh read re-evaluates deferral | fresh read; same deferral branch if still legacy; re-classification if state changed |
| AR11 | Adoption never clears the legacy marker | no adoption path writes `food_preferences_legacy_written_at = null` |

### 3.2 Unknown-ID handling in adoption

| ID | Case | Expected |
|---|---|---|
| AR12 | Guest draft with unknown IDs + account `ok` → adoption conflict; unknowns preserved, block confirmation | case D; conflict panel; unknowns listed unresolved; commit blocked |
| AR13 | Guest draft with unknown IDs + account `missing` → case C, creation; unknowns preserved, block confirmation | creation at revision 1; unknowns preserved; commit blocked (`unrecognized_not_requestable` if forced) |
| AR14 | Unknown IDs in guest draft do not cause account to be treated as `missing` | account read is the authority for missing; draft unknown IDs do not change the account state |

---

## 4. Authored lifecycle (LR)

### 4.1 authored reset and retention

| ID | Case | Expected |
|---|---|---|
| LR1 | Commit equals draft (deep equality of diet, allergies, review, schemaVersion, confirm) → authored=false, origin=server, authoredAt=null | draft after apply: authored=false; origin=server; authoredAt=null |
| LR2 | Commit differs from draft (user edited during flight) → authored unchanged (true), origin unchanged (user), new record enqueued | draft after apply: authored=true; origin=user; new record for remaining edit; baseline advanced |
| LR3 | Two edits, one delayed ack: first ack differs → authored stays true; second ack matches → authored=false | first ack: authored stays true; second ack: authored=false, origin=server |
| LR4 | `use_server` resolution equals draft → authored=false | resolution returns server document equal to draft → authored=false, origin=server |
| LR5 | `use_server` resolution differs from draft → authored stays true, new record enqueued | resolution returns server document different from draft → authored=true; new record for remaining edit |
| LR6 | Server read while queued record exists → authored unchanged | read updates baseline; authored stays true; queued record not cleared |
| LR7 | Conflict panel open; server advances; user edited → draft preserved, new record enqueued | resolution applies to conflict baseline; newer draft preserved as authored; new record enqueued |
| LR8 | Restart preserves authored, origin, authoredAt | reload → draft carries authored, origin, authoredAt unchanged |
| LR9 | Account switch preserves authored in the frozen partition | partition frozen; authored, origin, authoredAt unchanged on the partition |
| LR10 | Discard draft → authored=false, origin=none | explicit discard → authored=false; origin=none; authoredAt=null |
| LR11 | `isEmptyDraft` true after matching commit | after LR1, isEmptyDraft(draft) = true |
| LR12 | Identical draft/server after commit → no adoption conflict on later adoption | after LR1, later adoption of the same partition → case A (empty draft vs ok), no conflict |

### 4.2 What sets authored true (regression)

| ID | Case | Expected |
|---|---|---|
| LR13 | Allergy toggle → authored=true, origin=user, authoredAt=now | toggle add or remove → authored=true |
| LR14 | Diet change → authored=true | diet change → authored=true |
| LR15 | Either confirmation action → authored=true | confirm none or confirm selection → authored=true |
| LR16 | Clearing all allergies to `[]` → authored=true | deliberate clear → authored=true (not an empty draft) |

### 4.3 What sets authored false (regression)

| ID | Case | Expected |
|---|---|---|
| LR17 | Server read into clean draft → authored=false, origin=server | read → authored=false; origin=server |
| LR18 | Envelope normalisation → authored=false, origin=none | upgrade-path envelope → authored=false; origin=none |
| LR19 | Commit equals draft → authored=false (re-tested) | same as LR1 |
| LR20 | Discard draft → authored=false (re-tested) | same as LR10 |

---

## 5. Hash specification and example correction (HC)

### 5.1 Format and specification

| ID | Case | Expected |
|---|---|---|
| HC1 | Every normative `contentHash` example in the document set is 64 lower-case hex | document inspection: each example matches `^[0-9a-f]{64}$` |
| HC2 | Hash function returns 64 lower-case hex for a known input | throwaway Postgres: `food_preference_content_hash(...)` returns 64 hex |
| HC3 | Two identical documents at different revisions produce the same hash | revision differs, semantic document identical → same hash |
| HC4 | Changing diet changes the hash | diet differs, rest identical → hash differs |
| HC5 | Changing allergy order changes the hash | order differs, elements identical → hash differs |
| HC6 | `null` diet and empty-string diet produce different hashes | `null` vs `''` → hash differs |
| HC7 | The illustrative example is 64 characters and matches the regex, even though it is not the digest of the payload | document inspection: illustrative value is 64 hex; not claimed as digest |

### 5.2 Example correction (V-11)

| ID | Case | Expected |
|---|---|---|
| HC8 | B0.8.4 Conflict Response §5.6 example corrected to 64 hex | §5.6 example is 64 lower-case hex; labelled illustrative |
| HC9 | No normative example in the document set is 63 characters | document inspection: no example is 63 hex |

---

## 6. No-row reconciliation recovery (NR)

### 6.1 Marker with no row

| ID | Case | Expected |
|---|---|---|
| NR1 | Marker exists, no row: read returns `legacy_change_pending` with no authoritative document | read: legacy_change_pending; no authoritative document (or legacy-mirror display document only) |
| NR2 | Marker exists, no row: first confirming commit (creation, expected 0) clears the marker via mirror write | commit: revision 1; marker null; mirror cleared |
| NR3 | Marker exists, no row: commit that omits legacy values does not clear the marker (or is rejected) | commit omits legacy allergy → marker not cleared (or commit rejected) |
| NR4 | `reconcile_legacy_food_preferences` with no row returns `no_current_document` (or `legacy_no_current_document`) | reconciliation: no row → no_current_document; no row created; no marker cleared |
| NR5 | Lost response after first commit: retry returns stored `committed`; one revision | retry: stored committed response; revision stays 1; marker stays null |
| NR6 | Sign-out during review: draft preserved; marker preserved; sign-back-in re-continues | sign-out → draft frozen; marker preserved; sign-in → legacy_change_pending again; draft restored |
| NR7 | Another legacy write during review (before first commit): marker re-set if written values do not supersede | legacy write adds allergen user did not confirm → marker re-set after commit attempt |
| NR8 | Claim suppresses while marker exists, no row (`missing_preferences`) | claim: missing_preferences; no ledger row |

---

## 7. Updated B0.8.2 rows affected by B0.8.6 corrections

These B0.8.2 rows are updated by the B0.8.6 corrections; the corrected expectation is listed.

| B0.8.2 ID | Correction | Updated expectation |
|---|---|---|
| C13 | Outbox re-read was from a possibly-stale in-memory copy | re-read is from IndexedDB before send; `acked`/`failed`/`discarded` not sent (BR3) |
| C14 | `sending` reset after threshold (unchanged) | unchanged, but now only applies to IndexedDB records (BR8) |
| M3 | Acked not re-sent (unchanged in intent) | re-read is from IndexedDB, not in-memory; resurrection case does not occur on IndexedDB (BR3, BR10) |
| M6 | Lease fallback (unchanged in intent) | lease fallback removed as outbox authority; two tabs may both send; server idempotency absorbs duplicate (BR11) |
| C36 | `preference_exists` adopt, no guard (unchanged in intent) | creation case C requires account `missing`; `legacy`-class states defer (AR1–AR4) |
| U66 | `synced` when baseline equals server (unchanged) | `synced` also requires authored cleared when a matching commit applied (LR1, LR11) |

---

## 8. Acceptance gates (updated)

| Gate | Required evidence |
|---|---|
| Outbox corrected | BR1–BR18 green; O1–O15 green; M1–M10 green (with M3/M6 updated) |
| Adoption corrected | AR1–AR14 green; C36 updated; adoption state machine matches B0.8.6 Adoption §3.5 |
| Authored lifecycle corrected | LR1–LR20 green; U66 updated; sync-state derivation matches B0.8.6 Adoption §2 |
| Hash corrected | HC1–HC9 green; B0.8.4 §5.1–§5.6 examples all 64 hex |
| No-row reconciliation corrected | NR1–NR8 green; B0.8.4 §5.3 no-row outcome added |

No test in this matrix was executed in this phase. This matrix is a specification that updates the B0.8.2 and B0.8.4 matrices for the B0.8.6 corrections.

---

## 9. Condition-to-test coverage

Every condition and finding must be falsifiable. This table maps each to the tests that would fail if the correction were absent.

| Item | Primary tests | Would fail if the correction were absent |
|---|---|---|
| **P1 / V-04** | BR1–BR4, BR8–BR15 | A localStorage outbox, a nonce-based "CAS", or an in-memory authoritative copy would pass some rows but fail BR3/BR4 (re-read from IndexedDB within one transaction) and BR10 (resurrection). |
| **P2 / V-09** | AR1–AR7, AR11 | Case E creating revision 1 from a guest draft passes AR4 only; it fails AR1–AR3 (no creation against `legacy`-class reads) and AR11 (no adoption path clears the marker). |
| **P3 / V-10** | LR1–LR7, LR11, LR12 | Without the reset, LR1 fails (`authored` stays true), LR11 fails (`isEmptyDraft` stays false), and LR12 reproduces the spurious adoption conflict. LR2/LR3 guard against over-correction (clearing `authored` when the user edited during flight). |
| **P4 / V-11** | HC1, HC7, HC8, HC9 | A 63-character example fails HC1/HC9 by inspection. HC7 guards the opposite error: rejecting a well-formed illustrative value. |
| **V-12** | NR1–NR8 | Without the no-row path, NR4 fails (the RPC either creates a row or leaves the outcome undefined) and NR2/NR3 fail (the marker clears regardless of whether the values supersede the legacy write). |

### 9.1 Tests that must fail for the right reason

Three rows above are **negative controls**: they exist to catch an over-correction, not an under-correction. A build that passes the positive rows and fails these is wrong in the opposite direction.

| ID | Guards against |
|---|---|
| LR2, LR3 | Clearing `authored` after a commit that the user's in-flight edit had already superseded (would discard a newer selection's authorship). |
| HC7 | Rejecting a 64-hex illustrative value because it is not the real digest (would break the contract's own validator). |
| NR3 | Clearing the marker on a creation that omits a legacy allergy (would re-open V-09 through the no-row path). |

### 9.2 Not covered here

The thirteen operational and product decisions in the Disposition document §7 have no tests in this matrix, because they are policy choices rather than behaviours. When each is decided, it acquires its own acceptance criterion at the stage named there.

A documentation matrix is not evidence that any behaviour works. Every row above is a plan.
