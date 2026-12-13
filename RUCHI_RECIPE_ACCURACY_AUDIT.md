# RUCHI — Recipe Accuracy Audit

Date: 11 December 2026
Scope: full local catalog, with a detailed review of the ten One-Pan Kitchen recipes.

## 1. Totals

| Item | Result |
| --- | --- |
| Recipes in catalog | 173 |
| Recipes passed through the automated integrity scan | 173 |
| Recipes reviewed line by line in this pass | 10 (One-Pan Kitchen) |
| Recipes with unresolved ingredient references | 0 |
| Recipes with fewer than three steps | 0 |
| One-Pan Kitchen recipes | 10 |
| One-Pan recipes marked estimated | 10 |
| One-Pan recipes physically tested by RUCHI | 0 |

The automated scan checked: stable IDs, every `ingredientId` against the ingredient table, step count, declared nutrition presence, total time, and the One-Pan time split.

## 2. One-Pan Kitchen corrections

| Recipe ID | Display name | Correction |
| --- | --- | --- |
| `livezy-tandoori-rice` | One-Pot Tandoori Chicken Rice | Added prep/cook/rest split (10 + 30 + 5 = 45). Replaced “small splash” with 30 ml. Chicken safety stays at 74°C. |
| `livezy-pepper-chicken-potato` | Pepper Chicken & Potato Pot | Added prep/cook split (8 + 27 = 35). Kept zero added oil. |
| `livezy-lemon-chicken` | Lemon Pepper Chicken | Added prep/cook split (10 + 12 = 22). |
| `livezy-paneer-onion` | Onion Tomato Paneer | Added prep/cook split (8 + 14 = 22). Replaced “small splash” tip with 30 ml. |
| `livezy-paneer-tawa` | Coconut Lime Tawa Paneer | Added prep/cook/marinate split (5 + 10 + 30 = 45). |
| `livezy-bhendi-pepper` | Pepper Bhindi Fry | Added prep/cook split (8 + 17 = 25). |
| `livezy-coconut-cabbage` | Coconut Cabbage Stir-Fry | Added prep/cook split (6 + 12 = 18). |
| `livezy-mushroom-pepper` | Garlic Pepper Mushrooms | Added prep/cook split (6 + 14 = 20). |
| `livezy-cauliflower-egg` | Cauliflower Egg Fried Rice | Added prep/cook split (8 + 14 = 22). Confirmed no raw or cooked rice in the ingredient list. Egg safety stays at 71°C. |
| `livezy-brinjal-omelette` | Brinjal Omelette Rings | Added prep/cook split (9 + 19 = 28). Egg safety stays at 71°C. |

All ten keep their original internal IDs. Favourites, plans, saved recipes and household records are not broken.

## 3. Catalogue correction outside the collection

`recipes-i.ts` — the chicken sear step said “cook 8–10 minutes until done through”.
It now states: cook 8–10 minutes, stop at 74°C in the thickest piece, or cut the centre and check that the flesh is white and the juices run clear. The safety note now gives the same 74°C target.

## 4. Measurement and scaling checks

| Check | Result |
| --- | --- |
| Four servings of One-Pot Tandoori Chicken Rice | 600 g chicken, 280 g raw rice, 100 g curd, 500 ml water |
| Two servings of Tandoori Chicken Rice plus two servings of Cauliflower Egg Fried Rice | 140 g raw rice, 250 g cauliflower, 2 eggs before pantry subtraction |
| Pepper Chicken & Potato Pot adds oil | No |
| Cauliflower Egg Fried Rice adds rice | No |
| Lime/lemon tawa paneer counts citrus twice | No — one `lemon` line with a lemon/lime substitution |
| Chicken recipes carry a 74°C safety check | Yes |
| Egg recipes carry a 71°C safety check | Yes, where egg is a core ingredient |

Cooking time is shown as a guide. It is not automatically multiplied by servings.

## 5. Nutrition, cost and allergens

- Nutrition is calculated from ingredient records. 172 of 173 recipes have at least one unresolved line because a spice or volume line has no density or piece weight on record. The UI labels those values as partial or unavailable, not zero.
- Cost is an estimate from the local ingredient price table. Unknown prices stay unknown and are shown as “at least”.
- The audit did not invent new nutrition figures, grocery prices or cooking results.
- Allergen data comes from the existing `src/lib/food/allergens.ts` rules. No new allergen claim was added in this pass.

