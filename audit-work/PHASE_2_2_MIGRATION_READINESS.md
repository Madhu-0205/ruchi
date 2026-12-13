# RUCHI — Phase 2.2: Migration Readiness Gate

**Status:** Read-only verification. No application source, SQL, schema, environment, credential or
deployment was modified by this phase.
**Date:** 8 November 2026
**Inputs (all read first):** `audit-work/SUPABASE_REPLACEMENT_AUDIT.md` (689 lines),
`audit-work/TARGET_ARCHITECTURE.md` (693 lines post-correction),
`audit-work/NEON_DATA_MIGRATION_PLAN.md` (858 lines post-correction),
`audit-work/PHASE_2_1_CONSISTENCY_REVIEW.md` (260 lines).
**Output:** this file, plus five factual corrections applied to the two planning documents (§0.3).

---

## 0. Method and evidence rules

### 0.1 Evidence classes

Every claim below carries one of these tags. Nothing is marked verified on assertion alone.

| Tag | Meaning | Test performed |
|---|---|---|
| **[S]** | Verified by source in this repository | File read at the cited line range, in this phase |
| **[D]** | Verified by official vendor documentation | Vendor doc / changelog / issue read in this phase; URL cited |
| **[SK]** | Verified by installed package source | File read under `node_modules/` for the resolved version |
| **[L]** | Requires a local build/runtime test | Not yet performed — deliberately out of scope for a read-only phase |
| **[ST]** | Requires a staging deployment | Not yet performed |
| **[P]** | Requires production credentials or console access | Not performed — would require a connection or `.env` read |
| **[U]** | Unverified assumption carried from Phase 2.0/2.1 | Explicitly listed in §11 |

A requirement is called **verified** only when tagged [S], [D] or [SK]. Anything tagged [L]/[ST]/[P]
is stated as *unverified*, with the specific test that would settle it.

### 0.2 What this phase did and did not do

Performed: read four prior documents; read application source; read resolved package versions and
`node_modules` sources; read migrations `0001`–`0007`; read vendor documentation for Neon, Supabase,
OpenNext/Cloudflare, Clerk and Cloudflare Workers limits; checked `git status`.

Not performed, by instruction: any connection to Supabase, Neon, Clerk or Cloudflare; any read of
`.env`, `ruchi.env.local` or `.dev.vars`; any SQL executed anywhere; any export or dump; any
credential rotation; any environment change; any install; any Docker; any deploy; any production
build; any workflow edit; any commit, push or file deletion.

### 0.3 Corrections applied to existing documents

Only factual errors proved by this phase were touched; content and line references otherwise stand.

1. `NEON_DATA_MIGRATION_PLAN.md` §G step 3 — freeze mechanism changed from "publishable credential
   invalidated (anon key rotated / write privileges revoked)" to privilege revocation, with key
   invalidation demoted to irreversible fallback. Proof: §3.2 rows 2–3.
2. `NEON_DATA_MIGRATION_PLAN.md` §H.2 — freeze paragraph rewritten to name grants, not keys.
3. `NEON_DATA_MIGRATION_PLAN.md` §H.4 — the 30-day post-cutover retention is now attributed to an
   off-platform archive, not to a live Free-plan Supabase project. Proof: §5.6.
4. `NEON_DATA_MIGRATION_PLAN.md` risk table row 11 — mitigation aligned with the above.
5. `NEON_DATA_MIGRATION_PLAN.md` §J assumption 4 — same retention correction.
6. `TARGET_ARCHITECTURE.md` §G.4 — write-path mitigation rewritten as a three-option ladder
   (revoke → delete key → widen window and reconcile), each with its real cost.

`PHASE_2_1_CONSISTENCY_REVIEW.md` was **not** altered: everything it asserts about source behaviour
held when re-checked in this phase.

---

## 1. Executive summary

**Can implementation begin?** Yes for Stages 1–3 (identity, schema, server-side data layer) — those
are reversible, need no production credentials and no cutover decision. **No for Stage 4 and beyond**
(API/RPC replacement, Cloudflare cutover, write-freeze execution) until three unverified runtime
questions are answered, all of which are answerable *locally or in staging* without touching
production. The migration is not blocked by design work; it is blocked by three unmeasured runtime
facts and one unmeasured credential fact.

### 1.1 The seven findings that decide readiness

1. **The freeze mechanism in the approved plan was wrong, and the error was in the unsafe
   direction.** The plan proposed invalidating the Supabase publishable credential. Deleting a key is
   irreversible for any client that shipped it [D], and because Supabase Auth requires the same
   `apikey` header, it also kills sign-in for stale clients — while our own cron keeps writing as
   `service_role` regardless [S]. Revoking `insert/update/delete` from `anon` and `authenticated` is
   reversible, preserves reads and Auth, and actually satisfies the invariant the plan wanted.
   Corrected in both planning documents. (§3)
2. **Grant revocation alone does not produce a static database.** `src/app/api/notifications/run/route.ts`
   and the service-role clients write as `service_role`, which keeps its own grants [S]. The freeze
   must also disable the Vercel cron (and note that this cron has no automatic equivalent on
   Cloudflare — §9.9). A freeze that stops users but not our own job is a freeze that cannot prove
   "writes stopped". (§3.5)
3. **The 30-day rollback retention assumed a Supabase project that will not exist.** On the Free plan
   a project is paused after roughly 7 days of low activity and has **no automatic backups and no
   PITR** [D]. A read-only, unfrozen project has *low* activity by definition — precisely the pause
   condition. Retention must be an off-platform archive with a restore test. (§5.6)
4. **Stage 3 rollback is structurally unavailable, not merely risky.** After Neon accepts its first
   write, reverse replay cannot reconstruct notification send logs, Clerk sign-ups, opt-outs, or
   `cooking_completions` session provenance, and `completed_meals` has no unique constraint to
   dedupe against [S]. Phase 2.1 already said this; this phase confirms the rollback boundary is
   *before* the switch, which changes the go/no-go test from "can we roll back?" to "are we certain
   before we switch?". (§5)
5. **Cloudflare is the least-verified area, and one specific dependency is the real risk.**
   `web-push` requires `node:crypto`, `node:https`, `node:url` and pulls `https-proxy-agent`
   (`net`/`tls`) [SK]. OpenNext requires Next ≥ 15.5.27, satisfied at 15.5.28 [D], so the framework
   is fine; the push library is not proven. This must be settled by a local `wrangler dev` spike
   **before** Stage 4 builds notification routes on it, because failure forces a redesign
   (WebCrypto VAPID or an external sender), not a patch. (§9)
6. **Clerk on Workers has two documented failure modes that must be designed around up front** — a
   relative `NEXT_PUBLIC_CLERK_PROXY_URL` throwing `window is not defined` during SSR on Workers
   [D], and a reported `clerkMiddleware()` detection failure under `wrangler deploy` [D]. Both push
   the design toward an absolute proxy URL and an explicit staging auth test, not toward defaults.
   (§9.6)
7. **Identity safety holds only if the claim rule stays narrow.** The existing local-ownership rules
   (keep on match, adopt `anon:<id>` guest data, neutralise on genuine owner change) are correct and
   already implemented [S]. What must be added is server-side: never bind a Neon row to a Clerk
   subject on email alone, and never bind on an unverified email. The failure mode this prevents —
   one account inheriting another's history — is the only unrecoverable data-loss path in the whole
   migration. (§6)

