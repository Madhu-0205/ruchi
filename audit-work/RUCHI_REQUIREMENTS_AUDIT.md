# RUCHI — Requirements Audit

Date: 2026-12-09
Scope: the shipped app in `/Users/madhu/Documents/ruchi` (Next.js 15 App Router, React 19, Tailwind, Zustand, Supabase Auth + Postgres, Gemini server-side).

This audit maps each product requirement to the code that implements it and to the evidence that the requirement is met. Evidence is either a test, a measured browser check, or a screenshot in `audit-work/`. Where evidence is missing, the row says so.

Status legend: **Met** — verified with evidence. **Met with caveat** — works, with a documented limit. **Open** — not met yet.

## 1. Core product requirements

| # | Requirement | Implementation | Evidence | Status |
|---|---|---|---|---|
| R1 | Answer "what can I cook?" from the ingredients at hand | `src/lib/engine/*`, `src/components/screens/HomeScreen.tsx` ("Cook with what you have") | Home at 1440 shows Egg Rice "3/3 core ingredients available" for Eggs + Rice + Onion; `src/lib/engine/__tests__/*` | Met |
| R2 | Show why each dish was picked | `WHY RUCHI PICKED THIS` list in `RecipeCard`/home shelf | Snapshot and `final-1440-home-final.png` show three "Why" lines (uses all 3 ingredients; 10 minutes; ₹16 per serving) | Met |
| R3 | Price every dish per serving with an estimate label | `src/lib/engine/cost.ts`, card `₹N EST.` | Every card carries `₹ … EST.`; `cost>0` filter on the budget shelf | Met |
| R4 | Nutrition per serving with honesty about gaps | `RecipeCard` shows `~` prefix when `nutritionGap` | `~17g / ~474` on Egg Rice plus "Partial estimate — excluded: Mustard seeds, Cumin seeds +3 more (no density on record)" | Met with caveat (see F1) |
| R5 | Telugu and roman-Telugu input | `src/lib/ai/*` language detection, `te` / `te-latin` | Manual scenario C: roman Telugu and Telugu script both detected; Telugu reply shown as "REPLYING IN TELUGU (ENGLISH LETTERS)"; tests in `src/lib/ai/__tests__/ask-ruchi.test.ts` | Met |
| R6 | Ask RUCHI works offline | `src/lib/ai/assistant-fallback.ts` deterministic replies | Tests: `dinner idea`, `i want dinner`, `em cook cheyachu`, `em vandali`, `వండాలి` all answered from the real kitchen; new cases added to the Ask test file | Met with caveat (F2) |
| R7 | Guided cooking with steps, servings and timers | `src/components/screens/CookingMode.tsx` | Manual: step advance, servings sync, timer start/pause/reset; the timer now survives a reload | Met |
| R8 | Resume an unfinished cook | `pausedCooking` in `src/lib/store/*` | Step progress is saved on every step change (not only on Exit) and restored on reload | Met |
| R9 | Allergy gate before cooking starts | `Profile → Allergies`, gate in cooking entry | Manual: Start cooking blocks until allergies are confirmed | Met |
| R10 | Meal planner from one sentence, then a priced shopping list | `src/components/screens/MealPlannerScreen.tsx`, `parsePlanRequest`, `generatePlan` | `final-1440-plan.png`; planner builds 1/7/30/custom plans and exports a grocery list | Met with caveat (F3) |
| R11 | Grocery calculator: quick bill, family month, meal plan | `src/components/screens/GroceryScreen.tsx` | `final-1440-groceries.png`; pack pricing, discount %, CSV/clipboard/share export, saved lists | Met |
| R12 | Household ledger: pantry, prices, expenses, budget | `src/lib/store/household.ts`, `src/lib/household/*`, `supabase/migrations/0010_household_sync.sql` | Local works (budget ₹8,000 left on Home); signed-in sync implemented with a durable queue and atomic purchase writes | Met with caveat (F4) |
| R13 | Accounts, profiles, completed meals, streaks | `src/lib/auth/*`, Supabase migrations `0001`–`0008`, `0009` | `supabase/tests/verify-*.sh` pass locally | Met with caveat (F4) |
| R14 | Web push notifications | `/api/notifications/*`, `src/lib/notify/*` | `verify:notify` exists; delivery needs VAPID keys and is off by default | Met with caveat (F5) |
| R15 | Works on small phones without sideways scroll | responsive layout across screens | DOM check at 320/360/375/390/768/1440: `documentElement.scrollWidth === window.innerWidth` on Home, Discover, Kitchen, Profile, Grocery, Planner, Ask | Met |
| R16 | No dependency on a live AI key for normal use | fallback layer + friendly scan error | Scan without `GEMINI_API_KEY` shows an unavailable message and manual entry continues | Met |