## 6. Regional and naming review

The ten display names now match the approved list. Alternative names remain as search aliases. Telugu names were revised to natural kitchen usage:

| English | Telugu |
| --- | --- |
| One-Pot Tandoori Chicken Rice | టండూరీ చికెన్ రైస్ |
| Pepper Chicken & Potato Pot | పెప్పర్ చికెన్ మరియు పొటాటో |
| Lemon Pepper Chicken | నిమ్మకాయ పెప్పర్ చికెన్ |
| Onion Tomato Paneer | ఉల్లిపాయ టమాటా పనీర్ |
| Coconut Lime Tawa Paneer | కొబ్బరి నిమ్మకాయ టవా పనీర్ |
| Pepper Bhindi Fry | పెప్పర్ బెండకాయ వేపుడు |
| Coconut Cabbage Stir-Fry | కొబ్బరి క్యాబేజీ వేపుడు |
| Garlic Pepper Mushrooms | గార్లిక్ పెప్పర్ మష్రూమ్స్ |
| Cauliflower Egg Fried Rice | కాలీఫ్లవర్ ఎగ్ ఫ్రైడ్ రైస్ |
| Brinjal Omelette Rings | వంకాయ ఆమ్లెట్ రింగ్స్ |

## 7. What remains unverified

- No recipe was physically cooked in this pass.
- No new grocery prices were collected.
- 163 existing recipes were scanned automatically but not re-read line by line.
- Some old catalogue steps still use loose words such as “splash” or “a little”. They were not all rewritten in this pass.
- Recipe timings remain estimates and can vary with pan, heat source and ingredient size.

## 11. Status after the 11 December photography pass

- The photography catalogue is complete (173 / 173 images), but that is **not** a recipe accuracy audit.
- Automated integrity coverage remains 173 / 173 (IDs, ingredient references, step counts, declared nutrition, total time).
- Line-by-line human review still covers 10 recipes (One-Pan Kitchen) plus the documented catalogue fixes in section 3.
- The remaining 163 recipes have had image review only. Their quantities, scaling, raw/cooked distinctions, timings, allergens, diet labels, grocery maths and Telugu wording are **not yet individually verified**.
- Serving-change behaviour in Cooking Mode and estimated nutrition/cost labelling were not re-tested in this pass.

## 12. Second pass — 11 December 2026

### What this pass actually covered

| Check | Result |
| --- | --- |
| Recipes in the catalog | 173 |
| Recipes through the automated consistency scan | 173 |
| Recipes read line by line and corrected in this pass | 18 |
| One-Pan Kitchen recipes re-confirmed | 10 |
| Recipes physically cooked | 0 |
| Recipes with unresolved ingredient references | 0 |

The scan read every recipe's names, ingredient records, steps, servings, times, diet, allergens and nutrition together. It checked: unknown ingredient ids, duplicate ingredient lines, fat listed but never used, fat used but never listed, raw/cooked rice wording, dried pulse bought but cooked pulse named, optional garnish use, time arithmetic, diet versus ingredients, Telugu presence, vague measures ("a splash", "to taste") and declared versus calculated calories.

### Corrections at the source

| Recipe | Defect | Correction |
| --- | --- | --- |
| `egg-rice` | Bought 200 g raw rice, step said "200 g cooked rice" | Step now names the 200 g raw weight, the ~500 g cooked yield, and what to do without leftovers |
| `chana-rice` | Bought 100 g dried chana, step said "100 g boiled chana" | Step now states the overnight soak, ~250 g cooked yield and the canned equivalent |
| `chana-masala-quick` | Bought 150 g dried chana, step said "150 g pre-boiled" | Step now states soak, boil, ~375 g cooked yield and the canned equivalent |
| `rava-idli` | Ghee, mustard seeds and curry leaves were bought but no step used them | Added a tempering step; batter step folds it in |
| `masala-omelette` | "Small handful of coriander" | "The 10 g coriander" from the list |
| `dal-rice` | "Add hot water a splash at a time" | "1 tbsp at a time" |
| `andhra-chicken-curry` | "Adjust water to taste" | "2 tbsp at a time if it thickens too far" |
| `onion-uttapam` | "A splash of water" | "Up to 2 tbsp water" |
| `shahi-paneer` | "A splash of the cooking water" | "2 tbsp of the measured cooking water" |
| `matar-paneer` | "A splash of water" | "2 tbsp water" |
| `chicken-tikka-masala` | "A splash of water" in the masala | "2 tbsp water" |
| `baingan-bharta` | "Rub with a little oil" | "1 tsp of the measured oil" |
| `masala-dosa` | "A splash of water" in the potato masala | "1 tbsp water" |
| `moong-khichdi` | "A splash of hot water" | "2 tbsp at a time" |
| `mutton-keema` | "Peas + splash of water" | "Peas with 2 tbsp water" |
| `mutton-sukka` | Tip said "add a splash" | "2 tbsp at a time" |
| `aloo-posto` | "A splash of the soaking water" | "100 ml warm water to soak; 2 tbsp to grind" |
| `kadhi-pakora` | "A splash of water" into the batter | "2 tbsp water" |

