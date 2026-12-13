# RUCHI — Final Design Review

Date: 11 December 2026

## 1. What changed

### Collection identity

- “LivEzy One-Pan Cookbook” is now **One-Pan Kitchen**.
- Tagline: **Less mess. More flavour.**
- Description: “Discover delicious everyday meals made with simple ingredients, minimal cookware and easy-to-follow cooking instructions.”
- Chapters are now **Chicken & Rice**, **Vegetarian Skillets** and **Egg Creations**.
- External creator branding is gone from the homepage shelf, Discover labels, cookbook cover, print headings and recipe cards.
- Internal IDs still start with `livezy-`. This is intentional; changing them would break saved recipes, plans, favourites and household records.

### Recipe detail

- “Watch on LivEzy” is now **Watch recipe video**.
- Creator credit, source link and adaptation note sit inside a closed **Recipe inspiration & references** panel.
- The panel states that the two-serving version is a RUCHI adaptation, not an independently invented recipe.
- Recipes show **estimated** or **tested** status. All ten One-Pan recipes are marked estimated.
- Prep, cook, rest and total time are shown separately.

### Home

- Added a **One-Pan Kitchen** shelf after Today’s meals.
- The shelf links readers to Discover → Shelves → One-Pan Kitchen and to the printable cookbook.
- Fixed a mobile overflow bug in the shelf note. The note is now body copy, not a single-line heading item.

### Discover

- Added a **One-Pan Kitchen** chapter.
- The One-Pan Kitchen shelf count comes from the real catalog and the user’s diet filter.
- Added a direct link to the printable cookbook.
- The header chapter count is derived from the chapter list, not hardcoded.

### Cookbook

- `/cookbook` now opens directly. Before this pass, middleware redirected it to `/`.
- A refresh keeps `/cookbook` open.
- Cover reads **One-Pan Kitchen** with the approved tagline and description.
- Contents page shows 3 + 5 + 2 dishes.
- Each recipe prints name, Telugu name, description, servings, prep/cook/rest/total time, estimate status, ingredients, steps, doneness cues and source reference.

## 2. Responsive checks performed

Browser: packaged Chromium on the local machine, dev server at `http://127.0.0.1:3001`.

| Width | Screen | Horizontal overflow |
| --- | --- | --- |
| 320 | Home | 0 px after fix |
| 390 | Home | 0 px |
| 390 | Meal detail | 0 px |
| 390 | Discover shelves | 0 px |
| 390 | Cookbook | 0 px |
| 1440 | Cookbook | 0 px |
| 1440 | Discover shelves | 0 px |

The 320 px Home check first found a 763 px overflow caused by the long One-Pan shelf note. The note was moved below the heading. The same page then measured exactly 320 px.

## 3. Screenshots

### Before

- `review/after3-home-390.png`
- `review/after3-discover-390.png`
- `review/after3-meal-390.png`

### After

- `review/after4-home-top-390.png`
- `review/after4-home-1440.png`
- `review/after4-discover-shelves-390.png`
- `review/after4-discover-1440.png`
- `review/after4-meal-detail-390.png`
- `review/after4-cookbook-390.png`

The screenshots show the new Home shelf, Discover labels, expandable references and cookbook cover.

## 4. Checks

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass, no warnings or errors |
| `npm run test` | 1598 passed, 1 skipped, 0 failed |
| `npm run build` | Pass; `/cookbook` is a static route |
| `/cookbook` direct open | Pass |
| `/cookbook` refresh | Pass |
| Focused One-Pan test file | 8 tests pass |

## 5. Remaining limitations

- All 173 recipes now have a dedicated registered photograph. See `RUCHI_IMAGE_COVERAGE_AUDIT.md` and `RUCHI_PHOTOGRAPHY_PROGRESS.md`.
- Images are 1184 × 880, below the requested 1600 × 1200 target. The image generator returns 1184 × 880; assets were not upscaled.
- No full-resolution review of every image was completed. Review was at contact-sheet thumbnail size.
- No physical Android device was used. Safe areas, keyboard behaviour and 200% zoom were not re-tested in this pass.
- Reduced-motion behaviour was not re-tested in this pass.
- The browser print preview was not opened. `/cookbook` has print CSS, but actual paper output was not checked.
- Authentication sign-in and sign-out were not re-tested in this pass.
- No recipe was physically cooked. Generated images and estimated nutrition are not evidence of testing.
- The floating Ask RUCHI button now shows only at the very end of pages that have no other assistant entry point (Discover, Kitchen, Profile, Thali Builder). Those pages reserve extra bottom padding, so the button sits in reserved space rather than over a card, price or action. It hides while the mobile keyboard is open and is removed on Home, Meal Detail, Cooking, Scan, Groceries and Planner.
- This placement change was verified by code review and typecheck, not by scrolling every affected screen in a browser during this pass.

