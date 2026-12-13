# RUCHI — Target Architecture (Phase 2, Deliverable A)

**Phase status:** planning only. No application code, SQL migration, dependency, environment
variable, workflow or configuration was changed. No service was contacted.

Every claim below is tagged:

- **[C]** Confirmed by source code in this repository.
- **[I]** Inferred from source/config (reasoning stated).
- **[NV]** Not verified — requires a build, a live service, or production access.
- **[AC]** Awaiting credentials.
- **[AA]** Awaiting approval.

Companion document: `audit-work/NEON_DATA_MIGRATION_PLAN.md` (Deliverable B).
Prior evidence: `audit-work/SUPABASE_REPLACEMENT_AUDIT.md` (Phase 1).

---

## A. Existing architecture

### A.1 Runtime shape **[C]**

Next.js 15.5.28 (declared `^15.4.5`, React 19.1, TS 5.8 strict + `noUncheckedIndexedAccess`)
deployed on Vercel. The product is a single-page, client-rendered experience:

- `src/app/page.tsx` returns `null` — the server contributes only the HTML shell.
- `src/app/layout.tsx` renders `next/font` (Inter, Fraunces), metadata, viewport and
  `<SafeArea>`.
- `src/components/SafeArea.tsx` is a **client** component that owns the boot sequence:
  brand intro → splash → auth probe → screen routing. Screens are
  `HomeScreen`, `DiscoverScreen`, `KitchenScreen`, `ProfileScreen`, `MealDetailScreen`,
  `ScanScreen`, plus full-screen `CookingMode`.
- `src/app/privacy` is the only server-rendered content page; `src/middleware.ts` 307s every
  other deep path to `/`, exempting `api`, `_next`, `sw.js`, `manifest.webmanifest`,
  `ruchi-logo*`, `privacy`.

There are **no** Server Components fetching data, **no** Server Actions, **no** ISR, **no**
`next/image`, and **no** dynamic metadata. That is why the hosting risk is low.

### A.2 State and local persistence **[C]**

Zustand 5 with `persist` to `localStorage` under key `ruchi.store.v1`
(`src/lib/store/index.ts:911`, `partialize` at `:912-925`). Persisted fields: `name`,
`inventory`, `prefs`, `history`, `attention`, `pausedCooking`, `notificationChannels`,
`notificationTypePrefs`, `nudges`, `lastNudges`, `lastCookedAt`, `localOwner`.

`localOwner` is the ownership marker used by `handleSignedIn`
(`src/lib/store/index.ts:402-403`): `null` (fresh device), `user.id` (same account),
`anon:<id>` (local data captured after a previous session). This is the guard that stops one
account's local history from being attributed to another — it must survive the migration
verbatim.

`src/lib/content/memory.ts` keeps a second, smaller localStorage record (content rotation);
`src/lib/engine/analytics.ts` keeps a local-only event buffer. Neither touches a server.

**There is no durable write queue, and the session token is memory-only [C].** Verified in
`src/lib/store/index.ts`: `logCookedMeal` (`:562-625`) writes the meal into persisted `history`
and only then attempts the network write; `partialize` (`:912-925`) persists neither
`cookingSessionToken` nor any pending-write list, and
`src/lib/store/__tests__/session-token-persistence.test.ts:1-8` asserts exactly that
(a reload loses the token, so a re-completion after refresh mints a second session).

The practical consequence: an offline cook survives a reload **as history**, not as a queued
request. It reaches the server on the next `syncMeals()` trigger — sign-in (`:486`), a later
cook (`:596`), or the Profile "Sync" button (`syncNow`, `:868`; `ProfileScreen.tsx:266`) — and
arrives as a **legacy `completed_meals` row plus a streak day**, never as an RPC session,
because `syncMeals` re-derives missing rows from local history (`:352-355`) instead of
replaying a request (`:356-365`). No timer polls, and nothing is queued for a background
retry. These facts drive §G.4 and the cutover corrections in the migration plan.

### A.3 Authentication **[C]**

Supabase Auth (GoTrue) via `src/lib/auth/supabase.ts` (65 LOC, the only `createClient` in
the browser) and `src/lib/auth/supabase-auth.ts` (314 LOC, the app-facing interface):

| Operation | Line | Behaviour |
|---|---|---|
| `signUp(email,password)` | 106 | returns `signed-in` or `needs-email-confirmation` |
| `signIn(email,password)` | 133 | returns `signed-in` or `failed(reason)` |
| `signOut()` | 152 | never throws |
| `currentUser()` | 182 | session restore after refresh |
| `onAuthChange(handler)` | 199 | one process-wide listener; fires once on attach |
| `currentSessionAccessToken()` | 169 | Bearer for `POST /api/account/delete` |
| `requestPasswordReset` | 239 | non-enumerating reset email |
| `completePasswordReset` | 263 | `updateUser({password})` in a recovery session |
| `consumeRecoveryRedirect` | 285 | PKCE `?code=` or legacy `#access_token=` recovery links, scrubbed from the URL |
| `authAvailable()` | 211 | `isSupabaseConfigured()` |

`AuthFailure` is a 9-value union (invalid-credentials, email-not-confirmed, email-taken,
weak-password, password-reuse, rate-limited, network, unconfigured, error) with friendly copy
(`:33-49`). No SDK type crosses the module boundary except `Session`/`User` in one signature.

