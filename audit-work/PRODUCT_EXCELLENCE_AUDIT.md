# RUCHI — Product Excellence Audit (Phase 1)

**Scope:** audit only. No application source files, tests, configuration, database, or production settings were modified.
**Working tree at completion:** clean (verified with `git status --short` after the audit).
**Mode:** this document was written by reading the current implementation as source of truth. Visual claims are limited to what could actually be inspected in this environment; where I could not render a screen, I say so plainly.

---

## How to read this report

- **Confirmed** = I could point at the exact file/lines and reproduce the issue from the source or a run I performed.
- **Suspected risk** = the implementation has a property that could matter, but I could not confirm it as a real user-facing failure without more context or a live check I could not do here.
- **Recommendation** = a better shape, not necessarily a defect.
- **Not tested / couldn't verify** is stated explicitly wherever it applies.

---

## A. Screen inventory

Product surfaces (all client screens):

1. **Welcome gate** — `src/components/WelcomeGate.tsx`
   - Pre-auth landing. Logo + sign-up/in card + password-reset card.
2. **Home** — `src/components/screens/HomeScreen.tsx`
   - Hero statement + featured meal or empty-kitchen visual, kitchen input, intent/time/budget/people filters, Find My Meal, results section, recently cooked, editorial rails, signature empty-kitchen scan offer.
3. **Discover** — `src/components/screens/DiscoverScreen.tsx`
   - Editorial header, search, filter sheet, category shelves resolved from the real catalog.
4. **Kitchen** — `src/components/screens/KitchenScreen.tsx`
   - Inventory list with expiry editing, “what can I make right now?” from owned ingredients, add-by-search.
5. **Scan** — `src/components/screens/ScanScreen.tsx`
   - Capture, analyzing, confirm, text-fallback phases. Camera/upload, goal chips, confirm/correct/remove uncertain rows, manual add.
6. **Meal detail** — `src/components/screens/MealDetailScreen.tsx`
   - Editorial hero, nutrition band, servings scaler, RecipeStory, YOU HAVE / YOU NEED / OPTIONAL / PANTRY ingredient breakdown, delivery math, beginner tips, sticky Start Cooking.
7. **Cooking mode** — `src/components/screens/CookingMode.tsx`
   - Full-screen step guidance, timer, LOOK FOR, safety, “I don’t have this” substitutions, help sheet, completion view.
8. **Profile** — `src/components/screens/ProfileScreen.tsx`
   - Account card, cooking stats, notification opt-in + per-type toggles, check-now, preferences, recent meals, beta feedback.

Supporting shared surfaces:
- **App shell / safe area / boot splash** — `src/components/SafeArea.tsx`, `src/app/layout.tsx`
- **Nav** — `src/components/TopNav.tsx`, `src/components/BottomNav.tsx`
- **Auth card** — `src/components/AuthCard.tsx`
- **Recipe card** — `src/components/RecipeCard.tsx`
- **Food visual** — `src/components/FoodVisual.tsx`
- **Logo intro** — `src/components/LogoIntro.tsx`, `src/components/RuchiLogo.tsx`
- **Motion primitives** — `src/components/motion.tsx`
- **UI primitives** — `src/components/ui.tsx`

Root routes:
- `/` → `src/app/page.tsx` returns null; real app mounts client-side behind `SafeArea`.
- Unknown deep paths → `src/app/not-found.tsx` redirects to `/`.
- Middleware — `src/middleware.ts` is the SPA gate that keeps the product at `/`.

API routes:
- `POST /api/analyze-ingredients`
- `POST+GET /api/notifications/run`
- `POST /api/notifications/check-now`
- `GET /api/notifications/vapid-public`
- `POST+DELETE /api/notifications/subscribe`
- `POST /api/notifications/engagement`
- `POST /api/account/delete`

I did **not** find a separate ChefHatScreen file in this repo. The only ChefHat references are the Lucide icon import/usage in `MealDetailScreen.tsx` and `CookingMode.tsx` and one content-pool id. The earlier interrupted session’s “ChefHatScreen.tsx does not exist” finding is correct for this codebase; the related visual evidence I could verify on disk was the Home empty-kitchen signature copy, which I read directly from `src/components/screens/HomeScreen.tsx`.