## 6. Browser verification — second pass, 11 December 2026

Tool: packaged Google Chrome 158, headless, driven over the DevTools Protocol. App: `next dev` on `http://127.0.0.1:3100`. No browser automation package was installed.

### Layout and overflow

| Width | Screen | Horizontal overflow |
| --- | --- | --- |
| 320 | Home, Discover | 0 px |
| 360 | Home | 0 px |
| 390 | Home, Discover, meal detail, cookbook | 0 px |
| 430 | Home | 0 px |
| 768 | Home | 0 px |
| 1024 | Home | 0 px |
| 1440 | Home, cookbook | 0 px |
| 1920 | Home | 0 px |

The bottom navigation was the only element that overflowed, and only when the layout viewport went below 260 px. Its labels now hide at that width, the icons remain, and each tab keeps an `aria-label`.

### 200% zoom — blocked, not passed

Chrome's device emulation clamps the layout viewport at 217 CSS px, so a true 195 px viewport (390 px at 200% zoom) could not be produced. At the clamped 217 px the page fits with no overflow. **200% zoom is therefore unverified.** The narrow-width CSS above is the mitigation, but it was not seen at a real 195 px.

### Ask RUCHI

- Discover is 20,570 px tall at 390 px. The end-of-page button alone would need a full-catalogue scroll, so a labelled **Ask RUCHI what to cook** button now sits at the top of Discover, and the desktop header has an **Ask** button. Both open the same assistant.
- The floating button still appears only at the end of pages with no other entry, and hides while the mobile keyboard is open.
- In Cooking Mode, **How do I know it's ready?** opened the in-step help panel with the step's own cue ("Curled leaf edges and crackling seeds"). The step stayed at 1 of 3.
- The assistant dialog opened from the recipe action row; Escape closed it and the step was preserved.

### Cooking journey

- Onion Tomato Paneer → Start cooking → step 1 of 3 rendered with heat, duration, cue and timer.
- Timer started at 1:00 and counted to 0:57; the expiry state announced "Timer finished. Check your pan." in a live region.
- **Reload fails the resume journey.** A browser reload returns to Home and the cooking session is lost. The timer is stored per recipe and step, but there is no way back into the cook from Home after a reload. This is a real gap, not a pass.
- Pantry deduction on completion was not exercised through the UI because the test pantry was empty. The deduction logic is covered by unit tests (`deductRequirements` deducts once and flags partial stock).

### Cookbook and print

- `/cookbook` opened directly and survived a refresh (path stayed `/cookbook`).
- Contents show 3 + 5 + 2 dishes, Telugu names render correctly, and each recipe now prints a 4:3 photo.
- Print to PDF produced 19 pages with 10 embedded photo objects (one eager 4:3 photo per recipe). Chapter breaks fall before each recipe. A final print fix forces white on `html`, `body`, the grain area and `main`, hides the grain layer, and sets A4; the last page no longer keeps a cream block. Two pages (7 and 15) hold only a chapter heading; no recipe text is hidden.
- The cookbook uses a plain eager `<img>` for print; a lazy `next/image` can print blank.

### Auth and household sync — blocked

Sign-in, sign-out, two isolated browser contexts and the pending household-sync acceptance tests were **not run**. The local Supabase stack and test credentials were not available in this session. This is the same blocker recorded before; no result is claimed.

### Screenshots

Saved outside the repository in `/tmp` during the run: `journey-meal-2.jpg`, `journey-meal-4.jpg`, `journey-groceries.jpg`, `journey-cooking.jpg`, `journey-cooking-ask.jpg`, `j3-timer.jpg`, `j4-help.jpg`, `j5-cookbook-390.jpg`, `j5-cookbook-1440.jpg`, `j5-zoom195-home.jpg`. They are not committed.

