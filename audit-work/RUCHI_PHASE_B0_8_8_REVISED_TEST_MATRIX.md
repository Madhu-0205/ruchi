# RUCHI — Phase B0.8.8 Revised Test Matrix

## Test Specifications for the Corrected Preference Architecture

Date: 2026-11-19<br>
Phase: B0.8.8 — **specifications only. No test was run, no SQL executed, no browser driven.**<br>
Standing: normative for test coverage. Supersedes `RUCHI_PHASE_B0_8_6_UPDATED_TEST_MATRIX.md` where rows conflict; the B0.8.6 rows remain historical and are mapped in §1.2.<br>
Companions: `RUCHI_PHASE_B0_8_8_REVISED_DATABASE_DESIGN.md`, `…REVISED_API_OUTBOX_DESIGN.md`, `…REVISED_SECURITY_NOTIFICATION_DESIGN.md`

---

## 1. Structure

### 1.1 Prefixes (RF-07 closed)

| Prefix | Area | Count |
|---|---|---|
| `LG-` | Legacy preservation / RF-01 | 10 |
| `OB-` | Outbox, crash, multi-tab | 12 |
| `AD-` | Adoption and guest-draft surfacing | 9 |
| `CF-` | Conflict and resolution | 6 |
| `HS-` | Hash | 13 |
| `NT-` | Notification eligibility and claim | 6 |
| `NC-` | Negative controls | 8 |

Every identifier in this document is globally unique. No identifier is reused with a second meaning anywhere in the B0.8.8 set.

### 1.2 Mapping from the colliding B0.8.6 identifiers

| Old identifier | Old meaning | Resolves to |
|---|---|---|
| FINAL §1.9 `BR1…BR18` | P1 platform regression rows | `P1-BR1…P1-BR18` (historical label; superseded by `OB-` rows below) |
| Matrix §2 `BR1…BR18` | Outbox behaviour rows | `OB-01…OB-18` |
| Matrix `AR1…AR14` | Adoption rows | `AD-01…AD-14` (the nine retained here plus the historical remainder) |
| Matrix `LR1…LR20` | Legacy review rows | `LG-01…LG-10` plus historical remainder |
| Matrix `HC1…HC9` | Hash rows | `HS-01…HS-13` (`HC6` is withdrawn — see HS-02) |
| Matrix `NR1…NR8` | No-row reconciliation | `LG-01…LG-05`, `LG-09`, `LG-10` |
| Matrix `O1…O15` | Outbox unit rows | `OB-` equivalents |

`HC6` is **withdrawn**, not renamed: it asserted that `null` and `''` diet must hash differently under an encoder that made them identical (RF-03). Its replacement is `HS-02`, which asserts the same distinction under an encoder that supports it.

### 1.3 Reading the rows

Each row states preconditions, actions, the expected database state, the expected local state, the expected notification eligibility, the expected idempotency behaviour, and the invariant protected. "Eligible" means the predicate in `…REVISED_SECURITY_NOTIFICATION_DESIGN.md` §3.1 is true; "suppressed" means at least one conjunct is false and the claim is refused.

## 2. Required scenarios — legacy preservation (`LG-`)