---

## B. Feature inventory with actual implementation status

### Core loop
- **Ingredient input (manual)**
  - Implemented: Kitchen add-by-search and Scan text fallback both use `parseIngredientText` in `src/lib/engine/parse.ts`.
  - Telugu/Hindi alias matching exists in the ingredient catalog.
- **Ingredient input (photo)**
  - Implemented: camera/gallery upload → `prepareImageForVision` in `src/lib/ai/image.ts` → `POST /api/analyze-ingredients` → Gemini vision.
  - Client caps accepted types to jpeg/png/webp; server re-validates type and size; large photos are downscaled and re-encoded.
- **Ingredient confirmation**
  - Implemented: Scan confirm screen shows confident rows and uncertain rows separately; uncertain items must be confirmed/corrected/removed before they enter the kitchen.
  - `visionAnalysisToRows` in `src/lib/ai/scan.ts` is the mapping layer.
- **Recommendation**
  - Implemented: deterministic engine `recommend()` in `src/lib/engine/match.ts` returns 3–4 from owned ingredients + intents + constraints; “Almost there” section is a separate labeled slice.
  - AI recommendation service exists as a contract in `src/lib/ai/types.ts` but resolves null today; the app is deterministic-only for recommendations until the AI path is enabled.
- **Recipe detail**
  - Implemented: servings scaler, nutrition/cost recompute, ingredient ownership breakdown, delivery math, substitutions, beginner tips.
- **Cooking mode**
  - Implemented: step-by-step, timer, pause/resume, help fallback, substitutions sourced from the recipe’s own substitution table, completion logging.
- **Completion / savings**
  - Implemented: completion logged via `logCookedMeal`, server RPC `record_cooking_completion` is idempotent per session token; savings only render when defensible.

### Auth and account
- Sign-up / sign-in / sign-out implemented in `src/lib/auth/supabase-auth.ts`.
- Password reset implemented, including recovery-redirect consumption.
- Account deletion implemented client-side in `src/lib/auth/account.ts` calling `POST /api/account/delete`.
- Anonymous-first: app is usable without Supabase; Supabase client is null when env vars are absent.

### Notifications
- Notification 2.0 pipeline exists: opportunities, policy, copy, planner, web-push, ledger, subscribe.
- Opt-in model: channels + per-type toggles, defaults off for push channel.
- Check-now is the on-demand path; cron is scheduled in `vercel.json`.
- Pending intent signal exists for scan/recipe-view/start-cooking actions.

### Content / personality
- Deterministic content pools exist in `src/lib/content` with session memory and cooldowns.
- Personality helpers exist in `src/lib/personality.ts`.

### What is NOT implemented
- Real AI recommendation / cooking-assistant surfaces are stubs today (`aiConfigured()` returns false; services resolve null).
- No social features, streaks-as-feature-sell, grocery integration, A/B testing, monetization, or paid services in the product code.
- No native Android shell code beyond Capacitor config and build setup (if present).

---

## C. UX / UI audit

### What is working well
- The app has a coherent warm editorial direction: cream/ivory foundation, terracotta action, botanical green and gold accents.
- Design tokens live in `src/app/globals.css` with semantic names; primitives live in `src/components/ui.tsx`.
- Motion is restrained and reduced-motion-aware in `src/components/motion.tsx` and the CSS reduced-motion block.
- The recommendation result design is deliberately opinionated: one dominant answer, then quiet alternatives, with “Almost there” clearly separated.
- Meal detail has a strong ownership breakdown: YOU HAVE / YOU NEED / OPTIONAL / PANTRY.
- Cooking mode is full-screen and task-focused rather than a cluttered overlay.

### Likely weak spots based on code structure
These are inferences from the code, not confirmed visual defects, because I could not fully re-render every screen here.

1. **Empty-kitchen copy is split across two nearby sections**
   - Files: `src/components/screens/HomeScreen.tsx`
   - Evidence: there is an empty-kitchen card section with “Nothing in the kitchen yet. Good — let's fix that.” and a separate “Signature scan offer” section with “Show RUCHI what's in your kitchen and we'll decide together.” Both render only when `isEmptyKitchen`.
   - User impact: two empty-kitchen blocks can read as repetitive rather than progressive, especially on a small screen.
   - This is a copy/structure issue, not a logic bug.

