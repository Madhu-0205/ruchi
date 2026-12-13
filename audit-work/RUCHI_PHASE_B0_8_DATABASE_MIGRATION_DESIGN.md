# RUCHI — Phase B0.8 Database Migration Design

## `user_food_preferences` + CAS Commit + Legacy Backfill

Date: 2026-11-15<br>
Status: proposed, not applied<br>
Target migration: `0008_food_preference_revisions.sql` (new file, not created in B0.8)

---

## 1. Current database facts

From the actual migrations:

| Fact | Evidence |
|---|---|
| Profiles are 1:1 with `auth.users` | `supabase/migrations/0001_ruchi_init.sql`: `profiles.id references auth.users(id) on delete cascade` |
| Diet vocabulary | `diet_preference text check (... 'vegetarian', 'eggetarian', 'non-vegetarian')` |
| Allergies are in `extras` JSON | `extras jsonb not null default '{}'`; no typed column |
| Profile RLS allows client update | `profiles_update_own` with `auth.uid() = id` |
| Profile grants allow insert/update | `grant select, insert, update on public.profiles to authenticated` |
| `updated_at` is not server-owned | 0001 default only; `upsertProfile` writes `new Date().toISOString()` |
| No revisions, mutation ids or conflict state | No such columns/tables in 0001–0007 |
| Functions use `security definer` + explicit `search_path` | 0001 `record_completed_meal_day`, 0003 `record_cooking_completion` |
| Notification ledger uses a unique dedup key | 0006 `notification_ledger_dedup` |
| Latest existing migration is 0007 | `supabase/migrations/0007_cooking_stats_dedupe.sql` |

No connected production database was inspected in this phase. The design is based on migration files and application services. That is a limitation, not a claim about live data.

---

## 2. Recommendation

Use a dedicated **`public.user_food_preferences`** table.

Reasons:

- unrelated profile writes cannot replace the authoritative food document;
- revision assignment belongs to a row that only the RPC updates;
- RLS can grant clients SELECT only;
- notification workers can read one row with one revision;
- legacy `profiles` remains intact for old clients and rollback.

Rejected alternatives:

- **Versioned fields inside `profiles.extras`**: client-controlled revision; old clients erase metadata; no atomic server increment without a function anyway.
- **Add columns to `profiles`**: profile upserts still mix display name, food and other fields; one row remains a broad write target.
- **No new schema (suppression only)**: does not solve stale overwrites.

---

## 3. Proposed tables

### 3.1 Allergen registry

```sql
create table if not exists public.food_allergen_registry (
  id text primary key,
  label text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.food_allergen_registry (id, label)
values
  ('milk', 'Milk & dairy'),
  ('egg', 'Egg'),
  ('wheat', 'Wheat / gluten'),
  ('peanut', 'Peanut'),
  ('tree_nut', 'Tree nuts'),
  ('sesame', 'Sesame'),
  ('soy', 'Soy'),
  ('fish', 'Fish'),
  ('shellfish', 'Shellfish / prawn'),
  ('mustard', 'Mustard')
on conflict (id) do nothing;

alter table public.food_allergen_registry enable row level security;

drop policy if exists "food_allergen_registry_select" on public.food_allergen_registry;
create policy "food_allergen_registry_select" on public.food_allergen_registry
  for select to authenticated using (true);

grant select on public.food_allergen_registry to authenticated;
revoke insert, update, delete on public.food_allergen_registry from authenticated;
revoke all on public.food_allergen_registry from anon;
```

The app's `ALLERGENS` list in `src/lib/food/allergens.ts` is the source of truth for the UI. The SQL seed must be updated in the same release. A test must compare the expected ten IDs; drift makes new IDs `unrecognized`, which is fail-closed.

### 3.2 Preference table