## 2. Findings

### F1 — Partial nutrition is shown with a tilde, not resolved (Medium, open by design)
Several dishes have ingredients with no recorded density or piece weight (noodles, milk, oil, curry leaves). Adding those densities broke 11 evidence-policy tests, so the code was reverted and cards now say `~`. Result: "Chilli Garlic Maggi" reads `~0g protein / ~14 kcal / ₹2`, which is arithmetically consistent with the recorded evidence but looks wrong to a user.
Recommendation: add a curated piece-weight and density set with its own fixture, then update the affected policy tests deliberately.

### F2 — Offline Ask answers route the user instead of ranking (Low, documented)
For "what can I cook" phrasings, the fallback says "Open Home and RUCHI will rank…". This is honest offline behaviour and the real ranking exists on Home, but a user who stays in the dialog gets a pointer, not a list.
Recommendation: let the fallback call the same engine function the Home shelf uses.

### F3 — Planner needs a network/AI round trip for free-form sentences beyond the offline parser (Low)
`parsePlanRequest` handles the common shapes offline; other phrasings rely on the model. With no key, unusual sentences fall back to a default plan.
Recommendation: keep the offline parser as the contract and grow its fixtures.

### F4 — Household cloud sync (Medium, hosted verification open)
Pantry, prices, expenses, grocery lists, meal plans and budget now sync for a signed-in account:
- guest edits stay in `ruchi-household-v1` and are never uploaded;
- an account uses `ruchi-household-v1:user:<id>`, so two accounts on one device cannot read each other's ledger;
- the first account to sign in on a device adopts the guest ledger once (copy first, then clear the guest copy); a later account gets its own partition and cannot send the first account's queue;
- every edit is queued in a durable per-owner outbox and removed only after the server acknowledges it;
- a purchase is applied by one database transaction (`apply_household_purchase`) that writes the purchase, its expense and the stock increase exactly once; a retry returns `duplicate`;
- pantry writes carry the client timestamp and an older write cannot overwrite a newer one; list deletes are tombstones; the meal plan is replaced as one snapshot so deletions propagate.

Evidence: `verify:household-sync` 15 PASS / 0 FAIL against local Postgres, and six client tests in `src/lib/household/__tests__/sync.test.ts` that simulate two profiles on one account (2 kg rice, ₹120, ₹880 left; retry; offline reload; delete; isolation).
**Open:** the two-real-browser run against a hosted/staging project was not possible — no authorised test account was supplied and no local Supabase Auth stack is installed. Concurrent offline purchases of the same ingredient from two devices resolve last-writer-wins for the pantry quantity; the purchase, expense and transaction rows remain exactly-once.
Recommendation: wire the store to the `0009` tables with an owner-keyed sync and a local-first queue.

### F5 — Push delivery is unconfigured in this environment (Low)
VAPID keys are unset, so the Profile toggle only stores a preference. `CRON_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` are also unset here.
Recommendation: set the three keys in staging and run `npm run verify:notify`.

## 3. Checks run for this audit

| Check | Command | Result |
|---|---|---|
| Typecheck | `npx tsc --noEmit` | 0 errors |
| Lint | `npx next lint` | 0 errors, 0 warnings |
| Tests | `npx vitest run` | 1552 passed, 1 skipped, 101 files |
| Production build | `npx next build` | exit 0, 10 static pages, shared JS 103 kB |
| Household schema | `npm run verify:household` | 41 PASS / 0 FAIL |
| Household sync (0010) | `npm run verify:household-sync` | 15 PASS / 0 FAIL |

The one skipped test is `src/lib/ai/__tests__/live-inference.smoke.test.ts`. It uses `describe.skipIf(!LIVE)` and needs live Gemini credentials. It is skipped on purpose, not failing.

## 4. Requirement gaps that remain
1. Household sync is implemented and verified locally, but the hosted two-profile run is still open (F4).
2. Nutrition gaps are labelled, not filled (F1).
3. Push delivery is unconfigured here (F5).
4. No offline ranking inside the Ask dialog (F2).