### 1.2 One-paragraph verdict

The *plan* is internally consistent after six corrections. The *system* is ready for the parts that
are reversible and credential-free: Clerk identity resolution, Neon schema, the server-side data
layer, and the API-contract work. It is not ready for the irreversible half, for three concrete
reasons that are all measurable before the irreversible half begins: an unmeasured `web-push`
runtime on workerd, an unmeasured bundle size against the Workers limit, and an unmeasured Supabase
key type and plan state that determine whether the recommended freeze is even available. None of
those is a design flaw; all three are one-sitting experiments.

---

## 2. Evidence-based findings

### 2.1 Area A — credential and client configuration

| # | Finding | Evidence | Class |
|---|---|---|---|
| A1 | The browser credential is resolved as `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? NEXT_PUBLIC_SUPABASE_ANON_KEY` — the new opaque key takes precedence, legacy anon is the fallback, so the active type is an environment fact, not a code fact | `src/lib/auth/supabase.ts:23-25` | [S] |
| A2 | The browser client persists the session in `localStorage` and auto-refreshes, does not detect a session in the URL | `src/lib/auth/supabase.ts:44-52` | [S] |
| A3 | A service-role client exists server-side and is used by cron/ledger paths | `src/lib/auth/api-auth.ts` | [S] |
| A4 | Several server routes authenticate callers by presenting the **public** key plus the user's token, so those requests execute as `authenticated`, not `service_role` | `src/lib/auth/api-auth.ts`, route call sites under `src/app/api/**` | [S] |
| A5 | CSP allows `https://*.supabase.co` and `wss://*.supabase.co` in `connect-src`; the new stack needs this rewritten at cutover or the browser cannot reach Neon/Clerk | `next.config.ts` | [S] |
| A6 | New-style publishable keys (`sb_publishable_…`) are opaque, not JWTs; the legacy `anon`/`service_role` keys are JWTs signed by the project's JWT secret. Rotating a new-style key does not invalidate existing user sessions; **deleting** it is irreversible | Supabase API-keys docs | [D] |
| A7 | Because Auth requires the `apikey` header on `/auth/v1/*`, deleting the public key breaks sign-in and token refresh for stale clients, not only data writes | Supabase Auth/API docs + A4 | [D] |
| A8 | On a legacy JWT setup the public key cannot be rotated independently — invalidation means rotating the JWT signing secret, which signs every user out | Supabase API-keys docs | [D] |
| A9 | Therefore the fallback freeze (delete the key) is *available* only on the new-style key and is destructive either way; the primary freeze must not depend on it | derived from A6–A8 | [D] |
| A10 | The actual key type in this deployment, and the Supabase plan, are not knowable without reading `.env` or the console — both prohibited here | — | [P] |

### 2.2 Area B — offline session and recovery surface

| # | Finding | Evidence | Class |
|---|---|---|---|
| B1 | Persistence is a whitelist; `account`, `cookingSessionToken`, `cloudSyncAt`, `cloudStats` and sync-error state are **not** persisted, so they die on reload | `src/lib/store/index.ts:912-925` | [S] |
| B2 | Meals are appended to local `history` and capped at 200 on insert, and again at 200 when merging | `src/lib/store/index.ts:576`, `:382-384` | [S] |
| B3 | Meal identity is `recipeId` + local calendar day (`mealKey`) | `src/lib/store/index.ts:1071-1073` | [S] |
| B4 | The local day uses `getFullYear/getMonth/getDate`, i.e. device-local time, not UTC | `src/lib/datetime.ts:21-26` | [S] |
| B5 | Offline logging writes only to local history; nothing is queued for replay and no queue exists | `src/lib/store/index.ts:562-625` | [S] |
| B6 | Sync eligibility is the **OR** of two key sets (`!remoteKeys.has(key) \|\| !remoteLegacyKeys.has(key)`), so an entry is retried until both record it; the insert itself is a plain insert with no `on conflict` | `src/lib/store/index.ts:352-359`, `src/lib/auth/supabase-data.ts:154-178` | [S] |
| B7 | Savings survive locally as `deliveryCompareCost`, and are re-derived on merge as `cost + savings` | `src/lib/store/index.ts:365-368` | [S] |
| B8 | Sign-out rewrites the owner to `anon:<previous id>`, which is what lets the same user re-claim their guest-era data later | `src/lib/store/index.ts:883-907` | [S] |
| B9 | The service worker has no fetch handler and no precache, so it cannot serve a stale shell across a cutover | `public/sw.js` | [S] |
| B10 | Streaks are computed from rows by a view, so they are reconstructible from data alone (no independent state) | `supabase/migrations/0007_cooking_stats_dedupe.sql:44-105` | [S] |

### 2.3 Area C — identity

| # | Finding | Evidence | Class |
|---|---|---|---|
| C1 | `profiles.id` is the auth user id, 1:1, cascading — identity is the primary key, not a column | `supabase/migrations/0001_ruchi_init.sql:21-22` | [S] |
| C2 | A trigger on `auth.users` creates the profile at signup, so profile existence is currently guaranteed by the auth schema itself | `0001_ruchi_init.sql:176-190` | [S] |
| C3 | Neon has no `auth.users`, so every FK and that trigger must be repointed at a `public.users` table — this is a schema-shape change, not a data-only import | derived from C1–C2 | [S] |
| C4 | Local ownership is compared as a string against the account id or `anon:<id>` (the `ownsLocal` gate), and a mismatch triggers a neutralising reset of local user data | `src/lib/store/index.ts:399-441` (gate `:403`, neutralise `:410`) | [S] |
| C5 | Guest data adoption is deliberate and scoped: same-device anonymous data is attached to the account whose id matches `anon:<id>` | `src/lib/store/index.ts:403` | [S] |
| C6 | Clerk subjects are strings; a Supabase UUID cannot be recovered from a Clerk subject, so the mapping must be stored | derived | [D] |

### 2.4 Area D — transactions and idempotency

| # | Finding | Evidence | Class |
|---|---|---|---|
| D1 | The Neon HTTP driver executes one query per call; multi-statement atomicity requires `sql.transaction([...])`, which is **non-interactive** (no read-then-branch inside) | Neon serverless-driver docs | [D] |
| D2 | Interactive transactions need the WebSocket `Pool`/`Client`, a different driver, connection and cold-start profile | Neon docs | [D] |
| D3 | Ledger correctness depends on insert-first then settle, because a unique violation on `(user_id, dedup_key)` is the "already sent" signal | `src/lib/notifications/ledger.ts:133-208`, `0006_notification_ledger.sql:74-76` | [S] |
| D4 | `completed_meals` has **no** unique constraint, so identical rows are legal and replay cannot rely on the database | `0001_ruchi_init.sql:38-54` | [S] |
| D5 | `cooking_completions` has `unique(session_id)`, so session logging is naturally idempotent | `0003_cooking_stats.sql:51` | [S] |
| D6 | `upsertProfile` sets `updated_at` client-side rather than relying on the server | `src/lib/auth/supabase-data.ts:89-113` | [S] |
| D7 | Deletion removes the auth user only and relies on FK cascade for all seven dependent tables | `src/app/api/account/delete/route.ts:50-85` | [S] |
| D8 | Push delivery happens between claim and settle, i.e. across an external side effect that no database transaction can encompass | `src/lib/notifications/ledger.ts:133-208` | [S] |