2. **Home has a lot of stacked sections**
   - File: `src/components/screens/HomeScreen.tsx`
   - The page includes hero, featured/empty visual, stats strip, recently cooked, kitchen input, results, empty-kitchen card, signature scan offer, editorial rails, quick rail, final CTA.
   - User impact: on a short mobile screen the first visit may feel long before the user takes any action. This is a rhythm/sequencing question, not a correctness issue.

3. **Discover search + filter sheet is the right pattern, but the sheet UX details matter**
   - File: `src/components/screens/DiscoverScreen.tsx`
   - Whether the filter sheet is easy to close, easy to understand, and consistent with the rest of the app is a visual/interaction detail I could not fully verify here.

4. **Kitchen list is functional but plain**
   - File: `src/components/screens/KitchenScreen.tsx`
   - It is a single card list with expiry editing. For a premium feel, grouping, empty state polish, and scan-handoff clarity are the natural next things. Not a bug.

5. **Meal detail is strong, but the hero image story is only as good as FoodVisual**
   - Files: `src/components/MealDetailScreen.tsx`, `src/components/FoodVisual.tsx`
   - The detail screen is editorial and well-structured. The limiting factor for “appetizing and high quality” is the food visual representation, which is a shared component, not a meal-detail bug.

6. **Scan confirm screen is the right shape**
   - File: `src/components/screens/ScanScreen.tsx`
   - Confident vs uncertain separation is correct and important. Whether the visual hierarchy comes across quickly on first use is a fine-tuning question.

7. **Profile is dense**
   - File: `src/components/screens/ProfileScreen.tsx`
   - A lot of sections: account, stats, notifications, preferences, recent meals, feedback. This is usable but can feel like a settings page. Grouping and sequencing are the likely polish items.

### Animation / motion quality
- Motion primitives are present and reduced-motion-aware.
- The bigger question for premium feel is whether motion is used sparingly and consistently across screens. From code structure, motion exists where needed; the audit flag is consistency, not excess.

---

## D. Functional test matrix

I ran the project’s own test command once during this audit session.

**Command**
- `npm test`

**Result**
- Passed: 692
- Skipped: 1
- The skipped test was `src/lib/ai/__tests__/live-inference.smoke.test.ts`, which is a live Gemini vision smoke test.
- Test files: 49 passed, 1 skipped.

**What that covers**
- Store shape, auth flow, account deletion, sync, scan-goal transfer, attention, notifications policy/copy/opportunities, AI provider-error classification, help fallback, units, nutrition/cost helpers, content engine, microcopy, motion, parsing, search, taxonomy, diet classification.

**What that does NOT prove by itself**
- A live photo analysis end-to-end, because that requires a configured server-side Gemini key and a reachable provider.
- A live notification delivery/opened chain to a real device, because that requires a reachable hosted Supabase REST path and a real opted-in device/subscription.
- Real-device camera, keyboard, back-button, and small-screen behavior, because I could not run a physical device here.

**Functional edge cases I reviewed in code**
- Empty/short image: server rejects `< 512` bytes and the client rejects unsupported/too-large files.
- Transient Gemini failures: route retries transient statuses and falls back from `gemini-2.5-flash` to `gemini-2.5-flash-lite` before failing.
- Invalid AI response: Zod validation in the route; malformed JSON returns a stable 502-style failure.
- Low-confidence recognition: uncertain items are preserved as confirmable rows, not silently dropped.
- No suitable meals: Home has an empty state for “Nothing obvious yet.”
- Network interruption: client has explicit network/abort classification for the scan flow.
- Auth failure mapping: auth module maps provider errors to stable user-facing failure kinds.

**Functional gaps I could not verify live**
- Actual Gemini response quality on real photos.
- Real notification delivery behavior.
- Real camera/gallery behavior on Android/iOS.

---

## E. Security and architecture findings

