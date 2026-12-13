# RUCHI — Supabase Replacement Audit (Phase 1, read-only)

**Status:** audit only. No application source was modified, no dependency installed, no
database or production service contacted, nothing committed. The only file written is this
document.

**Repository:** `/Users/madhu/Documents/ruchi`, branch `main`, HEAD `9bb67bd`
(`feat(brand): make the ingredient-first USP legible…`).
**Runtime inspected:** Next.js 15.5.28 (declared `^15.4.5`), React 19.1, TypeScript 5.8
strict + `noUncheckedIndexedAccess`, Zustand 5, Vitest 5, Tailwind 4, Capacitor 8.
**Working tree:** 55 uncommitted entries, all pre-existing feature work (branding, Profile,
auth lifecycle, notification 2.0, Phase 2.6–2.8 stats/ledger work). **Unchanged by this
audit.** Note `supabase/migrations/0007_cooking_stats_dedupe.sql` is **untracked**, so the
schema committed to git stops at 0006; that is a pre-existing condition, not a finding of
this audit alone, but it matters for migration (see §10.6).

Status vocabulary used throughout: **Completed** (done and inspected), **Tested**
(executed), **Not tested**, **Awaiting credentials**, **Awaiting approval**.

---

## 1. Executive summary

RUCHI is a client-rendered Next.js SPA with seven API routes and a small, well-factored
Supabase surface: 3 browser modules, 1 server auth module, 8 user tables, 1 view, 7
functions, 4 triggers, 15 RLS policies, and 3 RPC call paths. There is **no** Supabase
Storage, **no** Realtime, **no** Edge Functions, and **no** Supabase-generated types.

The replacement is feasible and the blast radius is smaller than the brief assumes, because
the persistence layer is already behind a single seam (`src/lib/auth/supabase-data.ts` +
`api-auth.ts`) that the store and UI call. The hard problems are not code volume; they are:

1. **Password hashes cannot leave Supabase.** Hosted Supabase does not expose
   `auth.users.encrypted_password`, so no provider (Clerk included) can be seeded with
   existing passwords. Every returning user needs a reset or a code/OTP sign-in.
   **This is the single biggest cutover risk.**
2. **Identity remapping.** Every table FKs `auth.users(id)` and every policy is
   `auth.uid() = …`. The safe design keeps the existing UUIDs as the canonical key and adds
   a Clerk subject alongside (§8.2), which means zero row rewrites and zero stat
   recomputation.
3. **Client-direct database access disappears.** Today the browser writes Postgres directly
   with the publishable key and RLS as the boundary. Neon gives no browser gateway, so all
   of `supabase-data.ts` becomes server-mediated route handlers with explicit ownership
   checks (§8.4). This is the largest code change (~15 call sites → ~9 route handlers) and
   the one that must be done without changing what the UI sees.
4. **The AI premise in the brief is out of date.** There is no Puter.js anywhere in this
   repository. Vision is `@google/genai` (`gemini-2.5-flash`) called from
   `POST /api/analyze-ingredients`; recommendation re-ranking and the cooking assistant are
   deterministic stubs that return `null` (§11). "Preserve Puter.js" is therefore a no-op;
   "preserve the Gemini route, its retries, its Zod validation and its fallback" is the real
   requirement.

Cost of the target stack at current volume: **$0/month** on Neon Free + Clerk Hobby +
Workers Free (limits in §14). The realistic first paid step is Workers Paid ($5) purely for
the 10 MiB bundle limit, not for traffic.

**Verdict: proceed to Stage 3/4 approval.** No blocker was found that would force a
different provider choice. Four decisions need the owner's answer before implementation
(§18).

---

## 2. Corrections to the brief's premises

The brief describes an architecture that partly does not exist. Recording the discrepancy
now prevents building against a fiction.

| Brief says | Repository actually shows | Consequence |
|---|---|---|
| "Existing AI architecture: Puter.js browser-based SDK" | **No Puter dependency, import or script tag.** `package.json` has `@google/genai`; `src/lib/ai/vision.ts` posts a `File` to `/api/analyze-ingredients`; the key is `GEMINI_API_KEY` server-side. | Nothing to preserve or replace on the Puter side. Gemini route is the asset. |
| `MealRecommendationService` / `CookingAssistantService` with structured AI responses | Both are `Deterministic*Service` classes whose `isAvailable()` returns `false` and whose `rankRecommendations()` / `answer()` return `null`. Matching is the deterministic engine in `src/lib/engine`. | "Preserve the AI architecture" = preserve the *contracts* (they already degrade to curated content), not a live model call. |
| "Guest-first usage" | True for cooking: `SafeArea` renders the app for `unauthenticated`, with local data (§5.7). **False for scanning:** `/api/analyze-ingredients` 401s without a session, and `vision.ts` sends no token when signed out. | Clerk must preserve the guest/local path exactly; scanning stays signed-in (a product decision to confirm, §18). |
| "Supabase authentication, database, storage, realtime, edge functions, RPC, RLS" | Auth ✅, Postgres+RLS ✅, RPC ✅. Storage ❌ (explicitly asserted in `account/delete/route.ts`). Realtime ❌. Edge Functions ❌. Generated DB types ❌ (hand-written row interfaces). | R2 and Resend are almost certainly **not needed** (§8.7). |
| "Capacitor, if present" | Present and active: `capacitor.config.ts` loads `https://ruchi-sage.vercel.app` in an Android WebView; CI builds an unsigned AAB. | Host cutover requires a Capacitor config change + rebuilt AAB, not an app-store-free swap. |
| Vercel cron "two daily runs (10:00, 18:00 IST)" (`run/route.ts` comment) | `vercel.json` declares **one** cron: `30 12 * * *` (12:30 UTC = 18:00 IST). | Pre-existing doc drift; not caused by this migration. Port exactly one Cron Trigger. |

---

## 3. Current architecture

```
                        ┌──────────────────────────────────────────┐
Browser (PWA + Android  │  Next.js 15 App Router, client-rendered  │
WebView, guest or       │  src/app/page.tsx → null                 │
signed in)              │  SafeArea (client) = splash → app shell  │
                        │  Zustand store, localStorage ruchi.store.v1│
                        └───────┬───────────────┬──────────────────┘
                                │               │
              direct SDK calls  │               │ fetch + Bearer
              (publishable key) │               │ (session access token)
                                ▼               ▼
                    ┌───────────────────┐  ┌──────────────────────────────┐
                    │ Supabase          │  │ Next route handlers (Node)   │
                    │  Auth (GoTrue)    │  │ /api/analyze-ingredients     │
                    │  Postgres + RLS   │◄─┤ /api/account/delete          │
                    │  view + RPCs      │  │ /api/notifications/{run,     │
                    └───────────────────┘  │   check-now, subscribe,      │
                                ▲          │   engagement, vapid-public}  │
                                │          └──────────┬───────────────┘
                                │  service-role key   │
                                └─────────────────────┘
                                       │
                    ┌──────────────────┴─────────────────┐
                    │ Gemini 2.5 Flash (vision only)     │
                    │ Vercel Cron 12:30 UTC → run route  │
                    │ Web Push (web-push + VAPID)        │
                    └────────────────────────────────────┘
```

