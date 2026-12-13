# RUCHI — Phase B0.8.2 Revised Test and Acceptance Matrix

## Regression Coverage for Every B0.8.1 Finding

Date: 2026-11-15<br>
Phase: B0.8.2<br>
Status: specification only. **No test was executed in this phase.**

Terms and reasons: `RUCHI_PHASE_B0_8_2_REVISED_ARCHITECTURE.md` §2, `REVISED_SECURITY_NOTIFICATION_DESIGN.md` §6.3.

---

## 0. Evidence rules

A test passes only when it ran, its assertions cover the stated property, its exit status was 0, and its prerequisites existed.

- A test file existing is not evidence.
- A mocked green test does not prove live RLS, CAS or push delivery.
- Browser tests must run in two independent contexts, not two tabs in one context, when the property is cross-device.
- Multi-tab tests must use two real tabs of the same origin sharing storage.
- Any test marked **L** requires a live Supabase project. None was available in this phase; all L rows are UNVERIFIED by definition until run.

---

## 1. Categories

| Prefix | Category | Environment |
|---|---|---|
| U | Unit / pure logic | Node, no database |
| D | Database integration | throwaway Postgres via `supabase/tests/verify-0008.sh` |
| R | RLS and privilege | throwaway Postgres, two users, `SET ROLE authenticated` |
| C | Client store and outbox | jsdom + fake storage / fake IndexedDB |
| M | Multi-tab and browser | real browser, two tabs |
| N | Notification integration | Postgres + stubbed push adapter |
| G | Migration and backfill | throwaway Postgres, applied twice |
| L | Live Supabase verification | real project, explicitly authorised |

---

## 2. Unit tests (U)

### 2.1 Payload validation

| ID | Case | Expected | Finding |
|---|---|---|---|
| U1 | `confirmed_none` + `[]` + confirm | accepted | — |
| U2 | `confirmed_none` + `["milk"]` | `confirmed_none_nonempty` | — |
| U3 | `confirmed_selection` + `[]` | `confirmed_selection_empty` | — |
| U4 | `confirmed_selection` + `["milk"]` + confirm | accepted | — |
| U5 | `needs_review` + any array | accepted, generation 0 | — |
| U6 | unknown id + requested confirmed | stored `unrecognized`, generation 0 | F-02 |
| U7 | non-string element | `allergen_id_invalid` | F-16 |
| U8 | 65 ids | `allergen_id_invalid` | — |
| U9 | id length 0 or 65 | `allergen_id_invalid` | — |
| U10 | duplicate ids | preserved, not deduped | — |
| U11 | missing diet | `diet_invalid` | — |
| U12 | confirmed status without `p_confirm` | `confirmation_required` | F-05 |
| U13 | `p_requested_status = "unrecognized"` | `status_invalid` | — |
| U14 | null mutation id | `mutation_id_required` | — |

### 2.2 Revision semantics (F-01)

| ID | Case | Expected |
|---|---|---|
| U20 | `expected_revision = null` | `expected_revision_invalid` |
| U21 | `expected_revision = -1` | `expected_revision_invalid` |
| U22 | `expected_revision = 2^53` | `revision_out_of_range` |
| U23 | `expected_revision = 0`, no row | documented as creation |
| U24 | `expected_revision = 0`, row exists | `preference_exists` |
| U25 | `expected_revision = 5`, row at 5 | documented as update |
| U26 | `expected_revision = 5`, row at 6 | `stale_expected_revision` |
| U27 | `expected_revision = 5`, no row | `no_current_document` |

### 2.3 Fingerprint and hash

| ID | Case | Expected | Finding |
|---|---|---|---|
| U30 | same payload twice | identical fingerprint | F-13 |
| U31 | allergy order changed | fingerprint changes | F-13 |
| U32 | `p_confirm` differs | fingerprint changes | — |
| U33 | `expected_revision` differs | fingerprint changes | — |
| U34 | content hash format | 64 lower-case hex | F-08 |
| U35 | hash ignores revision/timestamps | equal documents, equal hash | F-08 |
| U36 | canonical string is documented and matched by a fixture | fixture equality | F-13 |

### 2.4 Document shape (F-04)

