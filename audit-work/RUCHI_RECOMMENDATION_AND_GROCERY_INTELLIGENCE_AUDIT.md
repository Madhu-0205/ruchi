# RUCHI — Recommendation and Grocery Intelligence Audit

Phase A · read-only · 27 November 2026
Companions: `RUCHI_MASTER_PRODUCT_QUALITY_AUDIT.md` (MPQ-01), `RUCHI_INDIAN_CULINARY_AUTHENTICITY_AUDIT.md` (ICA-01/05).

---

## 1. Recommendation architecture as built

One deterministic scorer, three surfaces, one policy module.

- **Eligibility** (`src/lib/food/recommendation-policy.ts`): diet hard gate, allergen hard
  gate, `needs_review` documented as a refusal.
- **Scoring** (`src/lib/engine/match.ts`): core-ingredient coverage (60 pts), time fit (10),
  budget fit (8), intent tag hits (9 each + 6), Indian intent tie-break (5), easy (5),
  cook-now (12 + 25 category bonus), substitution bonus (4 each), protein (≤8), confidence
  hints (6). Relevance gate: full coverage, or ≥2 owned cores with ≥50% coverage.
- **Selection**: `recommend()` returns exactly 3, and only recipes whose non-optional,
  non-pantry ingredients are **all owned**. Swap-covered and 1–2-missing dishes surface only
  in `nearRecipes()` ("Almost there").
- **Surfaces**: Home (featured pick + "From your kitchen" + "Almost there" + Quick meals +
  Recently cooked), Kitchen ("What can I make right now?"), Discover (taxonomy shelves),
  Search, Notifications (7 opportunity types).

Measured behaviour: no match percentage is ever displayed — cards show "4/4 ingredients",
protein with an availability flag, time and estimated cost. That is correct: the score is a
ranking device, not a truth claim.

### 1.1 The twelve promised recommendation groups

| # | Group | Status | Evidence |
|---|---|---|---|
| 1 | Cook with what you have | **Shipped** | `recommend()` strict all-core-ownership gate |
| 2 | Quick meals | **Shipped** | `timeMax` ranker + Home "Quick meals" rail + `quick-easy` shelf |
| 3 | Budget-friendly | **Shipped (estimated)** | `budget` intent, `budget` shelf, `costPer100` without date (NCA-07) |
| 4 | Missing only one ingredient | **Shipped, relabelled** | `nearRecipes()` 1–2 missing, separate section |
| 5 | High-protein meals | **Shipped** | `high-protein` tag + protein points guarded by availability |
| 6 | Cook again | **Partial** | History, "Recently cooked" rail, `cook_again` notification; not an eligibility-checked group |
| 7 | Use before expiry | **Not supported** | `expiresAt` exists; `recommend()`/`matchRecipes()` never read it |
| 8 | Regional favourites | **Not supported** | No region field; two regex shelves (ICA-01) |
| 9 | Seasonal dishes | **No data** | No season field anywhere (ICA-05) |
| 10 | Breakfast ideas | **Shipped** | `category: "breakfast"` shelf |
| 11 | Lunch / dinner | **Shipped** | `category` shelves |
| 12 | Special occasion / festival | **No data** | No occasion field (ICA-05) |

Six of twelve are genuinely supported; one is partial; five cannot be offered honestly today.
Any UI that names them before the data exists would be simulated intelligence.

---

## 2. Findings

### RGI-01 — Expiry exists in state but not in intelligence (Medium)

`KitchenItem.expiresAt` is set by `setItemExpiry` and rendered by KitchenScreen
("Expires in 1d/2d/4d/7d", plus an "expiring soon" count under 48 hours). Nothing else reads
it: `matchRecipes` has no expiry input, notifications build no expiry opportunity
(`opportunities.ts` types are resume, followup, ingredient, cook_again, contextual, discover,
personality), and Home has no "use it up" rail.

**Why it matters.** "What am I running out of / what should I cook before it spoils" is one
of the product's stated questions. Today the user must remember.

**Correction.** Add an optional `expiringIds` input to `MatchFilters` and a ranking bonus —
not a separate engine. Keep it a ranker, never a safety gate. Ship a labelled "Use it up"
section only when the list is non-empty.

**Regression test.** An expiring ingredient ranks its recipes higher without displacing a
strictly better-owned match; an expired item is treated as absent, not as owned.

**Status.** Verified.

### RGI-02 — Equipment, skill, fitness goal and taste cannot influence recommendations (High)

`MatchFilters` contains only `hasIds`, `intents`, `timeMax`, `budgetMax`, `servings`, `diet`,
`allergies`, `allergyStatus`. Recipes carry `equipment`; preferences carry `skill` and
`fitnessGoal`; neither is read by the matcher. The user can therefore be recommended an
oven dish with no oven, at a difficulty their profile says they cannot handle.

**Why it matters.** The vision lists available equipment, cooking difficulty and nutrition
goals as recommendation inputs. A user with only a kettle is the clearest case: "you can cook
this now" becomes false.

**Correction.** Equipment must be a **hard gate** (an owned-equipment set is as objective as
an owned ingredient). Skill and fitness goal belong in ranking, not gating. Extend the
existing filter object; do not build a second scorer.

**Regression test.** Recipe requiring `oven` is never returned for a `stove`-only profile;
a `beginner` profile never sees `medium` difficulty above an equal-scoring `easy` dish.

**Status.** Verified by type surface.

### RGI-03 — The allergy review gate is bypassed on recommendation surfaces (Critical; full detail MPQ-01)