Facts that shape the replacement:

- **The app is effectively a client-side SPA.** `src/app/page.tsx` returns `null`; all
  screens live under `SafeArea` (client component). Server rendering is the shell, the
  splash, and `/privacy`. **Deployment risk is therefore low**: no RSC data fetching, no
  server actions, no ISR, no image optimisation, no dynamic OG.
- **One edge middleware** (`src/middleware.ts`): 307 any deep path to `/`, exempting `api`,
  `_next`, `sw.js`, `manifest.webmanifest`, `ruchi-logo*`, `privacy`. No auth logic there —
  important, because Clerk's middleware will want to coexist with this redirect.
- **Data ownership is enforced by RLS today**, not by the client. Every `supabase-data.ts`
  function is a thin PostgREST call; authorization is implicit.
- **Server routes use two credentials**: the publishable key + caller token (user-scoped), or
  `SUPABASE_SERVICE_ROLE_KEY` (batch/cron/account-deletion). Five places read the service
  role key: `api-auth.ts`, `notifications/run`, `notifications/check-now`.
- **The notification pipeline is already dependency-injected-ish**: `pipeline.ts` and
  `ledger.ts` take a `SupabaseClient` and `ledger.ts` defines its own narrow query
  interface so it can run against real Postgres in tests. This is the easiest Supabase
  surface to port (§9).
- **Session tokens are app-minted too**: `cooking_sessionToken` (crypto.randomUUID per
  cooking session) is separate from the Supabase JWT and must survive unchanged — it is the
  basis of `cooking_completions.session_id` idempotency.

---

## 4. Supabase dependency inventory (master)

Sizes: S ≤ 1 day, M 2–3 days, L 4–6 days, XL > 6 days. Estimates are for one engineer
already familiar with the codebase; they exclude review, migration rehearsal and cutover
window.

| Existing Supabase capability | Files & functions | Current purpose | Replacement | Size | Risk |
|---|---|---|---|---|---|
| **Auth (GoTrue)** — sign-up, password sign-in, sign-out, session restore, auth-state listener, password reset (PKCE + implicit), update password | `src/lib/auth/supabase-auth.ts` (314 LOC): `signUp`, `signIn`, `signOut`, `currentUser`, `currentSessionAccessToken`, `onAuthChange`, `requestPasswordReset`, `completePasswordReset`, `consumeRecoveryRedirect`, `authenticate…` classification map; `src/lib/auth/supabase.ts` client | Account identity; the store's only auth authority | **Clerk** (`@clerk/nextjs`): `<ClerkProvider>`, `useAuth`/`useUser`, `auth()` server-side; email-code or password; password reset via Clerk; recovery-redirect consumption replaced by Clerk's own flow | L | **High** (no password migration) |
| **Postgres data** — profiles, completed_meals, cooking_streaks, cooking_completions, beta_feedback, notification_prefs (+ JSONB mirrors), notification_send_log, notification_ledger | `src/lib/auth/supabase-data.ts` (636 LOC, 15 exported functions); 8 `.from(...)` tables | Durable user state, cross-device restore, stats, notification bookkeeping | **Neon Postgres** + server route handlers; same schema (unchanged DDL where possible) | XL | Medium |
| **RLS** — 15 policies, all `auth.uid()`-based | migrations 0001–0006 | Row isolation for direct client access | **Server-side authorization** in every handler (`where user_id = $resolvedId`), ownership derived from Clerk session, never from input | M | **High** if any handler forgets a predicate (§12) |
| **RPC** — `record_cooking_completion(text×3, timestamptz, date, int×5)`, `record_completed_meal_day(date)`, `mark_notification_engaged(uuid, boolean)` | `supabase-data.ts` (`recordCookingCompletion`, `recordStreakDay`, `markNotificationEngaged`) | Atomic completion+streak write with session-id dedupe; streak derivation; ledger engagement | Same PL/pgSQL functions in Neon (they are plain Postgres), called by server handlers with `users.id` as the actor instead of `auth.uid()` | M | Low |
| **View** — `cooking_stats` (0003, deduped in 0007) | `fetchCookingStats` | Server-authoritative meals/saved/streaks | Keep as a **plain view** in Neon; `security_invoker` becomes inert (no RLS) but harmless. Query is always filtered by user in the handler | S | Low |
| **Triggers** — `handle_new_user` on `auth.users`; 3 validation/touch triggers on `notification_prefs` | migrations 0001, 0004, 0006 | Auto-create profile; JSONB shape validation; `updated_at` | `handle_new_user` disappears (profile row created by Clerk webhook **or** lazily on first write — prefer lazy, no webhook); keep the other 3 triggers verbatim | S | Low |
| **Service-role bypass** | `src/lib/auth/api-auth.ts`, `notifications/run`, `notifications/check-now` | Cron batch across all users; account deletion (`auth.admin.deleteUser`) | Neon owner connection for batch reads (intentional, server-only); account deletion becomes a SQL delete + Clerk user delete | M | Medium |
| **Auth admin API** | `src/app/api/account/delete/route.ts` (108 LOC) | Irreversible self-service account deletion, cascade via FK | `clerkClient.users.deleteUser(id)` + one transaction deleting `users` row (FKs already `on delete cascade`) | S | Medium |
| **Browser session token for API calls** | `currentSessionAccessToken()`; direct `getSupabase().auth.getSession()` in `ProfileScreen.tsx` (×2), `notifications/subscribe.ts`, `notifications/deep-link.ts` (×2) | `Authorization: Bearer` for route handlers | Clerk session cookie (same-origin, `credentials: include`) or `getToken()`; **remove the 5 direct SDK leaks** behind one helper | S | Low |
| **Storage** | none | — | **Not needed.** R2 stays unused. Photos remain client-side and are never uploaded. | — | — |
| **Realtime** | none | — | **Not needed.** | — | — |
| **Edge Functions** | none | — | **Not needed.** | — | — |
| **Email** | none (`email` is a stored channel flag with no sender) | — | **Not needed.** Clerk sends its own auth email. Resend only if the `email` channel is ever implemented. | — | — |
| **Publishable/anon key contract** | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` / `…_ANON_KEY` (4 reads), `NEXT_PUBLIC_SUPABASE_URL` (7) | Browser auth + direct DB | Deleted. Only Clerk's public key remains; `DATABASE_URL` is server-only. | S | Low |
| **CSP coupling** | `next.config.ts` `connect-src 'self' https://*.supabase.co wss://*.supabase.co` | Allow the browser's DB/auth websockets | Replace with Clerk origins (or Clerk's same-origin proxy) and `https://generativelanguage…` is **not** needed (Gemini is server-side). | S | Low |
| **Test doubles** | 18 test files reference Supabase (SDK mocks, module-path mocks, CSP string, `SUPABASE_*` env) | Suite currently 53 files / 726 tests | Mechanical mock swap to Clerk/route fakes; store-level behaviour tests unchanged | M | Low |
| **Migration + harness tooling** | `supabase/migrations/0001–0007`, `tests/verify-local.sh`, `verify-0006.sh`, `verify-0007.sh`, `e2e-sim.mjs`, `e2e-notifications.mts`, package scripts `verify:db|ledger|stats|e2e|notify` | Reproducible schema + local verification against real Postgres | Keep the SQL and the harnesses almost verbatim against Neon/local Postgres; drop only the Supabase-specific role/grant emulation where it no longer applies | M | Low |
| **Local CLI state** | `supabase/.temp/cli-latest` (gitignored) | Evidence the Supabase CLI has been used locally | Nothing to migrate; the directory is disposable. | — | — |

