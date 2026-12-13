# RUCHI — Phase B0.8 Security and Notification Design

## Ownership, RLS, CAS Integrity and Notification Eligibility

Date: 2026-11-15<br>
Status: design only

---

## 1. Security objectives

1. A user can read only their own food preference.
2. A client cannot choose, forge or increment the authoritative revision.
3. A client cannot write a preference directly around the CAS RPC.
4. A stale or malformed mutation cannot partially change a preference.
5. A replayed mutation cannot create a duplicate revision.
6. Unknown allergen identifiers are preserved and never silently mapped.
7. Notifications never send from an unverified, ambiguous, stale or unrecognized state.
8. Service-role access is confined to server notification code.
9. Logs do not expose allergen selections.
10. Account deletion removes the food preference and mutation records by cascade.

---

## 2. Actual current security posture

| Area | Current | Evidence | Risk |
|---|---|---|---|
| Profile ownership | RLS `auth.uid() = id` | `0001_ruchi_init.sql` | Correct ownership |
| Profile writes | `grant update`, update-own policy | 0001 | Client can write all columns, including food |
| Revision | None | 0001–0007 | No ordering |
| Timestamp | Client-supplied | `upsertProfile` | Forgeable |
| Food read | `fetchProfile` via client | `supabase-data.ts` | No authoritative revision |
| Notification read | service role `profiles.extras` | `pipeline.ts` | Marker is not revisioned |
| Notification service key | Server-only | `run/route.ts`, `check-now/route.ts` | Correct boundary |
| Unknown IDs | Preserved in app, suppress notifications | `allergens.ts`, `pipeline.ts` | Server has no registry |
| Mutation ledger | None | — | No idempotency |

---

## 3. RLS and grants

### `user_food_preferences`

- RLS enabled.
- SELECT policy: `auth.uid() = user_id`.
- Grants: `select` to `authenticated`; no `insert`, `update`, `delete`.
- `anon`: no access.
- The RPC is `security definer` and performs the write with owner privileges.

### `food_preference_mutations`

- RLS enabled.
- No client policies.
- No client grants.
- Only the RPC reads/writes it.
- Service role can read for support/diagnostics.

### `food_allergen_registry`

- SELECT for authenticated (IDs are not user data).
- No writes for clients.
- Service role/admin can extend.

### `food_preference_migration_audit`

- No client access.
- Counts only; no raw identifiers.
- Service role/admin only.

---

## 4. RPC authorization and validation

`commit_food_preferences`:

```sql
if v_user is null then
  raise exception 'authentication required';
end if;
```

- The user id comes from `auth.uid()`, never a parameter.
- The function has `security definer` and `set search_path = public`.
- No dynamic SQL.
- No caller-controlled table or column names.
- `p_schema_version` must equal 1.
- `p_diet` must be one of the three canonical values.
- `p_allergies` must be a JSON array with ≤64 string elements, each 1–64 characters.
- Status must be one of the four persisted states.
- `confirmed_none` requires empty.
- `confirmed_selection` requires non-empty.
- Unknown IDs force `unrecognized`.
- `unrecognized` cannot be requested directly; it is derived.
- The RPC returns invalid without writing.

### Revision tampering

- The client sends `p_expected_revision`, not the next revision.
- The server derives `current.revision + 1` (or 1 for first insert).
- Direct table updates are revoked.
- A client cannot set `revision`, `updated_at`, `created_at`, `content_hash`, `confirmation_generation` or `conflict_blocked` outside the function.
- A modified client can lie about expected revision and receive conflicts, but cannot make the server accept an arbitrary revision.

### CAS atomicity

- `pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0))` serializes first writes and updates per account.
- `SELECT ... FOR UPDATE` locks the preference row.
- `expected_revision` mismatch returns conflict before any preference update.
- A conflict updates only `conflict_blocked`/`conflict_blocked_at`; it does not change values or revision.
- The mutation receipt is inserted in the same transaction as the preference write.