The store consumes only this interface ("Auth listener" block, `src/lib/store/index.ts:928+`,
`initAuthListener()` at `:1001`, `AUTH_INIT_TIMEOUT_MS = 8000` at `:948`,
`deriveAuthFlowState` at `:1189`).

**Guest-first is real but narrow:** `SafeArea` renders the app when the flow is
`unauthenticated`; the welcome gate is only for `recovery` and `confirmation-required`
(`SafeArea.tsx:181-197`). Cooking, history, preferences and stats all work locally with no
account.

**Scanning is not guest-accessible:** `POST /api/analyze-ingredients` calls
`authenticateRequest(req)` first (`route.ts:122`) and returns 401 `unauthorized`; the client
sends no token when signed out (`src/lib/ai/vision.ts:57-62`). This is an existing product
decision (AI spend control), approved to be preserved.

### A.4 Database and data access **[C]**

Supabase Postgres, 8 tables, 1 view, 7 functions, 4 triggers, 15 RLS policies (full inventory
in Deliverable B §A). The browser accesses it **directly** through PostgREST with the
publishable key; RLS (`auth.uid()`) is the only authorization boundary. All 15 data
functions live in `src/lib/auth/supabase-data.ts` (636 LOC).

Five call sites bypass that seam and reach `getSupabase()` directly:
`ProfileScreen.tsx:184` (post-deletion sign-out), `ProfileScreen.tsx:858` (push `Check now`
token), `notifications/subscribe.ts:29`, `notifications/deep-link.ts:181` and `:204`.

Two server credential tiers exist: publishable key + caller Bearer (user-scoped PostgREST,
still RLS-bound) and `SUPABASE_SERVICE_ROLE_KEY` (RLS bypass) used by `api-auth.ts`,
`notifications/run` and `notifications/check-now`.

### A.5 API routes **[C]**

| Route | Auth | Data access |
|---|---|---|
| `POST /api/analyze-ingredients` | Bearer → GoTrue | none (Gemini) |
| `POST /api/account/delete` | Bearer → GoTrue + service role | `auth.admin.deleteUser` → FK cascade |
| `POST /api/notifications/run` | `CRON_SECRET` Bearer | service role batch |
| `POST /api/notifications/check-now` | Bearer + service role | service role, single user |
| `POST/DELETE /api/notifications/subscribe` | user-scoped client | `notification_prefs` update |
| `POST /api/notifications/engagement` | user-scoped client | RPC `mark_notification_engaged` |
| `GET /api/notifications/vapid-public` | none | none |

### A.6 AI processing **[C]**

`src/lib/ai/vision.ts` (GeminiIngredientVisionService) → `POST /api/analyze-ingredients` →
`@google/genai` `gemini-2.5-flash` with `gemini-2.5-flash-lite` fallback, `responseSchema`,
`temperature 0.1`, `retryOptions` (3 attempts, 0.4 s initial, 1.5 s max, statuses
408/429/500/502/503/504), 25 s overall / 12 s per attempt, 8 MB upload cap, `jpeg|png|webp`,
512 B minimum. Browser-side: `prepareImageForVision` validates, compresses and caps the
longest edge at 1280 px, 12 MB input; `dataUrlToFile` decodes base64 locally (a `fetch()`
to a `data:` URL is blocked by CSP `connect-src`, documented in `vision.ts:169-176`).
Model output is untrusted: names are mapped to the approved catalog via
`findIngredient`/alias/`parseIngredientText`; unmapped names become `uncertain` rows the user
confirms; hard cap 12 ingredients, 8 uncertain.

`MealRecommendationService` and `CookingAssistantService` are deterministic stubs whose
`isAvailable()` returns `false` and whose AI methods return `null`
(`src/lib/ai/index.ts:96-124`). Product matching is `src/lib/engine`.

### A.7 Hosting, scheduled jobs, mobile **[C]**

- Vercel hosting; `vercel.json` declares **one** cron: `/api/notifications/run` at
  `30 12 * * *` (12:30 UTC = 18:00 IST). A comment in `run/route.ts` still claims two daily
  runs — stale, pre-existing drift.
- Web Push via `web-push` + VAPID (`/api/notifications/vapid-public`), service worker
  `public/sw.js` served unredirected by the middleware matcher.
- Capacitor 8 Android shell whose WebView loads `https://ruchi-sage.vercel.app`
  (`capacitor.config.ts:7`), with `public/offline.html` as fallback. CI builds an unsigned AAB.
- CI (`.github/workflows/ci.yml`): `npm ci` → `verify:store` → `typecheck` → `test` → `lint`
  → `build`, then `cap sync` + `bundleRelease`.

---

## B. Proposed architecture

### B.1 Layer map

| Layer | Technology | Change from today |
|---|---|---|
| Frontend | Existing Next.js 15.5.28 App Router, unchanged components | None |
| Auth | **Clerk** (`@clerk/nextjs`) | Replaces GoTrue |
| Database | **Neon Postgres** (same schema, same functions) | Replaces Supabase Postgres |
| DB access | **`@neondatabase/serverless`** (HTTP) server-only, or Hyperdrive + `pg` | New; browser loses direct DB access |
| Backend | Existing Next route handlers, extended to ~9 `/api/me/*` handlers | New handlers, same runtime |
| Hosting | **Cloudflare Workers + OpenNext** | From Vercel |
| AI | Existing Gemini route, unchanged | None |
| Local state | Existing Zustand + localStorage | None |
| File storage | **None** | None (R2 not needed) |
| Email | **Clerk-managed auth email** | Replaces GoTrue mail |
| Source control | GitHub | None |

