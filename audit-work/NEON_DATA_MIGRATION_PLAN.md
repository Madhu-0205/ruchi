# RUCHI — Neon Data Migration Plan (Phase 2, Deliverable B)

**Phase status:** planning only. No SQL was executed, no database was contacted, no
application file, migration, config or dependency was changed. Every SQL statement below is
a **proposal for an authorised operator**, not something this phase ran.

Tags: **[C]** confirmed by source · **[I]** inferred · **[NV]** not verified · **[AC]**
awaiting credentials · **[AA]** awaiting approval.

Companion: `audit-work/TARGET_ARCHITECTURE.md` · Evidence:
`audit-work/SUPABASE_REPLACEMENT_AUDIT.md`.

---

## A. Source schema inventory

### A.1 Tables (8)

Paths are relative to `supabase/migrations/`.

#### A.1.1 `profiles` — 0001 `:21-36`
| Column | Type | Constraints |
|---|---|---|
| `id` | `uuid` | PK, FK `auth.users(id)` ON DELETE CASCADE |
| `display_name` | `text` | — |
| `diet_preference` | `text` | CHECK in `vegetarian, eggetarian, non-vegetarian` |
| `cooking_skill` | `text` | CHECK in `beginner, comfortable, confident` |
| `fitness_goal` | `text` | CHECK in `none, high-protein, weight-loss, lean-bulk` |
| `preferred_time` | `int` | CHECK 10–45 |
| `budget_preference` | `int` | CHECK in `50, 100, 150, 200` |
| `default_servings` | `int` | CHECK 1–4 |
| `extras` | `jsonb` | NOT NULL DEFAULT `'{}'` — carries `allergies`, `cuisines`, `equipment` |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL DEFAULT `now()` |

Ownership: 1:1 with the user (`id` **is** the user id). Policies: select/insert/update own
(`0001:75,79,83`). **No row is created by the client** — `handle_new_user()` (`0001:176`)
inserts on signup, which is why a missing profile row means "signed up but never wrote".