### Shared defects fixed in code

1. **Cooking-step text used a different serving rule from the ingredient list.** At four servings the list capped oil and spices at 1.5×, but the step prose doubled them (for example "3 tbsp oil" against "2¼ tbsp"). `scaleStepTextForRecipe()` now applies the same per-unit factor, with the smaller factor winning when one unit covers several lines. `StepInstruction` passes the recipe.
2. **A small positive quantity could print as zero.** `formatNumber()` now returns a two-decimal number instead of "0" for values below ⅛.
3. **The bottom navigation overflowed at very narrow widths.** Labels hide below 260 px, icons stay, and every tab keeps an `aria-label`.

New regression tests: `src/lib/data/__tests__/recipe-consistency.test.ts` (6 tests) and 3 new cases in `src/lib/engine/__tests__/units.test.ts` and `src/components/__tests__/cooking-step-instruction.test.ts`.

### Scaling and grocery regression checks

| Check | Result |
| --- | --- |
| One-Pot Tandoori Chicken Rice at 4 servings (browser) | 600 g chicken, 280 g rice, 100 g curd, 500 ml water, 12 g ghee, 10 g coriander |
| Cauliflower Egg Fried Rice | Adds cauliflower and eggs; adds zero rice |
| Pepper Chicken & Potato Pot | No oil ingredient, no oil step |
| Coconut Lime Tawa Paneer | One citrus line with a lemon/lime substitution |
| Missing-grocery list for 4 servings | 6 named ingredients; no salt, water or spices |
| Same ingredient in two planned meals | Aggregated before stock subtraction (existing test passes) |
| Partly priced list | Subtotal shown, unpriced lines named, total stays unknown |

Browser evidence for the first row is in `RUCHI_FINAL_DESIGN_REVIEW.md`, section 6.

### Open questions, not silently closed

- **Telugu names:** 141 recipes have no Telugu name. Regional wording for those dishes is unverified; no names were invented in this pass.
- **Prep/cook split:** 163 recipes still have only a total time. Splitting them would invent timings, so they are unchanged.
- **Nutrition:** 65 recipes have declared calories more than 35% away from the value computed from the ingredient table. Both are estimates; the UI already labels partial evidence. Neither number was changed.
- **Vague descriptors:** 35 phrases remain, mostly sensory ("a little bite", "about 20 seconds"). They are not quantity instructions.
- **Desk review only:** no recipe was cooked or tasted. Every recipe keeps its estimated status.

## 13. Third pass — 11 December 2026: deep reconciliation

A new deep scan (`scripts/audit-deep.mts`) checked every recipe for listed ingredients the method never uses. It flagged 58 of 173 recipes. Each flag was read in context by recipe ID; generic wording such as "the vegetables", "the spices", "the florets" or "the dal" hid listed items, while most remaining flags are optional lines that are correctly optional.

Corrections at the source (method now names the listed item and quantity):