### B.2 Diagram

```mermaid
flowchart TB
    subgraph BROWSER["Browser / Android WebView — untrusted"]
        direction TB
        GUEST["Guest user<br/>no Clerk session"]
        AUTHU["Authenticated user<br/>Clerk session cookie"]
        UI["Next.js App Router UI<br/>SafeArea, screens, CookingMode"]
        LS[("localStorage<br/>ruchi.store.v1")]
        IMG["Image preprocess<br/>validate · compress · 1280px<br/>client only, never uploaded whole"]
        SW["Service worker /sw.js<br/>web push"]
        GUEST --> UI
        AUTHU --> UI
        UI <--> LS
        UI --> IMG
        SW --> UI
    end

    subgraph CLERK["Clerk — external identity provider"]
        CLERKAPI["Sessions · email code · Google OAuth<br/>verification · password reset"]
    end

    subgraph CF["Cloudflare Workers — OpenNext"]
        direction TB
        MW["middleware.ts<br/>deep-path 307 + Clerk session awareness"]
        ROUTES["Route handlers (Node runtime)<br/>/api/analyze-ingredients<br/>/api/account/delete<br/>/api/me/* · /api/notifications/*"]
        AUTHZ["requireUser()<br/>clerk sub → users.id<br/>explicit ownership predicate"]
        SQL["db.ts — server-only<br/>@neondatabase/serverless"]
        CRON["Cron Trigger 12:30 UTC<br/>→ notifications/run"]
        MW --> ROUTES
        ROUTES --> AUTHZ
        AUTHZ --> SQL
        CRON --> ROUTES
    end

    subgraph NEON["Neon Postgres"]
        DB[("users · profiles · completed_meals<br/>cooking_completions · cooking_streaks<br/>notification_prefs · notification_ledger<br/>notification_send_log · beta_feedback<br/>view cooking_stats · PL/pgSQL functions")]
    end

    GEMINI["Gemini 2.5 Flash<br/>vision only, server-side key"]
    PUSH["Web Push endpoint"]

    UI -- "same-origin fetch, cookie auth" --> MW
    UI -- "sign-in / sign-out / session" --> CLERKAPI
    MW -- "auth() verification" --> CLERKAPI
    ROUTES -- "GEMINI_API_KEY" --> GEMINI
    SQL --> DB
    ROUTES -- "VAPID + subscription" --> PUSH
    PUSH --> SW

    classDef srv fill:#e8f0ff,stroke:#3355aa
    class ROUTES,AUTHZ,SQL,CRON,MW srv
```

**Boundary rules made explicit:**

- The browser holds **no** database credential after cutover. `DATABASE_URL` and
  `CLERK_SECRET_KEY` exist only as Worker secrets.
- Only the browser prepares images; only the server calls Gemini (moving it client-side would
  expose the API key).
- All identity resolution happens server-side from the Clerk session; the browser never
  asserts who it is.

---

## C. Authentication architecture

### C.1 Sign-in methods **[AA design, approved]**

1. **Email code (OTP) sign-in** — primary path for existing users; no password needed, so no
   bcrypt migration impasse. Clerk sends the mail.
2. **Google OAuth** — second path; provider-verified email.
3. **Password** — optional for *new* accounts only; not presented during the transition.

### C.2 Flows

| Flow | Implementation | Notes |
|---|---|---|
| Sign-up | `<SignUp/>` / Clerk hooks; email verification required | Clerk handles verification tokens |
| Sign-in | `<SignIn/>`, email code or Google | no user enumeration in our copy |
| Session restore | Clerk cookie + `auth()` server-side; `useUser()` client | replaces `currentUser()` |
| Logout | `useClerk().signOut()` | store reset path unchanged |
| Password reset | Clerk reset flow | `recoveryMode`/`confirm` handling re-pointed |
| Guest access | unchanged: `unauthenticated` renders the app | no gate, no Clerk call required to cook |
| Scan gate | `/api/analyze-ingredients` requires a resolved user; 401 otherwise | **preserves today's behaviour** |

### C.3 Server-side identity verification

```ts
// server-only
import { auth } from "@clerk/nextjs/server";
const { userId: subject } = await auth();
if (!subject) return new Response(null, { status: 401 });
const user = await resolveUser(subject); // clerk_subject -> users.id
```

`resolveUser` is the only place a subject becomes a database identity. Route handlers never
read a user id from the path, body, query or header. **[C]** this mirrors today's
`authenticateRequest` contract, so `api-auth.ts` survives as a function with a new body.

### C.4 Clerk subject → existing UUID mapping

`users.clerk_subject` (unique, nullable) → `users.id` (existing Supabase UUID for migrated
users). Historical `user_id` values are never rewritten, so all FKs, indexes, the
`session_id` CHECK and every statistic remain valid. Full DDL and the claim algorithm are in
Deliverable B §B.

**Safe account linking (explicit):**

- **Never** link on an unverified email. Clerk must report the email as verified
  (`email_verified`, or a Google-provided verified email).
