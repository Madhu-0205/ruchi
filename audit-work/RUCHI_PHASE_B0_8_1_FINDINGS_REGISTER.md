# RUCHI — Phase B0.8.1 Findings Register

## Independent Audit of the B0.8 Server-Authoritative Food Preference Specification

Date: 2026-11-15<br>
Phase: B0.8.1<br>
Mode: read-only independent review<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`

Companion documents:

- `RUCHI_PHASE_B0_8_1_INDEPENDENT_REVIEW.md`
- `RUCHI_PHASE_B0_8_1_IMPLEMENTATION_READINESS.md`
- `RUCHI_PHASE_B0_8_1_CLOSURE_REPORT.md`

---

## 0. Evidence and severity conventions

### Evidence labels

| Label | Meaning |
|---|---|
| **Inspected** | Read directly in the repository |
| **Inferred** | Follows deterministically from inspected design/source, not executed |
| **Tested** | Executed in B0.8.1 — **none of the database findings are tested** |
| **UNVERIFIED** | Cannot be established from source/schema without a live environment |

No SQL was executed. No Supabase project, Postgres instance or browser session was used. Every database finding below is **Inspected** design text plus **Inferred** PostgreSQL semantics. Findings that depend on live runtime behavior are marked UNVERIFIED.

### Severity

- **CRITICAL** — unsafe recommendations, cross-account leakage, silent data loss, incorrect authorization.
- **HIGH** — breaks synchronization, confirmation semantics or notification correctness.
- **MEDIUM** — reliability, migration, maintainability or UX defect.
- **LOW** — clarity or minor improvement.

### Summary

| ID | Severity | Title | Blocks implementation |
|---|---|---|---|
| F-01 | CRITICAL | Null expected revision bypasses the notification claim CAS check | Yes |
| F-02 | CRITICAL | Notification claim does not revalidate allergen IDs or array shape | Yes |
| F-03 | CRITICAL | Legacy-client food writes leave a generation-2 row notification-eligible | Yes |
| F-04 | HIGH | Conflict response `current` is not a valid `FoodPreferenceDocument` | Yes |
| F-05 | HIGH | Generation-1 users have no defined path to generation 2 | Yes |
| F-06 | HIGH | “Use account” has no server operation to clear `conflict_blocked` | Yes |
| F-07 | HIGH | Nested outbox can be clobbered by a second tab's stale partition write | Yes |
| F-08 | MEDIUM | `content_hash` is fixed at 32 characters while the hash algorithm is open | No (must fix before hashing changes) |
| F-09 | MEDIUM | No allergen registry version or snapshot identifier | No (weakens F-02 fix) |
| F-10 | MEDIUM | Claim accepts a null/empty `dedup_key`, defeating dedup | No |
| F-11 | MEDIUM | Backfill audit `inserted_count` is actually total rows | No |
| F-12 | MEDIUM | Local storage quota/unavailable behavior is undefined | No |
| F-13 | MEDIUM | Mutation fingerprint canonicalization is under-specified | No |
| F-14 | MEDIUM | Rejected notification claims are not recorded anywhere | No |
| F-15 | LOW | `Syncing` appears in the state diagram but not in the type | No |
| F-16 | LOW | Preference table does not enforce element-level JSON validity | No (compensated by F-02 fix) |
| F-17 | LOW | Guest draft retention after sign-in is not surfaced to the user | No |
| F-18 | LOW | No `CHECK` ties `conflict_blocked` to `conflict_blocked_at` | No |

**Blocking count: 7 (F-01 … F-07).**

---

## F-01 — Null expected revision bypasses the notification claim CAS check

**Severity:** CRITICAL<br>
**Blocks implementation:** Yes

**Status (post-revision):** **Corrected in the B0.8 documents** on 2026-11-15. The claim now rejects a null or non-positive expected revision before reading, compares with `IS DISTINCT FROM`, and §8, §13 and test matrix N21 record the behaviour. Pending re-review; this finding stays open until the corrected specification is re-audited.

**Document and section:** `RUCHI_PHASE_B0_8_SECURITY_AND_NOTIFICATION_DESIGN.md` §6 “Service-role boundary / Notification claim helper”, proposed function body (line 173); contract at lines 147–215. Interacts with §9 “Concurrent notification and preference update — Guarantee”.

**Evidence (Inspected):**

```sql
if v_pref.revision <> p_expected_preference_revision then
  return jsonb_build_object(
    'claimed', false,
    'reason', 'preference_revision_changed',
    'currentRevision', v_pref.revision
  );