- `egg-fried-rice`, `upma`, `paneer-paratha`, `chicken-chettinad`, `mutton-sukka` — loose measures ("a little…") replaced with measured amounts (400 ml water, 1 extra tbsp (15 ml), 2 tbsp at a time, 2 tbsp water).
- `sambar-rice` — rice step now states the 150 g raw weight, 300 ml water and ~500 g cooked yield; vegetables named (carrot, potato).
- `dal-rice` — optional onion now named in step 1.
- `dal-fry` — "the washed dal" → the listed 100 g toor dal.
- `tomato-rasam` — "cooked dal" → the listed 30 g cooked toor dal.
- `matar-paneer` — dry spices named with quantities (turmeric, chili powder, coriander powder, salt).
- `sambar` — vegetables named (onion, tomato, carrot, potato, 100 g okra).
- `avial` — listed vegetables named (carrot, French beans, potato, drumstick, pumpkin, brinjal) with turmeric and salt quantities.
- `gobi-65`, `gobi-manchurian` — "florets" → the listed 300 g cauliflower florets; salt quantity named in gobi-manchurian.
- `aloo-sandwich` — bread slices and green chutney named.
- `vada-pav` — pav identified as the 4 bread rolls; an unlisted curry-leaves tempering was removed.
- `dal-palak` — listed cumin added to the ghee tadka.
- `set-dosa` — onion, coriander leaves and salt folded into the batter step.
- `samosa` — filling spices named (½ tsp garam masala, ½ tsp chili powder).
- `dum-chicken-biryani` — the 2 sliced green chilies added to the marinade step.
- `tandoori-chicken-pan` — marinade contents named with quantities instead of "everything".
- `kadai-chicken`, `chicken-keema`, `mutton-curry`, `prawn-masala`, `egg-biryani`, `egg-masala`, `chicken-kolhapuri`, `mutton-keema`, `mutton-rogan-josh`, `fish-curry`, `kerala-fish-curry`, `andhra-chicken-curry` — generic "spices" replaced with the listed spice names and quantities, including salt where it was missing from the method.
- `mutton-biryani` — "herbs" → the listed 10 g mint.
- `malai-kofta`, `dum-aloo`, `veg-kolhapuri`, `baingan-bharta` — listed spices and salt named; optional coriander leaves named as optional in baingan-bharta.
- `livezy-brinjal-omelette` — batter spices named (black pepper, turmeric, garam masala, salt).
- `livezy-paneer-tawa` — "citrus juice" → lemon juice (the listed lemon).
- `livezy-mushroom-pepper` — "warm the oil" → coconut oil (the listed fat).
- `rava-dosa` — curry leaves, coriander leaves (optional) and salt added to the batter step.
- `veg-paniyaram` — salt folded into the batter.
- `bhel-puri`, `pani-puri`, `dahi-puri` — sev named as the listed nylon sev with quantity; pani-puri salt added to the blend.

After these fixes the deep scan flags 22 of 173 recipes, and every remaining flag is an optional ingredient line (for example optional peas in upma, optional onion in the Maggi variants). Optional lines that a cook may skip are correctly not forced into the method.

### What stays open

- Telugu names: 141 recipes still have none. No names were invented; regional wording for those dishes remains unverified.
- Prep/cook split: 163 recipes still carry only a total time. Splitting them would invent timings.
- Nutrition: 64 recipes have declared calories more than 35% away from the computed value. Both are estimates; the UI labels partial evidence. Neither number was changed.
- Sensory phrases ("a little bite", "about 20 seconds") remain; they are not quantity instructions.
- Desk review only: no recipe was cooked or tasted. Every recipe keeps its estimated status, and unknown nutrition/price values stay unknown.


## 14. Fourth pass — 11 December 2026: serving accuracy, household journeys, Telugu coverage

### Serving trace (1, 2, 4, 6)

A full sweep over all 173 recipes compared the calculated ingredient-list quantities against the step text the cook sees, at 1, 2, 4 and 6 servings. Findings and fixes:

- **Prep-word quantities never scaled** ("2 chopped tomatoes", "1 sliced onion", "8 curry leaves", "2 bananas", "½ lemon"). The scaler in `src/lib/engine/units.ts` now handles number → prep word → food mentions, rounding countable foods up to whole items (a cook cannot add ½ egg to a marinade). Times, temperatures, whistles, ratios and lengths still never match.
- **Dum Chicken Biryani step 1** said "the 2 sliced green chilies" at every serving count; reworded to "the 2 green chilies, sliced" so it scales: 2 at 2 servings, **4 at 4 servings**, 6 at 6.
- **Tandoori step 3** said "Add the measured water" with no number; now names the listed 250 ml, so a cook sees 125 / 250 / **500 ml at 4** / 750 ml. The optional 30 ml top-up scales separately (15 / 30 / 60 / 90 ml); the two are alternatives, not a sum-to-total pair. The 74 °C doneness temperature never scales.
- **32 recipes quoted "X cups water" in steps with no water ingredient line**, so cup mentions had no scaler factor and stayed fixed. Each now lists its water (cups × 240 ml, the conversion already implied by those step texts): `dal-rice` 600 ml, `tomato-rice` 480, `upma` 720, `veg-pulao` 420, `oats-veg-bowl` 360, `chicken-pulao` 456, `soya-chunks-curry` 720, `moong-khichdi` 960, `egg-curry` 240, `jeera-rice` 360, `dal-tadka` 480, `dal-fry` 480, `sambar-rice` 480, `aloo-curry` 360, `sambar` 480, `sweet-corn-soup` 600, `one-pot-veg-rice` 600, `mixed-veg-curry` 240, `chicken-rice` 600, `chana-rice` 600, `ghee-rice` 480, `dal-palak` 480, `tomato-pappu` 480, `tomato-rasam` 600, `pepper-chicken-soup` 720, `ven-pongal` 960, `appam` 240, `shahi-paneer` 240, `dal-makhani` 720, `malai-kofta` 240, `kadhi-pakora` 720, `dum-chicken-biryani` 1920 (its par-cook boil). Cups in prose and ml in the list are treated as the same water by the scaler.
- **6 servings was unreachable**: the shared `People` type is now `1 | 2 | 3 | 4 | 6`, and the pickers in Recipe Detail, Cooking Mode and Profile match. The old "4+" labels are gone.
- The cookbook print stays a fixed 2-serving document with no servings control — it is the "where scaling is supported" exception by design.

Rendered-UI verification (headless Chrome, fresh dev server on port 3101): Dum Chicken Biryani at 4 servings in Cooking Mode shows "the 4 green chilies, sliced" at step 1 and "Boil 16 cups water with 2¼ tsp salt" at step 3. New regression test `src/lib/engine/__tests__/serving-text-visible.test.ts` asserts the visible text for both named cases at 1/2/4/6, the non-scaling promises (times, whistles, temperatures, ratios, lengths), and grocery `scaledQuantity` agreement. Split additions that must sum to a total were checked where a recipe splits one ingredient across steps; the Tandoori water top-up is an optional alternative, not part of the main addition.

### Signed-in household journeys (local stack)

The existing local Supabase stack was started (`supabase start`, migrations 0001–0011 applied) and the app's backend destination verified before any data was written: `http://127.0.0.1:54321`. `.env.local` still points at the remote project; nothing was seeded against it. Two local test accounts were used through the app's own data layer (`apply_pantry_item`, `apply_household_purchase`):

- **Same account, two profiles:** seeded 1 kg rice, then independent purchases of 2 kg and 3 kg from two separate signed-in clients. Both profiles settle at **6000 g**, with exactly **2 purchases** and **₹300.00** of expenses. Retrying both purchases returned `duplicate` and left stock, purchases and expenses unchanged. The reverse order on a second account also settled at 6000 g with 2 purchases.
- **Different accounts:** account B selecting account A's pantry rows returned 0 rows; B's own purchase applied only under B (A stayed at 6000 g / 2 purchases / ₹300.00). The store-level A → B switch tests in `account-switch-isolation.test.ts` cover the device boundary: B never sees A's ledger, A's pending profile write is retired rather than re-attributed, and A's paused cook and session token are cleared. SQL-layer convergence and isolation remain proven by `verify-0010.sh`, `verify-0011.sh`, `verify-0009.sh` and `verify-local.sh`, all exit 0.

**Browser-level sign-in is still blocked by one dependency:** the app's identity authority is Clerk (email-code, PKCE). Clerk sessions cannot be minted against the local Supabase stack, and no local Clerk test mode exists in this environment, so the two-browser UI sign-in journey could not run end-to-end in Chrome. Everything beneath sign-in — the data layer, convergence, idempotent retries, and cross-account isolation — was verified against the local stack and the store's real sign-in actions. The exact blocker is Clerk, not Supabase: Docker was started and the local stack came up healthy.

### Telugu dish names