- Link only to a **pre-seeded, unclaimed** row (`clerk_subject is null`) whose
  `email_verified_at` is non-null.
- A row that already has a subject can never be re-claimed; a second person with the same
  mailbox gets a **new** `users` row, and the collision is logged for manual review.
- No email is exposed to another user, and no "this email exists" signal reaches the browser.
- **`AccountUser.id` must remain the RUCHI UUID, never the Clerk subject.** The store's
  ownership logic compares `localOwner` against `user.id` and stores `anon:<id>`
  (`index.ts:402-403`, `:988-992`); on-device data captured before cutover is keyed that way.
  Returning a subject here would make every existing local dataset look like a *foreign*
  owner and trigger the neutralising branch (`:410-439`), silently wiping a user's local
  history and preferences on first sign-in. The resolver maps subject → `users.id` at the
  boundary and `AccountUser.id` is that UUID.
- **Email change:** a change in Clerk never re-claims a row. The link is `clerk_subject`;
  email is only used once, at first claim. After that, only `users.id` matters, so changing
  the address is harmless — and it can never move historical rows to another person.

### C.5 How existing users regain access without Supabase passwords

Hosted Supabase does not expose `auth.users.encrypted_password`, so **no password can be
carried over** — this is a hard limitation of the provider, not a choice. **[C]**

1. Export `(id, email, email_confirmed_at)` for every user (authorised operator, Deliverable
   B §E).
2. Pre-seed `users(id, email, email_verified_at)`.
3. At cutover the app's auth screen offers **"Continue with email code"** and **"Continue with
   Google"**. A verified email claims its pre-seeded row on first sign-in (§C.4).
4. Users whose Supabase email was never confirmed are **not** auto-claimed; they are listed
   for manual handling (support flow or a one-time owner-approved re-verification), because
   an unconfirmed mailbox cannot safely prove ownership.
5. Users who used a made-up address lose the account unless they can still receive that
   mailbox — documented, unavoidable, and the reason the reset-free OTP path is preferred
   over forcing a password reset email.

**Security note:** mailbox access is the account's root of trust after migration. This is
exactly as strong (and as weak) as a password-reset flow, and it must be stated in the
release notes.

---

## D. Database architecture

### D.1 Neon replaces Supabase Postgres

Same schema: 8 tables, view, 7 functions, 15 policies **removed** (they are meaningless
without PostgREST/`auth.uid()`), constraints/indexes preserved, `handle_new_user` dropped.
Full inventory and the exact rewrite list are in Deliverable B §A.

### D.2 Connection management **[C design / NV runtime]**

| Option | When | Notes |
|---|---|---|
| **`@neondatabase/serverless` over HTTP** (recommended first) | one-shot queries from Workers | no pool to manage; Neon documents this for Workers; ~3 round trips/query |
| Neon serverless driver over **WebSocket** | multi-statement transactions | sockets cannot outlive a request in edge runtimes |
| **Cloudflare Hyperdrive** + `pg` | if pooled TCP wins on latency | Hyperdrive is on all Workers plans; needs `nodejs_compat` |

Rules either way: one module (`src/lib/db.ts`) imports the driver and carries
`import "server-only"`; no connection is created at module scope in a way that leaks across
requests; `search_path` is never left to the caller.

**Transaction shape matters here, and the HTTP driver constrains it [C docs / I]:**

- The HTTP transport supports **non-interactive batch transactions** — a fixed list of
  statements sent together and committed atomically (`sql.transaction([...])`).
- **Interactive** transactions (`BEGIN` … await client-side logic … `COMMIT`) need the
  WebSocket `Pool`/`Client` — whose sockets cannot outlive a request in an edge runtime —
  or Hyperdrive with `pg`.
- Therefore any operation with a *conditional* middle step is written as **one PL/pgSQL
  function** (completion, identity claim, meal sync), not as a client-side sequence. A fixed
  sequence (insert ledger row → settle it) uses a batch transaction.

This is not a stylistic preference: `syncMeals` currently issues one multi-row insert plus N
parallel streak calls (`index.ts:356-365`), and the ledger flow inserts then updates
(`notifications/ledger.ts:154-208`). Both are multi-statement and must become single
functions or batch transactions under Neon. Per-operation detail is in the migration plan §C.6.

**Unresolved [NV]:** real latency of HTTP-per-query for `syncMeals`' ~4 queries + 2 inserts;
whether OpenNext's bundle stays inside the 3 MiB free limit; whether `web-push`'s Node crypto
path works under `nodejs_compat`.

### D.3 Migrations

- Keep `supabase/migrations/*.sql` as the **historical record** (never edited).
- New directory `db/migrations/0001_*.sql …` for Neon: a faithful replay of 0001–0007 with
  three deltas — `auth.users` → `public.users`, `auth.uid()` → explicit parameter, drop
  `handle_new_user` and the RLS block.
- Applied by a script (`scripts/db-migrate.mjs`) using an advisory lock and a
  `schema_migrations` table; idempotent (`create … if not exists`, `drop … if exists`).
- Never applied automatically by the app at runtime.
- Existing harnesses (`supabase/tests/verify-local.sh`, `verify-0006.sh`, `verify-0007.sh`)
  are retargeted at a local Postgres / Neon branch with the role emulation replaced by the
  explicit-parameter functions; their assertions survive almost verbatim.

### D.4 Transactions and authorization model