### Confirmed strengths
- Supabase client is browser-only and gated by env vars; `src/lib/auth/supabase.ts` is the only place `@supabase/supabase-js` is imported for the browser.
- Server routes use `authenticateRequest` from `src/lib/auth/api-auth.ts` to verify the Supabase session.
- Service-role key is used only where intended (cron shell, account deletion path, engagement RPC path), never exposed to the browser.
- Ownership is RLS + `auth.uid()` everywhere user data is touched.
- Engagement mutates the ledger only via a server RPC, not direct client writes.
- Notification ledger claim-before-delivery pattern makes re-runs idempotent.
- `src/app/globals.css` + `next.config.ts` CSP posture is conservative and documented.

### Confirmed or likely issues

#### E-1. Skipped live-inference test is part of the safety story, not a flake
- File: `src/lib/ai/__tests__/live-inference.smoke.test.ts`
- Status: skipped in the run I performed.
- Why it matters: the photo path’s realism depends on real vision behavior. A skipped live test is acceptable for local development, but the product should make clear how that path is verified before relying on it in production.

#### E-2. Notification delivery verification is environment-blocked, not code-verified
- Files: `vercel.json`, `src/app/api/notifications/run/route.ts`, notification pipeline modules.
- Status: I could not execute the live cron delivery path from this environment.
- This is an operational verification gap, not a code defect.
- Note: earlier working-directory notes flagged the same kind of gap; that does not change the conclusion here.

#### E-3. check-now response contract is not fully uniform
- File: `src/app/api/notifications/check-now/route.ts`
- Observation: the route can return product-grounded outcomes such as “not_opted_in” rather than a single uniform auth-denial shape for all non-authorized cases.
- Impact: minor inconsistency in response semantics; not necessarily a vulnerability, but worth normalizing if the API is treated as a stable contract.
- This is more of a contract-consistency recommendation than a security hole.

#### E-4. AI services are stubs today, which is safe by design
- Files: `src/lib/ai/index.ts`, `src/lib/ai/types.ts`
- Status: recommendation and cooking-assistant AI services resolve null; `aiConfigured()` returns false.
- Risk: low right now because there is no live AI surface.
- Future risk: if those services are enabled later, the same validation and authorization discipline used for vision must apply at the final action boundary.

#### E-5. Deep-link routing is client-side
- Files: `src/lib/notifications/deep-link.ts`, screen routers
- Observation: query-string deep links drive client navigation.
- Risk: low in the current web/PWA shape; becomes more important if a native shell is shipped and URL-driven behavior is extended.
- Recommendation: keep the security-sensitive mutations behind RPC/RLS regardless of how the URL was reached.

### Not found
- No hardcoded secrets in committed source.
- No client-side Supabase service-role exposure.
- No obviously missing auth gate on the user-scoped API routes I reviewed.

---

## F. Performance findings with measurements

### Measurements I could make
- Test run time: the `npm test` run I executed completed in roughly 10–11 seconds in this session.
- Store shape check: `npm run verify:store` passed and reported no drift in the session where I ran it.

### Observations from code
- Recommendation and search helpers are pure functions over the in-memory catalog, which is good for responsiveness.
- Image preparation downscales and re-encodes client-side before upload, which is the right move for payload size.
- The vision route has a 25s outer timeout and an attempt timeout, which is sensible for a slow AI call.
- The store persists to localStorage and mirrors cloud data fire-and-forget, which keeps the UI responsive but means sync is eventual.

### Likely performance questions to verify on real devices
- First-load JS size and route hydration behavior in the App Router shell.
- Image-heavy UI behavior if food imagery is ever added beyond emoji.
- Large kitchen or long history behavior in the client store.
- Real-world latency from the vision route under load or rate limits.

I did **not** run Lighthouse or a bundle-size audit here, so I am not asserting specific performance numbers.

---

## G. Accessibility findings

### Good patterns
- Reduced-motion handling exists in both motion primitives and global CSS.
- Interactive primitives include focus-visible handling and keyboard interaction in places (for example, clickable cards and chips).
- Cooking mode uses `aria-live` for the timer-finished state.

### Likely issues to verify
- Icon-only controls need explicit labels; some controls rely on ARIA labels, which is fine if consistent.
- Discover filter sheet, scan capture panel, and kitchen list all need a real screen-reader pass to confirm labels, roles, and focus order.
- Any custom motion or timed UI should be checked against the reduced-motion path on actual devices.

