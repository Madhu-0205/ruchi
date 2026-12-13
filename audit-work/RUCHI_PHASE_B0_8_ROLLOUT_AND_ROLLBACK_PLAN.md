# RUCHI — Phase B0.8 Rollout and Rollback Plan

## Staged Migration from Profile Upserts to Authoritative Revisions

Date: 2026-11-15<br>
Status: design only; nothing deployed or applied

---

## 1. Principles

1. **Additive first.** New tables and functions ship before any client depends on them.
2. **No destructive rollback.** Committed preference data is retained during every rollback.
3. **Old clients stay functional.** They keep reading/writing `profiles`; the new table is authoritative for new clients and notifications.
4. **Notifications fail closed.** Existing confirmed rows do not become eligible merely because they were backfilled.
5. **No stage claims success from deployment alone.** Each gate needs evidence.
6. **The old write path is retired last.**

---

## 2. Stage overview

| Stage | Change | User-visible behavior | Notification behavior |
|---|---|---|---|
| 0 | Approval and backup | None | Unchanged (B0.6) |
| 1 | Schema preparation | None | Unchanged |
| 2 | Backfill + audit | None | Unchanged |
| 3 | Read-only shadow comparison | None | Unchanged |
| 4 | Server read path + client shadow read | None | Unchanged |
| 5 | CAS writes + authoritative UI (flagged) | New confirmations are revisioned | Suppressed until stage 7 |
| 6 | Durable outbox/offline | Offline edits queue | Suppressed |
| 7 | Notification integration | No visible change | Only gen 2, valid, unblocked |
| 8 | Legacy profile handling | New client stops food upserts | Same |
| 9 | Old write-path retirement | Old clients no longer supported | Same |

Stages 5 and 6 may ship in one release with separate validation gates; CAS writes must not be exposed to offline users before the outbox exists. Until stage 6, flagged food edits require connectivity or are disabled with honest copy.

---

## 3. Stage 0 — Approval and backup

### Preconditions

- B0.7 architecture accepted.
- B0.8 documents reviewed.
- Migration 0008 SQL reviewed by a second engineer.
- Production backup/PITR confirmed.
- Rollback owner and incident channel named.
- No uncommitted source work is overwritten.

### Validation

- [ ] Schema diff reviewed.
- [ ] RLS test plan approved.
- [ ] Backfill dry-run volume estimated.
- [ ] Notification pause/rollout communication approved.
- [ ] Old-client support window defined.

### Rollback

No change yet.

---

## 4. Stage 1 — Schema preparation

### Deployment order

1. Apply migration 0008 in a transaction:
   - registry;
   - preference table;
   - mutation ledger;
   - migration audit;
   - helper and RPC;
   - RLS/grants/indexes.
2. Do not change application reads/writes.
3. Do not backfill yet.

### Preconditions

- Stage 0 complete.
- Migration tested on a throwaway Postgres via `local_emulation.sql`.
- No production SQL executed from this document.

### Validation

- Tables/functions/policies exist.
- Migration is idempotent (`create ... if not exists`, `create or replace`).
- User A cannot read B; direct writes denied.
- Authenticated RPC works; anon denied.
- Existing app still passes tests.

### Rollback

- Revoke execute on the RPC.
- Leave tables/policies in place.
- App ignores them.
- No data to lose.

### Older clients

Unaffected: they do not know the table exists.

---

## 5. Stage 2 — Backfill and audit

### Deployment order

1. Run backfill in a transaction.
2. Insert audit counts.
3. Validate counts against `profiles`.
4. Keep `profiles` untouched.

### Preconditions

- Stage 1 healthy.
- Backfill batch strategy approved for row count.
- A read-only copy/snapshot available for comparison.

### Validation

- Every profile has a preference row or a documented exclusion.
- No confirmed state is inferred from an empty array without a marker.
- Unknown IDs preserved.
- Null diet rows counted.
- `profiles` count equals preference count (or exclusions documented).
- Rerun inserts zero new rows and does not alter existing rows.
- Audit contains counts only.

### Rollback

- Do not delete preference rows.
- If the backfill is wrong, truncate only if the reviewer explicitly approves and a backup exists; otherwise write a corrective migration that recomputes from `profiles` for rows with `revision = 1` and no mutation.
- Never overwrite rows created by a real B0.8 commit.

### Older clients

Unaffected.

---

## 6. Stage 3 — Read-only shadow comparison

### Deployment order

1. Add a server-side read job or admin query that compares:
   - legacy `profiles.diet_preference` and `extras.allergies`/`allergyStatus`;
   - new preference row.
2. Record counts by classification, not raw values.
3. Do not change any user-facing read.

### Preconditions

- Backfill validated.
- Logging policy forbids raw allergens.

### Validation