---

## 5. Module-by-module detail

### 5.1 `src/lib/auth/supabase.ts` (65 LOC)
The only module that constructs `supabase-js`. Returns `null` when env vars are absent, so
every consumer already has a "not configured" path. `persistSession: true`,
`autoRefreshToken: true`, `detectSessionInUrl: false`. **Replacement:** delete; Clerk's
provider owns the session.

### 5.2 `src/lib/auth/supabase-auth.ts` (314 LOC)
The app-facing auth interface; SDK types never leak past it except `Session`/`User` in one
signature. Exports `AccountUser {id,email,displayName}`, `AuthFailure` (9 kinds) with
friendly copy, `authErrorMessage`, and the flows above.

**Replacement shape (keeps the store and `AuthCard` untouched):** reimplement this same
module as `src/lib/auth/clerk-auth.ts` exporting the identical names, implemented with
`useAuth`/`useClerk` hooks or Clerk's JS client:
- `AuthFailure` maps onto Clerk error codes (`form_identifier_not_found`,
  `form_password_incorrect`, `form_identifier_exists`, `form_password_pwned`,
  `too_many_requests`, `network_error`).
- `needs-email-confirmation` has no Clerk equivalent (Clerk verifies at sign-up) → widen
  `SignUpOutcome` or return `signed-in` after verification; this touches `AuthCard` copy
  (§18 decision).
- `consumeRecoveryRedirect()` becomes unnecessary: Clerk handles reset links natively.
  `recoveryMode` in the store (`deriveAuthFlowState`) must be re-pointed or retired; if it
  stays, it is driven by Clerk's reset-completion state, not a URL hash.
- `currentSessionAccessToken()` is replaced by `getToken()` or by cookie auth; the five
  direct `getSupabase()` call sites collapse into one helper.

### 5.3 `src/lib/auth/supabase-data.ts` (636 LOC, 15 functions)
Grouped: profile (`fetchProfile`, `upsertProfile`), feedback (`insertBetaFeedback`), meals
(`insertCompletedMeals`, `fetchCompletedMeals`), stats (`recordCookingCompletion`,
`fetchCookingStats`, `fetchRecentCookedMeals`), notifications (`fetchNotificationPrefs`,
`upsertNotificationChannels`, `pushAttentionState`, `pushKitchenMirror`, `pushLastAction`,
`pushPausedSession`, `upsertNotificationTypePrefs`, `markNotificationEngaged`), streak
(`recordStreakDay`, `fetchStreak`).

Note: `fetchProfile`/`upsertProfile`/… all call `supabase.auth.getUser()` on every
invocation — after the port, the user id arrives from the Clerk session once per request.
`fetchCompletedMeals` is the union read (`cooking_completions` ∪ `completed_meals`, session
row winning) with the temporary legacy-mirror `legacyKeys` contract from Phase 2.8; the
port must preserve that contract until the mirror is removed, or statistics silently
re-inflate.

### 5.4 `src/lib/auth/api-auth.ts` (94 LOC)
`authenticateRequest(req)` verifies a Bearer against GoTrue and returns `{id}`;
`createServiceRoleClient()`, `isServiceRoleConfigured()`, `isSupabaseServerConfigured()`.
**Replacement:** `authenticateRequest` → `auth()` from `@clerk/nextjs/server`, then resolve
`users.id` from the Clerk subject. The service-role factory is replaced by a server-only
Neon client. Keeping the *function names* lets all seven routes change by one line each.

### 5.5 API routes (7)

| Route | Auth today | Tables/RPC | Notes for the port |
|---|---|---|---|
| `POST /api/analyze-ingredients` | Bearer → GoTrue | none (Gemini) | Only auth changes. Keep retries, model fallback, Zod, size/type limits, stable error codes. `runtime = "nodejs"`, `maxDuration = 30`. |
| `POST /api/account/delete` | Bearer + service role | `auth.admin.deleteUser` → cascade | Clerk delete + one SQL transaction. Preserve the "already gone = success" idempotency. |
| `POST /api/notifications/run` | `CRON_SECRET` Bearer | service role: `notification_prefs` select, `notification_ledger`, `profiles`, both meal tables | Port `pipeline.ts` to SQL; keep `BATCH_SIZE 200`; replace Vercel cron with a Cron Trigger. |
| `POST /api/notifications/check-now` | Bearer + service role | same, single user | Ownership = resolved user id, not a body field. |
| `POST/DELETE /api/notifications/subscribe` | user-scoped client (RLS) | `notification_prefs` update | Must refuse to create a row (preserve "opt-in stays explicit"). |
| `POST /api/notifications/engagement` | user-scoped client → RPC | `mark_notification_engaged` | Same RPC, caller id passed explicitly. |
| `GET /api/notifications/vapid-public` | none | none | Unchanged. |

### 5.6 Store (`src/lib/store/index.ts`, 1246 LOC)
Zustand + `persist` under `ruchi.store.v1`; `partialize` keeps name, inventory, prefs,
history, attention, pausedCooking, notification prefs, nudges, `lastCookedAt`, `localOwner`.
The auth lifecycle (`initAuthListener`, `settleAuth`, 8 s `AUTH_INIT_TIMEOUT_MS`,
`authGeneration` guard, `handleSignedIn` owner-change reset, `syncMeals`) is written against
the *interface* in 5.2, not the SDK. **This is the seam that makes the migration small**;
`sync.test.ts` + `auth-*.test.ts` exercise it with mocks.