```sql
create table if not exists public.user_food_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,

  revision bigint not null
    constraint user_food_preferences_revision_positive check (revision >= 1),

  schema_version smallint not null default 1
    constraint user_food_preferences_schema_version check (schema_version = 1),

  -- Nullable only for an old profile with no valid diet. A new commit
  -- requires a non-null value. Do not invent a diet for legacy data.
  diet text
    constraint user_food_preferences_diet
    check (diet is null or diet in ('vegetarian', 'eggetarian', 'non-vegetarian')),

  allergies jsonb not null default '[]'::jsonb
    constraint user_food_preferences_allergies_shape
    check (
      jsonb_typeof(allergies) = 'array'
      and jsonb_array_length(allergies) <= 64
    ),

  allergy_status text not null
    constraint user_food_preferences_status
    check (allergy_status in (
      'needs_review', 'confirmed_none', 'confirmed_selection', 'unrecognized'
    )),

  -- 0 = never confirmed / legacy; 1 = B0.6 marker backfill;
  -- 2 = confirmed through the B0.8 CAS RPC.
  confirmation_generation smallint not null default 0
    constraint user_food_preferences_confirmation_generation
    check (confirmation_generation between 0 and 2),

  content_hash text not null
    constraint user_food_preferences_hash_shape check (char_length(content_hash) = 32),

  last_mutation_id uuid,

  conflict_blocked boolean not null default false,
  conflict_blocked_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint user_food_preferences_status_shape check (
    (allergy_status = 'confirmed_none' and jsonb_array_length(allergies) = 0)
    or (allergy_status = 'confirmed_selection' and jsonb_array_length(allergies) > 0)
    or (allergy_status = 'unrecognized' and jsonb_array_length(allergies) > 0)
    or allergy_status = 'needs_review'
  )
);

create index if not exists user_food_preferences_updated_idx
  on public.user_food_preferences (updated_at desc);
```

The JSON array element type is validated in the RPC and in the backfill. A table-level CHECK for every element would be a subquery; the RPC is the only write path for authenticated clients, and service-role writes are operational only.

### 3.3 Mutation ledger

```sql
create table if not exists public.food_preference_mutations (
  user_id uuid not null references auth.users (id) on delete cascade,
  mutation_id uuid not null,
  request_fingerprint text not null,
  outcome text not null
    constraint food_preference_mutations_outcome
    check (outcome in ('committed', 'conflict')),
  resulting_revision bigint,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, mutation_id)
);

create index if not exists food_preference_mutations_created_idx
  on public.food_preference_mutations (created_at);
```

Only committed and conflict responses are stored. `invalid` and `mutation_reused` are not stored, so a malformed request can be corrected and retried with the same mutation id without a false “already applied” result.

### 3.4 Migration audit

```sql
create table if not exists public.food_preference_migration_audit (
  id bigserial primary key,
  run_at timestamptz not null default now(),
  source_count bigint not null,
  inserted_count bigint not null,
  existing_count bigint not null,
  confirmed_none_count bigint not null,
  confirmed_selection_count bigint not null,
  needs_review_count bigint not null,
  unrecognized_count bigint not null,
  unknown_id_rows bigint not null,
  null_diet_rows bigint not null,
  validation_ok boolean not null,
  notes jsonb not null default '{}'::jsonb
);

alter table public.food_preference_migration_audit enable row level security;
-- No client policy. Service role/admin only.
revoke all on public.food_preference_migration_audit from authenticated, anon;
```

The audit stores counts only. It must not store allergen arrays or identifiers.

---

## 4. Registry helper

```sql
create or replace function public.is_known_food_allergen(p_id text)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1
      from public.food_allergen_registry r
     where r.id = p_id
       and r.active = true
  );
$$;

revoke all on function public.is_known_food_allergen(text) from public, anon;
grant execute on function public.is_known_food_allergen(text) to authenticated;
```

This is a read-only derivation. It does not convert an identifier.

---

## 5. CAS commit function

Proposed signature:

```sql
public.commit_food_preferences(
  p_mutation_id uuid,
  p_expected_revision bigint,
  p_schema_version smallint,
  p_diet text,
  p_allergies jsonb,
  p_requested_status text
) returns jsonb
```

### 5.1 Proposed implementation shape

The following is a design-level PL/pgSQL sketch, not a migration to apply. It follows the existing 0001/0003/0006 style: `security definer`, explicit `search_path`, `auth.uid()` gate, explicit revokes.

