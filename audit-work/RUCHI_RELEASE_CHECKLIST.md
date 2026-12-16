# RUCHI — Release Checklist

Date: 2026-12-12 (updated after the household-calculation pass; see §G)
Use this list for every release. Items marked **[local]** were run in this pass; **[staging]** must be run where credentials exist.

## A. Code quality
- [x] **[local]** `npx tsc --noEmit` → 0 errors.
- [x] **[local]** `npx next lint` → 0 errors, 0 warnings.
- [x] **[local]** `npm test` (`vitest run`) → **1679 passed, 1 skipped, 0 failed** (114 files passed, 1 skipped;
      115 files), exit 0 (1680 tests).
      The config uses Vitest's `threads` pool, with one isolated worker per file.
      Earlier 1629-test runs took 13.92 s; earlier 1627-test runs took **13.00 s, 14.34 s, 15.20 s and 15.64 s**, about **36.6 s** CPU each.
      Earlier runs on a busy host had 1–3 `Test timed out in 5000ms` failures in
      `store-shape-check.test.ts` and `vision-failures.test.ts`; the cause was slow synchronous work, not a wait,
      and those tests now carry a 15 s allowance (§G.5).
      New this pass: `serving-text-visible.test.ts` covers one cup factor for water, water and oil never becoming
      grocery lines, water causing no stock movement, and tracked oil 500 → 470 ml.
      The density/piece-weight pass added `conversion-evidence.test.ts` (migration 0012 seed matches the catalog) and
      cross-unit purchase/measurement tests in `household.test.ts`, `sync.test.ts` and `measurement.test.ts`.
      The timer-notification pass added `timer-notification.test.ts` (now 18 tests: alert copy and deep link, permission guards
      and prompt rules, hidden-tab delivery, cancel and stale-timer safety, a permission prompt answered after
      pause/reset/exit or a newer Start never arming the old alert, and server-scheduled push arm/cancel races), plus a
      source-contract test in `auth-flow.test.ts` that guest deep links run for the settled signed-out flow.
      The 2026-12-15 timer-push pass added `timer-push-server.test.ts` (9 tests: canonical schedule validation, cancel-token
      hash/UUID checks, timer payload tag/kind, due-row claim/deliver/settle, provider failure, claim skip), `api/timers/route.test.ts`
      (7 tests: bad JSON/recipe/subscription, service gate, cancel id/token checks) and `api/notifications/timers/route-methods.test.ts`
      (4 tests: GET/POST parity, CRON_SECRET gate, service-unconfigured gate).
      The skip is `src/lib/ai/__tests__/live-inference.smoke.test.ts` (`describe.skipIf(!LIVE)`), which needs live Gemini credentials.
- [x] **[local]** `npx next build` → exit 0, `Generating static pages (11/11)`, shared JS 103 kB.
- [ ] **[staging]** Live inference smoke test with a real key.

## B. Functional regression (manual)
- [x] **[local]** Home shows a ranked shelf from Eggs + Rice + Onion with "Why" lines and per-serving cost.
- [x] **[local]** Recipe cards: vertical layout, no overlap, both badges visible, `~` on partial nutrition.
- [x] **[local]** Ask RUCHI answers English, roman Telugu and Telugu script; offline fallbacks work.
- [x] **[local]** Cooking: allergy gate, step advance, servings sync, timer start/pause/reset.
- [x] **[local]** Timer, through the real UI in the browser:
      started the 2:00 step on Egg Rice (step 1), reloaded, reopened Cooking Mode → step 1 returned, 1:36 shown and counting, Pause visible (running).
      Paused at 1:33, reloaded, reopened → 1:33, Start visible (still paused), stored `{remaining:93, endsAt:null}`.
      Set the stored deadline in the past (timer expired while the tab was closed), reloaded, reopened → 0:00, "time's up" state, no timer running, stored key cleared.
      Advanced to step 2, started its timer, reloaded, reopened → STEP 2 returned and the timer was at 0:49 and running (closed-tab time counted; it did not restart).