- Expected classifications match the mapping table.
- Unknown/legacy counts are explainable.
- No writes occur.
- Comparison job is idempotent and rate-limited.

### Rollback

Disable the job. No data change.

### Older clients

Unaffected.

---

## 7. Stage 4 — Server read path and client shadow read

### Deployment order

1. Add `fetchFoodPreference` in `src/lib/auth/supabase-data.ts`.
2. Add the read result types.
3. In a feature flag, fetch the new document in the client and compare to local state.
4. Do **not** make it authoritative; do not write through CAS yet.
5. Add `missing`/legacy/schema handling to diagnostics.

### Preconditions

- Stage 3 comparison healthy.
- Feature flag supports per-user or cohort rollout.
- The read path validates `schema_version`, revision, diet, status and array.

### Validation

- No user-visible change.
- Read errors do not change local preferences.
- A missing row is treated as missing, not “none.”
- Feature flag off is a complete no-op.

### Rollback

Turn the flag off; leave the read function unused.

### Older clients

Unchanged.

---

## 8. Stage 5 — CAS writes and authoritative UI

### Deployment order

1. Add `commit_food_preferences` client wrapper.
2. Add local draft + in-flight metadata **without** exposing offline editing yet.
3. On every explicit allergy/diet change in the flagged cohort:
   - write local draft;
   - commit with expected revision;
   - on success, adopt the document.
4. Switch Profile and policy reads to the committed document for the flagged cohort.
5. Leave the legacy `upsertProfile` path in place but stop sending food fields from the new client.
6. Keep notifications suppressed for the cohort.

### Preconditions

- Stage 4 read stable.
- Conflict UI skeleton exists.
- The profile write split is deployed for the cohort; a profile name edit must not carry a stale food slice.
- Feature flag can be rolled back independently of the schema.

### Validation

- First write revision 1.
- A stale write receives conflict and changes no values.
- Two devices produce one winner.
- A previously backfilled confirmed row remains gen 1 and is not notification-eligible.
- A new explicit confirmation becomes gen 2.
- Local cooking uses the committed state; an uncommitted draft is not presented as confirmed.
- No `upsertProfile` call carries `allergies`, `allergyStatus` or `diet` for the cohort.

### Rollback

- Disable the flag.
- New clients fall back to legacy reads/writes.
- Keep preference rows and revisions.
- On re-enable, read the current revision and reconcile; do not delete the new data.

### Older clients

Continue legacy path. The RPC mirror updates `profiles`, so old clients see new committed values until they overwrite the mirror. The authoritative table is unaffected.

---

## 9. Stage 6 — Durable outbox and offline

### Deployment order

1. Add `FoodPreferenceSync` to the owner partition (schema v3 or a normalized additive field).
2. Persist draft and in-flight mutation before sending.
3. Add retry/backoff, restart recovery, account-switch guards and multi-tab conflict handling.
4. Enable offline food edits.
5. Keep notifications suppressed.

### Preconditions

- Stage 5 CAS healthy.
- Envelope migration tested for old partitions (missing field → empty sync block).
- Adoption and deletion tests cover the new field.
- No pending mutation is stored in the profile debounce.

### Validation

- Offline edit → restart → reconnect → one commit.
- Timeout after commit → one revision.
- Sign-out → frozen draft; no send.
- A→B → no A mutation.
- Guest adoption rev 0 → rev 1; existing rev → conflict.
- Corrupt storage → no false confirmation.

### Rollback

- Disable offline editing; keep pending drafts.
- Do not discard `inFlight`.
- If the sync field must be removed, export/preserve it first. Do not silently drop pending mutations.

### Older clients

Unaffected.

---

## 10. Stage 7 — Notification integration

### Deployment order

1. Replace `fetchDiet` + `fetchAllergies` with one `fetchFoodPreferenceDocument`.
2. Add `missing`, `conflict`, schema-invalid statuses to `PreferenceAvailability`.
3. Require `confirmation_generation >= 2`, `conflict_blocked = false`, valid registry IDs and a valid revision.
4. Add the atomic claim helper and use it immediately before delivery.
5. Run scheduled and check-now through the same gate.
6. Enable for the cohort only after validation.

### Preconditions

- Stage 6 stable.
- No old-client food writes can create an eligible state:
  - either the old-client support window is closed; or
  - a legacy-write guard blocks notifications.
- This is a **hard gate**.
- Push test adapter and a real server-side RPC test exist.

### Validation

- Confirmed gen 2 → eligible.
- Backfilled gen 1 → suppressed.
- Needs review/unrecognized/conflict/missing/schema/read failure → suppressed.
- Newer revision before claim → no send.
- Duplicate dedup key → no send.
- A user with no preference row receives nothing.
- No unfiltered fallback.

### Rollback

- Disable the new notification read path.
- Return to B0.6 suppression behavior.
- Do not delete preference data.
- Keep ledger rows.