`syncMeals` is the most delicate function: union read → `legacyKeys` mirror eligibility
(Phase 2.8 compatibility) → single insert → fresh-meal merge → `recordCookingCompletion`
per new local meal with its session token. All of it survives, because it only calls 5.3.

### 5.7 UI touchpoints
`AuthCard` (auth copy/errors), `WelcomeGate` (only for `recovery` /
`confirmation-required`), `ProfileScreen` (feedback, account deletion, push "Check now",
beta feedback copy "Feedback needs a Supabase-backed account."), `ScanScreen` /
`MealDetailScreen` (`pushLastAction`), `deep-link.ts`, `subscribe.ts`. Five of these reach
`getSupabase()` directly — those leaks must be closed, not translated.

### 5.8 Notifications subsystem
`docs/NOTIFICATION_LAYER.md`, `src/lib/notifications/*` (policy, opportunities, ledger,
pipeline, copy, deep-link, web-push, subscribe), service worker `public/sw.js`,
`web-push` + VAPID env vars, `vercel.json` cron. Ledger dedupe relies on a partial unique
index `(user_id, dedup_key)`. This subsystem is **orthogonal to auth** and only needs a
query-layer port; it is the best candidate to migrate second, behind a feature flag, to
prove the Neon path on a lower-risk surface.

---

## 6. Database inventory (authoritative, from migrations 0001–0007)

### 6.1 Tables (8)

| Table | Key columns | Constraints / indexes | Ownership |
|---|---|---|---|
| `profiles` | `id uuid pk`, `display_name`, `diet_preference`, `cooking_skill`, `fitness_goal`, `preferred_time 10–45`, `budget_preference (50,100,150,200)`, `default_servings 1–4`, `extras jsonb`, `created_at`, `updated_at` | FK `auth.users(id)` cascade; CHECKs on every enum/range | 1:1 user |
| `completed_meals` | `id`, `user_id`, `recipe_id`, `recipe_name`, `completed_at`, `local_date`, `servings`, `protein_g`, `calories`, `cost_inr`, `savings_inr`, `created_at` | idx `(user_id, completed_at desc)`; **append-only, no unique key** (legacy duplicates possible by design) | user |
| `cooking_streaks` | `user_id pk`, `current_streak`, `longest_streak`, `last_completed_local_date`, `updated_at` | FK cascade | user |
| `beta_feedback` | `id`, `user_id default auth.uid()`, `topic` (6 values), `message` 3–1000, `created_at` | idx `(created_at desc)` | user |
| `cooking_completions` | `id`, `user_id`, `session_token`, `session_id`, `recipe_id`, `recipe_name`, `completed_at`, `local_date`, `servings 1–12`, `protein_g 0–500`, `calories 0–5000`, `cost_inr 0–100000`, `delivery_compare_inr 0–100000`, `savings_inr **generated stored** = greatest(0, delivery_compare − cost)`, `created_at` | `unique(session_id)`; CHECK `session_id = 's_' || user_id || ':' || session_token`; 2 indexes | user |
| `notification_prefs` | `user_id pk`, `channels jsonb`, `web_push_subscription jsonb`, `quiet_hours jsonb`, `max_per_week int`, `attention_state jsonb`, `type_prefs jsonb`, `paused_session jsonb`, `kitchen_mirror jsonb` (+ shape check), `last_action jsonb` (+ shape check), `created_at`, `updated_at` | shape triggers; 4 policies | user |
| `notification_send_log` | `user_id pk`, `weeks jsonb`, `updated_at` | **RLS enabled, zero policies, privileges revoked from `authenticated` and `anon`** → service-role only | system |
| `notification_ledger` | `id`, `user_id`, `status`, `opportunity_type`, `dedup_key`, `title`, `body`, `destination`, `recipe_id`, `suppression_reason`, `created_at`, `delivered_at`, `opened_at`, `actioned_at`, `updated_at` | idx `(user_id, created_at desc)`; **partial unique** `(user_id, dedup_key) where dedup_key is not null` | user (SELECT only) |

### 6.2 View (1)
`cooking_stats`: `user_id, meals_cooked, total_saved, last_completed_at,
longest_streak, current_streak`; CTE chain `rec → (0007: completions ⧺ deduped legacy via
`distinct on (user_id, recipe_id, local_date)`) → dated → islands → spans → per_user`;
`security_invoker = true`; `grant select to authenticated`, revoked from `anon`.

### 6.3 Functions (7) and triggers (4)

| Function | Kind | Behaviour to preserve |
|---|---|---|
| `record_completed_meal_day(date)` | SECURITY DEFINER | streak +1 on consecutive day, reset on gap, no-op on same/older day |
| `record_cooking_completion(10 args)` | SECURITY DEFINER | `session_id` derivation, `on conflict do nothing` → `'duplicate'`, streak advanced in the same call; **"inserted" must be tested as `is not true`** (a plpgsql NULL gotcha already documented in 0003) |
| `mark_notification_engaged(uuid, bool)` | SECURITY DEFINER | own-row update only; foreign id = silent no-op |
| `handle_new_user()` | trigger on `auth.users` | creates `profiles` row — replaced by lazy upsert in Neon |
| `validate_notification_channels()`, `validate_notification_type_prefs()`, `touch_notification_prefs()` | triggers on `notification_prefs` | JSONB key whitelist; `updated_at` stamp |

### 6.4 Policies and grants (15 policies)
`profiles` 3 (select/insert/update own), `completed_meals` 2 (select/insert own),
`cooking_streaks` 1 (select own), `beta_feedback` 2, `cooking_completions` 2,
`notification_prefs` 4 (select/insert/update/delete own), `notification_ledger` 1 (select
own). Grants are explicit per role; `anon` gets schema usage only, and select on the view is
revoked from it. **All of this is deleted in the Neon model** and replaced by handler
predicates; the *invariants* (own-row only, append-only history, SELECT-only ledger,
no anonymous access) must be re-proven by tests (§9).

### 6.5 Data-volume dependency
Actual row counts, per-user totals and duplicate counts are **unknown** and cannot be
obtained without connecting to the Supabase project (**Awaiting credentials / approval**).
The Phase 2.7 pre-check queries remain the right instrument; they must be run before any
cutover and their numbers become the reconciliation baseline.

---

## 7. Configuration surface

