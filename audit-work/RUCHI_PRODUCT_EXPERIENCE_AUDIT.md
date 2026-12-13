# RUCHI — Product Experience Audit (Phase A)

**Date:** 2026-11-12
**Scope:** the existing application at `src/`, inspected in source and exercised in a real
browser at 390 × 844 on a local dev server. No application source was modified.
**North-star reference:** the Master Product Experience brief (§1–§20).

Evidence labels used throughout:

- **[S]** static source inspection (file + line).
- **[B]** browser-verified on `next dev` (localhost:3017) at 390 × 844.
- **[N]** not tested in this phase.

---

## 1. What RUCHI is today

A single-page, guest-first, local-first cooking companion for Indian home food:

- 163 curated recipes across 5 slots (breakfast 36, lunch 33, dinner 56, snack 33, drink 5),
  110 veg / 22 egg / 31 non-veg, 17 cuisines.
- 93 canonical ingredients with 350 aliases and a traceable nutrition engine
  (`kcal / protein / carbs / fat / fibre`, per-nutrient availability).
- Deterministic recommendation engine, optional Gemini re-rank, Gemini photo scan.
- Zustand store with local persistence + Supabase mirror for signed-in accounts.
- No recipe photography: every dish is an emoji on a drawn plate
  (`src/components/FoodVisual.tsx:75`, `src/lib/data/schemas.ts:99`).

## 2. Current journey (as built)

| Step | Screen | What actually happens | Evidence |
| --- | --- | --- | --- |
| 1 | Boot | `LogoIntro` (~1.75 s) + splash until auth settles (cap 4 s) | [S] `SafeArea.tsx:30-32,150-175` |
| 2 | Home | Rotating/context headline; demo "meal card"; kitchen chips; "Cook something good" (protein-sorted); "Quick meals"; final scan CTA | [B] hero reads "Let's turn those ingredients into something dangerous." |
| 3 | Discover | Search, time/diet filters, 4 grouped category families, grid | [B] |
| 4 | Recipe | Emoji hero, 4-stat nutrition band, servings 1–4, story, HAVE/NEED/PANTRY, delivery math, tips | [B] |
| 5 | Cooking | Full-screen, one step, servings switch, per-step timer, help, completion | [B] step 1 of 3, timer "Start" |
| 6 | Kitchen | Presence-only list, 1/2/4/7-day expiry chips, "What can I make now" | [S] |
| 7 | Profile | Identity, diet/budget/skill, history, data controls | [S] |
| 8 | Scan | Camera/upload **requires an account**; text fallback | [B] "Scanning needs a free account. Sign in..." |

**Routing:** there are no per-screen URLs. `src/lib/store/screens.ts` is a client state
router (`Screen` union, history array); `SafeArea.tsx:222-229` swaps components from it.
The root route (`src/app/page.tsx`) renders `null`.

## 3. Findings

### Critical

**EX-01 — Allergies are stored but never enforced.**
Location: `src/lib/types/index.ts:258` (`UserPreferences.allergies`),
`src/lib/store/persistence/envelope.ts:153`, `src/lib/auth/supabase-data.ts:63,106`,
`src/lib/engine/match.ts` (no allergy reference), `ProfileScreen.tsx` (no allergy UI).
Problem: the preference exists, persists and syncs, but nothing filters recipes and the
user cannot even enter an allergy. The North Star (§8) makes allergies a **hard filter**.
Severity: Critical. Impact: a user with a nut/egg/seafood allergy is recommended and can
cook a dangerous dish with no warning.
Fix: add an allergy editor (Profile), map aliases → ingredient ids, filter in
`match.ts`/`discoverCategories`/Home editorial and on recipe detail (hard block + reason),
never merely down-rank.
Acceptance: with `allergies: ["peanut"]`, zero peanut-containing recipes appear in
Discover, Home rows, Kitchen recommendations, search or "Let RUCHI choose"; recipe detail
for such a dish is unreachable by recommendation; a test proves the filter is a gate.

### High