| Operation | Transaction shape |
|---|---|
| `record_cooking_completion` | one function call: insert (idempotent) + streak advance |
| `syncMeals` upload | single `insert … on conflict do nothing`-style multi-row insert (legacy table has no unique key — dedupe stays on read) |
| Profile/prefs patch | single `update … where user_id = $1` |
| Account deletion | one transaction: `delete from users where id = $1` (FK cascade) |
| Cron settle | per-user transaction (claim row → deliver → settle), so one failure cannot block the batch |

Authorization is a **mandatory SQL predicate**, not a convention:
`src/lib/db.ts` exposes `userScoped(userId)` helpers whose methods require the id as their
first argument and inject `where user_id = $1` themselves. No raw `sql` export is available
to route code. **[AA]** this is the single most important implementation guard (see §G.3).

### D.5 Backup and restore

Neon Free includes 6 hours of instant restore capped at 1 GB of change history and 1 manual
snapshot per project **[C via Neon docs]**. Plan: one manual snapshot immediately before
import and one after reconciliation; a `pg_dump` of the imported database stored outside the
repo (encrypted, 30-day retention). Paid plans extend history to 7/30 days — an upgrade
trigger if the rollback window outgrows 6 hours.

### D.6 Environment separation

One Neon **project**, separate **branches**: `production`, `staging`, `dev`, plus ephemeral
`pr-*`/`test-*` branches (Free allows 10 branches/project). Each branch has its own
connection string; branches are copy-on-write from `production`, so a rehearsal is a branch,
never a restore into production. Clerk has separate Development and Production instances;
test identities never enter the production instance.

---

## E. API architecture and operation matrix

Every existing Supabase operation mapped to its replacement. `R` = route file. Risk is about
**behavioural** compatibility, not effort.

### E.1 Authentication operations

| Existing operation | Existing implementation | Proposed implementation | Compatibility risk |
|---|---|---|---|
| Sign up | `supabase-auth.ts:106` | Clerk `<SignUp/>`; outcome mapped to `signed-in` | Medium — `needs-email-confirmation` state disappears; `AuthCard` copy must change **[AA]** |
| Sign in | `supabase-auth.ts:133` | Clerk email code / Google | Medium — copy + `AuthFailure` mapping |
| Sign out | `supabase-auth.ts:152` | `useClerk().signOut()` + store reset at `index.ts:883-903` | Low |
| Session restore | `supabase-auth.ts:182`, `onAuthChange:199` | `useUser()`/`useAuth()` + `auth()` | Low — same `AccountUser` shape |
| Bearer for server calls | `supabase-auth.ts:169`; `ProfileScreen.tsx:858`; `subscribe.ts:29`; `deep-link.ts:181,204` | Same-origin cookie auth; delete the five direct SDK reads | Low |
| Password reset request | `supabase-auth.ts:239` | Clerk reset (code or link) | Medium — copy, redirect URLs |
| Apply new password | `supabase-auth.ts:263` | Clerk reset completion | Medium |
| Recovery redirect consumption | `supabase-auth.ts:285` | retire; Clerk owns the URL | Medium — store `recoveryMode` must be re-pointed **[AA]** |
| Auth availability probe | `supabase-auth.ts:211` | constant `true` once Clerk env exists | Low |

### E.2 Data operations

All targets are **new** route handlers; the client helper keeps the exact return shape.

| Existing operation | Existing implementation | Proposed implementation | Compatibility risk |
|---|---|---|---|
| Read profile | `supabase-data.ts:51` | `GET /api/me/profile` | Low |
| Upsert profile | `supabase-data.ts:89` | `PUT /api/me/profile` | Low — preserve "null prefs = keep local" |
| Beta feedback | `supabase-data.ts:131` | `POST /api/me/feedback` | Low — keep 3–1000 check in SQL **and** zod |
| Insert completed meals | `supabase-data.ts:154` | `POST /api/me/meals` | Low — append-only stays |
| Read completed meals (union + `legacyKeys`) | `supabase-data.ts:216` | `GET /api/me/meals` | **High** — must keep the union, session-wins and `legacyKeys` contract until the mirror is removed |
| Record completion (RPC) | `supabase-data.ts:274` | `POST /api/me/completions` → `record_cooking_completion(users.id, …)` | **High** — idempotency + streak atomicity |
| Read stats (view) | `supabase-data.ts:307` | `GET /api/me/stats` | **High** — must equal the 0007 view exactly |
| Recent cooked | `supabase-data.ts:339` | `GET /api/me/meals?recent=8` | Low |
| Read notification prefs | `supabase-data.ts:433` | `GET /api/me/notification-prefs` | Low |
| Upsert channels | `supabase-data.ts:452` | `PATCH /api/me/notification-prefs` | Low — must not create a row unless opt-in |
| Attention state | `supabase-data.ts:482` | `PATCH …` (`attention_state`) | Low — update-only, never insert |
| Kitchen mirror | `supabase-data.ts:505` | `PATCH …` (`kitchen_mirror`) | Low |
| Last action | `supabase-data.ts:522` | `PATCH …` (`last_action`) | Low |
| Paused session | `supabase-data.ts:539` | `PATCH …` (`paused_session`) | Low — null clears |
| Type prefs | `supabase-data.ts:553` | `PATCH …` (`type_prefs`) | Low — whitelist 7 keys |
| Mark engaged (RPC) | `supabase-data.ts:575` | `POST /api/me/notifications/engaged` | Medium — foreign id must remain a silent no-op |
| Record streak day | `supabase-data.ts:599` | `POST /api/me/streak-day` | Medium — legacy-upload path still needs it |
| Read streak | `supabase-data.ts:615` | `GET /api/me/streak` | Low (may be retired once stats cover it) |
| Direct session read (5 leaks) | `ProfileScreen.tsx:184,858`; `subscribe.ts:29`; `deep-link.ts:181,204` | one `src/lib/session.ts` helper | Low |