| ID | Preconditions | Actions | Expected DB state | Expected local state | Eligibility | Idempotency | Invariant |
|---|---|---|---|---|---|---|---|
| LG-01 | Marker set, no row, legacy `["peanut"]` | Commit `diet=vegetarian, allergies=[]`, no `legacyRemoved` | **No write.** No row; mirror unchanged; marker unchanged | Draft retained; `legacy_preservation_required` shown with `missingAllergens=["peanut"]` | Suppressed | Replay returns the same refusal; still no write | I3, I15 |
| LG-02 | Marker set, no row, legacy `["peanut"]` | Commit `allergies=["peanut"]`, confirm | Row rev 1, `legacy_marker_ack = <marker>`, `legacy_removed=[]`; mirror allergies `["peanut"]`; marker `null` | Draft clean; `authored=false`, `origin="server"` | Eligible if generation satisfied | Replay returns stored `committed`, one revision | I3, I4, I6 |
| LG-03 | Marker set, row at rev 1 with `["peanut"]` | Commit `allergies=[]` with `legacyRemoved` omitted | **No write**; rev stays 1; marker unchanged | Draft retained, error shown | Suppressed | Replay refuses again | I3, I15 |
| LG-04 | Marker set, row at rev 1 `["peanut"]` | Commit `allergies=[]`, `legacyRemoved=["peanut"]` | Row rev 2, `legacy_removed=["peanut"]`, `legacy_marker_ack=<marker>`; marker `null` | Clean draft | Eligible if confirmed | Replay returns `committed`, no rev 3 | I3, I15 |
| LG-05 | Marker set, legacy `["peanut"]` | Attempt `update profiles set food_preferences_legacy_written_at=null` outside the mirror path | Trigger re-sets the marker; statement's null is overwritten | n/a | Suppressed | n/a | I3, I11 |
| LG-06 | Marker set, legacy `["peanut"]` | Forge the mirror path: set the GUC, attempt the clear with `legacy_marker_ack` absent from the row | Trigger raises `23514`; transaction rolls back | n/a | Suppressed | Retry raises again | I3, I11 |
| LG-07 | Marker set, row being committed | Concurrent legacy write lands between the snapshot and the mirror write | Marker CAS matches 0 rows → serialization failure → full rollback; no revision, no clear | Draft retained as with any transient failure | Suppressed | Retry re-reads the new marker and re-evaluates | I3, I5 |
| LG-08 | Marker set, no row | Reconciliation succeeds, response lost; commit replayed | One revision; marker `null` once; `legacy_marker_ack` set | Draft clean after the replayed response | Eligible | Stored receipt returns identical document | I3, I6, I8 |
| LG-09 | Marker set, legacy `["peanut","khorisa"]` where `khorisa` is unregistered | Commit carrying both | Row with both ids, `allergy_status='unrecognized'`, generation 0, marker `null` | Unknown id shown as unsupported | **Suppressed** (`unrecognized`) | Replay returns same row | I15, I16 |
| LG-10 | Marker set, legacy `extras.allergies` malformed (string, not array) | Commit `allergies=[]` | Gate treats legacy as `[]` **but** the marker is not cleared unless the malformed value is explicitly acknowledged; malformed state surfaced for review | Error state; review required | Suppressed | Replay refuses again | I3, I15 |

`LG-10` is deliberately conservative: a malformed legacy value is **not** silently treated as empty-and-therefore-satisfied. Where the implementation cannot interpret the legacy array, it must treat it as unresolved rather than as nothing. This is the one row whose exact mechanism depends on product judgement (see `…CLOSURE_REPORT.md` §4, risk R-3).

## 3. Outbox and crash (`OB-`)

