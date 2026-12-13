# RUCHI — Phase B0.8.1 Independent Review

## Architecture, Database, Security and Distributed-Systems Audit

Date: 2026-11-15<br>
Phase: B0.8.1<br>
Mode: read-only independent review<br>
Baseline branch: `main`<br>
Baseline HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`

---

## 1. Review scope and method

Reviewed all eight B0.8 documents:

1. `RUCHI_PHASE_B0_8_IMPLEMENTATION_SPEC.md`
2. `RUCHI_PHASE_B0_8_DATABASE_MIGRATION_DESIGN.md`
3. `RUCHI_PHASE_B0_8_API_AND_OUTBOX_CONTRACT.md`
4. `RUCHI_PHASE_B0_8_CONFLICT_AND_RECOVERY_DESIGN.md`
5. `RUCHI_PHASE_B0_8_SECURITY_AND_NOTIFICATION_DESIGN.md`
6. `RUCHI_PHASE_B0_8_TEST_ACCEPTANCE_MATRIX.md`
7. `RUCHI_PHASE_B0_8_ROLLOUT_AND_ROLLBACK_PLAN.md`
8. `RUCHI_PHASE_B0_8_CLOSURE_REPORT.md`

Inspected application and schema evidence:

- `supabase/migrations/0001_ruchi_init.sql` through `0007_cooking_stats_dedupe.sql`
- `supabase/tests/local_emulation.sql`, `verify-0006.sh`, `verify-local.sh`
- `src/lib/types/index.ts`
- `src/lib/food/allergens.ts`
- `src/lib/food/recommendation-policy.ts`
- `src/lib/auth/supabase-data.ts`
- `src/lib/store/index.ts`
- `src/lib/store/persistence/envelope.ts`
- `src/lib/store/persistence/storage.ts`
- `src/lib/store/persistence/adoption.ts`
- `src/lib/notifications/pipeline.ts`
- `src/lib/notifications/opportunities.ts`
- `src/lib/notifications/ledger.ts`
- `src/app/api/notifications/run/route.ts`
- `src/app/api/notifications/check-now/route.ts`
- `src/components/screens/ProfileScreen.tsx`
- Relevant existing tests

### Evidence labels

| Label | Meaning |
|---|---|
| **Inspected** | Read in the repository |
| **Inferred** | Follows from the reviewed design/source but not executed |
| **Tested** | Executed during B0.8.1 |
| **UNVERIFIED** | Could not establish from source/schema or a live environment |

No live Supabase project was inspected. No database operation or test was executed in B0.8.1. All database behavior below is inspected design or inferred from SQL; it is not live-tested evidence.

### Baseline

- Branch and HEAD match the expected baseline.
- The working tree was already extensively dirty before this review. No pre-existing change was altered.
- B0.8 reports were present and not modified by this review.

---

## 2. Executive assessment

The B0.8 design correctly identifies the core defects and chooses a sound high-level model:

- server-owned monotonic revision;
- compare-and-swap;
- idempotent mutation receipts;
- owner-scoped offline draft;
- explicit conflict resolution;
- fail-closed notification eligibility.

The architecture is directionally sound.

However, the specification is **not implementation-ready as written**. Concrete defects remain in the proposed notification claim function, legacy-client rollout story, conflict response contract and local multi-tab persistence. Several can produce unsafe notifications or unrecoverable local state. They are documented in the findings register.

**Verdict: NOT APPROVED** at this revision. See `RUCHI_PHASE_B0_8_1_IMPLEMENTATION_READINESS.md`.

---

## 3. Architecture consistency

### 3.1 Consistent elements

| Element | Consistency |
|---|---|
| `user_food_preferences` | Consistent across all documents |
| `food_preference_mutations` | Consistent |
| Server-assigned `revision` | Consistent |
| Expected-revision CAS | Consistent |
| Mutation idempotency | Consistent in concept |
| `needs_review` / `confirmed_none` / `confirmed_selection` / `unrecognized` | Consistent |
| `confirmation_generation` 0/1/2 | Consistent in concept |
| `conflict_blocked` | Consistent in concept |
| One notification document | Consistent |
| Legacy mirror non-authoritative | Consistent in concept |

### 3.2 Inconsistencies and contradictions

| # | Inconsistency | Documents | Consequence |
|---|---|---|---|
| A1 | Conflict response `current` omits `createdAt`, `lastMutationId` and `conflictBlockedAt` required by `FoodPreferenceDocument` | DB §5.1 vs Implementation §3.2 / API §3 | Client type/state corruption; conflict may be rejected as malformed |
| A2 | Eligibility table requires all IDs known, but the atomic claim helper does not check IDs or array shape | Security §8 vs §6 | Unsafe notification after registry change or invalid service-role row |
| A3 | “Use account” resolution is listed as clearing the guard, but no RPC/operation is defined | Conflict §5.1 / Test C27 vs Security §6 | Notifications remain suppressed; flow incomplete |
| A4 | Generation-1 users are expected to “re-confirm on a B0.8 client,” but Profile shows confirmed states without a re-confirmation action | Implementation §3.2 / Test B5 vs `ProfileScreen.tsx` | Existing users can be permanently notification-ineligible |
| A5 | Outbox is called “independent” but is nested in the owner partition written by the general store | API §5 vs `storage.ts` | Multi-tab/general writes can clobber sync metadata |
| A6 | `content_hash` is fixed at 32 chars while SHA-256 is an open hash option | DB §3.2 vs open decision | SHA-256 cannot fit the constraint |
| A7 | Old-client food edits are said not to affect eligibility, but a gen-2 row remains eligible while the mirror changes | Security §11 / Rollout §13 | Unsafe notification from stale list |
| A8 | Test D35 says any successful commit clears the guard, but “Use account” needs a successful commit to clear it while not changing the document | Test D35 / Conflict §5.1 | Contradictory recovery semantics |
| A9 | Backfill audit field `inserted_count` is actually total rows | DB §7.3 | Audit can report a false migration count |
| A10 | Registry changes are required to be versioned in the brief, but the document has no registry version | Implementation §3.2 / Security §8 | No way to detect a stale confirmation after registry change |

These are not cosmetic. A1, A2, A3, A4 and A5 are blocking or conditionally blocking.

---

## 4. Database and migration review

### 4.1 Strengths

- Dedicated table avoids the broad profile-upsert write.
- Direct client writes are revoked.
- RLS is own-row SELECT only.
- Server-owned revision/`updated_at`.
- Backfill preserves raw legacy data in `profiles`.
- `ON CONFLICT DO NOTHING` makes the backfill idempotent.
- Mutation ledger is scoped by `(user_id, mutation_id)`.
- Foreign keys cascade on account deletion.
- Existing migration style uses `security definer` + explicit `search_path`.

### 4.2 Problems

1. **No element-level JSON constraint.** `allergies jsonb` checks only “array” and length. A service-role or future writer can insert numbers/null into the array. The RPC validates, but the table does not. Notification read/claim must validate independently.
2. **No `CHECK` for `conflict_blocked_at` consistency** (`true` with a timestamp; false with null). Low.
3. **No registry version.** A removed ID can leave an old confirmed row that the claim helper treats as eligible because it only checks status.
4. **`content_hash` length 32** assumes MD5 while the design leaves the hash open.
5. **Backfill audit `inserted_count` is wrong**, acknowledged in the document but not corrected.
6. **Backfill uses a single transaction.** Volume is unknown; the document leaves batching open. That is acceptable as an open decision but not readiness evidence.
7. **No test of a partial migration failure** where tables exist and backfill fails. `IF NOT EXISTS` does not repair a half-created constraint set. A rerun is not automatically idempotent for altered table definitions.
8. **Backfill can race a real commit** if run while CAS writes are live. The rollout places backfill before CAS, but the design does not enforce a write freeze during backfill.
9. **`profiles` RLS remains client-writable.** The new authority is safe, but the mirror is not. The docs acknowledge this; the rollout guard is unresolved.

### 4.3 CAS review

The proposed CAS is **structurally correct** if implemented as sketched:

- advisory transaction lock per account;
- mutation receipt lookup inside the lock;
- `SELECT ... FOR UPDATE`;
- expected-revision check before preference update;
- server-assigned `revision + 1`;
- receipt and preference write in one transaction.

Both locks are necessary for the proposed shape:

- the advisory lock serializes the **no-row first write**, where `SELECT FOR UPDATE` has no row to lock;
- the row lock serializes existing-row updates and protects against writers that do not take the advisory lock (e.g., future maintenance).

One risk: if a future code path writes the preference table without the advisory lock, the first-write race returns. The design must document “all writes go through this function” and revoke direct writes (it does).

A more compact alternative is `INSERT ... ON CONFLICT DO NOTHING` plus a retry/read, but the advisory lock is acceptable.

### 4.4 Backfill review

The mapping is mostly correct:

- no marker → `needs_review`;
- matching marker and known IDs → generation 1 confirmed;
- unknown IDs → `unrecognized`;
- missing diet → `needs_review`;
- malformed arrays → `needs_review` with raw preserved in `profiles`.

The mapping **does not preserve non-string values in the new table** (it uses `[]`). It preserves them in the legacy raw column. The brief says preserve all existing identifiers; non-string values are not identifiers. This is acceptable, but the document should state the limitation in the table, not only prose.

### 4.5 Rollback review

Rollback is non-destructive and keeps tables. That is correct.

The instruction to “truncate only if the reviewer explicitly approves” is risky but conditional. A corrective migration for revision 1/no mutation is safer. No blocking issue if the stricter path is made mandatory.

---

## 5. Idempotency review

### Strengths

- `(user_id, mutation_id)` scopes replay.
- Payload fingerprint includes expected revision, schema, diet, array and requested status.
- Same payload returns stored response.
- Different payload returns `mutation_reused`.
- Concurrent duplicates are serialized by the advisory lock.
- Receipt and commit share a transaction.

### Problems

1. **Invalid responses are not stored.** A malformed request can be corrected under the same mutation id. That is a deliberate design choice, but it means a mutation id is not a permanent identity of one payload until a valid attempt is stored. The contract says “same id different payload must not silently succeed”; it returns `invalid`/`mutation_reused`, so no unsafe success. Acceptable, but should be explicit in the API doc.
2. **Fingerprint canonicalization is under-specified.** The server uses `p_allergies::text`; the client doc uses `JSON.stringify`. They are not compared, but the server's own fingerprint must be stable across PostgreSQL versions and JSONB formatting. JSONB arrays are stable enough, but a canonical encoding should be defined.
3. **Retention has no implementation.** The document says 180 days but no cleanup job/authorization exists. That is an open decision, not a defect by itself.
4. **No `device_id` in the ledger.** Not required; mutation id + user is enough.
5. **No replay test evidence.** The matrix is a plan, not execution.

No critical replay flaw found in the conceptual ledger. The SQL sketch's idempotency path is sound.

---

## 6. Atomic notification claim review

This is the most serious area.

### 6.1 What is correct

- One preference row is read `FOR SHARE`.
- The expected revision is compared before ledger insert.
- `conflict_blocked`, schema, generation, status and diet are checked.
- Ledger dedup uses the existing unique index.
- The claim and ledger insert are in one function/transaction.
- A newer revision before the claim causes rejection.
- The post-claim race is honestly documented.

### 6.2 Defects

**Defect 1 — null expected revision bypasses the CAS check.**

```sql
if v_pref.revision <> p_expected_preference_revision then
```

If `p_expected_preference_revision` is `NULL`, the comparison yields `NULL`, the `IF` does not execute, and the function proceeds to claim. The parameter is `bigint` with no `NOT NULL` constraint. A bug in the caller can therefore claim from a stale/unknown revision.

Required: reject null/negative expected revision before the query.

**Defect 2 — registry/array revalidation is absent.**

The eligibility table says “Any ID outside registry → No,” but the claim helper checks only `allergy_status`. If:

- the registry removes/deactivates an ID after a confirmed commit; or
- a service-role migration inserts a malformed confirmed row;

the helper can claim. The notification would then be built with unknown allergen IDs, and the recipe filter may treat the unknown selection differently. This is a safety defect.

Required: in the claim transaction, verify array shape and `NOT EXISTS` unknown IDs (or join the registry), and verify the status/array invariant.

**Defect 3 — dedup key is not validated.**

`p_dedup_key` can be null. The unique index is partial on `dedup_key IS NOT NULL`, so multiple null-key claims can succeed. The pipeline normally passes a key, but the function should reject null/empty.

**Defect 4 — no explicit `revision >= 1` check.**

Expected revision usually covers it, but an explicit check matches the eligibility table and avoids a zero/zero edge.

**Defect 5 — the function is granted to `service_role` but the design does not state how `service_role` is provisioned in local tests.** This is an implementation/test gap, not a production flaw.

### 6.3 Race assessment

The claim is atomic at claim time. It does **not** guarantee that no newer preference revision commits after the ledger claim and before delivery. That is correctly documented as an external push limitation. The review accepts that limit, provided the claim rejects all pre-claim changes.

The current null-revision and registry gaps mean the claim does not yet meet that guarantee.

---

## 7. Outbox and offline review

### 7.1 Strengths

- Owner/account scoping.
- Persisted in-flight mutation before send.
- Same mutation id on retry.
- Explicit conflict state.
- Restart, sign-out and deletion policies.
- No profile-debounce reuse.
- Multi-tab server conflicts handled by CAS.

### 7.2 Problems

**Problem 1 — nested owner partition is not independent enough for multi-tab writes.**

`src/lib/store/persistence/storage.ts` `setItem` writes the active partition from the tab's in-memory snapshot. It preserves other owner partitions but does **not** merge the active partition with a newer write from another tab. If Tab A updates `foodPreference.inFlight` and Tab B later writes any owner field using its stale `foodPreference`, Tab B can erase A's in-flight mutation or conflict. The envelope revision check only catches a stored envelope going backwards, not a newer envelope with an older active-partition field.

The API document's “stored revision ahead” check helps before a send, but it does not prevent the local overwrite. The outbox is durable against process restart, not against a second tab's stale write.

Required: either a separate owner-keyed food-preference document with its own CAS, or a local merge/compare-and-set in the storage adapter for `foodPreference`, or a single-writer lock (`BroadcastChannel`/Web Locks) plus storage merge. The current design must state one.

**Problem 2 — “independent” is ambiguous.**

It is independent of `scheduleProfilePush`, but shares the generic partition and its `setItem` path. The docs should say “separate sync coordinator” not “independently durable” without qualification.

**Problem 3 — local storage failure behavior is underspecified.**

If `localStorage.setItem` throws after a draft update, the in-memory draft is not durable. The docs say “storage unavailable” but do not define whether the UI blocks the edit, warns, or keeps an in-memory queue. Test C12 covers corruption, not quota/unavailable failure.

**Problem 4 — offline guest edit then sign-in to an existing account.**

The docs say guest data stays in its partition unless adoption is allowed. If the user signs into an existing account, the guest draft remains in the unowned partition and is not sent. That is correct, but the UI should explain that the guest draft is not synced to the account. Not specified.

**Problem 5 — outbox state transition diagram has a missing “Syncing” state definition.**

`FoodPreferenceSyncStatus` lists `local`, `synced`, `pending`, `offline`, `conflict`, `unavailable`; the diagram also uses `Syncing`. `syncing` is not in the type. It is a transient derived state. The document should either add it or remove it from the diagram.

---

## 8. Conflict review

### Strengths

- Both copies preserved.
- Explicit choices.
- No union/intersection.
- Revision-checked replacement.
- Another revision during resolution produces another conflict.
- Crash recovery is described.

### Problems

1. **“Use account” has no server operation.** A local adoption does not clear `conflict_blocked`; notifications stay suppressed. The conflict doc and test matrix assert C27 “resolution clears guard” without a defined RPC. This is a blocking contract gap.
2. **The UI mapping from the existing ProfileScreen is absent.** Current buttons set local prefs and clear `serverAllergyStatus` directly; the new state machine requires explicit actions. The spec does not define the new Profile action wiring.
3. **Conflict response is incomplete** (A1). The UI cannot reliably render `createdAt`/`lastMutationId` from the server copy.
4. **“Use account” could adopt a server document that is `needs_review` or `unrecognized`.** The UI must not silently present it as confirmed. The design says adopt; it should specify review state display.
5. **Conflict guard setting on every stale commit can be triggered by an old client or buggy retry.** The self-DoS is documented; rate limiting is an open decision. Acceptable but should be bounded.

---

## 9. Allergy and data trust review

### Strengths

- Unknown IDs preserved.
- Unknown forces `unrecognized`.
- Missing marker → `needs_review`.
- `confirmed_none` requires empty.
- `confirmed_selection` requires non-empty.
- Diet filtering remains separate from allergy safety.
- Browsing vs cooking distinction remains.
- Server re-derives unknown IDs.

### Problems

1. **Registry versioning absent.** The brief explicitly requires registry changes to be versioned. The document has only `schema_version`. A removed ID can leave a confirmed row that the claim helper accepts. This is a direct trust gap.
2. **`confirmation_generation >= 2` is not fully justified as a permanent domain invariant.** It is a rollout guard, not a property of a confirmed allergy. Keeping it in the core schema/notification gate forever means a legitimate user who confirmed on B0.6 can be permanently ineligible. The design should make the minimum generation a rollout configuration, then remove/relax it after old clients are retired. It is not redundant with explicit confirmation during rollout, but it should not be permanent without a product decision.
3. **Generation-1 promotion path missing.** See A4.
4. **Table doesn't enforce string elements.** RPC does, table/service-role does not. Claim helper must compensate.

---

## 10. Notification pipeline review

### Strengths

- Both entry points call `processUser`.
- One committed document is the stated source.
- All non-ok states suppress.
- `generateOpportunities` already gates on `ok`.
- No legacy fallback is specified.
- Claim helper is a good direction.

### Problems

1. **Claim helper defects** (null revision, registry/array, dedup key).
2. **The read function’s exact validation is not specified.** It says “one read” but does not define whether it validates array shape/status/review or leaves that to `generateOpportunities`. The eligibility table requires it; implementation must be explicit.
3. **Current `fetchDiet` defaults missing diet to eggetarian.** B0.8 replaces it, but the spec must state that this fallback is removed for the new path. It does say reject null diet; the implementation must not retain the old fallback.
4. **`PreferenceAvailability` additions are named but not typed.** Low; implementation detail.
5. **Notification claim and suppression ledger semantics after a claim failure.** If claim returns “preference changed,” should the pipeline record a suppression? The design does not say. Without a record, operational visibility is reduced, but safety is maintained. Medium.
6. **Post-claim preference change** is documented; acceptable.

---

## 11. Legacy-client compatibility review

The statement “old clients cannot advance the authoritative table” is **true**. The statement that this makes notifications safe is **not sufficient**.

### What happens

| Old-client action | Legacy mirror | Authority | Notification |
|---|---|---|---|
| Changes allergies | overwritten | unchanged | May still use old confirmed gen2 list |
| Changes diet | overwritten | unchanged | May still use old diet |
| Rewrites `profiles.extras` | overwritten | unchanged | Authority unchanged |
| Full profile upsert | overwritten | unchanged | Authority unchanged |
| Signs in after deploy | reads mirror | not read by new client | Authority unchanged |

The authority is protected, but the **user-visible** allergy change is ignored by notifications. If the old client adds an allergen, the new table remains confirmed with the old list, and notifications can be sent. The rollout plan acknowledges this and proposes a stage-7 gate, but the gate is not enforceable without either:

- disabling notifications until old clients cannot write food, or
- a legacy-write guard that marks the authority ineligible after any legacy food write.

The closer design in the rollout doc is a recommendation, not part of the schema. This is a blocking readiness gap because the architecture claims cross-device trust while knowingly leaving this path.

Additionally, the RPC mirror write can be overwritten by an old client, so old clients can see a different allergy state than new clients. That is compatibility debt; it should be explicit.

---

## 12. Security review

### Strengths

- `auth.uid()`-based ownership.
- Direct write revocation.
- `security definer` + `search_path`.
- No client access to mutation ledger.
- Server assigns revision.
- Payload bounds.
- No raw allergen logging.
- Account cascade.

### Problems

1. **Claim helper null revision bypass** (critical).
2. **Claim helper registry/array gap** (critical).
3. **`food_allergen_registry` SELECT `using (true)`** is fine for authenticated, but the function `is_known_food_allergen` is `security invoker`; if a future caller lacks SELECT, it returns false. In the definer RPC it works. Fine.
4. **Profile food mirror remains client-writable.** Authority safe, mirror not. Explicitly accepted but needs rollout guard.
5. **Rate limiting is an open decision.** A modified client can spam conflicts and set `conflict_blocked`, suppressing its own notifications. Self-DoS, but operationally noisy.
6. **`service_role` claim function accepts `p_user_id`.** If the service key is misused, it can claim for any user. Service role is already all-powerful; not a new boundary. Document the expectation.
7. **Mutation receipt `response` stores raw allergen arrays in DB.** That is necessary; ensure backups/access controls treat it as sensitive. Not a code flaw.
8. **No `GRANT` cleanup for `public` execute on the commit function? It revokes public/anon and grants authenticated. Good.
9. **`food_preference_mutations` RLS with no policy and no grants**: service role bypass; okay. But `security definer` owner may be `postgres`, allowing; fine.
10. **`profiles` mirror update inside RPC bypasses RLS because definer; it updates only `auth.uid()` row. Good.

No cross-account defect found in the proposed table/RLS. The critical defects are notification eligibility, not ownership.

---

## 13. Required failure-scenario assessment

Legend: **PASS** = design handles; **FAIL** = concrete defect; **PARTIAL** = principle correct but incomplete; **UNVERIFIED** = cannot test live.

| # | Scenario | Result | Reason |
|---|---|---|---|
| 1 | Two devices update same revision | PASS (design) | Advisory + row lock + CAS; live test unverified |
| 2 | Same mutation twice concurrently | PASS (design) | Advisory lock + ledger primary key; live test unverified |
| 3 | Same mutation different content | PASS | `mutation_reused`, no write |
| 4 | Commit succeeds, response lost | PASS | Same id retry returns receipt |
| 5 | Offline edit + app restart | PASS (design) | In-flight persisted; storage failure case partial |
| 6 | Sign out with pending mutations | PASS | Freeze partition, cancel timers, account guard |
| 7 | Sign into different account | PASS | Owner/account guard; no cross-send |
| 8 | Two tabs update local preference | **FAIL** | Active partition from stale tab can overwrite in-flight/conflict |
| 9 | Unknown ID received from server | **FAIL** | Client can recognize; claim helper does not revalidate IDs |
| 10 | Legacy empty array no marker | PASS | Backfill needs_review gen0 |
| 11 | Legacy client rewrites extras | **FAIL** for notification safety | Authority safe; old allergy change invisible; gen2 stays eligible |
| 12 | Notification read fails | PASS | Suppress |
| 13 | Allergy changes before claim | **FAIL** | Null expected revision bypass in proposed claim helper |
| 14 | Allergy changes after claim | PARTIAL | Documented external-push limit; accepted |
| 15 | Migration retried after partial failure | PARTIAL | Backfill idempotent; `IF NOT EXISTS` does not repair partial schema; audit wrong |
| 16 | Resolve conflict while another commits | PASS (design) | Another conflict, draft preserved |
| 17 | Browser storage unavailable | PARTIAL | Unreadable backup only; quota/unavailable path not defined |
| 18 | Mutation ledger entry expires before retry | PASS with caveat | CAS rejects stale base; conflict guard may repeat; retention open |

The table above is the review's pass/fail assessment, not executed test evidence.

---

## 14. Tests and evidence

No tests were executed in B0.8.1. The B0.8 test matrix is a plan. It correctly states that a test file is not evidence.

The matrix is missing or insufficient for:

- null expected revision in the claim helper;
- registry removal after confirmation;
- local multi-tab clobber of the outbox;
- generation-1 users having no promotion UI;
- “Use account” clearing the server guard;
- old-client allergy change while gen2 is eligible;
- migration partial-schema rerun;
- quota/unavailable localStorage, not just corrupt storage.

These are added to the findings register.

---

## 15. Limitations of this review

1. No live Supabase project or Postgres instance was queried.
2. The proposed SQL is a design sketch; PostgreSQL syntax/semantics were reviewed by inspection, not execution.
3. The local test harness was inspected, not run.
4. The browser/app behavior was not exercised.
5. The working tree is dirty from prior phases; the review did not use `git diff` alone to infer which changes belong to B0.8.
6. No production data volume or distribution was available for the backfill assessment.
7. The local storage multi-tab behavior is based on `storage.ts`; browser-specific storage timing was not tested.

---

## 16. Summary

The B0.8 architecture is the right direction and its CAS/idempotency core is credible. It is not safe to implement until the notification claim is corrected, the legacy-client gap is closed, the conflict response/resolution contract is completed, and the local outbox's multi-tab behavior is defined.

The detailed findings and blocking status are in `RUCHI_PHASE_B0_8_1_FINDINGS_REGISTER.md`.