### E.3 Existing routes and jobs

| Operation | Existing | Proposed | Risk |
|---|---|---|---|
| Vision analysis | `POST /api/analyze-ingredients` | same file; `authenticateRequest` → `requireUser` | **Medium** — must stay 401 for guests, keep codes/retries |
| Account deletion | `POST /api/account/delete` + `auth.admin.deleteUser` | `clerkClient.users.deleteUser` + SQL cascade transaction | **High** — irreversible; keep idempotency |
| Cron batch | `POST /api/notifications/run` + Vercel cron | same route + Cloudflare Cron Trigger 12:30 UTC | **High** — pipeline port + runtime |
| Check now | `POST /api/notifications/check-now` | same route, SQL | Medium |
| Subscribe/unsubscribe | `POST/DELETE /api/notifications/subscribe` | same route → prefs PATCH | Low |
| Engagement | `POST /api/notifications/engagement` | same route → owned update/RPC | Medium |
| VAPID public key | `GET /api/notifications/vapid-public` | unchanged | Low |
| Pipeline internals | `pipeline.ts` (392 LOC), `ledger.ts` (232 LOC) typed against `SupabaseClient` | same functions, `UserQuery` interface backed by SQL; `ledger.ts` already defines narrow client interfaces (`:92`, `:100`) | **High** — but the seam already exists |

**Nothing is dropped.** Every operation above remains, including `recordStreakDay` and the
`legacyKeys` union contract, because both are still needed by the current sync code.

---

## F. Cloudflare compatibility

Assessed against this application, not generically.

| Requirement | Evidence in repo | Verdict | Basis |
|---|---|---|---|
| Next 15.5.x App Router | `package.json`, `src/app` | Supported | OpenNext supports all minor Next 16 and latest minors of 14/15 **[C docs]** |
| Route handlers, Node runtime | `runtime = "nodejs"` in analyze/delete routes | Supported | OpenNext runs the Node runtime (edge runtime is **not** supported) |
| Middleware | `src/middleware.ts`, no Node APIs | Supported | middleware supported; Node middleware (15.2+) unsupported, and unused here |
| `next/font/google` | `layout.tsx` | Supported (build-time) | — |
| Server-rendered `/privacy` | `src/app/privacy` | Supported | — |
| RSC / Server Actions / ISR / image optimisation | **unused** | No exposure | **[C]** |
| `@google/genai` + `Buffer` | `route.ts:186-190` | Needs `nodejs_compat` | **[NV]** verify bundle at Stage 8 |
| `web-push` (Node crypto/https) | `src/lib/notifications/web-push.ts` | Needs `nodejs_compat`; historically works | **[NV]** |
| `@neondatabase/serverless` | new | Supported over HTTP; WebSockets per-request only | Neon docs **[C]** |
| `@clerk/nextjs` | new | Supported on Workers via OpenNext; use the Frontend API proxy to stay same-origin | **[NV]** verify at Stage 8 |
| Cron | `vercel.json` | Cron Triggers ≠ `scheduled` inside an OpenNext worker | **[NV]** fallback: tiny second Worker that `fetch`es the route |
| 3 MiB Worker (Free) / 10 MiB (Paid) | `framer-motion`, `lucide-react`, `@google/genai` | At risk on Free | **[NV]** measure; plan for Workers Paid ($5) |
| 10 ms CPU/request (Free) | all routes I/O-bound | Acceptable, but the 30 s vision budget must be validated | **[NV]** |
| Capacitor WebView | `capacitor.config.ts:7` | URL must change + AAB rebuilt | **[C]** |

**Recommended deployment shape**

1. OpenNext adapter (`@opennextjs/cloudflare`) + `wrangler.jsonc`, `nodejs_compat` on, one
   Worker serving the app and all routes.
2. Clerk Frontend API proxy (`/__clerk/*`) so the browser only talks same-origin — keeps CSP
   tight and makes the Vercel→Workers switch a DNS change, not an auth reconfigure.
3. Cron: separate minimal Worker (or Cron Trigger hitting the route with `CRON_SECRET`),
   chosen after Stage 8 testing.
4. Vercel stays deployable and warm through the rollback window; no Vercel config is removed
   in this phase.

**Unresolved compatibility questions (must be answered by experiment, not assertion):**

- Q1 Does `open-next build` stay under 3 MiB, or is Workers Paid required?
- Q2 Does the Gemini route complete within Workers' request/CPU envelope with the 25 s budget?
- Q3 Does `web-push` produce a valid aes128gcm payload under `nodejs_compat`?
- Q4 Can the OpenNext worker expose `scheduled`, or is the sidecar Worker needed?
- Q5 Does Clerk's Next SDK detect the proxy path correctly behind the Worker?
- Q6 Does the service worker (`/sw.js`) keep its scope when served by Workers assets?