end if;
```

`p_expected_preference_revision bigint` is declared with no `NOT NULL` and no validation. The function's only revision guard is this comparison.

**Evidence (Inferred — PostgreSQL semantics):** In PL/pgSQL, `IF <expression>` executes only when the expression evaluates to `TRUE`. When `p_expected_preference_revision` is `NULL`, `v_pref.revision <> NULL` evaluates to `NULL`, which is not `TRUE`. The `IF` body is skipped and control falls through to the `conflict_blocked`, eligibility and `diet` checks, then inserts into `notification_ledger` and returns `claimed: true`.

**Failure scenario:** A caller bug (wrong variable, a null from a failed document read, a JS `null` passed where `number | null` was permitted, or a future retry path that passes `preference?.revision`) executes the RPC with a null expected revision. The user's stored revision is 7 and the caller believed it was 3. The claim succeeds.

**Consequence:** A notification is claimed and delivered while the caller never proved which preference revision it was reasoning about. This directly violates §9's stated guarantee (“If a newer preference revision commits before the claim transaction, the claim sees the new revision and rejects the old expected revision”). A null-revision caller can claim against an arbitrary revision, so the architecture's central notification-safety property is not enforced by the function that is supposed to enforce it. The design's own acceptance table (`Test matrix` §5) has no null-revision case, so this would not be caught by the planned evidence.

**Required correction:**

1. Reject the parameter before any query:
   ```sql
   if p_expected_preference_revision is null or p_expected_preference_revision < 1 then
     return jsonb_build_object('claimed', false, 'reason', 'expected_revision_invalid');
   end if;
   ```
2. Use `IS DISTINCT FROM` for the comparison so the null case cannot silently pass even if the guard is later refactored:
   ```sql
   if v_pref.revision is distinct from p_expected_preference_revision then
   ```
3. Add the matching test row to `RUCHI_PHASE_B0_8_TEST_ACCEPTANCE_MATRIX.md` §5 (claim with `NULL` expected revision must be rejected, ledger row count unchanged).
4. State in §6 that the read function and the claim must use the same revision value obtained from one read, and that a null revision is a suppression condition, not a “no check” condition.

---

## F-02 — Notification claim does not revalidate allergen IDs or array shape

**Severity:** CRITICAL<br>
**Blocks implementation:** Yes

**Status (post-revision):** **Corrected in the B0.8 documents** on 2026-11-15. The claim now validates array type, string elements, the status/array invariant and registry membership inside the claim transaction, with distinct `preferences_malformed` and `unknown_allergen` reasons; §13 and test matrix N23/N24 record it. Pending re-review.

**Document and section:** `RUCHI_PHASE_B0_8_SECURITY_AND_NOTIFICATION_DESIGN.md` §6 (proposed claim function, lines 164–206) versus §8 “Notification eligibility table” (lines 259–275).

**Evidence (Inspected):** The eligibility table requires:

| Condition | Eligible |
|---|---|
| `allergy_status = confirmed_none` with nonempty array | No |
| `allergy_status = confirmed_selection` with empty array | No |
| Any ID outside registry | No |

The proposed claim function checks only:

```sql
if v_pref.schema_version <> 1
   or v_pref.confirmation_generation < 2
   or v_pref.allergy_status not in ('confirmed_none', 'confirmed_selection') then
  return jsonb_build_object('claimed', false, 'reason', 'preferences_not_eligible');
end if;
```

It never inspects `v_pref.allergies`: no array-shape check, no status/array invariant check, no `is_known_food_allergen` join.

**Evidence (Inspected — supporting):** `RUCHI_PHASE_B0_8_DATABASE_MIGRATION_DESIGN.md` §3.2 declares:

```sql
allergies jsonb not null default '[]'::jsonb
  constraint ... check (jsonb_typeof(allergies) = 'array'),