**Open decision:** confirm advisory-lock collision behavior and whether a unique insert with `ON CONFLICT` is preferred for first write.

---

## 5. Idempotency security

| Attack/failure | Behavior |
|---|---|
| Replay same mutation/payload after commit | Return stored response; no new revision |
| Replay same mutation with different payload | `mutation_reused`; no write |
| Forge another user's mutation id | Scoped by `(user_id, mutation_id)`; RLS/function uses auth.uid |
| Guess a mutation id | UUID v4; even if guessed, user scope applies |
| Reuse mutation id across accounts | Different `user_id` primary key; no collision |
| Spam conflicts | Rate limit at edge; conflicts set guard; receipts retained/bounded |
| Receipt deleted while client retries | CAS still prevents a duplicate revision from a stale base |

No raw payload is needed in logs. The request fingerprint is non-reversible (proposed MD5, not a security boundary).

---

## 6. Service-role boundary

- `SUPABASE_SERVICE_ROLE_KEY` remains server-only.
- `run/route.ts` and `check-now/route.ts` use it for opt-in rows and the pipeline.
- The app client must never receive it.
- The RPC is granted to `authenticated`, not `anon`.
- The notification claim helper is granted only to `service_role` (or invoked by a server-only function).
- Service role can bypass RLS; code must filter every query by the row's `user_id`.

### Notification claim helper

The current pipeline claims a ledger slot with an insert (`src/lib/notifications/ledger.ts` `recordNotification`). To make preference revision and claim atomic:

```sql
create or replace function public.claim_notification_with_preferences(
  p_user_id uuid,
  p_expected_preference_revision bigint,
  p_opportunity_type text,
  p_dedup_key text,
  p_title text,
  p_body text,
  p_destination text,
  p_recipe_id text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pref public.user_food_preferences%rowtype;
  v_id uuid := gen_random_uuid();
begin
  -- Caller contract: p_expected_preference_revision is the `revision` of the
  -- document this claim was built from. A null or non-positive value is a
  -- caller defect, not "no check required". Reject before any read so the
  -- guard can never be skipped by a missing value.
  if p_expected_preference_revision is null
     or p_expected_preference_revision < 1 then
    return jsonb_build_object('claimed', false, 'reason', 'expected_revision_invalid');
  end if;

  -- A null dedup_key cannot conflict with the partial unique index, so every
  -- run would claim again. Reject it rather than send duplicates.
  if p_dedup_key is null or length(btrim(p_dedup_key)) = 0 then
    return jsonb_build_object('claimed', false, 'reason', 'dedup_key_invalid');
  end if;

  select * into v_pref
    from public.user_food_preferences
   where user_id = p_user_id
   for share;

  if not found then
    return jsonb_build_object('claimed', false, 'reason', 'missing_preferences');
  end if;
  -- IS DISTINCT FROM, not <>, so a null on either side can never fall through.
  if v_pref.revision is distinct from p_expected_preference_revision then
    return jsonb_build_object(
      'claimed', false,
      'reason', 'preference_revision_changed',
      'currentRevision', v_pref.revision
    );
  end if;
  if v_pref.conflict_blocked then
    return jsonb_build_object('claimed', false, 'reason', 'preference_conflict');
  end if;
  if v_pref.schema_version <> 1
     or v_pref.confirmation_generation < 2
     or v_pref.allergy_status not in ('confirmed_none', 'confirmed_selection') then
    return jsonb_build_object('claimed', false, 'reason', 'preferences_not_eligible');
  end if;
  if v_pref.diet is null then
    return jsonb_build_object('claimed', false, 'reason', 'diet_unavailable');
  end if;

  -- Revalidate the stored allergen document. The status column alone is not
  -- enough: the table only checks "is a JSON array", and the registry is data
  -- that can change after a confirmation. This is the last gate before a
  -- notification exists, so it fails closed on anything it cannot interpret.
  if jsonb_typeof(v_pref.allergies) is distinct from 'array' then
    return jsonb_build_object('claimed', false, 'reason', 'preferences_malformed');
  end if;

  if exists (
    select 1
      from jsonb_array_elements(v_pref.allergies) as elem(value)
     where jsonb_typeof(elem.value) is distinct from 'string'
  ) then
    return jsonb_build_object('claimed', false, 'reason', 'preferences_malformed');
  end if;

  if v_pref.allergy_status = 'confirmed_none'
     and jsonb_array_length(v_pref.allergies) <> 0 then
    return jsonb_build_object('claimed', false, 'reason', 'preferences_not_eligible');
  end if;

  if v_pref.allergy_status = 'confirmed_selection'
     and jsonb_array_length(v_pref.allergies) = 0 then
    return jsonb_build_object('claimed', false, 'reason', 'preferences_not_eligible');
  end if;

  -- Any ID the registry does not currently recognise makes the stored
  -- confirmation uninterpretable. Suppress; never silently drop the ID.
  if exists (
    select 1
      from jsonb_array_elements_text(v_pref.allergies) as elem(id)
     where not public.is_known_food_allergen(elem.id)
  ) then
    return jsonb_build_object('claimed', false, 'reason', 'unknown_allergen');
  end if;

  insert into public.notification_ledger (
    id, user_id, opportunity_type, dedup_key, title, body, destination, recipe_id, status
  )
  values (
    v_id, p_user_id, p_opportunity_type, p_dedup_key,
    p_title, p_body, p_destination, p_recipe_id, 'sent'
  )
  on conflict (user_id, dedup_key) do nothing;

  if not found then
    return jsonb_build_object('claimed', false, 'reason', 'duplicate');
  end if;

  return jsonb_build_object('claimed', true, 'ledgerId', v_id);
end;
$$;

revoke all on function public.claim_notification_with_preferences(
  uuid, bigint, text, text, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.claim_notification_with_preferences(
  uuid, bigint, text, text, text, text, text, text
) to service_role;
```