### Checks

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass, no warnings |
| `npm run test` | 1604 passed, 1 skipped, 0 failed (`--testTimeout=20000`) |
| `npm run build` | Pass; `/cookbook` is static |

The default 5 s test timeout produced 2–9 failures in tests that compile TypeScript (store shape check, scan confirm, parse, vision failures). Every one of those files passes alone, and the whole suite passes with a 20 s timeout. The failures are load-related timeouts, not assertion failures.

Final re-run after the dal replacement and the print fix: typecheck pass, lint pass with no warnings, tests 1604 passed and 1 skipped, production build pass (`/cookbook` static). The printed PDF is `/tmp/cookbook-final.pdf` (19 pages, 10 photo objects, 21.8 MB). It is not in the repository.

## 7. Third pass — 11 December 2026 (reload recovery, pantry proof, print, zoom, tests)

### Cooking Mode reload recovery — fixed and browser-verified

- Diagnosis: the screen store always starts on Home and nothing read the saved paused cook at startup, so a reload always landed on Home.
- Fix: the persisted paused cook now carries servings; a pure startup helper resumes only a saved cook past step 1 whose recipe still exists; SafeArea runs it once after persistence is ready, only when still on Home and no deep link applied. A confirmed Stop discards the saved cook.
- Observed immediately after reload in headless Chrome 158 (Dum Chicken Biryani, 6 steps): step 2, "Cooking for 4", running clock continuing from elapsed closed time (19:57 before reload, 19:45 on landing, 19:43 two seconds later). Paused timer stayed paused across reload; expired timer showed 0:00 and stayed. After confirmed Stop, reload landed on Home. After completion, reload landed on Home with no resumable cook.
- Regression tests: startup-target cases in `cooking-navigation.test.ts` (7 tests) and confirmed-Stop cases in `cooking-session.test.ts` (10 tests) pass.

### Pantry deduction proof — browser, disposable profile

Seeded through the Kitchen UI: chicken-breast 1000 g, rice 800 g. Dum Chicken Biryani at 4 servings needs 600 g chicken + 400 g rice.

| Moment | Chicken | Rice |
| --- | --- | --- |
| Starting stock | 1000 g | 800 g |
| After opening Stop dialog (abandon not confirmed) | 1000 g | 800 g |
| After completion + "Update pantry" | 400 g | 400 g |
| After refresh and retry check | 400 g | 400 g |

The completion screen offered one deduction; a second tap found no button; after refresh the completion screen was gone and stock was unchanged — no double deduction. Driver log: `/tmp/pantry-resume.log` (local, not committed).

### Cookbook print — fixed and saved

- Chapter headings now render inside the first following recipe article, so a heading can never strand alone. All 10 recipes, photos, Telugu names and white backgrounds verified across all 17 pages; no clipping found.
- Saved PDF: `review/cookbook-one-pan-kitchen.pdf` (17 pages, A4, ~21.6 MB).
- Note: two dev servers once shared port 3100 and served a 500; the stale one was stopped. The PDF was regenerated from a clean single server.

### 200% zoom — done via device-metric emulation

1280 CSS px baseline at scale 1; then 640 CSS px at device scale factor 2 (200% zoom). Result: `scrollWidth == clientWidth == 640`, no horizontal overflow. Only wide elements were an `sr-only` label and a 58px centred ornament inside a 55px box (3 px, clipped visually-correct). A manually narrowed viewport remains a separate test, already covered in section 2.

### Slow tests — investigated

`store-shape-check` and `vision-failures` pass alone in ~4.5 s total. The standard `npm test` now passes with no timeout override: **1607 passed, 1 skipped, 0 failed** (17.6 s). No timeout change was needed: the earlier default-timeout failures do not reproduce in this run. No test was weakened.

### Final checks

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass, no warnings |
| `npm test` (standard command) | 1607 passed, 1 skipped, 0 failed |
| `npm run build` | Pass; `/cookbook` static |
| `verify-local.sh` | ALL CHECKS PASSED |
| `verify-0009.sh` | ALL 0009 CHECKS PASSED |
| `verify-0010.sh` | ALL 0010 CHECKS PASSED (offline purchases converge, replayed deduction returns duplicate, user isolation) |
| `verify-0011.sh` | ALL 0011 CHECKS PASSED (two orders converge to 6 kg, 3 kg − 500 g = 2.5 kg, clamps at 0) |

### Still blocked