### 2.5 Area E — migration ordering

| # | Finding | Evidence | Class |
|---|---|---|---|
| E1 | Production schema state is `0001`–`0007` per the repository; whether `0007` is applied in production is unknown | `supabase/migrations/` listing | [S] for the files, [P] for production state |
| E2 | `cooking_stats` was replaced in `0007` and re-asserted as `security_invoker`; importing under the `0003` definition would overcount duplicate legacy rows | `0007_cooking_stats_dedupe.sql:44-105` | [S] |
| E3 | Seven tables carry `on delete cascade` to the auth user, so import order must be parent-first or FK validation fails | `0001`–`0006` | [S] |
| E4 | `notification_prefs` stores JSONB (`channels`, `web_push_subscription`, `quiet_hours`, `max_per_week`, `attention_state`) validated by CHECKs and by a trigger, so import must preserve blob shape exactly | `0004_notification_prefs.sql:20-69`, `:98-136` | [S] |
| E5 | `cooking_streaks` is **not** read by the UI (the fetch helper is unused); the view is the source of truth | `src/lib/auth/supabase-data.ts:615` | [S] |

### 2.6 Area F — Cloudflare

| # | Finding | Evidence | Class |
|---|---|---|---|
| F1 | The adapter needs Next ≥ 15.5.27; this repo resolves 15.5.28 | OpenNext changelog #1411, `package.json` | [D] + [S] |
| F2 | The generated worker exports `fetch` only; `triggers.crons` without a `scheduled()` handler silently discards events | OpenNext *Custom Worker* doc | [D] |
| F3 | `vercel.json` schedules `/api/notifications/run` at `30 12 * * *`; Vercel crons are a platform feature with no representation in the Next build output | `vercel.json` | [S] + [D] |
| F4 | Workers CPU/bundle ceilings are an order of magnitude below the Vercel `maxDuration` values used today (`30`/`60` s) | Cloudflare limits docs vs `route.ts` exports | [D] + [S] |
| F5 | `web-push` needs Node `crypto`/`https`/`url` plus `https-proxy-agent` | `node_modules/web-push/src/*.js`, `package.json` deps | [SK] |
| F6 | `@google/genai` ships a separate browser/web build that uses `fetch` only, which is the compatibility escape hatch if the Node build misbehaves on workerd | `node_modules/@google/genai/package.json` `exports` | [SK] |
| F7 | A relative Clerk proxy path is a known Worker SSR crash; an absolute URL avoids it | clerk/javascript #8304 | [D] |
| F8 | `clerkMiddleware()` detection has a reported failure under direct `wrangler deploy` | opennextjs-cloudflare #524 | [D] |

### 2.7 Area G — offline/rollback interplay

| # | Finding | Evidence | Class |
|---|---|---|---|
| G1 | Nothing in the client distinguishes "my write reached Supabase" from "my write is local only" after a reload, because sync bookkeeping is not persisted | `src/lib/store/index.ts:912-925` | [S] |
| G2 | The 200-entry cap can silently drop unsynced meals on a long offline stretch; the cap is applied on insert, before any sync attempt | `src/lib/store/index.ts:576` | [S] |
| G3 | Guest-era data is not orphaned by a cutover: it lives under `anon:<uuid>` and is adopted on a matching claim | `src/lib/store/index.ts:352-355`, `:883-907` | [S] |
| G4 | The kitchen/inventory is local-only; no code path restores it from the server mirror, so clearing storage loses it permanently | absence of a fetch helper in `src/lib/auth/supabase-data.ts`; `pushKitchenMirror` is write-only | [S] |

---

## 3. Write-freeze recommendation

### 3.1 What must be true

At the moment of switch, three independent statements must hold simultaneously:

- **P1** — no write reaches the Supabase database from any client that is still running old code;
- **P2** — reads and Supabase Auth remain available long enough to export, verify and (if needed) roll back;
- **P3** — the freeze is reversible by a single operator action, because rollback depends on it.

No single mechanism satisfies all three. The recommendation is a **layered** freeze, and the
layering is the point.

### 3.2 Mechanism comparison

| # | Mechanism | Stops stale-client writes | Stops reads | Stops Auth | Reversible | Evidence | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | App-level 503 on our write routes | **No** — the browser client writes to Supabase directly | No | No | Yes | `src/lib/store/index.ts:356-359`, `supabase-data.ts:154-304` [S] | Necessary but insufficient; gives false assurance alone |
| 2 | Delete new-style publishable key | Yes | Yes | **Yes** | **No** — cannot be restored for shipped clients | Supabase docs [D] | Irreversible fallback only |
| 3 | Rotate legacy anon JWT | Not independently possible | — | — | No | Supabase docs [D] | Unavailable on legacy keys |
| 4 | Rotate the JWT signing secret | Yes | Yes | **Yes** — signs every user out | No | Supabase docs [D] | Rejected: destroys rollback and all sessions |
| 5 | **Revoke DML from `anon`, `authenticated`** | **Yes** | **No** | **No** | **Yes** — `grant` restores | Postgres privilege semantics + A4 [S]/[D] | **Primary mechanism** |
| 6 | As 5, plus `alter default privileges` | Yes, incl. future tables | No | No | Yes | Postgres docs [D] | Do this; otherwise a later table re-opens the door |
| 7 | Pause the project | Yes | **Yes** | Yes | Yes, but async and slow | Supabase docs [D] | Rejected: blocks export and verification |
| 8 | Tighten RLS to deny writes | Yes, for `anon`/`authenticated` | No | No | Yes | Postgres/PostgREST [D] | Equivalent to 5 with more surface to get wrong |
| 9 | CORS / allowed-origin restriction | **No** — not a write control; non-browser clients ignore it | No | No | Yes | — | Rejected |
| 10 | Network/IP allowlist | Yes | Yes | Yes | Yes, paid add-on | — | Rejected: same problem as 7, plus cost |
| 11 | DNS/maintenance page | No — clients talk to `*.supabase.co` directly | — | — | — | A5 [S] | Rejected: cannot intercept a third-party hostname |
| 12 | Disable our cron + revoke `service_role` writes | Closes the last writer | No | No | Yes | `notifications/run/route.ts:37-45` [S] | **Required addition** — see §3.5 |

Only row 5 (plus 6 and 12) satisfies P1, P2 and P3 at once. Rows 2 and 4 satisfy P1 by destroying
P2 and P3.

### 3.3 Recommended freeze procedure

Ordered, each step with its own verification. Steps 1–2 are preparation and can be done days ahead.

1. **Pre-stage the grant statements** (not executed until T−0):
   `revoke insert, update, delete on all tables in schema public from anon, authenticated;`
   plus `alter default privileges in schema public revoke insert, update, delete on tables from anon, authenticated;`
2. **Pre-stage the reverse** for rollback:
   `grant select, insert, update, delete on all tables in schema public to anon, authenticated;`
   (matching the pre-freeze grant state captured in step 4).
3. **Record the baseline** — per-table cumulative write counters and exact row counts (§3.4). This
   is the only way "writes stopped" can be proved rather than asserted.
4. **Capture current grants** so the reverse is exact, not approximate:
   `select table_name, grantee, privilege_type from information_schema.role_table_grants where table_schema='public' order by 1,2,3;`
5. **T−0: deploy the new build first, revoke second.** If the revoke lands before the new build is
   serving, there is a window where the old app is the only app and it cannot write — which is the
   intended state, but it must be *chosen*, not accidental. Recommended: switch serving, then
   revoke immediately, then verify.