**No deployment was attempted. Nothing here is a claim of tested compatibility.**

---

## G. Security architecture

### G.1 Controls

| Area | Control |
|---|---|
| AuthN | Clerk-verified session, `auth()` on every handler; `requireUser()` is the only entry |
| AuthZ | `userScoped(userId)` SQL helper injects `where user_id = $1`; functions take the id explicitly; no body-supplied identity anywhere |
| SQL injection | parameterised queries only; no string interpolation of values; identifiers are constants in source |
| DB credentials | `DATABASE_URL` Worker secret only; `src/lib/db.ts` marked `server-only`; CI grep gate for `NEXT_PUBLIC_.*DATABASE` |
| CORS | no cross-origin API surface; same-origin only; Clerk proxied |
| CSP | `default-src 'self'`; `connect-src 'self'` (+ Clerk proxy origin if not proxied); `frame-ancestors 'none'`; `form-action 'self'`; keep HSTS/nosniff/DENY |
| Rate limiting | per-route limits on `/api/analyze-ingredients` (spend) and `/api/account/delete`; Clerk abuse protection for auth; consider Cloudflare Rate Limiting rules |
| Input validation | zod at the boundary (reuse `zod` 3.25); server re-validates every JSONB shape the DB also checks |
| Error handling | generic client bodies with stable codes; provider text truncated to server logs only (existing pattern in `analyze-ingredients`) |
| Logging | structured, no PII, no email, no token, no SQL parameters that contain user content |
| User isolation | tested, not asserted (§G.3) |

### G.2 What changes most

RLS disappears. Today a forgotten `select` cannot leak across users because Postgres filters
it; after cutover a forgotten predicate leaks. Therefore:

- No route may hold a raw query builder; only `userScoped()`.
- Every handler that accepts an id (meal, ledger id, profile) resolves ownership in SQL, not
  by trusting the id.
- The cron path is the one intentional cross-user reader; it is read-only except ledger
  settle, and it runs with `CRON_SECRET`.

### G.3 Required cross-user test matrix (must pass before cutover)

| # | Attack | Expected |
|---|---|---|
| 1 | A's cookie → B's `GET /api/me/…` with `user_id` in body/query | 200 with **A's** data only |
| 2 | A posts a completion naming B's recipe rows | row written with A's id |
| 3 | A calls engagement with B's ledger id | 200 no-op, B's row untouched |
| 4 | A reads `/api/me/meals` after B inserted | A sees only A |
| 5 | No session → every `/api/me/*` | 401 |
| 6 | No session → `/api/analyze-ingredients` | 401 (unchanged behaviour) |
| 7 | Forged/expired Clerk cookie | 401 |
| 8 | `CRON_SECRET` absent/wrong → `/api/notifications/run` | 401 |
| 9 | Account deletion by A | A's rows gone, B's untouched |
| 10 | A's `users.id` used in `session_id` construction by B | CHECK violation rejected |

---

### G.4 Write path during a freeze (verified, with a cutover consequence)

What the code actually does **[C]**:

| Situation | Today's behaviour |
|---|---|
| Cook signed in, network up | `history` + mirror, then RPC; on success the token is cleared and stats re-read (`index.ts:580-624`) |
| Cook signed in, network down / RPC fails | `history` only; `syncError` set; token **kept in memory** so a retry reuses the session (`cooking-stats.test.ts:131`) |
| Reload after that | token is gone (memory-only); the meal still uploads later as a **legacy row + streak day** via `syncMeals` |
| Guest cooks | `history` only, no network call at all; uploaded on a later sign-in |
| Retry trigger | next `syncMeals`: sign-in, another cook, or the Profile "Sync" button — no timer, no background queue |

So a freeze **does not lose local cooks**: they are in `localStorage` and re-derive on the
next sync. It does lose them if the user clears site data before syncing, and it changes
their provenance (they become legacy rows, not sessions) — acceptable, and already the
normal offline path.

**The real cutover hazard is not the freeze, it is the old client.** The pre-cutover build
writes to Postgres **directly** with the publishable key, not through the app's routes. A
freeze implemented as "Worker returns 503 for writes" therefore does not stop an open tab, a
cached bundle, or the Capacitor WebView from writing to Supabase during and after the switch.
Those writes would land in the old database and be invisible to Neon.

Mitigation, and its cost:

1. **Preferred — revoke DML privileges.** `revoke insert, update, delete on all tables in
   schema public from anon, authenticated` (repeat under `alter default privileges` so a later
   table cannot reopen the path). Postgres checks privileges on every statement, so enforcement is
   immediate; the PostgREST schema cache affects which columns/tables are exposed, not grants.
   Writes from every stale client fail; reads and Supabase Auth keep working; the export path is
   untouched; and it is reversible with `grant`. Verified in Phase 2.2 §3.
2. **Irreversible fallback — delete the publishable key.** This also stops writes, but it stops
   *everything* for that client (API and Auth alike, since Auth requires the `apikey` header),
   and it cannot be undone for a client that already shipped the old value. Do not use this as
   the first move; it strands rollback unless the old build is rebuilt with a new key.
3. **If neither is acceptable:** keep Supabase writable, capture its `created_at` delta after
   unfreeze, and import it into Neon idempotently before declaring Neon authoritative. This
   widens the window and needs a second reconciliation pass.