Kitchen's `recommend()` call omits `allergyStatus`, Home's primary `shown = aiRecs ?? recs`
is not review-gated, and the notification opportunity builders call `evaluateRecipe` with
`{ diet, allergies }` only. A `needs_review` user with `allergies: []` receives personalised
picks and can receive a push naming a dish. This is the single most important defect found in
this audit.

### RGI-04 — Inventory is presence-only and cannot hold a quantity (High)

`KitchenItem` is `{ id, ingredientId, addedAt, expiresAt?, qtyKnown? }`.
`qtyKnown` is **never written** anywhere (only read in the persistence envelope), and
`addItem` refuses a duplicate `ingredientId`, so:

- "2 onions" and "6 onions" are the same row;
- buying more cannot be recorded;
- using half cannot be recorded;
- removing an item removes the whole ingredient.

**Why it matters.** Every future grocery and low-stock feature, and any honest "you have
enough" claim, depends on this model. Presence-only is a legitimate MVP choice, but it must
be replaced before grocery work, not extended sideways.

**Correction.** Introduce an explicit quantity model with three distinct states —
`unknown`, `approximate` (value + unit + confidence), `confirmed` (value + unit + source +
timestamp) — and migrate the envelope with a version bump, defaults and rollback. Never
infer "confirmed" from a scan.

**Status.** Verified.

### RGI-05 — Grocery intelligence does not exist (High)

Verified absent: grocery list, "to buy", purchase record, receipt scanning, list scanning,
low-stock detection, consumption deduction, inventory reconciliation, price lookup.
The word "grocery" appears in the codebase only inside a comment in `ingredients.ts`
("salt and oil are not a shopping list"). `KitchenScreen` offers add/remove/expiry/clear and
a recommendation list; there is no second list.

**Why it matters.** Half of the product's seventh pillar ("what should I buy this week")
has no implementation, and the full journey (inventory → discovery → missing → list →
purchase → update → cook → reconcile) currently stops at "missing".

**Correction.** Design the quantity model first (RGI-04), then a `GroceryEntry` with states
`planned | purchased | rejected`, then the purchase→inventory reconciliation as an explicit
user-confirmed step. Receipt scanning is a separate, later flow — do not merge it with the
fridge-photo scanner.

**Status.** Verified absence.

### RGI-06 — Vision quantities are extracted then discarded (Medium)

`ai/schemas.ts` validates `quantity` and `quantity_confidence` per ingredient; the confirm
row carries `quantity`; `confirmItem` can fill it from the text parser. But
`kitchenSelection()` returns `{ ids, unresolved }` only, and `addItem` stores no quantity.
The pipeline captures quantity evidence and throws it away at the boundary.

**Why it matters.** It is wasted model capability and a trust problem: the user sees a
quantity on the confirm screen that will not exist after confirming.

**Correction.** Once RGI-04 exists, carry `quantity` + `quantityConfidence` into an
`approximate` inventory state, and show it as approximate. Until then, remove the quantity
display so the screen does not promise persistence it cannot deliver.

**Status.** Verified.

### RGI-07 — Scanning is fridge/produce only; no list or receipt input (Medium)

`ScanScreen` supports camera and upload of a photo of ingredients, with Gemini vision,
text fallback and a confidence-routed confirm step. It does not read a handwritten list, a
printed list, or a receipt; there is no OCR path for paper, and no way to turn a confirmed
list into purchases.

**Correction.** Treat these as three distinct products with different failure modes
(fridge contents = presence, paper list = intent to buy, receipt = confirmed purchase).
Do not unify them behind one "scan" verb in the UI before the underlying models exist.

**Status.** Verified.

### RGI-08 — "Cook again" is continuity copy, not a recommendation group (Low/Medium)

`history` feeds a "Recently cooked" rail, a personality pool and a `cook_again` notification
opportunity. There is no "cook again" recommendation that re-checks current inventory,
allergies or expiry — it repeats a past dish by id. If the user's kitchen changed, the repeat
is presented without re-verification.

**Correction.** Make repeat suggestions pass the same eligibility gate as any other
recommendation (`evaluateRecipe` + inventory check), and label the difference ("you had this
in March").

**Status.** Verified.

### RGI-09 — Recommendation reasons name raw ingredient ids on fallback (Low)

`match.ts` `findIngredientName` returns `id` when the catalog lookup fails; `whyThis` and
substitution reasons can therefore print `soya-chunks` instead of "Soya chunks" for a broken
reference. No broken references exist today (0 verified), so this is a latent defect only.

**Correction.** Fail loudly in test: every ingredient id in every reason must resolve.

**Status.** Verified as latent.

---

## 3. Full-journey coverage

| Journey step | State |
|---|---|
| Kitchen inventory | Exists, presence-only (no quantity) |
| Meal discovery | Exists (Home, Discover, search) |
| Recipe matching | Exists and is strict |
| Missing ingredients | Exists (`nearRecipes`, `MealDetail` YOU NEED) |
| Grocery list | **Missing** |
| Purchase | **Missing** |
| Inventory update after purchase | **Missing** (manual re-add only) |
| Cooking | Exists (session, timers, steps) |
| Completion | Exists (`computeCookedMealTotals`, history, stats) |
| Inventory reconciliation | **Missing** (no deduction, no confirmation) |

The journey is coherent up to "missing", then stops. Anything that pretends otherwise —
a "shopping" tab, a "purchased" badge, a "use up" shelf — would be simulated functionality
until RGI-04/05 exist.

---

## 4. Verdict

The recommendation engine is the strongest part of the system: deterministic, strict about
what "you can cook this" means, and honest about missing ingredients. Its weaknesses are
inputs it cannot see (quantity, expiry, equipment, region) and a safety gate that callers
forget to pass. Grocery intelligence is not present at all, and the correct next step is a
quantity model — not a shopping-list screen.