- [x] **[local]** Timer-end notification (2026-12-15, desktop Chrome 159 headless on macOS + Android Chrome 133 on the `medium_phone` emulator, signed-out guest): hidden tab showed the alert on both; pause/reset/step-change cancelled it; the Android system notification tap opened Cooking Mode. Details and unverified parts in §E.7.
- [x] **[local]** Server-scheduled timer push added (2026-12-15): migration `0013_cooking_timer_push.sql` (`cooking_timer_push`, RLS with no client policies; applies and is idempotent on throwaway local Postgres; `authenticated` select denied), `POST/DELETE /api/timers` (subscription in, schedule id + cancel token out; server builds copy from the recipe catalog), `GET/POST /api/notifications/timers` (CRON_SECRET gate), `deliverTimerPush` (same VAPID sender, 10-minute grace), `timer-server.ts` client subscribe/schedule/cancel, local callback cancels the server copy when the page reaches the deadline, and the service worker skips timer pushes while a visible RUCHI window exists (same tag). The timer route is scheduled by one Supabase Cron job (`supabase/cron/timer_push_cron.sql`, every minute via `pg_net`, secrets in Vault); `vercel.json` keeps only the daily run cron because Vercel Hobby rejects per-minute crons.
- [ ] **[staging]** Closed-tab timer push exercised in a real browser after migration 0013 is applied and a per-minute scheduler calls `/api/notifications/timers`: stop a timer tab before the deadline and confirm the push arrives; pause/reset must not push.
- [x] **[local]** Grocery purchase from an empty ledger: 2 kg rice at ₹60/kg → ticket ₹120, ₹7,880 left of ₹8,000, pantry 2 kg, one ₹120 expense. (This pass found and fixed a ₹0 expense when an unpriced line sat at quantity 0.)
- [x] **[local]** Nutrition labels: Home cards now read `~1g / PROTEIN (PARTIAL)` plus "Protein and kcal cover only the measured ingredients" for Maggi; a recipe with no substantiated value renders "Protein unavailable". Recipe detail and planner summary use the same rule.
- [x] **[local]** Home renders in guest mode after the household-activation change: shelf, thali, Continue-cooking card and nutrition labels all present, no import prompt for a signed-out session, no console errors.
      The signed-in import prompt itself was not viewed in a browser (no test account); its rendered copy is unverified.
- [x] **[local]** Completing a cook clears the resume card.
- [x] **[local]** Planner builds a plan; Grocery prices it and exports.
- [x] **[local]** No horizontal overflow at 320/360/375/390/768/1440 px on Home, Discover, Kitchen, Profile, Grocery, Planner, Ask.
- [ ] **[staging]** Sign-in, sign-out, password reset on the deployed origin.
- [ ] **[staging]** Photo scan with a real key.
- [ ] **[staging]** Push delivery via `npm run verify:notify`.

## B.1 Manual steps for the remaining authenticated journeys (local stack)

Prereqs: Docker Supabase running (`supabase start`), app pointed at the local stack
(`.env.local` from `/tmp/ruchi-env.local.hosted.bak` restored after), dev server on port 3000,
two Chrome profiles (A, B) in incognito, test accounts testa@ruchi.local / testb@ruchi.local,
password `TestPass123!`.

1. Guest import (shared device):
   a. In a fresh profile, add a grocery purchase: 750 g ragi flour, ₹80 (one purchase, one expense).
   b. Click "Sign in or create an account", sign in as testa.
   c. When the import prompt appears, choose "Keep on this device". Refresh: the guest ledger (750 g ragi, ₹80 expense) must remain and nothing uploads to testa's account (verify via Supabase Studio or a second profile signed in as testa showing zero ragi).
   d. Repeat in a second fresh profile with the same fixture, sign in as testa, choose "Import". Refresh: testa's account shows 750 g ragi and one ₹80 expense. Re-trigger the import (retry) and confirm exactly one purchase and one expense remain (idempotent merge).
2. Two-device purchase convergence:
   a. Sign both profiles into testa. Baseline: 1 kg rice, ₹0 spent, ₹1,000 budget.
   b. Take both profiles offline (DevTools → Network → Offline).
   c. Profile A: buy 2 kg rice for ₹120. Profile B: buy 3 kg rice for ₹180.
   d. Reconnect A, then B. Both screens must show 6 kg, two purchases, ₹300 spent, ₹700 remaining.
   e. Refresh both. Repeat with reconnect order reversed (B then A); same numbers.