### Older clients

Their food edits cannot advance the authoritative table. They must not cause an eligible notification based on an old confirmation. Gate 7 cannot pass while old clients can still change food preferences and the server has no guard.

---

## 11. Stage 8 — Legacy profile handling

### Deployment order

1. Refactor `upsertProfile` into:
   - basics/display/non-food update;
   - no food fields.
2. Ensure the legacy mirror is updated only by the RPC.
3. Add a guard that a display-name or budget update does not send a full prefs object.
4. Keep reading legacy fields only for old clients.

### Preconditions

- Stage 7 stable.
- No new client path writes food via `profiles`.

### Validation

- `upsertProfile` payload contains no diet/allergies/allergyStatus.
- A name edit cannot revert a newer preference revision.
- Old clients still read the mirror.
- New clients read the authoritative table.

### Rollback

Re-enable the old profile write path only if it is safe; it must not be allowed to change the authoritative table. If it does, notifications remain suppressed.

### Older clients

Still allowed until stage 9.

---

## 12. Stage 9 — Retire the old write path

### Deployment order

1. Stop supporting old clients.
2. Remove food fields from legacy profile writes entirely.
3. Optionally freeze the legacy mirror with a trigger.
4. Keep the mirror for display/history if needed.
5. Do not drop the authoritative table.

### Preconditions

- Old-client support window closed.
- Notification eligibility no longer depends on any legacy field.
- Rollback plan to a B0.8 client is tested.

### Validation

- Only the RPC writes food.
- Old client writes are rejected or cannot affect authority.
- Notification eligibility uses only `user_food_preferences`.

### Rollback

A code rollback is possible while the table remains. Full removal of the table requires a separate approved migration and archive, not an incident rollback.

---

## 13. Old clients and unconditional profile upserts

The old client can:

- read `profiles`;
- update `profiles`;
- overwrite `diet_preference` and `extras` with a stale snapshot.

It cannot:

- write `user_food_preferences`;
- increment its revision;
- clear `conflict_blocked`;
- make a gen 1 row gen 2;
- change notification eligibility.

Therefore the new authority is protected. The remaining risk is **invisible old-client food edits**: the old client changes the mirror, but the new table and notifications continue using the last B0.8 document. Mitigations:

1. Backfilled rows stay gen 1 (not eligible).
2. Notifications require gen 2.
3. Stage 7 waits until old clients cannot edit food, or a legacy-write guard suppresses.
4. The RPC mirrors committed values so old clients see the authoritative state until they overwrite it.
5. The new client ignores the mirror.

**Open decision:** whether to add a `legacy_food_write_at` guard during rollout. Recommended if old clients remain active: any authenticated profile update that changes `diet_preference` or allergy extras sets a guard; notifications require the guard to be clear and a newer authoritative commit to exist.

---

## 14. Data preservation

Never delete during rollout/rollback:

- `profiles` rows or extras;
- `user_food_preferences`;
- `food_preference_mutations`;
- registry rows;
- migration audit;
- local owner partitions, drafts and in-flight mutations.

Deletion only through the existing account-deletion cascade or an explicitly approved retention job after the support window.

---

## 15. Rollback matrix

| Stage | Trigger | Action | Data | Compatibility |
|---|---|---|---|---|
| 1 | Policy/function error | Revoke RPC, leave tables | None | Old app unaffected |
| 2 | Backfill mismatch | Stop; keep rows; corrective recompute for revision 1/no mutation | Preserved | Old app unaffected |
| 3 | Comparison noise | Disable job | None | Unaffected |
| 4 | Read error | Flag off | None | Unaffected |
| 5 | CAS conflict storm | Flag off; keep rows; investigate | Preserved | Old path resumes |
| 6 | Outbox loss/bug | Disable offline edits; preserve in-flight | Preserved | CAS online still works |
| 7 | Unsafe notification signal | Disable new read path; B0.6 suppression | Preserved | Old app unaffected |
| 8 | Profile regression | Restore basics-only write; no food authority change | Preserved | New app |
| 9 | Need old clients | Re-enable legacy compatibility, not authority | Preserved | Old app |

---

## 16. Rollout acceptance gates

- [ ] Stage 1 schema review and RLS tests pass.
- [ ] Stage 2 backfill audit matches source.
- [ ] Stage 3 shadow comparison has no unexplained class.
- [ ] Stage 4 read flag is a no-op when off.
- [ ] Stage 5 CAS concurrency tests pass.
- [ ] Stage 6 offline/restart/sign-out tests pass.
- [ ] Stage 7 notification suppression tests pass.
- [ ] Old-client write cannot change authority.
- [ ] Stage 8 no food fields in profile upserts.
- [ ] Stage 9 old path removed only after support window.

No gate is satisfied by a document or a test file; evidence is required.
