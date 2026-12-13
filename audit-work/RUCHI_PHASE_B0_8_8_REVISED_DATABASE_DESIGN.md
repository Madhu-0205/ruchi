# RUCHI — Phase B0.8.8 Revised Database Design

## Server-Enforced Legacy Preservation, the Corrected Commit Path, and the Trigger That Rejects

Date: 2026-11-19<br>
Phase: B0.8.8 — specification only. **No `.sql` file was created and no SQL was executed.**<br>
Standing: normative for the database layer. Supersedes `RUCHI_PHASE_B0_8_2_REVISED_DATABASE_DESIGN.md` §6.4 step 3 and §8.1. B0.8.2 remains the historical record and is not modified.<br>
Companions: `RUCHI_PHASE_B0_8_8_REVISED_ARCHITECTURE.md`, `…REVISED_API_OUTBOX_DESIGN.md`, `…REVISED_SECURITY_NOTIFICATION_DESIGN.md`, `…REVISED_TEST_MATRIX.md`

---

## 0. Scope

This document specifies the database changes required by RF-01 (HIGH), and the schema consequences of RF-03/RF-04/RF-08/RF-10. It does **not** re-specify tables, RLS or the backfill that B0.8.2 already defines correctly; it lists deltas against them.

Everything below is a specification written in SQL for precision. It has not been parsed by PostgreSQL, applied to any database, or reviewed by execution. Where a construct's behaviour matters and could plausibly differ from the intent, that is stated in §7.4.

## 1. Schema deltas

### 1.1 `public.user_food_preferences`

| Column | Type | Null | Purpose |
|---|---|---|---|
| `legacy_marker_ack` | `timestamptz` | yes | The exact `profiles.food_preferences_legacy_written_at` value this revision was validated against. `NULL` = no marker existed at commit time. |
| `legacy_removed` | `jsonb` | no, default `'[]'` | Legacy allergen ids the user explicitly removed in this revision. Audit evidence for I15. |
| `hash_version` | `smallint` | no, default `2` | Digest generation. Compared as a pair with `content_hash`. |

```sql
alter table public.user_food_preferences
  add column if not exists legacy_marker_ack timestamptz,
  add column if not exists legacy_removed    jsonb not null default '[]'::jsonb,
  add column if not exists hash_version      smallint not null default 2;

alter table public.user_food_preferences
  add constraint user_food_preferences_legacy_removed_array
    check (jsonb_typeof(legacy_removed) = 'array'),
  add constraint user_food_preferences_hash_version_known
    check (hash_version in (2));
```

`hash_version in (2)` is deliberately closed rather than open-ended: adding a version is a migration with its own review, not a value an implementation may invent.

### 1.2 `public.profiles`

Unchanged. `food_preferences_legacy_written_at timestamptz` remains the marker and remains the only signal that a legacy write is unreviewed.

### 1.3 `public.food_preference_mutations`

Unchanged columns; one new outcome value `receipt_expired` is defined in `…REVISED_API_OUTBOX_DESIGN.md` §4.5. It is a response outcome, not a stored state.

## 2. RPC signature changes

| RPC | Change |
|---|---|
| `commit_food_preferences` | gains `p_legacy_removed jsonb default '[]'::jsonb` (last parameter, defaulted, so existing three-argument callers remain valid) |
| `resolve_food_preference_conflict` | gains the same parameter, same position |
| `food_preference_commit_core` | gains `p_legacy_removed` |
| `food_preference_legacy_gate` | **new** — pure predicate helper (§3.3) |

`p_legacy_removed` is a list of legacy allergen ids the user has *seen and deliberately removed*. It is not a licence to drop allergens: every id in it must be a legacy id (§3.3 rejects otherwise), and the removal is recorded in `legacy_removed` for audit.

## 3. The preservation gate (RF-01, G-1)

### 3.1 What must hold

| # | Requirement | Where enforced |
|---|---|---|
| 1 | A legacy allergy cannot disappear because a client submitted a preference update | §3.3 predicate + §3.5 refusal |
| 2 | No eligibility while preservation is unresolved | Marker stays set; §8 predicate |
| 3 | The server decides, not the client | §3.3–§3.5 are server-side |
| 4 | The marker cannot be cleared by an unconditional mirror write | §4 CAS + `row_count` assertion, §5 trigger |
| 5 | A stale client cannot bypass reconciliation | It cannot satisfy §3.3 without naming the ids |
| 6 | A concurrent legacy write cannot silently invalidate a reconciliation | §4 CAS aborts on mismatch |
| 7 | Retries and lost responses cannot create an unsafe intermediate state | §3.5 single transaction |
| 8 | Reconciliation is idempotent | Receipt keyed `(user_id, mutation_id)` |
| 9 | Unknown legacy ids are preserved, never silently discarded | Unknown ids are ordinary ids in §3.3; §3.4 forces `unrecognized` |
| 10 | Eligibility depends on committed validated state | `…REVISED_SECURITY_NOTIFICATION_DESIGN.md` §3 |