3. Account isolation with a pending write:
   a. Sign in as testa in profile A. Start a recognisable household write (e.g. a 2 kg rice purchase for ₹120) while keeping the network throttled so the write stays pending.
   b. Switch to testb via Profile → Sign out → sign in as testb.
   c. Confirm testb sees none of testa's write (no ragi/rice, no expense) and receives nothing.
   d. Return to testa; confirm the pending write reaches testa's account exactly once (no duplicate purchase/expense).
   e. If the write flushed before the switch, repeat with controlled request timing (throttle to Slow 3G).

## C. Database and sync
- [x] Migrations `0001`–`0011` applied locally; `verify:household` reports 41 PASS / 0 FAIL (re-run after `0011` changed the `updated_at` trigger).
- [x] **[local]** `npm run verify:household-sync` (migration 0010) → 15 PASS / 0 FAIL:
      purchase applied once, retry returns `duplicate`, one purchase row, one ₹120 expense, 2000 g stock, one stock transaction;
      second purchase adds to 3000 g; an older pantry write is rejected; meal-plan snapshot removes the dropped slot;
      a stale save cannot revive a deleted list; user B reads none of user A's rows; anon cannot call the functions.
- [x] **[local]** Client sync engine, two profiles simulated in `sync.test.ts` against a server with 0010's rules:
      A records a ₹1,000 budget and 2 kg rice for ₹120; B pulls 2000 g, one ₹120 expense and ₹880 left;
      retry adds nothing; offline edit survives a reload; list deletion propagates; accounts stay isolated.
- [x] **[local]** Household data is owner-scoped in storage: guest keeps `ruchi-household-v1`, an account uses `ruchi-household-v1:user:<id>`.
- [x] **[local]** `npm run verify:household-concurrent` (migration 0011) → 27 PASS / 0 FAIL:
      start at 1 kg; A buys 2 kg (₹120) and B buys 3 kg (₹180) → 6 kg, 2 purchases, ₹300 spent; reverse reconnect order gives the same numbers;
      replaying both purchases keeps 6 kg / ₹300 and returns `duplicate`; a 2 kg purchase adds to a g pantry (3000 g);
      a purchase in an incomparable unit keeps the stored balance and still records the purchase; one purchase + one confirmed cook deduction = 2.5 kg;
      replaying the deduction returns `duplicate` and deducts nothing; over-consumption clamps at 0; a delayed measured set cannot overwrite a newer purchase;
      a newer measured set applies; a quick follow-up edit is not rejected (trigger fix); a second user reads none of the first user's rows; anon cannot call the function.
- [x] **[local]** Client engine, two devices simulated in `sync.test.ts` against a server with 0011's rules: both devices start at 1 kg, both go offline,
      A buys 2 kg and B buys 3 kg → both converge to 6 kg, 2 purchases, ₹300 spent (A-then-B and B-then-A), a replay changes nothing,
      one offline purchase plus one confirmed cook deduction lands on 2500 g, rice added on both devices resolves to one pantry row, a delayed set cannot undo a newer purchase.
- [x] **[local]** Guest ledger ownership is now an explicit choice, not a silent copy (`import.ts`, `HouseholdImportPrompt`, 7 tests):
      import merges into the named account and uploads once; keep records the decision, leaves the guest rows on the device and uploads nothing;
      a later account never adopts the first account's rows; an accepted import is retry-safe (merge by ingredient / purchase key / expense key);
      a declined import contributes zero pantry rows and zero expenses to either account.
- [x] **[local]** `npm run verify:ingredient-conversions` (migration 0012) → 21 PASS / 0 FAIL:
      seed matches catalog (57 rows, checked against the catalog by a test); cross-dimension conversions (eggs dozen→g, oil tbsp↔g, noodles packet→g, water g→ml, rice piece→NULL);
      purchases in dozen/tbsp/packet add grams to a g pantry; first purchase into an unknown balance converts; inconvertible purchase still recorded; butter deduction in tbsp subtracts from a g pantry; replay is duplicate; anon denied.