6. **Disable the Vercel cron** at the same moment (§3.5), or revoke `service_role` DML too.
7. **Verify P1** with the delta check in §3.4 over at least 10 minutes, ideally 30.
8. **Do not delete the key.** Keep it as an untouched emergency lever, and note that pulling it also
   kills Auth — so it is a lever for *stopping the world*, not for a clean freeze.

### 3.4 How to prove writes stopped (read-only)

Sample twice, ≥10 minutes apart, and require an all-zero delta:

```sql
select relname, n_tup_ins, n_tup_upd, n_tup_del
from pg_stat_user_tables
where schemaname = 'public'
order by relname;
```

Then the exact, non-approximate check (counters are cumulative and reset on stats reset, so use both):

```sql
select 'profiles' t, count(*), max(created_at) from public.profiles
union all select 'completed_meals', count(*), max(created_at) from public.completed_meals
union all select 'beta_feedback', count(*), max(created_at) from public.beta_feedback
union all select 'cooking_completions', count(*), max(created_at) from public.cooking_completions
union all select 'notification_ledger', count(*), max(created_at) from public.notification_ledger
order by 1;
```

Caveat that must be stated in the runbook: row counts do not reveal **updates** to
`notification_prefs`, `notification_send_log` or `cooking_streaks` (no `created_at`, or updated in
place) — those are covered only by the counter delta. Both checks are needed; either alone is
incomplete.

### 3.5 The writer the plan forgot

`src/app/api/notifications/run/route.ts:37-45` authenticates with `CRON_SECRET` and writes
`notification_ledger`, `notification_send_log` and `notification_prefs` as `service_role`, which
retains its own grants under row 5 of §3.2 [S]. Consequences:

- revoking from `anon`/`authenticated` alone leaves one live writer, so the §3.4 delta will never be
  all-zero and the verification will look like a failure;
- the honest options are (a) disable the Vercel cron at T−0, or (b) additionally revoke DML from
  `service_role`, which also breaks the export helper if it uses service role — so (a) is preferred;
- this interacts with Cloudflare: there is no automatic cron translation (§9.9), so after cutover the
  job needs a custom Worker entrypoint or an external scheduler regardless.

### 3.6 What remains unverified in this area

- **[P]** Which credential type is live, and whether the project is Free or paid. Determines whether
  the irreversible fallback even exists.
- **[P]** Whether `anon`/`authenticated` currently hold write grants on every table (they must, since
  the client writes, but the *exact* grant set must be captured before revoking).
- **[ST]** That revocation produces the expected client error surface (a 401/403 rather than a hang)
  in the deployed app.
- **[U]** Supabase Auth's own DB role is unaffected by these grants. Documented behaviour, but not
  tested here.

---

## 4. Offline recovery matrix

### 4.1 Persisted vs lost, at the field level

| Field | Persisted | Survives reload | Survives storage clear | Reconstructible from server |
|---|---|---|---|---|
| `history` (meals) | Yes, capped 200 | Yes | No | Only rows already synced |
| `inventory` (kitchen) | Yes | Yes | **No** | **No** — mirror is write-only [G4] |
| `prefs`, `notificationChannels`, `notificationTypePrefs` | Yes | Yes | No | Yes, from `profiles`/`notification_prefs` |
| `pausedCooking` | Yes | Yes | No | Partly — `paused_session` is mirrored to prefs |
| `lastCookedAt`, `nudges`, `lastNudges` | Yes | Yes | No | Partly, derived from rows |
| `localOwner` | Yes | Yes | No | **No** — re-derived on sign-in, which is the intended path |
| `account` | No | Re-derived from the Supabase session | No | Yes, via re-auth (but the provider changes at cutover) |
| `cookingSessionToken` | **No** | **No** | No | **No** |
| `cloudSyncAt`, `cloudStats`, `syncError` | **No** | **No** | No | No — but all are derived |

### 4.2 Idempotency of the offline→online path

| Question | Answer | Evidence |
|---|---|---|
| Is the same offline meal ever uploaded twice from one device? | No — eligibility is gated on the OR of both key sets, so an entry is retried only until both record it | `index.ts:352-359` [S] |
| Can two devices upload the same logical meal? | Yes — no unique constraint exists, and both devices may hold a local copy | `0001:38-54` [S] |
| Does a repeated sync create duplicates? | Not from a healthy client; the guard is client-side state, not a database constraint | `index.ts:352-359` [S] |
| Is the upload idempotent if the response is lost? | **No** — a plain insert with no conflict target, so a retried request duplicates | `supabase-data.ts:154-178` [S] |
| Does the read path hide duplicates? | Yes — the view dedupes legacy rows by newest-wins per dish-day | `0007:49-70` [S] |
| Are savings preserved through the round trip? | Yes, `deliveryCompareCost` is stored locally and re-derived on merge | `index.ts:365-368` [S] |
| Is the local day stable across timezones? | No — it is device-local, so a device that travels can log the same real-world meal under two days | `datetime.ts:21-26` [S] |
| What is lost beyond 200 entries? | Entries drop off the local array at insert time, before any sync attempt | `index.ts:576` [S] |

### 4.3 Scenario matrix

| # | Scenario | Data at risk | Recoverable? | Required behaviour | Status |
|---|---|---|---|---|---|
| 1 | Offline meal logged, cutover happens, user reloads | The meal, locally | Yes — it is in `history` and uploads on next sync | New build must keep the same `mealKey` and upload path | READY FOR IMPLEMENTATION |
| 2 | Offline meal logged, >200 entries accumulate | Oldest unsynced meals | **No** after eviction | Warn or raise the cap before the cutover window | REQUIRES DECISION (§11) |
| 3 | Meal logged in a stale tab that keeps running across the switch | The write, if it lands on Supabase | Yes locally; the Supabase row becomes post-freeze delta | Freeze must stop the write; local copy re-uploads | READY WITH CONDITIONS |
| 4 | User clears browser storage before syncing | Everything local, including kitchen | **No** | Nothing to implement; must be stated in the cutover notice | Requires acceptance |
| 5 | Guest logs meals, then signs in for the first time | Guest history | Yes — adopted via `anon:<id>` match | Claim must produce the id the client compares against | READY WITH CONDITIONS (§6) |
| 6 | Guest logs meals on device A, signs in on device B | A's guest meals | **No** — no cross-device local transfer exists | Accept and document | Requires acceptance |
| 7 | User signs out mid-window, then back in | Local data | Yes — sign-out rewrites owner to `anon:<id>`, re-sign-in matches | Identity rule must be preserved exactly | READY FOR IMPLEMENTATION |
| 8 | Two accounts on one device | Second account's local view | First account's local data is neutralised by design | Conflict must be surfaced, not silent where avoidable | READY WITH CONDITIONS |
| 9 | Paused cooking session across the switch | Step position | Partly — `paused_session` is mirrored server-side | New build must read it from Neon, not Supabase | READY WITH CONDITIONS |
| 10 | Kitchen/inventory after storage clear | The entire kitchen | **No** | Consider mirroring inventory server-side (scope decision) | BLOCKED (scope) |

### 4.4 Minimum safe cutover conditions for the offline path

All four must hold before the switch is authorised:

1. `mealKey` derivation and the local-day function are unchanged by the new build (same file, same
   semantics) — otherwise previously-synced meals re-upload under new keys.