#### A.1.2 `completed_meals` — 0001 `:38-51`
| Column | Type | Constraints |
|---|---|---|
| `id` | `uuid` | PK DEFAULT `gen_random_uuid()` |
| `user_id` | `uuid` | NOT NULL, FK `auth.users(id)` CASCADE |
| `recipe_id`, `recipe_name` | `text` | NOT NULL |
| `completed_at` | `timestamptz` | NOT NULL DEFAULT `now()` |
| `local_date` | `date` | NOT NULL — the user's local calendar day |
| `servings`, `protein_g`, `calories`, `cost_inr`, `savings_inr` | `int` | NOT NULL DEFAULT `1/0/0/0/0` |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` |

Index: `completed_meals_user_recent_idx (user_id, completed_at desc)` (`0001:53`).
**No unique key** — intentional; legacy uploads can duplicate a dish-day **[C]**.
Policies: select/insert own (`0001:89,93`). Append-only: no update/delete policy exists.

#### A.1.3 `cooking_streaks` — 0001 `:57-63`
`user_id uuid PK` FK CASCADE · `current_streak int` · `longest_streak int` ·
`last_completed_local_date date` · `updated_at timestamptz`.
Select-only policy (`0001:99`); writes exclusively through the two functions below.

#### A.1.4 `beta_feedback` — 0002 `:15-26`
`id uuid PK` · `user_id uuid NOT NULL DEFAULT auth.uid()` FK CASCADE · `topic text` CHECK in
`recipe, ingredients, instructions, bug, confusing, general` · `message text` CHECK
`char_length(btrim(message)) between 3 and 1000` · `created_at`.
Index `beta_feedback_recent_idx (created_at desc)` (`0002:28`). Policies: insert/select own
(`0002:38,42`). Append-only, no update/delete.

#### A.1.5 `cooking_completions` — 0003 `:30-54`
| Column | Type | Constraints |
|---|---|---|
| `id` | `uuid` | PK DEFAULT `gen_random_uuid()` |
| `user_id` | `uuid` | NOT NULL FK CASCADE |
| `session_token` | `text` | NOT NULL |
| `session_id` | `text` | NOT NULL — `UNIQUE` (`cooking_completions_session_unique`, `:51`) |
| `recipe_id`, `recipe_name` | `text` | NOT NULL |
| `completed_at` | `timestamptz` | NOT NULL DEFAULT `now()` |
| `local_date` | `date` | NOT NULL |
| `servings` | `int` | CHECK 1–12 |
| `protein_g` | `int` | CHECK 0–500 |
| `calories` | `int` | CHECK 0–5000 |
| `cost_inr` | `int` | CHECK 0–100000 |
| `delivery_compare_inr` | `int` | CHECK 0–100000 |
| `savings_inr` | `int` | **GENERATED ALWAYS AS `greatest(0, delivery_compare_inr - cost_inr)` STORED** |
| `created_at` | `timestamptz` | NOT NULL DEFAULT `now()` |

CHECK `cooking_completions_session_shape`: `session_id = 's_' || user_id::text || ':' ||
session_token` (`:52-53`) — this is what makes attaching another user's id structurally
impossible. Indexes: `(user_id, completed_at desc)`, `(user_id, local_date)` (`:56,58`).

#### A.1.6 `notification_prefs` — 0004 `:20-69`, extended by 0006
Columns: `user_id uuid PK` FK CASCADE · `channels jsonb` NOT NULL DEFAULT `'{}'` with a shape
CHECK limited to `web_push|email|whatsapp|widget` booleans · `web_push_subscription jsonb` ·
`quiet_hours jsonb` DEFAULT `{"start":22,"end":8}` with a CHECK (0–23, start/end numeric) ·
`max_per_week int` DEFAULT 2 CHECK 0–7 · `attention_state jsonb` DEFAULT `'{}'` object-check ·
`created_at`, `updated_at`.
0006 adds (`:123-177`): `type_prefs jsonb` DEFAULT `'{}'` + 7-key boolean shape CHECK ·
`paused_session jsonb` · `kitchen_mirror jsonb` + shape CHECK (`ids` array, `updatedAt`
number) · `last_action jsonb` + shape CHECK (`kind in scan, view_recipe, start_cooking`).
Policies: select/insert/update/delete own (`0004:75-88`) — the only user table with DELETE.
Opt-in semantics: **the row's existence is the opt-in**, so a write path that creates a row
implicitly opts the user in and must never be reached by bookkeeping **[C]**.

#### A.1.7 `notification_send_log` — 0005 `:16-21`
`user_id uuid PK` FK CASCADE · `weeks jsonb` DEFAULT `'{}'` · `updated_at`.
RLS enabled with **zero policies** and `revoke all` from `anon` and `authenticated`
(`0005:24,28,29`) → service-role only. Legacy ledger; the current pipeline writes
`notification_ledger` instead **[C]**.

#### A.1.8 `notification_ledger` — 0006 `:28-66`
`id uuid PK` · `user_id uuid` FK CASCADE · `status text` CHECK in `sent, failed, suppressed` ·
`opportunity_type text` CHECK in the 7 known types · `dedup_key text` (NULL on suppressed) ·
`title`, `body` DEFAULT `''` · `destination`, `recipe_id`, `suppression_reason` (12-value
CHECK) · `created_at`, `delivered_at`, `opened_at`, `actioned_at`, `updated_at`.
Indexes (`:67,74`): `(user_id, created_at desc)`; **partial unique
`(user_id, dedup_key) where dedup_key is not null`** — the send-idempotency guarantee.
Policy: select own only (`:81`); insert/update/delete revoked from `authenticated` (`:87`).

### A.2 View `cooking_stats`

| Version | Definition | Semantics |
|---|---|---|
| 0003 `:62-103` | `rec` = completions ⧺ all legacy rows → `dated` → `islands` → `spans` → `per_user` | **Counts a session and its legacy mirror as two meals** |
| 0007 `:44-104` | `completions` CTE; `legacy` = `distinct on (user_id, recipe_id, local_date)`; `rec` = completions ⧺ legacy rows where **no session exists** for that dish-day (`:64-70`) | One meal per dish-day; duplicates collapse |
| Both | `alter view … set (security_invoker = true)` (0003 `:105`, 0007 `:105`) | Required under Supabase; inert in Neon but harmless |

Output columns (both): `user_id, meals_cooked, total_saved, last_completed_at,
longest_streak, current_streak`.

### A.3 Functions (7) and RPC signatures (3 app-facing)

| Function | Location | Signature | Behaviour |
|---|---|---|---|
| `record_completed_meal_day` | 0001 `:125-168` | `(p_local_date date) returns void` | SECURITY DEFINER; same-day/older = no-op; +1 on next day; reset otherwise |
| `record_cooking_completion` | 0003 `:135-212` | `(p_session_token text, p_recipe_id text, p_recipe_name text, p_completed_at timestamptz, p_local_date date, p_servings int, p_protein_g int, p_calories int, p_cost_inr int, p_delivery_compare_inr int) returns text` | SECURITY DEFINER; `on conflict (session_id) do nothing`; `'duplicate'` when `v_inserted is not true`; streak advanced in the same call |
| `mark_notification_engaged` | 0006 `:94-116` | `(p_ledger_id uuid, p_actioned boolean default false) returns void` | SECURITY DEFINER; own-row update only; foreign id = silent no-op |
| `handle_new_user` | 0001 `:176-188` | trigger fn | creates `profiles` row on `auth.users` insert |
| `validate_notification_channels` | 0004 `:98-117` | trigger fn | rejects unknown channel keys |
| `touch_notification_prefs` | 0004 `:124-134` | trigger fn | stamps `updated_at` on UPDATE |
| `validate_notification_type_prefs` | 0006 `:179-201` | trigger fn | rejects unknown type keys |

Triggers (4): `on_auth_user_created` on `auth.users` (`0001:190`),
`notification_prefs_channels_validate` (`0004:119`), `notification_prefs_touch`
(`0004:136`), `notification_prefs_types_validate` (`0006:203`).

### A.4 RLS policies (15)

| Table | Policies (lines) |
|---|---|
| `profiles` | select/insert/update own — 0001 `:75,79,83` |
| `completed_meals` | select/insert own — 0001 `:89,93` |
| `cooking_streaks` | select own — 0001 `:99` |
| `beta_feedback` | insert/select own — 0002 `:38,42` |
| `cooking_completions` | select/insert own — 0003 `:111,115` |
| `notification_prefs` | select/insert/update/delete own — 0004 `:75,79,83,88` |
| `notification_ledger` | select own — 0006 `:81` |
| `notification_send_log` | none (RLS on, privileges revoked) — 0005 `:24,28,29` |

Grants are explicit per role in every migration; `anon` never receives table access, and the
view's SELECT is revoked from it (`0003:122`).

### A.5 Ownership relationships

```
auth.users(id)
   ├─1:1─ profiles.id
   ├─1:N─ completed_meals.user_id          (append-only, no unique dish-day key)
   ├─1:1─ cooking_streaks.user_id
   ├─1:N─ cooking_completions.user_id      (unique session_id; shape CHECK binds user)
   ├─1:1─ notification_prefs.user_id       (row existence = opt-in)
   ├─1:N─ notification_ledger.user_id      (partial unique per dedup_key)
   ├─1:N─ beta_feedback.user_id            (append-only)
   └─1:1─ notification_send_log.user_id    (service-role only)
All FKs: ON DELETE CASCADE  →  deleting the auth user erases every row.
```

That cascade is the current account-deletion implementation
(`src/app/api/account/delete/route.ts:51-70`) and must be reproduced exactly in Neon.

---

## B. Identity preservation

### B.1 Model

Existing UUIDs stay canonical. Clerk subjects are an added external identifier, never a
replacement key.

```sql
-- proposed, not executed
create table public.users (
  id               uuid primary key default gen_random_uuid(),
  clerk_subject    text unique,
  email            text,
  email_verified_at timestamptz,
  created_at        timestamptz not null default now(),
  constraint users_subject_shape
    check (clerk_subject is null or clerk_subject like 'user\_%')
);

create unique index users_email_key
  on public.users (lower(email))
  where email is not null;
```

Every dependent table's FK changes target only: `references public.users (id) on delete
cascade`. **No `user_id` value is rewritten, no primary key changes, no statistic is
recomputed** — which is the whole point of preserving the UUIDs.

`profiles.id` continues to equal `users.id` (1:1 preserved; consumers unchanged).
`handle_new_user` is dropped; a profile row is created lazily on the first profile write
(`insert … on conflict (id) do nothing`), which is strictly safer than a signup trigger.

### B.2 Claim algorithm (first sign-in)

```sql
-- 1) already linked?
select id from public.users where clerk_subject = $1;

