# RUCHI — Phase B0.8.4 Conflict Response Contract

## One Snapshot, One Serializer, One Truthful Payload

Date: 2026-11-15<br>
Phase: B0.8.4<br>
Status: authoritative for response payloads; supersedes B0.8.2 Database §6.4 and API §3–§4 where they differ<br>
No SQL executed. No implementation performed.

---

## 1. The defect being corrected

B0.8.2 built the conflict document from the row copy read **before** the guard update and then overrode `conflictBlocked` to `true`. The timestamp stayed `null`, producing:

```json
{ "conflictBlocked": true, "conflictBlockedAt": null }
```

Three rules forbid that state:

1. the table `CHECK` requires the pair to agree;
2. the API serialisation rule requires `conflictBlockedAt` non-null exactly when `conflictBlocked` is true;
3. the client validator rejects the document, so the client treats its own server's conflict as malformed, retries, and loops the guard.

---

## 2. Design rule

> **Every response is derived from a committed row, by one serializer, with no post-hoc overrides.**

Concretely:

1. Any guard change happens in an `UPDATE ... RETURNING *` that yields the committed row.
2. `food_preference_snapshot(row)` is the only function that maps a row to JSON.
3. The receipt stores the exact JSON returned to the caller.
4. No field is patched after the snapshot is built.

---

## 3. The serializer

```sql
create or replace function public.food_preference_snapshot(
  p public.user_food_preferences
) returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'userId',                 p.user_id,
    'revision',               p.revision,
    'schemaVersion',          p.schema_version,
    'diet',                   p.diet,
    'allergies',              p.allergies,
    'review',                 p.allergy_status,
    'confirmationGeneration', p.confirmation_generation,
    'registryVersion',        p.registry_version,
    'contentHash',            p.content_hash,
    'lastMutationId',         p.last_mutation_id,
    'createdAt',              to_char(p.created_at at time zone 'UTC',
                                      'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'updatedAt',              to_char(p.updated_at at time zone 'UTC',
                                      'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'conflictBlocked',        p.conflict_blocked,
    'conflictBlockedAt',      case when p.conflict_blocked_at is null then null
                                   else to_char(p.conflict_blocked_at at time zone 'UTC',
                                                'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') end
  );
$$;
```

Properties:

- exactly 14 keys, always present, never conditional (nullable values are JSON `null`, not omitted);
- timestamps formatted in one place, in UTC with milliseconds, matching the TypeScript validator;
- the guard pair is copied from the same row, so it cannot disagree;
- used by `committed`, `resolved`, `conflict.current`, and any read projection.

The key set is fixed here and is the only source for the TypeScript interface:

```
userId, revision, schemaVersion, diet, allergies, review,
confirmationGeneration, registryVersion, contentHash, lastMutationId,
createdAt, updatedAt, conflictBlocked, conflictBlockedAt
```

---

## 4. Guard write and timestamp semantics

```sql
update public.user_food_preferences
   set conflict_blocked = true,
       conflict_blocked_at = coalesce(conflict_blocked_at, now())
 where user_id = p_user
returning * into v_conflict;

v_doc := public.food_preference_snapshot(v_conflict);
```

| Rule | Reason |
|---|---|
| The `UPDATE` returns the row | the payload cannot describe an uncommitted state |
| `coalesce` preserves the first detection time | the guard means "conflicts have existed since T", not "the last stale attempt was at T" |
| No separate `SELECT` after the update | a second read could observe a later commit and return a state that did not exist at claim time |
| The receipt stores the same JSON | a replay returns byte-identical semantics, not a recomputation |

### 4.1 When the timestamp is written

At the moment the guard transitions from `false` to `true`, inside the conflict transaction, before the receipt insert. If the row is already blocked, the timestamp is **not** moved.

### 4.2 Failure behaviour

| Failure | Result |
|---|---|
| `UPDATE` raises | transaction rolls back: no guard, no receipt; client sees a transport error and retries the same mutation id |
| Receipt insert raises | same rollback; the guard update is undone with it |
| Serializer raises | rollback (a well-formed row cannot trigger this); transport error |
| Serializer returns an incomplete object | impossible by construction: 14 literal keys |

**Guarantee:** there is no code path that returns a payload describing a state the database does not hold, and no path that returns a payload violating the table `CHECK`.

---

## 5. Payloads

All examples are normative. Values are illustrative; key order is not significant, key **presence** is.

### 5.1 Successful commit