This is a proposed function, not created in B0.8.

#### Claim reason codes

| Reason | Meaning | Ledger effect |
|---|---|---|
| `expected_revision_invalid` | Null or `< 1` expected revision; caller defect | none |
| `dedup_key_invalid` | Null or blank dedup key | none |
| `missing_preferences` | No preference row for the user | none |
| `preference_revision_changed` | Stored revision is not the expected one | none |
| `preference_conflict` | `conflict_blocked` is set | none |
| `preferences_not_eligible` | Schema, generation or status/array invariant fails | none |
| `diet_unavailable` | Diet is null | none |
| `preferences_malformed` | `allergies` is not an array of strings | none |
| `unknown_allergen` | An ID in the array is not in the active registry | none |
| `duplicate` | `(user_id, dedup_key)` already exists | existing row kept |
| `claimed: true` | All checks passed and the ledger row was inserted | one row |

Every rejection returns `claimed: false` with no ledger row, so a suppressed run can be retried on the next cycle once the cause is corrected (a new confirmation, a new registry entry, a cleared guard). No rejection is sticky.

#### Validation order and authority

The function validates in this order, and each stage is a hard stop:

1. caller parameters (expected revision, dedup key);
2. row presence and revision identity;
3. `conflict_blocked`;
4. schema version, `confirmation_generation`, `allergy_status`;
5. `diet`;
6. allergen document shape, status/array invariant and registry membership;
7. ledger claim.

Stages 4 and 6 together are the executable form of the eligibility table in §8. That table is the specification; this function is its only enforcement point, so the two must be edited together. `is_known_food_allergen` is declared `security invoker`; inside this `security definer` function with `set search_path = public` it executes as the function owner and can read `food_allergen_registry`. If that helper is ever changed to reject callers without their own SELECT privilege, this function must be updated in the same migration.

Why the registry check lives here as well as in `commit_food_preferences`: the commit validates what is written, but the registry can change afterwards, and a service-role write can bypass the commit entirely. The claim is the only point that sees the current registry and the stored row at the same moment, so it must not delegate this check to the write path.