### 3.2 The legacy snapshot

The core reads the marker and the legacy allergens **under a row lock**, before deciding anything:

```sql
select p.food_preferences_legacy_written_at,
       case when jsonb_typeof(p.extras -> 'allergies') = 'array'
            then p.extras -> 'allergies'
            else '[]'::jsonb end
  into v_marker, v_legacy_allergies
  from public.profiles p
 where p.id = p_user
   for update;

if not found then
  return jsonb_build_object('ok', false, 'outcome', 'invalid', 'reason', 'profile_missing');
end if;
```

`for update` is what makes requirement 6 true: a concurrent legacy write either lands before this lock (and is therefore part of the snapshot) or blocks until this transaction ends (and therefore cannot invalidate a decision already made).

### 3.3 The predicate

`food_preference_legacy_gate` is pure and has no side effects, so it can be unit-tested directly (test `HS-11`).

```sql
create or replace function public.food_preference_legacy_gate(
  p_marker          timestamptz,
  p_legacy_allergies jsonb,
  p_allergies        jsonb,
  p_legacy_removed   jsonb
) returns jsonb
language sql
immutable
set search_path = public
as $$
  with legacy as (
    select distinct t.id
      from jsonb_array_elements_text(
             case when jsonb_typeof(p_legacy_allergies) = 'array'
                  then p_legacy_allergies else '[]'::jsonb end) as t(id)
  ), incoming as (
    select distinct t.id
      from jsonb_array_elements_text(
             case when jsonb_typeof(p_allergies) = 'array'
                  then p_allergies else '[]'::jsonb end) as t(id)
  ), removed as (
    select distinct t.id
      from jsonb_array_elements_text(
             case when jsonb_typeof(p_legacy_removed) = 'array'
                  then p_legacy_removed else '[]'::jsonb end) as t(id)
  )
  select jsonb_build_object(
    'ok', p_marker is null or (
            not exists (select 1 from legacy l
                         where l.id not in (select id from incoming)
                           and l.id not in (select id from removed))
        and not exists (select 1 from removed r
                         where r.id not in (select id from legacy))),
    'missing',   coalesce((select jsonb_agg(l.id) from legacy l
                            where l.id not in (select id from incoming)), '[]'::jsonb),
    'unacked',   coalesce((select jsonb_agg(l.id) from legacy l
                            where l.id not in (select id from incoming)
                              and l.id not in (select id from removed)), '[]'::jsonb),
    'unexpected',coalesce((select jsonb_agg(r.id) from removed r
                            where r.id not in (select id from legacy)), '[]'::jsonb)
  );
$$;
```

Semantics, stated plainly:

- **No marker → gate passes.** Nothing to preserve.
- **Marker set → every legacy id must be in the incoming document or in `p_legacy_removed`.** A missing id is `unacked` and fails the gate.
- **An acknowledgement of a non-legacy id fails the gate** (`unexpected`). Otherwise a client could send a blanket acknowledgement list and thereby disarm the gate for ids it never saw.
- **Duplicate ids are irrelevant here** (set semantics), because duplicates are rejected earlier by validation (§3.4).
- **Unknown ids are not special.** An id absent from `food_allergen_registry` is compared like any other, so it is preserved or explicitly acknowledged — requirement 9.

### 3.4 Validation order (additions)

After the existing caller-contract checks:

| Order | Check | Outcome |
|---|---|---|
| 1 | `p_allergies` is an array | `invalid` / `allergies_not_array` |
| 2 | no duplicate ids | `invalid` / `allergen_duplicate` **(new, RF-10)** |
| 3 | `p_status` (`p_requested_status`) is non-null | `invalid` / `status_invalid` **(tightened, RF-10)** |
| 4 | `p_legacy_removed` is an array | `invalid` / `legacy_removed_not_array` |
| 5 | legacy snapshot read (§3.2) | `invalid` / `profile_missing` |
| 6 | gate predicate (§3.3) | `conflict` / `legacy_preservation_required` |
| 7 | any unknown id in the committed document | status forced to `unrecognized`, generation `0` |

Rule 7 covers both an unknown id supplied by the client and an unknown id inherited from legacy and carried forward, which is why I16 holds for legacy-inherited data without a separate branch.

