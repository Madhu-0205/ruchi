# RUCHI — Phase B0.8.4 Regression Test Matrix

## Coverage for V-01, V-02, V-03 and the Cross-Path Invariant

Date: 2026-11-15<br>
Phase: B0.8.4<br>
Status: specification only. **No test was executed in this phase.**

Terms: `RUCHI_PHASE_B0_8_2_REVISED_ARCHITECTURE.md` §2; reason codes `..._SECURITY_NOTIFICATION_DESIGN.md` §6.3 plus the B0.8.4 additions.

---

## 0. Rules

A test passes only when it ran, covered the property, exited 0, and had its prerequisites.

- A test file is not evidence.
- A mocked green test does not prove RLS, CAS or push.
- **A** rows (adoption) run in the client harness with a fake server that implements the documented outcomes; the database side of the same flow is covered by **D** rows.
- **X** rows are concurrency tests and require two real database sessions, not two sequential calls.
- Nothing below was executed.

---

## 1. Categories

| Prefix | Category | Environment |
|---|---|---|
| U | Unit / pure logic | Node, no database |
| A | Adoption flow (client state machine) | jsdom + fake server outcomes |
| D | Database integration | throwaway Postgres via `verify-0008.sh` |
| X | Concurrency | two sessions against throwaway Postgres |
| R | RLS and privilege | throwaway Postgres, two users |
| S | Serialization and schema | Node + database fixtures |
| N | Notification integration | Postgres + stubbed push adapter |
| L | Live Supabase | real project, authorised — none run |

---

## 2. V-01 — adoption and guest drafts

### 2.1 Draft authorship (U)

| ID | Case | Expected |
|---|---|---|
| U70 | new guest draft | `authored = false`, `origin = "none"` |
| U71 | user toggles one allergen | `authored = true`, `origin = "user"` |
| U72 | user clears selection to empty | still `authored = true` |
| U73 | server read into clean draft | `authored = false`, `origin = "server"` |
| U74 | envelope without a sync block normalises | `authored = false`, `origin = "none"` |
| U75 | adoption copies an authored guest draft | `authored` preserved as `true` |
| U76 | adoption copies an empty guest draft | `authored` stays `false` |
| U77 | `isEmptyDraft` ignores array length | empty array + `authored=true` is **not** empty |
| U78 | `isEmptyDraft` ignores base revision | base 0 + `authored=true` is **not** empty |

### 2.2 Adoption branches (A)

| ID | Case | Expected |
|---|---|---|
| A1 | empty guest + account `ok` | server document copied; no commit issued; no conflict state; guest partition released |
| A2 | empty guest + account `missing` | nothing adopted; no commit; partition released |
| A3 | authored guest + account `missing` | one commit with `expected_revision = 0`; revision 1 |
| A4 | authored guest + account `ok` | **adoption conflict**; zero RPC calls before the user acts |
| A5 | A4, user chooses keep account | guest draft discarded only after the confirmation step; no write |
| A6 | A4, user chooses keep device | `resolve_food_preference_conflict` with `use_local`, expected = account revision |
| A7 | A4, user chooses manual | draft edited, then `use_local`; submitted array equals the user's selection |
| A8 | A4 with guest `confirmed_selection` + account `confirmed_none` | both columns rendered; no union; confirmation required |
| A9 | A4 where both sides hold the same allergens | conflict still shown; one tap resolves |
| A10 | A4 with an unknown guest id | unresolved entry listed; confirmation blocked; commit not issued |
| A11 | user cancels at A4 | guest partition unchanged; draft intact; no RPC |
| A12 | `expected 0` races a row created after the read | `preference_exists` returned; client reclassifies with the same rule; authored draft → conflict, never discarded |
| A13 | response lost after A3 commit | same mutation id retried; one revision; partition released only after ack |
| A14 | account switch during A4 | no request under the new account; record remains under the guest key |
| A15 | storage unavailable during adoption | adoption does not proceed; `storage_unavailable`; guest partition intact |
| A16 | read unavailable during adoption | deferred; retry; no partial copy |

### 2.3 Database side of adoption (D)