Either way, "freeze" must be defined at the **database** boundary, not only at the
application boundary. The migration plan's cutover and rollback sections are written
accordingly.

## H. Cost and free-tier assessment

Free-tier figures were read from the vendors' pages in November 2026 and are **allowances,
not commitments**. Plans change; treat the upgrade column as the real planning input.

| Service | Role | Free allowance | Behaviour at limit | Upgrade trigger | Price of first paid step |
|---|---|---|---|---|---|
| **Neon** | Postgres | 100 projects, 10 branches/project, **100 CU-hours/project/month**, 1 GB storage/project (20 GB total), 5 GB egress/project/month, 6 h instant restore (1 GB), 1 manual snapshot, scale-to-zero | compute **suspends** until the next billing period; data retained | sustained >~400 h/month on 0.25 CU, or >1 GB, or egress spikes | $0.106/CU-hour (Launch) |
| **Clerk** | Auth | Hobby: **50,000 MRU per app**, unlimited apps, prebuilt UI, custom domain | sign-in failures beyond limit | >50k monthly retained users | paid plan (unverified price — do not assume) |
| **Cloudflare Workers** | Hosting/API | **100,000 requests/day**, 10 ms CPU/request, 3 MiB Worker, 50 subrequests | 1027 errors until midnight UTC | bundle >3 MiB, or sustained traffic, or a route needing >10 ms CPU | **$5/month** (no request cap, 10 MiB, 30 s CPU) |
| **Cloudflare Cron Triggers** | Scheduling | included with Workers | n/a | none | included |
| **R2** | Storage (**not used**) | 10 GB-month, 1 M Class A, 10 M Class B, free egress | 403 until reset | only if photos are ever persisted | $0.015/GB-month |
| **Resend** | Email (**not used**) | 3,000/month, 100/day, 3 domains | rejected sends | only if a transactional email feature exists | $20/month (50k) |
| **Gemini API** | Vision | existing key/plan, outside the repo **[AC]** | route returns 429/503 codes | spend | per token |
| **Vercel** | current host | current plan, outside the repo **[AC]** | — | — | — |
| **Supabase** | current DB/auth | current plan, outside the repo **[AC]** | — | retained for rollback | — |

**Honest reading**

- The database and auth tiers are far above RUCHI's likely volume; **$0 is plausible but not
  guaranteed**. The one limit that could force spend on day one is the **3 MiB Worker
  bundle**, not traffic.
- 100k requests/day is ~3 M/month. A single-user session is ~10–20 API calls, so the ceiling
  is roughly 5k–10k daily sessions — comfortable, and the upgrade is $5.
- Neon's **suspend-on-exhaustion** is the sharpest operational risk: if CU-hours run out,
  write/read fails until the month rolls over. Monitoring must watch that, and the fix is an
  upgrade, not a redesign.
- R2 and Resend stay **disabled**: no persistent file requirement, no transactional email
  requirement. Enabling them would add cost, attack surface and privacy obligations for zero
  product value.

---

## I. Assumptions, unknowns and approvals

### Assumptions

1. Production data volume is small enough for a single-transaction import per table
   **[NV — needs counts]**. If any table exceeds ~500k rows, switch to chunked COPY with a
   staging schema.
2. Existing users have working mailboxes at their Supabase email **[NV]**.
3. Gemini's free/paid quota is unchanged and the key stays server-side **[C]**.
4. No product surface will be added during the migration (no scan history, no new streaks) **[AA]**.

### Remaining unknowns

| # | Unknown | How to resolve |
|---|---|---|
| U1 | Which migrations production actually has (0003 vs 0007 view) | operator-run read-only query (Deliverable B §D.1) **[AA]** |
| U2 | Row counts, duplicate pairs, per-user stats baseline | read-only export **[AA/AC]** |
| U3 | Whether the compatibility mirror is deployed in production | release history + code check **[AA]** |
| U4 | Worker bundle size / CPU envelope / `web-push` / cron semantics | Stage 8 build + `wrangler dev` |
| U5 | Clerk's exact error codes and verification fields on the current SDK | Clerk docs + test instance **[AC]** |
| U6 | Neon HTTP-driver latency for `syncMeals` | Stage 3 benchmark |

### Approvals needed before implementation

1. Approve this architecture and the operation matrix (§E).
2. Approve the identity model (§C.4) and the "email-code first, no password import" decision.
3. Approve removal of `needs-email-confirmation` from the auth UX.
4. Approve creating the Neon/Clerk/Cloudflare accounts and the $5 Workers plan **if** Q1
   requires it.
5. Approve the read-only production verification in Deliverable B §D.1.
6. Approve the `client_meal_id` follow-up (Design only; not implemented).

### Credentials needed at implementation time (do not send in chat)

Neon project + `DATABASE_URL` (production and branch URLs) · Clerk publishable/secret keys,
allowed origins, Development + Production instances · Cloudflare account, API token, zone ·
read-only Supabase export access · existing `GEMINI_API_KEY`, `CRON_SECRET`, `VAPID_*`.

---

## J. What this document does not claim

- No deployment, build, benchmark or compatibility test was executed.
- No database, Clerk or Cloudflare resource exists or was created.
- No production state (migrations applied, row counts, mirror deployment) was inspected.
- No performance, cost or reliability figure here is a guarantee.