### 3.5 The corrected write contract

Replacing B0.8.2 §6.4. In this order, in one transaction:

1. `v_hash := food_preference_content_hash_v2(p_diet, p_allergies, v_status)` (`…REVISED_API_OUTBOX_DESIGN.md` §6).
2. Run the gate. If `ok` is false, return
   `{ ok: false, outcome: 'conflict', reason: 'legacy_preservation_required',
      legacy: { marker: v_marker, allergies: v_legacy_allergies },
      missingAllergens: <unacked> }`
   and **stop**. Nothing was written. `conflict_blocked` is **not** set: the marker already suppresses, and setting the guard would make the account look like it had lost a race.
3. `insert … on conflict (user_id) do update` the preference row with the new revision, values, `confirmation_generation`, `registry_version`, `content_hash`, `hash_version = 2`, `last_mutation_id`, `legacy_marker_ack = v_marker`, `legacy_removed = <validated removed list>`, `conflict_blocked = false`, `updated_at = now()`.
4. The mirror write, per §4.
5. `insert` the receipt.
6. Return the document, built from the stored row, including `legacyMarkerAck` and `legacyRemoved`.

Because steps 3–5 share one transaction, requirement 7 holds by construction: a lost response leaves either all three effects or none, and step 5's receipt is what makes the retry return the identical response instead of re-evaluating the gate against a marker that is now `null`.

## 4. The mirror write (replaces B0.8.2 §6.4 step 3)

```sql
perform set_config('ruchi.legacy_mirror_write', '1', true);
perform set_config('ruchi.legacy_preservation_token',
                   coalesce(v_marker::text, ''), true);

update public.profiles p
   set diet_preference = p_diet,
       extras = coalesce(p.extras, '{}'::jsonb)
                || jsonb_build_object('allergies', p_allergies,
                                      'allergyStatus', v_status),
       food_preferences_legacy_written_at = null,
       updated_at = now()
 where p.id = p_user
   and p.food_preferences_legacy_written_at is not distinct from v_marker;

get diagnostics v_rows = row_count;

perform set_config('ruchi.legacy_preservation_token', '', true);
perform set_config('ruchi.legacy_mirror_write', '0', true);

if v_rows <> 1 then
  raise exception 'legacy marker changed during commit'
    using errcode = '40001';   -- serialization_failure: retryable, nothing committed
end if;
```

Three properties, each answering a B0.8.7 requirement:

- **The `null` is no longer unconditional.** It is written only in a statement whose `WHERE` binds the marker to the exact value the gate decided against.
- **A concurrent legacy write aborts the commit** with a retryable serialization failure. It does not silently clear a marker that has since moved. The retry re-reads the new marker and re-evaluates, which is the only safe response.
- **Under `READ COMMITTED`, `is not distinct from` on a row already locked by §3.2 is a belt-and-braces check**, not the primary defence; the primary defence is the row lock plus §5. It costs nothing and it protects against a future refactor that drops the lock.

## 5. The trigger (replaces B0.8.2 §8.1)

The B0.8.7 finding was that the mirror branch `return new`ed without inspecting the clear. It now inspects it.

```sql
create or replace function public.profiles_track_legacy_food_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token      text;
  v_ack_exists boolean;
begin
  if coalesce(current_setting('ruchi.legacy_mirror_write', true), '0') = '1' then

    -- A clear is permitted only for the marker value the commit validated against,
    -- and only when the revision that validated it is visible in this transaction.
    if old.food_preferences_legacy_written_at is not null
       and new.food_preferences_legacy_written_at is null then

      v_token := coalesce(current_setting('ruchi.legacy_preservation_token', true), '');

      if v_token is distinct from old.food_preferences_legacy_written_at::text then
        raise exception 'legacy_marker_clear_without_preservation'
          using errcode = '23514';
      end if;

      select exists (
        select 1
          from public.user_food_preferences u
         where u.user_id = new.id
           and u.legacy_marker_ack = old.food_preferences_legacy_written_at
      ) into v_ack_exists;

      if not v_ack_exists then
        raise exception 'legacy_marker_clear_without_ack_row'
          using errcode = '23514';
      end if;
    end if;

    return new;
  end if;

  -- Unchanged legacy-write detection for every other update path.
  if new.diet_preference is distinct from old.diet_preference
     or (new.extras -> 'allergies')     is distinct from (old.extras -> 'allergies')
     or (new.extras -> 'allergyStatus') is distinct from (old.extras -> 'allergyStatus')
  then
    new.food_preferences_legacy_written_at := now();   -- overwrites any caller value
  else
    new.food_preferences_legacy_written_at := old.food_preferences_legacy_written_at;
  end if;

  return new;
end;
$$;
```