- Signed-in two-browser UI convergence and account-isolation journeys: no local Supabase/Clerk stack (`.env.local` points at the remote project; nothing listens on `127.0.0.1:54321`). The SQL layer proves convergence and isolation; the UI journey is listed separately and not claimed.
- No recipe was physically cooked in this pass. Every recipe keeps its estimated status.

## 8. Fourth pass — 11 December 2026 (serving accuracy, household journeys, Telugu coverage, 200% zoom)

### Serving accuracy — rendered UI check

On a fresh dev server (port 3101; the long-running port-3100 server was found stale, its chunks aborting mid-load so the boot splash never clears — a local environment artefact, not an app defect), Dum Chicken Biryani at 4 servings in Cooking Mode shows "the 4 green chilies, sliced" at step 1 and "Boil 16 cups water with 2¼ tsp salt" at step 3, with the Telugu name దమ్ చికెన్ బిర్యానీ in the header. Prep-word quantities, the Tandoori water line, 32 missing water lines, and the 1/2/3/4/6 picker are fixed in code and covered by `serving-text-visible.test.ts`. Detail: RUCHI_RECIPE_ACCURACY_AUDIT.md §14.

### Signed-in household — local stack started; browser sign-in blocked on Clerk

Docker was started and the local Supabase stack came up healthy (migrations 0001–0011). The app's backend destination was verified as `http://127.0.0.1:54321` before any write; `.env.local` still points at the remote project and was not seeded. Through the app's own data layer with two local test accounts: same account, two clients, 1 kg + 2 kg + 3 kg settled at 6000 g with exactly 2 purchases and ₹300.00 expenses; retries returned `duplicate` unchanged; reverse order also settled at 6000 g; account B saw 0 of A's rows and B's purchase stayed under B. Store-level A → B switch tests cover the device boundary (ledger isolation, pending-write retirement, paused-cook and session-token clearing). The remaining blocker is precise: app sign-in is Clerk (email-code), and Clerk sessions cannot be minted against the local stack, so the two-browser UI journey still cannot run end-to-end in Chrome. The blocker is Clerk, not Supabase.

### Telugu coverage — 136 added, 4 open, none fluent-reviewed

169 of 173 recipes now carry a Telugu name (was 33). Names render in Discover/cards, Recipe Detail, Cooking Mode and cookbook print; Telugu-script search returns the right dishes. Four entries remain open for a fluent speaker (`ghee-rice`, `paneer-tikka-pan`, `andhra-chicken-curry`, `kerala-fish-curry`) with proposed wording and the specific uncertainty recorded in RUCHI_RECIPE_ACCURACY_AUDIT.md §14. No fluent-speaker review has taken place.

### 200% zoom — Cooking Mode checked at 640 CSS px

At 200% zoom (640 CSS px viewport at deviceScaleFactor 2, step 3): no horizontal overflow, the Next main action fully in viewport, step text with scaled quantities and the Telugu name readable. The timer Start button sits below the fold (top 534 px in a 450 px viewport) and needs a scroll; the clock is visible. The earlier 640 CSS-pixel emulation result is retained as responsive-layout evidence. Physical Android keyboard and safe-area checks remain outstanding on hardware.

### Final checks

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm run lint` | Pass, no warnings or errors |
| `npm test` | 1617 passed, 1 skipped |
| `npm run build` | Pass |
| `verify-local.sh` / `verify-0009.sh` / `verify-0010.sh` / `verify-0011.sh` | All exit 0 |

### Still blocked / open

- Browser-level signed-in journeys (two isolated profiles, sign-in in the UI): blocked on Clerk, as above. Data-layer convergence, idempotent retries and cross-account isolation are verified on the local stack.
- 4 Telugu names await fluent-speaker review; the 136 added names have had no fluent-speaker review.
- Timer Start button below the fold at 200% zoom in Cooking Mode (scroll required).
- Physical Android keyboard and safe-area behaviour: not verified on hardware.
- No recipe was physically cooked in this pass. Every recipe keeps its estimated status. Deployment remains pending; all changes are local and uncommitted.

## 9. Browser acceptance: sign-in, two-profile sync, account switch, timer keyboard (this pass)

### Provider that signs in today

One switch decides it, in this order: `isClerkEnabled()` → Clerk email-code card; else `isSupabaseConfigured()` → email/password card; else the "accounts aren't set up" note. `isClerkEnabled()` needs a `pk_test_…` key **and** `NEXT_PUBLIC_CLERK_ENABLED=true|1` **and** a non-production build. `.env.local` holds a development Clerk key but **not** the opt-in flag, so the default local build renders the Supabase card. The earlier run reached Clerk only because that dev server had the flag exported. The Supabase fallback is intact and was used for an isolated instance on port 3101 pointed at `http://127.0.0.1:54321`; `.env.local` was not edited, so production authentication is unchanged.