`FOR SHARE` prevents a concurrent preference update from committing **while the claim transaction runs**. It does not block after the transaction ends. The notification can still send after a newer revision commits following the claim. The guarantee is: **the preference revision was authoritative at claim time**.

---

## 7. Notification read design

Replace the two independent reads in `src/lib/notifications/pipeline.ts` (`fetchDiet`, `fetchAllergies`) with one function:

```ts
export async function fetchFoodPreferenceDocument(
  supabase: SupabaseClient,
  userId: string,
): Promise<FoodPreferenceRead> { ... }
```

`processUser` then maps:

| Read result | `ServerSignals.preferences` | Diet/allergies |
|---|---|---|
| `ok`, confirmed, generation 2, no conflict | `ok` | from the same document |
| `ok`, needs_review | `needs_review` | none |
| `ok`, unrecognized | `unrecognized` | none |
| `ok`, confirmed generation < 2 | `legacy` / `needs_review` | none |
| `ok`, conflict_blocked | `conflict` | none |
| `missing` | `missing` | none |
| `legacy` | `legacy` | none |
| `unsupported_schema` | `unavailable` | none |
| `unavailable` | `unavailable` | none |

`generateOpportunities` continues to require `status === "ok"`. No new path may bypass it.

### Required type changes

- `PreferenceAvailability` in `src/lib/notifications/opportunities.ts` gains `{ status: "missing" }` and `{ status: "conflict" }`.
- `PreferenceRead` in `pipeline.ts` gains `missing` and `unsupported_schema`.
- `ServerSignals.diet`/`allergies` are set only from the committed document.
- Both API routes continue to call `processUser`; no route-level fallback is permitted.

---

## 8. Notification eligibility table

| Condition | Eligible |
|---|---|
| Row missing | No |
| `schema_version != 1` | No |
| `revision < 1` | No |
| `diet is null` | No |
| `allergy_status = needs_review` | No |
| `allergy_status = unrecognized` | No |
| `allergy_status = confirmed_none` with nonempty array | No |
| `allergy_status = confirmed_selection` with empty array | No |
| Any ID outside registry | No |
| `confirmation_generation < 2` | No |
| `conflict_blocked = true` | No |
| `allergies` is not a JSON array of strings | No |
| Expected revision is null or `< 1` | No |
| `dedup_key` is null or blank | No |
| Read/DB/network failure | No |
| All above valid, claim revision matches | Yes |

This table is the specification; §6 `claim_notification_with_preferences` is its only enforcement point. A change to one row is a change to the function's checks, in the same edit, with the matching row in `RUCHI_PHASE_B0_8_TEST_ACCEPTANCE_MATRIX.md` §5.

---

## 9. Concurrent notification and preference update

### Guarantee

If a newer preference revision commits **before** the claim transaction, the claim sees the new revision and rejects the old expected revision. No notification is sent from the old snapshot.

### Exact limit

If a new revision commits **after** the claim transaction and before/during push delivery, the notification may still be delivered from the revision that was current at claim time. Delivery cannot be recalled. This is the unavoidable boundary of an external push provider.

### Mitigation

- Keep the read-to-claim window short.
- Use the atomic claim helper.
- Do not queue notifications for later after a failed claim.
- Re-read on the next cycle.
- Prefer fewer, higher-confidence notifications.

No claim is made that an offline device's uncommitted draft is visible to the server.

---

## 10. Threat table

