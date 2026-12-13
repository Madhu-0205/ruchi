# RUCHI — Phase B0.8.2 Revised Database Design

## Schema, CAS Commit, Conflict Resolution, Legacy-Write Guard and Backfill

Date: 2026-11-15<br>
Phase: B0.8.2<br>
Status: design only. **No SQL in this document was executed. No migration file was created.**<br>
Target migration (future, not created): `0008_food_preference_revisions.sql`

Terms used here are defined in `RUCHI_PHASE_B0_8_2_REVISED_ARCHITECTURE.md` §2.

---

## 1. What changed from B0.8

| Item | B0.8 | B0.8.2 | Finding |
|---|---|---|---|
| `expected_revision` semantics | ambiguous | `0` = expect no row, `>=1` = exact revision, validated range | F-01 |
| Conflict comparison | `<>` | `IS DISTINCT FROM` on validated input | F-01 |
| Conflict kinds | one | three, with different guard effects | F-01 |
| Confirmation | implicit in status | explicit `p_confirm` parameter | F-05 |
| Conflict response document | incomplete | complete `FoodPreferenceDocument` | F-04 |
| Resolution | none | `resolve_food_preference_conflict` | F-06 |
| Legacy write detection | open decision | column + trigger + eligibility predicate | F-03 |
| `content_hash` | 32 chars, algorithm open | SHA-256 hex, 64 chars | F-08 |
| Registry version | absent | registry + meta + stamped row | F-09 |
| Element validation | RPC only | `IMMUTABLE` validator in table `CHECK` | F-16 |
| Guard consistency | unchecked | table `CHECK` | F-18 |
| Backfill audit | total rows as inserted | `GET DIAGNOSTICS` | F-11 |

---

## 2. Object inventory

| Object | Type | Purpose |
|---|---|---|
| `food_allergen_registry` | table | Active allergen identifiers and their introduction version |
| `food_allergen_registry_meta` | table (single row) | Current registry version and re-confirmation flag |
| `food_preference_settings` | table (single row) | `min_confirmation_generation` and rollout switches |
| `user_food_preferences` | table | The authoritative document |
| `food_preference_mutations` | table | Idempotent mutation receipts |
| `food_preference_migration_audit` | table | Backfill counts only |
| `notification_suppression_daily` | table | Aggregate suppression counters, no user id |
| `profiles.food_preferences_legacy_written_at` | column | Legacy food write marker |
| `food_preference_allergy_array_valid(jsonb)` | function, `IMMUTABLE` | Element-level array validation |
| `is_known_food_allergen(text)` | function, `STABLE` | Registry membership |
| `food_preference_registry_version()` | function, `STABLE` | Current registry version |
| `food_preference_content_hash(text, jsonb, text)` | function, `IMMUTABLE` | Canonical document hash |
| `food_preference_fingerprint(...)` | function, `IMMUTABLE` | Canonical request fingerprint |
| `food_preference_commit_core(...)` | internal function | Single validator and writer |
| `commit_food_preferences(...)` | RPC | Authenticated CAS write |
| `resolve_food_preference_conflict(...)` | RPC | Authenticated conflict resolution |
| `claim_notification_with_preferences(...)` | RPC, service role | Atomic notification claim |
| `profiles_track_legacy_food_write()` | trigger function | Detects legacy food writes |

---

## 3. Tables

### 3.1 Allergen registry and metadata

```sql
create table if not exists public.food_allergen_registry (
  id text primary key,
  label text not null,
  version bigint not null default 1,        -- version in which this ID became active
  active boolean not null default true,
  created_at timestamptz not null default now(),
  retired_at timestamptz,
  constraint food_allergen_registry_id_shape
    check (char_length(id) between 1 and 64 and id = btrim(id)),
  constraint food_allergen_registry_retired
    check ((active and retired_at is null) or (not active))
);

-- One row. Version increments on every material registry change (add or retire).
create table if not exists public.food_allergen_registry_meta (
  id boolean primary key default true
    constraint food_allergen_registry_meta_singleton check (id),
  current_version bigint not null default 1
    constraint food_allergen_registry_meta_version check (current_version >= 1),
  requires_reconfirmation boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.food_allergen_registry_meta (id) values (true)
  on conflict (id) do nothing;

create table if not exists public.food_preference_settings (
  id boolean primary key default true
    constraint food_preference_settings_singleton check (id),
  min_confirmation_generation smallint not null default 2
    constraint food_preference_settings_generation check (min_confirmation_generation between 0 and 2),
  updated_at timestamptz not null default now()
);

insert into public.food_preference_settings (id) values (true)
  on conflict (id) do nothing;
```