The visible card in that instance had Email + Password fields, no code or Google option, and no Clerk script tags. Signing in through it landed on Home; Profile then showed "Hey ruchi-a" and the account email.

### Same account, two isolated profiles — 1 kg + 2 kg + 3 kg

Both profiles signed in through the form to the same account. Rice seeded at 1 kg via Kitchen → Add item. With only the Supabase host blocked in each profile, A bought 2 kg at ₹60/kg and B bought 3 kg at ₹60/kg in Quick bill → Confirm purchases; both showed "Purchases recorded in your pantry and budget." After unblocking, **both UIs show 6000 g rice and Profile shows CONFIRMED ₹300** (₹7,700 remaining). Storage agrees: 6000 g, 2 purchases totalling 30000 paise, 2 expense rows totalling 30000 paise. Two reloads each left all of it unchanged.

Through the visible UI: sign-in, seed, both purchases, balances. Storage/SQL only: the purchase and expense rows and their exact count.

### A → B on the same device

Sign out A, sign in B in the same profile: "Hey ruchi-b", B's Kitchen had no rice row, B's spend was not ₹300, and A's pending offline edit (6000 → 6002 g, made with the backend blocked) was not visible to B. Back on A with the backend reachable, that edit synced **exactly once** — UI and `pantry_items` both read 6002 g. Active-cook clearing on switch stays covered by `account-switch-isolation.test.ts`.

### Water entries: one worked example

Dum Chicken Biryani lists 1920 ml water (8 cups at two servings) that parboils the rice and is drained. Before this pass, the meal-plan grocery turned every non-optional line into a buy line, so water appeared as "3.84 l · Unpriced" at four servings and made the whole plan total `null` — Confirm purchases then refused. The requirement builder now skips assumed-pantry items (water, salt, oil, basic spices), the same set the rest of the app already treats as never-missing. At four servings the plan now lists chicken-breast, rice, curd, onion, green-chili, mint, coriander-leaves and ghee only: no water purchase, no pack bought, no change to estimated spend, no stock deduction. Across all 32 added entries the amounts equal cups × 240 ml and match their steps; eggs are now whole in list and prose (no "1½ eggs"); a half onion still reads ¼ / ½ / 1 / 1½ at 1/2/4/6.

### Telugu count

**173 of 173** recipes carry a Telugu name (was 169). The four held-open names are applied, `jeera-rice` got జీరా అన్నం, and no Telugu names are duplicated. Rendered: Discover search on నెయ్యి అన్నం returns the Ghee Rice card with both names, and its Detail and Cooking Mode header show it. **No fluent-speaker review has happened** for any of these names.

### Timer and step advance by keyboard at 200% zoom

640 × 450 CSS px at deviceScaleFactor 2, Cooking Mode for Ghee Rice: no horizontal overflow. Keyboard only — 10 Tabs reach the timer Start (fully visible, top 171 px), Enter starts it (4:00 → 3:58, control becomes "Pause"), 3 more Tabs reach "Next →", Enter advances to STEP 2 OF 3 with a fresh 18:00 timer. No sticky bar or overlay blocked focus or activation. Zoom is CDP device-metric emulation, not the desktop menu's own zoom. Physical Android keyboard/safe-area checks remain open on hardware.

### Final checks

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm run lint` | Pass, no warnings or errors |
| `npm test` | 1621 passed, 1 skipped (110 files) |
| `npm run build` | Pass |
| `verify-local.sh` / `verify-0009.sh` / `verify-0010.sh` / `verify-0011.sh` | All exit 0 |

### Still open

- Fluent-speaker review of all Telugu names (173), including the four applied this pass.
- Physical Android keyboard and safe-area behaviour on hardware.
- True desktop-menu 200% zoom (evidence is device-metric emulation).
- Deployment remains pending; every change is local and uncommitted, with One-Pan Kitchen branding and approved images untouched.