| Threat | Mitigation | Residual |
|---|---|---|
| Client writes own row directly | Direct writes revoked; RPC only | Service-role misuse |
| Client forges revision | Server assigns | None for accepted writes |
| Client forges timestamp | Timestamps server-generated; not used for order | Display metadata |
| Cross-user read | RLS `auth.uid()` + code filter | RLS bug |
| Cross-user mutation id | `(user_id, mutation_id)` scope | UUID guess has no cross-user effect |
| Replay | Mutation ledger | Receipt retention |
| Stale overwrite | CAS + row lock | None |
| Concurrent write | One winner | None |
| Conflict guard abuse | Rate limit; self-only DoS | User can suppress own notifications |
| Unknown ID dropped | Preserve + unrecognized | Registry drift |
| Notification during ambiguity | Eligibility gate + conflict guard | External push after claim |
| Offline draft invisible | UI copy + no server claim | Unavoidable |
| Old client writes legacy mirror | New table authoritative; notifications ignore mirror | Legacy UI may show stale values |
| Old client changes allergies | Does not advance authority | Notifications may use last committed state until new client confirms |
| Service key leak | Server-only env; no client bundle | Operational incident |
| Logs expose allergens | Codes/counts only | Developer error |

---

## 11. Old-client rollout safety

During rollout, old clients can still update `profiles` but cannot write `user_food_preferences`.

Therefore:

- Backfilled confirmed rows have `confirmation_generation = 1`.
- Notifications require `generation >= 2`.
- A user must explicitly confirm through a B0.8 client before notifications resume.
- This prevents an old client's invisible allergy change from coexisting with an eligible backfilled confirmation.

This is a deliberate notification pause for existing accounts. It is fail-closed and must be communicated in the rollout plan.

---

## 12. Observability without sensitive data

Allowed signals:

- `food_preference_commit_total{outcome}`
- `food_preference_cas_conflict_total`
- `food_preference_mutation_reused_total`
- `food_preference_conflict_blocked_total`
- `food_preference_unrecognized_total`
- `food_preference_legacy_total`
- `food_preference_schema_unsupported_total`
- notification suppression reason counters
- migration audit counts
- outbox age histogram (client, no IDs)
- retry count

Forbidden:

- raw `allergies` arrays;
- labels of user-selected allergens;
- full preference JSON;
- mutation payloads;
- user email or display name alongside preference state.

Support diagnostics should show codes, revision numbers, timestamps and counts, not the list of allergens.

---

## 13. Security acceptance tests

- [ ] User A can SELECT their row; user B cannot.
- [ ] `authenticated` cannot INSERT/UPDATE/DELETE `user_food_preferences`.
- [ ] `authenticated` cannot read `food_preference_mutations`.
- [ ] `anon` cannot execute the commit RPC.
- [ ] A forged revision parameter does not exist in the signature.
- [ ] The RPC ignores `updated_at`/`created_at` supplied by a caller.
- [ ] Unknown IDs are preserved and stored as `unrecognized`.
- [ ] A malformed array is rejected with no partial write.
- [ ] Concurrent commits at revision 4 produce exactly one revision 5.
- [ ] Replaying a committed mutation creates no revision 6.
- [ ] Reusing a mutation id with a different payload returns `mutation_reused`.
- [ ] A conflict sets the guard and notifications suppress.
- [ ] A valid commit clears the guard.
- [ ] Missing/legacy/unrecognized/conflict/read-failure all produce zero deliveries.
- [ ] The claim helper rejects a changed preference revision.
- [ ] The claim helper rejects a null or non-positive expected revision, with no ledger row.
- [ ] The claim helper rejects a null or blank dedup key, with no ledger row.
- [ ] The claim helper suppresses a `confirmed_none` row with a nonempty array, a `confirmed_selection` row with an empty array, and any non-string array element.
- [ ] The claim helper suppresses when a stored allergen ID is no longer in the active registry, and the ledger stays empty.
- [ ] No raw allergen value appears in logs or audit rows.

---

## 14. Open security decisions

1. Rate limit for commit RPC (per account/IP) and where it lives.
2. Mutation receipt retention and purge authorization.
3. Advisory lock vs unique insert for first write.
4. `md5` vs SHA-256.
5. Whether the profile legacy food mirror should be frozen by trigger after rollout.
6. Whether conflict guard should block all notifications or only recipe-bearing ones.
7. Whether a dedicated service-role DB role should own the claim function instead of `service_role`.
8. How support can diagnose a user's state without reading allergen values.