-- 2) claim a pre-seeded, unclaimed, verified row (single atomic statement)
update public.users
   set clerk_subject = $1
 where lower(email) = lower($2)
   and clerk_subject is null
   and email_verified_at is not null
returning id;

-- 3) brand-new user
insert into public.users (clerk_subject, email, email_verified_at)
values ($1, $2, now())
returning id;
```

Run inside one request, in the order above; step 2's `WHERE clerk_subject is null` is the
only guard that matters, and the unique constraints are the backstop.

### B.3 Race conditions

Two concurrent first sign-ins for the same subject (double-tap, two tabs):

- Both execute step 1 → nothing.
- Both reach step 2 → one wins; the loser updates 0 rows and retries step 1, finding the
  winner's row. If it instead reaches step 3, `users_subject_shape`/`unique(clerk_subject)`
  raises `23505`; the resolver retries **once** and returns the existing row.
- Two *different* subjects claiming the same pre-seeded email: impossible after the first
  claim (`clerk_subject is null` no longer holds). The second person gets a new row from step
  3, and the collision is logged as `claim_conflict` for manual review — never merged
  automatically.

Locking alternative if the retry approach proves noisy: `select … for update` on the
pre-seeded row inside a transaction. Not needed at RUCHI's volume **[I]**.

### B.4 Unverified / ambiguous email

- Claim requires `email_verified_at is not null` on the seeded row **and** a Clerk-reported
  verified email (`email_verified`, or a Google-provided verified address).
- Ambiguity (two seeded rows sharing an email, historically possible) is **detected during
  seeding** and excluded from auto-claim; those users go to a manual list.
- Unverifiable emails (Supabase `email_confirmed_at` null) are never claimed automatically.
- No API ever reveals whether an email exists (same non-enumeration posture as today's
  `AuthFailure` copy).

### B.5 Account recovery

Since no password transfers, recovery **is** sign-in: email code or Google on the verified
address. There is no separate "forgot password" step for migrated users. If a mailbox is
lost, the account is unrecoverable — identical to the current reset model, and it must be
stated in the release note.

### B.6 Seeding

Input: an export of `(id, email, email_confirmed_at)` from Supabase Auth, supplied by an
authorised operator. Rules:

1. Skip rows with null email (cannot be claimed).
2. Normalise `email` to lowercase for the unique index; retain the original in `email`.
3. Detect duplicates by `lower(email)`; keep the **oldest** `created_at` as claimable and
   send the rest to `claim_conflicts.csv`.
4. Insert with `email_verified_at = email_confirmed_at`.
5. `id` kept verbatim.

**Awaiting approval:** the auth export is PII and happens outside the repository; no file from
it may be committed, and any temporary file is deleted after reconciliation.

---

## C. Cooking data migration

### C.1 What must be preserved, per table

| Table | Preserved exactly | Notes |
|---|---|---|
| `completed_meals` | `id`, `user_id`, `recipe_id`, `recipe_name`, `completed_at`, `local_date`, `servings`, `protein_g`, `calories`, `cost_inr`, `savings_inr`, `created_at` | duplicates retained on purpose |
| `cooking_completions` | all columns **except** `savings_inr` (generated) | `session_token` and `session_id` preserved verbatim so the CHECK and unique constraint still validate |
| `cooking_streaks` | all 5 columns | not recomputed; imported as-is, then cross-checked against derived values |
| `profiles` | all columns incl. `extras` JSONB | no key change (`id` = user id) |
| `beta_feedback` | all columns | append-only history |
| `notification_prefs` | all columns incl. `paused_session`, `kitchen_mirror`, `last_action`, `type_prefs` | row existence = opt-in |
| `notification_ledger` | all columns | `dedup_key` uniqueness preserved |
| `notification_send_log` | all columns | legacy; migrate, do not delete **[AA]** |

No destructive transformations. The only rewrite is the FK target (`auth.users` →
`public.users`), which does not touch data.

### C.2 Cooking session identity

- `session_token` is minted client-side per cooking session (`crypto.randomUUID`) and travels
  with the meal; `session_id = 's_' || user_id || ':' || session_token` is derived by the
  function.
- Export keeps both columns; import keeps both; the CHECK is added **after** data load
  (constraint-first is fine too, since values already satisfy it) — verify with
  `select count(*) from cooking_completions where session_id <> 's_' || user_id || ':' || session_token;`
  expecting **0**.
- The mirror from Phase 2.8 means the same physical cook can exist twice (one session row,
  one legacy row). **Both migrate.** Deleting one would change history; the view is what
  collapses them.
- **Session tokens do not survive a reload [C].** `cookingSessionToken` is excluded from
  `partialize` (`src/lib/store/index.ts:912-925`) and
  `src/lib/store/__tests__/session-token-persistence.test.ts:1-8` asserts it is memory-only.
  Consequence for migration: a cook that was offline and later uploaded by `syncMeals`
  becomes a **legacy `completed_meals` row plus a streak day**, not a `cooking_completions`
  session — it has no session token to replay. Both are legitimate history; the union view
  counts them once. Do not "repair" such rows into sessions during import.
- `makeSessionToken()` is `s-${Date.now().toString(36)}-${Math.random()…}`
  (`index.ts:85-89`), not `crypto.randomUUID` as the 0003 comment implies. It is unique
  enough in practice and bound to the user by the `session_id` CHECK, but it is not
  cryptographic and the code comment is stale — a documentation defect, not a migration
  blocker.

### C.3 Statistics

`cooking_stats` is not data — it is computed on read. The migration therefore preserves
statistics by preserving **rows** and installing the **same view definition**. No
`meals_cooked`/`total_saved`/streak value is ever copied into the new database.

### C.4 Known B1 limitation (must be documented, not fixed here)

0007 removes **every** deduped legacy row for a dish-day as soon as **any** session exists for
that same `(user_id, recipe_id, local_date)` (`0007:64-70`). That is exactly right for a mirror
row, and wrong for a genuinely separate second cook of the same dish on the same day: the
legacy row is treated as the session's own mirror and dropped from the count.

Harness fixture E is that case: one RPC session for `upma` on 2026-09-14 **plus** a distinct
legacy row for the same dish and day reports `1 meal / ₹15` where the truth is `2 / ₹30`
(`supabase/tests/verify-0007.sh`, "UE edge case"; both physical rows are asserted to still
exist). This behaviour is **retained deliberately** — changing it would change every existing
number — and is measured as a PASS on the documented undercount, never presented as correct.
Neon inherits it because it inherits the same view over the same rows.

### C.6 Transaction boundaries for each write (Neon)

The HTTP driver supports **non-interactive batch transactions** (a fixed statement list sent
atomically); **interactive** transactions need the WebSocket client or Hyperdrive. Every
operation below is therefore either one function call or one fixed batch.

| Operation | Steps today | Atomic by nature? | Neon implementation | Partial failure today |
|---|---|---|---|---|
| `recordCookingCompletion` (`supabase-data.ts:274`) | 1 RPC | **Yes** — insert + streak in one PL/pgSQL call | same function, `p_user` parameter instead of `auth.uid()` | none (whole call fails) |
| Offline / migrated meal upload (`syncMeals`, `index.ts:352-365`) | 1 multi-row insert + N `recordStreakDay` calls, in parallel | **No** | one function `sync_completed_meals(p_user uuid, p_entries jsonb)` doing insert + distinct-day streak update in one transaction | meals land, streak days may not: `cooking_streaks` drifts, while `cooking_stats` (computed from rows) stays correct |
| Streak-only write (`recordStreakDay`, `:599`) | 1 RPC | Yes | same function | none |
| Identity claim (§B.2) | up to 3 statements, **conditional** | **No** as written | one PL/pgSQL `resolve_user(subject, email)` + unique-violation retry | partial claim impossible if done in one function |
| Profile first write (`upsertProfile`, `:89`) | users row (if new) + profile upsert | **No** | single CTE (`insert users … on conflict do nothing` + `insert profiles … on conflict update`) | users row without profile — harmless, retried lazily |
| Notification prefs PATCH (`:452,482,505,522,539,553`) | 1 UPDATE | Yes | 1 paramerised UPDATE; must never INSERT (row = opt-in) | none |
| Opt-out (delete prefs row) | 1 DELETE | Yes | 1 DELETE | none |
| Ledger claim → deliver → settle (`ledger.ts:139-215`) | insert, external push, update | **No** — and cannot be, because the push is external | keep the current order (`ledger` insert with unique `dedup_key` first, then settle). A crash between them leaves a `sent` row that was not delivered — **pre-existing behaviour**, preserved deliberately | notification marked sent but not delivered |
| Account deletion (`account/delete/route.ts`) | Clerk delete + DB cascade | **No** — two systems | delete DB rows first (`delete from users` cascades), then Clerk; both idempotent, retry safe | orphaned data if Clerk fails after DB delete? No: retry deletes nothing and removes Clerk |

**Rule for the port:** no route may orchestrate a conditional multi-step sequence over HTTP.
If it has an `if` in the middle, it belongs in PL/pgSQL. A `pending` ledger status would fix
the crash window but is a **schema change requiring approval** — not part of this phase.

### C.5 Durable per-meal identity (evaluated, not implemented)

The long-term fix is a client-generated meal id, eliminating the dish-day heuristic:

```sql
alter table public.cooking_completions
  add column client_meal_id uuid;