2. The 200-entry cap is either raised for the window or the cutover is announced with a "sync before
   Friday" instruction; the cap is the only silent data-loss mechanism in the client.
3. `localOwner` semantics are byte-identical (`<uuid>` or `anon:<uuid>`), because both the claim and
   the neutralise branch key off the string form.
4. The new login path, after a failed or refused claim, still lands the user in a state where their
   *local* history is theirs — i.e. a new account must adopt `anon:<newId>` data, not orphan it.

---

## 5. Rollback decision tree

### 5.1 Boundaries

| Stage | Definition | Rollback available | Cost |
|---|---|---|---|
| **S1** | Preparation only: Neon schema, Clerk config, code behind flags | Trivially — discard the branch/project | ~0 |
| **S2** | Switched, writes still frozen (no Neon write has been accepted) | Yes — redeploy previous build, re-grant, reopen | ~15 min, no data loss |
| **S3** | Neon has accepted its first user write | **No clean reverse** — forward-fix, or reverse replay under §5.3 constraints | Hours; unrecoverable categories |
| **S4** | >24 h after first Neon write | Forward only | — |

The go/no-go decision therefore happens at the **S2→S3** edge, and it is a one-way door. This is why
the freeze verification in §3.4 must be conclusive *before* the first write is enabled.

### 5.2 Per-table replay properties (all eight tables + the view)

| Table | PK | Unique constraints | Ownership column | Safe replay after rollback | Duplicate risk | Conflict rule | Unreconstructable content |
|---|---|---|---|---|---|---|---|
| `profiles` | `id` (= user id) | PK only | `id` | Yes, upsert by `id` | None | Keep newest `updated_at` | — |
| `completed_meals` | `id` uuid random | **None** | `user_id` | Only with content matching or id preservation | **High** | Prefer preserving `id` on import, then `on conflict (id) do nothing`; add a content anti-join for dual-write rows | Nothing — all columns are client-supplied |
| `cooking_streaks` | `user_id` | PK only | `user_id` | Yes, upsert | None | Recompute from rows rather than trust the row | — (derived) |
| `beta_feedback` | `id` uuid random | PK only | `user_id` | Yes by `id` | Low | `on conflict (id) do nothing` | — |
| `cooking_completions` | `id` | `unique(session_id)` | `user_id` | Yes — `session_id` is the natural key | None | `on conflict (session_id) do nothing` | Session provenance if the token was never persisted [B1] |
| `notification_prefs` | `user_id` | PK only; JSONB CHECKs | `user_id` | Yes, upsert whole row | None | Last-write-wins, but **merge JSONB keys** rather than replace, or an opt-out can be undone | Opt-out timestamps — no tombstone exists |
| `notification_send_log` | `user_id` | PK only | `user_id` | Partly — aggregate, not rows | Low | Keep the higher counters | Per-send history |
| `notification_ledger` | `id` | partial `unique(user_id, dedup_key)` | `user_id` | Yes by `id`, and by `dedup_key` | Low | `on conflict (id) do nothing`; dedup key protects re-sends | `suppressed` rows have NULL dedup key → cannot be deduped on replay |
| `cooking_stats` (view) | — | — | — | No data; must be re-created | — | Install the `0007` definition, not `0003` | — |

**Import refinement adopted in this phase.** Phase 2.1's rule was an exact-row anti-join. That is
still required for the dual-write case, but it is now the *second* line of defence: preserving source
`id` values on import makes `on conflict (id) do nothing` sufficient for the common case, and the
content anti-join covers "same dish, same local day, different id". Both are needed because the
client can legitimately write to both systems during the freeze window if a stale tab survives.

### 5.3 Rollback decision tree

```
Switch executed?
├── No  ──────────────────────────────► S1: abort freely. Discard Neon branch, keep Supabase.
└── Yes
    ├── Any write accepted by Neon yet?
    │   ├── No (freeze holding, verified §3.4)
    │   │   └── ► S2 ROLLBACK: redeploy previous build
    │   │       1. re-grant DML to anon/authenticated
    │   │       2. re-enable the Vercel cron
    │   │       3. redeploy previous build (CSP still points at Supabase)
    │   │       4. verify a write succeeds end-to-end
    │   │       Cost ≈ 15 min. No replay needed. Supabase authoritative again.
    │   └── Yes
    │       ├── Is the failure user-visible and blocking?
    │       │   ├── Yes → FORWARD FIX. Do not attempt reverse replay under pressure.
    │       │   └── No  → Continue forward; log the defect.
    │       └── Is a reverse replay being considered?
    │           ├── Second freeze executed AND
    │           ├── every §5.2 row replayable AND
    │           ├── no post-cutover sign-ups, opt-outs, or send-log rows exist
    │           └── ── all true ──► Reverse replay permitted (still not recommended)
    │               └── any false ──► REVERSE REPLAY BLOCKED. Keep forward.
```

### 5.4 Why S3 reverse replay is blocked in practice

Four categories are unrecoverable by construction, not by lack of effort:

1. **Sign-ups after cutover.** A Clerk account has no Supabase identity. Reversing means the user
   loses the account they just created, or keeps an account Supabase does not know.
2. **Notification opt-outs after cutover.** `notification_prefs` has no tombstone; a reversed write
   would silently re-enable notifications the user turned off.
3. **Notification sends after cutover.** Reversing replays `dedup_key`s against Supabase, so the next
   Supabase cron run believes it already sent — or re-sends, depending on direction. Both are wrong.
4. **Cooking completions.** `session_id` uniqueness protects against duplicates but the session token
   is not persisted client-side [B1], so a client cannot re-assert which session a row came from
   after a downgrade.

### 5.5 Accepted rollback policy

**Forward-only after the first Neon write.** Stated as a policy, not a limitation, because it is the
only policy consistent with the data model. The corollary is that the S2 verification is the real
release gate: the freeze proof and the smoke test must both pass *before* write traffic is enabled.

### 5.6 Retention: the 30-day assumption was wrong

The plan assumed a live, readable Supabase project for 30 days post-cutover. Two documented platform
facts contradict that:

- **Free-plan projects pause after ~7 days of low activity**; a project serving only occasional
  read-only verification is exactly that profile. Paused projects keep data and can be restored for
  up to a year, but restoration is a manual console action, not a guarantee of instant availability.
- **Free includes no automatic backups and no PITR.** If the project is deleted (or paused past the
  window), there is no platform-side recovery.

Consequences for the runbook:

1. The retention artifact is an **off-platform archive**: cold `pg_dump` of `public` plus per-table
   CSV, stored in R2 or equivalent, with a **restore test** into a throwaway database before the
   archive is declared valid.
2. Do **not** archive credentials. `auth.users` should contribute only `id`, `email`,
   `email_confirmed_at`, `created_at` for identity mapping — never password hashes or refresh tokens.
   Clerk re-authenticates; old hashes are pure liability.
3. If an always-available Supabase copy is genuinely wanted for 30 days, that is a **paid-plan**
   decision (~$25/mo) and must be approved as cost, not assumed as free.
4. `NEON_DATA_MIGRATION_PLAN.md` §H.4 and §J.4 were corrected accordingly in this phase.

---

## 6. Clerk identity safety rules

### 6.1 The invariant

> A Neon `users.id` UUID is the identity. A Clerk subject is an *external reference to* that identity.
> The mapping `(clerk_subject → users.id)` is written once, in one place, and never rewritten.

