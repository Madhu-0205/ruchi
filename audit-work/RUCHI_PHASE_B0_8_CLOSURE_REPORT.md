# RUCHI — Phase B0.8 Closure Report

## Server-Authoritative Food Preference Architecture

Date: 2026-11-15<br>
Phase: B0.8<br>
Status: design complete, implementation not authorized<br>
Repository: branch `main`, HEAD `9bb67bd0226d3d258589e26681e07a724ae04eb1`

---

## 1. Outcome

B0.8 produced the complete implementation specification for Design A:

**server-authoritative food-preference revisions with atomic CAS, idempotent mutations and an owner-scoped durable outbox.**

The phase remained read-only:

- no application source file was modified;
- no existing migration was edited;
- no SQL migration file was created;
- no SQL was executed;
- no database or production data was changed;
- no authentication, dependency, configuration, Docker, commit, push or deployment action was taken;
- HEAD and branch are unchanged.

The working tree already contained extensive uncommitted work before B0.8; it was preserved.

---

## 2. Documents created

1. `audit-work/RUCHI_PHASE_B0_8_IMPLEMENTATION_SPEC.md`
2. `audit-work/RUCHI_PHASE_B0_8_DATABASE_MIGRATION_DESIGN.md`
3. `audit-work/RUCHI_PHASE_B0_8_API_AND_OUTBOX_CONTRACT.md`
4. `audit-work/RUCHI_PHASE_B0_8_CONFLICT_AND_RECOVERY_DESIGN.md`
5. `audit-work/RUCHI_PHASE_B0_8_SECURITY_AND_NOTIFICATION_DESIGN.md`
6. `audit-work/RUCHI_PHASE_B0_8_TEST_ACCEPTANCE_MATRIX.md`
7. `audit-work/RUCHI_PHASE_B0_8_ROLLOUT_AND_ROLLBACK_PLAN.md`
8. `audit-work/RUCHI_PHASE_B0_8_CLOSURE_REPORT.md` (this document)

No existing file was overwritten.

---

## 3. Repository evidence used

### Database

- `supabase/migrations/0001_ruchi_init.sql` — `profiles`, RLS, grants, client-updatable fields.
- `0002_beta_feedback.sql` — RLS/append-only pattern.
- `0003_cooking_stats.sql` — `security definer`, explicit `search_path`, RPC write path.
- `0004_notification_prefs.sql` — RLS and validation-trigger pattern.
- `0005_notification_send_log.sql` — historical notification schema.
- `0006_notification_ledger.sql` — server-authoritative ledger, idempotency index, service-role posture.
- `0007_cooking_stats_dedupe.sql` — latest migration; confirms 0008 is the next free number.
- `supabase/tests/local_emulation.sql`, `verify-0006.sh`, `verify-local.sh` — local Postgres/auth harness.

### Application

- `src/lib/types/index.ts` — `UserPreferences`, `AllergyPreferenceStatus`.
- `src/lib/food/allergens.ts` — canonical 10-ID registry, unknown preservation, review derivation.
- `src/lib/food/recommendation-policy.ts` — browsing, personalized policy and cooking gates.
- `src/lib/auth/supabase-data.ts` — `fetchProfile`, `upsertProfile`, client-written `updated_at`.
- `src/lib/store/index.ts` — `setPrefs`, `scheduleProfilePush`, `signInToPartition`, `serverPrefsForReview`, `sameAllergies`, sign-out.
- `src/lib/store/persistence/envelope.ts` — owner snapshot and local envelope revision.
- `src/lib/store/persistence/storage.ts` — owner-partition storage and stale-envelope check.
- `src/lib/store/persistence/adoption.ts` — guest-to-account adoption rules.
- `src/lib/notifications/pipeline.ts` — independent `fetchDiet`/`fetchAllergies`, `processUser`.
- `src/lib/notifications/opportunities.ts` — `PreferenceAvailability`, `generateOpportunities`.
- `src/lib/notifications/ledger.ts` — current ledger claim and dedup behavior.
- `src/app/api/notifications/run/route.ts` — scheduled service-role batch.
- `src/app/api/notifications/check-now/route.ts` — user-triggered same pipeline.
- Existing tests and B0.7 reports.