| ID | Case | Expected |
|---|---|---|
| U40 | committed document passes `assertDocument` | pass |
| U41 | conflict `current` passes `assertDocument` | pass |
| U42 | key set equality across committed/resolved/conflict | identical |
| U43 | missing `createdAt` in a fixture | rejected by validator |
| U44 | timestamp without milliseconds | rejected |
| U45 | `conflictBlocked=false` with non-null `conflictBlockedAt` | rejected |
| U46 | hash of wrong length | rejected |

### 2.5 Legacy mapping

| ID | Legacy | Status | Generation |
|---|---|---|---|
| U50 | valid diet, `confirmed_none` + `[]` | confirmed_none | 1 |
| U51 | valid diet, `confirmed_selection` + known | confirmed_selection | 1 |
| U52 | missing marker | needs_review | 0 |
| U53 | mismatched marker/array | needs_review | 0 |
| U54 | unknown id | unrecognized | 0 |
| U55 | missing diet | needs_review | 0 |
| U56 | non-array allergies | needs_review | 0 |
| U57 | raw ids preserved exactly | exact strings | — |

### 2.6 Sync-state derivation (F-15)

| ID | Case | Expected |
|---|---|---|
| U60 | guest | `local` |
| U61 | queued record, request active | `syncing` |
| U62 | queued record, network-class error | `offline` |
| U63 | queued record, no error yet | `pending` |
| U64 | conflict set | `conflict` |
| U65 | storage write failed | `storage_unavailable` |
| U66 | baseline equals server | `synced` |

---

## 3. Database integration (D)

Harness: `supabase/tests/verify-0008.sh`, modelled on `verify-0006.sh` / `verify-local.sh`: throwaway Postgres, `local_emulation.sql`, migrations 0001→0008, two users, `SET ROLE authenticated` with `request.jwt.claim.sub`.

### 3.1 Structure and constraints

| ID | Check | Expected | Finding |
|---|---|---|---|
| D1 | tables exist | preference, mutation, registry, meta, settings, audit, suppression | — |
| D2 | RLS enabled | all client-visible tables | — |
| D3 | `content_hash` length 32 | rejected by check | F-08 |
| D4 | `content_hash` 64 lowercase hex | accepted | F-08 |
| D5 | non-string element | rejected by table check | F-16 |
| D6 | `confirmed_none` with non-empty array | rejected by table check | — |
| D7 | `conflict_blocked=true` with null timestamp | rejected | F-18 |
| D8 | `conflict_blocked=false` with timestamp | rejected | F-18 |
| D9 | guard `CHECK` does not block the conflict update | conflict update succeeds atomically | F-18 |
| D10 | dedup key blank in ledger | rejected | F-10 |

### 3.2 Creation and revision (F-01)

| ID | Setup | Expected |
|---|---|---|
| D20 | no row, expected 0 | revision 1, committed, guard false |
| D21 | no row, expected 4 | `no_current_document`, `current` null, no row |
| D22 | two sessions, expected 0, concurrent | exactly one revision 1, one `preference_exists` |
| D23 | row at 1, expected 0 | `preference_exists`, **guard still false** |
| D24 | row at 1, expected 0 | client adopt path produces no conflict state |
| D25 | row at 4, expected 4 | revision 5 |
| D26 | row at 4, expected 3 | `stale_expected_revision`, guard true, values unchanged |
| D27 | row at 4, expected 5 | `stale_expected_revision` |
| D28 | expected null | `expected_revision_invalid`, row untouched |
| D29 | expected 2^53 | `revision_out_of_range` |
| D30 | `expected` omitted from the call | function does not resolve; error, no row |

### 3.3 Conflict payload (F-04)

| ID | Check | Expected |
|---|---|---|
| D35 | conflict `current` key set | equals document key set |
| D36 | conflict `current.createdAt` | present and non-null |
| D37 | conflict `current.lastMutationId` | present (null on first row) |
| D38 | conflict `current.conflictBlockedAt` | non-null when guard true |
| D39 | conflict does not change `revision` or values | exact prior values |
| D40 | `preference_exists` leaves `conflict_blocked_at` null | null |

### 3.4 Idempotency

| ID | Setup | Expected |
|---|---|---|
| D45 | same id + payload, committed twice | one revision, identical response |
| D46 | same id + payload, conflict twice | identical conflict response |
| D47 | same id, different payload | `mutation_reused`, no write |
| D48 | same id different payload after a commit | no revision change |
| D49 | same id for two users | independent |
| D50 | receipt for a `resolved` outcome replays | identical response, `resolution` preserved |
| D51 | replay after simulated restart | identical response |