Everything below follows from that. `profiles.id`, all eight `user_id` FK columns, and the client's
`localOwner` string all continue to hold the **same UUID** the user has today, so no row is orphaned
and no local data is invalidated by the provider change.

### 6.2 When a subject may bind to an existing UUID

All five conditions must hold. Any failure → new UUID.

| # | Condition | Why | Enforced where |
|---|---|---|---|
| R1 | The Clerk subject is not already mapped | One subject, one identity | `unique(subject)` on the mapping table |
| R2 | The email matches an existing user **case-insensitively** after normalisation | Emails are the only link between providers | Server-side `lower(email)` lookup |
| R3 | The email is **verified by Clerk** (`email_verified === true`) | Otherwise anyone can claim any account by typing an address | Server, before lookup |
| R4 | The existing row is **unclaimed** (`subject is null`) | Prevents a second subject stealing a claimed identity | Server, inside the transaction |
| R5 | The match is unique — exactly one unclaimed row | Ambiguity must never be resolved by guessing | Server; ambiguous → conflict, not bind |

### 6.3 Local data rules (already implemented; must not regress)

| Local state | Account signing in | Correct behaviour | Evidence |
|---|---|---|---|
| `localOwner === <uuid>` | Same uuid | Keep local data, attach to server | `index.ts:403` [S] |
| `localOwner === 'anon:<uuid>'` | That uuid | Adopt: this is the same person's guest era | `index.ts:403` [S] |
| `localOwner` = a different uuid | Different user | Neutralise local user data (deliberate, not a bug) | `index.ts:410-441` [S] |
| `localOwner` empty | First login | Keep; then stamp the new owner | `index.ts:403` [S] |

### 6.4 Scenario matrix

| # | Scenario | Binding outcome | Local data | Must not happen |
|---|---|---|---|---|
| 1 | Existing Supabase user, same verified email | Bind to existing UUID | Kept | — |
| 2 | Existing user, email **unverified** in Clerk | **New UUID**, flag for review | Guest data adopted; server data not visible | Binding on unverified email |
| 3 | Existing user, signs in with a *different* email | New UUID | Neutralised | Silent merge of two people |
| 4 | Brand-new user, no prior data | New UUID + profile | Kept | — |
| 5 | Brand-new user with guest data on the same device | New UUID matching `anon:<id>` path | Adopted | Orphaning guest history |
| 6 | Existing user, second device | Same UUID (R1) | New device's local data adopted by uuid | Creating a second identity |
| 7 | Two emails both matching one Supabase user | **Conflict** — no bind, manual review | Preserved | Choosing one arbitrarily |
| 8 | User deleted in Supabase previously | New UUID | Nothing to recover | Resurrecting a deleted identity |
| 9 | Sign-out then a *different* user signs in | Correct per-user isolation | Previous user's local data neutralised | Cross-account leakage |
| 10 | Clerk subject already mapped, but to a different row (data corruption) | Hard error, no write | Untouched | Overwriting the mapping |

### 6.5 Rules that must be implemented server-side in Stage 1

- **R6** — the mapping write and the `profiles` row creation happen in **one transaction**; a user
  never exists with a subject and no profile (today the `auth.users` trigger guarantees this [C2]).
- **R7** — a refused claim returns a distinguishable outcome (`created`, `claimed`, `conflict`), not a
  generic success, so the UI can tell the user their old data is not visible and why.
- **R8** — never merge two identities automatically, under any condition, including "same email,
  both unverified". The only merge path is an explicit admin action with a written audit record.
- **R9** — the mapping table is append-once: no `update` of `subject`, ever; a re-bind requires
  deleting the row, which is itself an audited action.
- **R10** — email is stored normalised (lowercase, trimmed) and the lookup is on the normalised value;
  display retains the original.

---

## 7. Neon transaction contracts

### 7.1 Driver constraints that shape every contract

| Constraint | Consequence | Evidence |
|---|---|---|
| HTTP driver: one query per call | Multi-statement logic must live inside a SQL function, or use `sql.transaction([...])` | [D] |
| `sql.transaction([...])` is **non-interactive** | No "read, decide, then write" inside one HTTP transaction | [D] |
| Interactive transactions need the WebSocket pool | A different driver, connection strategy and cold-start profile in Workers | [D] |
| Therefore: **business logic belongs in SQL functions** | Each contract below is one function call = one implicit transaction | derived |

This inverts the usual design: instead of orchestrating statements from the Worker, the Worker calls
one function per user intent. It also removes read-then-write races without interactive transactions.

### 7.2 Contracts

| # | Function | Inputs | Identity source | Ownership check | Returns | Idempotency | Transaction |
|---|---|---|---|---|---|---|---|
| T1 | `resolve_user(subject, email, verified)` | Clerk subject, normalised email, verified flag | Server-side session only — never the request body | n/a (this *establishes* identity) | `(user_id, outcome)` where outcome ∈ `claimed`/`created`/`conflict` | Re-call with the same subject returns the same id | Single function: lookup → conditional bind → create user + profile |
| T2 | `sync_completed_meals(user_id, entries jsonb)` | Array of meal entries | Caller's resolved id | Rows forced to `user_id`; client-supplied ids ignored | inserted count | Content match on `(user_id, recipe_id, local_date)` before insert | Single function; set-based insert + one streak recompute |
| T3 | `record_cooking_completion(user_id, session_token, recipe, metrics)` | Session token + metrics | Caller's resolved id | `session_id` must embed the same user | `(status, savings)` | `unique(session_id)` — duplicate returns existing outcome | Single function |
| T4 | `save_profile(user_id, patch)` | Patch fields | Caller's resolved id | Upsert keyed on the session's id | row | Upsert; `updated_at` set **server-side** (current code sets it client-side [D6]) | Single statement |
| T5 | `claim_notification(user_id, dedup_key, payload)` | Dedup key + payload | Cron's service identity, user id from the batch query | Ledger row bound to that user | `(claimed boolean, ledger_id)` | Partial unique `(user_id, dedup_key)` | Insert-first; unique violation = already sent |
| T6 | `settle_notification(ledger_id, status, reason)` | Outcome | Cron | Ledger row must belong to the attempted user | void | Update by id; re-settle is a no-op | Single statement, **outside** T5 by necessity |
| T7 | `delete_user(user_id)` | id | Caller's resolved id (or admin) | Must equal session user | void | Deleting twice is a no-op | Single function; cascade covers children |

### 7.3 The one contract that cannot be atomic

T5/T6 straddle an external push. Claim → **push** → settle. If the process dies between push and
settle, the ledger holds a `sent`-shaped row with no delivery confirmation. Current code accepts this
(the unique key prevents a second send, which is the safer failure) [D3, D8]. On Neon, keep exactly
that ordering: **insert first, deliver second, settle third**. Do not "improve" this into
claim-after-delivery; that re-opens double sends.

If a `pending` status is ever wanted, it is a schema change (`status` CHECK plus a reaper), and it is
**out of scope** for this migration.

### 7.4 Deletion contract (T7) and its provider boundary

Current behaviour deletes the auth user and lets cascade remove seven tables [D7]. In the new system
the cascade covers Neon, but Clerk is a separate deletion. The contract is:

1. delete the Neon row (cascade) — authoritative, immediate, verifiable;
2. delete the Clerk user — best-effort, retried, logged;
3. if step 2 fails, the account is unusable (no identity) but the Clerk artifact remains — an
   auditable state, and the correct failure direction.