```sql
create or replace function public.commit_food_preferences(
  p_mutation_id uuid,
  p_expected_revision bigint,
  p_schema_version smallint,
  p_diet text,
  p_allergies jsonb,
  p_requested_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_current public.user_food_preferences%rowtype;
  v_next bigint;
  v_status text;
  v_generation smallint := 0;
  v_unknown boolean := false;
  v_fingerprint text;
  v_existing public.food_preference_mutations%rowtype;
  v_response jsonb;
  v_doc jsonb;
begin
  if v_user is null then
    raise exception 'authentication required';
  end if;

  if p_mutation_id is null then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'mutation_id_required');
  end if;
  if p_expected_revision is null or p_expected_revision < 0 then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'expected_revision_invalid');
  end if;
  if p_schema_version is distinct from 1 then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'unsupported_schema');
  end if;
  if p_diet is null or p_diet not in ('vegetarian', 'eggetarian', 'non-vegetarian') then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'diet_invalid');
  end if;
  if p_allergies is null or jsonb_typeof(p_allergies) <> 'array' then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'allergies_not_array');
  end if;
  if jsonb_array_length(p_allergies) > 64 then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'allergies_too_large');
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_allergies) e
     where jsonb_typeof(e) <> 'string'
        or char_length(e #>> '{}') = 0
        or char_length(e #>> '{}') > 64
  ) then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'allergen_id_invalid');
  end if;
  if p_requested_status not in (
    'needs_review', 'confirmed_none', 'confirmed_selection', 'unrecognized'
  ) then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'status_invalid');
  end if;

  -- The request fingerprint covers the exact payload and expected revision.
  v_fingerprint := md5(
    concat_ws('|',
      p_schema_version::text,
      p_diet,
      p_allergies::text,
      p_requested_status,
      p_expected_revision::text
    )
  );

  -- One lock per account serializes first-write and CAS races.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  select * into v_existing
    from public.food_preference_mutations
   where user_id = v_user and mutation_id = p_mutation_id;

  if found then
    if v_existing.request_fingerprint <> v_fingerprint then
      return jsonb_build_object(
        'ok', false,
        'outcome', 'mutation_reused',
        'mutationId', p_mutation_id,
        'reason', 'different_payload'
      );
    end if;
    return v_existing.response;
  end if;

  select * into v_current
    from public.user_food_preferences
   where user_id = v_user
   for update;

  if not found then
    if p_expected_revision <> 0 then
      v_response := jsonb_build_object(
        'ok', false,
        'outcome', 'conflict',
        'expectedRevision', p_expected_revision,
        'current', null,
        'reason', 'no_current_document'
      );
      insert into public.food_preference_mutations
        (user_id, mutation_id, request_fingerprint, outcome, resulting_revision, response)
      values
        (v_user, p_mutation_id, v_fingerprint, 'conflict', null, v_response);
      return v_response;
    end if;
    v_next := 1;
  else
    if p_expected_revision <> v_current.revision then
      update public.user_food_preferences
         set conflict_blocked = true,
             conflict_blocked_at = now()
       where user_id = v_user;

      v_response := jsonb_build_object(
        'ok', false,
        'outcome', 'conflict',
        'expectedRevision', p_expected_revision,
        'current', jsonb_build_object(
          'userId', v_current.user_id,
          'revision', v_current.revision,
          'schemaVersion', v_current.schema_version,
          'diet', v_current.diet,
          'allergies', v_current.allergies,
          'review', v_current.allergy_status,
          'confirmationGeneration', v_current.confirmation_generation,
          'contentHash', v_current.content_hash,
          'updatedAt', v_current.updated_at,
          'conflictBlocked', true
        )
      );
      insert into public.food_preference_mutations
        (user_id, mutation_id, request_fingerprint, outcome, resulting_revision, response)
      values
        (v_user, p_mutation_id, v_fingerprint, 'conflict', v_current.revision, v_response);
      return v_response;
    end if;
    v_next := v_current.revision + 1;
  end if;

  select exists (
    select 1
      from jsonb_array_elements_text(p_allergies) id
     where not public.is_known_food_allergen(id)
  ) into v_unknown;

  if v_unknown then
    v_status := 'unrecognized';
    v_generation := 0;
  elsif p_requested_status = 'needs_review' then
    v_status := 'needs_review';
    v_generation := 0;
  elsif p_requested_status = 'confirmed_none' then
    if jsonb_array_length(p_allergies) <> 0 then
      return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'confirmed_none_nonempty');
    end if;
    v_status := 'confirmed_none';
    v_generation := 2;
  elsif p_requested_status = 'confirmed_selection' then
    if jsonb_array_length(p_allergies) = 0 then
      return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'confirmed_selection_empty');
    end if;
    v_status := 'confirmed_selection';
    v_generation := 2;
  else
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'unrecognized_not_requestable');
  end if;

  v_doc := jsonb_build_object(
    'userId', v_user,
    'revision', v_next,
    'schemaVersion', 1,
    'diet', p_diet,
    'allergies', p_allergies,
    'review', v_status,
    'confirmationGeneration', v_generation,
    'contentHash', md5(p_diet || '|' || p_allergies::text || '|' || v_status),
    'lastMutationId', p_mutation_id,
    'conflictBlocked', false
  );

  insert into public.user_food_preferences
    (user_id, revision, schema_version, diet, allergies, allergy_status,
     confirmation_generation, content_hash, last_mutation_id,
     conflict_blocked, conflict_blocked_at)
  values
    (v_user, v_next, 1, p_diet, p_allergies, v_status,
     v_generation, md5(p_diet || '|' || p_allergies::text || '|' || v_status),
     p_mutation_id, false, null)
  on conflict (user_id) do update
    set revision = excluded.revision,
        schema_version = excluded.schema_version,
        diet = excluded.diet,
        allergies = excluded.allergies,
        allergy_status = excluded.allergy_status,
        confirmation_generation = excluded.confirmation_generation,
        content_hash = excluded.content_hash,
        last_mutation_id = excluded.last_mutation_id,
        conflict_blocked = false,
        conflict_blocked_at = null,
        updated_at = now();

  -- Legacy mirror for old clients. It is not authoritative.
  update public.profiles
     set diet_preference = p_diet,
         extras = coalesce(extras, '{}'::jsonb) || jsonb_build_object(
           'allergies', p_allergies,
           'allergyStatus', v_status
         ),
         updated_at = now()
   where id = v_user;

  v_doc := jsonb_build_object(
    'userId', v_user,
    'revision', v_next,
    'schemaVersion', 1,
    'diet', p_diet,
    'allergies', p_allergies,
    'review', v_status,
    'confirmationGeneration', v_generation,
    'contentHash', md5(p_diet || '|' || p_allergies::text || '|' || v_status),
    'lastMutationId', p_mutation_id,
    'conflictBlocked', false,
    'createdAt', coalesce(v_current.created_at, now()),
    'updatedAt', now()
  );

  v_response := jsonb_build_object(
    'ok', true,
    'outcome', 'committed',
    'document', v_doc
  );

  insert into public.food_preference_mutations
    (user_id, mutation_id, request_fingerprint, outcome, resulting_revision, response)
  values
    (v_user, p_mutation_id, v_fingerprint, 'committed', v_next, v_response);

  return v_response;
end;
$$;

revoke all on function public.commit_food_preferences(uuid, bigint, smallint, text, jsonb, text)
  from public, anon;
grant execute on function public.commit_food_preferences(uuid, bigint, smallint, text, jsonb, text)
  to authenticated;
```