| ID | Preconditions | Actions | Expected DB state | Expected local state | Eligibility | Idempotency | Invariant |
|---|---|---|---|---|---|---|---|
| OB-01 | Clean account | Save a preference | One revision | Record `acked`, `ackedRevision` set; `highestAckedSeq` = its `seq` | Per predicate | One revision for one `mutationId` | I6, I7 |
| OB-02 | Record `acked` (`seq=n`) | Stale tab writes the same record back to `queued`, then reloads | Unchanged | Record discarded after load (`seq <= highestAckedSeq`); **no RPC sent** | Unchanged | No duplicate | I6, I7 |
| OB-03 | Record `acked`, stale tab writes `queued` and sends anyway (highestAckedSeq forced low) | Send | Unchanged | Server returns recorded outcome; record re-acked | Unchanged | Same `mutationId` → no second revision | I6 |
| OB-04 | Save splits into r1 (document) and r2 (follow-on edit) | Crash **between** ack and follow-on enqueue | One revision | On reload r2 exists, because it was created in the ack transaction | Per predicate | r2 sends once | I7 |
| OB-05 | Same as OB-04, but the ack transaction aborts on quota | Reload | One revision (r1 committed server-side earlier) | Draft still `draftDirty`; a **new** record with a fresh id is created at the current revision | Unchanged | New id, same revision → no duplicate | I7 |
| OB-06 | Response lost after a successful commit | Replay same `mutationId` | One revision | Record acked from the stored response | Unchanged | Identical response, no new revision | I6 |
| OB-07 | Receipt purged (beyond O1) | Replay the old `mutationId` | Unchanged | `failed`/`receipt_expired`; draft retained; user offered a fresh commit | Unchanged | Never re-applied | I6 |
| OB-08 | `sending` record, app killed | Reload after 60 s | Unchanged | Reset to `queued`, same id; retry safe via receipt | Unchanged | Same id, no duplicate | I6, I7 |
| OB-09 | Two tabs, same record queued | Both send simultaneously | One revision (or one commit + one conflict) | Losing tab applies the outcome it receives | Per predicate | Receipt absorbs | I6 |
| OB-10 | IndexedDB unavailable | Attempt a save | Unchanged | `storage_unavailable`; **no record**; explicit warning; never "saved" | Unchanged | n/a | I7 |
| OB-11 | Account A has queued records; switch to B | B signs in and syncs | A's rows untouched | A's records never enumerated or sent under B; mid-flight A response discarded | B per B's predicate | No cross-account apply | I6, I11 |
| OB-12 | Recorded `schemaVersion` unsupported by the client build | Load the record | Unchanged | Not sent; `failed`/`unsupported_schema`; upgrade prompt; draft retained | Unchanged | No partial send | I6 |

## 4. Adoption and surfacing (`AD-`)

| ID | Preconditions | Actions | Expected DB state | Expected local state | Eligibility | Idempotency | Invariant |
|---|---|---|---|---|---|---|---|
| AD-01 | Guest draft; account `missing` | Sign in | Creation at rev 1 | Draft adopted verbatim; `baselineRevision` advanced | Per predicate | Running twice converges | I8 |
| AD-02 | Guest draft; account `legacy` | Sign in | **No row created**; marker untouched | Draft retained; deferral banner shown | Suppressed | Second attempt also defers | I3, I8 |
| AD-03 | Guest draft; account `present` | Sign in | Unchanged | Conflict flow offered; nothing adopted automatically | Unchanged | Re-opening the flow is idempotent | I8, I12 |
| AD-04 | Guest draft; account `unreadable` | Sign in | Unchanged | Deferral; retry offered; no creation | Suppressed | Retry is safe | I8 |
| AD-05 | Guest draft with an unknown id; account `missing` | Adopt and commit | Row with the unknown id, `unrecognized`, generation 0 | Unknown id flagged | Suppressed | Replay returns same row | I16 |
| AD-06 | Account switch mid-adoption | Switch before the first commit | No row for either account from the abandoned attempt | Draft stays with its partition | Unchanged | Re-running adoption converges | I8 |
| AD-07 | Guest draft; account `legacy`; user reviews | Complete review and commit | Row created at rev 1 only if the gate passes | Draft becomes the confirmed document | Per predicate | Replay safe | I3, I8 |
| AD-08 | Adoption conflict (both sides have intent) | Choose keep-account | Account document unchanged; guest draft discarded explicitly | Banner cleared | Unchanged | Repeat is a no-op | I12 |
| AD-09 | Retained guest draft; user signs into a linked account that does not adopt | Sign in | Unchanged | **Banner names the retained draft and offers Keep/Discard** (F-17 / RF-09) | Unchanged | Banner persists until acted on | I14 |

`AD-09` is the row that closes RF-09: it asserts *surfacing*, which no prior row did.

## 5. Conflict (`CF-`)