Never reverse the order: deleting the Clerk user first destroys the only proof of who the Neon rows
belonged to, and leaves orphaned data with no subject to justify deleting it later.

---

## 8. Migration dependency order

### 8.1 Order

| Step | Action | Depends on | Stop condition |
|---|---|---|---|
| 1 | Neon project, role, database, region; connection strings in the secret store | — | Region differs from expectation without approval |
| 2 | Schema DDL: `users`, `user_identities` (subject map), then the seven existing tables with FKs to `users` | 1 | Any FK to a non-existent table; any missing cascade |
| 3 | Functions and view: `cooking_stats` from **`0007`**, trigger equivalents, RPCs T1–T7 | 2 | View missing `security_invoker`; function signature mismatch |
| 4 | Import `users` (Supabase `auth.users` → ids + emails only) | 2 | Count mismatch; duplicate normalised emails |
| 5 | Import `profiles` | 4 | Orphans (profile with no user) |
| 6 | Import `notification_prefs`, `cooking_streaks`, `notification_send_log` (1:1 tables) | 4 | JSONB shape rejected by a CHECK/trigger |
| 7 | Import `completed_meals`, `cooking_completions`, `notification_ledger`, `beta_feedback` (many:1) | 4 | Row count mismatch; `session_id` collisions |
| 8 | Reconcile: counts, per-user aggregate checks, view output equality | 5–7 | Any unexplained delta |
| 9 | Clerk app: production instance, allowed origins, proxy decision (§9.6) | 1 | Proxy cannot be made absolute |
| 10 | Server-side data layer switch behind a flag; old path still compiled | 3, 8 | Any route without a corresponding contract |
| 11 | Cloudflare compatibility spike (§9) | — independent | `web-push` or bundle size fails |
| 12 | Cutover: switch, freeze, verify, enable writes | 8, 9, 10, 11 | §3.4 delta not zero |

Steps 1–3, 9 and 11 are mutually independent and can run in parallel. Steps 4–8 are strictly
sequential. Step 10 depends on 3 and 8 but not on 9 or 11. **Step 11 should move earlier** — it is
the only step whose failure can force a design change, and it needs no imported data (§8.3).

### 8.2 The `0007` decision, stated explicitly

`cooking_stats` exists in two definitions. Production may be on `0003` (no dedupe, no session union)
or `0007` (dedupe + session union) [E1, E2]. The import must install **`0007`**, because:

- it is the definition the current repository ships, so the app's expected numbers are `0007` numbers;
- it reads both tables, so imported `completed_meals` and `cooking_completions` are both counted;
- the `0003` definition would ignore `cooking_completions` entirely.

Consequence to accept knowingly: if production is on `0003` *and* contains duplicate legacy rows, the
new view reports **fewer** meals than users see today. That delta is a correction, not a regression,
but it must be quantified before cutover (count duplicate `(user_id, recipe_id, local_date)`
groups) and communicated, or it will be reported as data loss.

### 8.3 Verification queries (read-only, for the cutover runbook)

- per-table row counts, source vs target;
- per-user `completed_meals` count equality for the top 20 users by volume;
- duplicate-group count in `completed_meals` (explains any view delta);
- orphan checks on all seven FK columns;
- `select count(*) from public.cooking_stats` source vs target, plus sum of `meals_cooked` and
  `total_saved` — the single most useful equality check, because it exercises the view, the dedupe
  and the union in one number.

### 8.4 Ordering hazards

1. **FK target.** Every child table points at the auth user today [E3]. If `users` is imported after
   children, every insert fails — the order in §8.1 is not a preference.
2. **Trigger loss.** `on_auth_user_created` [C2] disappears with `auth.users`; if T1 does not create
   the profile in the same transaction, the first sign-in after cutover produces a user with no
   profile and the client's profile fetch fails.
3. **JSONB validation.** `notification_prefs` CHECKs and the channel/type triggers [E4] will reject
   an import that reorders or stringifies JSON. Import must pass through the original JSONB.
4. **`session_id` provenance.** `cooking_completions.session_id` is unique and encodes the session;
   if the import rewrites it, T3's duplicate detection breaks for pre-cutover sessions.
5. **Sequence/identity.** All PKs are UUID defaults except the 1:1 tables keyed by `user_id`; there is
   no sequence to reseed, but the UUID default must exist in Neon (`gen_random_uuid()`), otherwise
   post-cutover inserts fail at the first write.

---

## 9. Cloudflare compatibility matrix