```json
{
  "ok": true,
  "outcome": "committed",
  "document": {
    "userId": "8f14e45f-ceea-467a-9f0e-1b2c3d4e5f60",
    "revision": 6,
    "schemaVersion": 1,
    "diet": "vegetarian",
    "allergies": ["milk", "peanut"],
    "review": "confirmed_selection",
    "confirmationGeneration": 2,
    "registryVersion": 3,
    "contentHash": "9f2c1b7d4a6e8f0b3c5d7e9a1b2c4d6e8f0a2b4c6d8e0f1a3b5c7d9e1f2a4b6c",
    "lastMutationId": "3b1f0c9e-7d2a-4c5b-8e6f-9a0b1c2d3e4f",
    "createdAt": "2026-11-01T08:15:22.114Z",
    "updatedAt": "2026-11-15T09:30:00.432Z",
    "conflictBlocked": false,
    "conflictBlockedAt": null
  }
}
```

### 5.2 Stale revision conflict (guard set for the first time)

```json
{
  "ok": false,
  "outcome": "conflict",
  "expectedRevision": 4,
  "current": {
    "userId": "8f14e45f-ceea-467a-9f0e-1b2c3d4e5f60",
    "revision": 5,
    "schemaVersion": 1,
    "diet": "vegetarian",
    "allergies": ["milk", "peanut"],
    "review": "confirmed_selection",
    "confirmationGeneration": 2,
    "registryVersion": 3,
    "contentHash": "9f2c1b7d4a6e8f0b3c5d7e9a1b2c4d6e8f0a2b4c6d8e0f1a3b5c7d9e1f2a4b6c",
    "lastMutationId": "3b1f0c9e-7d2a-4c5b-8e6f-9a0b1c2d3e4f",
    "createdAt": "2026-11-01T08:15:22.114Z",
    "updatedAt": "2026-11-15T09:22:11.007Z",
    "conflictBlocked": true,
    "conflictBlockedAt": "2026-11-15T09:30:00.432Z"
  },
  "reason": "stale_expected_revision"
}
```

The guard pair agrees because both fields come from the row returned by the update.

### 5.3 Conflict-blocked response (row was already blocked)

A second stale attempt returns the same document with the **original** timestamp:

```json
{
  "ok": false,
  "outcome": "conflict",
  "expectedRevision": 3,
  "current": {
    "userId": "8f14e45f-ceea-467a-9f0e-1b2c3d4e5f60",
    "revision": 5,
    "schemaVersion": 1,
    "diet": "vegetarian",
    "allergies": ["milk", "peanut"],
    "review": "confirmed_selection",
    "confirmationGeneration": 2,
    "registryVersion": 3,
    "contentHash": "9f2c1b7d4a6e8f0b3c5d7e9a1b2c4d6e8f0a2b4c6d8e0f1a3b5c7d9e1f2a4b6c",
    "lastMutationId": "3b1f0c9e-7d2a-4c5b-8e6f-9a0b1c2d3e4f",
    "createdAt": "2026-11-01T08:15:22.114Z",
    "updatedAt": "2026-11-15T09:22:11.007Z",
    "conflictBlocked": true,
    "conflictBlockedAt": "2026-11-15T09:30:00.432Z"
  },
  "reason": "stale_expected_revision"
}
```

`conflictBlockedAt` equals the first attempt's value, not the retry's time. This makes repeated stale attempts idempotent in effect and prevents the guard's age from being perpetually reset.

### 5.4 `preference_exists` conflict (no guard)

```json
{
  "ok": false,
  "outcome": "conflict",
  "expectedRevision": 0,
  "current": {
    "userId": "8f14e45f-ceea-467a-9f0e-1b2c3d4e5f60",
    "revision": 1,
    "schemaVersion": 1,
    "diet": "eggetarian",
    "allergies": [],
    "review": "needs_review",
    "confirmationGeneration": 0,
    "registryVersion": 0,
    "contentHash": "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f809",
    "lastMutationId": null,
    "createdAt": "2026-11-10T06:00:00.000Z",
    "updatedAt": "2026-11-10T06:00:00.000Z",
    "conflictBlocked": false,
    "conflictBlockedAt": null
  },
  "reason": "preference_exists"
}
```

The guard pair is consistent (`false` + `null`). This payload does not set the guard; the adoption rule in `ADOPTION_AND_RECONCILIATION_DESIGN.md` §4.5 governs what the client does with it.

### 5.5 Conflict resolution success (`use_server`)

