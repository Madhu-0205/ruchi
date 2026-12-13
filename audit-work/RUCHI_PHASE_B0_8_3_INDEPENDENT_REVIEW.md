# RUCHI — Phase B0.8.3 Independent Review

## Verification of the B0.8.2 Remediation Against the B0.8.1 Findings

Date: 2026-11-15<br>
Phase: B0.8.3<br>
Mode: read-only independent verification<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`

Companion documents:

- `RUCHI_PHASE_B0_8_3_FINDINGS_VERIFICATION.md`
- `RUCHI_PHASE_B0_8_3_IMPLEMENTATION_GATE.md`
- `RUCHI_PHASE_B0_8_3_CLOSURE_REPORT.md`

---

## 1. Mandate and method

Determine whether the 18 findings from B0.8.1 are genuinely resolved by the nine B0.8.2 documents, and whether implementation may begin.

Method, applied per finding:

1. read the original B0.8.1 finding text, not a summary of it;
2. locate the B0.8.2 correction in the document that owns the contract;
3. restate the correction as an executable predicate, then attack it with a concrete failure scenario;
4. check whether the documents' own test matrix would have caught that scenario;
5. assign one status.

A finding was not accepted as resolved because a document asserted it. Each correction had to survive an attempt to break it using only the documents' own rules.

Documents read in full for this phase:

- the eight B0.8 documents;
- the four B0.8.1 documents;
- the nine B0.8.2 documents;
- cross-checked against `supabase/migrations/0001_ruchi_init.sql`, `0006_notification_ledger.sql`, `src/lib/auth/supabase-data.ts`, `src/lib/store/persistence/storage.ts`, `src/lib/store/persistence/envelope.ts`, `src/lib/notifications/pipeline.ts`, `src/components/screens/ProfileScreen.tsx`.

Evidence labels: **Inspected** (read in the repository), **Inferred** (follows from the text, not executed), **Tested** (executed — none), **UNVERIFIED** (not establishable without a live environment).

No SQL, test or browser session was used in this phase. Every database conclusion is inspection plus inference.

---

## 2. Headline result

The B0.8.2 remediation is substantively better than B0.8: the null-revision bypass is genuinely closed, the claim now revalidates the whole document, the legacy-write detector is real, the outbox no longer lives in a rewritten blob, and conflict resolution is a real server operation.

It is not yet safe to implement. Three corrections carry defects **against their own stated contracts**:

1. **V-01 (CRITICAL)** — the `preference_exists` conflict handling discards a dirty guest draft and contradicts the B0.8 adoption criterion it was supposed to preserve.
2. **V-02 (HIGH)** — the conflict payload cannot satisfy its own validator: it is built from the pre-update row, so it returns `conflictBlocked: true` with `conflictBlockedAt: null`, which the table `CHECK` and the client validator both forbid.
3. **V-03 (HIGH)** — `use_server` conflict resolution clears the legacy-write marker, so a pending old-client allergy change is discarded and notifications resume on the old list. This reopens part of F-03 through the resolution path.

Two further corrections are partial rather than complete (F-07's localStorage fallback; F-09's materiality policy), and F-04 is partial because of V-02.

**Verdict: NOT APPROVED.** Details and required corrections are in the implementation gate.

---

## 3. What held up under attack

Recorded because a review that only lists defects is not a credible review.

| Area | Attack tried | Result |
|---|---|---|
| Null revision (F-01) | pass `NULL`, pass `0`, rely on `<>` semantics | Both functions reject before reading; `IS DISTINCT FROM` closes the semantic hole even if the parameter guard is refactored away |
| Creation vs update | `expected 0` with no row; `expected 0` with a row; `expected 4` with no row | All three have distinct, documented outcomes |
| Overflow | `expected = 2^53`; `revision` at the bound | Rejected as `revision_out_of_range`; the core refuses to advance past the JSON-safe bound |
| CAS atomicity | two writers at the same base | Advisory lock serialises creation, row lock serialises updates, revision assigned server-side |
| Claim revalidation (F-02) | retired id, non-string element, wrong status/array pairing, service-role malformed row | Each has a distinct reason and writes no ledger row |
| Claim transaction | preference change between read and claim | `FOR SHARE` plus in-transaction validation; rejection leaves no ledger row |
| Dedup (F-10) | null key, blank key, duplicate key | All three handled; the ledger constraint is specified |
| Hash (F-08) | 32-char digest, wrong case | `CHECK` requires 64 lower-case hex; the algorithm is fixed rather than left open |
| Legacy trigger (F-03 main path) | full `extras` rewrite, unconditional upsert, client-supplied `NULL` | Trigger compares food keys inside `extras` and overwrites the caller's value |
| Resolution staleness (F-06) | resolve against a superseded revision | Returns another conflict, keeps the guard, preserves the draft |
| Resolution idempotency (F-06) | replay the same mutation id | Same receipt, `resolution` preserved, one revision increment |
| Outbox (F-07, IDB path) | stale tab writes an unrelated field; acked record re-sent | Per-mutation records; re-read before send |
| Conflict typing (F-04) | compare key sets | One document type, one builder, normative serialisation |
| Backfill (F-11) | rerun, partial failure | `on conflict do nothing`, `GET DIAGNOSTICS`, corrective-migration rollback |

---

## 4. V-01 — `preference_exists` discards a dirty guest draft

**Severity: CRITICAL. Blocks implementation: yes.**

**Where.** `REVISED_DATABASE_DESIGN.md` §5.1 (line 327) and §6.3 (line 529–533); `REVISED_API_OUTBOX_DESIGN.md` §3.3 (line 152) and §7.4 (line 383); `REVISED_CONFLICT_RECOVERY_DESIGN.md` §3; `REVISED_TEST_MATRIX.md` C36 (line 315).

**The contract as written.** `expected_revision = 0` against an existing row returns `conflict` / `preference_exists`, sets **no** guard, and the client is told to "adopt `current`, discard the empty-base draft, **no** conflict UI (migration event)".

**The attack.** Guest adoption sets `baselineRevision = 0` (API §10). A guest can edit allergies offline, producing a real draft. That guest then signs into an existing account that already has a row.

1. Baseline is 0; the row exists at revision 4.
2. The send returns `preference_exists`.
3. The client mapping says: adopt `current`, discard the draft, no conflict UI.
4. The guest's allergy edits are gone. No conflict was shown, no guard was set, notifications continue from revision 4.

**Why this is a regression.** B0.8's own adoption criterion states the opposite:

```
| C31 | guest → created, server rev 4 | conflict, no overwrite |
```

`RUCHI_PHASE_B0_8_TEST_ACCEPTANCE_MATRIX.md` line 238.

B0.8.2 replaced that assertion with:

```
| C36 | guest → created, server rev 4 | `preference_exists`, adopt, no guard |
```

`RUCHI_PHASE_B0_8_2_REVISED_TEST_MATRIX.md` line 315.

The B0.8.2 documents never mention that this criterion was reversed, and the disposition register claims "Residual: None for safety" for F-01. That claim is wrong: the fix for a *missing row expectation* was extended to cover a *dirty draft*, which are different states.

**Root cause.** The correction conflated two situations that share `expected_revision = 0`:

| Situation | Draft | Correct behaviour |
|---|---|---|
| Upgraded envelope, no sync block | none | adopt server, no conflict (the reason for the exemption) |
| Guest adoption onto a backfilled account | **real edits** | conflict, preserve both |
| Guest adoption onto an account with a revision | **real edits** | conflict, preserve both |

The server cannot distinguish them, because it only sees `expected_revision`. The distinction must be made on the client, and it is currently not made anywhere.

**Required correction.** Two parts, both documentation-level:

1. Server: keep `preference_exists` (no guard, no value change). It is a legitimate outcome and the guard exemption remains justified for the no-draft case.
2. Client: on `preference_exists`, branch on the draft:
   - no draft, or draft equal to `current` → adopt, no conflict;
   - non-empty draft differing from `current` → **local** conflict (`conflict` state, both copies preserved), **no** server guard, and the user resolves through `resolve_food_preference_conflict` with `use_local` at the current revision.
3. Restore the B0.8 criterion: `C36` splits into C36a (no draft → adopt) and C36b (dirty guest draft → local conflict, edits preserved).
4. State in API §3.3 and §7.4 that "empty-base draft" means *no draft exists*, not *a draft whose base is zero*.

---

## 5. V-02 — The conflict payload violates its own validator

**Severity: HIGH. Blocks implementation: yes.**

**Where.** `REVISED_DATABASE_DESIGN.md` §6.4 (lines 622–629); `REVISED_API_OUTBOX_DESIGN.md` §4.3 (U45); table `CHECK` in §3.2.

**The contract as written.**

```
- if `set_guard`, update ... set conflict_blocked = true, conflict_blocked_at = now();
- build `current` as the complete document from `v_current`
  (with `conflictBlocked` reflecting the post-update value);