### 5.2 Notes on the sketch

- The advisory lock is per account. It makes the no-row first-write race deterministic.
- `SELECT ... FOR UPDATE` is the row lock after the first row exists.
- `revision + 1` is assigned **inside the function**.
- `updated_at` is `now()` on the server.
- `conflict_blocked` is a safety guard, not a revision. It blocks notifications until a later successful commit clears it.
- `confirmation_generation = 2` only for accepted confirmed states. Unknown IDs force generation 0.
- The legacy mirror update is best-effort for old clients; the authoritative table has already been written in the same transaction.
- `createdAt` in the returned document uses `v_current.created_at` before the insert; on first insert, `now()` is acceptable but the sketch should capture the inserted row for exactness. Implementation should return the stored row after insert.

### 5.3 Function return contract

| Outcome | Shape |
|---|---|
| `committed` | `{ ok: true, outcome: "committed", document: {...} }` |
| `conflict` | `{ ok: false, outcome: "conflict", expectedRevision, current: {...}|null, reason }` |
| `mutation_reused` | `{ ok: false, outcome: "mutation_reused", mutationId, reason: "different_payload" }` |
| `invalid` | `{ ok: false, outcome: "invalid", reason }` |

Business outcomes return JSON; database failures raise and roll back the transaction.

---