### 3.5 Resolution (F-06)

| ID | Setup | Expected |
|---|---|---|
| D55 | guard true, `use_server`, expected = current | revision +1, guard false, generation preserved |
| D56 | guard true, `use_local`, confirmed + confirm | revision +1, generation 2, guard false |
| D57 | guard true, `use_local` without confirm | `confirmation_required`, guard unchanged |
| D58 | guard true, expected stale | `stale_expected_revision`, guard still true |
| D59 | `use_server` with expected 0 | `expected_revision_invalid` |
| D60 | `use_server` when current is `needs_review` | revision +1, status stays needs_review, generation 0 |
| D61 | `use_server` on a generation-2 row | generation still 2 (no phoney re-confirmation) |
| D62 | resolution replay | identical response, one revision increment |

### 3.6 Legacy-write trigger (F-03)

| ID | Setup | Expected |
|---|---|---|
| D70 | authenticated updates `extras.allergies` | marker set to now() |
| D71 | authenticated updates `diet_preference` | marker set |
| D72 | authenticated rewrites `extras` with identical food keys | marker unchanged |
| D73 | authenticated updates display name only | marker unchanged |
| D74 | client sends `food_preferences_legacy_written_at = null` with a food change | marker set anyway |
| D75 | RPC commit writes the mirror | marker cleared, not set |
| D76 | authenticated INSERT of a new profile | no marker (no prior authority) |
| D77 | trigger fires when `extras` is replaced wholesale | marker set |
| D78 | marker newer than `updated_at` | claim rejects `legacy_change_pending` |

### 3.7 Registry (F-09)

| ID | Setup | Expected |
|---|---|---|
| D80 | seed contains the ten canonical ids | exact match with `src/lib/food/allergens.ts` |
| D81 | registry id retired | `is_known_food_allergen` false; claim `unknown_allergen` |
| D82 | `current_version` bumped, `requires_reconfirmation = true` | claim rejects `registry_reconfirmation_required` |
| D83 | confirmation stamps `registry_version` | equals `current_version` |
| D84 | `requires_reconfirmation = false` | version mismatch alone does not suppress |

### 3.8 Claim (F-01, F-02, F-10)

| ID | Setup | Expected |
|---|---|---|
| D90 | valid row, matching revision | claimed, one ledger row |
| D91 | expected revision null | `expected_revision_invalid`, no ledger row |
| D92 | expected revision 0 | `expected_revision_invalid` |
| D93 | expected revision stale | `preference_revision_changed`, no row |
| D94 | dedup key null | `dedup_key_invalid`, no row |
| D95 | dedup key blank | `dedup_key_invalid`, no row |
| D96 | same dedup key twice | second `duplicate`, one row |
| D97 | two concurrent claims, same key | exactly one row |
| D98 | `confirmed_none` with non-empty array (service-role write) | `preferences_not_eligible` |
| D99 | `confirmed_selection` with empty array | `preferences_not_eligible` |
| D100 | non-string element | `preferences_malformed` |
| D101 | retired id in a confirmed row | `unknown_allergen` |
| D102 | generation below threshold | `preferences_not_eligible` |
| D103 | guard true | `preference_conflict` |
| D104 | diet null | `diet_unavailable` |
| D105 | no row | `missing_preferences` |
| D106 | legacy write newer than revision | `legacy_change_pending` |
| D107 | every rejection writes a suppression counter | counter +1 per reason |

---

## 4. RLS and privilege (R)

| ID | Check | Expected | Finding |
|---|---|---|---|
| R1 | A reads own preference row | 1 row | — |
| R2 | B reads A's row | 0 rows | — |
| R3 | A inserts directly | denied | — |
| R4 | A updates directly | denied | — |
| R5 | A deletes directly | denied | — |
| R6 | A reads the mutation ledger | denied | — |
| R7 | A reads the registry | allowed | — |
| R8 | A writes the registry | denied | — |
| R9 | A reads registry meta or settings | denied | F-09 |
| R10 | `anon` executes either client RPC | denied | — |
| R11 | `authenticated` executes the claim | denied | F-01 |
| R12 | A cannot act as B through the RPC | `auth.uid()` is A; no user parameter | — |
| R13 | A cannot set the legacy marker to null to evade | trigger overrides (also D74) | F-03 |
| R14 | A cannot read another user's suppression counters | denied | F-14 |
| R15 | service role reads all rows | allowed | — |

---