```

`v_current` is a `%rowtype` copy taken **before** that update. It holds `conflict_blocked = false` and `conflict_blocked_at = null`. The instruction tells the implementation to override `conflictBlocked` to `true` while leaving `conflictBlockedAt` from the stale copy, which is `null`.

**The attack.** A stale commit produces the payload:

```json
{ "ok": false, "outcome": "conflict",
  "current": { ..., "conflictBlocked": true, "conflictBlockedAt": null } }
```

Three independent rules forbid this:

1. the table `CHECK`: `(conflict_blocked and conflict_blocked_at is not null) or (not conflict_blocked and ...)` — the payload describes a state the table cannot hold;
2. the client validator U45 and the serialisation rule (`conflictBlockedAt` is non-null exactly when `conflictBlocked` is true, API §4.2 rule 5);
3. the document key-set/consistency contract, which the whole of F-04 was meant to guarantee.

**Consequence.** The client rejects its own server's conflict response as malformed and classifies it as a transport error (API §3.3, "malformed response"). It then retries, which produces another stale conflict and re-sets the guard. The user sees "waiting to sync" instead of a conflict panel, and the account is notification-suppressed. The guard-churn loop is exactly the failure B0.8.1 warned about in a different context.

**Why the test matrix would not have caught it.** D35–D38 assert that the keys *exist*; D38 asserts `conflictBlockedAt` is non-null "when guard true" — which the sketch fails, but only if the implementer writes the assertion the document already says to write while simultaneously implementing the sketch as written. The two instructions conflict, so the test would either expose the sketch or be adjusted to match it.

**Required correction.**

1. After the guard update, **re-read the row** (`select * into v_current from ... where user_id = ...`) and build `current` from the fresh row, so the timestamp is the stored `now()`.
2. Or, explicitly set both fields in the response from the same values used in the update:
   `'conflictBlocked', true, 'conflictBlockedAt', v_guard_at` where `v_guard_at := now()` is used in both the `UPDATE` and the JSON.
3. Add a test that asserts the emitted conflict payload passes `assertDocument` (U41 already asserts shape; add the true↔non-null pairing explicitly).
4. State in §6.4 that the conflict document is built from a post-update read, not from a pre-update row copy.

---

## 6. V-03 — `use_server` resolution discards a pending legacy allergy change

**Severity: HIGH. Blocks implementation: yes.**

**Where.** `REVISED_DATABASE_DESIGN.md` §6.4 step 3 (mirror update sets `food_preferences_legacy_written_at = null`) and §7 table line 664 ("Clears the guard"); `REVISED_CONFLICT_RECOVERY_DESIGN.md` §7.3 ("clears ... `profiles.food_preferences_legacy_written_at`").

**The contract as written.** `use_server` re-commits the current row's own values verbatim, clears the guard, preserves generation, and clears the legacy marker.

**The attack.**

1. Server revision 5, `milk`, confirmed, generation 2.
2. An old client adds `peanut`; the trigger sets `food_preferences_legacy_written_at = T`.
3. The user opens a new client. Read state is `legacy_change_pending` (correct).
4. The user, for any reason, reaches a conflict panel — for example a stale commit from a third device set the guard.
5. They tap **"Use account"**.
6. `use_server` re-commits revision 5's values (`milk` only), clears both the guard **and the legacy marker**, and returns success.
7. Notifications resume, claiming eligibility from `milk` only. The `peanut` change is now invisible: marker cleared, authority unchanged, and `profiles.extras` still contains `peanut` but nothing reads it for eligibility.

This is the F-03 failure scenario re-entering through the resolution path. The trigger did its job; the resolution path undid it.

**Second, smaller instance.** The same happens if the resolution is `use_local` and the local draft predates the legacy change: the commit overwrites the mirror with the draft, and the marker is cleared. That is defensible (the user explicitly confirmed a list), but only if the panel showed the legacy value. The documents do not require it to.

**Consequence.** A real allergy, supplied by the user on an older client, is silently discarded, and the account becomes notification-eligible on a superseded list. This is the highest-consequence defect found in this phase because it is reachable by a normal user action on a normal path.

**Why the test matrix would not have caught it.** N15/N16 test the claim; D55–D61 test resolution mechanics; no test combines a pending legacy marker with a resolution. S6 in the conflict design shows `use_server` clearing the guard with no legacy marker present.

**Required correction.**

1. `use_server` must **not** clear `food_preferences_legacy_written_at` when the marker is newer than the revision being re-committed. The commit core needs a flag (`p_preserve_legacy_marker`) or a predicate: clear the marker only when the written revision is newer than the marker **and** the written values are not simply a verbatim re-commit of the values the marker was raised against.
2. Simpler and preferable: make `use_server` illegal while a legacy change is pending. Return `invalid` / `legacy_review_required`, and route the user to the review panel, which offers the legacy values in the draft (Conflict §7.2 rule 7). This preserves F-06's purpose (a real server operation that clears the guard) while keeping F-03's guarantee.
3. Whichever is chosen, `resolve_food_preference_conflict` must apply the same legacy-marker predicate the claim applies, not clear it unconditionally.
4. Add tests: resolution with a pending legacy marker (`use_server` rejected or marker preserved; `use_local` requires the panel to have shown the legacy value); after resolution, the claim must not become eligible while the marker is newer than the revision.
5. Amend `REVISED_CONFLICT_RECOVERY_DESIGN.md` §7.3 to say the marker is cleared only by a commit whose values supersede the legacy write.

---

## 7. Partial resolutions

### F-07 — localStorage fallback has no compare-and-set

The IndexedDB path is sound: per-record `put` inside a `readwrite` transaction, re-read before send, ack as a state. The fallback is not equivalent.

`REVISED_API_OUTBOX_DESIGN.md` §6.3 states that each mutation is its own key and there is no collection rewrite, which is true. But the record's own status transitions still use read-then-write:

```
re-read the record; abort if status changed
mark status = sending, attempts += 1
```

Between the re-read and the write there is no atomicity in `localStorage`. A stale tab that read `queued` can write `queued` after another tab wrote `acked`, reviving an acknowledged record.

Impact is bounded: the server's idempotent receipt returns the original response and creates no second revision, so this is a duplicate send, not data loss. But §6.4 states the guarantee absolutely ("a tab that still holds a stale copy... cannot resurrect it"), and that guarantee does not hold on the fallback. Either weaken the claim to the IDB path and state the fallback's residual, or specify a compare-and-set (write `{status, nonce}` and verify on re-read; abort on mismatch).

### F-09 — registry materiality is operator-driven

The membership check is sufficient for *safety*: retiring an id the user selected suppresses the claim (`unknown_allergen`); adding an id the user never selected does not create a false confirmation, because a confirmed list is about what the user reacts to, not about what exists in the taxonomy. The remaining gap is policy, not safety: no automatic determination of which confirmations are materially affected. The B0.8.2 disposition (PARTIALLY RESOLVED) is accurate and should stay.

One safety-adjacent consequence is worth stating: if the registry *renames* an allergen (retire `x` + add `x_v2`), every user who selected `x` becomes `unrecognized` and permanently ineligible until they re-confirm. That is fail-closed and safe, but it is a mass-suppression event with no migration tooling specified. It belongs in the operational decisions list, not the safety list.

### F-04 — partial because of V-02

The type, serialisation and builder are correct. The emitted conflict payload cannot satisfy them until V-02 is fixed. Status therefore follows V-02, not the document's claim.

---

## 8. Design risks found by this review

These are not B0.8.1 findings and were not scored in that register. They are recorded so the gate can distinguish them from defects.

| ID | Severity | Risk | Assessment |
|---|---|---|---|
| V-04 | MEDIUM | localStorage fallback lacks CAS; acked record can be revived | Duplicate send only; server idempotency bounds it. Needs a wording fix or a nonce CAS |
| V-05 | MEDIUM | A user whose only allergies are genuinely unknown can never be eligible; the recovery is to delete a real allergen | Pre-existing condition, not introduced by B0.8.2. Needs a product decision: allow an "unrecognised entries acknowledged" confirmation, or accept permanent suppression |
| V-06 | LOW | Canonical fingerprint joins fields with `|` while allergen ids have no charset restriction | No practical collision, because `jsonb` text output quotes elements; document the id charset to close it |
| V-07 | LOW | Backfill audit proves counts, not classification correctness | Classification is covered by G4–G9; the audit is not a substitute. Acceptable |
| V-08 | LOW | The eligibility row `revision < 1` is enforced only transitively (expected revision ≥ 1 plus `IS DISTINCT FROM`) | Sound in effect; state it explicitly in the table to avoid a future reader "fixing" it |

---

## 9. Reporting discrepancy found in B0.8.2

The B0.8.2 closure report summarises:

```
| Accepted risk | 0 |
```

while the disposition register lists:

```
| N-01 | MEDIUM | ... | Accepted by design ... |
| N-02 | MEDIUM | ... | Accepted: ... |
```

Both statements are about different populations (the closure counts original findings; the register counts remediation-introduced findings), but neither says so, and the word "accepted" appears in the register while the closure reports zero accepted risks. A reader reasonably concludes that nothing was accepted.

This phase resolves it by counting explicitly:

| Population | Resolved | Partial | Not resolved | Accepted risk |
|---|---|---|---|---|
| 18 original findings | 14 | 4 (F-03, F-04, F-07, F-09) | 0 | 0 |
| 3 remediation-introduced findings | 0 | 0 | 0 | 3 (N-01, N-02, N-03) |
| 8 findings raised by B0.8.3 | — | 5 (V-04…V-08 are risks, V-01…V-03 are defects) | 3 (V-01, V-02, V-03) | 0 |

---

## 10. Limitations

1. No SQL was executed; every database conclusion is inspection of the sketch plus PL/pgSQL semantics.
2. No test was run; the matrix is a plan.
3. No live Supabase was available, so RLS, trigger behaviour through PostgREST and CAS under load remain UNVERIFIED.
4. No browser was driven; IndexedDB, Web Locks and `BroadcastChannel` behaviour is assessed against documented semantics.
5. The B0.8.2 documents were authored in this same repository by the same agent that now reviews them. That is a structural weakness of the review: three defects were found precisely because the review attempted to break each contract rather than re-read it, but an independent reviewer may find more. This limitation is stated in the gate.

---

## 11. Summary

Fourteen of eighteen original findings are genuinely resolved in design. Four are partial, three of them because of concrete defects in the corrections themselves rather than in the original design.

The corrected architecture is close to implementable. The three blocking defects are all documentation-level and all localised: the `preference_exists` client branch, the conflict payload's post-update read, and the legacy-marker predicate in conflict resolution. None of them requires rethinking the architecture.

They must be fixed before a migration is written, because each one would be implemented as specified.