| ID | Case | Expected |
|---|---|---|
| D110 | authored guest draft at `expected 0` with row at 4 | server returns `preference_exists`, `current` = rev 4, guard **false** |
| D111 | same, then `use_local` at rev 4 | revision 5 with the guest values |
| D112 | `expected 0` with row, empty guest (no RPC) | no row change; nothing to assert server-side |
| D113 | `expected 0`, no row | revision 1 (creation unchanged) |
| D114 | `preference_exists` twice | second returns the first stored response; guard still false |

---

## 3. V-02 — conflict payload consistency

### 3.1 Serialization (S)

| ID | Case | Expected |
|---|---|---|
| S1 | committed document key set | exactly 14 keys |
| S2 | conflict `current` key set | exactly 14 keys |
| S3 | resolved document key set | exactly 14 keys |
| S4 | all three key sets identical | identical |
| S5 | `conflictBlocked=true` ⇒ `conflictBlockedAt` non-null and parseable | pass |
| S6 | `conflictBlocked=false` ⇒ `conflictBlockedAt` null | pass |
| S7 | timestamp format | `YYYY-MM-DDTHH:MM:SS.sssZ` |
| S8 | `contentHash` format | 64 lower-case hex |
| S9 | nullable fields are present as `null`, never omitted | `diet`, `lastMutationId`, `conflictBlockedAt` present |
| S10 | no extra keys | validator rejects a fixture with one extra key |

### 3.2 Database (D)

| ID | Case | Expected |
|---|---|---|
| D120 | stale commit | returned `current` deep-equals the committed row (all 14 fields) |
| D121 | stale commit, `conflictBlockedAt` | equals `now()` at first detection |
| D122 | second stale commit | `conflictBlockedAt` unchanged from D121 |
| D123 | `preference_exists` | `conflictBlocked=false`, `conflictBlockedAt=null` in the payload |
| D124 | guard update + receipt in one transaction | both present, or neither after a forced failure |
| D125 | forced failure after the guard update | no guard, no receipt (rollback verified) |
| D126 | snapshot of the committed row equals the receipt JSON | deep equal |

### 3.3 Client validation (U)

| ID | Case | Expected |
|---|---|---|
| U80 | payload with `true`/`null` pair | rejected by validator |
| U81 | payload missing `createdAt` | rejected |
| U82 | payload with 15 keys | rejected |
| U83 | payload with an unparseable timestamp | rejected |
| U84 | three malformed responses in a row | record `failed` with `malformed_response`; no fourth attempt |
| U85 | malformed then valid | applies the valid one; state recovers |
| U86 | repeated stale conflict from the same mutation id | identical payload each time; no state churn |

---

## 4. V-03 — legacy marker and reconciliation

### 4.1 Commit and resolution against a pending marker (D)

| ID | Case | Expected |
|---|---|---|
| D130 | ordinary commit with a pending marker | succeeds, revision +1, marker **still set** |
| D131 | `use_server` with a pending marker | `invalid` / `legacy_review_required`; revision, guard and marker unchanged |
| D132 | `use_local` with a pending marker, no token | `legacy_review_required`; nothing changed |
| D133 | `use_server` with no marker | succeeds; guard cleared; generation preserved |
| D134 | `use_local` with no marker | succeeds as an ordinary resolution |

### 4.2 Reconciliation (D)

| ID | Case | Expected |
|---|---|---|
| D140 | reconciliation with the current token | revision +1, marker null, generation 2 when `p_confirm` |
| D141 | reconciliation with a stale token | `legacy_changed_since_review`; marker unchanged; revision unchanged |
| D142 | reconciliation when the marker is null | `invalid` / `no_legacy_change` |
| D143 | reconciliation, `p_confirm` false, confirmed status | `confirmation_required` |
| D144 | reconciliation with an unknown id in the payload | `allergen_id_invalid` for a non-string; `unrecognized` for a valid-but-unknown id |
| D145 | reconciliation replay with the same mutation id | identical response; one revision |
| D146 | reconciliation clears the marker in the same transaction as the revision | after a forced failure, neither changed |
| D147 | reconciliation writes the mirror | `extras.allergies` equals the reviewed array |
| D148 | reconciliation preserves unknown ids it was asked to keep | unknown id remains in the array if the payload contains it |

### 4.3 Concurrency (X)