The ten seeded IDs are unchanged from B0.8 (`milk`, `egg`, `wheat`, `peanut`, `tree_nut`, `sesame`, `soy`, `fish`, `shellfish`, `mustard`), each inserted with `version = 1`.

**Why a registry version and not only active flags.** The B0.8.1 review required registry changes to be versioned. `current_version` identifies the registry state a confirmation was made against; `requires_reconfirmation` lets an operator demand re-confirmation after a safety-relevant taxonomy change without forcing one for every addition. The per-row stamped version is the diagnostic; the membership check remains the safety rule (§9).

### 3.2 Authoritative preference table

```sql
create table if not exists public.user_food_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,

  revision bigint not null
    constraint user_food_preferences_revision_positive check (revision >= 1),

  schema_version smallint not null default 1
    constraint user_food_preferences_schema_version check (schema_version = 1),

  -- Nullable only for a legacy row with no valid diet. A new commit requires a diet.
  diet text
    constraint user_food_preferences_diet
    check (diet is null or diet in ('vegetarian', 'eggetarian', 'non-vegetarian')),

  allergies jsonb not null default '[]'::jsonb,

  allergy_status text not null
    constraint user_food_preferences_status
    check (allergy_status in ('needs_review','confirmed_none','confirmed_selection','unrecognized')),

  confirmation_generation smallint not null default 0
    constraint user_food_preferences_generation check (confirmation_generation between 0 and 2),

  -- Registry version in force when the row was last confirmed. 0 = never confirmed.
  registry_version bigint not null default 0
    constraint user_food_preferences_registry_version check (registry_version >= 0),

  content_hash text not null
    constraint user_food_preferences_hash_shape
    check (content_hash ~ '^[0-9a-f]{64}$'),

  last_mutation_id uuid,

  conflict_blocked boolean not null default false,
  conflict_blocked_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Element-level validation, defence in depth. The RPC and the claim validate
  -- independently; this CHECK closes the privileged-writer gap (F-16).
  constraint user_food_preferences_allergies_valid
    check (public.food_preference_allergy_array_valid(allergies)),

  -- Status/array invariant, enforced by the table, not only by the RPC.
  constraint user_food_preferences_status_shape check (
    (allergy_status = 'confirmed_none'     and jsonb_array_length(allergies) = 0)
    or (allergy_status = 'confirmed_selection' and jsonb_array_length(allergies) > 0)
    or (allergy_status = 'unrecognized'        and jsonb_array_length(allergies) > 0)
    or (allergy_status = 'needs_review')
  ),

  -- Guard timestamp consistency (F-18).
  constraint user_food_preferences_guard_shape check (
    (conflict_blocked and conflict_blocked_at is not null)
    or (not conflict_blocked and conflict_blocked_at is null)
  )
);

create index if not exists user_food_preferences_updated_idx
  on public.user_food_preferences (updated_at desc);
```

### 3.3 Hash representation

`content_hash` is **SHA-256 hex, lower-case, exactly 64 characters**. PostgreSQL's built-in `sha256(bytea)` (available since 11, no extension required) is used; if the deployed version lacks it, `pgcrypto`'s `digest(..., 'sha256')` is the fallback and must be recorded in the migration.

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
        p_allergies::text,     -- jsonb text output is stable for arrays of scalars
        p_status
      ),
      'UTF8'
    )),
    'hex'
  );
$$;
```

The hash covers the semantic document, not the revision or timestamps. Two identical documents at different revisions share a hash; that is intentional and is what makes it useful for detecting unintended value changes.

### 3.4 Mutation ledger

```sql
create table if not exists public.food_preference_mutations (
  user_id uuid not null references auth.users (id) on delete cascade,
  mutation_id uuid not null,
  request_fingerprint text not null
    constraint food_preference_mutations_fingerprint
    check (request_fingerprint ~ '^[0-9a-f]{64}$'),
  outcome text not null
    constraint food_preference_mutations_outcome
    check (outcome in ('committed','conflict','resolved')),
  resolution text
    constraint food_preference_mutations_resolution
    check (resolution is null or resolution in ('use_server','use_local')),
  resulting_revision bigint,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, mutation_id)
);