```

The constraint is only “is a JSON array”. It does not require string elements, and it does not require known IDs. The commit RPC validates IDs (line 393 `jsonb_array_elements_text` + `is_known_food_allergen`), but the table itself does not, and the registry is data that can change.

**Failure scenario A (registry change):** A user confirms `confirmed_selection` with allergen `x-legacy-additive`. Later the registry row for that ID is deactivated or removed (e.g. replaced by `x-legacy-additive-v2`). The stored preference row still says `confirmed_selection` with the retired ID. A scheduled notification run reads the document, passes the one-read validation up to the pipeline, and calls the claim helper. The helper checks only status/generation and claims. The notification is built and sent.

**Failure scenario B (non-RPC row):** A service-role maintenance script, backfill edge case, or future migration writes `allergy_status = 'confirmed_selection'` with `allergies = '["shellfish", 42, null]'`. The table check accepts an array. The claim helper accepts the status. The notification is sent while allergen parsing yields something other than a string.

**Consequence:** Direct unsafe allergy guidance. The notification path is the one place where an unrecognized allergen must fail closed, and the atomic claim is the last line of defence — it is exactly the component that lets a notification be sent. A recipe can be recommended from a list that the system cannot actually interpret. This contradicts the eligibility table in the same document and the brief's requirement that unknown IDs cannot silently become safe.

**Required correction:**

1. Inside the claim transaction, before the ledger insert, enforce all of the following:
   - `jsonb_typeof(v_pref.allergies) = 'array'`;
   - `not exists (select 1 from jsonb_array_elements(v_pref.allergies) e where jsonb_typeof(e) <> 'string')`;
   - `allergy_status = 'confirmed_none'` ⇒ `jsonb_array_length(allergies) = 0`;
   - `allergy_status = 'confirmed_selection'` ⇒ `jsonb_array_length(allergies) > 0`;
   - `not exists (select 1 from jsonb_array_elements_text(allergies) id where not public.is_known_food_allergen(id))`.
2. Return a distinct reason (`preferences_not_eligible` vs `unknown_allergen`) so operations can tell a data defect from a normal ineligible state.
3. Tighten the table when feasible: a `CHECK` that every array element is a string (`jsonb_path_exists(allergies, '$[*] ? (@.type() != "string")') = false` or equivalent), documented as defence-in-depth, not as the primary gate.
4. Add test rows: registry removal after confirmation; non-string element inserted by service role; status/array invariant violation.
5. Make §7's read function apply the identical validation, and state explicitly that the read validation and the claim validation must be the same predicate set so they cannot drift.

---

## F-03 — Legacy-client food writes leave a generation-2 row notification-eligible

**Severity:** CRITICAL<br>
**Blocks implementation:** Yes

**Document and section:** `RUCHI_PHASE_B0_8_ROLLOUT_AND_ROLLBACK_PLAN.md` §13 “Old clients and unconditional profile upserts”; `RUCHI_PHASE_B0_8_SECURITY_AND_NOTIFICATION_DESIGN.md` §11 “Old-client rollout safety”; `RUCHI_PHASE_B0_8_IMPLEMENTATION_SPEC.md` §3.2 (`confirmationGeneration`).

**Evidence (Inspected — specification):** Rollout §13 states the old client “cannot … change notification eligibility” and lists mitigations, ending with an **open decision**: whether to add a `legacy_food_write_at` guard. Security §11 and the eligibility table do not include any legacy-write predicate. `confirmation_generation >= 2` is the only rollout gate, and it is set once at confirmation time; no legacy write lowers it.

**Evidence (Inspected — schema):** `supabase/migrations/0001_ruchi_init.sql` grants authenticated clients update on their own `profiles` row, including `diet_preference` and `extras`. `src/lib/auth/supabase-data.ts` `upsertProfile` performs a full-row upsert; `fetchProfile` ignores any new marker. Nothing in the existing schema or the proposed tables prevents an old build from writing the mirror.

**Failure scenario:**

1. User confirms allergies through a B0.8 client. Row is `confirmed_selection`, `confirmation_generation = 2`, `revision = 5`. Notifications eligible.
2. The user opens an older installed client (or an older tab still running the pre-B0.8 bundle) and adds “peanut” to allergies, then saves.
3. The old client writes `profiles.extras` and `diet_preference` only. `user_food_preferences` is untouched: still revision 5, confirmed with the old list, generation 2.
4. A notification cycle runs. The read is `ok`, confirmed, generation 2, no conflict. The claim succeeds. A recipe containing peanut is recommended.

**Consequence:** The architecture's core promise — “the server preference document is the safety authority” — is defeated for the population it most needs to protect: users with an older client installed and a real allergy change. The system will keep recommending from a superseded list and will report the user as confirmed. This is a safety defect, not a compatibility nit. The B0.8.8 closure report's statement that the authority is protected is true but insufficient: protection of the *row* does not protect the *user*.

**Required correction (enforceable, not advisory):**

1. Promote the guard from “open decision” to a required part of the schema, e.g. `profiles.food_preferences_legacy_written_at timestamptz` maintained by a trigger on `profiles` update of `diet_preference` or the allergy keys in `extras`.
2. Add to the eligibility table and the claim helper: `legacy_food_write_at` is null, **or** a committed authoritative revision exists whose `updated_at` is newer than `legacy_food_write_at`.
3. Make the new client clear the guard only by a successful CAS commit (so “user fixed it on a new device” restores eligibility).
4. Alternatively, if the product will not carry a trigger: keep notifications disabled for all users until telemetry confirms no old client can write food, and say so in the rollout gates rather than as an open question. Whichever is chosen must appear in the schema section, not only the rollout prose.
5. Add a test row: old client writes allergy mirror while gen-2 row exists ⇒ claim rejected.

---

## F-04 — Conflict response `current` is not a valid `FoodPreferenceDocument`

**Severity:** HIGH<br>
**Blocks implementation:** Yes

**Document and section:** `RUCHI_PHASE_B0_8_DATABASE_MIGRATION_DESIGN.md` §5.1 proposed CAS body, conflict branch (lines 367–382); `RUCHI_PHASE_B0_8_API_AND_OUTBOX_CONTRACT.md` §3 “Write result contract” (`current: FoodPreferenceDocument | null`); `RUCHI_PHASE_B0_8_IMPLEMENTATION_SPEC.md` §3.2.

**Evidence (Inspected):** The interface requires `lastMutationId`, `createdAt`, `updatedAt`, `conflictBlocked`, `conflictBlockedAt`, `contentHash`, `review`, `confirmationGeneration`. The conflict JSON builds:

```
userId, revision, schemaVersion, diet, allergies, review,
confirmationGeneration, contentHash, updatedAt, conflictBlocked
```

Missing: **`createdAt`**, **`lastMutationId`**, **`conflictBlockedAt`**. So `current` does not satisfy the declared type in two of the eight documents. `conflictBlockedAt` is additionally written to the table microseconds earlier (`conflict_blocked_at = now()`), so the response reports `conflictBlocked: true` without the timestamp the client type promises.

**Failure scenario:** The client receives a conflict, type-guards or maps `current` into `FoodPreferenceDocument`, and reads `current.createdAt` (undefined) or `current.conflictBlockedAt` (undefined). A strict runtime validator rejects the response as malformed and classifies it as a transport error; the send algorithm then retries, which produces another conflict and re-sets the guard — a benign-looking bug that manifests as a retry loop. A loose client accepts it and persists a document with `undefined` timestamps into the local draft, which then fails the next envelope round-trip validation.

**Consequence:** Broken conflict rendering and a possible retry loop; undetectable by a TypeScript-only implementation because the SQL is untyped. Inconsistent contracts across documents mean implementers will disagree about the shape, and one of them will be wrong.

**Required correction:** Add the three missing fields to the conflict JSON (and to the `no_current_document` branch as nulls where applicable), or explicitly narrow the API type to a `FoodPreferenceConflictSnapshot` that lists exactly the returned fields and update `FoodPreferenceCommitResult` accordingly. Prefer the former: one document type everywhere. Add a contract test asserting the returned object's key set equals the document interface's key set.

---

## F-05 — Generation-1 users have no defined path to generation 2

**Severity:** HIGH<br>
**Blocks implementation:** Yes

**Document and section:** `RUCHI_PHASE_B0_8_IMPLEMENTATION_SPEC.md` §3.2 (“`2` — confirmed through the CAS RPC; required for notifications”); `RUCHI_PHASE_B0_8_TEST_ACCEPTANCE_MATRIX.md` §6 “B5 — Legacy account”; `RUCHI_PHASE_B0_8_SECURITY_AND_NOTIFICATION_DESIGN.md` §11.

**Evidence (Inspected — spec):** The documents assume a legacy user “re-confirms on a B0.8 client” to reach generation 2, but no document defines the operation, the UI affordance, or the state transition from a backfilled generation-1 confirmed row.

**Evidence (Inspected — current UI):** `src/components/screens/ProfileScreen.tsx`:

- lines 473–476 and 482–484: the only confirmation controls exist for the unconfirmed state (`allergyStatus === "needs_review"`), calling `setPrefs({ allergyStatus: "confirmed_selection" })` / `"confirmed_none"`.
- lines 527–535: for `confirmed_none` / `confirmed_selection` the screen renders explanatory text only. There is no re-confirm button, no “confirm again to enable notifications” prompt, and no generation-aware copy.

**Failure scenario:** A user who confirmed on B0.6 sends a notification-external change and is backfilled as generation 1, `confirmed_selection`, valid allergies. They upgrade. Profile shows “Allergy selection confirmed.” Notifications are permanently suppressed because generation is 1, and nothing on screen or in the API tells them that a second, different confirmation is required. The user cannot distinguish “working” from “silently disabled”.

**Consequence:** A large share of the existing user base silently loses notifications, with no recovery path and no diagnosable state. Test B5 asserts legacy accounts remain ineligible; it does not assert that they can become eligible. This is a product-blocking UX gap even if the gate itself is justified.

**Required correction:**

1. Define the promotion operation precisely. Simplest correct form: an ordinary CAS commit with the current values and a non-null diet re-stamps `confirmation_generation = 2` server-side (no special RPC), and the client shows a one-time “Confirm allergies to enable allergy-aware notifications” prompt for generation 1.
2. Add a `confirmationGeneration`-aware branch to `ProfileScreen` with explicit copy and a confirm action; specify the new state in the API doc's UI contract (§12).
3. Add acceptance coverage: generation 1 → prompt shown → confirm → generation 2 → notification eligible on the next cycle, with the revision incremented.
4. Decide and document what happens to a generation-1 user who never confirms: notifications stay off, and this must be visible in the UI, not just in the database.

---

## F-06 — “Use account” has no server operation to clear `conflict_blocked`

**Severity:** HIGH<br>
**Blocks implementation:** Yes

**Document and section:** `RUCHI_PHASE_B0_8_CONFLICT_AND_RECOVERY_DESIGN.md` §5.1 “Use account values”; `RUCHI_PHASE_B0_8_TEST_ACCEPTANCE_MATRIX.md` C27 (line 231) and D35 (line 160); `RUCHI_PHASE_B0_8_SECURITY_AND_NOTIFICATION_DESIGN.md` §6 (claim rejects `conflict_blocked = true`).

**Evidence (Inspected):** §5.1 says the user adopts the server copy. C27 says “resolution clears guard — notifications eligible again if valid”. Only the CAS commit path clears `conflict_blocked` (D35: “successful commit clears guard”). Adoption is defined as a local action (discard local draft, use server values). There is no RPC to clear the flag without writing a new revision, and no rule stating that adoption must issue a no-op CAS.

**Failure scenario:** Device A conflicts. The guard is set. The user taps “Use account”. The client discards the local draft and renders the server document. The server row is still `conflict_blocked = true`. Every subsequent notification claim is rejected with `preference_conflict` until the user happens to edit and save preferences again — which a user who just adopted the account copy has no reason to do.

**Consequence:** Notifications remain suppressed indefinitely after a correct resolution. The recovery design's central “recover from conflict” claim is unachievable through the defined operations. It also creates an inconsistency with D35: the matrix asserts a commit clears the guard, and C27 asserts resolution clears it, but the only defined resolution does not commit.

**Required correction:**

1. Define adoption as a CAS commit that re-submits the server document's own values with `expected_revision = current.revision` and a fresh mutation id — this increments revision, clears the guard, and re-stamps generation server-side. Name it explicitly (`resolve_food_preference_conflict` or the ordinary commit with a documented `resolution: "use_server"` payload).
2. Alternatively define an explicit `clear_food_preference_conflict(expected_revision)` that checks the revision and clears the flag under the same advisory lock, recording an audit row.
3. Restate D35 and C27 to refer to that one operation. Add the transition to §3's state machine.
4. Ensure the operation is revision-checked, so resolving a conflict that is already stale produces another conflict rather than clearing a newer guard.

---

## F-07 — Nested outbox can be clobbered by a second tab's stale partition write

**Severity:** HIGH<br>
**Blocks implementation:** Yes

**Document and section:** `RUCHI_PHASE_B0_8_API_AND_OUTBOX_CONTRACT.md` §5 “Local persistence / Placement” and §9 “Multi-tab behavior”; `RUCHI_PHASE_B0_8_IMPLEMENTATION_SPEC.md` §3.3.

**Evidence (Inspected — source):** `src/lib/store/persistence/storage.ts`:

- `writeEnvelope` performs one `storage.setItem(ENVELOPE_KEY, JSON.stringify(envelope))` for the whole envelope (line 107 comment: “One `setItem` per change: the snapshot is atomic at the key level”).
- The envelope holds all owner partitions. Writing it serialises the current tab's in-memory snapshot of the **active** partition, preserving other partitions but not merging newer same-partition fields written by another tab.

**Evidence (Inspected — spec):** The API contract places `foodPreference` (draft, in-flight mutation, conflict state) inside the owner partition and calls the outbox “independent”. The envelope revision guard only rejects a stored envelope going backwards; it cannot detect “newer envelope, older `foodPreference` field”.

**Failure scenario:**

1. Tab A is mid-sync: `foodPreference.inFlight = { mutationId: m1, ... }` and the network request is outstanding.
2. Tab B, opened before A's write, changes an unrelated store field (e.g. pantry). Tab B's `writeEnvelope` serialises its snapshot, in which `foodPreference.inFlight` is null.
3. Storage now contains Tab B's envelope: revision is newer, but `inFlight` is gone.
4. Tab A's response arrives; on `committed` the send loop looks up `inFlight` (null) and either drops the receipt or re-sends with a new mutation id.
5. If the app crashes before re-send, the queued mutation is lost entirely.

**Consequence:** Silent loss of an unsent allergy change — the exact data the outbox exists to protect — plus a possible duplicate notification-relevant commit with a new mutation id. The documented durability claim (“durable across restart”) is true only in the single-tab case the document does not scope itself to.

**Required correction (choose one, state it in §5 and §9):**

- **Preferred:** store the outbox as its own owner-scoped key (`ruchi.foodPreference.v1.<ownerId>`) with its own revision and its own compare-and-set, so it is not rewritten by unrelated store writes.
- **Or:** make the storage adapter merge `foodPreference` from storage before writing (read-modify-write under a Web Lock / `BroadcastChannel` single-writer token), rejecting the write if the stored outbox revision is newer.
- **Or:** elect a single writer tab and forbid others from persisting `foodPreference`.
Add a two-tab acceptance test (C-series) that asserts the in-flight mutation survives an unrelated write from the second tab.

---

## F-08 — `content_hash` is fixed at 32 characters while the hash algorithm is open

**Severity:** MEDIUM<br>
**Blocks implementation:** No, provided the algorithm is fixed to MD5 before the migration ships.

**Document and section:** `RUCHI_PHASE_B0_8_DATABASE_MIGRATION_DESIGN.md` §3.2 (lines 128–129); open decisions in `RUCHI_PHASE_B0_8_IMPLEMENTATION_SPEC.md` §12.

**Evidence (Inspected):**

```sql
content_hash text not null
  constraint user_food_preferences_hash_shape check (char_length(content_hash) = 32),