| Item | Location | Action |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` (7 reads) | `supabase.ts`, `api-auth.ts`, 5 routes/components | remove → `DATABASE_URL` (server), `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` / `…_ANON_KEY` (4 + 4 reads) | same | remove entirely (no browser DB access) |
| `SUPABASE_SERVICE_ROLE_KEY` (7 reads) | `api-auth.ts`, 2 notification routes | remove → server-only `DATABASE_URL`; **no second credential tier** |
| `GEMINI_API_KEY` (8 reads) | `analyze-ingredients` | keep unchanged |
| `CRON_SECRET` (6) | `notifications/run` | keep (now authenticates Cloudflare Cron→Worker) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | `web-push` | keep |
| `NEXT_PUBLIC_PASSWORD_RESET_REDIRECT` | `supabase-auth.ts` | retire (Clerk owns reset URLs) |
| `CLERK_SECRET_KEY` | new | new env (server) |
| `.env.local`, `ruchi.env.local` | local only, gitignored (`git ls-files` shows only `.env.example` tracked) | **not read, not printed** by this audit |
| CSP `connect-src` | `next.config.ts` | replace Supabase origins with Clerk's (§8.6) |
| `vercel.json` cron | repo root | becomes a Cloudflare Cron Trigger; keep a Vercel copy during the rollback window |
| `.vercel/project.json` | local, gitignored | untouched |
| `android` WebView URL | `capacitor.config.ts` | update at cutover, rebuild AAB |
| Generated DB types | none exist | keep hand-written row interfaces; do not add a generator |
| `@supabase/supabase-js` | `package.json` | removed only at Stage 13, after cutover |

---

## 8. Proposed target architecture

```
Browser / Android WebView
  ClerkProvider + useAuth  ──► Clerk (hosted session, email-code or OAuth)
  Zustand + localStorage (guest and signed-in)
        │  same-origin fetch, no Bearer plumbing
        ▼
Next.js 15 on Cloudflare Workers (OpenNext adapter)
  middleware.ts: existing "/" redirect + Clerk session awareness
  Route handlers (Node runtime):
    /api/analyze-ingredients   → Gemini 2.5 Flash (unchanged)
    /api/account/delete        → Clerk delete + SQL cascade
    /api/me/…                  → profile, meals, stats, prefs, feedback
    /api/notifications/…       → pipeline (ported), VAPID, subscribe, engagement
        │  server-only @neondatabase/serverless (HTTP) / Hyperdrive
        ▼
Neon Postgres  ── same tables, functions, view; authorization in SQL predicates
        ▲