**EX-02 — No food photography at all.**
Location: `public/` contains only 11 logo assets; `Recipe` has `heroEmoji`
(`types/index.ts:199`), `FoodVisual.tsx` draws an SVG plate + emoji; only 2 `<img>` on Home
(logo). [B] confirmed: every card's accessible image is the dish name with an emoji.
Problem: §4B and §10 require authentic dish photography as the primary design asset.
Severity: High (product-defining). Impact: the app reads as a well-typeset utility, not a
premium cookbook; no appetite trigger; recipe identity unverifiable.
Fix: image pipeline (curated per-recipe photography, credit/licence metadata, 4:3 + 16:9
derivatives), fall back to `FoodVisual` only where no image exists; add an
image-content audit so no stock photo misrepresents a dish.
Acceptance: every recipe marked "published" has an image whose subject matches the dish;
cards reserve aspect ratio (CLS 0); missing-image recipes visibly fall back.

**EX-03 — Home ignores the user's diet.**
Location: `HomeScreen.tsx:336-345` — `editorial.good` sorts all non-drink recipes by
protein and `editorial.quick` by time; neither consults `prefs.diet`. [B] the default
preference is `eggetarian` (`persistence/defaults.ts:9`) yet the first six "Cook something
good" cards are all chicken.
Problem: §8 makes dietary restrictions hard filters. The recommendation engine honours
diet (`match.ts:92-93`), but Home's editorial rows bypass the engine.
Severity: High. Impact: a vegetarian/eggetarian user is shown meat on the landing screen;
trust in every other filter collapses.
Fix: run editorial sections through the same diet gate (or derive from `recommend()`),
including the "Quick meals" rail.
Acceptance: with `diet: "vegetarian"`, no non-veg recipe id appears anywhere on Home;
test enumerates all Home sections.

**EX-04 — No URL per screen; refresh/share/back lose context.**
Location: `screens.ts:1` ("client-side, no URL routing"), `SafeArea.tsx:222-229`.
Severity: High. Impact: opening a recipe, refreshing, and landing on Home again; links
cannot be shared; browser/Android back exits instead of stepping back; deep links only
work through a notification query-param bridge.
Fix: map the seven screens to real routes (`/`, `/discover`, `/kitchen`, `/profile`,
`/recipe/[id]`, `/cook/[id]`, `/scan`) or at minimum sync `history.pushState` and handle
`popstate`.
Acceptance: deep link to a recipe renders it directly; browser back returns to the
previous screen; refresh preserves the recipe; no double history entries.

**EX-05 — Kitchen inventory is presence-only.**
Location: `KitchenItem.qtyKnown` (`types/index.ts:272`) is declared but never written;
`addItem/removeItem/setItemExpiry/clearKitchen` (`store/index.ts:1012-1035`) store an id
and optional expiry only; no purchase date, price, quantity, unit, barcode, consumption or
adjustment ledger.
Severity: High. Impact: "ingredients approaching expiry", "missing quantity" and
"why this recipe" can only ever be approximate; cannot support the pantry promise.
Fix: extend `KitchenItem` with `{qty, unit, purchasedAt, pricePaise, note}` plus an
append-only adjustment log; migrate the envelope; keep presence-only entry as a fast path.
Acceptance: adding 500 g paneer and cooking a 200 g recipe leaves 300 g and one audit
entry; presence-only items still work.

**EX-06 — Cooking never affects inventory.**
Location: `finishCook` (`CookingMode.tsx:261-305`) writes history + server completion;
`logCookedMeal` (`store/index.ts:1056-1095`) touches no inventory.
Severity: High (feature gap vs §7). Impact: stock never reflects reality; expiry and
"can I cook this" drift.
Fix: after an explicit confirmation on the completion screen, deduct resolved quantities
per ingredient, clamp at zero, write one ledger row per cook with the recipe id and
servings; never deduct on view/open.
Acceptance: completion deducts once, partial stock clamps, undo available, no deduction
when exiting mid-cook.

### Medium