create unique index cooking_completions_meal_key
  on public.cooking_completions (user_id, client_meal_id)
  where client_meal_id is not null;
-- same column on completed_meals, then:
--   * mirror eligibility becomes "does this exact meal exist?" (no dish-day guessing)
--   * 0007's dedupe heuristic and the one-release mirror can both be removed
--   * B1's undercount disappears by construction
```

Assessment **[I]**:
- **Benefit:** exact idempotency, mirror removal, no false collapse of two genuine cooks.
- **Cost:** client change (mint an id at cook time, persist it with the local entry), a
  backfill pass (sessions → derive from `session_token`; legacy rows → `gen_random_uuid()`,
  which cannot disambiguate historical duplicates), and a view rewrite.
- **Risk:** backfilled legacy rows cannot be paired with sessions, so the B1 edge remains for
  pre-migration history only; new data becomes exact.
- **Recommendation:** separate follow-up after cutover, with its own migration and harness.
  **Not part of this migration.**

---

## D. Migration 0007 decision

### D.1 Production state is unknown — verify with these read-only queries

To be run by an **authorised operator**, read-only, on production (not by this phase, not
from this document's author):

```sql
-- 1) which view body is active?
select pg_get_viewdef('public.cooking_stats'::regclass, true);

-- 2) does the deduped (0007) shape exist?  'true' → 0007 applied
select exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'record_cooking_completion'
) as has_rpc,
       pg_get_viewdef('public.cooking_stats'::regclass, true) like '%DISTINCT ON%'
       as view_is_deduped;

-- 3) duplicate legacy dish-days (the double-count exposure)
select count(*) as duplicate_dish_days
  from (select user_id, recipe_id, local_date, count(*) c
          from public.completed_meals
         group by 1,2,3 having count(*) > 1) d;

-- 4) rows the mirror produced (session + legacy for the same dish-day)
select count(*) as mirrored_pairs
  from public.completed_meals l
  join public.cooking_completions c
    on c.user_id = l.user_id and c.recipe_id = l.recipe_id
   and c.local_date = l.local_date;