## 5. Client store and outbox (C)

### 5.1 Durable outbox (F-07)

| ID | Case | Expected |
|---|---|---|
| C1 | offline edit | record written, state `pending`/`offline` |
| C2 | reload | record and draft restored |
| C3 | reconnect | same mutation id sent |
| C4 | timeout after commit | same id returns committed, one revision |
| C5 | timeout before commit | one commit |
| C6 | auth expiry | paused, record preserved |
| C7 | sign-out with a queued record | frozen, not sent under guest |
| C8 | sign back in | resumes |
| C9 | A→B | A's record never sent |
| C10 | A's response arrives while B is active | discarded, record left in A |
| C11 | delete account | records and meta purged |
| C12 | corrupt outbox record | discarded, draft kept, user informed |
| C13 | record marked `acked` then a stale tab sends again | re-read prevents send |
| C14 | `sending` record left by a crash | reset to `queued` after threshold |
| C15 | FIFO | a later record is not sent before an earlier one settles |

### 5.2 Storage failure (F-12)

| ID | Case | Expected |
|---|---|---|
| C20 | `QuotaExceededError` on record write | `storage_unavailable`, not "saved" |
| C21 | storage missing entirely | `storage_unavailable`, edit blocked or explicit memory-only |
| C22 | memory-only accepted, then reload | change gone, and the UI said so |
| C23 | storage recovers | user may retry, no silent transition |

### 5.3 Conflict resolution

| ID | Case | Expected |
|---|---|---|
| C25 | stale commit | both copies preserved |
| C26 | `use_server` | draft discarded only after acknowledgement |
| C27 | `use_local` | commit against current revision |
| C28 | resolution conflicts again | server copy refreshed, draft kept |
| C29 | crash during conflict | panel restored |
| C30 | no union/intersection function exists | static check |
| C31 | resolution clears the guard | verified via D55/D56 |

### 5.4 Adoption and accounts

| ID | Case | Expected |
|---|---|---|
| C35 | guest → created, server rev 0 | commit revision 1 |
| C36 | guest → created, server rev 4 | `preference_exists`, adopt, no guard |
| C37 | guest → linked | no adoption, "not applied to this account" copy shown |
| C38 | adopted partition | records and meta preserved |
| C39 | adoption source release failure | adoption fails, source remains |

---

## 6. Multi-tab browser (M)

| ID | Case | Expected | Finding |
|---|---|---|---|
| M1 | A has a queued record, B writes an unrelated field | record survives | F-07 |
| M2 | A has a queued record, B writes the envelope twice | record survives | F-07 |
| M3 | A acked, B re-sends from a stale copy | re-read prevents the send | F-07 |
| M4 | both tabs send at the same base | one commit, one conflict | — |
| M5 | Web Locks available | single sender | — |
| M6 | Web Locks unavailable, lease gap | both may send; server idempotency makes it harmless | F-07 |
| M7 | BroadcastChannel delayed or absent | correctness unaffected | F-07 |
| M8 | tab closed mid-send, reopened | `sending` reset, record resent | F-07 |
| M9 | two tabs, one edits the draft | draft is last-writer-wins; no record lost | F-07 |
| M10 | IndexedDB unavailable, localStorage fallback | per-mutation keys, no clobbering | F-07 |

---

## 7. Notification integration (N)

| ID | Case | Expected | Finding |
|---|---|---|---|
| N1 | confirmed, generation ≥ threshold, no guard, no legacy write | eligible | — |
| N2 | generation below threshold | suppressed | F-05 |
| N3 | `needs_review` | suppressed | — |
| N4 | `unrecognized` | suppressed | — |
| N5 | missing row | suppressed | — |
| N6 | malformed array | suppressed (`preferences_malformed`) | F-02 |
| N7 | read error | suppressed | — |
| N8 | guard true | suppressed | — |
| N9 | expected revision null | suppressed, no ledger row | F-01 |
| N10 | expected revision 0 | suppressed | F-01 |
| N11 | stale expected revision | suppressed | F-01 |
| N12 | retired allergen | suppressed (`unknown_allergen`) | F-02 |
| N13 | `confirmed_none` with non-empty array | suppressed | F-02 |
| N14 | `confirmed_selection` with empty array | suppressed | F-02 |
| N15 | legacy write newer than revision | suppressed (`legacy_change_pending`) | F-03 |
| N16 | legacy write older than revision | eligible | F-03 |
| N17 | null dedup key | suppressed, no row | F-10 |
| N18 | duplicate dedup key | no second send | — |
| N19 | scheduled run and check-now | identical gate | — |
| N20 | newer revision immediately before the claim | no send | — |
| N21 | newer revision immediately after the claim | documented residual; nothing recalled | — |
| N22 | rejection increments exactly one counter | counter check | F-14 |
| N23 | two concurrent claims | one ledger row | — |
| N24 | service-role path cannot read the mirror for eligibility | static + D-code check | F-03 |