**EX-07 — No meal-slot experience on Home.**
Location: Home renders "Cook something good" + "Quick meals"; meal slots exist only as
Discover categories (`taxonomy.ts`). §4D asks for breakfast/lunch/snack/dinner navigation
on Home.
Impact: a user at 8 a.m. sees dinner curries; no time-of-day relevance.
Fix: time-aware shelf (breakfast before 11, lunch 11–16, snack 16–19, dinner after) using
the existing category data; keep one editorial hero.
Acceptance: at 08:00 the first shelf is breakfast-only; at 20:00 dinner-only.

**EX-08 — Empty-kitchen demo card opens Scan, not the recipe.**
Location: `HomeScreen.tsx:1322` (`aria-hidden` wrapper) and `:1350` (`motion.button
onClick={onScan}`). [B] clicking "Paneer Egg Bhurji / Cook tonight" landed on the Scan
screen.
Impact: the most appetising element on Home is a dead end for the dish it advertises;
also a focusable control inside `aria-hidden` (see VIS-04).
Fix: make the demo card open the recipe (or clearly label it "See how scanning works").
Acceptance: the card opens `paneer-egg-bhurji`; no interactive element inside an
`aria-hidden` subtree.

**EX-09 — "Clear kitchen" is destructive with no confirmation.**
Location: `HomeScreen.tsx` ("Clear" beside the kitchen title), `KitchenScreen.tsx:228`
("Clear all").
Impact: one tap erases the pantry; no undo.
Fix: confirm sheet ("Remove all 12 ingredients?"), undo toast, or bulk-edit mode.
Acceptance: clearing requires confirmation and offers undo; tests cover both paths.

**EX-10 — Equipment preference is inert.**
Location: `prefs.equipment` (`defaults.ts:17`) is never read by `match.ts`; only
`recipe.equipment` is printed (`MealDetailScreen.tsx:430`).
Impact: a user without an oven is still recommended bakes.
Fix: filter/penalise by equipment in `recommend()`; surface "needs an oven" on cards.
Acceptance: with `equipment: ["stove","pan"]`, oven-only recipes never appear.

**EX-11 — Only total time exists.**
Location: `Recipe.timeMin`; `MealDetailScreen` shows one "min" stat; steps have
`durationMin` but no prep/cook/rest split.
Impact: "15 min" may hide 8 min of prep + 7 min cooking; can't plan.
Fix: add `prepMin`, `cookMin`, optional `restMin`; derive total; display breakdown.
Acceptance: detail and cards show prep/cook/total consistently; total = sum.

**EX-12 — Ingredients have no preparation state.**
Location: `RecipeIngredient` (`types/index.ts:178-186`) = id, qty, unit, scalable, optional.
UI prints "Onion 1 medium" with no "finely chopped".
Impact: beginners miss half the instruction; steps must carry it instead.
Fix: add `prep?: "chopped" | "diced" | "grated" | ...` to recipe lines; render after the
quantity; keep it out of measurement maths.
Acceptance: every ingredient row can show a prep state; snapshot test for one recipe.

**EX-13 — No batch nutrition totals.**
Location: nutrition band (`MealDetailScreen.tsx:207`) shows per-serving only; batch total
exists for cost (`totalCost`).
Impact: cooking for 4, the user cannot see the whole pot's protein/calories.
Fix: show "per serving / whole batch" toggle on the band.
Acceptance: 4-serving totals equal per-serving × 4 within rounding, from one calculation.

**EX-14 — Saturated fat, sugar and sodium do not exist in the data model.**
Location: `Nutrition` (`types/index.ts:143-160`) and `Ingredient.nutritionPer100` carry
kcal/protein/carbs/fat/fibre only; no recipe UI for the rest.
Impact: §5D cannot be satisfied; "healthy" claims rest on four numbers.
Fix: extend nutrient ids + records with provenance; render `—` until sourced.
Acceptance: no nutrient is displayed without availability; missing → `—`.