Inventory generated from the parsed catalogue: 173 recipes, 33 with a Telugu name, 140 missing (the brief said 141; the catalogue count wins). **136 names were added** in natural Telugu script — familiar transliterations for borrowed names (చికెన్ బిర్యానీ, పన్నీర్ బటర్ మసాలా, మ్యాగీ variants), recognisable regional names preserved (పెసరట్టు, పులియోదరై, బిసిబేలే బాత్, అవియల్, వెన్ పొంగల్), and descriptive Telugu where English is descriptive (గుడ్డు వేయించిన అన్నం, మిశ్రమ కూరగాయల కర్రీ). 169 of 173 recipes now carry a Telugu name.

**Remaining open (4)** — kept for fluent-speaker review rather than guessed:

| Recipe | English | Proposed Telugu | Uncertainty |
|---|---|---|---|
| `ghee-rice` | Ghee Rice | నెయ్యి అన్నం | None in wording; held only because నెయ్యి అన్నం reads generic next to the existing `dal-rice` పప్పు అన్నం pattern — a speaker should confirm the household-register term. |
| `paneer-tikka-pan` | Paneer Tikka (pan) | పన్నీర్ టిక్కా | "Pan" suffix is a format note, not part of the dish; confirm whether the catalogue keeps the తవా/పాన్ qualifier or drops it. |
| `andhra-chicken-curry` | Andhra Chicken Curry | ఆంధ్ర చికెన్ కర్రీ | Regional label "Andhra" — confirm a fluent speaker reads ఆంధ్రా as the culinary region rather than the political state. (Existing catalogue uses ఆంధ్ర-style transliterations elsewhere.) |
| `kerala-fish-curry` | Kerala Fish Curry | కేరళ చేపల కర్రీ | Same regional-register question as above; no conflict with `fish-curry` చేపల కర్రీ. |

Display: Telugu names now render in Discover/recipe cards (`RecipeCard.tsx`), Recipe Detail, Cooking Mode header, and cookbook print. Verified live: the Dum Chicken Biryani card and Cooking Mode header show దమ్ చికెన్ బిర్యానీ. Telugu-script search works through `searchRecipes`: చికెన్ బిర్యానీ → `quick-chicken-biryani`, `dum-chicken-biryani`; పెసరట్టు → `pesarattu`; దమ్ చికెన్ బిర్యానీ → `dum-chicken-biryani`. **No fluent-speaker review has taken place** — all 136 new names are agent-authored and listed here with the 4 open entries for a speaker to confirm.

Two pre-existing data notes for the speaker: `jeera-rice` currently carries పప్పు తాడ్కా, the same name as `dal-tadka` — this looks like a data error and was not silently changed; `dal-rice` పప్పు అన్నం and `curd-rice` పెరుగు అన్నం follow the అన్నం pattern used for the new names.

### 200% zoom

At 200% zoom (640 CSS px viewport at deviceScaleFactor 2 over a 1280 CSS px surface, Cooking Mode, step 3): no horizontal overflow (`scrollWidth == clientWidth == 640`), the **Next** main action is fully in viewport, and the step text — including the Telugu name and the scaled quantities — is readable. The step **timer Start button sits below the fold** at this zoom (top 534 px in a 450 px viewport) and needs a scroll to reach; the timer clock itself is visible. The earlier 640 CSS-pixel emulation result (no overflow) is retained as responsive-layout evidence. Physical Android keyboard and safe-area behaviour remain **not verified on hardware** and are listed separately.

### Checks (this pass)

- `npm run typecheck` — pass.
- `npm run lint` — pass (no ESLint warnings or errors).
- `npm test` — 1617 passed, 1 skipped (110 files).
- `npm run build` — pass.
- `verify-local.sh`, `verify-0009.sh`, `verify-0010.sh`, `verify-0011.sh` — all exit 0.
- Rendered-UI checks above were made on a fresh dev server (port 3101) after the long-running port-3100 server was found stale (its chunk requests abort mid-load, leaving the boot splash forever). That stale server is a local-environment artefact, not an app defect found in this pass; the app itself boots and renders normally on a fresh server.

### Evidence separation (unchanged)