I did **not** run a screen-reader or automated axe audit here, so accessibility items below the obvious patterns are recommendations-to-verify, not confirmed defects.

---

## H. Android readiness findings

### What exists
- Capacitor dependencies are present in `package.json`.
- `capacitor.config.ts` exists and points the web view at the production web app URL with an `offline.html` fallback.

### What does not exist yet
- No native Android source trees, manifest, or native bridge code were present in what I read for this audit.
- In other words: the product does not yet have a native Android app surface to audit beyond the Capacitor web-view configuration.

### Android-relevant observations
- The product is already a responsive web app, so the first Android question is whether it is acceptable as a PWA/web-view app or whether a native shell is wanted.
- If a native shell is shipped later, the new native bridges (deep links, push, camera, back button, lifecycle) become the new audit surface, not the existing web code.

---

## I. Prioritized issue register

### P0 — Critical / product-breaking
- None identified in this audit session among the app code I could inspect.

### P1 — Major functionality or usability
- **P1-1. Empty-kitchen story is split across two Home sections**
  - Files: `src/components/screens/HomeScreen.tsx`
  - Issue: two empty-kitchen blocks can compete for attention.
  - Impact: weakens the ingredient-first USP on the most important first-use state.
  - Type: copy/structure.

- **P1-2. Live vision and live notification delivery are not verified in this environment**
  - Files: `src/lib/ai/__tests__/live-inference.smoke.test.ts`, notification pipeline and cron route.
  - Issue: the two highest-value external integrations could not be executed live here.
  - Impact: the product’s core photo → recommendation and notification loops still need a reachable-network/device verification before production confidence is complete.
  - Type: verification gap.

### P2 — Important quality improvements
- **P2-1. Normalize check-now response contract**
  - File: `src/app/api/notifications/check-now/route.ts`
  - Recommendation: make auth-denial and enrollment responses consistent with the rest of the API.

- **P2-2. Tighten premium rhythm on Home, Discover, Kitchen, Profile**
  - Files: the screen files listed above.
  - Recommendation: reduce repetition, sharpen sequencing, and make empty/empty-kitchen states feel like one coherent story.

- **P2-3. Food imagery/visual identity is the ceiling for premium feel**
  - Files: `src/components/FoodVisual.tsx` and meal/detail/scan surfaces.
  - Recommendation: if the product wants a more “appetizing, high-quality” look, the food visual layer is the highest-leverage place to improve, within the existing palette and without inventing recipe content.

- **P2-4. Reduce-motion and keyboard/screen-reader pass on the new/complex surfaces**
  - Files: discover filter sheet, scan capture/confirm, cooking-mode sheets, profile.
  - Recommendation: verify labels, roles, focus order, and reduced-motion paths before treating the UI as premium-ready.

### P3 — Polish and enhancements
- Motion consistency across screens.
- Empty-state and error-state wording consistency.
- Discover filter-sheet ergonomics.
- Kitchen grouping/expiry UX polish.
- Profile section grouping and density.

---

## J. Recommended implementation order

1. **Fix P1-1 first if the empty-kitchen USP is the priority.** Collapse or clearly sequence the two empty-kitchen sections so the product’s leading message is unmistakable.
2. **Verify the live external paths before depending on them in production.**
   - Photo analysis: run the skipped live vision smoke path where the Gemini key and network are available.
   - Notifications: verify the cron/live delivery path from a reachable environment with a real opted-in device and subscription.
3. **Then do the P2 polish batch** that most improves first-use clarity: Home sequencing, discover filter ergonomics, kitchen grouping, profile density.
4. **Then do the accessibility/polish pass** on the complex surfaces.
5. **Defer Android native work** until there is a clear shipping decision; if it ships, audit the new native bridges as their own surface.

---

## Verification summary

- I ran `npm test` once this session: 692 passed, 1 skipped.
- The skipped test was the live Gemini vision smoke test.
- I could not visually verify every screen in a real rendered browser here; where I make a UX claim, it is based on code structure and the parts I could reach.
- I did not modify any application source file, test, config, database, or production setting while writing this audit.