| ID | Preconditions | Actions | Expected DB state | Expected local state | Eligibility | Idempotency | Invariant |
|---|---|---|---|---|---|---|---|
| CF-01 | Row at rev 5; client expects 4 | Commit | No value change; `conflict_blocked=true`; rev stays 5 | Conflict payload rendered from `current`; draft retained | Suppressed | Replay returns same conflict | I5 |
| CF-02 | Row at rev 5; conflict resolved `use_server` | Resolve | Rev 6 with the authoritative values; guard cleared | Draft = server values; `authored=false` | Eligible if confirmed | Replay returns stored `resolved` | I5, I6 |
| CF-03 | Row at rev 5; conflict resolved `use_local` | Resolve with confirm | Rev 6 with local values; guard cleared | Draft clean | Eligible if confirmed | Replay returns stored result | I5, I6 |
| CF-04 | Conflict superseded by another writer before resolution | Resolve | New conflict; guard **stays set** | Second conflict rendered | Suppressed | Replay returns the second conflict | I5 |
| CF-05 | Creation while a row exists (expected 0) | Commit | No change; guard **not** set | `current` adopted as baseline | Unchanged | Replay returns `preference_exists` | I5 |
| CF-06 | Conflict unresolved, then a legacy write arrives | Old client edits allergies | Marker set in addition to the guard | Conflict still shown | Suppressed | n/a | I3, I5 |

## 6. Hash (`HS-`)

| ID | Preconditions | Actions | Expected DB state | Expected local state | Eligibility | Idempotency | Invariant |
|---|---|---|---|---|---|---|---|
| HS-01 | Any | Compute the digest of a fixed tuple twice | Same digest both times | Client digest equals server digest | n/a | Deterministic | I10 |
| HS-02 | `diet=null` vs `diet=''` | Encode both | Canonical strings differ (`diet:~` vs `diet:#0:`), therefore digests differ | Same | n/a | n/a | I10 |
| HS-03 | Same values, order `["milk","peanut"]` vs `["peanut","milk"]` | Encode | Digests differ | Same | n/a | n/a | I10 |
| HS-04 | `allergies=[]` vs `["peanut"]` | Encode | Digests differ | Same | n/a | n/a | I10 |
| HS-05 | `status='confirmed_none'` vs `'needs_review'` | Encode | Digests differ | Same | n/a | n/a | I10 |
| HS-06 | NULL status | Encode directly | Canonical string contains `status:~`; the RPC rejects the input as `status_invalid` | n/a | n/a | n/a | I10 |
| HS-07 | Duplicate ids `["peanut","peanut"]` | Commit | Rejected `allergen_duplicate`, no write | Error shown, draft retained | Unchanged | No retry | I10 |
| HS-08 | Same tuple, `hashVersion` 1 vs 2 | Compare | Incomparable; client compares the pair | No false drift reported | n/a | n/a | I10 |
| HS-09 | Diet containing `\|` | Encode | Length prefix keeps the frame unambiguous | Same | n/a | n/a | I10 |
| HS-10 | Unknown id present | Commit | `content_hash` computed over the stored tuple; status `unrecognized` | Same | Suppressed | Replay stable | I10, I16 |
| HS-11 | None | Unit-test `food_preference_legacy_gate` with carry / removal / neither | Returns `ok` true/false with `unacked` populated correctly | n/a | n/a | Pure function | I15 |
| HS-12 | None | Apply `^[0-9a-f]{64}$` to the §6.7 example | 64 characters, matches | n/a | n/a | n/a | I13, I14 |
| HS-13 | Fixed payload, throwaway Postgres | Compute, record, recompute after restart | Stable within the environment | Client matches | n/a | Deterministic | I10 |

**No digest value is asserted in this matrix.** HS-01/HS-13 record a value in the environment under test; HS-12 asserts only format. This is deliberate: no digest was computed in the phase that wrote these tests.

## 7. Notifications (`NT-`)