- Images: 19 dishes inspected individually at native size in the second pass; the remaining 154 reviewed on 4-per-page contact sheets (`review/photo-batches4/`, 39 sheets) in the third pass, with full-resolution checks on every suspect. 173/173 records read `verified`. Approved assets preserved.
- Automated ingredient scanning (deep scan) and individual recipe review are recorded separately in §12–13; this pass adds the serving-text sweep as a third, distinct method.

## 15. Provider resolution, browser sync, water entries, whole eggs, timer keyboard (this pass)

### 15.1 Which provider signs a user in today

`AuthCard` reads the switch in one order (no other path exists): `isClerkEnabled()` → `ClerkAuthCard` (email one-time code + Google); otherwise `isSupabaseConfigured()` → `SupabaseAuthCard` (email + password); otherwise the "accounts aren't set up" note.

`isClerkEnabled()` is true only when **all** of these hold: a `pk_test_…` publishable key, `NEXT_PUBLIC_CLERK_ENABLED=true|1`, and `NODE_ENV !== "production"`. The production gate is in code, so a production build can never open Clerk from an env var.

Current local configuration (names only, no values): `.env.local` has `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (a development key), `CLERK_SECRET_KEY`, `GEMINI_API_KEY`, VAPID keys, `CRON_SECRET`. **`NEXT_PUBLIC_CLERK_ENABLED` is absent**, so the default build renders the Supabase email/password card. The earlier run that reached Clerk had the flag exported in that dev server's environment; it was not a product change. The Supabase fallback is still present and was used for this pass: an isolated dev instance on port 3101 with `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`, the local publishable key, and `NEXT_PUBLIC_CLERK_ENABLED=false`. `.env.local` itself was not edited, so production authentication is unchanged.

Observed in that instance: the visible card reads "Save your cooking progress." with Email + Password fields, no "Email me a code", no Google button, and zero `clerk` script tags in the DOM. Signing in through that form navigated to Home and Profile then showed "Hey ruchi-a" and `ruchi-a@test.local`.

### 15.2 Same account, two browser profiles (visible UI)

Two isolated Chrome profiles, both signed in through the form to `ruchi-a@test.local`. Rice seeded at 1 kg through Kitchen → Add item. With only the Supabase host blocked (`Network.setBlockedURLs`; `navigator.onLine` stayed true but `fetch` to the API failed), profile A bought 2 kg at ₹60/kg (₹120) and profile B bought 3 kg at ₹60/kg (₹180) in Quick bill → Confirm purchases. Both showed "Purchases recorded in your pantry and budget."

After unblocking, **both UIs show 6000 g rice** and Profile shows **CONFIRMED ₹300** with ₹7,700 remaining. Storage agrees: `pantry_items` rice = 6000 g, `grocery_purchases` = 2 rows totalling 30000 paise, `expense_records` = 2 rows totalling 30000 paise. Two consecutive reloads of each profile left 6000 g and 2 purchases / ₹300 unchanged.

Passed through the visible UI: sign-in, pantry seed, both purchases, the displayed balances. Checked only in storage/SQL: the purchase/expense rows themselves and the exactly-two count.

### 15.3 Account A → B on the same device

In one profile: signed out A, signed in B through the same form → "Hey ruchi-b", `ruchi-b@test.local`, B's Kitchen showed no rice row and B's confirmed spend was not ₹300; A's pending offline edit (rice raised 6000 → 6002 g with the backend blocked) was **not visible to B**. Signing back in to A and unblocking synced that edit **exactly once** — UI and `pantry_items` both read 6002 g, not 6004.

Active-cook isolation is covered by the store tests in `account-switch-isolation.test.ts` (A's paused cook and session token are cleared on switch), not re-driven in the browser this pass.

### 15.4 The new water entries

53 recipes carry a water line; the 32 added last pass are exactly `cups × 240 ml` (dal-rice 600 = 2½, tomato-rice 480 = 2, upma 720 = 3, sambar 480 = 2, ven-pongal 960 = 4, dum-chicken-biryani 1920 = 8, and so on). Every step that names cups matches the line: displayed amount and serving calculation agree at 1/2/4/6.

Purpose: absorbed liquid for rice, pulao, khichdi, pongal, curries and soups; **one** drained case — Dum Chicken Biryani parboils rice in 8 cups and drains it immediately; several split cases (dal-tadka, sambar, moong-khichdi, dal-makhani) where the water is added in two steps but the list shows the single total. The "drain" hits in tomato-rice/veg-pulao/chicken-pulao/jeera-rice are draining the **soaked** rice, not cooking water.

Grocery impact — a real defect was found and fixed. `recipeRequirement()` (used by the meal-plan grocery and the thali builder) included every non-optional line, so water became a line with no price, which showed "3.84 l to buy · Unpriced" and made the plan total `null`, blocking a confirmed trip. It now skips the same assumed-pantry set the rest of the app uses (`water`, `salt`, `oil`, basic spices). Worked example, Dum Chicken Biryani at 4 servings with 2 kg rice in stock: before the fix water appeared as an unpriced purchase line; after it the lines are chicken-breast, rice, curd, onion, green-chili, mint, coriander-leaves, ghee only — no water line, no pack purchase, no change to spending, and no pantry deduction (the ingredient is still excluded from stock). `deductRequirements()` never touches water because there is no pantry item for it.

### 15.5 Divisible and whole items

- **Eggs are whole.** 3 eggs (two-serving baseline) now read "2" for one serving in the list and "Crack 2 eggs" in the step, "6"/"Crack 6 eggs" at four, "9" at six — the earlier "1½ eggs" is gone. Implemented in the one shared place (`scaledQuantity`, plus both step-text passes) so list, prose and nutrition agree. One existing component test asserted the old "4½ eggs" and was corrected to "5 eggs" with the reason.
- **A halved onion stays divisible.** `ghee-rice` onion reads ¼ medium / ½ medium / 1 medium / 1½ medium at 1/2/4/6.
- Both biryani regression cases stay distinct: Dum at 4 is 600 g chicken + 400 g rice; Tandoori at 4 is 600 g chicken + 280 g rice + 500 ml water (its optional 60 ml top-up is an alternative to the main addition, not a sum).
- Times, temperatures (74 °C), whistles, ratios and lengths remain untouched; new tests cover water exclusion from grocery, the egg rule and the onion fractions.

### 15.6 Telugu — 173/173 populated

`jeera-rice` had no Telugu name (the earlier report's claim that it duplicated పప్పు తాడ్కా was wrong; a programmatic check now shows **no duplicate Telugu names**). It is now జీరా అన్నం. The four held-open names are applied as proposed: `ghee-rice` నెయ్యి అన్నం, `paneer-tikka-pan` తవా పనీర్ టిక్కా, `andhra-chicken-curry` ఆంధ్ర కోడి కూర, `kerala-fish-curry` కేరళ చేపల కూర.

Coverage: **173 of 173** recipes carry a non-empty Telugu name (0 open by data). All four return themselves first in `searchRecipes` on their Telugu text. Rendered in the UI: searching నెయ్యి అన్నం in Discover returns the Ghee Rice card with both names, and its Recipe Detail and Cooking Mode header both show నెయ్యి అన్నం. Fluent-speaker approval: **none** — all names, including the four new ones, remain agent-authored and need speaker review.

### 15.7 200% zoom, timer and step advance by keyboard

At 640 × 450 CSS px (deviceScaleFactor 2) in Cooking Mode for Ghee Rice, no horizontal overflow (`scrollWidth == clientWidth == 640`). Using only the keyboard: **10 Tabs** reach the timer Start button (top 171 px, fully in view — no scroll needed at step 1); **Enter** starts it (clock 4:00 → 3:58, control becomes "Pause"); **3 more Tabs** reach "Next →"; **Enter** advances to STEP 2 OF 3 with a fresh 18:00 timer. No sticky bar, overlay or scroll container blocked focus or activation. A control below the fold at other steps is reachable because Tab focus scrolls it into view; the earlier step-3 measurement (Start at 534 px in a 450 px viewport) is retained.

Physical Android keyboard and safe-area behaviour remain unverified on hardware. The zoom evidence is CDP device-metric emulation, not the Chrome desktop menu's own zoom.

### 15.8 Checks

- `npm run typecheck` — pass.
- `npm run lint` — pass, no warnings or errors.
- `npm test` — 1621 passed, 1 skipped (110 files).
- `npm run build` — pass.
- `bash supabase/tests/verify-local.sh`, `verify-0009.sh`, `verify-0010.sh`, `verify-0011.sh` — all exit 0.
- All changes remain local and uncommitted; One-Pan Kitchen branding and every approved image are unchanged.