-- 5) statistics baseline, AS THE ACTIVE VIEW COMPUTES THEM
select * from public.cooking_stats order by user_id;
```

### D.2 Decision tree

| Finding | Action |
|---|---|
| View is deduped (`DISTINCT ON` present) | Baseline = current `cooking_stats`; Neon installs the same 0007 view; reconciliation expects **0** differences |
| View is 0003 (no `DISTINCT ON`) | **Do not** silently install 0007 and call numbers equal. Two-part baseline: (a) live view output, (b) 0007-equivalent output computed read-only (below). Neon installs 0007. Acceptance compares Neon against (b), and against (a) with a **predicted, explained** delta |
| `completed_meals` has duplicates but no sessions | 0007 collapses them; delta is predictable from query 3 |
| Mirror not deployed | `mirrored_pairs` ≈ 0; the delta from migration is nil |

### D.3 0007-equivalent stats without altering production

Run as a read-only `SELECT` (no DDL, no writes) by the authorised operator; this is the 0007
`rec` CTE applied to live data:

```sql
with completions as (
  select user_id, completed_at, local_date, savings_inr from public.cooking_completions
), legacy as (
  select distinct on (user_id, recipe_id, local_date)
         user_id, completed_at, local_date, recipe_id, savings_inr
    from public.completed_meals
   order by user_id, recipe_id, local_date, completed_at desc
), rec as (
  select user_id, completed_at, local_date, savings_inr from completions
  union all
  select l.user_id, l.completed_at, l.local_date, l.savings_inr
    from legacy l
   where not exists (
     select 1 from completions c
      where c.user_id = l.user_id and c.recipe_id = l.recipe_id
        and c.local_date = l.local_date)
), dated as (
  select distinct user_id, local_date as day from rec
), islands as (
  select user_id, day, day - (row_number() over (partition by user_id order by day))::int as grp
    from dated
), spans as (
  select user_id, max(day) as end_day, count(*)::int as len from islands group by user_id, grp
)
select r.user_id, count(*)::int as meals_cooked,
       coalesce(sum(r.savings_inr),0)::int as total_saved,
       max(r.completed_at) as last_completed_at,
       coalesce((select max(s.len) from spans s where s.user_id = r.user_id),0) as longest_streak,
       coalesce((select s.len from spans s
                  where s.user_id = r.user_id and s.end_day >= current_date - 1
                  order by s.end_day desc limit 1),0) as current_streak
  from rec r group by r.user_id order by r.user_id;
```

Saved output becomes the **authoritative baseline** the Neon import must reproduce.

### D.4 How the import is correct regardless

1. Neon receives the **raw rows** (both stores) and the **0007 view definition**.
2. Therefore Neon's statistics are a pure function of imported rows — identical to the
   baseline from D.3 by construction *if* rows are identical.
3. If production still runs 0003, its live numbers are higher exactly by the duplicate pairs
   the view counts; that delta is predicted (D.1 queries 3–4) and reported, never hidden.
4. Applying 0007 to production **before** the export remains the cleaner option, but it is
   **not required** for a correct Neon migration — only for a trivially comparable baseline.
   Applying it to production is **awaiting approval** and is out of scope here.

---

## E. Export and import strategy

### E.1 Export (authorised operator only)

```bash
# one schema, data only, deterministic order, no ownership/privileges noise
pg_dump "$SUPABASE_DB_URL" \
  --schema=public --data-only --column-inserts --no-owner --no-privileges \
  --no-comments --rows-per-insert=500 \
  --file=ruchi-public.sql
sha256sum ruchi-public.sql > ruchi-public.sql.sha256
```

Plus the auth export `(id, email, email_confirmed_at)` via the admin API or dashboard CSV
(§B.6). **Password hashes are not obtainable** and are not attempted.

Handling:
- `umask 077`; work in a dedicated directory outside the repo (`.gitignore` already excludes
  `.env*` but not dumps — do **not** create dumps in the workspace).
- Record `sha256` before and after transfer; verify before import.
- Delete the dump after successful reconciliation + 30-day archive decision.
- Never paste contents into chat, tickets or commits.

### E.2 Data type preservation

`--column-inserts` writes typed literals: `uuid` stays text-cast, `timestamptz` keeps offset,
`date` is literal, `int` unchanged, `jsonb` is a quoted literal. Round-trip risk is limited
to `timestamptz` display precision → verify with the timestamp equality check in §F.

### E.3 Import order (FK-safe, no deferral needed)

```
users (from auth export)  →  profiles  →  cooking_streaks  →  completed_meals
  →  cooking_completions  →  notification_prefs  →  notification_ledger
  →  notification_send_log  →  beta_feedback