| # | Item | What actually happens | Class | Verdict |
|---|---|---|---|---|
| 9.1 | Next.js version | Adapter requires ≥ 15.5.27; repo resolves 15.5.28 | [D] + [S] | OK |
| 9.2 | App Router + Route Handlers | Supported; all seven routes are Route Handlers | [D] + [S] | OK |
| 9.3 | Middleware | Supported; ours is a redirect-only matcher excluding `api`, `_next`, `sw.js`, manifest and assets | [D] + [S] | OK — verify `sw.js` is not redirected on the deployed origin |
| 9.4 | `runtime = "nodejs"` | Adapter supports Node runtime only; any `edge` route must be removed | [D] | OK (no edge routes found) |
| 9.5 | `maxDuration` | Ignored by Workers. Real limits: 10 ms CPU (Free) / 30 s default (Paid); 3 MiB (Free) / 10 MiB (Paid) bundle | [D] | **REQUIRES STAGING TEST** — cron batch of 200 users will not fit in 10 ms |
| 9.6 | Clerk proxy | Relative `NEXT_PUBLIC_CLERK_PROXY_URL` (`/__clerk`) throws `window is not defined` during SSR on Workers (#8304); middleware detection has a separate reported failure (#524) | [D] | **REQUIRES STAGING TEST** — use an absolute URL, or omit the proxy |
| 9.7 | Neon driver | HTTP driver is Worker-native; no TCP, no pool to leak | [D] | OK |
| 9.8 | `web-push` | Needs `node:crypto`, `node:https`, `node:url`; pulls `https-proxy-agent` (`net`/`tls`) | [SK] | **REQUIRES LOCAL BUILD TEST — highest risk in the phase** |
| 9.9 | Cron | Adapter exports `fetch` only; `triggers.crons` needs a custom entrypoint re-exporting DO classes and a `scheduled()` that calls the route | [D] | REQUIRES IMPLEMENTATION — `vercel.json` has no equivalent |
| 9.10 | `@google/genai` | Node build may pull builtins; a fetch-only web build exists as an escape hatch | [SK] | REQUIRES LOCAL BUILD TEST |
| 9.11 | `public/sw.js` | Served as a static asset, excluded from middleware; no precache, so no stale shell | [S] | OK — verify 200 + `application/javascript` post-deploy |
| 9.12 | Bundle size | Not measured. 10 MiB paid ceiling is the realistic target; 3 MiB free is unlikely | [L] | **REQUIRES LOCAL BUILD TEST** |
| 9.13 | Subrequests | 50 (Free) / 1000 (Paid) per invocation. The cron does ~2–3 queries + 1 push per user at `BATCH_SIZE=200` → ~600–800 | [D] + [S] | REQUIRES STAGING TEST — reduce the batch or self-referencing sub-batches |
| 9.14 | Memory | 128 MB per isolate; the scan route handles an image payload | [D] | REQUIRES STAGING TEST |
| 9.15 | Cache / ISR | Adapter needs R2 (incremental cache) and a DO queue for revalidation; app is otherwise static | [D] | REQUIRES CONFIGURATION |

### 9.1 The three experiments that decide Stage 4

1. **`wrangler dev` with a `web-push` import and one real push.** If `https.request` is unavailable or
   `https-proxy-agent` fails to bundle, the fallback is a WebCrypto VAPID implementation or an
   external sender. This changes the notification design, so it must be answered first.
2. **`opennextjs-cloudflare build` and read the bundle size.** Determines Free vs Paid and whether
   `@google/genai` needs the web build.
3. **Cron via custom entrypoint against a local D1/R2-less stub.** Proves the `scheduled()` → route
   path and the subrequest count before any deployment.

### 9.2 Advisory, not a blocker

Cloudflare's current guidance recommends `vinext` for new Next.js work and treats OpenNext as the path
for existing apps [D]. RUCHI is an existing app, so OpenNext is the correct choice today; the note is a
maintenance-risk observation for the owner, not a reason to change course.

---

## 10. Final readiness scorecard

Statuses are restricted to the mandated five. No numeric scores are used, and no row is marked ready
on the strength of a document alone.

| # | Area | Status | Basis |
|---|---|---|---|
| 1 | Freeze mechanism choice | **READY WITH CONDITIONS** | Revocation procedure designed and reversible (§3.3); conditional on the key type and plan being confirmed, and on the cron being disabled at the same moment |
| 2 | Freeze verification (proving writes stopped) | **REQUIRES PRODUCTION VERIFICATION** | The delta check exists (§3.4) but has never been run against the real database |
| 3 | Offline session continuity | **READY WITH CONDITIONS** | All rules verified in source (§4.1–4.4); conditions are the unchanged `mealKey`/`localOwner` semantics and a decision on the 200-entry cap |
| 4 | Rollback to Supabase (S1/S2) | **READY FOR IMPLEMENTATION** | Reversible by redeploy + re-grant; no replay needed |
| 5 | Rollback after first Neon write (S3/S4) | **BLOCKED** | Four unrecoverable categories by construction (§5.4); policy is forward-only |
| 6 | Retention / archive | **READY WITH CONDITIONS** | Depends on an off-platform archive plus a restore test; the Free-plan assumption was false (§5.6) |
| 7 | Clerk identity safety | **READY WITH CONDITIONS** | Rules R1–R10 are complete and enforceable server-side; conditional on implementing R6–R9 in Stage 1 and testing scenario 2 (unverified email) |
| 8 | Neon transaction contracts | **READY WITH CONDITIONS** | Every contract fits the non-interactive HTTP driver as a SQL function (§7.2); conditional on the ledger's claim/settle remaining non-atomic by design |
| 9 | Migration dependency order | **READY WITH CONDITIONS** | Order and stop conditions defined (§8.1); conditional on resolving the `0003`/`0007` production state and accepting the view delta |
| 10 | Cloudflare compatibility | **BLOCKED** | Three unmeasured runtime facts: `web-push` on workerd, bundle size, CPU ceiling vs cron batch (§9.1) |
| 11 | Cloudflare cron replacement | **REQUIRES STAGING TEST** | Custom entrypoint is documented, not implemented; no Vercel-cron equivalent exists |
| 12 | Clerk on Workers (proxy + middleware) | **REQUIRES STAGING TEST** | Two known failure modes; absolute proxy URL is the mitigation, unproven here |

**Overall: READY WITH CONDITIONS for Stages 1–3; BLOCKED for Stage 4 and the cutover.** The block is
narrow and measurable: three local/staging experiments and one credential confirmation.

---

## 11. Remaining unknowns

| # | Unknown | Why it matters | How to resolve | Who |
|---|---|---|---|---|
| U1 | Which Supabase credential type is live (`sb_publishable_…` vs legacy JWT) | Decides whether the irreversible fallback exists at all | Console → API keys, or the operator reads the env file themselves | Owner |
| U2 | Supabase plan (Free vs paid) | Decides whether 30 days of live retention is even possible | Console billing page | Owner |
| U3 | Whether `0007` is applied in production | Changes the expected `cooking_stats` numbers and the delta to communicate | Read-only query on the view definition | Owner |
| U4 | Exact current grant set for `anon`/`authenticated` | The reverse of the freeze must restore precisely this | `information_schema.role_table_grants` (read-only) | Owner |
| U5 | `web-push` behaviour on workerd | Can force a notification redesign | Local `wrangler dev` spike | Implementation |
| U6 | Bundle size after `opennextjs-cloudflare build` | Decides Free vs Paid | Local build, measure output | Implementation |
| U7 | Clerk proxy: absolute URL vs no proxy | Affects auth routing and the CSP | Staging deploy with both variants | Implementation |
| U8 | Whether `WORKER_SELF_REFERENCE` is available for the cron path | Determines the cron implementation shape | Wrangler config + staging | Implementation |
| U9 | Actual cron subrequest count at `BATCH_SIZE=200` | Exceeds 1000 on Paid if the estimate is low | Staging run with instrumentation | Implementation |
| U10 | Whether any non-repo client writes to Supabase (scripts, other apps) | A freeze that misses a writer cannot be verified | Console API logs over a week | Owner |
| U11 | Whether inventory/kitchen should become server-side | Only silent local-data loss path in the client | Product decision | Owner |
| U12 | Production user count and volume | Sizes the archive and the S2 window | Read-only count | Owner |

---

## 12. Exact Phase 3 approvals required

Each item is a decision, not a task. Nothing below may be inferred from Phase 2.0–2.2.

1. **Approve read-only production inspection** — credential type, plan, `0007` state, grant set, row
   counts (U1–U4, U12). No writes, no exports.
2. **Approve the freeze mechanism** — DML revocation from `anon`/`authenticated`, cron disabled at
   T−0, key deletion reserved as an irreversible last resort (§3).
3. **Approve the forward-only rollback policy** — no reverse replay after the first Neon write (§5.5).
4. **Approve the maintenance window and its duration** — sized from U12, with the S2 decision point
   defined in advance.
5. **Approve the off-platform archive** — location (R2 or equivalent), contents (no credentials), and
   a restore test before the archive counts as valid (§5.6).
6. **Approve the retention decision** — 30 days via archive, or a paid Supabase plan if a live copy is
   required. This is a cost decision.
7. **Approve the Cloudflare compatibility spike before Stage 4** — reordering §9.1's three
   experiments ahead of the notification routes, because their failure changes the design.
8. **Approve the Workers plan tier** — Paid is required for CPU and bundle headroom (§9.5). Cost
   decision, not a technical preference.
9. **Approve Clerk production configuration** — instance, allowed origins, and the proxy decision
   (absolute URL or none) (§9.6).
10. **Approve identity rules R6–R9** — especially R8 (never auto-merge identities) and R3 (never bind
    on an unverified email), with the conflict path surfaced to the user.
11. **Approve the `0007` view as authoritative** and the communication of any resulting stat delta (§8.2).
12. **Approve the data-processor change** — Clerk and Neon as processors, with the DPA/privacy-text
    update that follows.
13. **Approve scope decision on inventory** — remain local-only, or be mirrored (U11).

**Phase 2.2 stops here.** Phase 3 was not started, and no code, schema, credential, environment,
deployment or workflow change was made by this phase.