Cloudflare Cron Trigger (12:30 UTC) → notifications/run with CRON_SECRET
```

### 8.1 Provider decisions
| Responsibility | Choice | Why this one | Rejected alternatives |
|---|---|---|---|
| DB | **Neon** | serverless Postgres, scale-to-zero, HTTP driver for Workers, branching for migration rehearsal, 1 GB free | Supabase Postgres (the thing being removed); PlanetScale (MySQL, no PL/pgSQL — the streak logic is PL/pgSQL); self-hosted (ops burden) |
| Auth | **Clerk** | prebuilt UI, email-code + OAuth + passwords, server `auth()` for Next, 50k MRU free | Auth.js (no hosted UI/email without extra provider), Neon Managed Better Auth (newer, ties DB+auth, less mature Next support) |
| Compute | **Cloudflare Workers + OpenNext** | user-selected; app is SPA + small Node routes; middleware supported | Vercel (current, retained for rollback); `@cloudflare/next-on-pages` (edge-only, dead end) |
| Storage | **none** | photos never leave the client; `account/delete` already asserts no storage | R2 (unnecessary) |
| Email | **none** | Clerk delivers its own auth mail; the app has no transactional email | Resend (unnecessary until the `email` channel is built) |

### 8.2 Identity mapping (the critical design)
Keep the existing UUIDs as the primary key — never rewrite `user_id` values:

```sql
create table public.users (
  id            uuid primary key default gen_random_uuid(), -- legacy Supabase id for migrated users
  auth_subject  text unique,                                -- Clerk user id ("user_…"), null until claimed
  email         text,
  display_name  text,
  created_at    timestamptz not null default now()
);
```

- Every existing table keeps `user_id uuid references public.users(id) on delete cascade`.
  **No row is rewritten, no FK is dropped/recreated, no stat is recomputed.**
- Each request resolves `clerk_sub → users.id` once (small in-worker cache); unknown subject
  → insert a new `users` row (new sign-ups).
- **Migrated users** are pre-seeded as `(id = old_uuid, auth_subject = null, email = old
  email)` from the auth export. On first Clerk sign-in, verified email claims the row
  (`auth_subject` set once; refuses if already claimed). Ambiguous/duplicate emails go to a
  manual list instead of auto-claiming.
- `profiles.id` continues to equal `users.id` (the 1:1 shape is preserved), or `profiles`
  merges into `users`. **Recommendation: keep `profiles` as-is** to avoid touching every
  read path.
- The browser never sends an identity; handlers use only the resolved id. `session_id` in
  `cooking_completions` becomes `'s_' || users.id || ':' || session_token`, so the existing
  CHECK constraint and dedupe semantics carry over unchanged.

### 8.3 Authentication plan
1. Clerk provider in the root layout (client boundary already exists in `SafeArea`).
2. Guest path untouched: `deriveAuthFlowState` keeps `authenticated` / `unauthenticated`;
   no `<SignedIn>` wrappers around product screens.
3. Password/OTP: **email-code sign-in + Google OAuth** as the default, with password as an
   optional second factor of UX. This sidesteps the bcrypt-migration problem entirely.
   Existing password users are told at first sign-in to use a code or reset.
4. `AuthCard` copy/error mapping updated for Clerk's error codes (§5.2), preserving the
   non-enumerating posture.
5. Account deletion: Clerk `deleteUser` + SQL cascade; same generic responses.
6. Session/token handling for routes: same-origin cookie auth. No `Authorization` header
   plumbing; the `CRON_SECRET` Bearer remains the only header auth.

### 8.4 Data-access plan (server-mediated)
- Delete the publishable-key browser client. `supabase-data.ts` becomes
  `src/lib/api/*.ts` thin client helpers that `fetch("/api/me/…")`, keeping the **return
  shapes** (`DataResult`, `CompletedMealsResult`, `ProfileRow`, `CookingStatsRow`,
  `NotificationPrefsRow`, …) so store and UI compile unchanged.
- ~9 handlers, each ending in SQL with an explicit `$1 = user_id` predicate; `zod` validates
  inputs; `no-store` on personalized responses.
- `recordCookingCompletion` and `recordCompletedMealDay` call the existing PL/pgSQL
  functions with the resolved id instead of `auth.uid()` (add a parameter, or run as owner
  with `set local` role-free `app.user_id`, keeping `SECURITY DEFINER` unnecessary).
- Keep `savings_inr` generated and `session_id` CHECK — the database remains the authority.
- Connection: `@neondatabase/serverless` over HTTP for one-shot queries (recommended by Neon
  for Workers) and **Hyperdrive** if pooled TCP is preferred. Both documented; pick HTTP
  first for simplicity, revisit only if latency demands it
  (<https://neon.com/docs/connect/choose-connection>).

### 8.5 Cron
Replace `vercel.json` with a Cloudflare Cron Trigger at `30 12 * * *` UTC, calling
`/api/notifications/run` with `Authorization: Bearer $CRON_SECRET` (or exporting a
`scheduled` handler). **Not tested**: whether the OpenNext worker can host a `scheduled`
export alongside the fetch handler; the fallback (separate tiny Worker that fetches the
route) is trivial and is the safer plan.

### 8.6 CSP changes
Drop `https://*.supabase.co` and `wss://*.supabase.co` from `connect-src`. Add Clerk's
frontend API origin (`https://<slug>.clerk.accounts.dev` in dev, the production
`clerk.<domain>` / `*.clerk.com` in prod) and `https://challenges.cloudflare.com` if
bot protection is enabled. Clerk's **Frontend API proxy** (`/__clerk`) keeps everything
same-origin and avoids a second CSP change at domain cutover — recommended. `img-src` must
allow Clerk's avatar host if user avatars are ever shown (not needed today).

### 8.7 Exclusions, deliberate
No R2. No Resend. No scan history. No new streaks. No social features. No grocery
integrations. No invasive analytics (the existing local-only `analytics.ts` buffer is left
alone). Photos still never leave the device.

---

## 9. Testing strategy for the migration

Existing: 53 files / 726 tests (`vitest run`), 3 SQL harnesses against real Postgres, 2
notification E2E scripts. All must keep passing, with mock-path edits only.

New coverage required before cutover:

| # | Test | Level | Notes |
|---|---|---|---|
| 1 | Clerk sign-in / sign-out / session restore | integration (Clerk test instance) | **Awaiting credentials** |
| 2 | Guest usage with no Clerk session | component + store | already partly covered by `auth-*.test.ts` |
| 3 | `clerk_sub → users.id` resolution, first-claim, double-claim refusal | unit + SQL | new |
| 4 | Cross-user isolation on **every** handler: user A's cookie cannot read/write B's ids | integration | the RLS replacement proof; must include a body-supplied `user_id` attempt |
| 5 | Completion write: idempotent per session, `'recorded'`/`'duplicate'`, streak advanced once | SQL + handler | mirrors `verify-0007` |
| 6 | Stats view equality with the Supabase view (same fixtures) | SQL | run the existing harness against Neon |
| 7 | Offline cook → reconnect → exactly one server row | store | `sync.test.ts` already models this |
| 8 | Guest→account merge does not duplicate or overwrite | store | `account-switch-isolation.test.ts` |
| 9 | Notification pipeline on Neon (dedupe, caps, quiet hours) | E2E script | port `e2e-notifications.mts` |
| 10 | Account deletion removes every user row | SQL + handler | count before/after |
| 11 | Vision route: retries, 401, 400s, provider codes | route test | existing `route.test.ts` mostly survives |
| 12 | Migration reconciliation: counts + per-user stats equal | SQL | gates cutover |

Isolated test database: a dedicated Neon branch (free plan allows 10 branches/project) —
never production credentials. Tests must be run with the repo's own scripts; no new runner.

---

## 10. Data migration & cutover outline (detailed plan deferred to Stage 4)

1. **Schema:** 0001–0007 replayed onto Neon **verbatim**, except `auth.users` references →
   `public.users`, `auth.uid()` → explicit parameter, and `handle_new_user` dropped. All
   CHECKs, generated column, unique `session_id`, partial unique dedupe index, view and
   streak functions preserved.
2. **Export:** `pg_dump --data-only --schema=public --column-inserts` (or CSV per table) from
   Supabase, plus an auth export (`id`, `email`, `created_at`) via the admin API / CSV —
   **password hashes are not available** (documented limitation, §1).
3. **Transform:** none for user data (UUIDs preserved). `users` seeded from the auth export.
   `notification_send_log` may be dropped if it is historical only — **needs approval**;
   default is to migrate it.
4. **Import:** single transaction per table, FK order `users → profiles → meals →
   streaks → completions → prefs → ledger → feedback`; re-validate
   `unique(session_id)` and the dedupe index (a violation aborts the import, never
   "fixes" data silently).
5. **Reconcile:** per-table counts; per-user `meals_cooked`, `total_saved`, `last_completed_at`,
   `current_streak`, `longest_streak` computed by the **same view** on both sides and diffed
   with zero tolerance (any diff is investigated, not smoothed).
6. **Mirror drift:** while the Phase 2.8 compatibility mirror is still active, the legacy and
   session tables both grow; reconciliation must compare the **union view**, not tables, and
   must be repeated immediately before cutover (§10.6).
7. **Rollback:** Supabase stays authoritative and untouched for the whole window; the app
   can be re-pointed by env + redeploy. Neon data is disposable until cutover is accepted.
8. **Cutover:** freeze writes → final dump/restore → verify → deploy → verify → unfreeze.
   Written and unwritten windows must be stated explicitly; no destructive step is included.

### 10.6 Pre-existing schema uncertainty (must resolve first)
`0007_cooking_stats_dedupe.sql` is **untracked**, and Phase 2.7/2.8 record it as **not
applied to production**. So production may still run the 0003 view, which double-counts a
session + its legacy mirror. Consequences: (a) exported stats may not match the local
harness; (b) reconciliation baselines must be captured from the *live* view, not from git.
**Awaiting approval** to query production read-only, or an owner-supplied `select version`
report.

---

## 11. AI compatibility assessment

| Capability | Reality | Migration impact | Status |
|---|---|---|---|
| Ingredient vision | Gemini 2.5 Flash, server route, retryOptions (3 attempts, 0.4/1.5 s), Flash-Lite fallback on 503, 25 s budget, 12 s per attempt, Zod schema, 8 MB upload, jpeg/png/webp, 512 B min | Only the auth gate changes. Keep `GEMINI_API_KEY` server-only, keep stable error codes, keep `provider-errors.ts` | Completed (inspected) / Not tested (no key in this audit) |
| Image preprocessing | client-side validate + compress, 12 MB in, 1280 px max, data-URL → `File` without `fetch(data-URL)` (CSP workaround documented in `vision.ts`) | none | Completed (inspected) |
| Catalog restriction | model names mapped through `findIngredient`/alias index/`parseIngredientText`; unmapped → `uncertain` for user confirmation; cap 12 | none | Completed (inspected) |
| Recommendations | deterministic engine; AI re-rank stub returns `null` | none — keep the stub so a future model call has a seam | Completed (inspected) |
| Cooking assistant | deterministic curated answers; AI stub returns `null` | none | Completed (inspected) |
| Redis/Puter/other providers | none | none | Completed (verified by dependency + import scan) |

**No AI work is required by this migration.** The only AI risk is a regression in the auth
gate changing scan availability for guests versus signed-in users.

---

## 12. Security assessment

**Current posture (good):** publishable key only in the browser; RLS on every user table;
`security_invoker` view; anonymous has no table access; append-only meals; ledger
SELECT-only with a SECURITY DEFINER writer; `session_id` shape CHECK prevents attaching
another user's id; service role confined to three server modules; CSP denies frames and
sniffs; HSTS; generic, non-enumerating auth errors; no secrets in the client bundle; no
storage objects to leak.

**Risks introduced by the replacement, and their mitigation:**

| Risk | Severity | Mitigation |
|---|---|---|
| RLS is gone; one missing `where user_id = $1` becomes a cross-user leak | **Critical** | one SQL helper that refuses queries without an owner predicate; a route-level test that tries foreign ids on all handlers; code review checklist |
| `DATABASE_URL` leaked into the client bundle | **Critical** | never import the DB client outside `src/lib/db` (server-only module + `server-only` import); no `NEXT_PUBLIC_` prefix; grep gate in CI |
| Clerk session forgery / stale sessions | High | Clerk-managed cookies; `auth()` on every handler; no client-supplied identity ever |
| Password reset/claim phishing at first login | High | email-code first claim only for pre-seeded emails; log claims; manual review list |
| Service-role-style batch reads (cron) touching all users | Medium | read-only query, no writes except ledger settle; `CRON_SECRET` gate kept |
| Account deletion becomes two systems (Clerk + Neon) | Medium | delete both in one handler, idempotent, verify counts; keep the "already gone = success" rule |
| Rate limiting lost with GoTrue's built-in limits | Medium | Clerk has abuse protection; add per-route limits on `analyze-ingredients` (spend) and account deletion |
| CSP regression blocking Clerk | Medium | proxy `/__clerk` same-origin; verify in a real browser before cutover |
| Migration export contains email PII | Medium | handled outside the repo; no dumps committed; temporary files deleted after verification |

**Not tested:** all of the above (read-only phase).

---

## 13. Cloudflare deployment assessment

| Feature used by RUCHI | OpenNext/Workers support | Evidence | Risk |
|---|---|---|---|
| Next 15.5 App Router | ✅ supported (latest minors of 14/15 + all 16) | opennext.js.org/cloudflare | low |
| Client-only screens, no RSC data fetching | ✅ | `page.tsx` returns `null` | low |
| Route handlers, Node runtime (`runtime="nodejs"`) | ✅ | OpenNext runs the Node runtime, not Edge | low |
| `middleware.ts` (edge-default, no Node APIs) | ✅ supported; Node middleware (15.2+) is not | Cloudflare docs | low |
| `next/font/google` (build-time) | ✅ build-time only | layout.tsx | low |
| `/privacy` server route | ✅ | `src/app/privacy` | low |
| Server-side `@google/genai` fetch + `Buffer` | ✅ with `nodejs_compat` | route uses `Buffer.from` | medium (verify bundle) |
| `web-push` (Node crypto/https) | ⚠️ needs `nodejs_compat`; works on Workers historically | `package.json` | medium (verify at Stage 11) |
| Cron | ⚠️ Cron Triggers ≠ `scheduled` in OpenNext worker | no configured worker yet | medium (use the fetch fallback) |
| Worker size | **3 MiB free / 10 MiB paid** | Cloudflare/OpenNext docs | **medium — Next + genai SDK + framer-motion can approach 3 MiB; Workers Paid ($5) is the safe assumption** |
| 10 ms CPU per request (free) | most routes are I/O-bound; Gemini route can't hold a connection on Workers free? | Cloudflare limits | **medium — long upstream waits don't consume CPU, but the 30 s route budget must be validated** |
| CPU-heavy work | none (no image processing server-side) | — | low |
| Capacitor WebView → URL change | must update `capacitor.config.ts` + rebuild AAB | — | low (but app-store release timing) |
| Vercel rollback | keep the Vercel project and cron live during the window | `vercel.json` | low |

**Not verified:** an actual `open-next build` + `wrangler dev` run (not permitted in this
phase; also requires no credentials, so it is feasible at Stage 11). **Awaiting approval**
to add `@opennextjs/cloudflare` + `wrangler` devDependencies.

---

## 14. Service & cost comparison

Current cost is not visible from the repo (Vercel plan and Supabase plan are account-level;
**Awaiting credentials**).

| Service | Role | Free tier (verified Nov 2026) | First paid step | Source |
|---|---|---|---|---|
| **Neon** | Postgres | 100 projects, 10 branches each, **100 CU-hours/project/month**, 1 GB storage/project (20 GB total), 5 GB egress/project/month, scale-to-zero, permanent free plan | $0.106/CU-hour compute | <https://neon.com/faqs/free-plan-limits-and-quotas>, <https://neon.com/pricing> |
| **Clerk** | Auth | Hobby: **50,000 MRU per app**, unlimited apps, prebuilt sign-in/up UI, custom domain | paid tier beyond MRU | <https://clerk.com/pricing> |
| **Cloudflare Workers** | Hosting/API | **100,000 requests/day**, 10 ms CPU/request (wait time excluded), 3 MiB worker, 50 subrequests | $5/mo: no request cap, 10 MiB worker, 30 s CPU | <https://developers.cloudflare.com/workers/platform/limits>, <https://developers.cloudflare.com/workers/platform/pricing> |
| **Cloudflare R2** | Object storage | 10 GB-month, 1 M Class A, 10 M Class B, free egress | $0.015/GB-month | Cloudflare pricing (above) |
| **Resend** | Email | 3,000/month, **100/day**, 3 domains | $20/mo for 50k | <https://resend.com/pricing> |
| **Gemini API** | Vision | current key/plan outside repo | per-token | — |

**Reading of the numbers:** RUCHI's data is tiny (a few thousand rows per active user at
most); Neon Free's 1 GB is years of headroom. 100k Worker requests/day is ~3 M/month, far
above current volume; the binding constraint is the **3 MiB bundle**, not traffic. Clerk's
50k MRU is effectively unlimited for this product. **Target recurring cost: $0**, with
$5/month as the prudent planning number once Workers Paid is on.

R2 and Resend should be **left disabled** — enabling them would add cost and attack surface
for no product benefit.

---

## 15. Risk register

| # | Risk | Likelihood | Impact | Mitigation | Owner decision needed |
|---|---|---|---|---|---|
| R1 | Password hashes unavailable → forced reset for every returning user | Certain | High (churn) | email-code sign-in + Google; in-app notice; keep Supabase auth live during the window | Yes (§18.1) |
| R2 | Ownership predicate missed in a ported handler | Medium | Critical | single SQL helper, cross-user tests, review gate | No |
| R3 | `DATABASE_URL` reaches the browser bundle | Low | Critical | server-only module, `NEXT_PUBLIC_` grep gate, CSP | No |
| R4 | Stats double-count after cutover (0007 not applied in prod, mirror still active) | Medium | High | reconcile on the union view; capture live baseline; apply 0007 before export if approved | Yes (§18.2) |
| R5 | Worker bundle > 3 MiB | Medium | Medium | measure at Stage 11; Workers Paid $5 | No |
| R6 | Cron semantics differ on Workers | Medium | Medium | separate cron worker fetching the route | No |
| R7 | `web-push` incompatible with Workers | Low | Medium | verify early; fallback = move push to a Node host or drop the channel (pref stays stored) | Yes if it fails |
| R8 | Capacitor users stranded on an old URL | Medium | Low | keep Vercel live; coral the new URL in a rebuilt AAB | Yes (release timing) |
| R9 | Email-based account claiming mis-assigns a row | Low | High | one-time claim, verified email, ambiguity → manual list, audit log | No |
| R10 | Migration window writes lost | Medium | High | freeze + final delta + reconciliation gate + rollback | Yes (§18.3) |
| R11 | Test suite loses confidence (mocks mask behaviour) | Medium | Medium | behaviour tests stay at store level; SQL harness runs on Neon | No |
| R12 | Two sources of truth during the bridge (Clerk + Supabase auth) | Medium | High | **no dual-auth bridge**: cutover is a hard switch with Supabase kept only as rollback | Yes (§18.4) |

---

## 16. Sequencing and effort

| Stage | Work | Size | Gate |
|---|---|---|---|
| 1–2 | This audit | done | — |
| 3 | Target architecture sign-off (this §8) | 0.5 d | **approval** |
| 4 | `NEON_DATA_MIGRATION_PLAN.md` (10 sections, real numbers once credentials exist) | 1 d | **approval** |
| 5 | Accounts, free-tier confirmation, env inventory | 0.5 d | **credentials** |
| 6 | **Explicit approval to configure services** | — | **approval** |
| 7 | Neon project + branch, schema replay (0001–0007 adapted), Clerk app | 2 d | — |
| 8 | Clerk auth module + provider + AuthCard mapping; store untouched | 3 d | — |
| 8 | Data layer: 9 handlers, client helpers, delete Supabase browser client | 5 d | — |
| 8 | Account deletion, notification port, cron | 3 d | — |
| 9 | Export → import → reconcile; rehearsal on a Neon branch | 2 d | **approval to touch prod data** |
| 10 | Test suite port + new isolation tests; AI route re-verified | 3 d | — |
| 11 | OpenNext build, `wrangler dev`, CSP, bundle size, cron | 2 d | — |
| 12 | Production cutover | 1 d + window | **separate approval** |
| 13 | Supabase decommission (deps, env, code, docs; archive SQL) | 1 d | **approval + retention window** |

Rough total: **~23 engineer-days** excluding review, store submissions and the retention
window. No calendar commitment is implied.

---

## 17. Deliverable status ledger

| Deliverable | State |
|---|---|
| 1. `SUPABASE_REPLACEMENT_AUDIT.md` | **Completed** (this file) |
| 2. `NEON_DATA_MIGRATION_PLAN.md` | **Not started** — Stage 4, after approval; outline in §10 |
| 3. Target architecture diagram | **Completed** (§8, ASCII) |
| 4. Service and cost comparison | **Completed** (§14, sourced) |
| 5. Supabase dependency inventory | **Completed** (§4, §5) |
| 6. Authentication migration plan | **Completed at design level** (§8.3); implementation **awaiting approval/credentials** |
| 7. Database schema migration plan | **Completed at design level** (§6, §10); **awaiting approval** |
| 8. Data reconciliation strategy | **Completed at design level** (§10.5); live numbers **awaiting credentials** |
| 9. AI compatibility assessment | **Completed** (§11) — corrected the Puter premise |
| 10. Security assessment | **Completed** (§12) |
| 11. Cloudflare deployment assessment | **Completed at documentation level** (§13); **not tested** (no build) |
| 12. Rollback plan | **Outlined** (§10.7); formalised at Stage 4 |
| 13. Testing strategy | **Completed** (§9); **not executed** |
| 14. Supabase decommissioning checklist | **Drafted** (§4 + §16 stage 13); execution **awaiting cutover approval** |

Explicitly **not tested** in this phase: any database connection, any deployed environment,
`npm run build`, `wrangler`, Clerk, Neon, Gemini (no key), push delivery, Capacitor build.
Nothing was installed; `node_modules` is as it was.

---

## 18. Decisions required before implementation

1. **Sign-in method for existing users.** Recommended: Clerk **email-code + Google**, with
   password optional for new accounts (avoids a guaranteed password reset wall). Alternative:
   force a password reset email to every existing user at cutover. *This choice determines
   the AuthCard UX and the support burden.*
2. **Apply migration 0007 to production before the export?** Recommended: yes (it fixes the
   double-counted statistics and makes the baseline reproducible), which means finishing the
   Phase 2.7/2.8 approval path first. Alternative: export from the live 0003 view and accept
   a documented discrepancy.
3. **Cutover window and write-freeze length.** Needed to size the final delta sync and the
   rollback window; also determines how long Vercel + Supabase stay warm.
4. **Scan availability for guests.** Today scanning requires an account (Gemini spend
   control). Keep that, or open vision to guests with a rate limit? This is a product
   decision, not a migration constraint, but Clerk makes it cheap to change — decide now so
   the auth gate is written once.

Credentials needed at Stage 6–7 (none requested now): Neon project + `DATABASE_URL`, Clerk
publishable/secret keys + allowed origins, Cloudflare account/zone + Workers API token, and
(read-only) Supabase project access for the export. **Do not send any of these in chat.**

---

## 19. What this phase did not do

- No application file, migration, test or config was edited.
- No dependency added or removed; no `npm install`; no Docker.
- No connection to Supabase, Neon, Clerk, Cloudflare, Gemini or Vercel.
- No secret, `.env` file or `ruchi.env.local` read or printed.
- No data exported, migrated or deleted; no deployment; no commit or push.
- All 55 pre-existing uncommitted entries are intact.