`create trigger … before update … for each row` is unchanged from B0.8.2 §8.1 and is not reprinted.

**Why both checks, when either would do.** The token check is cheap and catches a clear from any path that did not run §3. The ack-row check is independent evidence: it asks the database whether a revision actually recorded this marker, so a future code path that sets the token without committing an ack row still fails. Removing either one makes the remaining check the single point of failure; the test matrix contains a negative control for each (`NC-03`).

**What the trigger still does not do.** It does not prevent an *old client* from overwriting food values. That remains B0.8.2 §8.4's honest limitation: the trigger detects and suppresses, and only stage 9 retires the old write path.

## 6. `resolve_food_preference_conflict`

Signature and behaviour unchanged from B0.8.2 §7 except:

1. It gains `p_legacy_removed` and passes it to the core.
2. `use_server` re-commits the current row's values, so its `p_legacy_removed` is forced to the stored `legacy_removed` and its gate evaluation cannot fail: the values already accounted for every legacy id when they were committed, and the marker CAS still applies.
3. `use_local` runs the gate normally. A resolution that would drop an unacknowledged legacy allergen is refused with `legacy_preservation_required` — this is intentional: "keep my device" is not a licence to discard an allergy the user never saw.
4. `p_expected_revision >= 1` remains required; `0` returns `invalid` / `expected_revision_invalid`.

## 7. Candidate designs evaluated

The brief requires at least three candidates, each assessed on transaction boundary, concurrency, trigger behaviour, failure/rollback, retry/idempotency, lost response, unknown allergens, notification interaction, and bypassability.

### 7.1 Candidate A — single transactional reconciliation (read, validate, merge, write, clear atomically)

| Aspect | Assessment |
|---|---|
| Transaction boundary | One: snapshot → gate → row upsert → mirror → receipt |
| Concurrency | Serialised by `profiles` `FOR UPDATE` + advisory lock + preference-row lock |
| Trigger | Must allow the clear; needs a token or a predicate — see §5 |
| Failure/rollback | Any failure rolls back all four effects; no partial state |
| Retry | Receipt returns the stored response; a rolled-back attempt leaves nothing |
| Lost response | Receipt covers it |
| Unknown allergens | Handled by set comparison; no special case |
| Notification | Marker stays set on refusal, so suppression continues |
| Bypass | None from the client; requires the gate to be *correct*, which is the whole risk |

**Verdict:** necessary, not sufficient. On its own the guarantee is again "the RPC does the right thing", which is the shape of the defect B0.8.7 found. Kept as the outer transaction.

### 7.2 Candidate B — compare-and-set on the marker as an optimistic concurrency token

| Aspect | Assessment |
|---|---|
| Transaction boundary | Same as A, plus a token comparison inside the mirror `UPDATE` |
| Concurrency | Detects a marker that moved between snapshot and clear |
| Trigger | Unchanged — still permits anything under the flag |
| Failure/rollback | Aborts with a retryable serialization failure |
| Retry | Safe: the retry re-reads and re-decides |
| Lost response | Unaffected (receipt) |
| Unknown allergens | Unaffected |
| Notification | Unaffected |
| Bypass | Protects ordering, not correctness — a stale client still passes the CAS if it never had the legacy id |

**Verdict:** necessary for requirement 6, insufficient alone. Adopted as §4.

### 7.3 Candidate C — trigger/constraint rejects any clearing it cannot attribute

| Aspect | Assessment |
|---|---|
| Transaction boundary | Not a boundary; an in-transaction veto |
| Concurrency | Sees the final `NEW` row; a concurrent write is already serialised by row locking |
| Trigger | The mechanism itself |
| Failure/rollback | Raises `23514`, aborting the statement and the transaction |
| Retry | The client sees a server error, not a receipt; a retry re-runs the whole commit |
| Lost response | Unaffected |
| Unknown allergens | Unaffected |
| Notification | A rejected clear leaves the marker set |
| Bypass | Closes the "future code path forgets the predicate" hole; cannot verify *why* the token was set |

**Verdict:** the only candidate that enforces requirement 4 against code that does not yet exist. Adopted as §5, with a documented cost: one indexed lookup per food-affecting profile write.

### 7.4 Selected design and residuals

**Selected: A as the transaction, B as the ordering guard, C as the veto.** All three, because each closes a hole the others leave open, and each has a negative control in `…REVISED_TEST_MATRIX.md`.