| ID | Preconditions | Actions | Expected DB state | Expected local state | Eligibility | Idempotency | Invariant |
|---|---|---|---|---|---|---|---|
| NT-01 | Marker set, row clean | Attempt a claim | Nothing claimed | Dispatch shows suppression | **Suppressed** | Re-attempt also suppressed | I4 |
| NT-02 | Marker set → cleared mid-selection | Claim after the clear | The candidate is re-evaluated in the claim statement | Dispatch reflects the committed state | Eligible iff all conjuncts hold | One claim per candidate | I4, I11 |
| NT-03 | Row eligible at selection; conflict appears before claim | Claim | Not claimed | Suppressed reason shown | Suppressed | Idempotent | I5 |
| NT-04 | Row contains an unknown id | Claim | Not claimed, reason `unrecognized` | Copy states the allergy is unsupported | Suppressed | Idempotent | I16 |
| NT-05 | Two workers claim the same candidate | Both claim | Exactly one claim row; counter incremented once | n/a | Eligible | One notification | I5 |
| NT-06 | Predicate error (e.g. registry read fails) | Claim | Not claimed | Fail-closed; no fallback to a stale document | **Suppressed** | Retry safe | I11 |

## 8. Negative controls (`NC-`)

Each row must **fail** when the named control is removed. A row that still passes with the control removed is not testing the control.

| ID | Control under test | Remove it and this must happen |
|---|---|---|
| NC-01 | The preservation predicate (§3.3) | `LG-01` writes a row that omits `peanut` and clears the marker |
| NC-02 | The marker CAS in the mirror `UPDATE` | `LG-07` clears the marker despite a concurrent write |
| NC-03 | The trigger's token check | `LG-06` commits the clear |
| NC-04 | The trigger's `legacy_marker_ack` lookup | `LG-06` commits the clear even with a correct token |
| NC-05 | `seq <= highestAckedSeq` discard | `OB-02` sends a duplicate RPC (server still safe — this is why OB-03 exists) |
| NC-06 | The atomic ack+enqueue transaction | `OB-04` loses the follow-on edit |
| NC-07 | The `unrecognized` derivation | `NT-04` claims on an unknown allergen |
| NC-08 | The marker-null conjunct in the claim predicate | `NT-01` claims for an unreviewed legacy account |

## 9. Structural gates

| Gate | Predicate |
|---|---|
| G-HASH | The only normative hash example is `…REVISED_API_OUTBOX_DESIGN.md` §6.7, and it is 64 lower-case hex |
| G-IDS | No test identifier in the B0.8.8 set is used twice |
| G-DECISIONS | The decision register contains exactly eleven entries |
| G-COUNTS | Every count in §1.1 matches the number of rows under its prefix |
| G-FROZEN | B0.8.1–B0.8.7 documents are byte-identical to their baseline |
| G-TRIGGER | No statement outside `…REVISED_DATABASE_DESIGN.md` §4 writes `food_preferences_legacy_written_at` |

## 10. Coverage statement

| Original group | Covered by |
|---|---|
| B0.8.6 `BR1…BR18` (outbox behaviour) | `OB-01…OB-12` |
| B0.8.6 `AR1…AR14` (adoption) | `AD-01…AD-09` plus the historical remainder for cases this phase did not restate |
| B0.8.6 `LR1…LR20` (legacy review) | `LG-01…LG-10` |
| B0.8.6 `HC1…HC9` (hash) | `HS-01…HS-13`; `HC6` withdrawn, replaced by `HS-02` |
| B0.8.6 `NR1…NR8` (no-row reconciliation) | `LG-01…LG-05`, `LG-08`, `LG-09`, `LG-10` |
| RF-01…RF-12 | `LG-01…LG-10`, `OB-02`, `OB-04`, `OB-12`, `HS-02`, `HS-07`, `AD-09`, `CF-01` |
| V-1…V-9 (`…B0_8_7_IMPLEMENTATION_GATE.md` §5) | V-1→`LG-01`/`NC-01`; V-2→`NT-05`/`OB-11`; V-3→`CF-01`; V-4→`OB-06`/`OB-07`; V-5→`AD-01`; V-6→`HS-01`/`HS-07`; V-7→`NT-02`; V-8→`OB-04`/`OB-08`; V-9→`HS-12` |

**Nothing here has been executed.** Every row is a specification for B0.9 and for the pre-production validations; none is evidence of behaviour.