**EX-15 — Hero voice contradicts the caring brand.**
Location: `src/lib/content/pools.ts:53-54` — "Let's turn those ingredients into something
dangerous." [B] it is the live empty-kitchen headline.
Impact: §2/§3 tone is warmth and care; "dangerous" reads aggressive and slightly unsafe
for a food app aimed at beginners.
Fix: replace with a comforting line from the same pool; add a tone lint list for
violence/guilt/fitness-shame words.
Acceptance: no headline pool contains violent or shaming language.

**EX-16 — Scan is account-gated in a guest-first product.**
Location: `ScanScreen` [B] shows "Scanning needs a free account", with "Type instead".
Impact: the signature differentiator is unavailable to the guest the app otherwise
welcomes; unclear value before signup.
Fix: product decision — either allow a limited guest scan (rate-limited) or set
expectations on Home ("Sign in to scan"); make the trade-off explicit in copy.
Acceptance: no dead-end; guest always has a working path.

### Low

**EX-17 — "4+" serving button computes exactly 4.**
Location: `MealDetailScreen.tsx:26` (`PEOPLE_OPTIONS = [1,2,3,4]`), label "4+" at `:255`.
Impact: label promises more than the app can do.
Fix: label "4" or implement 5–8.
Acceptance: label matches behaviour.

**EX-18 — Dead UI code.**
Location: `HomeScreen.tsx:1268` `_SignatureScanOffer` is never rendered.
Impact: maintenance noise; misleading size.
Fix: delete or wire it.
Acceptance: no unused component exports.

**EX-19 — No evening planning or feedback loop.**
The brief's "before sleeping, optional plan for tomorrow" and explicit preference feedback
do not exist; `recentCooked` is the only behavioural signal.
Impact: personalization stays static.
Fix: post-cook one-tap "more like this / less like this" feeding a transparent preference
store; optional tomorrow plan.
Acceptance: feedback changes the next recommendation order and is inspectable.

## 4. What is genuinely strong (keep)

- Deterministic engine with explainable reasons (`match.ts`) and graceful AI fallback.
- Availability-first nutrition: `—` for unavailable, explicit "Partial estimate" text on
  cards and detail ([B] seen on Chicken Chettinad), no zero-substitution.
- Cooking mode: real one-shot completion guard, per-step timer that resets on step change,
  resume-after-exit, help grounded in substitutions.
- Serving scaling is correct in the browser: 1 → 4 changed banana 1→4, oats 20→80 g,
  milk 150→600 ml.
- Typography/token system is coherent and editorial (`globals.css:9-80`).
- Keyboard-accessible cards (`ui.tsx:92-108`), reduced-motion support, focus-visible rings.
- 1 266 passing tests; security headers and a strict CSP (`next.config.ts`).

## 5. Phase A scorecard baseline

| Metric | Baseline | Evidence |
| --- | --- | --- |
| Defined acceptance journeys completed | 0 / 18 (5 partial browser checks) | §6 |
| Critical safety defects | 1 (allergies unenforced) | EX-01 |
| Dietary hard-filter violations | 1 (Home ignores diet) | EX-03 |
| Duplicate completion records | 0 observed | completion guard |
| Unavailable nutrients shown as zero | 0 observed | `isNutrientAvailable` |
| Unsupported measurement conversions | 0 | 5 foods still unresolved |
| Broken primary navigation | 0 | [B] nav works |
| Incorrect serving calculations | 0 | [B] 1→4 scaling |
| Recipe images | 0 of 163 | public/ |
| Critical accessibility defects | 1 (focusable inside aria-hidden) | EX-08/VIS-04 |

## 6. Browser checks actually performed

At 390 × 844 on the dev server: Home renders; no horizontal overflow
(`scrollWidth === clientWidth === 390`); Discover renders with counts; a card opens
Banana Oats Smoothie; servings 1 → 4 scale quantities; Start cooking enters step 1 of 3
with a timer and hidden nav; Exit returns to the recipe; Scan shows the account gate.
Not tested: Kitchen, Profile, scan capture, completion, timer countdown, 360/375/430/tablet,
keyboard-only operation, screen-reader output, production build.
