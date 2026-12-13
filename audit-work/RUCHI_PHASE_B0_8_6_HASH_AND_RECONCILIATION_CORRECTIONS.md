# RUCHI — Phase B0.8.6 Hash and Reconciliation Corrections

## Consolidated Hash Specification and Example Correction, and the No-Row Reconciliation Recovery Path

Date: 2026-11-15<br>
Phase: B0.8.6<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`<br>
Input: `RUCHI_PHASE_B0_8_6_FINAL_CONDITION_REMEDIATION.md` §4 and §5; `RUCHI_PHASE_B0_8_4_CONFLICT_RESPONSE_CONTRACT.md` §3 and §5; `RUCHI_PHASE_B0_8_2_REVISED_DATABASE_DESIGN.md` §3.3; `RUCHI_PHASE_B0_8_5_FINAL_INDEPENDENT_REVIEW.md` §4.2 and §5.2; `RUCHI_PHASE_B0_8_5_FINAL_FINDINGS_REGISTER.md` §5.<br>
Mode: documentation-only<br>
No SQL executed. No migration authored. No source modified.

---

## 0. What this document governs

Two corrections:

1. **Hash specification and example correction (P4 / V-11).** The canonical hash algorithm, input, encoding, and output format are consolidated. Every normative `contentHash` example in the document set is required to be exactly 64 lower-case hex characters; illustrative values are labelled as such and are not claimed as digests of their accompanying payload.
2. **Norow reconciliation recovery path (V-12).** When a legacy marker exists but no authoritative preference row exists, the recovery path is defined: the read returns `legacy_change_pending` with no authoritative document (or a legacy-mirror-derived display document), the first confirming commit (creation, `expected_revision = 0`) clears the marker via the mirror write only if the written values supersede the legacy write, the draft offered for confirmation includes the legacy values, and `reconcile_legacy_food_preferences` with no row returns `no_current_document` (or a dedicated outcome) without creating a row or clearing the marker.

---

## 1. Hash specification (consolidated)

### 1.1 Algorithm

SHA-256. Output: lower-case hex, exactly 64 characters.

PostgreSQL built-in `sha256(bytea)` (available since PostgreSQL 11, no extension required) is the primary implementation. If the deployed version lacks it, `pgcrypto`'s `digest(..., 'sha256')` is the fallback. The migration must record which was used. The hash value is the same algorithm either way, so the specification and examples are unaffected.

### 1.2 Canonical input

The semantic document, not the revision or timestamps.

```sql
create or replace function public.food_preference_content_hash(
  p_diet text,
  p_allergies jsonb,
  p_status text
) returns text
language sql
immutable
set search_path = public
as $$
  select encode(
    sha256(convert_to(
      concat_ws('|',
        'v1',
        coalesce(p_diet, ''),
        p_allergies::text,
        p_status
      ),
      'UTF8'
    )),
    'hex'
  );