## 6. RLS and grants

```sql
alter table public.user_food_preferences enable row level security;

drop policy if exists "user_food_preferences_select_own" on public.user_food_preferences;
create policy "user_food_preferences_select_own" on public.user_food_preferences
  for select to authenticated using (auth.uid() = user_id);

grant select on public.user_food_preferences to authenticated;
revoke insert, update, delete on public.user_food_preferences from authenticated;
revoke all on public.user_food_preferences from anon;

alter table public.food_preference_mutations enable row level security;
-- No client policy and no client grant: the RPC is the only access path.
revoke all on public.food_preference_mutations from authenticated, anon;
```

Service role bypasses RLS for notification reads. The app must never ship the service-role key. The notification cron already uses it server-side in `src/app/api/notifications/run/route.ts`.

### Important profile-policy change

The existing `profiles_update_own` policy and `grant update` remain for legacy client compatibility. The new client must stop sending food fields through `upsertProfile`.

If the product requires a database-level guarantee that a new client cannot write legacy food fields, add a `BEFORE UPDATE` trigger that preserves `diet_preference` and the allergy keys when the caller is `authenticated`. That trigger is **not proposed for 0008** because old clients need the mirror. The authoritative table is unaffected either way.

---

## 7. Backfill

### 7.1 Mapping rules

| Legacy condition | New `diet` | New `allergies` | New status | Generation |
|---|---|---|---|---|
| Valid diet, valid B0.6 `confirmed_none` + empty | preserved | `[]` | `confirmed_none` | 1 |
| Valid diet, valid `confirmed_selection` + nonempty known IDs | preserved | exact array | `confirmed_selection` | 1 |
| Any unknown ID | preserved | exact array | `unrecognized` | 0 |
| Missing marker / mismatched marker | preserved | exact string array | `needs_review` | 0 |
| Missing/invalid diet | null | exact string array | `needs_review` | 0 |
| `extras.allergies` absent | preserved/null | `[]` | `needs_review` | 0 |
| Non-array or non-string entries | preserved/null | `[]` in new table; raw stays in `profiles` | `needs_review` | 0 |

The raw legacy `profiles.extras` is never deleted or rewritten by the backfill. Malformed entries remain recoverable there even if the new table cannot represent them as typed IDs.

### 7.2 Proposed backfill

```sql
with source as (
  select
    p.id as user_id,
    case
      when p.diet_preference in ('vegetarian', 'eggetarian', 'non-vegetarian')
      then p.diet_preference else null
    end as diet,
    case
      when jsonb_typeof(p.extras -> 'allergies') = 'array'
      then p.extras -> 'allergies'
      else '[]'::jsonb
    end as allergies,
    case
      when jsonb_typeof(p.extras -> 'allergies') = 'array'
       and not exists (
         select 1 from jsonb_array_elements(p.extras -> 'allergies') e
          where jsonb_typeof(e) <> 'string'
       )
      then true else false
    end as array_is_strings,
    p.extras ->> 'allergyStatus' as marker
  from public.profiles p
),
derived as (
  select
    s.*,
    exists (
      select 1 from jsonb_array_elements_text(s.allergies) id
       where not public.is_known_food_allergen(id)
    ) as has_unknown
  from source s
),
classified as (
  select
    d.*,
    case
      when d.diet is null or not d.array_is_strings then 'needs_review'
      when d.has_unknown then 'unrecognized'
      when d.marker = 'confirmed_none'
       and jsonb_array_length(d.allergies) = 0 then 'confirmed_none'
      when d.marker = 'confirmed_selection'
       and jsonb_array_length(d.allergies) > 0 then 'confirmed_selection'
      else 'needs_review'
    end as status
  from derived d
)
insert into public.user_food_preferences (
  user_id, revision, schema_version, diet, allergies, allergy_status,
  confirmation_generation, content_hash, last_mutation_id,
  conflict_blocked, conflict_blocked_at
)
select
  c.user_id,
  1,
  1,
  c.diet,
  c.allergies,
  c.status,
  case when c.status in ('confirmed_none', 'confirmed_selection') then 1 else 0 end,
  md5(coalesce(c.diet, '') || '|' || c.allergies::text || '|' || c.status),
  null,
  false,
  null
from classified c
on conflict (user_id) do nothing;
```