```

Constraint timing: create `users` and all tables **without** FKs first, import, then add FKs
`not valid` → `validate constraint`. This makes a single violation a precise, diagnosable
failure instead of an opaque abort, and allows one retry without re-importing everything.

### E.4 Transactions and retries

- Per table: `psql "$NEON_URL" -v ON_ERROR_STOP=1 --single-transaction -f table.sql`.
- On failure: the transaction rolls back, the table is untouched; fix the cause (usually a
  CHECK or a JSONB shape) and re-run that table only — the import is idempotent because the
  target table is truncated inside the same transaction first
  (`begin; truncate …; copy/insert …; commit;`) **only during rehearsal**, never against a
  partially-live target.
- No `session_replication_role`, no disabling of constraints, no silent `ON CONFLICT`
  swallowing.

### E.5 Rehearsal

Rehearse on a Neon **branch** of the fresh import twice: once as-is, once with a deliberately
corrupted row to prove the failure path and the rollback. Record timings; the freeze window
(§G) is sized from the rehearsal, not from optimism.

---

## F. Data reconciliation

Run both sides, compare mechanically, gate the cutover on the result.

| # | Check | Query shape | Acceptance |
|---|---|---|---|
| 1 | Row counts per table | `select count(*) from <t>` on both | **exact equality**, 0 tolerance |
| 2 | Primary-key set equality | anti-join both directions on `id`/`user_id` | **0** rows |
| 3 | Foreign-key orphans | `left join … where parent.id is null` for every FK | **0** |
| 4 | User ownership | every child row's `user_id` exists in `users` | **0** orphans |
| 5 | `session_id` shape | `session_id <> 's_' || user_id || ':' || session_token` | **0** |
| 6 | `savings_inr` regeneration | `savings_inr <> greatest(0, delivery_compare_inr - cost_inr)` | **0** |
| 7 | Duplicate preservation | duplicate dish-day groups in `completed_meals` | **identical count** to source |
| 8 | Timestamps | `md5(string_agg(id::text || completed_at::text, ',' order by id))` per table | **identical digest** |
| 9 | JSONB payloads | `md5(string_agg(user_id::text || coalesce(channels::text,''), ',' order by user_id))` | **identical digest** |
| 10 | Statistics (0007 semantics) | §D.3 query on both, `order by user_id` | **0 differing rows** |
| 11 | Statistics (live view) | if production runs 0003: Neon vs live, with the predicted delta from D.1 | **delta equals prediction exactly** |
| 12 | Streak table vs derived | `cooking_streaks.current_streak` vs view's `current_streak` | **0** mismatches, or an explained pre-existing mismatch list |

**Threshold rationale:** rows, keys, digests and statistics are immutable historical facts —
any unexplained difference is a **stop**, not a tolerance. The only permitted non-zero delta
is #11, and only when it matches the duplicate-pair prediction exactly. A "small" diff is
never acceptable.

Output: a signed reconciliation report (counts, digests, deltas, verdict) stored with the
release record.

---

## G. Cutover plan

Short controlled write freeze, as approved. Timings are relative; the absolute window is
chosen with the owner **[AA]**.

| Step | When | Action | Abort condition |
|---|---|---|---|
| 1 | T−7 d | Rehearsal complete; baseline (D.3) captured; window announced | any reconciliation drift |
| 2 | T−1 d | Final pre-checks: D.1 queries re-run, row counts, alerting on, rollback image of the Vercel deploy recorded | unexpected counts |
| 3 | T−0 | **Freeze at the database boundary:** write routes return 503 **and** `revoke insert, update, delete on all tables in schema public from anon, authenticated` (reversible, keeps reads and Auth alive) so stale tabs and the Android WebView cannot write around the app. Key invalidation is the irreversible fallback only if revocation proves insufficient — see Phase 2.2 §3 | freeze not confirmed, or stale-client writes still observed |
| 4 | T+0 | Final export (§E.1), checksum verified | checksum mismatch |
| 5 | T+0 | Neon import + constraint validation (§E.3) | any error → rollback step R1 |
| 6 | T+0 | Reconciliation §F, all 12 checks | any unexplained diff → R1 |
| 7 | T+0 | Auth verification: seeded `users` count, claim smoke test on a **test** identity | claim failure → R1 |
| 8 | T+0 | Switch: Worker secrets point at Neon; Clerk keys live; deploy Workers version. Confirm the old Supabase credential is still invalid so no client can write to two systems | 5xx spike, or any write observed on Supabase |
| 9 | T+0 | Smoke tests: guest cook, sign-in, scan, stats equality, offline→reconnect sync, delete-account on a disposable identity | any failure → R2 |
| 10 | T+2 h | Unfreeze; monitor 5xx, 401 rate, p95 latency, Gemini 429s, Neon CU-hours; verify Supabase row counts are **static** since the export (proves no stale-client writes landed) | error budget breach, or Supabase counts moved → R2 |

**Smoke test list (must be explicit, run in this order):** signed-out cook → local history →
sign-in claim → cloud history matches local → scan returns ingredients → completion appears in
stats once → second sync adds no duplicate row → notification prefs PATCH does not create a
row for an un-opted-in user → account deletion on a disposable account removes every table
row.

---

## H. Rollback strategy

### H.1 Two independent levers

| Lever | How | Time |
|---|---|---|
| **R1 — abort before switch** (steps 3–7) | Unfreeze; Vercel is still serving, Supabase is still the writer, nothing has moved. Delete the Neon branch if desired. | minutes |
| **R2 — revert after switch** (step 8+) | Re-point Worker secrets to the Vercel deployment (keep Vercel warm and deployable for the whole window); Clerk may stay (it is independent of the database), or the pre-cutover Supabase-auth build is redeployed. | ~15 min |

### H.2 Writes during the freeze (verified mechanism)

**There is no durable write queue [C].** This paragraph previously claimed one; it was wrong
and is corrected here.

| Fact | Evidence |
|---|---|
| Local history is the only persistence of a cook that has not reached the server | `logCookedMeal` writes `history` first (`index.ts:562-578`), then attempts the network write only when signed in (`:580`) |
| Nothing is queued for retry | no pending-write array exists; `partialize` (`:912-925`) persists history and prefs, not requests |
| Session identity is memory-only | `cookingSessionToken` is not in `partialize`; `session-token-persistence.test.ts:1-8` asserts it and documents that a reload mints a new session |
| Retry is event-driven, not automatic | `syncMeals` runs on sign-in (`:486`), after each cook attempt (`:596`) and on the Profile "Sync" button (`syncNow` `:868`; `ProfileScreen.tsx:266`). No timer, no `online` listener |
| Offline uploads are legacy rows, not sessions | `syncMeals` inserts `completed_meals` (`:356-359`) and streak days (`:360-365`); it never calls `recordCookingCompletion` |
| Failure is visible | `syncError` drives a "Retry pending" pill (`ProfileScreen.tsx:259-260`) |

So a write attempted during the freeze is **not lost**: it stays in localStorage and uploads
on the next sync trigger, exactly as an ordinary offline cook. It is lost only if the user
clears site data or the history entry is trimmed past 200 before syncing.

**What the freeze cannot do by itself:** the pre-cutover build writes to Postgres directly
with the publishable key, so an open tab, a cached bundle or the Capacitor WebView bypasses
any application-level maintenance response. That is why step 3 in §G invalidates the
Supabase privilege grants at the database boundary, and why step 10 asserts Supabase's row
counts are static. Without that, "no writes reach Supabase" is an assertion, not a property.

**Mechanism choice (Phase 2.2 §3):** revoke DML privileges from `anon` and `authenticated`
rather than deleting the publishable key. Revocation is reversible with `grant`, leaves Auth
and reads working, and does not strand a rollback. Deleting the key does not break an existing
session token, but it does break every API and Auth call the stale client makes, and it cannot
be undone for clients that already shipped the old value.

### H.3 Divergence after cutover — a deployment rollback is **not** a data rollback

Once the app writes to Neon, reverting the deployment leaves those writes behind. Replay is
possible for some tables and **not** for others; this is the honest matrix.

| Table | Post-cutover writes | Replay to Supabase | Duplicate / conflict rule |
|---|---|---|---|
| `cooking_completions` | new sessions | **Safe** | `insert … on conflict (session_id) do nothing`; `session_id` already encodes the user id, so ownership is inherent |
| `completed_meals` | offline/migrated uploads | **Unsafe by key** — no unique index exists | exact-row anti-join on `id` **and** all data columns (`user_id, recipe_id, recipe_name, completed_at, local_date, servings, protein_g, calories, cost_inr, savings_inr`); `completed_at` is microsecond-exact. **Never** dedupe by dish-day — that would delete genuine duplicates |
| `profiles` | name/prefs edits | Conditional | replay only when Neon `updated_at` > Supabase `updated_at`; `updated_at` is set from the **client** clock (`upsertProfile`), so skew can invert the comparison — recorded as a limitation |
| `notification_prefs` | channel/type/attention/kitchen/paused writes | Per-key only | merge only the JSONB keys present in the Neon delta whose `updated_at` is newer; **deletions cannot be replayed** (an opt-out leaves no tombstone) |
| `notification_ledger` | cron + engagement | Mostly safe | `on conflict (user_id, dedup_key) do nothing` for keyed rows; exact anti-join for `dedup_key is null`; `opened_at`/`actioned_at` keep the earliest value (`least`) so first-write-wins survives |
| `cooking_streaks` | streak derivations | **Do not replay** | derived cache; `fetchStreak` has no call sites outside its own module, so no UI depends on it |
| `beta_feedback` | new feedback | Safe | `on conflict (id) do nothing` |
| `notification_send_log` | cron bookkeeping | **Do not replay** | per-user JSONB telemetry with no merge semantics |

**Ownership and FK validation.** Supabase still holds every pre-cutover `auth.users` row, so
replayed rows satisfy their FKs — the direct payoff of preserving UUIDs (§B). **Users created
after cutover, however, exist only in Clerk and Neon**: they have no Supabase auth user, so
their rows cannot be replayed at all. Creating placeholder auth users would need an owner
decision and a password-reset path, and is **not** proposed here.

**A second write freeze is required** for a safe reverse replay: freeze the new app's writes,
export the Neon delta (`created_at >= cutover`), replay with the rules above, deploy the
reverted build, unfreeze. Without the freeze, replay chases a moving target and
`completed_meals` duplicates become likely.

**Safer rollback boundary.** Because of the two irrecoverable categories above (post-cutover
sign-ups, notification opt-outs), the genuinely safe rollback point is **before the switch**
(§H.1 R1). After step 8 the decision must be taken **before unfreeze** — i.e. within ~2 hours
— not at T+24 h. T+24 h remains the outer limit only for pre-cutover users, whose data can be
fully reconstructed from Neon.

**Documented losses if R2 is invoked after unfreeze:** (a) data for accounts created after
cutover, (b) opt-outs recorded only in Neon, (c) any row skipped by the timestamp rules in the
table above.

### H.4 Retention and decommission conditions

Supabase is **archived off-platform** for **30 days** after cutover, and only then
decommissioned. The live Supabase project cannot be relied on as the 30-day archive: on the
Free plan a project is **paused after ~7 days of low activity**, and Free includes **no
automatic backups and no PITR** (Supabase docs, *Project Pausing* / pricing). Keeping it live
for 30 days therefore requires either a paid plan or an explicit keep-alive — which is not a
retention guarantee. The archive (cold `pg_dump` + row-level CSV in R2, restore-tested) is the
retention artifact; the project is a convenience copy. Decommission only when **all** hold:

1. 30 days without a rollback event and without unresolved data incidents.
2. The reconciliation report re-run at day 30 still shows 0 unexplained differences.
3. A Neon backup + a cold `pg_dump` archive exist off-platform and have been restore-tested.
4. The client compatibility mirror is removed and the union read is stable (or the mirror's
   removal window is explicitly extended).
5. `@supabase/supabase-js` is gone from `package.json`, and no code path imports it.
6. Docs/env examples reference Neon/Clerk only; the Supabase project is archived (not deleted)
   with an owner-approved retention date.
7. Owner signs the decommission approval.

**Never in scope for this phase or the migration itself:** deleting the Supabase project, its
data, or its auth users.

---

## I. Implementation roadmap

Each stage is independently reviewable and reversible. No stage starts before the previous
one's approval.

### Stage 1 — Clerk integration
- **Scope:** provider, auth module parity, sign-in/up UI, session restore, sign-out,
  error mapping, account deletion path.
- **Files:** `src/lib/auth/clerk-auth.ts` (new, mirrors `supabase-auth.ts` API),
  `src/lib/auth/supabase-auth.ts` (deleted at Stage 11, not before), `src/app/layout.tsx`,
  `src/components/SafeArea.tsx`, `src/components/AuthCard.tsx`,
  `src/lib/store/index.ts` (imports only), `src/middleware.ts`.
- **Depends on:** Clerk Development instance.
- **Tests:** `auth-flow`, `auth-ready`, `account-switch-isolation` re-mocked; new
  claim/resolve unit tests.
- **Rollback:** revert the import swap; Supabase auth still present.
- **Approval:** credentials + sign-in-method decision.

### Stage 2 — Neon schema and migrations
- **Scope:** `db/migrations/0001–0007` replay (users table, FK retarget, parameterised
  functions, no RLS, no `handle_new_user`), migration runner with advisory lock.
- **Files:** `db/migrations/*.sql`, `scripts/db-migrate.mjs`, `package.json` scripts.
- **Depends on:** Neon project + branch.
- **Tests:** retarget `verify-local.sh`, `verify-0006.sh`, `verify-0007.sh`; all assertions
  keep passing against Neon/local Postgres.
- **Rollback:** drop the branch.
- **Approval:** schema diff review.

### Stage 3 — Server-side database abstraction
- **Scope:** `src/lib/db.ts` (server-only driver), `userScoped()` helpers, `requireUser()`,
  identity resolver + claim.
- **Files:** `src/lib/db.ts`, `src/lib/auth/require-user.ts`, `src/lib/auth/api-auth.ts`
  (reimplemented, same exports).
- **Tests:** resolver/claim unit tests, isolation tests at the SQL-helper level.
- **Rollback:** new modules unused until Stage 4 wires them.
- **Approval:** none beyond Stage 2.

### Stage 4 — API and RPC replacement
- **Scope:** ~9 `/api/me/*` handlers; client helpers replacing `supabase-data.ts` bodies while
  keeping return types; delete the 5 direct `getSupabase()` leaks.
- **Files:** `src/app/api/me/**`, `src/lib/api/*.ts`, `ProfileScreen.tsx`,
  `notifications/subscribe.ts`, `notifications/deep-link.ts`, `MealDetailScreen.tsx`,
  `ScanScreen.tsx`.
- **Tests:** route tests per handler; store tests unchanged (same shapes). Explicitly cover
  the verified offline path: cook while the write fails → reload → next sync uploads **one**
  legacy row + one streak day, with no session row and no duplicate on the following sync
  (mirrors `sync.test.ts:203-226`).
- **Rollback:** feature flag `DATA_BACKEND=supabase|neon` for one release.
- **Approval:** flag default decision.

### Stage 5 — Cooking statistics migration
- **Scope:** view parity (0003 vs 0007 handling), function parameters, stats parity harness,
  mirror semantics preserved.
- **Files:** `db/migrations/0007_*`, `supabase/tests/verify-0007.sh` (retargeted copy).
- **Tests:** the 32-assertion harness must pass on Neon with the same fixtures.
- **Rollback:** view is `create or replace` — revert by re-applying the previous definition.
- **Approval:** §D decision.

### Stage 6 — Data export and import
- **Scope:** §E executed against a Neon branch; reconciliation report produced.
- **Files:** none in the repo (scripts live outside, operator-run).
- **Tests:** §F report, rehearsal twice.
- **Rollback:** discard branch.
- **Approval:** **explicit** approval to read production data.

### Stage 7 — Cross-user security testing
- **Scope:** the 10-attack matrix in `TARGET_ARCHITECTURE.md` §G.3.
- **Files:** `src/app/api/**/__tests__/*`, one integration script.
- **Tests:** all pass; any failure blocks Stage 10.
- **Rollback:** n/a (tests).
- **Approval:** sign-off on the matrix.

### Stage 8 — Cloudflare compatibility
- **Scope:** OpenNext adapter, `wrangler.jsonc`, `nodejs_compat`, build, `wrangler dev`,
  bundle-size measurement, cron decision (Q1–Q6), Clerk proxy.
- **Files:** `package.json` (devDeps), `wrangler.jsonc`, `open-next.config.ts`,
  `next.config.ts` (CSP), `.github/workflows/ci.yml` (later, only with approval).
- **Tests:** local `wrangler dev` smoke, route-by-route.
- **Rollback:** Vercel untouched.
- **Approval:** dependency install approval (explicitly required by the brief).

### Stage 9 — Staging deployment
- **Scope:** Workers staging + Clerk Production (test domain) + Neon `staging` branch.
- **Tests:** the Stage 7 matrix plus smoke list from §G on the real runtime.
- **Rollback:** unroute staging.
- **Approval:** staging deploy approval.

### Stage 10 — Production cutover
- **Scope:** §G executed, including DB-boundary freeze (publishable credential invalidated),
  post-unfreeze static-count assertion on Supabase, and the §H.3 rollback boundary agreed
  **before** the window.
- **Approval:** **separate explicit cutover approval.**

### Stage 11 — Supabase decommissioning
- **Scope:** remove dependency, modules, env vars, CSP origin, docs; archive migrations.
- **Files:** `package.json`, `src/lib/auth/supabase*.ts`, `next.config.ts`,
  `.env.example`, `README.md`, `docs/*`.
- **Approval:** **explicit**, after 30 days and §H.4 conditions.

---

## J. Risk register

| # | Risk | L | I | Mitigation | Gate |
|---|---|---|---|---|---|
| 1 | Lost writes during freeze | M | M | **no durable queue** (corrected): writes survive only in localStorage; freeze at the DB boundary, visible "Retry pending", static-count assertion at step 10 | §H.2 |
| 2 | Stats mismatch after import | M | H | §F checks 10–12, predicted-delta rule | reconciliation |
| 3 | Duplicate rows created by import | L | H | truncate-then-import per table in one transaction | rehearsal |
| 4 | Cross-user leak after RLS removal | M | Critical | `userScoped()` only, attack matrix | Stage 7 |
| 5 | Identity mis-claim | L | H | verified-email-only, unclaimed-only, conflict list | §B.2 |
| 6 | `DATABASE_URL` leak into bundle | L | Critical | server-only module, CI grep, CSP | Stage 8 |
| 7 | Free-tier suspend mid-cutover | L | H | monitor CU-hours; upgrade option ready | §G.10 |
| 8 | Rollback after divergence | M | H | rollback boundary before the switch; second freeze required after it; documented loss list | §H.3 |
| 9 | Auth outage if Clerk misconfigured | M | H | Google + email code both enabled; dev instance rehearsal | Stage 1 |
| 10 | Mirror removal too early → stats change | M | H | remove only with the union read proven | §H.4.4 |
| 11 | **Stale clients write directly to Supabase after the switch** | **M** | **H** | revoke DML grants (reversible) at step 3; assert Supabase counts static at step 10; key invalidation only as a fallback | §G step 3, §H.2 |
| 12 | Offline cook never syncs because the user never triggers a sync | M | M | "Retry pending" pill + Sync button; sign-in and next cook both retry; accepted product behaviour | §H.2 |
| 13 | Post-cutover sign-ups unreplayable on revert | M | H | keep the rollback decision before unfreeze; state losses explicitly | §H.3 |
| 14 | Multi-statement write partially applied under the HTTP driver | M | M | conditional sequences become PL/pgSQL; fixed sequences use batch transactions | §C.6 |

## K. Assumptions and unknowns

1. Data volume is importable in one transaction per table **[NV — needs counts]**.
2. Supabase auth export is available to an authorised operator **[AC]**.
3. Production's active view is determined by §D.1 before any decision **[AA]**.
4. 30-day retention is satisfied by the off-platform archive (R2 + dump), **not** by leaving a Free-plan Supabase project live — it pauses after ~7 days and has no backups **[X, Phase 2.2 §5.6]**.
5. The mirror is still deployed during migration **[NV]**; §C.2 handles both cases.
6. Neon's 100 CU-hours/month is sufficient for the migration window **[I]**; a suspend mid-import
   is reversible by upgrading.

## L. Status ledger

| Item | State |
|---|---|
| Source schema inventory | **Completed** (source-confirmed, line-referenced) |
| Identity model | **Completed** (design) — implementation **awaiting approval** |
| Cooking data plan | **Completed** (design) — executed **not started** |
| 0007 verification pack | **Completed** (queries written) — execution **awaiting approval/credentials** |
| Export/import strategy | **Completed** (design) — **not executed** |
| Reconciliation criteria | **Completed** (12 checks, thresholds) — **not executed** |
| Cutover plan | **Completed** (design) — **awaiting approval** |
| Rollback plan | **Completed** (design) |
| Roadmap | **Completed** (11 stages) |
| Production state | **Not verified** — no connection made |
| Row counts / statistics baseline | **Awaiting credentials** |
| Any SQL execution | **None** |