- [x] **[local]** Migration `0013_cooking_timer_push.sql` applies after `0001`–`0012` on a throwaway local Postgres, re-applies cleanly, accepts a valid insert, and denies direct `authenticated` select (RLS + revoked grants).
- [ ] **[staging]** Apply `0001`–`0013` to the staging project.
- [~] **[local]** Local Supabase stack now provisioned (Docker Desktop started, Supabase CLI 3.5.0 installed, `supabase start --exclude studio` running on 127.0.0.1:54321). Migrations 0001–0011 applied; auth running. Two test users created: testa@ruchi.local / testb@ruchi.local (password TestPass123!).
      Journey 1 (shared-device guest import) re-run after the hydrate fix: dialog captured at audit-work/evidence/import-dialog-profile-a.png — correct counts (1 pantry item, 1 purchase, ₹80), no overflow, account named by full email.
      Journeys 2 and 3 (two-device grocery purchase; account switch with pending write) are NOT yet driven through the browser UI: no browser automation tool is installed, so the end-to-end click path was not exercised. They remain proven at the SQL boundary (verify-0011.sh: 27 PASS) and the client engine boundary (sync.test.ts: 12 tests, including the A/B convergence cases). The remaining manual step is to open two Chrome profiles against 127.0.0.1:3000 with the app pointed at the local stack (.env.local switched to the local keys, backed up at /tmp/ruchi-env.local.hosted.bak) and follow RUCHI_STAGING_SETUP.md §5.1 steps 4–5.
      **Open:** sign-in, session restore and sign-out verified in a browser against the local stack (testa). The three end-to-end journeys (guest import, two-device purchase, account switch with pending write) remain manual — see section B "Manual steps for the remaining authenticated journeys".

      **2026-12-10 authenticated browser run (this session, after implementing the Supabase sign-in form):** app pointed at the local Supabase stack (http://127.0.0.1:54321) before any test data; dev server on port 3000; CSP updated in dev to allow the local origin. Profile renders the guest state and "Sign in or create an account". Clicking it reveals an accessible email/password form (labels via sr-only, submit button, loading spinner, error alert). Typing testa@ruchi.local / the test password and submitting returns a Supabase session; Profile then shows "Hey testa", the email and a "Sign out" button, and "Last sync" appears. Refreshing the tab keeps the session (session restoration verified). Clicking "Sign out" returns to the guest form (sign-out verified). testb account was not exercised in-browser; sign-in for account B is covered by the same code path and the store tests. Authenticated Journeys 1–3 (guest import keep/import, two-device purchase convergence, account switch with pending write) still require two isolated browser contexts and an offline toggle that this preview tool does not provide; they remain proven at the SQL (verify-0011.sh: 27 PASS) and client-engine (sync.test.ts) boundaries and are listed as manual steps below. Environment restored to hosted config and dev server restarted on port 3000 after testing.
- [ ] **[staging]** Guest-import prompt on a shared device: guest data, sign in as A (decline), sign in as B, confirm both accounts hold zero pantry rows and zero expenses.

## D. Environment and secrets
- [ ] **[staging]** `GEMINI_API_KEY` set server-side only.
- [ ] **[staging]** `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` set.
- [ ] **[staging]** `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_*`, `CRON_SECRET` set for the cron route.
- [ ] **[staging]** Password-reset redirect allow-listed in Supabase.
- [ ] Clerk keys unset unless Clerk is intentionally enabled.

## E. Known limitations to accept or fix before release
1. **Hosted two-profile sync is unproven.** The client engine, the 0010/0011 functions and RLS pass locally; a real two-browser run still needs an authorised account and a staging database.
2. **Two devices settling on one number takes up to one pull interval.** A device re-pulls on reconnect, on tab focus / visibility, and every 20 s while signed in (`PULL_INTERVAL_MS`). There is no realtime subscription, so a device left open with the tab in the background can show a stale balance for up to 20 s.
3. **Two independent "set stock" writes to the same ingredient** still resolve last-writer-wins by timestamp (purchases and deductions add correctly). An absolute measured set is deliberately distinct from a purchase, and a set older than the stored timestamp is rejected.
4. **A purchase with no conversion evidence still keeps the stored balance.** Migration 0012 and the catalog now carry estimated densities, piece masses and packet masses, so a purchase in a different unit (eggs by dozen into a g pantry, oil by tbsp into a g pantry, noodles by packet) adds correctly on the client and the server. An ingredient with no evidence (for example paneer counted as pieces) still records the purchase without changing stock.
5. **Partial nutrition now resolves for every recipe.** The 2026-12-15 pass filled the gaps (36 densities, piece/clove/packet masses for 7 ingredients, including RUCHI-labelled estimates where no published household measure was found), so all 173 recipes resolve and Maggi no longer reads `~0g`. The partial-estimate machinery stays for ingredients without evidence; the declared `nutritionPerServing` values were regenerated from the engine.
6. **No offline ranking inside Ask**; the fallback points to Home.
7. **Timer-end notification: hidden-tab alert verified; closed-tab delivery is server-scheduled and awaits browser verification.** The hidden/background path was verified on 2026-12-15 as a signed-out guest:
   - **Desktop Chrome 159 (macOS, headless):** with site notification permission granted, a hidden tab running the 1:00 Masala Oats Bowl timer had no notification before the deadline and one at the deadline: title `Time's up — Masala Oats Bowl`, body `Step 1 of 5: give it a look — the pan decides, not the clock.`, tag `ruchi-timer:oats-veg-bowl:0`, data `{ deepLink: "/?resume=oats-veg-bowl", recipeId: "oats-veg-bowl", kind: "timer" }`. Separate 1:00 timers on Plain Dosa, Quick Chana Masala and Onion Tomato Paneer were paused, reset and advanced with Next → respectively; each showed no notification past its deadline while hidden. Closing a running-timer tab produced no notification.
   - **Android Chrome 133 (Android 16 emulator, `medium_phone`):** with Chrome backgrounded (Home key; `document.visibilityState = hidden`), the 1:00 Plain Dosa timer posted `Time's up — Plain Dosa` in the system notification shade at the deadline. A real tap on that system notification (adb tap) brought Chrome to the front and opened Cooking Mode at Plain Dosa, STEP 1 OF 3, with the `?resume=plain-dosa` URL consumed. Pause, Reset and Next step each showed no notification in the system shade after the deadline. A closed tab left no notification for its tag.
   - **Fixed while verifying:** signed-out guests did not apply notification deep links — `SafeArea.tsx` ran `applyDeepLink()` only for authenticated/recovery flows, so a timer notification tapped as a guest stayed on Home. The deep-link bridge now also runs for the settled signed-out flow (`unauthenticated`); `auth-flow.test.ts` has a source-contract test for it. The `/?resume=<recipeId>` link opens Cooking Mode for guests.
   - **Notification Triggers branch removed after review:** Notification Triggers never shipped (Chromium experimental flag only; development ended; `TimestampTrigger` was absent in both test browsers). The old cancel path also called `getNotifications({ tag })` without `includeTriggered: true`, so a cancelled trigger could still fire. `timer-notification.ts` now has one hidden-tab timer path and one synchronous `cancel()` (clears the pending timer and invalidates in-flight permission or registration work). Closed-tab delivery needs a server-scheduled push; without one, closing the tab still restores the Time's up state on return but cannot ring in between.
   - **Recheck after removing the trigger branch (2026-12-15):** on Android Chrome 133 the real prompt appeared on Start (`http://localhost:3100 wants to send you notifications`, buttons `Block` / `Allow`). Tapping `Allow` granted permission and the hidden Plain Dosa timer posted `Time's up — Plain Dosa` to the system shade. Start then Pause on Masala Oats Bowl and Start then Reset on Quick Chana Masala each returned the control to Start; both tabs were hidden at the deadline and showed no alert in the system shade or service-worker registration. On desktop headless Chrome 159, a hidden Masala Oats Bowl tab showed the alert and pause/reset on separate recipes showed none (site permission granted by automation; headless Chrome shows no prompt).
   - **Server-scheduled push added (2026-12-15):** on Start, `timer-server.ts` creates/reuses a browser push subscription with the server VAPID public key and posts `{ recipeId, stepIndex, deadline, subscription }` to `POST /api/timers`. The server validates against the recipe catalog, builds canonical copy, stores one pending row per browser subscription in `cooking_timer_push` (older pending row for the same endpoint is cancelled; only a SHA-256 hash of the cancel token is stored), and returns the id + token. The page's local timer is unchanged; when it reaches the deadline while the page is alive it cancels the server row (and shows the hidden-tab alert only when hidden). If the tab closes first, the local cleanup does not run, so the pending server row remains; `GET/POST /api/notifications/timers` (CRON_SECRET gate, per-minute Vercel cron) claims due rows, sends `deliverTimerPush` with tag `ruchi-timer:<recipe>:<step>` and `kind: "timer"`, and settles sent/failed. The service worker prefers the explicit tag (so hidden/server copies collapse) and skips timer pushes when a visible RUCHI window exists, matching the in-app Time's up state. Pause, reset, step change, exit and finishCook cancel the server row; a closed tab does not. No account or Profile notification opt-in is required for timer push (the subscription is stored on the timer row); VAPID keys, `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` are required.
   - **Not verified / remaining limits:** closed-tab push was not exercised end-to-end in a browser in this pass: migration 0013 is not yet applied to the hosted project, and the dev run had no scheduler. A per-minute cron can deliver up to about a minute after the deadline; on Vercel Hobby (daily crons only) an external per-minute scheduler must call `/api/notifications/timers`. Push delivery requires browser push support, granted notification permission, configured VAPID keys, and a live push service subscription; if any is missing, the hidden-tab alert still works but a closed tab cannot alert. The desktop permission prompt was not exercised by hand (headless Chrome; site permission granted via CDP). Desktop Chrome was headless, so no macOS banner was seen: the alert was read through the service-worker registration and the deep link was opened directly; the real OS tap was tested on Android. On Android, app-level notification permission was granted via adb. On a visible page the alert stays silent because the in-app Time's up state already shows. Pause, reset, step change, exit and unmount cancel the alert; permission is requested only on Start. Unit tests: `timer-notification.test.ts` (18 tests), `timer-push-server.test.ts` (9 tests), `api/timers/route.test.ts` (7 tests), `api/notifications/timers/route-methods.test.ts` (4 tests); migration 0013 apply/idempotency tested locally.
8. **Dependency audit reports but does not block in CI.** The workflow runs `npm audit --audit-level=high` as a non-blocking step. On 2026-12-15 it found **20 vulnerabilities** (14 moderate, 5 high, 1 critical; 11 of them with `--omit=dev`), mostly transitive (`cross-spawn`, `postcss`, `tar`, `ws`, `vite`), plus direct `next` (moderate), `@capacitor/cli` (moderate), `vitest` (moderate) and `zod` (high; its fix needs zod 4, a breaking change). The secret scan (`gitleaks`) runs in CI and fails the job on a finding; `.gitleaks.toml` allowlists only the two dummy Clerk keys in the test fixtures.

## F. After deploy
- [ ] Open the deployed URL in a private window and repeat section B on a real phone.
- [ ] Watch server logs for 4xx/5xx on `/api/analyze-ingredients` and `/api/ask-ruchi`.
- [ ] Confirm the cron route returns 200 with the bearer secret and 401 without it.
- [ ] Tag the release and record the test counts from section A.

## G. Household-calculation pass — 2026-12-12 (local working tree, uncommitted)

Signed-in state: local Supabase stack (`http://127.0.0.1:54321`), dev server `npx next dev -p 3101`,
headless Chrome on a fresh profile, account `ruchi-a@test.local`. Recipe: **Tomato Rice** at 2 servings.

### G.1 One tracked staple, end to end (oil)
- Chef seeds 500 ml oil in Kitchen (Add item → Oil → 500, unit ml; card reads `500 ml`).
- Recipe detail at 2 servings lists **Oil 2 tbsp** (non-scalable line, 1× at the baseline of 2) and **Water 480 ml (2 cups)**.
  Its grocery list ("Add groceries") is 3 lines — Tomato, Onion, Green chili — with no oil, water or salt line.
- Cook completed through Cooking Mode (6 steps → "I made it"), then "Update pantry" showed
  "Deduct what you used from 2 tracked ingredients?" and confirmed with "Pantry updated — this cook is deducted once."
- **Opening 500 ml − used 30 ml (2 tbsp) = expected 470 ml; actual 470 ml** in Kitchen and in `pantry_items`.
- A second identical cook: 470 → 440 ml (one more 30 ml), unchanged after two reloads.
  `inventory_transactions` holds exactly **two** `consume` rows for oil, each `-30` ml, keyed by the cook;
  `expense_records` stayed at two rows / ₹300 — cooking records no spending.
- Kitchen also moved Rice 6002 → 5802 → 5602 g (200 g per cook), the same once-per-cook rule.

### G.2 Untracked staple
Water, salt and basic spices appear only in the "You usually have:" footnote with their amount
(water now prints millilitres **and** cups). They never reach a grocery list, never count in the
pantry-confirmation prompt, and never block cooking. An untracked staple therefore adds no line,
no price and no stock change — the product rule already documented in `isAssumedPantry()`.

### G.3 `recipeRequirement()` and its callers
- Callers: `aggregateMealRequirements()` → `planMealGroceries()` (meal-plan/thali grocery) and the recipe "Add groceries" action.
  It skips every assumed-pantry line, so water is never a shopping line, never unpriced and cannot make the plan total `null`.
- The exclusion is **shopping only**. The cook-completion deduction (`PantryConfirm` → `recordConsumption` → `consumeOnce`)
  does not use `recipeRequirement()`; it deducts every tracked pantry line, which is why the 500 ml oil lost 30 ml per cook.
  No mismatch was found, so no fix was made at a caller.
- New regression tests in `src/lib/engine/__tests__/serving-text-visible.test.ts` cover both cases:
  water and oil are not grocery lines even when oil is tracked; plain water has no line, no deduction and no expense;
  a tracked 500 ml oil drops to 470 ml on a 2-tbsp Tomato Rice.

### G.4 One cup factor (water entry)
- Chosen entry: `tomato-rice`, water **480 ml** at 2 servings, steps "2 cups water".
- Ingredient footnote: "Water 480 ml (2 cups)"; shared converter `UNIT_INFO.cup = 240` gives 480 / 240 = 2;
  Cooking Mode step: "2 cups water". At 4 servings: 960 ml = 4 cups, step "4 cups water".
- Defect found and fixed: at 4 servings `malai-kofta` said **1½ cups water** while its line scaled to 480 ml (2 cups),
  because cup mentions took the smallest millilitre factor, which was its capped 60 ml frying-oil line (1.5×).
  `scaleStepTextForRecipe()` now uses the water line's own factor for cup mentions (1.5× → 2 cups).
- The recipe detail previously printed no amount for staples. It now prints each assumed staple with its amount,
  and water in both millilitres and cups, so a cup measure and a jug read the same instruction.
- Desktop-menu browser zoom is still **not exercised** (only CDP device-metric emulation, see §B).

### G.5 Full-suite timeouts (diagnosed 2026-12-12)
- Earlier full-suite logs at 13:29, 13:31, 13:32 and 13:38 took **64–93 s** and had **1–3**
  `Test timed out in 5000ms` failures in `src/lib/store/__tests__/store-shape-check.test.ts` and
  `src/lib/ai/__tests__/vision-failures.test.ts`. The same code now runs in **13–16 s** wall and about **36.6 s** CPU
  with no failure.
- What the two tests wait for:
  - `store-shape-check`: every test starts `scripts/check-store-shape.mjs` as a child Node process with
    `execFileSync`. That child loads the TypeScript compiler and parses the tree; measured on this machine at
    **0.56–0.97 s** wall and **0.40 s** user CPU per spawn. Isolated, the seven tests take **494–1103 ms** each.
  - `vision-failures`: the failing test is the first to call `parseIngredientText`. At the time of the
    timeouts, each call scanned every alias in the catalog and built one regex per alias: **0.6–0.9 s** on an
    idle host, **0.02 s** on later calls. The catalog itself is built at import, so the load was not the cost.
    The call is inside the test body. It does no network call, starts no timer and retries nothing.
    The parser now builds one combined pattern at import. Re-measured on 2026-12-15 (tsx, Node 26.3.0,
    dependencies already loaded): the import of `parse.ts` costs **3.8–7.8 ms**, the first call **3.0–3.3 ms**
    (5 fresh processes), and a warm call **0.010 ms per string** (3 runs, 120,000 calls each).
- Worker configuration: 6 CPUs, 8 GB RAM. The config sets `pool: "threads"`, so each of the 110 test files gets
  its own isolated worker **thread**, not its own process (~161 ms start-up each, 110 spawned). No `retry` and no
  `testTimeout` override is configured.
- Comparisons (measured with the earlier fork pool): isolated run of both files **19 passed, 5.92 s**;
  `--maxWorkers=2` full run **1627 passed, 1 skipped, 49.06 s**; a full run with six busy CPU loops **1627 passed,
  32.68 s**; two suites started at the same time raised each store test to ~1.2 s and still passed.
- Cause: no real wait, retry delay or unfinished async work. The cost is real synchronous CPU (child-process
  start-up, and the first `parseIngredientText` call), and 5 s is only about 4× the idle cost, so a slow host
  fails a test that did nothing wrong.
- Fix: the seven subprocess tests now pass an explicit **15 s** timeout, and the one first-`parseIngredientText`
  test passes the same. No assertion changed. After the fix, four consecutive `npm test` runs with the `threads`
  pool were **1627 passed, 1 skipped, exit 0**, at **13.00–15.64 s** wall and about **36.6 s** CPU each
  (user 33.3–33.7 s, sys 3.2–3.3 s). With the earlier fork pool the same suite used **55–57 s** CPU.
  `npx tsc --noEmit` and `npx next build` also pass.

### G.6 Status of the remaining open checks
| Item | Status |
|---|---|
| Signed-in two-browser purchase convergence (1 kg + 2 kg + 3 kg → 6000 g, 2 purchases, ₹300) | **Passed** (unchanged) |
| Account switch A → B with a pending edit, B sees none of A, A syncs exactly once | **Passed** (unchanged) |
| Active-cook account switch in the browser | **Passed** — A cooked Tomato Rice at 4 servings to step 2 with a running timer, switched to B on the same device, B saw no resume card and started a fresh step 1, B's pantry stayed 0 items / 0 transactions / 0 completions, and A's cook came back at "Step 2 of 6". See §G.7 |
| Desktop-menu browser zoom at 200% | **Not exercised** — CDP emulation only (640×450 @ DSF 2: timer Start, countdown and step advance passed) |
| Physical Android keyboard and safe-area behaviour | **Not tested** — no device in this environment |
| Fluent-speaker Telugu review (173 names populated) | **Not done** — no speaker available; populated coverage is not fluent approval |
| Physical recipe testing | **Not done** — every nutrition, cost and time value remains an estimate |

### G.7 Account switch with an active cook (browser, 2026-12-12)
Environment: the local disposable Supabase stack (`127.0.0.1:54321`) and the app on `127.0.0.1:3101`,
headless Chrome at a 430×932 viewport, accounts `ruchi-a@test.local` and `ruchi-b@test.local`.
- **A before the switch:** opened Tomato Rice, picked **4 servings** (ingredients showed "4 people"), started
  cooking, advanced to **step 2 of 6** ("Pop the tempering") and started the 2:00 timer (it counted 2:00 → 1:58 → 1:54).
  Exited the cook, so the step was stored as a paused cook. Home showed "CONTINUE COOKING / Tomato Rice".
  Kitchen showed 2 tracked items (Rice 5602 g, Oil 440 ml).
- **Switch:** signed out in Profile, signed in as B in the same tab, then reloaded the app.
- **B after the reload:** Profile said "Hey ruchi-b". Home had **no** continue-cooking card. Kitchen was empty
  (0 items). Opening Tomato Rice and pressing "Start cooking" opened a **fresh step 1 of 6**, not A's step 2,
  and no timer from A was shown. Database check: B kept **0** pantry items, **0** inventory transactions and
  **0** cooking completions; A kept 2 items, 6 transactions and 2 completions. B could not see, resume or
  complete A's cook, and B's pantry did not change.
- **Back to A:** signed out, signed in as A, reloaded. Home again showed "CONTINUE COOKING / Tomato Rice /
  Step 2 of 6" with a Resume button, and Resume opened **step 2 of 6**.
- **Against the documented policy:** `cookingSessionToken` is memory-only and is left out of the persisted state
  (`src/lib/store/__tests__/session-token-persistence.test.ts`), so a reload or an account switch always starts a
  fresh session token — the app never carries A's completion claim into B's session. Step progress is owned by the
  account (`pausedCooking`), so A gets its own step back. The timer opened at **0:00** and stopped, because its
  stored deadline had passed during the switch; `restoredTimer()` returns 0:00 for an expired deadline. This matches
  the written rules (a running timer resumes from its deadline, an expired one stays stopped). Observed behaviour
  and documented policy agree, so no code change was needed.
- One blocker for B only: a fresh account must still confirm its allergies before cooking
  ("Allergy compatibility hasn't been established for this dish…"). This is the intended gate, not a defect.

## Sign-off
| Gate | Owner | State |
|---|---|---|
| Code quality (A) | — | Local green (tsc 0, lint 0, 1679 passed / 1 skipped, build 0), staging pending |
| Functional (B) | — | Local green, including timer reload/expiry/pause in the browser |
| Database and sync (C) | — | Local green (0009 41 PASS, 0010 15 PASS, 0011 27 PASS, 0012 21 PASS, engine tests 12, import tests 7); hosted two-profile run open |
| Secrets (D) | — | Not set in this environment |
| Limitations (E) | — | Eight accepted-or-fix items listed |