### 7.3 Audit

```sql
insert into public.food_preference_migration_audit (
  source_count, inserted_count, existing_count,
  confirmed_none_count, confirmed_selection_count,
  needs_review_count, unrecognized_count,
  unknown_id_rows, null_diet_rows, validation_ok, notes
)
with counts as (
  select
    (select count(*) from public.profiles) as source_count,
    (select count(*) from public.user_food_preferences) as total_count,
    count(*) filter (where allergy_status = 'confirmed_none') as confirmed_none_count,
    count(*) filter (where allergy_status = 'confirmed_selection') as confirmed_selection_count,
    count(*) filter (where allergy_status = 'needs_review') as needs_review_count,
    count(*) filter (where allergy_status = 'unrecognized') as unrecognized_count,
    count(*) filter (where diet is null) as null_diet_rows
  from public.user_food_preferences
)
select
  source_count,
  total_count,
  greatest(source_count - total_count, 0),
  confirmed_none_count,
  confirmed_selection_count,
  needs_review_count,
  unrecognized_count,
  (select count(*) from public.user_food_preferences
    where allergy_status = 'unrecognized'),
  null_diet_rows,
  (source_count = total_count),
  jsonb_build_object('migration', '0008', 'source', 'profiles')
from counts;
```

The `inserted_count` in this sketch is actually total rows; implementation must capture `GET DIAGNOSTICS` from the insert for exact inserted/existing counts. The audit must be corrected before execution.

### 7.4 Idempotency

- Backfill uses `ON CONFLICT (user_id) DO NOTHING`; reruns never overwrite a committed preference.
- Audit inserts a new run row on each execution.
- A user who confirmed through the RPC before a rerun is skipped.
- A partial/failed migration leaves no audit row for the failed transaction.
- No legacy field is modified.

---

## 8. Migration transaction and failure

The migration should run in one transaction where possible:

1. create registry;
2. create preference table;
3. create mutation ledger;
4. create audit table;
5. create helper and functions;
6. policies/grants;
7. backfill;
8. audit insert;
9. validation queries.

If validation fails, roll back the whole transaction. If the backfill is too large for one transaction, use a reviewed batched procedure with a progress table; do not silently leave a partial row set. Open decision for expected volume.

---

## 9. Rollback

Rollback does **not** delete preference data.

Application rollback:

- stop reading `user_food_preferences`;
- stop CAS writes;
- notifications revert to suppression unless explicitly re-authorized;
- old clients continue using `profiles`.

Database rollback:

- keep `user_food_preferences`, `food_preference_mutations`, registry and audit;
- revoke execute on the RPC;
- optionally disable policies but keep SELECT for diagnostics;
- never drop the tables during an incident.

If the schema itself must be removed after a safe window:

1. export counts and revisions;
2. archive the table (no allergen values in logs);
3. confirm no client version references it;
4. only then drop.

---

## 10. Security review checklist

- [ ] `security definer` functions set `search_path = public`.
- [ ] `auth.uid()` null is rejected.
- [ ] Direct insert/update/delete on `user_food_preferences` is revoked.
- [ ] Clients can only SELECT their own row.
- [ ] Mutation ledger has no client grants.
- [ ] Revision is never accepted from the client.
- [ ] `updated_at` is server-written.
- [ ] Payload size and identifier lengths are bounded.
- [ ] Unknown IDs are preserved, never aliased.
- [ ] Conflict rejection writes only the guard, never a preference value.
- [ ] Service role is limited to the notification/cron server path.
- [ ] No raw allergen arrays are logged.
- [ ] Backfill does not infer confirmation.
- [ ] RLS tests use a second user to prove isolation.

---

## 11. Open database decisions

1. Advisory lock hash function and collision posture.
2. Registry table vs immutable SQL list.
3. `md5` vs SHA-256 (extension availability).
4. Retention and purge job for mutation receipts.
5. Whether `conflict_blocked` should be on the preference row or a separate guard table.
6. Whether `diet` may remain null for legacy rows or a separate `diet_known` flag is clearer.
7. Batched backfill threshold for production volume.
8. Whether profile food fields should be frozen by trigger after rollout.

No SQL in this document has been executed.
