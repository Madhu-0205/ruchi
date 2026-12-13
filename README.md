# RUCHI — రుచి

**Don't ask what to cook. Show RUCHI what you have.**
Healthy. Affordable. Simple. Let's cook.

RUCHI is not a recipe database. It turns "I'm hungry but I don't know what to make" into a cooked, high-protein meal — with exact quantities, guided step-by-step cooking, nutrition, and what you saved vs. ordering in.

## Quick start

```bash
npm install
npm run dev
# http://localhost:3000
```

```bash
npm run build           # production build
npm run typecheck       # strict TypeScript check
npm run lint            # ESLint
npm test                # Vitest (1,500+ tests)
npm run verify:household # migration 0009 RLS + idempotency on local Postgres
```

No account is required to cook, plan, or use the grocery calculator. Photo scanning and live Ask RUCHI answers require sign-in because they spend server-side AI quota; both degrade to deterministic, local paths.

## The product loop

INGREDIENTS → DECISION → MEAL → EXACT QUANTITIES → GUIDED COOKING → NUTRITION → SAVINGS → RE-ENGAGEMENT

1. **Home** — add what's in your kitchen (search + quick chips), pick a mood (💪 High Protein, ⚡ Quick…), set time/budget/people — no form feel.
2. **Decision** — exactly 3–4 matched dishes with protein, kcal, cost, time, difficulty and cheeky one-liners.
3. **Meal** — exact quantities for your serving count (2 eggs, 100g paneer, ½ medium onion — never "salt to taste"), dynamic nutrition + cost, substitutions.
4. **Cooking Mode** — full-screen, one step at a time, timer, heat level, LOOK FOR visual cue, contextual help ("How do I know it's ready?").
5. **Done** — "That wasn't a recipe. That was dinner." + what you saved vs delivery, logged to your streak.

## The household layer

The app now carries a real kitchen, not just a recipe choice:

- **Thali home.** A drag/keyboard-accessible top-down table of ten photographed dishes. Selecting a dish synchronises its photo, costs, protein, pantry readiness, missing ingredients and Start / Recipe / Save / Plan / Ask actions.
- **Pantry (`Kitchen`).** Quantities are optional and stay explicitly *unknown* rather than becoming zero. Categories, storage, purchase/expiry dates, price, minimum stock and notes are editable; low stock, expiry and out-of-stock are derived. After cooking, confirmed consumption updates the pantry once via an idempotency key.
- **Grocery calculator.** Three modes: Quick bill (custom lines, pack pricing, discounts), Family month (people × days, per-person and fixed consumption, reserve stock), and Meal plan (recipes × servings). All money is integer paise. Unknown prices stay unpriced; no market price is invented. Confirming a purchase updates spend, pantry and budget once.
- **Planner.** Today / 7 days / month / custom, four slots, guests, locks, leftovers and outside meals. Requests are parsed locally; the plan is priced by the deterministic engine and turns into one consolidated, deduplicated grocery list.
- **Cookbook and builder.** Fourteen editorial chapters over the real catalog, plus a button-driven thali builder with totals and missing groceries.
- **Cooking mode.** Exact quantities, heat cues, named timers, wake lock, read-aloud (Telugu voice when available) and push-to-talk commands (`next`, `back`, `repeat`, `start timer`, `how much water`; Roman-Telugu equivalents are accepted). Every voice action has a touch alternative.

All household engines are pure and tested under `src/lib/household/`; the persisted store is `src/lib/store/household.ts`.

## Stack

- **Next.js 15 (App Router) + React 19 + TypeScript strict**
- **Tailwind CSS v4**
- **Zustand** — client state, persisted to localStorage
- **Zod** — validates every AI payload and the recipe dataset
- **Framer Motion** — small, purposeful motion
- **Lucide** icons

No separate backend beyond Supabase: identity and durable user data live in Supabase Auth + Postgres (RLS), while the responsive working set stays client-side. The store is the seam — swap the sync functions in `src/lib/auth/supabase-data.ts` without touching UI.

## Architecture

```
src/
  app/            App Router entry, single-page experience
  components/     UI kit (chips, buttons, sheets, cards, nav)
  lib/
    ai/           provider abstraction + schema-validated engine
    data/         ingredient catalog + curated recipe dataset (Zod-validated)
    engine/       matching, nutrition, cost, formatting, nudge engine
    store/        client state
    types/        shared domain types
```

- **AI is a service, not the product.** Ingredient photo analysis runs on Google Gemini (`gemini-2.5-flash`) through the server-only route `POST /api/analyze-ingredients` behind a provider-agnostic interface (`IngredientVisionService`) in `lib/ai`. The `GEMINI_API_KEY` lives only on the server — never in the browser. Every capability has a deterministic fallback, so the app is fully functional offline or when the API is unavailable.
- **Nutrition and cost are always labeled estimates.** Values come from per-100g reference tables, never presented as medical or financial facts.
- **Cooking Mode owns the screen.** No nav, no clutter — one instruction, one cue, one timer.

## AI layer

