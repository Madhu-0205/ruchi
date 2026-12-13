# RUCHI — Phase B0.8.2 Revised Security and Notification Design

## Ownership, RLS, Claim Integrity and Notification Eligibility

Date: 2026-11-15<br>
Phase: B0.8.2<br>
Status: authoritative design, not implementation approval<br>
No SQL here was executed.

Terms: `RUCHI_PHASE_B0_8_2_REVISED_ARCHITECTURE.md` §2.

---

## 1. What changed from B0.8

| Item | B0.8 | B0.8.2 | Finding |
|---|---|---|---|
| Null expected revision | `<>` comparison, bypassable | validated before the read, `IS DISTINCT FROM` | F-01 |
| Allergen revalidation at claim | status only | array shape, elements, invariant, registry, legacy marker | F-02, F-03 |
| Dedup key | unchecked | rejected when null/blank, `NOT NULL` in the ledger | F-10 |
| Legacy write safety | advisory | stored marker + eligibility predicate | F-03 |
| Claim rejections | unrecorded | daily aggregate counters | F-14 |
| Confirmation gate | fixed at 2 | configurable threshold | F-05 |

---

## 2. Security objectives

1. Only the authenticated owner can read their preference row, and only through RLS.
2. No client can write the authoritative row directly.
3. No client can choose a revision, a timestamp, or a derived status.
4. A stale or malformed write can never alter the authoritative document.
5. A notification is never produced from a legacy mirror, a split read, a stale revision, an unconfirmed state or an uninterpretable allergen list.
6. A service-role credential never reaches a browser or a build artefact.
7. No allergen identifier appears in logs, telemetry, audit rows or counters.

---

## 3. Ownership and RLS

| Object | `anon` | `authenticated` | `service_role` |
|---|---|---|---|
| `user_food_preferences` | none | `SELECT` own row only | full (server paths) |
| `food_preference_mutations` | none | none | full |
| `food_allergen_registry` | none | `SELECT` (policy `using (true)`) | full |
| `food_allergen_registry_meta` | none | none | full |
| `food_preference_settings` | none | none | full |
| `food_preference_migration_audit` | none | none | full |
| `notification_suppression_daily` | none | none | full |
| `commit_food_preferences` | denied | execute | execute |
| `resolve_food_preference_conflict` | denied | execute | execute |
| `claim_notification_with_preferences` | denied | denied | execute |
| `profiles` | none | own row select/insert/update (legacy compatibility) | full |

Ownership inside the definer functions is derived from `auth.uid()`; no function accepts a user id parameter except the service-role claim.

---

## 4. `SECURITY DEFINER` hardening

Every definer function must:

1. declare `set search_path = public` (plus `pg_temp` first where the repository's existing style does so);
2. reject `auth.uid() is null` with `errcode 28000` for the two client RPCs;
3. reference every object with a schema-qualified name;
4. be owned by a role that cannot be impersonated by `authenticated`;
5. revoke execute from `public, anon` explicitly, then grant to the intended role;
6. avoid dynamic SQL entirely (no `EXECUTE format(...)` in this design).

The claim function is the only one granted to `service_role`. It accepts `p_user_id` because the cron iterates accounts; that is an accepted consequence of the service role being all-powerful, and it is documented rather than pretended away. The function still validates composition, not identity: it is not an ownership boundary.

---

## 5. RPC validation

### 5.1 `commit_food_preferences`

Validation order (details in Database §5, §6):

1. `auth.uid()` present;
2. mutation id present;
3. expected revision present, `>= 0`, `<= 2^53-1`;
4. schema version exactly 1;
5. diet non-null and in the vocabulary;
6. allergies is an array, passes element validation (1–64 chars each, at most 64 entries, strings only);
7. requested status in the three requestable values;
8. status/array invariant;
9. `p_confirm = true` for a confirmed status.

Only then is the fingerprint computed, the advisory lock taken, the receipt checked and the row read.

### 5.2 `resolve_food_preference_conflict`

Additionally: choice in `('use_server','use_local')`; expected revision `>= 1`.

### 5.3 Replay and tampering

| Attempt | Result |
|---|---|
| Send a revision to be written | impossible: the parameter is an *expected* revision; the next value is computed |
| Send `updated_at`/`created_at` | ignored; server writes them |
| Send `allergy_status = 'unrecognized'` | `status_invalid` (not requestable) |
| Send a confirmed status without `p_confirm` | `confirmation_required` |
| Replay a mutation id with the same payload | stored response, no write |
| Replay with different content | `mutation_reused`, no write |
| Guess another user's mutation id | key is `(user_id, mutation_id)`; no cross-user effect |
| Send an allergen id with whitespace/case variants | preserved verbatim; unknown → `unrecognized` if not in the registry |

---

## 6. Atomic notification claim

### 6.1 Contract

```sql
public.claim_notification_with_preferences(
  p_user_id uuid,
  p_expected_preference_revision bigint,
  p_opportunity_type text,
  p_dedup_key text,
  p_title text,
  p_body text,
  p_destination text,
  p_recipe_id text
) returns jsonb
```

### 6.2 Body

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
  v_min_generation smallint;
  v_legacy_written timestamptz;
  v_reason text;
begin
  ------------------------------------------------------------------
  -- 1. Caller contract. Reject before any read (F-01).
  ------------------------------------------------------------------
  if p_expected_preference_revision is null
     or p_expected_preference_revision < 1 then
    return jsonb_build_object('claimed', false, 'reason', 'expected_revision_invalid');
  end if;

  -- A null dedup key cannot conflict with the partial unique index, so every
  -- run would claim again (F-10).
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

  ------------------------------------------------------------------
  -- 2. Revision identity. IS DISTINCT FROM so a null can never fall through.
  ------------------------------------------------------------------
  if v_pref.revision is distinct from p_expected_preference_revision then
    return jsonb_build_object(
      'claimed', false,
      'reason', 'preference_revision_changed',
      'currentRevision', v_pref.revision
    );
  end if;

  ------------------------------------------------------------------
  -- 3. Guard and static eligibility.
  ------------------------------------------------------------------
  if v_pref.conflict_blocked then
    return jsonb_build_object('claimed', false, 'reason', 'preference_conflict');
  end if;

  select s.min_confirmation_generation into v_min_generation
    from public.food_preference_settings s where s.id;

  if v_pref.schema_version <> 1
     or v_pref.confirmation_generation < coalesce(v_min_generation, 2)
     or v_pref.allergy_status not in ('confirmed_none', 'confirmed_selection')
  then
    return jsonb_build_object('claimed', false, 'reason', 'preferences_not_eligible');
  end if;

  if v_pref.diet is null then
    return jsonb_build_object('claimed', false, 'reason', 'diet_unavailable');
  end if;

  ------------------------------------------------------------------
  -- 4. Document revalidation (F-02). The table only checks "is an array",
  --    and the registry is data that can change after a confirmation.
  ------------------------------------------------------------------
  if not public.food_preference_allergy_array_valid(v_pref.allergies) then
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

  if exists (
    select 1
      from jsonb_array_elements_text(v_pref.allergies) as elem(id)
     where not public.is_known_food_allergen(elem.id)
  ) then
    return jsonb_build_object('claimed', false, 'reason', 'unknown_allergen');
  end if;

  ------------------------------------------------------------------
  -- 5. Operator-forced re-confirmation after a material registry change.
  ------------------------------------------------------------------
  if exists (
    select 1 from public.food_allergen_registry_meta m
     where m.id and m.requires_reconfirmation
       and v_pref.registry_version < m.current_version
  ) then
    return jsonb_build_object('claimed', false, 'reason', 'registry_reconfirmation_required');
  end if;

  ------------------------------------------------------------------
  -- 6. Legacy write guard (F-03). An old client changed the mirror after
  --    this revision; the user has not reviewed it yet.
  ------------------------------------------------------------------
  select p.food_preferences_legacy_written_at into v_legacy_written
    from public.profiles p
   where p.id = p_user_id;

  if v_legacy_written is not null and v_legacy_written > v_pref.updated_at then
    return jsonb_build_object('claimed', false, 'reason', 'legacy_change_pending');
  end if;

  ------------------------------------------------------------------
  -- 7. Claim the ledger slot.
  ------------------------------------------------------------------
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

`notification_ledger.dedup_key` must be `text not null` with `check (length(btrim(dedup_key)) > 0)` in the migration that introduces this design. If the existing table allows nulls, the migration backfills or rejects them before adding the constraint.

### 6.3 Reason codes

| Reason | Meaning | Ledger |
|---|---|---|
| `expected_revision_invalid` | null or `< 1` expected revision; caller defect | none |
| `dedup_key_invalid` | null or blank dedup key | none |
| `missing_preferences` | no row | none |
| `preference_revision_changed` | stored revision ≠ expected | none |
| `preference_conflict` | guard set | none |
| `preferences_not_eligible` | schema, generation or status/array invariant | none |
| `diet_unavailable` | diet null | none |
| `preferences_malformed` | array not an array of 1–64 char strings | none |
| `unknown_allergen` | an ID is not in the active registry | none |
| `registry_reconfirmation_required` | operator flag set and the row predates it | none |
| `legacy_change_pending` | legacy write newer than the revision | none |
| `duplicate` | `(user_id, dedup_key)` exists | existing row kept |
| `claimed: true` | all checks passed | one row |

Every rejection writes no ledger row, so a suppressed run becomes eligible again on a later cycle once the cause is corrected. No rejection is sticky.

### 6.4 Transaction boundary

Validation and the ledger insert occur in **one** function call, therefore one transaction. `FOR SHARE` on the preference row prevents a concurrent commit from completing while the claim runs; the claim reads a revision that cannot change until the transaction ends.

Ordering matters: the revision is compared **before** any eligibility check, so a caller that read revision 7 cannot claim against revision 8 by presenting a document it read from an older read.

---

## 7. Notification eligibility

| Condition | Eligible |
|---|---|
| Row missing | No |
| `schema_version != 1` | No |
| `revision < 1` | No |
| `diet is null` | No |
| `allergy_status = needs_review` | No |
| `allergy_status = unrecognized` | No |
| `confirmed_none` with a non-empty array | No |
| `confirmed_selection` with an empty array | No |
| `allergies` not an array of 1–64 char strings | No |
| Any ID outside the active registry | No |
| `confirmation_generation < min_confirmation_generation` | No |
| `conflict_blocked = true` | No |
| `registry_reconfirmation_required` and row predates it | No |
| Legacy write newer than `updated_at` | No |
| Expected revision null or `< 1` | No |
| `dedup_key` null or blank | No |
| Read, DB or network failure | No |
| All above valid and the claim revision matches | Yes |

This table is the specification. §6 is its only enforcement point. A change to one row is a change to the function, in the same edit, with a matching row in the test matrix.

---

## 8. Concurrency and the post-claim race

**Guarantee.** If a newer revision commits before the claim transaction, the claim sees it and rejects the old expected revision. No notification is produced from a superseded document.

**Exact limit.** If a newer revision commits after the claim transaction but before or during push delivery, the notification may still be delivered from the revision that was current at claim time. A delivered push cannot be recalled. This is the boundary of an external provider and is not claimed otherwise.

**Mitigations.** Short read-to-claim window; no queueing of notifications across cycles after a rejected claim; re-read on the next cycle; prefer fewer, higher-confidence notifications.

**Read path.** `processUser` performs **one** read of `user_food_preferences` together with the profile legacy marker, maps it to `FoodPreferenceAvailability` per §7, and requires `status === "ok"`. There is no legacy fallback, no split diet/allergy read and no route-level bypass. Both `run` and `check-now` call the same function.

Mapping:

| Read outcome | `PreferenceAvailability` | Diet/allergies |
|---|---|---|
| `ok`, confirmed, generation ≥ threshold, no guard, no legacy pending | `ok` | from the same document |
| `ok`, needs_review | `needs_review` | none |
| `ok`, unrecognized | `unrecognized` | none |
| `ok`, guard set | `conflict` | none |
| `ok`, generation below threshold | `legacy_unconfirmed` | none |
| `legacy_change_pending` | `legacy_change_pending` | none |
| `missing` | `missing` | none |
| `legacy` | `legacy` | none |
| `unsupported_schema` | `unavailable` | none |
| `unavailable` | `unavailable` | none |

`generateOpportunities` continues to require `ok`. New `PreferenceAvailability` members: `missing`, `conflict`, `legacy_unconfirmed`, `legacy_change_pending`.

---

## 9. Observability without sensitive data (F-14)

Every rejected claim increments one counter:

```sql
insert into public.notification_suppression_daily (day, reason, count)
values (current_date, v_reason, 1)
on conflict (day, reason) do update set count = public.notification_suppression_daily.count + 1;
```

No user id, no document, no allergen, no dedup key. The caller passes only the reason code. Operators can answer "how many accounts were suppressed for `legacy_change_pending` this week", which is the metric that makes F-03 and F-02 regressions visible.

Allowed telemetry: reason code, outcome code, revision, timings, opaque ids, counts.
Forbidden: allergen identifiers, documents, dedup-key contents, titles containing allergen names.

---

## 10. Threat table

| Threat | Mitigation | Residual |
|---|---|---|
| Direct write to authority | grants revoked; RPC only | service-role misuse |
| Forged revision | server-assigned | none for accepted writes |
| Forged timestamps | server-generated; not used for ordering | none |
| Cross-account read | RLS + code assertion | RLS defect |
| Cross-account mutation | `(user_id, mutation_id)` | none |
| Replay | receipt + fingerprint | receipt retention window |
| Stale overwrite | CAS + advisory + row lock | none |
| Duplicate concurrent request | advisory lock + receipt | none |
| Null revision to skip CAS | validated before read; `IS DISTINCT FROM` | none |
| Unknown allergen reaching a notification | claim revalidation + table check | registry drift between read and claim — closed by the claim re-reading the registry |
| Old client changes allergies | stored marker suppresses | user must review; write not prevented |
| Service key leak | server-only env, no client bundle | operational incident |
| Allergens in logs | codes and counts only | developer error |
| Guard abuse (self-DoS) | account-scoped only; edge rate limit | user can suppress own notifications |
| Push after claim | documented limit | cannot recall |

---

## 11. Old-client safety (F-03)

The legacy mirror is not authority and is not read by notifications. That alone was insufficient: B0.8.1 showed a generation-2 user could change allergies on an old client and stay eligible.

The enforceable chain is now:

1. `profiles_track_legacy_food_write` sets `food_preferences_legacy_written_at` on any food-key change, for every writer, overriding client-supplied values.
2. The claim suppresses when that timestamp is newer than `updated_at` (`legacy_change_pending`).
3. The new client reads `legacy_change_pending`, shows the legacy values for review, and requires an explicit confirmation.
4. The confirmation writes a new revision and clears the marker inside the RPC.
5. Rollout stage 7 cannot pass on the claim alone; it also requires the trigger to be installed and verified.

What is **not** claimed: the old client's write is not prevented, and the old client may still display the values it wrote. That is stated as a limitation, not hidden.

---

## 12. Service-role boundary

- `SUPABASE_SERVICE_ROLE_KEY` remains server-only; never in a client bundle, never in `NEXT_PUBLIC_*`.
- Used by `run/route.ts` and `check-now/route.ts` for the opt-in batch and the claim.
- Every query from the service-role path filters by `user_id` explicitly; RLS is not available to it.
- The claim function is the only service-role RPC in this design.
- No service-role path may read the legacy mirror for eligibility.

---

## 13. Security acceptance list

- [ ] A cannot read B's preference row; B cannot read A's.
- [ ] `authenticated` cannot insert/update/delete the preference row directly.
- [ ] `authenticated` cannot read the mutation ledger.
- [ ] `anon` cannot execute either client RPC.
- [ ] `authenticated` cannot execute the claim.
- [ ] A forged revision parameter does not exist in any signature.
- [ ] A null expected revision is rejected by both client RPCs and the claim.
- [ ] A null or blank dedup key is rejected and inserts nothing.
- [ ] A confirmed status without `p_confirm` is rejected.
- [ ] A non-string array element is rejected by the table and by the RPC.
- [ ] A retired allergen suppresses the claim.
- [ ] A legacy food write suppresses the claim until review.
- [ ] A guard blocks the claim and a resolution clears it.
- [ ] Two concurrent claims with the same dedup key produce one ledger row.
- [ ] No raw allergen appears in any log, counter or audit row.

---

## 14. Open security decisions

| ID | Decision | Recommended |
|---|---|---|
| S1 | Edge rate limit for repeated stale commits | 10 conflicts/hour/account at the edge, then 429 |
| S2 | Suppression counter retention | 90 days |
| S3 | Whether `requires_reconfirmation` is operator-set only | yes |
| S4 | Whether to log claim reason codes to the app logger | aggregate only, never per user |
