# RUCHI — Phase B0.8.5 Final Independent Review

## Verification of the B0.8.4 Corrections and the Complete Food-Preference Architecture

Date: 2026-11-15<br>
Phase: B0.8.5<br>
Mode: read-only final review<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`

Companion documents:

- `RUCHI_PHASE_B0_8_5_FINAL_FINDINGS_REGISTER.md`
- `RUCHI_PHASE_B0_8_5_IMPLEMENTATION_GATE.md`
- `RUCHI_PHASE_B0_8_5_CLOSURE_REPORT.md`

---

## 1. Method

For each correction I re-derived the behaviour from the contract rather than reading the rationale, then tried to break it with an interleaving, a state transition, or a payload the design itself would emit.

Evidence labels: **Inspected**, **Inferred**, **Tested** (none), **UNVERIFIED**.

Documents read: the eight B0.8, four B0.8.1, nine B0.8.2, four B0.8.3 and six B0.8.4 documents, cross-checked against `0001_ruchi_init.sql`, `0006_notification_ledger.sql`, `src/lib/auth/supabase-data.ts`, `src/lib/store/persistence/storage.ts`, `src/lib/store/persistence/envelope.ts`, `src/lib/notifications/pipeline.ts`, `src/components/screens/ProfileScreen.tsx`.

No SQL, test, browser or live project was used.

---

## 2. Headline

The three B0.8.3 blockers are **genuinely closed**. Each survived the attacks I could construct from the documents' own rules.

One B0.8.4 correction does **not** survive: the localStorage nonce "compare-and-set" is not atomic and cannot deliver the guarantee it claims. It is a bounded risk confined to the non-durable fallback, but the algorithm must not be implemented as written.

Four smaller gaps were found, all documentation-level: adoption of an account in `legacy` state can create a row that ignores the account's legacy food data; `authored` is never reset after a successful commit; one normative hash example is 63 characters, violating its own validator; and reconciliation behaviour with no existing row is undefined.

None of these is a safety defect in the three corrected paths. The architecture is ready for **controlled** implementation — stages 1–2 (schema and backfill) — once four document corrections land. Stages 5–7 remain gated on the product decision and on re-specifying the fallback.

---

## 3. V-01 — re-derived, and it holds

### 3.1 Authorship cannot be faked by omission

The design makes emptiness a property of the draft (`authored`), not of the revision. I looked for a path that could produce an authored guest state without `authored = true`:

| Path | Sets `authored`? | Attack |
|---|---|---|
| allergy toggle / removal | yes | — |
| diet change | yes | — |
| either confirmation action | yes | — |
| clearing all allergies to `[]` | yes (still authored) | an empty array is not an empty draft |
| server read into clean draft | sets `false` + `origin: "server"` | requires a read, which the guest never performs against an account |
| envelope normalisation | sets `false` + `origin: "none"` | the upgrade path |
| adoption copy | copies verbatim | preserves `true` |
| restore from a queue record | record payload, not draft | — |

**Inferred result:** a guest cannot reach adoption with user intent and `authored = false`, because every mutating UI path sets the flag and the two paths that clear it require either a server read (no account exists for a guest) or normalisation (which produces `origin: "none"`, i.e. a draft that never had user intent).

**Residual:** a modified client can lie about `authored`. That is not a security boundary; the server cannot see it, and the consequence of lying is only that the client discards its own data.

### 3.2 Persistence across restart and account switch

- `authored` lives in the draft inside the owner partition, so it survives restart.
- Adoption copies it into the account partition.
- Sign-out freezes the partition; the flag travels with the frozen draft.
- A restore from `localStorage`/IDB carries the draft object verbatim.

**Inferred:** preserved. **UNVERIFIED:** no browser was run.

### 3.3 Read before adopt

The sequence in `ADOPTION_AND_RECONCILIATION_DESIGN.md` §4.2 step 1 reads the account document before classification, and case D issues no RPC. That is the fix for the original defect: the client no longer uses `expected 0` to discover that a row exists.

`preference_exists` remains reachable only if a row appears between the read and the send. The reclassification rule (§4.5 transition `Sending → AdoptionConflict`) keeps the same protection in that race.

### 3.4 The eight scenarios

| # | Scenario | Result |
|---|---|---|
| 1 | Empty guest + existing preference | PASS — case A, no commit, no conflict |
| 2 | Dirty guest + existing preference | PASS — case D, both columns, no RPC before choice |
| 3 | Guest allergy edit + account `confirmed_none` | PASS — panel shows "No allergies confirmed"; keep-account needs a second confirmation |
| 4 | Guest confirmed selection + account confirmed selection | PASS — conflict even when identical; equality is not consent |
| 5 | Unknown allergen in guest draft | PASS — preserved, blocks confirmation, commit impossible |
| 6 | User cancels | PASS — `Cancelled → GuestActive`, partition untouched |
| 7 | Response lost | PASS — mutation id persisted before send; receipt returns the original |
| 8 | Account switch during adoption | PASS — `Abandoned`, record remains under the guest key |

### 3.5 One gap: adoption into a `legacy` account

Case E in §4.3 says: "treat account as having no document for adoption purposes". Combined with case C (authored + `missing` → create at revision 1), an authored guest draft adopted into an account whose state is `legacy` would **create** revision 1 and never surface the account's legacy allergy data.

`legacy` means no usable row exists while `profiles.extras` holds food data — precisely the state the backfill was meant to eliminate. Rollout ordering (backfill at stage 2, CAS at stage 5) makes it unlikely, but the design does not forbid it.

Recorded as **V-09** (MEDIUM). Correction: case E must defer, not create.

---

## 4. V-02 — re-derived, and it holds

| Check | Result |
|---|---|
| Payload from the committed row | PASS — `UPDATE ... RETURNING *` provides the post-update row |
| Exactly the documented keys | PASS — 14 literal keys in one `jsonb_build_object` |
| Guard pair cannot contradict | PASS — both copied from the same row; `coalesce` keeps a non-null timestamp once set |
| Table `CHECK` agrees with serializer | PASS — `(blocked and at is not null) or (not blocked and at is null)`, and the serializer emits exactly that pairing |
| Receipt stores the same JSON | PASS — the response variable is inserted |
| First-detection timestamp preserved | PASS — `coalesce(conflict_blocked_at, now())`; a repeat stale attempt does not move it |
| Repeat request returns the stored response | PASS — receipt lookup precedes any write |
| Malformed responses terminate | PASS — three retries, then `failed`/`malformed_response` |

### 4.1 Payload attacks

| Attack | Outcome |
|---|---|
| stale conflict where the row was already blocked | `conflictBlockedAt` = original time; pair consistent |
| `preference_exists` | `false` + `null`; consistent |
| success after a conflict | guard cleared, `null` timestamp |
| receipt replay | identical JSON, no recomputation |
| forced failure between guard update and receipt | whole transaction rolls back; no guard, no receipt |

### 4.2 One inconsistency in a normative example

§5.6's `contentHash` is **63 characters**:

```
7d1e2f3a4b5c6d7e8f901a2b3c4d5e6f70819a2b3c4d5e6f708192a3b4c5d6e   (63)
```

Verified by measurement. It violates the document's own rule (`^[0-9a-f]{64}$`) and test S8. Illustrative only — no behaviour depends on it — but a normative contract must be self-consistent, and an implementer copying it would fail their own validator.

Recorded as **V-11** (LOW).

---

## 5. V-03 — re-derived, and it holds

| Check | Result |
|---|---|
| Ordinary commit leaves the marker | PASS — the mirror update no longer nulls it |
| `use_server` rejected while pending | PASS — `legacy_review_required`, nothing changed |
| `use_local` needs the token | PASS — same rejection without it |
| Reconciliation checks revision | PASS — `stale_expected_revision` |
| Reconciliation checks the reviewed timestamp | PASS — token compared in the same transaction |
| Marker clear atomic with the commit | PASS — one transaction, token-predicated `UPDATE`; zero rows affected raises |
| Concurrent trigger cannot be overwritten | PASS — see §5.1 |
| Lost response retryable | PASS — same mutation id; a new id sees a stale revision |
| Claim suppressed until reconciliation | PASS — claim reads the marker under `FOR SHARE` on the preference row |

### 5.1 The concurrent legacy write, re-derived independently

Two orders are possible, and both are safe:

**Order 1 — trigger commits first.**
The old client's `UPDATE profiles` fires the trigger, setting the marker to `T2`. The reconciliation later compares its token `T1` with the stored `T2`; `T1 <> T2` → `legacy_changed_since_review`. Nothing is cleared. The panel refreshes. **Correct**: the user reviewed a version that no longer exists.

**Order 2 — reconciliation commits first.**
It takes `FOR UPDATE` on the preference row and updates `profiles` with `and food_preferences_legacy_written_at = p_legacy_written_at`. The concurrent trigger's row lock waits. The reconciliation commits with the marker cleared and revision `R+1`. The trigger then fires on the old client's statement and sets the marker again to `T3 > updated_at`. The account is suppressed again, correctly, because a *new* legacy write exists. **Correct**: eligibility is not restored by precedence.

**Order 3 — a legacy write arrives between the read and the send.**
The token is stale → `legacy_changed_since_review`. **Correct.**

There is no interleaving in which the marker is cleared while a legacy write that the user did not review remains in `profiles`.

### 5.2 One gap: reconciliation with no row

If a marker exists but no preference row does (old client wrote food before the backfill or before any B0.8 creation), reconciliation requires `p_expected_revision >= 1` and cannot run. The claim already suppresses (`missing_preferences`), so this is not unsafe, but the recovery path is undefined: the user can commit normally (creating revision 1) and *then* reconcile, but no document says so.

Recorded as **V-12** (LOW).

---

## 6. V-04 — the nonce algorithm does not work

This is the one B0.8.4 correction that fails. I tested the algorithm as written:

```
write: read record, capture nonce, compute new record with a fresh nonce, put;
       immediately re-read; if the stored nonce differs from the one just written,
       the write lost a race: discard the local change and re-read.