```
src/lib/ai/
  index.ts            public surface — the ONLY module the app imports
  types.ts            provider-agnostic service interfaces
  vision.ts           IngredientVisionService: photo → Gemini server route → validated ingredients
  image.ts            client-side validate/resize/compress before upload
  limits.ts           shared client/server limits (image size, timeouts)
  schemas.ts          Zod contracts — every AI payload is untrusted until parsed
  observability.ts    dev-only lifecycle logs (never images, text, or keys)
src/app/api/analyze-ingredients/route.ts
                      server-only Gemini call: multipart image → structured JSON
```

**Availability:** photo scanning is account-only and degrades to manual text entry when the network, session, or provider is unavailable. The deterministic kitchen, recommendations, nutrition and cooking guidance never depend on the AI provider.

**Vision model: `gemini-2.5-flash`.** Chosen for image understanding, low latency on the critical photo path, and native structured-output support (JSON schema + JSON MIME type), which keeps the ingredient list clean and machine-checkable. The server normalizes every response (trim, lowercase, dedupe, cap at 12) before the app maps names onto its ingredient catalog through the existing alias index.

**Hard rules:** AI output is untrusted — Zod-validated or rejected; detected ingredient names must map to the app's catalog or they surface as uncertain rows the user confirms; nutrition/cost/servings are always computed by the app from reference tables, never generated; analysis failure degrades to the text path ("Tell me what you have") and never fakes results.

## Accounts & cloud sync (Supabase)

Supabase owns RUCHI user identity and durable data; the AI layer (Gemini, server-side) remains **only** an analysis helper — the two are separate concerns and never cross:

```
src/lib/auth/
  supabase.ts         the only module importing @supabase/supabase-js (publishable key only)
  supabase-auth.ts    sign-up / sign-in / sign-out, session restore, auth-state listener
  supabase-data.ts    profiles, completed meals, streak RPC (RLS-scoped; auth.uid() everywhere)
supabase/migrations/
  0001_ruchi_init.sql tables (profiles, completed_meals, cooking_streaks), RLS policies,
                      record_completed_meal_day(date) RPC, signup trigger
  ...
  0009_household.sql  pantry, inventory events, prices, meal plan, grocery lists/purchases,
                      budgets, expenses, cooking sessions, preferences — RLS on every table;
                      unique idempotency keys for purchases, expenses and inventory events
```

- **Anonymous-first, with one deliberate exception.** Kitchen, recommendations, recipes, cooking mode and history all work without an account. Photo scanning requires a free account because the server verifies the caller before spending AI quota; signed-out users are told this up front and can type ingredients instead. Sign-in appears in Profile as "Save your cooking progress". Without Supabase env vars the auth card says accounts aren't set up yet and the manual paths keep working locally.
- **Security.** Row-level security is enabled on every user-owned table with `auth.uid()` policies; the browser only ever holds the publishable key. Streak counts are computed **by the database** via the `record_completed_meal_day` RPC from a local-calendar date — the client can never send a streak number, and same-day repeats are no-ops server-side.
- **Verified against a real Postgres.** `npm run verify:db` and `npm run verify:e2e` apply the migration to a throwaway local database (with a minimal Supabase emulation: `auth.users` + `auth.uid()` from the JWT claim) and assert the security model end-to-end: RLS isolation between two users, anonymous default-deny, streak semantics (first meal, consecutive day, same-day duplicate no-op, gap reset, older-date no-op), and the signup trigger. These verify the SQL and data layer; hosted Supabase auth itself is exercised only once project credentials are configured.
- **Household tables.** Migration 0009 adds only new tables; it never alters 0001–0008 data. Every row is owned through `auth.uid()`, `anon` has no grants, quantities are nullable, and purchase/expense/event idempotency keys make retries safe. `npm run verify:household` applies 0001→0009 to a throwaway local database and asserts RLS, cross-user isolation, anonymous refusal, duplicate rejection and unknown-quantity handling.
- **Migration safety.** Local data is owner-partitioned. When the first account signs in on a device that holds guest records, RUCHI asks before it uploads anything: import them into that account, or keep them on the device. The answer is recorded once, so a later account never adopts the first account's rows and a declined import is uploaded by nobody; a signed-out account's local copy stays parked in its own partition and is never handed to the next account. Cloud meals fill in on new devices, and another user's device data is never pushed into a freshly signed-in account. Sync failures set a gentle `syncError`; `syncNow` retries. (Limitations: anonymous progress migrates only for the same user on the same device — there is no cross-device anonymous transfer — and identity resolution that cannot confirm an account leaves the local partition untouched.)
- **Connectivity.** The app shell is served by Next.js and cloud sync, sign-in and photo scanning require the network. The working set (kitchen, prefs, history, owner partitions) is persisted locally, so a reload on the same device keeps it, but RUCHI is not an offline-first app and the Capacitor shell shows a bundled offline page when the remote origin cannot be reached.

## The streak

Streaks count **consecutive local-calendar days** with at least one cooked meal (`computeStreak` in `src/lib/store/index.ts`): multiple meals a day count once; a day with no meal resets the count; a streak without today's meal still shows while today is open (cook tonight to keep it). It is celebrated once — at meal completion — and summarized in Home/Profile.

## Safety

Raw-meat and egg steps carry explicit safety guidance (no tasting raw egg mixtures, 74°C chicken doneness, cross-contamination). Nutrition is an estimate, not medical advice.