| ID | Case | Expected |
|---|---|---|
| X1 | legacy write commits before the reconciliation locks | `legacy_changed_since_review` |
| X2 | legacy write attempts during the reconciliation transaction | blocks until commit, then re-sets the marker; account suppressed again |
| X3 | two reconciliations concurrently | one succeeds; the other sees a stale revision or `no_legacy_change` |
| X4 | reconciliation and a claim concurrently | serialised; claim either suppressed (before) or eligible on the new revision (after) |
| X5 | reconciliation and an ordinary commit concurrently | one wins; the other conflicts on the revision |

### 4.4 Notification interaction (N)

| ID | Case | Expected |
|---|---|---|
| N30 | claim with a pending marker | `legacy_change_pending`; no ledger row |
| N31 | claim after a reconciliation | eligible; one ledger row |
| N32 | claim while a reconciliation is in flight | serialised; no eligibility from a partially applied state |
| N33 | claim after a `use_server` that was rejected | still suppressed |
| N34 | suppression counter increments for `legacy_change_pending` | counter +1 |

### 4.5 Client (A/C)

| ID | Case | Expected |
|---|---|---|
| C50 | `legacy_change_pending` read | review panel; legacy values offered as the draft, marked unconfirmed |
| C51 | review panel confirm | reconciliation called with the displayed `legacyWrittenAt` token |
| C52 | `legacy_changed_since_review` | panel refreshes with new legacy values; draft edits preserved |
| C53 | reconciliation response lost | same id retried; panel closes only on ack |
| C54 | `use_server` attempted while pending (stale UI) | server rejects; client routes to the review panel instead of retrying |
| C55 | unknown id in the legacy values | listed as unresolved; confirmation blocked |

---

## 5. Cross-path invariant tests

Each row must demonstrate that the path cannot (a) discard authored allergy information, (b) bypass the revision check, or (c) clear an unresolved marker.

| ID | Path | Assertion |
|---|---|---|
| I1 | create | no marker clear; revision assigned; no discard |
| I2 | ordinary commit | marker preserved; draft preserved on failure |
| I3 | stale conflict | zero value change; both copies persisted |
| I4 | `use_server` | rejected while pending; otherwise no user data touched |
| I5 | `use_local` | revision checked; no marker clear without token |
| I6 | adoption empty | no write; nothing authored to lose |
| I7 | adoption authored + no row | creation; guest draft released only after ack |
| I8 | adoption authored + row | conflict; nothing sent before the user chooses |
| I9 | reconciliation | atomic clear; token matched |
| I10 | sign-out mid-flight | no cross-account send; record retained |
| I11 | crash between write and response | same mutation id; one revision |
| I12 | backfill | never sets generation 2; never clears a marker |

---

## 6. RLS and privilege additions (R)

| ID | Check | Expected |
|---|---|---|
| R20 | `authenticated` executes `reconcile_legacy_food_preferences` | allowed |
| R21 | `anon` executes it | denied |
| R22 | a user reconciles another user's marker | impossible: `auth.uid()` only, no user parameter |
| R23 | `authenticated` writes `food_preferences_legacy_written_at` directly to null | trigger overrides (pre-existing D74) |
| R24 | `authenticated` reads registry meta or settings via the reconciliation path | not exposed |

---

## 7. Traceability

| Defect | Tests |
|---|---|
| V-01 | U70–U78, A1–A16, D110–D114 |
| V-02 | S1–S10, D120–D126, U80–U86 |
| V-03 | D130–D148, X1–X5, N30–N34, C50–C55 |
| Cross-path invariant | I1–I12 |
| Privilege surface | R20–R24 |

---

## 8. Execution status

| Category | Rows | Executed |
|---|---|---|
| U | 9 (V-01) + 7 (V-02) = 16 | 0 |
| A | 16 | 0 |
| D | 5 + 7 + 19 = 31 | 0 |
| X | 5 | 0 |
| S | 10 | 0 |
| N | 5 | 0 |
| C | 6 | 0 |
| R | 5 | 0 |
| I | 12 | 0 |
| L | 0 specified here; earlier phases specified 9 | 0 |

No test was run. No database, browser or Supabase project was used. Every row above is a specification for a future authorised implementation.