create index if not exists food_preference_mutations_created_idx
  on public.food_preference_mutations (created_at);
```

Only `committed`, `conflict` and `resolved` are stored. `invalid` and `mutation_reused` are not stored, so a malformed request can be corrected and retried under the same id.

### 3.5 Backfill audit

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
  malformed_rows bigint not null,
  validation_ok boolean not null,
  notes jsonb not null default '{}'::jsonb
);
```

Counts only. No identifiers, no arrays.

### 3.6 Suppression counters

```sql
create table if not exists public.notification_suppression_daily (
  day date not null,
  reason text not null,
  count bigint not null default 0
    constraint notification_suppression_daily_count check (count >= 0),
  primary key (day, reason)
);
```

No `user_id`, no document, no allergen. Retention: 90 days via a service-role job (open decision O3).

---

## 4. Validation helpers

```sql
-- Element-level array validation. IMMUTABLE so it may be used in a CHECK.
create or replace function public.food_preference_allergy_array_valid(p jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(
    jsonb_typeof(p) = 'array'
    and jsonb_array_length(p) <= 64
    and not exists (
      select 1
        from jsonb_array_elements(p) as elem(value)
       where jsonb_typeof(elem.value) is distinct from 'string'
          or char_length(elem.value #>> '{}') not between 1 and 64
    ),
    false
  );
$$;

create or replace function public.is_known_food_allergen(p_id text)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1 from public.food_allergen_registry r
     where r.id = p_id and r.active
  );
$$;

create or replace function public.food_preference_registry_version()
returns bigint
language sql
stable
set search_path = public
as $$
  select m.current_version from public.food_allergen_registry_meta m where m.id;
$$;
```

`is_known_food_allergen` and `food_preference_registry_version` must remain `security invoker`-compatible for the definer functions that call them; they run as the definer inside those functions.

---

## 5. Revision semantics (F-01)

### 5.1 Contract

| `p_expected_revision` | Row state | Outcome | Guard |
|---|---|---|---|
| `NULL` | any | `invalid` / `expected_revision_invalid` | unchanged |
| `< 0` | any | `invalid` / `expected_revision_invalid` | unchanged |
| `> 9007199254740991` | any | `invalid` / `revision_out_of_range` | unchanged |
| `0` | no row | create, revision `1` | cleared |
| `0` | row at `R` | `conflict` / `preference_exists`, `current = R` | **not set** |
| `R >= 1` | no row | `conflict` / `no_current_document`, `current = null` | not applicable |
| `R` | row at `R` | update, revision `R+1` | cleared |
| `R` | row at `S != R` | `conflict` / `stale_expected_revision`, `current = S` | **set** |