```json
{
  "ok": true,
  "outcome": "resolved",
  "resolution": "use_server",
  "document": {
    "userId": "8f14e45f-ceea-467a-9f0e-1b2c3d4e5f60",
    "revision": 6,
    "schemaVersion": 1,
    "diet": "vegetarian",
    "allergies": ["milk", "peanut"],
    "review": "confirmed_selection",
    "confirmationGeneration": 2,
    "registryVersion": 3,
    "contentHash": "9f2c1b7d4a6e8f0b3c5d7e9a1b2c4d6e8f0a2b4c6d8e0f1a3b5c7d9e1f2a4b6c",
    "lastMutationId": "c4d5e6f7-a8b9-4c0d-9e1f-2a3b4c5d6e7f",
    "createdAt": "2026-11-01T08:15:22.114Z",
    "updatedAt": "2026-11-15T09:41:12.881Z",
    "conflictBlocked": false,
    "conflictBlockedAt": null
  }
}
```

### 5.6 Legacy reconciliation success

```json
{
  "ok": true,
  "outcome": "resolved",
  "resolution": "legacy_reconciliation",
  "legacyReconciled": true,
  "document": {
    "userId": "8f14e45f-ceea-467a-9f0e-1b2c3d4e5f60",
    "revision": 7,
    "schemaVersion": 1,
    "diet": "vegetarian",
    "allergies": ["milk", "peanut"],
    "review": "confirmed_selection",
    "confirmationGeneration": 2,
    "registryVersion": 3,
    "contentHash": "7d1e2f3a4b5c6d7e8f901a2b3c4d5e6f70819a2b3c4d5e6f708192a3b4c5d6e",
    "lastMutationId": "e5f6a7b8-c9d0-4e1f-8a2b-3c4d5e6f7a8b",
    "createdAt": "2026-11-01T08:15:22.114Z",
    "updatedAt": "2026-11-15T09:52:41.003Z",
    "conflictBlocked": false,
    "conflictBlockedAt": null
  }
}
```

`legacyReconciled` is an additional top-level field on this outcome only; the `document` object still has exactly the 14 keys.

### 5.7 Rejected resolution and invalid outcomes

```json
{ "ok": false, "outcome": "invalid", "reason": "legacy_review_required" }
```

```json
{ "ok": false, "outcome": "conflict", "expectedRevision": 5, "current": null,
  "reason": "legacy_changed_since_review" }
```

Note: `current: null` is reserved for `no_current_document`. `legacy_changed_since_review` always accompanies a `current` document in practice; if the row is missing, the outcome is `no_current_document` instead.

```json
{ "ok": false, "outcome": "invalid", "reason": "no_legacy_change" }
```

---

## 6. Client validation and loop prevention

### 6.1 Order

1. transport success?
2. `outcome` known?
3. if the payload carries a document, run `assertDocument` (key set both ways, types, enum membership, hash shape, timestamp parseability, guard pairing)?
4. if `outcome = "conflict"`, `current` may be null only with `no_current_document`.

### 6.2 On validation failure

| Attempt | Behaviour |
|---|---|
| 1 | do not apply; mark record `queued`; retry after 2 s |
| 2 | do not apply; retry after 5 s |
| 3 | do not apply; retry after 15 s |
| 4 | mark record `failed` with `malformed_response`; surface recovery; **stop** |

A malformed response can never produce an unbounded loop. The user is told that syncing failed and that the draft is preserved.

### 6.3 Contract tests

| ID | Assertion |
|---|---|
| S1 | `committed.document` key set equals the 14-key set exactly |
| S2 | `conflict.current` key set equals the 14-key set exactly |
| S3 | `resolved.document` key set equals the 14-key set exactly |
| S4 | all three key sets are identical to each other |
| S5 | `conflictBlocked = true` ⇒ `conflictBlockedAt` parses and is non-null |
| S6 | `conflictBlocked = false` ⇒ `conflictBlockedAt` is null |
| S7 | timestamps match `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$` |
| S8 | `contentHash` matches `^[0-9a-f]{64}$` |
| S9 | a second stale attempt returns the same `conflictBlockedAt` as the first |
| S10 | `conflict.current` deep-equals the row as returned by the same transaction (database test) |

---

## 7. Consequences for other documents

| Document | Change |
|---|---|
| B0.8.2 Database §6.4 | superseded by §3–§4 here |
| B0.8.2 API §3.2, §4.2 | unchanged in shape; the guard-pairing rule is now guaranteed by the serializer |
| B0.8.3 gate B2 | closed by this document, subject to review |
| B0.8.4 test matrix | S1–S10 added, plus database equivalents |

---

## 8. Acceptance criteria

- [ ] One serializer produces every document payload.
- [ ] The conflict document comes from the `UPDATE ... RETURNING` row.
- [ ] The guard pair is always internally consistent.
- [ ] The receipt stores the identical JSON that is returned.
- [ ] Repeat stale attempts do not move `conflictBlockedAt`.
- [ ] A malformed response terminates after three retries.
- [ ] No payload can violate the table `CHECK` it describes.