---

## 8. Migration and backfill (G)

| ID | Case | Expected | Finding |
|---|---|---|---|
| G1 | fresh apply 0001→0008 | clean | — |
| G2 | apply twice | idempotent, no error | — |
| G3 | partially created constraint set | migration aborts with a clear error | F-11 area |
| G4 | backfill no marker | rev 1 needs_review gen 0 | — |
| G5 | backfill valid `confirmed_none` | gen 1 | — |
| G6 | backfill valid `confirmed_selection` | gen 1 | — |
| G7 | backfill unknown id | unrecognized gen 0 | — |
| G8 | backfill null diet | needs_review gen 0, diet null | — |
| G9 | backfill malformed array | needs_review, raw intact in profiles | — |
| G10 | backfill rerun | `inserted_count = 0`, `existing_count = source` | F-11 |
| G11 | audit counts | inserted/existing/status counts exact | F-11 |
| G12 | audit contains no ids or arrays | schema check | — |
| G13 | backfill with a row already committed | not overwritten | — |
| G14 | backfill runs before CAS is enabled | `last_mutation_id` null everywhere | — |
| G15 | rollback: revoke RPC | data retained, reads still work | — |
| G16 | corrective recompute touches only rev 1 / no mutation rows | scoped update | — |

---

## 9. Live Supabase verification (L)

None of these was performed. Each requires an explicitly authorised project.

| ID | Case | Expected |
|---|---|---|
| L1 | RLS across two real accounts | isolation holds |
| L2 | concurrent CAS from two sessions | one winner |
| L3 | advisory lock under real load | no duplicate revision |
| L4 | trigger with a real PostgREST upsert | marker set |
| L5 | service-role claim from the route | claimed once |
| L6 | push adapter delivery | delivered, dedup respected |
| L7 | full generation-1 promotion flow | generation 2, eligible |
| L8 | legacy change flow end to end | suppressed, then resolved |
| L9 | migration duration at production volume | within the batched budget |

---

## 10. Acceptance gates

| Gate | Required evidence |
|---|---|
| Design approval | this matrix reviewed; every D/R/N row has an owner |
| Migration authoring | D1–D10, G1–G16 specified and runnable |
| CAS merge | D20–D30, R1–R15 green |
| Outbox merge | C1–C39, M1–M10 green |
| Notification enablement | N1–N24 green, plus L5 |
| Rollout stage 7 | N15/N16 green **and** D70–D78 green |
| Production confidence | L1–L9 green in a staging project |

No gate is satisfied by a document, a test file, or a mocked run.

---

## 11. Traceability: every finding has coverage

| Finding | Tests |
|---|---|
| F-01 | U20–U27, D20–D30, D91–D93, N9–N11 |
| F-02 | U6, D5, D98–D101, N6, N12–N14 |
| F-03 | D70–D78, D106, N15, N16, C37, S7 scenario |
| F-04 | U40–U46, D35–D40 |
| F-05 | U12, D55–D61, N2, M5, S9 scenario |
| F-06 | D55–D62, C25–C31 |
| F-07 | C1–C15, M1–M10 |
| F-08 | U34, U35, D3, D4 |
| F-09 | D80–D84, R9, N12 |
| F-10 | U7 area, D10, D94–D97, N17 |
| F-11 | G10–G12 |
| F-12 | C20–C23, U65 |
| F-13 | U30–U36 |
| F-14 | D107, N22 |
| F-15 | U60–U66 |
| F-16 | U7, D5 |
| F-17 | C37 |
| F-18 | D7–D9 |

---

## 12. What has not been proven

- No test in this document was executed.
- No database exists for D/R/N/G rows.
- No live project exists for L rows.
- Browser behaviour (M) is designed against IDB, Web Locks and BroadcastChannel semantics; no browser was driven.

Every claim in the B0.8.2 documents is therefore design plus inspection, not evidence.