---

## 4. Recommended architecture

### Resource

New `public.user_food_preferences` row per account:

- server-assigned `revision`;
- `schema_version`;
- nullable diet for legacy only;
- exact raw allergy array;
- persisted `allergy_status`;
- `confirmation_generation` 0/1/2;
- content hash;
- last mutation id;
- conflict guard;
- server `created_at`/`updated_at`.

### Write

`commit_food_preferences`:

- takes a mutation id and **expected revision**, never the next revision;
- validates schema, diet, status, array shape and size;
- derives unknown identifiers as `unrecognized`;
- uses an account-scoped advisory lock plus row lock;
- assigns `revision + 1` server-side;
- stores an idempotent mutation receipt;
- returns committed, conflict, mutation-reused or invalid;
- mirrors committed values to legacy `profiles` for old clients.

### Read

One committed document. `missing` is not “no allergies.” Legacy, unsupported schema and read failure all suppress notifications.

### Local

Owner-scoped `FoodPreferenceSync`:

- server document and revision;
- latest draft;
- dirty flag;
- in-flight mutation with id, expected revision, fingerprint and attempts;
- persisted conflict copies;
- retry metadata.

The outbox is independent of `scheduleProfilePush`. It survives restart and sign-out, never crosses accounts, and retries the same mutation id after a lost response.

### Conflict

- stale base → server conflict, guard set, no preference change;
- both copies preserved;
- explicit “use account,” “review and replace,” or manual selection;
- no automatic union/intersection;
- another revision during resolution → another conflict, draft preserved.

### Notifications

One read from `user_food_preferences`; eligible only when:

- schema valid;
- revision ≥ 1;
- review confirmed;
- array shape valid;
- all IDs known;
- `confirmation_generation >= 2`;
- `conflict_blocked = false`;
- read succeeded.

An atomic claim helper checks the same revision immediately before claiming the ledger slot. A newer commit before the claim rejects the notification. A commit after the claim cannot recall an already-delivered push; that exact limit is documented.

---

## 5. Key design decisions

| Decision | Result |
|---|---|
| Ordering authority | Server revision, never timestamps |
| Revision assignment | Server function, client sends expected revision |
| Concurrency | Advisory lock + row lock + CAS |
| Idempotency | `(user_id, mutation_id)` receipt with payload fingerprint |
| Duplicate different payload | `mutation_reused`, no write |
| First write | `expected_revision = 0` → revision 1 |
| Conflict state | Persisted locally; server `conflict_blocked` guard |
| Unknown IDs | Preserved; server-derived `unrecognized` |
| Legacy confirmation | Backfill generation 1; not notification-eligible |
| B0.8 confirmation | Generation 2 |
| Notification read | One document, no split diet/allergy reads |
| Claim | Service-role atomic helper, expected preference revision |
| Profile writes | Basics only; food via RPC |
| Old clients | Cannot advance authority; mirror remains |
| Rollback | Keep data; disable paths; never drop in incident |

---

## 6. Important current defects documented

1. `profiles.updated_at` is supplied by the browser, not the server.
2. `upsertProfile` performs an unconditional full-row upsert.
3. A budget or name edit carries the whole prefs object, including allergies.
4. `fetchProfile` ignores `extras.allergyStatus`.
5. `serverPrefsForReview` forces `needs_review` even when the server is confirmed.
6. Conflict detection runs only at sign-in/owner transition.
7. `setPrefs` clears the conflict marker on any allergy edit.
8. There is no durable outbox; a reload can lose a pending write.
9. Two tabs can lose a same-partition update despite the envelope revision check.
10. Notification diet and allergy reads come from independent queries.
11. A stale confirmed snapshot can overwrite a newer one.
12. Legacy profiles can disagree between UI review state and notification readiness.