The upper bound is `2^53 - 1` (JavaScript's largest exactly representable integer). Exceeding it is not a realistic state, but leaving it undefined would make the JSON contract implicit.

### 5.2 Why `preference_exists` does not set the guard

An upgraded client whose stored envelope predates the sync block normalises to `serverRevision = 0` (Architecture §5.2). Against a backfilled row at revision 1, `expected 0` is a **migration event**, not a stale write. Setting the guard there would suppress notifications for the entire upgraded population in one release, and the user would have no idea why.

A `stale_expected_revision` is different: the client held a real base revision and lost a race with another writer. That is exactly the signal the guard exists for.

Neither case changes a preference value.

### 5.3 Concurrency

`food_preference_commit_core` takes `pg_advisory_xact_lock(hashtextextended(user_id::text, 0))` before reading, then `SELECT ... FOR UPDATE` on the row. Both are necessary and correctly scoped, as B0.8.1 confirmed:

- the advisory lock serialises **creation**, where `FOR UPDATE` has no row to lock;
- the row lock serialises **updates** and protects against any future writer that bypasses the advisory lock.

The advisory lock is transaction-scoped and released automatically. Hash collisions merely serialise two unrelated accounts briefly; they cannot corrupt anything.

---

## 6. `commit_food_preferences`

### 6.1 Signature

```sql
public.commit_food_preferences(
  p_mutation_id uuid,
  p_expected_revision bigint,
  p_schema_version smallint,
  p_diet text,
  p_allergies jsonb,
  p_requested_status text,
  p_confirm boolean
) returns jsonb
```

`p_confirm` has no default: every caller must state whether this is an explicit confirmation. Making it explicit prevents a refactor from accidentally promoting a row to generation 2.

### 6.2 Body sketch

```sql
create or replace function public.commit_food_preferences(
  p_mutation_id uuid,
  p_expected_revision bigint,
  p_schema_version smallint,
  p_diet text,
  p_allergies jsonb,
  p_requested_status text,
  p_confirm boolean
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;

  return public.food_preference_commit_core(
    v_user, p_mutation_id, p_expected_revision, p_schema_version,
    p_diet, p_allergies, p_requested_status, p_confirm,
    null,      -- resolution: null for an ordinary commit
    false      -- use_server: false
  );
end;
$$;

revoke all on function public.commit_food_preferences(
  uuid, bigint, smallint, text, jsonb, text, boolean
) from public, anon;
grant execute on function public.commit_food_preferences(
  uuid, bigint, smallint, text, jsonb, text, boolean
) to authenticated;
```

### 6.3 Core sketch

The core function is the only writer. Both RPCs delegate to it so their validation cannot drift.

```sql
create or replace function public.food_preference_commit_core(
  p_user uuid,
  p_mutation_id uuid,
  p_expected_revision bigint,
  p_schema_version smallint,
  p_diet text,
  p_allergies jsonb,
  p_requested_status text,
  p_confirm boolean,
  p_resolution text,          -- null | 'use_server' | 'use_local'
  p_use_server boolean        -- true only for resolution with use_server
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current public.user_food_preferences%rowtype;
  v_existing public.food_preference_mutations%rowtype;
  v_next bigint;
  v_status text;
  v_generation smallint;
  v_fingerprint text;
  v_hash text;
  v_doc jsonb;
  v_response jsonb;
  v_unknown boolean;
  v_confirm_required boolean;
  v_min_generation smallint;
begin
  ---------------------------------------------------------------
  -- 1. Caller contract. Reject before reading anything (F-01).
  ---------------------------------------------------------------
  if p_mutation_id is null then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'mutation_id_required');
  end if;
  if p_expected_revision is null or p_expected_revision < 0 then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'expected_revision_invalid');
  end if;
  if p_expected_revision > 9007199254740991 then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'revision_out_of_range');
  end if;
  if p_schema_version is distinct from 1 then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'unsupported_schema');
  end if;

  ---------------------------------------------------------------
  -- 2. Payload validation.
  ---------------------------------------------------------------
  if p_diet is null or p_diet not in ('vegetarian','eggetarian','non-vegetarian') then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'diet_invalid');
  end if;
  if p_allergies is null or jsonb_typeof(p_allergies) is distinct from 'array' then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'allergies_not_array');
  end if;
  if not public.food_preference_allergy_array_valid(p_allergies) then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'allergen_id_invalid');
  end if;
  if p_requested_status not in (
       'needs_review','confirmed_none','confirmed_selection'
     ) then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'status_invalid');
  end if;
  if p_requested_status = 'confirmed_none' and jsonb_array_length(p_allergies) <> 0 then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'confirmed_none_nonempty');
  end if;
  if p_requested_status = 'confirmed_selection' and jsonb_array_length(p_allergies) = 0 then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'confirmed_selection_empty');
  end if;

  v_confirm_required := p_requested_status in ('confirmed_none','confirmed_selection');
  if v_confirm_required and p_confirm is not true then
    return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'confirmation_required');
  end if;

  ---------------------------------------------------------------
  -- 3. Fingerprint, then serialise on the account.
  ---------------------------------------------------------------
  v_fingerprint := public.food_preference_fingerprint(
    p_schema_version, p_diet, p_allergies, p_requested_status,
    p_confirm, p_expected_revision, coalesce(p_resolution, '')
  );

  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));

  ---------------------------------------------------------------
  -- 4. Idempotency: same id + same payload returns the stored response.
  ---------------------------------------------------------------
  select * into v_existing
    from public.food_preference_mutations
   where user_id = p_user and mutation_id = p_mutation_id;

  if found then
    if v_existing.request_fingerprint <> v_fingerprint then
      return jsonb_build_object(
        'ok', false, 'outcome', 'mutation_reused',
        'mutationId', p_mutation_id, 'reason', 'different_payload'
      );
    end if;
    return v_existing.response;
  end if;

  ---------------------------------------------------------------
  -- 5. Read the current row under the row lock.
  ---------------------------------------------------------------
  select * into v_current
    from public.user_food_preferences
   where user_id = p_user
   for update;

  if found then
    if p_expected_revision = 0 then
      -- Migration case: client expected no row. Adopt, do not guard.
      return public.food_preference_write_conflict(
        p_user, p_mutation_id, v_fingerprint, v_current,
        'preference_exists', false
      );
    end if;
    if v_current.revision is distinct from p_expected_revision then
      return public.food_preference_write_conflict(
        p_user, p_mutation_id, v_fingerprint, v_current,
        'stale_expected_revision', true
      );
    end if;
    v_next := v_current.revision + 1;
  else
    if p_expected_revision <> 0 then
      return jsonb_build_object(
        'ok', false, 'outcome', 'conflict',
        'expectedRevision', p_expected_revision,
        'current', null,
        'reason', 'no_current_document'
      );
    end if;
    v_next := 1;
  end if;

  if v_next > 9007199254740991 then
    raise exception 'food preference revision exhausted' using errcode = '22003';
  end if;

  ---------------------------------------------------------------
  -- 6. Derive the stored document. The client cannot choose this.
  ---------------------------------------------------------------
  select exists (
    select 1 from jsonb_array_elements_text(p_allergies) as elem(id)
     where not public.is_known_food_allergen(elem.id)
  ) into v_unknown;

  if p_use_server then
    -- Resolution "use server": re-commit the authoritative values verbatim.
    v_status := v_current.allergy_status;
    v_generation := v_current.confirmation_generation;
    p_diet := v_current.diet;
    p_allergies := v_current.allergies;
    if p_diet is null then
      return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'diet_invalid');
    end if;
  elsif v_unknown then
    v_status := 'unrecognized';
    v_generation := 0;
  elsif p_requested_status = 'needs_review' then
    v_status := 'needs_review';
    v_generation := 0;
  else
    v_status := p_requested_status;
    v_generation := 2;
  end if;

  select s.min_confirmation_generation into v_min_generation
    from public.food_preference_settings s where s.id;
```

The sketch stops at derivation; §6.4 states the write and response contract that the implementation must follow.

### 6.4 Write and response contract

On success the core must, **in this order, inside the same transaction**:

1. compute `v_hash := food_preference_content_hash(p_diet, p_allergies, v_status)`.
2. `insert ... on conflict (user_id) do update` the preference row with:
   - `revision = v_next`
   - `diet = p_diet`, `allergies = p_allergies`, `allergy_status = v_status`
   - `confirmation_generation = v_generation`
   - `registry_version = case when v_generation >= 2 then food_preference_registry_version() else v_current.registry_version end`
   - `content_hash = v_hash`, `last_mutation_id = p_mutation_id`
   - `conflict_blocked = false`, `conflict_blocked_at = null`
   - `updated_at = now()`
3. update the legacy mirror:
   ```sql
   perform set_config('ruchi.legacy_mirror_write', '1', true);  -- transaction-local
   update public.profiles
      set diet_preference = p_diet,
          extras = coalesce(extras, '{}'::jsonb) || jsonb_build_object(
                     'allergies', p_allergies,
                     'allergyStatus', v_status),
          food_preferences_legacy_written_at = null,
          updated_at = now()
    where id = p_user;
   perform set_config('ruchi.legacy_mirror_write', '0', true);
   ```
4. re-read the stored row and build the response document **from the stored row**, so timestamps are exact:
   `userId, revision, schemaVersion, diet, allergies, review, confirmationGeneration, registryVersion, contentHash, lastMutationId, createdAt, updatedAt, conflictBlocked, conflictBlockedAt`.
5. insert the receipt: `outcome = case when p_resolution is null then 'committed' else 'resolved' end`, `resolution = p_resolution`, `resulting_revision = v_next`, `response = v_response`.
6. return `{ ok: true, outcome: 'committed' | 'resolved', resolution, document }`.

The conflict branch is a separate helper, `food_preference_write_conflict(user, mutation, fingerprint, current, reason, set_guard)`:

- if `set_guard`, `update user_food_preferences set conflict_blocked = true, conflict_blocked_at = now() where user_id = user;` (no value change, no revision change);
- build `current` as the complete document from `v_current` (with `conflictBlocked` reflecting the post-update value);
- insert the receipt with `outcome = 'conflict'`;
- return `{ ok: false, outcome: 'conflict', expectedRevision, current, reason }`.

`current` must be built by the same helper used for the success document, so the two can never diverge in key set (F-04).

### 6.5 Return contract

| Outcome | Shape |
|---|---|
| `committed` | `{ ok: true, outcome: "committed", document: FoodPreferenceDocument }` |
| `resolved` | `{ ok: true, outcome: "resolved", resolution: "use_server" \| "use_local", document: FoodPreferenceDocument }` |
| `conflict` | `{ ok: false, outcome: "conflict", expectedRevision, current: FoodPreferenceDocument \| null, reason: "stale_expected_revision" \| "preference_exists" \| "no_current_document" }` |
| `mutation_reused` | `{ ok: false, outcome: "mutation_reused", mutationId, reason: "different_payload" }` |
| `invalid` | `{ ok: false, outcome: "invalid", reason }` |

Reasons: `mutation_id_required`, `expected_revision_invalid`, `revision_out_of_range`, `unsupported_schema`, `diet_invalid`, `allergies_not_array`, `allergen_id_invalid`, `status_invalid`, `confirmed_none_nonempty`, `confirmed_selection_empty`, `confirmation_required`, `unrecognized_not_requestable`.

Database failures raise and roll back the whole transaction, including the ledger insert.

---

## 7. `resolve_food_preference_conflict` (F-06)

```sql
public.resolve_food_preference_conflict(
  p_mutation_id uuid,
  p_expected_revision bigint,
  p_choice text,            -- 'use_server' | 'use_local'
  p_diet text,
  p_allergies jsonb,
  p_confirm boolean
) returns jsonb
```

Behaviour:

| Choice | Effect |
|---|---|
| `use_server` | Re-commits the current row's own `diet`, `allergies`, `allergy_status` and `confirmation_generation` as revision `R+1`. Clears the guard. Preserves generation (2 stays 2). No confirmation is required. |
| `use_local` | Commits the supplied document with the normal validation. Generation becomes `2` only with `p_confirm = true`. Clears the guard. |

Both:

- require `auth.uid()`; delegate to `food_preference_commit_core` with `p_resolution = p_choice`;
- require `p_expected_revision >= 1`; `0` returns `invalid` / `expected_revision_invalid` (a resolution always concerns an existing row);
- reject a stale expected revision as `conflict` / `stale_expected_revision`, leaving the guard set — resolving a conflict that has already been superseded by a newer revision must produce another conflict, never clear a newer guard;
- are idempotent through the same `(user_id, mutation_id)` receipt, with `resolution` stored so a replay returns the identical response;
- never delete a local draft — that is a client concern, and the client preserves the draft until the response is acknowledged.

Because `use_server` writes a new revision, the truncation of "adoption" to a local action is impossible: there is no code path that clears the guard without a revision increment.

---

## 8. Legacy-write guard (F-03)

### 8.1 Column and trigger

```sql
alter table public.profiles
  add column if not exists food_preferences_legacy_written_at timestamptz;

create or replace function public.profiles_track_legacy_food_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- The authoritative RPC writes the mirror under a transaction-local flag.
  if coalesce(current_setting('ruchi.legacy_mirror_write', true), '0') = '1' then
    return new;
  end if;

  if new.diet_preference is distinct from old.diet_preference
     or (new.extras -> 'allergies')     is distinct from (old.extras -> 'allergies')
     or (new.extras -> 'allergyStatus') is distinct from (old.extras -> 'allergyStatus')
  then
    -- Overwrites any value the caller supplied, including NULL.
    new.food_preferences_legacy_written_at := now();
  else
    new.food_preferences_legacy_written_at := old.food_preferences_legacy_written_at;
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_track_legacy_food_write on public.profiles;
create trigger profiles_track_legacy_food_write
  before update on public.profiles
  for each row execute function public.profiles_track_legacy_food_write();
```

Properties that make this enforceable rather than advisory:

- It fires for **every** update path, including PostgREST upserts from old clients and direct SQL from an administrator.
- It overwrites `NEW.food_preferences_legacy_written_at` unconditionally on a food change, so a modified client cannot clear it by sending `null`.
- A client cannot avoid it by changing only `extras` wholesale: the comparison is on the food keys inside `extras`.
- The only way to clear the marker is a commit or resolution, which runs under the `ruchi.legacy_mirror_write` flag and only after writing a newer authoritative revision.
- `INSERT` of a profile is not guarded: a first insert has no authority to protect, and the backfill runs before any client can commit.

### 8.2 What happens to an old-client write

| Old-client action | Mirror | Authority | Marker | Notifications |
|---|---|---|---|---|
| Changes allergies | updated | unchanged | set | **suppressed** |
| Changes diet | updated | unchanged | set | **suppressed** |
| Rewrites whole `extras` with different food values | updated | unchanged | set | **suppressed** |
| Rewrites whole `extras` with identical food values | unchanged food | unchanged | unchanged | unchanged |
| Unconditional full-row upsert (no food change) | unchanged food | unchanged | unchanged | unchanged |
| Signs in after deployment | reads mirror | not read | unchanged | per authority |

The newly supplied allergy is **not discarded**: it persists in `profiles.extras.allergies`, and the new client surfaces it as `legacy_change_pending` with a review action (Conflict §7). Confirming through that path writes a new revision and clears the marker.

### 8.3 Rejected alternatives

| Alternative | Why rejected |
|---|---|
| Revoke UPDATE on `profiles.diet_preference` / `extras` | Old clients upsert the whole row; a column-level revoke makes their **name and budget** edits fail with `42501`. Breaks unrelated functionality. |
| Restrict food columns to a new RPC only | Same breakage; old clients have no such call. |
| Separate the food fields into a new table and revoke the old columns | The most complete fix, but it requires an old-client release that reads the new location, which is the thing being avoided during the transition. Not compatible with "old clients stay functional". |
| Application-level validation in `upsertProfile` | Not enforceable against an old build, which by definition does not run the new code. |
| Do nothing but require generation 2 | The B0.8.1 finding: a generation-2 user who edits allergies on an old client stays eligible. |

### 8.4 Honest limitation

The trigger **detects and suppresses**; it does not prevent the write. An old client can still change the values a user sees on that old client, and can suppress that user's notifications until review. Preventing the write outright requires retiring old clients, which is stage 9.

---

## 9. RLS and grants

```sql
alter table public.user_food_preferences enable row level security;
create policy "user_food_preferences_select_own" on public.user_food_preferences
  for select to authenticated using (auth.uid() = user_id);
grant select on public.user_food_preferences to authenticated;
revoke insert, update, delete on public.user_food_preferences from authenticated;
revoke all on public.user_food_preferences from anon;

alter table public.food_preference_mutations enable row level security;
revoke all on public.food_preference_mutations from authenticated, anon;

alter table public.food_allergen_registry enable row level security;
create policy "food_allergen_registry_select" on public.food_allergen_registry
  for select to authenticated using (true);
grant select on public.food_allergen_registry to authenticated;
revoke insert, update, delete on public.food_allergen_registry from authenticated;
revoke all on public.food_allergen_registry from anon;

alter table public.food_allergen_registry_meta enable row level security;
revoke all on public.food_allergen_registry_meta from authenticated, anon;

alter table public.food_preference_settings enable row level security;
revoke all on public.food_preference_settings from authenticated, anon;

alter table public.food_preference_migration_audit enable row level security;
revoke all on public.food_preference_migration_audit from authenticated, anon;

alter table public.notification_suppression_daily enable row level security;
revoke all on public.notification_suppression_daily from authenticated, anon;
```

New clients cannot clear `profiles.food_preferences_legacy_written_at` because the trigger overwrites it; the column is not separately granted, and adding it to the table grant is unnecessary since the trigger sets it.

---

## 10. Backfill (F-11)

### 10.1 Mapping

Unchanged from B0.8 in classification, with exact counts and a malformed-row counter:

| Legacy condition | diet | allergies | status | generation | registry_version |
|---|---|---|---|---|---|
| Valid diet, valid `confirmed_none`, empty array | preserved | `[]` | `confirmed_none` | 1 | current |
| Valid diet, valid `confirmed_selection`, non-empty known IDs | preserved | exact | `confirmed_selection` | 1 | current |
| Any unknown ID | preserved | exact | `unrecognized` | 0 | 0 |
| Missing marker or mismatched marker | preserved | exact string array | `needs_review` | 0 | 0 |
| Missing/invalid diet | null | exact string array | `needs_review` | 0 | 0 |
| `extras.allergies` absent | preserved/null | `[]` | `needs_review` | 0 | 0 |
| Non-array or non-string entries | preserved/null | `[]` in the new table; raw preserved in `profiles` | `needs_review` | 0 | 0 |

The backfill never writes `confirmation_generation = 2` and never infers `confirmed_none` from absence.

### 10.2 Counting

The insert must capture its own row count:

```sql
insert into public.user_food_preferences (...)
select ... from classified c
on conflict (user_id) do nothing;

get diagnostics v_inserted = row_count;
```

Then the audit row is written with `inserted_count = v_inserted` and `existing_count = source_count - v_inserted` (asserting `existing_count >= 0`), instead of B0.8's `total_count` masquerading as `inserted_count`.

The audit also records `malformed_rows` (rows whose legacy array was not an array of strings), which B0.8 counted nowhere.

### 10.3 Idempotency and concurrency

- `on conflict (user_id) do nothing` means a rerun never overwrites a row created by a real commit or a previous backfill.
- The backfill must run while CAS writes are **not yet enabled** (rollout stage 2 precedes stage 5). The documents require this ordering; the migration itself does not enforce it, so stage 2 validation must assert that no row has `last_mutation_id is not null`.
- A batched run, if required by volume, uses a progress table and commits per batch, with the same `on conflict` guard. A partial failure leaves a resumable prefix, never a duplicate.

---

## 11. Migration order and failure

1. `profiles` column and trigger function (before anything writes food through the RPC);
2. registry, meta, settings;
3. `user_food_preferences`;
4. mutation ledger;
5. audit and suppression tables;
6. validation and hash helpers;
7. `food_preference_commit_core`, `commit_food_preferences`, `resolve_food_preference_conflict`;
8. claim function;
9. policies and grants;
10. backfill, then audit;
11. validation queries.

The schema portion is one transaction. The backfill may be batched per §10.3. `IF NOT EXISTS` makes re-running the schema portion safe, but a partially created **constraint set** on an existing table is not repaired by `IF NOT EXISTS`; the migration must therefore assert the expected constraints exist at the end of the schema step and abort if any is missing.

---

## 12. Rollback

Never deletes preference, mutation, registry, settings or audit data, and never drops a table during an incident.

| Trigger | Action |
|---|---|
| Function or policy defect | `revoke execute` on the RPCs; keep tables and data; revert the application flag |
| Backfill defect | keep rows; run a corrective migration that recomputes only rows with `revision = 1 and last_mutation_id is null` |
| Claim defect | revert stage 7 read path; notifications return to suppression; ledger rows retained |
| Legacy trigger defect | disable the trigger **only** with a simultaneous decision to disable notifications; otherwise the safety property is lost |
| Full removal | separate approved migration with archive and count export; not an incident rollback |

Truncation is not an approved rollback step. The B0.8 wording ("truncate only if the reviewer explicitly approves") is replaced by the corrective-migration path above.

---

## 13. Open database decisions

| ID | Decision | Recommended default |
|---|---|---|
| O1 | Mutation receipt retention (90 vs 180 days) | 180 days, aligned with the maximum offline window |
| O2 | Batched backfill threshold | batch at 5,000 profiles if the table exceeds 50,000 rows |
| O3 | Suppression counter retention | 90 days, pruned by a service-role job |
| O4 | Whether to drop `confirmation_generation` after stage 9 | keep for one release, then evaluate |

No SQL in this document was executed. Any statement above is a design sketch for a future reviewed migration.