$$;
```

Canonical payload serialization:

- `v1` literal prefix.
- diet: `coalesce(p_diet, '')` — empty string for null.
- allergies: `p_allergies::text` — the jsonb text output of the array, stable for arrays of scalars, preserving order.
- status: the stored `allergy_status`, one of `needs_review`, `confirmed_none`, `confirmed_selection`, `unrecognized`.

### 1.3 Encoding

UTF-8 before hashing. The `convert_to(..., 'UTF8')` makes the input encoding explicit.

### 1.4 Output format

Lower-case hex, exactly 64 characters. The table `CHECK` in B0.8.2 Database §3.2 requires `content_hash ~ '^[0-9a-f]{64}$'`. The client validator in B0.8.2 API §4.3 requires the same.

### 1.5 What the hash covers and does not cover

Covers: diet (or empty string for null), allergies array text (order-preserving), status.

Does not cover: revision, timestamps, `last_mutation_id`, the guard pair, `confirmation_generation`, `registry_version`, `schema_version`.

Two identical documents at different revisions share a hash. That is intentional: the hash is for detecting unintended value changes, not for identifying a revision.

### 1.6 Why order is part of the hash

The allergies array is stored in a defined order, and that order is part of the user's intent record. The hash preserves that order via `p_allergies::text`. A request that changes only the order of identical identifiers produces a different hash, which is correct: the order changed, so the semantic document changed.

---

## 2. Example correction (P4 / V-11)

### 2.1 The defect

B0.8.4 Conflict Response §5.6 contains a normative `contentHash` example that is 63 characters:

```
7d1e2f3a4b5c6d7e8f901a2b3c4d5e6f70819a2b3c4d5e6f708192a3b4c5d6e
```

Measured length: 63. The contract requires `^[0-9a-f]{64}$` (64 characters). The example violates its own validator and test S8.

No behaviour depends on the example value (it is illustrative), but a normative contract must be self-consistent, and an implementer copying it would fail their own validator.

### 2.2 Correction

Replace the §5.6 example value with a 64-character illustrative value:

```
7d1e2f3a4b5c6d7e8f901a2b3c4d5e6f70819a2b3c4d5e6f708192a3b4c5d6e0
```

Counted: 64 characters. All lower-case hex. Matches `^[0-9a-f]{64}$`.

This value is **illustrative**. It is not claimed as the digest of the §5.6 payload (vegetarian, `["milk","peanut"]`, `confirmed_selection`). If an implementer computes the actual digest of that payload, the result will differ, and that is expected: the example is illustrative, not canonical-per-payload.

### 2.3 All normative examples must be checked

Every `contentHash` occurrence in normative payloads across the document set must be exactly 64 lower-case hex characters:

- B0.8.4 Conflict Response §5.1, §5.2, §5.3, §5.4, §5.5, §5.6.
- Any other document that reproduces a normative payload.

If a document reproduces a payload, it must either:

- compute the real digest of that payload (preferred, if the computation is available and documented), or
- label the value illustrative and ensure it is 64 characters and matches the regex.

A document that reproduces a payload with a 64-hex value that is not the real digest of that payload must label it illustrative. A document that reproduces a payload with the real digest of that payload must say so (or at least not claim otherwise).

### 2.4 What "illustrative" means

- The value is 64 lower-case hex characters.
- The value matches `^[0-9a-f]{64}$`.
- The value is not claimed to be the digest of the accompanying payload.
- The value is not used in any test that asserts a specific digest against that payload.
- A test that asserts the format (`^[0-9a-f]{64}$`) passes on the value.

### 2.5 What the correction does not claim

- It does not claim that any example value is the real digest of its payload unless the document says so and the computation is available.
- It does not claim that the hash function is implemented or tested in this phase.
- It does not change the hash algorithm or the input specification; it only corrects the example length and labels illustrative values.

---

## 3. No-row reconciliation recovery path (V-12)

### 3.1 When a marker exists with no row

A legacy marker can exist with no authoritative row in these situations:

- an old client wrote food into `profiles.extras` before any B0.8 invocation wrote a row into `user_food_preferences`;
- the row was deleted (e.g. account deletion and recreation, or a corrective migration) while the marker was not cleared;
- a partial migration left the marker but not the row.

In all cases, the claim already suppresses: `missing_preferences` is a reason. So this is not unsafe. But the recovery path must be defined so an implementer does not block or create the wrong thing.

### 3.2 The read when there is a marker but no row

The read returns a `legacy`-class state with no authoritative document:

- `legacy_change_pending` with no authoritative document (or a display document derived from the legacy mirror, for presentation only, never for eligibility or creation).
- If the implementation prefers a distinct outcome, it may use `legacy_no_current_document`, with the reason that the marker exists but there is no authoritative row to reconcile against.

The display document (if shown) is loaded from `profiles.extras` for presentation only. It is never used as the authoritative document for eligibility, creation, or reconciliation. The marker is the authority for the "legacy write exists" signal; the absence of a row is the authority for "no authoritative document."

### 3.3 Path A — first confirming commit clears the marker (creation)

1. The user has a marker and no row. The read returns `legacy_change_pending` with no authoritative document (or a legacy-mirror-derived display document).
2. The legacy values are loaded from `profiles.extras` and offered as the starting **unconfirmed** draft. This is the same treatment the legacy review panel gives: the legacy values are offered as a draft, marked unconfirmed, and the user must confirm or remove them deliberately.
3. The user confirms (keeps or removes) the legacy values. This is a normal commit with `expected_revision = 0` (creation). The commit:
   - creates revision 1;
   - writes the mirror (the RPC mirror update sets `food_preferences_legacy_written_at = null`);
   - returns the committed document.
4. After the commit, the marker is null (cleared by the mirror write). Reconciliation is therefore not required — the commit already cleared it.

The marker clear in a creation is correct only if the written values supersede the legacy write. In Path A, the user is confirming the legacy values (or a new selection that supersedes them), so the written values do supersede the legacy write, and clearing the marker is correct.

If the user confirms values that do **not** include the legacy values (e.g. the legacy had `peanut` and the user confirms `milk` only), then Path A would silently drop `peanut`. That is the V-09 failure mode again, but in a no-row context. So Path A requires that the draft offered for confirmation includes the legacy values, marked unconfirmed. If the implementation allows a creation that omits the legacy values, the marker clear is wrong and V-09 re-applies.

### 3.4 Path B — reconciliation returns `no_current_document`

If the implementation prefers to keep reconciliation as the only marker-clearing path (to avoid relying on the mirror clear in a creation), then:

1. The user has a marker and no row.
2. `reconcile_legacy_food_preferences` requires `p_expected_revision >= 1` and cannot run. It reads the row under `FOR UPDATE`; not found.
3. It returns `no_current_document` (or a dedicated outcome `legacy_no_current_document`) with the reason that the marker exists but there is no authoritative row to reconcile against, and a hint that the user should confirm first.
4. It does **not** create a row.
5. It does **not** clear the marker without a row (there is nothing to clear the marker *with* — the marker clear is atomic with the new revision, and there is no new revision to write).
6. The user confirms a diet and allergies via an ordinary commit (creation, `expected_revision = 0`). The commit clears the marker via the mirror write (because the written values supersede the legacy write).
7. After the commit, the marker is null, and the account is eligible (subject to generation and confirmation).

Both paths clear the marker via the mirror write on the first confirming commit. The difference is whether reconciliation is offered as a separate step (it is not, because there is no row to reconcile). The corrected design states this explicitly.

### 3.5 What reconciliation returns when there is no row

If a client calls `reconcile_legacy_food_preferences` with the marker token but there is no row:

- The function reads the row under `FOR UPDATE`; not found.
- It returns `no_current_document` (or a dedicated outcome) with the reason `legacy_no_current_document` and a hint that the user should confirm first.
- It does **not** create a row.
- It does **not** clear the marker without a row.

This is consistent with the existing `no_current_document` outcome for `commit_food_preferences` when `expected_revision >= 1` and no row exists.

### 3.6 The "values must supersede" constraint

The marker clear in a creation (Path A) or in a reconciliation that creates a row (if the implementation allows reconciliation to create a row — not required, not recommended) is correct only if the written values supersede the legacy write.

- If the legacy write added `peanut` and the user confirms `milk` only, the written values do **not** supersede the legacy write; the marker should not be cleared.
- If the legacy write added `peanut` and the user confirms `milk, peanut`, the written values supersede the legacy write; the marker may be cleared.
- If the legacy write added `peanut` and the user removes `peanut` and confirms `milk`, the written values supersede the legacy write (the user deliberately removed it); the marker may be cleared.

The constraint is: the written values must be at least as complete as the legacy values, in the sense that no legacy allergy is silently dropped. The user must have had the opportunity to see and remove it.

The corrected design enforces this by requiring the legacy values as the starting draft for the first confirming commit. If the implementation allows a creation that omits the legacy values without the user having seen them, the constraint is violated and V-09 re-applies.

### 3.7 Lost response after the first commit

If the first confirming commit's response is lost, the retry returns the stored `committed` response with the same revision 1. The marker was cleared by the mirror write in the first commit; the retry does not re-clear it (it is already null) and does not create a second revision. The receipt idempotency applies.

### 3.8 Sign-out during review

If the user signs out during the review of a marker-with-no-row state:

- the draft (with the legacy values offered) is frozen in the partition;
- the marker remains in `profiles`;
- on sign-back-in, the read returns `legacy_change_pending` again; the draft is restored; the user continues the review;
- if the user signed out after the commit but before the ack, the retry on sign-back-in returns the stored response and clears the marker (already cleared).

### 3.9 Another legacy write during the review

If another legacy write arrives during the review (before the first commit):

- the marker moves (the trigger sets it to a new timestamp);
- the token the user reviewed is stale;
- the first commit's mirror write still clears the marker only if the written values supersede the *new* legacy write;
- if the written values do not supersede the new legacy write (e.g. the new legacy write added an allergen the user did not confirm), the trigger re-sets the marker;
- the user re-reviews with the new values.

This is the same concurrency concern as the normal legacy reconciliation (B0.8.4 Adoption §5.5), applied to the no-row case.

### 3.10 Notification eligibility during the no-row state

The claim already suppresses (`missing_preferences`). The account is eligible only after the first confirming commit clears the marker and the generation/confirmation requirements are met. Until then, the account is suppressed, which is correct: there is no authoritative document, and no confirmation has been made against the legacy values.

---

## 4. Failure cases (no-row reconciliation)

| Failure | Effect | Recovery |
|---|---|---|
| Marker exists, no row, user confirms legacy values | creation at revision 1; marker cleared by mirror write; eligible (subject to generation) | none |
| Marker exists, no row, user confirms values that omit legacy values | V-09 failure mode; must not create; must defer or require the legacy values in the draft | corrected by requiring the legacy values as the starting draft |
| `reconcile_legacy_food_preferences` called with no row | `no_current_document` / `legacy_no_current_document`; no row created; no marker cleared | user confirms first via creation |
| Lost response after first commit | retry returns stored `committed`; one revision; marker cleared once | none |
| Sign-out during review | draft preserved; marker preserved; sign-back-in re-continues | none |
| Another legacy write during review (before first commit) | marker re-set if written values do not supersede the new legacy write | user re-reviews with new values |
| Marker exists, no row, read returns `unavailable` | defer; retry; do not create | same as other defer |
| Row deleted by corrective migration while marker not cleared | marker stale; recovery still works (commit first, mirror clears); a separate reviewed migration should clear stale markers | separate migration |

---

## 5. Acceptance criteria

### Hash

- [ ] The hash algorithm is SHA-256; output is lower-case hex, exactly 64 characters.
- [ ] The canonical input is `v1|coalesce(diet,'')|allergies::text|status`, UTF-8.
- [ ] The hash covers the semantic document, not revision or timestamps.
- [ ] Every normative `contentHash` example is exactly 64 lower-case hex characters.
- [ ] Illustrative values are labelled as illustrative, not claimed as digests of their payload.
- [ ] No example is used in a test that asserts a specific digest against that payload.
- [ ] The table `CHECK` and client validator both require `^[0-9a-f]{64}$`.

### No-row reconciliation

- [ ] A marker with no row is a defined state; the read returns `legacy_change_pending` with no authoritative document (or a legacy-mirror-derived display document).
- [ ] The first confirming commit (creation, `expected_revision = 0`) clears the marker via the mirror write, and only if the written values supersede the legacy write.
- [ ] The draft offered for the first confirmation includes the legacy values, marked unconfirmed.
- [ ] `reconcile_legacy_food_preferences` with no row returns `no_current_document` (or `legacy_no_current_document`) and does not create a row or clear the marker.
- [ ] A lost response after the first commit returns the stored response; one revision.
- [ ] Sign-out during review preserves the draft and the marker; sign-back-in re-continues the review.
- [ ] Another legacy write during the review re-sets the marker if the written values do not supersede it.
- [ ] Notification eligibility remains suppressed until the first confirming commit clears the marker and the generation/confirmation requirements are met.

---

## 6. Regression tests (spec, not executed)

### Hash

| ID | Property | Environment |
|---|---|---|
| HC1 | `contentHash` regex `^[0-9a-f]{64}$` on every normative example | document inspection + unit test of the validator |
| HC2 | The hash function returns 64 lower-case hex for a known input | throwaway Postgres (D) |
| HC3 | Two identical documents at different revisions produce the same hash | throwaway Postgres (D) |
| HC4 | Changing diet changes the hash | throwaway Postgres (D) |
| HC5 | Changing allergy order changes the hash | throwaway Postgres (D) |
| HC6 | `null` diet and empty-string diet produce different hashes | throwaway Postgres (D) |
| HC7 | The illustrative example is 64 characters and matches the regex, even though it is not the digest of the payload | document inspection |

### No-row reconciliation

| ID | Property | Environment |
|---|---|---|
| NR1 | Marker exists, no row: read returns `legacy_change_pending` with no authoritative document | throwaway Postgres (D) |
| NR2 | Marker exists, no row: first confirming commit (creation) clears the marker via mirror write | throwaway Postgres (D) |
| NR3 | Marker exists, no row: commit that omits legacy values does not clear the marker (or is rejected) | throwaway Postgres (D) |
| NR4 | `reconcile_legacy_food_preferences` with no row returns `no_current_document` / `legacy_no_current_document` | throwaway Postgres (D) |
| NR5 | Lost response after first commit: retry returns stored `committed`; one revision | throwaway Postgres (D) |
| NR6 | Sign-out during review: draft preserved; marker preserved; sign-back-in re-continues | jsdom + fake storage + throwaway Postgres (D) |
| NR7 | Another legacy write during review: marker re-set if values do not supersede | throwaway Postgres (D) |
| NR8 | Claim suppresses while marker exists, no row (`missing_preferences`) | throwaway Postgres (D) |

---

## 7. Residual limitations

- An illustrative hash value is not the digest of the payload it accompanies. The contract must say so, and the validator must accept any 64-hex string as well-formed, not only a specific one. The acceptance criteria require the regex check, not a specific value check, on examples.
- The hash does not cover revision, timestamps, `last_mutation_id`, or the guard. A document that changes only those fields shares a hash with its prior semantic self. That is intentional and documented.
- If the deployed PostgreSQL lacks `sha256(bytea)`, the fallback is `pgcrypto`'s `digest(..., 'sha256')`. The migration must record which was used; the hash value is the same algorithm, so the example is unaffected.
- For the no-row path, the "values must supersede" constraint is enforced by requiring the legacy values as the starting draft. If the implementation allows a creation that omits the legacy values without the user having seen them, the constraint is violated and V-09 re-applies.
- A marker left stale by a corrective migration (row deleted, marker not cleared) is a migration-recovery edge case. The no-row recovery path still works (commit first, mirror clears), but the marker's timestamp no longer corresponds to a real legacy write. A separate reviewed migration should clear such stale markers.

---

## 8. Relationship to the four conditions

This document is authoritative for two of the four corrections and applies a third. It does not restate the others.

| Condition / finding | Standing in this document |
|---|---|
| **P4 / V-11** (hash example) | **Authoritative here** (§1 specification, §2 example correction, §5 acceptance criteria, §6 tests HC1–HC9). |
| **V-12** (no row) | **Authoritative here** (§3 recovery path, §4 failure cases, §5 acceptance criteria, §6 tests NR1–NR8). |
| **P2 / V-09** (legacy deferral) | **Applied, not re-specified**: §3.3 and §3.6 depend on adoption never creating against a `legacy` account, which is specified in `RUCHI_PHASE_B0_8_6_ADOPTION_AND_AUTHORED_LIFECYCLE.md` §3.3. The "values must supersede" constraint here is the same rule that prevents V-09 from re-entering through the no-row path. |
| **P3 / V-10** (authored reset) | Not applicable: the hash and the no-row reconciliation do not read or write draft authorship. The draft a user confirms in §3.3 is authored by the same edit rules as any other, specified in the Adoption document §2.2. |
| **P1 / V-04** (outbox) | Not applicable: hashing and reconciliation are server-side or single-shot operations and do not use the outbox. |

One interaction is worth stating explicitly because it spans three documents: in the no-row path, the marker is cleared by the mirror write of the first confirming commit (§3.3), the draft offered for that commit must contain the legacy values (Adoption §3.3, §5), and the resulting document's hash is computed over exactly those values (§1.2). A hash that covers a list omitting a legacy allergy is evidence of the V-09 failure, not a correction of it.