---

## 7. Risks and limitations

### Design risks

- Migration complexity: new tables, RPC, RLS, backfill, dual-write window.
- Advisory-lock hash collisions (low; still to be reviewed).
- Client/server allergen registry drift.
- Mutation receipt retention vs long-offline clients.
- Local envelope schema change and adoption/eviction/deletion coverage.
- Conflict UI and local state machine are substantial work.
- Notification claim is atomic at claim time, not for the entire push delivery.

### Unavoidable limits

- An offline uncommitted draft is invisible to the server.
- A push already in flight cannot be recalled after a preference change.
- A user can deliberately confirm false allergy information; the server can enforce shape, not truth.
- Browser storage can be deleted or corrupted; unsynced drafts can be lost.
- A malicious client can suppress its own notifications via conflict attempts.

### Rollout risk

Old clients can still write legacy profile food fields. They cannot change authority, but their edits are invisible to the new table. The recommended gate is:

- backfilled rows stay generation 1;
- notifications require generation 2;
- enable notifications only after old-client food writes are no longer possible, or a legacy-write guard suppresses them.

---

## 8. Open decisions requiring approval

1. Allergen registry storage (SQL list vs table).
2. Hash function (`md5` vs SHA-256/pgcrypto).
3. Mutation receipt retention and purge authorization.
4. Conflict guard scope and rate limiting.
5. Confirmation generation gate for notifications.
6. Profile basics write split (`upsert_profile_basics` RPC vs column-only updates).
7. Outbox location (nested owner snapshot vs separate owner-keyed document).
8. Atomic notification claim RPC ownership/permissions.
9. Conflict-copy retention.
10. Legacy null diet representation.
11. “Use account” resolution RPC vs re-confirm commit.
12. Old-client legacy-write guard.
13. Whether migrations are transactional or batched by volume.
14. Staging Supabase availability for live RLS/CAS tests.

---

## 9. Acceptance criteria summary

The full matrix is in `RUCHI_PHASE_B0_8_TEST_ACCEPTANCE_MATRIX.md`.

Minimum bar before implementation approval:

- [ ] Two writers from revision N produce one N+1.
- [ ] A stale writer cannot change values.
- [ ] Same mutation/payload is idempotent.
- [ ] Same mutation/different payload is rejected.
- [ ] RLS: A cannot read B; direct writes denied.
- [ ] Backfill preserves IDs, infers no confirmation, remains idempotent.
- [ ] Offline draft survives restart and sign-out.
- [ ] A→B never sends A's mutation.
- [ ] Adoption conflicts against an existing revision.
- [ ] Unknown IDs preserved and suppressed.
- [ ] Conflict copies survive crash.
- [ ] Notifications suppress on missing/legacy/unrecognized/conflict/schema/read failure.
- [ ] Newer revision before claim prevents send.
- [ ] Old clients cannot advance authority.
- [ ] No raw allergen values in logs.
- [ ] Rollback preserves all committed data.

---

## 10. Verification performed in B0.8

| Check | Result |
|---|---|
| Branch unchanged | `main` |
| HEAD unchanged | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| Application source modified by this phase | No |
| Existing migration modified | No |
| Executable SQL file created | No |
| SQL executed | No |
| Database/production changed | No |
| Dependencies/config/auth changed | No |
| Eight requested documents created | Yes |
| Tracked diff check | Pass (`git diff --check` exit 0) |
| New document trailing whitespace | None found |
| Tests run | None; this phase is documentation-only |

`git diff --check` does not inspect untracked files; the new documents were separately checked for trailing whitespace. The working tree contains pre-existing uncommitted changes unrelated to B0.8.

---

## 11. Stop condition

B0.8 ends here.

No source-code implementation, SQL migration file, database change, commit, push or deployment is authorized. Wait for explicit approval before B0.9 or any implementation work.