```

The implementation spec leaves the hash function open. A 32-character constraint accepts MD5 (or the first 32 hex characters of another digest) and rejects a standard 64-character SHA-256 hex digest.

**Failure scenario:** Implementation chooses SHA-256, writes 64 characters, every commit fails the check constraint. Or, worse, truncates SHA-256 to 32 characters to satisfy the constraint, producing a non-standard abbreviated digest that will confuse future verification tooling.

**Consequence:** Either a hard runtime failure at first commit or a silently non-standard digest. `content_hash` is a diagnostic/equality aid, not a security boundary, so the impact is reliability and maintainability rather than safety.

**Required correction:** Decide the algorithm in the database document, not in open decisions. Recommended: `check (content_hash ~ '^[0-9a-f]{64}$')` with SHA-256, or drop the fixed-length check entirely and validate on write in the RPC. Document that the hash is computed over a canonical ordering of `(schema_version, diet, sorted allergies, allergy_status)`.

---

## F-09 — No allergen registry version or snapshot identifier

**Severity:** MEDIUM<br>
**Blocks implementation:** No, but it must be resolved together with F-02.

**Document and section:** `RUCHI_PHASE_B0_8_IMPLEMENTATION_SPEC.md` §3.2 (only `schemaVersion: 1`); `RUCHI_PHASE_B0_8_SECURITY_AND_NOTIFICATION_DESIGN.md` §8; brief requirement that registry changes be versioned.

**Evidence (Inspected):** `food_allergen_registry` is proposed as a table in `RUCHI_PHASE_B0_8_DATABASE_MIGRATION_DESIGN.md` §3.1 with no version column and no snapshot identifier on `user_food_preferences`. `schema_version` versions the document shape, not the set of recognized allergens.

**Failure scenario:** The registry gains `sesame` as a recognized allergen. A user's confirmed selection cannot distinguish “I reviewed the list before sesame existed” from “I reviewed it after”. Conversely, a retired ID silently becomes unknown and, per F-02, currently still claims.

**Consequence:** No way to detect that a stored confirmation predates a material change to the allergen taxonomy, so no way to trigger re-confirmation or to reason about eligibility after a registry change.

**Required correction:** Add `registry_version` (monotonic integer or content hash of the active registry) to the registry metadata and stamp it onto `user_food_preferences` at confirmation time. Define the eligibility rule: a row whose `registry_version` predates a *material* registry change (new or retired allergen) is `needs_review` rather than silently eligible. At minimum, ship the version column and the comparison hook, and leave the policy threshold explicit.

---

## F-10 — Claim accepts a null or empty `dedup_key`, defeating deduplication

**Severity:** MEDIUM<br>
**Blocks implementation:** No

**Document and section:** `RUCHI_PHASE_B0_8_SECURITY_AND_NOTIFICATION_DESIGN.md` §6 (lines 151, 192–203).

**Evidence (Inspected):** `p_dedup_key text` is unvalidated. The ledger's uniqueness is enforced by a partial unique index on `(user_id, dedup_key)` where `dedup_key is not null` (per §3 / `0006_notification_ledger.sql` style). `insert ... on conflict (user_id, dedup_key) do nothing` therefore never conflicts when `dedup_key` is null; `not found` is only true if the insert was actually skipped, so a null key inserts every time and returns `claimed: true`.

**Failure scenario:** A caller passes `null` for the dedup key (a computation that returns null for an unsupported opportunity, or an optional parameter). Every scheduled run claims again and sends a duplicate notification.

**Consequence:** Duplicate notifications for the same opportunity; louder but not unsafe. Repeated duplicates erode notification trust and can look like a provider bug.

**Required correction:** Reject `p_dedup_key is null or length(btrim(p_dedup_key)) = 0` with a distinct reason before the ledger insert, and make the column `not null` in the ledger if the pipeline can guarantee it.

---

## F-11 — Backfill audit `inserted_count` is actually total rows

**Severity:** MEDIUM<br>
**Blocks implementation:** No

**Document and section:** `RUCHI_PHASE_B0_8_DATABASE_MIGRATION_DESIGN.md` §7.3 (audit block at lines 641–675, with the acknowledgement at line 675).

**Evidence (Inspected):** The insert selects `inserted_count` from a counts CTE rather than from `GET DIAGNOSTICS` on the backfill insert; the document itself notes “The `inserted_count` in this sketch is actually total rows; implementation must capture `GET DIAGNOSTICS` … The audit must be corrected before execution.”

**Consequence:** The migration audit cannot distinguish “N users backfilled” from “N users examined, M already present”. During a partial retry the audit would report a misleading success count, and the rollback decision (was anything written?) would be based on a wrong number.

**Required correction:** Capture `GET DIAGNOSTICS v_inserted = ROW_COUNT` from the backfill insert and record `source_count - inserted_count` as existing. Add a test asserting a second run reports `inserted_count = 0` and `existing_count = source_count`.

---

## F-12 — Local storage quota/unavailable behavior is undefined

**Severity:** MEDIUM<br>
**Blocks implementation:** No

**Document and section:** `RUCHI_PHASE_B0_8_API_AND_OUTBOX_CONTRACT.md` §5 and §8; `RUCHI_PHASE_B0_8_CONFLICT_AND_RECOVERY_DESIGN.md` §6 (“Local envelope corrupt”); test C12 (line 218) covers corruption only.

**Evidence (Inspected — spec and source):** `writeEnvelope` returns `{ ok: false, error: "unavailable" }` or the thrown error name. The contract does not say what the preference flow does with a failed write: whether the edit is blocked, warned, kept only in memory, or whether the send is still attempted.

**Failure scenario:** A user in a storage-restricted context (private mode, quota exceeded) edits allergies. The write fails. The store keeps the draft in memory. The tab reloads. The draft is gone, and the user has no indication that the change was never durable.

**Consequence:** Silent loss of an allergy edit in a low-storage environment, with no user-facing signal. Safety impact is indirect (the user believes the change was saved), reliability impact is direct.

**Required correction:** Define the failure contract: the preference editor must surface a non-dismissable warning when durable storage is unavailable, must not claim “saved”, and must either block the edit or keep an explicit in-memory-only queue with a visible state (`unavailable` already exists in the status union — wire it). Add a test for `setItem` throwing `QuotaExceededError`, not just corrupt JSON.

---

## F-13 — Mutation fingerprint canonicalization is under-specified

**Severity:** MEDIUM<br>
**Blocks implementation:** No

**Document and section:** `RUCHI_PHASE_B0_8_API_AND_OUTBOX_CONTRACT.md` §4 “Mutation identity / Fingerprint”; `RUCHI_PHASE_B0_8_DATABASE_MIGRATION_DESIGN.md` §5.1 (fingerprint computation).

**Evidence (Inspected):** The API doc describes the fingerprint conceptually and states the server uses `p_allergies::text`. `jsonb::text` output is not a guaranteed canonical form across representations (whitespace/duplicate keys are normalised, element order is preserved), and the client-side `JSON.stringify` ordering is not the same construction. Nothing in the documents defines whether allergy order participates in the fingerprint.

**Failure scenario:** The same logical payload with a different allergy array order produces a different fingerprint. A retry that reorders produces `mutation_reused` and is rejected, or a genuinely different payload that happens to normalise identically is accepted as the same mutation.

**Consequence:** Spurious `mutation_reused` rejections in a retry path, or a weakened “same id ⇒ same payload” guarantee. Confusing to diagnose because the payload looks identical to the user.

**Required correction:** Define the canonical encoding precisely: `(schema_version, diet, sorted(allergy ids), allergy_status)` joined with a separator, hashed with the chosen algorithm, and document that order is not significant. Implement the same normalisation in the client and server, and add a cross-language test vector.

---

## F-14 — Rejected notification claims are not recorded anywhere

**Severity:** MEDIUM<br>
**Blocks implementation:** No

**Document and section:** `RUCHI_PHASE_B0_8_SECURITY_AND_NOTIFICATION_DESIGN.md` §6, §12 “Observability without sensitive data”.

**Evidence (Inspected):** The claim returns `claimed: false` with a reason. The design does not state whether the pipeline records a suppression event, and no suppression table exists. §12 requires observability but the reasons (`preference_revision_changed`, `preferences_not_eligible`, `preference_conflict`) are only returned to the caller.

**Consequence:** No way to answer “how many users were suppressed for a conflict last week” or to detect a systemic registry/eligibility regression. Safety is preserved; operability is not. This also makes F-02's registry-change impact invisible.

**Required correction:** Add a lightweight, non-sensitive suppression counter (per reason, per day) either as a ledger row with `status = 'suppressed'` or an aggregate table, and name the metric names in §12. Do not store allergen values.

---

## F-15 — `Syncing` appears in the state diagram but not in the type

**Severity:** LOW<br>
**Blocks implementation:** No

**Document and section:** `RUCHI_PHASE_B0_8_API_AND_OUTBOX_CONTRACT.md` §6; `FoodPreferenceSyncStatus` in `RUCHI_PHASE_B0_8_IMPLEMENTATION_SPEC.md` §3.3.

**Evidence (Inspected):** The union lists `local | synced | pending | offline | conflict | unavailable`; the transition diagram also uses `Syncing`.

**Consequence:** Implementers will either add an undeclared state or lose a UI transition. Minor.

**Required correction:** Either add `syncing` to the union or mark it in the diagram as derived (`pending && inFlight`), and say so in one sentence.

---

## F-16 — Preference table does not enforce element-level JSON validity

**Severity:** LOW<br>
**Blocks implementation:** No (compensated if F-02 is fixed)

**Document and section:** `RUCHI_PHASE_B0_8_DATABASE_MIGRATION_DESIGN.md` §3.2.

**Evidence (Inspected):** `check (jsonb_typeof(allergies) = 'array')` only.

**Consequence:** Any privileged writer can store a shape the read path does not expect. The RPC validates; the table does not. Today the only privileged writer is the RPC and service role, so this is defence-in-depth rather than an open hole.

**Required correction:** Add the string-element `CHECK` if it can be expressed cheaply, and state in §3.2 that the claim helper (F-02) is the authoritative validator regardless.

---

## F-17 — Guest draft retention after sign-in is not surfaced to the user

**Severity:** LOW<br>
**Blocks implementation:** No

**Document and section:** `RUCHI_PHASE_B0_8_API_AND_OUTBOX_CONTRACT.md` §10 “Account switching and ownership checks”; `RUCHI_PHASE_B0_8_CONFLICT_AND_RECOVERY_DESIGN.md` §7.

**Evidence (Inspected):** Guest data stays in the unowned partition and is never adopted into an existing account. The documents do not say what the UI tells the user.

**Consequence:** A user who edited allergies as a guest and then signed into an existing account believes the change was saved; it is stranded in the guest partition.

**Required correction:** Add one UI contract line: on sign-in to an existing account, if an unowned food draft exists, show “Not applied to this account” with a discard action. No merge.

---

## F-18 — No `CHECK` ties `conflict_blocked` to `conflict_blocked_at`

**Severity:** LOW<br>
**Blocks implementation:** No

**Document and section:** `RUCHI_PHASE_B0_8_DATABASE_MIGRATION_DESIGN.md` §3.2.

**Evidence (Inspected):** Both columns are proposed with no consistency constraint.

**Consequence:** A future writer can set `true` with no timestamp and lose the diagnostic, or leave a stale timestamp after clearing.

**Required correction:** `check ((conflict_blocked and conflict_blocked_at is not null) or (not conflict_blocked and conflict_blocked_at is null))`.

---

## 1. Cross-reference: brief scenarios not covered by the test matrix

These gaps are not separate findings but missing evidence that would have caught the findings above.

| Brief scenario | Covered by matrix? | Would catch |
|---|---|---|
| Null expected revision in claim | **No** | F-01 |
| Registry removal after confirmation | **No** | F-02 |
| Non-string / malformed array element as service role | **No** | F-02 |
| Old-client allergy write while gen-2 eligible | **No** | F-03 |
| Generation-1 → generation-2 promotion | Partially (B5 asserts ineligible only) | F-05 |
| “Use account” clears server guard | Asserted (C27) but no operation defined | F-06 |
| Two-tab clobber of the outbox specifically | Partially (§4.4 multi-tab, not the outbox key) | F-07 |
| Quota/unavailable storage (not corrupt) | **No** | F-12 |
| Migration rerun with partially-created schema | **No** | F-11 / §4.2 |
| Ledger expiry before delayed retry | Partially | F-13 |

---

## 2. Findings that are not defects

Recorded so the register is not read as uniformly negative:

- The advisory-lock + row-lock combination in `commit_food_preferences` is correctly scoped: the advisory lock serialises the no-row first write that `SELECT ... FOR UPDATE` cannot lock, and the row lock serialises updates. Both are necessary for the sketched shape.
- Mutation receipts and preference commits share one transaction.
- `revoke`/`grant` posture on the commit RPC (`authenticated` only) is correct.
- Direct client writes to `user_food_preferences` are revoked; ownership is derived from `auth.uid()` inside the definer function.
- The post-claim race (preference changes after claim, before delivery) is honestly documented and accepted; no claim of recall is made.
- Backfill preserves raw legacy values in `profiles` and marks ambiguous rows `needs_review` rather than `confirmed_none`.