```

### 6.1 Interleaving

| t | Tab A | Tab B | Stored |
|---|---|---|---|
| 1 | read `{nonce: A, status: queued}` | | `A/queued` |
| 2 | | read `{nonce: A, status: queued}` | `A/queued` |
| 3 | put `{nonce: B, status: sending}` | | `B/sending` |
| 4 | re-read → sees `B` = its own nonce → "I won" | | `B/sending` |
| 5 | | put `{nonce: C, status: sending}` (unconditional) | `C/sending` |
| 6 | | re-read → sees `C` = its own nonce → "I won" | `C/sending` |
| 7 | A's record is gone; A's send is in flight with no record | | `C/sending` |

Both tabs conclude they won. A's write is lost and undetected, because A's re-read happened **before** B's write, and nothing re-checks afterwards.

### 6.2 The ack-resurrection case, which is the one that matters

| t | Tab A (holds the send) | Tab B (stale, read at t0) | Stored |
|---|---|---|---|
| 1 | server acks; put `{nonce: D, status: acked}` | | `D/acked` |
| 2 | re-read → `D` → "done" | | `D/acked` |
| 3 | (never looks again) | put `{nonce: C, status: queued}` | `C/queued` |
| 4 | | re-read → `C` → "I won" | `C/queued` |

The record is resurrected as `queued`. A never re-reads, so no tab detects it. The mutation is re-sent.

### 6.3 Verdict on the correction

The nonce detects a competing write **only if it lands between your write and your re-read** — a window of microseconds. It provides no mutual exclusion, no ordering and no rollback. It is a detection heuristic, not a compare-and-set, and `localStorage` offers no primitive that would make it one.

**V-04 is NOT RESOLVED.**

### 6.4 What is actually true

The consequence remains bounded, and this is what the design should say:

- a resurrected record causes a duplicate send;
- the server's mutation receipt returns the original response and creates no second revision;
- no user-authored data is lost, because the record's payload is intact.

So the fallback is *not* unsafe for data, but it is **not** what the document claims. Recording a guarantee that cannot be met is itself a defect: an implementer will skip the lease and rely on the nonce.

### 6.5 Required correction

Stop treating `localStorage` as atomic. Choose one:

- **(a) Preferred.** Durability requires IndexedDB. When IDB is unavailable, the store enters `storage_unavailable`; the user may keep an in-memory draft with an explicit warning that it will not survive a reload, and **no** outbox record is written. No queue, no concurrency, no false guarantee.
- **(b) Single-writer.** `localStorage` is used only when the tab holds an unexpired lease acquired **before** it reads or writes any record; a tab without the lease may display state but may not queue or mutate mutations. Correctness then rests on the lease, and the document must state the lease's failure mode (two holders → duplicate send absorbed by the receipt).
- **(c) Per-mutation append-only.** Each mutation is its own key, written once by its creator; status transitions are written only by the lease holder. This is close to what B0.8.2 §6.3 described, and it is honest about the residual (duplicate send), but it still needs a lease for the ack transition.

In every option: delete the nonce claim, and delete the sentence "the sender repeats this check before transmitting" as a safety argument.

---

## 7. Cross-path consistency

Reviewed across schema, RLS, CAS, ledger, adoption, outbox, conflict, legacy detection, reconciliation, registry, confirmation, claim, rollout and recovery.

| Area | Finding |
|---|---|
| Revision semantics | Consistent: `0` = creation, `>=1` = exact, `<= 2^53-1`, `IS DISTINCT FROM` |
| Guard effects | Consistent: stale sets, `preference_exists` does not, `no_current_document` cannot |
| Serializer | One function, 14 keys, used by every payload |
| Confirmation | `p_confirm` required for confirmed statuses; threshold configurable |
| Registry | Version stamped; membership checked at write and at claim; flips suppressed |
| Legacy detection | Trigger + marker + claim predicate + review panel + reconciliation |
| Claim | Full predicate set, no ledger row on rejection, one enforcement point |
| Outbox | Per-mutation records; IDB atomic; fallback not atomic (V-04) |
| RLS | Own-row read only; no client writes; ledger and meta unreachable |
| Backfill | Idempotent, count-exact, per-class validation after V-07 |
| Rollback | Non-destructive; corrective migration, not truncation |

### 7.1 New cross-path defects

**V-09 — adoption into a `legacy` account can create a row that ignores account data (MEDIUM).** §3.5 above.

**V-10 — `authored` is never reset after a successful commit (MEDIUM).** The document allows `authored = false` only on discard or adopting into a non-authored draft. After a commit the draft equals the server document, yet stays `authored = true`. Consequences: every later adoption of that partition looks like a dirty draft and shows a conflict panel for identical content; `isEmptyDraft` is permanently false for that user. Correction: applying a `committed` or `resolved` document that equals the draft sets `authored = false`, `origin = "server"`.

**V-11 — a normative hash example is 63 characters (LOW).** §4.2 above.

**V-12 — reconciliation with no row is undefined (LOW).** §5.2 above.

None of these is safety-critical. V-09 and V-10 are behavioural and would be visible in the first week of a staged rollout; V-11 and V-12 are documentation hygiene.

---

## 8. End-to-end scenarios

Expected states only; nothing was executed.

| # | Scenario | Database | Local | UI | Notification | Recovery |
|---|---|---|---|---|---|---|
| 1 | Guest adds peanut offline | unchanged (no account) | `authored=true`, `origin=user`, queued record under guest key | "Saved on this device. Sign in to sync." | none | record survives; no send while signed out |
| 2 | Sign in to account with `confirmed_none` | unchanged until a resolution commits | adoption conflict; both copies | both columns; account says "No allergies confirmed" | suppressed while the account row is `confirmed_none` + generation 0 if backfilled | keep account (confirm), keep device (`use_local`), or manual |
| 3 | Old client writes a new allergy mid-session | preference row unchanged; marker set by trigger | new client shows `legacy_change_pending` on next read | "Changed on an older version of RUCHI. Review." | suppressed (`legacy_change_pending`) | review + reconcile |
| 4 | `use_server` while marker pending | unchanged | rejected | routed to the review panel | still suppressed | reconcile |
| 5 | Two devices commit concurrently | one wins, revision `R+1`; loser sets guard | loser preserves draft, conflict state | conflict panel | suppressed by guard | resolve |
| 6 | Two tabs submit the same mutation | one receipt; one revision | second send gets the stored response; record acked | "Synced" | one evaluation | none |
| 7 | Quota exceeded | unchanged | `storage_unavailable`; no "saved" | blocking banner, explicit choice | unaffected | retry after freeing space |
| 8 | `localStorage` fallback without Web Locks | — | lease (if fixed) or non-durable warning; **today: unsound nonce** | as configured | none until a commit | duplicate send absorbed by the receipt |
| 9 | Registry id retired | unchanged | `unrecognized` on read | entry listed unresolved | suppressed (`unknown_allergen`) | remove, or registry restores the id |
| 10 | Claim races reconciliation | one serialises behind the other | — | — | suppressed before; eligible after | none |
| 11 | Reconciliation commits, response lost | revision `R+1`, marker null | record still `sending` | "waiting to sync" | eligible | same id → stored `resolved` |
| 12 | Account switch with a pending outbox | unchanged for both | record stays under A's key | guest view; no A state shown | per server state | sign back in to A |
| 13 | Conflict response replayed | receipt returns the identical payload | no state churn | panel unchanged | unchanged | user resolves once |
| 14 | Mutation id reused with different content | no write, no revision | draft preserved, `failed` | "couldn't sync" | unchanged | new mutation id after the user edits |

---

## 9. Limitations

1. No SQL executed; every function is an unexecuted sketch.
2. No test executed; 107 rows in B0.8.4 plus earlier matrices are plans.
3. No live Supabase; RLS, trigger-through-PostgREST and CAS under load are UNVERIFIED.
4. No browser; storage and locking behaviour reasoned from documented semantics.
5. Same-author risk: this review, the corrections and the closure share an author. The defects in §6 and §7 were found by attacking contracts, but a human reviewer should independently re-derive V-04's interleaving and V-09/V-10.
6. Adoption UI composition is specified behaviourally, not visually.

---

## 10. Conclusion

The architecture is coherent, the three B0.8.3 blockers are genuinely fixed, and the remaining defects are local and bounded. What is not acceptable is the false guarantee in the fallback: an implementer following B0.8.4 would build a non-atomic "CAS" and believe it safe.

That is a documentation correction, not a redesign. Fix it, plus the four small gaps, and implementation can begin in stages with the gates in the implementation gate document.

A documentation review is not proof of production readiness.