| Residual | Severity | Disposition |
|---|---|---|
| A database-owner role can set `ruchi.legacy_preservation_token` and insert a matching `legacy_marker_ack` row, forging a clear | Accepted | The trust boundary is the owner role; no client reaches it. Mitigated only by V-1 (executed adversarial test) and by the corrective-migration review requirement. |
| `current_setting(…, true)` inside a `security definer` function: a caller cannot set a custom GUC through PostgREST, but a future SECURITY INVOKER refactor could widen this | Accepted, with a design rule | The function must stay `security definer` with a fixed `search_path`; changing either is a reviewed change, not an implementation detail. |
| The trigger's cross-table `exists` reads `user_food_preferences` inside a `BEFORE UPDATE` on `profiles`. Row visibility within the transaction depends on statement order, which §3.5 step 3 fixes (row written before the mirror) | Accepted, ordered | The order is normative. `LG-02` asserts the successful clear with the ack row present; `LG-06` asserts rejection when it is absent. Statement order has no dedicated test row — it is a normative requirement of §3.5, and its failure mode is `LG-06`. |
| An unknown legacy id that the user carries forward forces `unrecognized`, so the account stays suppressed indefinitely | Accepted | This is D-V05 option (a), deliberately. The user can recover by acknowledging the removal, which the UI must offer. |
| `legacy_removed` grows unbounded for a pathological repeated add/remove cycle | Low | It is a jsonb array of registry ids; a bounded cap (100 ids) with `allergen_limit_exceeded` is specified in `…REVISED_API_OUTBOX_DESIGN.md` §1.1 and appears in its §2 outcome table. |
| The gate is evaluated against the *raw* legacy array, including ids the old client wrote but the user never saw | By design | "Never saw" is exactly the state the gate refuses to clear. This is the intended behaviour, not a defect. |

## 8. RLS, grants and the eligibility predicate

RLS and grants are unchanged from B0.8.2 §9 and are not reprinted. Two additions:

```sql
-- No client role may write the audit columns directly; they are set by the RPC only.
revoke insert, update on public.user_food_preferences from authenticated;  -- unchanged, restated for emphasis
```

The eligibility predicate lives in `RUCHI_PHASE_B0_8_8_REVISED_SECURITY_NOTIFICATION_DESIGN.md` §3. Its database-relevant part:

```sql
and p.food_preferences_legacy_written_at is null
and u.hash_version = 2
and u.conflict_blocked = false
and u.allergy_status <> 'unrecognized'
```

`u.hash_version = 2` is included so a row written by a future encoder cannot be claimed under a predicate that assumes v2 semantics. It is redundant today (the CHECK admits only 2) and is there for the migration that changes the CHECK.

## 9. Backfill and migration contract

The backfill is B0.8.2 §10 plus four obligations introduced here:

1. A row created from a legacy write must set `legacy_marker_ack` to the marker value it absorbed — never leave it `NULL` while clearing the marker.
2. A row created from a legacy write must set `legacy_removed = '[]'` and `hash_version = 2`, and its `content_hash` must be recomputed with the v2 encoder.
3. The backfill may clear a marker only through the same trigger path as any other write, i.e. under the mirror flag with a token equal to the marker. If the backfill runs with the flag unset, the trigger's non-mirror branch re-sets the marker and the backfill silently fails to clear — which is the correct failure direction and must be asserted by `LG-08`.
4. Any corrective migration that clears a stale marker (row deleted, marker orphaned) must insert an audit row naming the orphaned timestamp. It must not simply `update profiles set … = null`, which the trigger now rejects.

## 10. Acceptance criteria

- [ ] No statement outside §4 writes `food_preferences_legacy_written_at`.
- [ ] The mirror `UPDATE` carries the marker CAS and asserts `row_count = 1`.
- [ ] The trigger rejects a `not null → null` marker transition without a matching token **and** a matching `legacy_marker_ack` row.
- [ ] A commit that omits a legacy allergen and does not acknowledge it returns `legacy_preservation_required` and writes nothing.
- [ ] A commit that acknowledges a non-legacy allergen returns the gate failure, not a success.
- [ ] Duplicate allergen ids are rejected before any write.
- [ ] Unknown ids, whether supplied or inherited, force `unrecognized` and generation `0`.
- [ ] `legacy_marker_ack` on a committed row equals the marker that was cleared.
- [ ] The receipt is inserted in the same transaction as the row and the mirror.
- [ ] Replaying the `mutationId` after a lost response performs no second write and no second gate evaluation.
- [ ] The eligibility predicate cannot read a row whose marker is set.

**None of these criteria has been executed.** They are requirements for B0.9 and for V-1…V-3, not evidence.
