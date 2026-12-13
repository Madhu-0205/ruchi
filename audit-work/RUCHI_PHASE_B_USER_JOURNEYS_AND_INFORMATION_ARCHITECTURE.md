# RUCHI — PHASE B: USER JOURNEYS & INFORMATION ARCHITECTURE

**Status:** architecture only, read-only phase. No screen, route, store action or navigation entry
was added or changed.
**Date:** 2026-11-27 · **Baseline:** `main` @ `9bb67bd`
**Companions:** experience architecture §6 (spine), cultural identity §5 (language),
decision register (Q1–Q6, D7–D12).

---

## 1. Existing surface being designed against

Measured from source, not assumed:

| Element | Reality today |
|---|---|
| Screen router | `src/lib/store/screens.ts` — `Screen = home \| discover \| kitchen \| profile \| meal \| cooking \| scan`; client-side, no URL routing |
| Bottom nav | `BottomNav.tsx` — 4 tabs (Home, Discover, Kitchen, Profile) + centre **Scan** disc |
| Top nav | `TopNav.tsx` — wordmark + `రుచి`, same 4 tabs, Scan CTA |
| Screens | `HomeScreen`, `DiscoverScreen`, `KitchenScreen`, `ProfileScreen`, `MealDetailScreen`, `CookingMode`, `ScanScreen` |
| Discover categories | `taxonomy.ts` groups: mood / meal / ingredient / style; includes `south-indian`, `north-indian` |
| Kitchen UI | presence list + `ExpiryEditor` + `expiringSoon` (< 2 days) + "What can I make right now?" |
| Home sections | hero, "From your kitchen", "Almost there", "Faster than delivery", editorial rails |
| Missing-ingredient UI | `MissingIngredientList.tsx` — displays `MatchScore.missing`, no actions |

**The navigation is already close to the target model.** It is Home / Discover / My Kitchen /
Profile + Scan. The gap is not navigation — it is that Kitchen has no quantity, and there is nowhere
for a *want-to-buy* list to live.

---

## 2. Journey conventions

Every journey below states: trigger, entry, step sequence, data dependency, states, failure
handling, safety constraints, and a measurable acceptance condition. Steps are labelled
**EXISTS** / **EXTEND** / **NEW** so a reader can see exactly how much is new.

The five cross-cutting rules applied to every journey:

- Never show a quantity the user did not provide (T1).
- Safety exclusions are absolute and never appear as a suggestion (T2).
- Unavailable nutrition is `—`, never `0` (T3).
- Inventory changes only on explicit confirmation (T4).
- Every recommendation states a reason; no scores or percentages (§7.3 of the experience doc).

---

## 3. Journey A — Everyday meal discovery

> *"What should I cook today?"*

| Field | Content |
|---|---|
| Trigger | Opening the app, a meal-time nudge, or a "decide for me" tap |
| Entry | Home (primary), Kitchen's "What can I make right now?" (secondary) |
| Success | The user starts cooking something they actually have ingredients for, within 60 seconds |

**Steps**

| # | Step | Label | Notes |
|---|---|---|---|
| A1 | See the current meal context (morning/afternoon/evening) | EXTEND | Today Home has no time-of-day driver. Add a *neutral* greeting + a meal-slot section only when eligible recipes exist. |
| A2 | See cookable-now recipes | EXISTS | `CAN_COOK_NOW` from `recommend()`; strictly `missing.length === 0` |
| A3 | See "almost there" recipes with exactly what is missing | EXISTS | `nearRecipes` (limit 4) + `MissingIngredientList` |
| A4 | Read why each suggestion is there | EXISTS | `reason` + `why[]`; extend copy for quantity honesty |
| A5 | Apply a constraint (time, diet, budget, servings) | EXISTS | `timeMax`, `dietAllows`, `budgetMax`, `defaultServings` |
| A6 | Open a recipe | EXISTS | `go("meal", {recipeId})` |
| A7 | If nothing is cookable: see an honest empty state with a path to the grocery list | EXTEND | Today `EmptyState` exists; the recovery path (add missing to list) is NEW |

**Data dependency:** `inventory` (presence today, quantity after Phase C), `prefs` (diet, allergies,
allergyStatus, budget, equipment, cuisines), `completed_meals` (for "cook again").

**States**

| State | Behaviour |
|---|---|
| Empty kitchen | No cookable section at all — not an empty shelf with a title. A single honest prompt to add or scan ingredients. |
| No eligible recipes (allergy filter) | Say it once: "Nothing in the catalogue currently meets your saved diet and allergy settings." Never silently show less. |
| Allergy `needs_review` | One inline notice; recommendations are general-catalogue, not personalised. Matches existing `isGeneralCatalogBrowsing` behaviour. |
| AI reorder unavailable | Show deterministic order. Never show a spinner that blocks the list. |
| Expiring items present | A dismissible banner *above* the shelves; it must not become a "use this tonight" instruction without quantity (T1). |

**Failure handling:** if inventory read fails, Home renders catalogue browsing with an explicit
"we could not read your kitchen" note — never an empty kitchen (an empty kitchen is a *claim*).

**Acceptance:** no recommendation in this journey can be produced without `missing.length === 0`;
turning off network access still yields a deterministic list.

---

## 4. Journey B — Home grocery management

> *"What do I actually have?"*

| Field | Content |
|---|---|
| Trigger | After shopping; before cooking; when something runs out |
| Entry | My Kitchen |
| Success | The kitchen reflects reality within one tap per change; nothing requires a form |

**Steps**

| # | Step | Label | Notes |
|---|---|---|---|
| B1 | See the kitchen grouped by storage or category | EXTEND | `Ingredient.category` exists and is unused in the UI; `Storage` type exists, unused for inventory |
| B2 | Add an item | EXISTS | `addItem`; today it is presence-only |
| B3 | Set/update quantity | **NEW** | Depends on Q1/Q4; needs the "unknown" state as a first-class option |
| B4 | Set/adjust expiry | EXISTS | `setItemExpiry` + `ExpiryEditor` |
| B5 | Mark an item finished | EXTEND | `removeItem` exists; "finished" should be distinguishable from "never had it" for later learning |
| B6 | Correct a mistake (wrong item, wrong quantity) | EXTEND | Undo on removal; inline quantity edit |
| B7 | Review what is expiring soon | EXISTS | `expiringSoon` (< 2 days) |
| B8 | See what the kitchen enables ("you can cook 4 dishes") | EXISTS | Kitchen's "What can I make right now?" |

**The five quantity states (from vision §3) — UI contract**

| State | Meaning | Renders as | Matches the model? |
|---|---|---|---|
| `present_qty_known` | Have it, amount known | "500 g" | NEW (needs qty/unit) |
| `present_qty_estimated` | Have it, rough amount | "about 500 g" + edit prompt | NEW |
| `present_qty_unknown` | Have it, don't know how much | "some" — never `0` | closest to today's `qtyKnown` |
| `absent` | Not in the house | not listed | EXISTS |
| `unknown_existence` | Might have it | not listed, but "check" affordance | NEW |

**Critical design rule:** the default when adding an item manually is **`present_qty_unknown`**, not a
guessed quantity. A user who types "paneer" and nothing else has told us one true thing.

**Failure handling:** an item whose `ingredientId` no longer exists in the catalogue must still
render ("unknown item") and must never be silently dropped or matched to a neighbour.

**Acceptance:** from an empty kitchen, adding three items takes ≤ 3 interactions each and produces
zero numeric claims the user did not make.

---

## 5. Journey C — Scan a grocery list

> A photograph of a handwritten list.

| Field | Content |
|---|---|
| Trigger | Just before shopping, or handing the phone to a family member |
| Entry | Scan (existing entry point, unchanged) → mode selection |
| Success | A confirmed, editable list — where nothing uncertain was auto-accepted |

**Steps**

| # | Step | Label | Notes |
|---|---|---|---|
| C1 | Choose what is being scanned: **ingredients on a surface** or **a written list** | EXTEND | Today the route assumes ingredients. This is a *mode*, not a new route. |
| C2 | Capture or upload | EXISTS | Existing camera/upload flow |
| C3 | Text extraction | EXTEND | List mode needs line structure, not scene description |
| C4 | Line segmentation into candidate rows | **NEW** | Each row keeps its raw text verbatim |
| C5 | Ingredient recognition against canonical ids | EXISTS + EXTEND | Same resolver; alias kinds (D8) improve hit rate |
| C6 | Quantity/unit parsing into `{qty, unit}` + `rawQuantity` string | **NEW** | Today `quantity?: string` is a display string, never parsed |
| C7 | Confidence per row with alternatives | EXTEND | Today a binary `uncertain` flag; needs score + top-2 candidates |
| C8 | User correction (accept / choose alternative / reject) | EXTEND | Existing review UI, per-row alternatives NEW |
| C9 | Choose destination: **shopping list**, **kitchen**, or **both** | **NEW** | Requires the grocery domain (Q1/Phase C) |
| C10 | Confirm | EXISTS | `scan/confirm.ts` — `kitchenSelection()` rejects uncatalogued/uncertain rows |

**The trust boundary (must not be weakened):** `scan/confirm.ts` is already the correct rule — a row
that is uncatalogued or `uncertain` is returned as `unresolved` and never written. Phase B's contract:

- Model output is a **proposal**, never a fact.
- A row below the confidence threshold **cannot** be promoted to inventory without a user tap,
  even if the model is "sure".
- Quantity parsed from text is **always** editable; a parsed quantity is `estimated` until the user
  accepts, and never silently becomes exact.
- The raw text of every line is retained at least until confirmation, so the user sees what was
  actually written.
- Nothing is retained after the session unless the user saved it (see privacy, §9.4).

**Failure handling**

| Failure | Behaviour |
|---|---|
| Image unreadable / no text | Explicit "we couldn't read that" + retry + manual entry. Never an empty list presented as success. |
| Partially read | Show what was read, clearly mark the rest as "not read", invite manual addition. |
| Item not in catalogue | Row appears as *unresolved text*, with an "add as new item?" path that requires explicit confirmation and does not create a catalogue entry silently. |
| Duplicate of something already in the kitchen | Offer "you already have this" with the existing quantity; do not auto-merge. |
| Network/AI failure | Fall back to manual list entry; never block the journey. |

**Safety:** a scanned *list* is a shopping intention, not evidence of possession. It must never
appear as available inventory (T1/T4).

**Acceptance:** every row that reaches the kitchen has an explicit user confirmation recorded; a
row the model marked uncertain can never reach the kitchen by any UI path.

---

## 6. Journey D — Grocery shopping

> *"What do I still need to buy?"*

| Field | Content |
|---|---|
| Trigger | A cooked-plan decision, a recipe detail, or opening the list before leaving |
| Entry | Grocery List (inside My Kitchen — see §8) |
| Success | A short, organised, non-duplicated list with a known origin per row |

**Steps**

| # | Step | Label | Notes |
|---|---|---|---|
| D1 | Add from a recipe's missing ingredients | **NEW** | Consumes `MatchScore.missing`; one tap for all, or per row |
| D2 | Add manually | **NEW** | Same entry component as the kitchen |
| D3 | Add by scanning (Journey C) | **NEW** | Destination = list |
| D4 | See rows grouped by market section (vegetables, dairy, pantry…) | **NEW** | Uses `Ingredient.category` — no new taxonomy |
| D5 | See *why* each row is there | **NEW** | "for Paneer Butter Masala" / "you added this" / "scanned" |
| D6 | See quantity required — labelled as recipe-derived | **NEW** | "for 2 servings"; never a pack size |
| D7 | Duplicate prevention vs. existing inventory | **NEW** | If already at home, flag with the real kitchen state |
| D8 | Mark purchased → move to kitchen with confirmation | **NEW** | `Want → Have`; quantity + confidence set at this moment |
| D9 | Budget visibility | **BLOCKED** | Catalogue `costPer100` is an *estimate*, not a price. Shipping a budget total needs Decision D10. |

**Anti-patterns explicitly rejected**

- A single list that mixes "in the house" and "to buy" (destroys the T1 distinction).
- Auto-adding `ASSUMED_PANTRY` (salt, oil, spices) — every list would be wrong.
- A "you're 90% stocked" meter — uncomputable without quantities.
- Price totals presented as fact. If shown at all, "estimated ₹X from catalogue averages", with the
  estimate visible.

**Failure handling:** if a recipe is deleted or edited after rows were added, the list row survives
with a degraded origin label ("origin recipe no longer available") rather than vanishing.

**Acceptance:** no row exists without an origin; buying a row is the only way it can reach the
kitchen; nothing on the list is auto-purchased.

---

## 7. Journey E — Intelligent cooking

> *"I'll cook this one."*

| Field | Content |
|---|---|
| Trigger | A chosen recipe |
| Entry | Meal detail → Cooking mode |
| Success | Dish cooked, and the kitchen is *offered* the truth about what was used |

**Steps**

| # | Step | Label | Notes |
|---|---|---|---|
| E1 | See ingredient availability for the recipe | EXISTS | `MissingIngredientList` + match data |
| E2 | See quantity compatibility ("you have some, recipe needs 500 g") | **NEW** | Needs Phase C quantities; without them, show presence only and say so |
| E3 | See what is missing, and add it to the grocery list | EXTEND | `MissingIngredientList` becomes actionable |
| E4 | See ingredient preparation (chop/soak/grind) | EXISTS | Step text + `helpIds` |
| E5 | Adjust servings | EXISTS | `servingFactor` / `scaledQuantity`; single multiplier |
| E6 | Cook step by step | EXISTS | `CookingMode`, timers, done-cues, safety notes |
| E7 | Complete | EXISTS | History, savings, streak |
| E8 | Review consumption | **NEW** | The review sheet: which ingredients, how much, what's left |
| E9 | Reconcile inventory | **NEW** | Confirmed writes only; reversible |

**E8/E9 contract (Decision Q5).** The sheet lists the recipe's non-optional ingredients with the
scaled quantity *as a proposal*, each with three actions: **used all** / **used some** / **didn't use**.
Defaults must not silently deduct:

- Default state per row = **"used"** only where the user has a quantity and the recipe is exact;
  otherwise **"didn't use — skip"**.
- One tap to accept all, one tap to skip the whole sheet. Skipping is remembered as a preference,
  not asked again this session.
- Every write is reversible from the completion state for a bounded window, and the reversal is
  explicit (not an undo toast that disappears).
- Viewing a recipe, opening cooking mode or hitting "back" **never** writes (T4).

**Failure handling:** if a row has unknown quantity, the sheet says "used — quantity unknown" and
records a consumption event without inventing a number. Partial writes must be all-or-nothing per
completion, so a retry cannot double-deduct.

**Acceptance:** a completed cook with the sheet dismissed leaves the kitchen byte-identical.

---

## 8. Journey F — Regional discovery

> *"Show me real Andhra / Bengali / Naga food."*

| Field | Content |
|---|---|
| Trigger | Browsing, or a specific craving |
| Entry | Discover |
| Success | The user reaches a dish they did not know the app had — and it is correctly attributed |

**Steps**

| # | Step | Label | Notes |
|---|---|---|---|
| F1 | Browse by mood / meal / ingredient / style | EXISTS | `taxonomy.ts` four groups |
| F2 | Browse by region | **BLOCKED** | No `region`/`zone` field exists; `cuisine === "Andhra"` returns 1 recipe |
| F3 | See a regional collection with honest breadth | **BLOCKED** | Requires sourced catalogue growth (cultural identity §4) |
| F4 | See the same dish across regions, as variants | **BLOCKED** | Requires the dish-family model (cultural identity §7.1) |
| F5 | Search by a regional name | EXTEND | Works only where an alias exists — 6/16 sampled Telugu terms correct today |

**Honest position:** Journey F cannot ship as a *regional* experience in Phase B, C or D. What can
ship now is *improved lexical reach* (F5) and *honest labelling* (a recipe says what it is). The
regional shelf waits for D7 (taxonomy) + sourced content, and must never be populated by relabelling
existing recipes. This is recorded as a **not-shippable-without-content** journey rather than quietly
dropped.

---

## 9. Journey G — Dietary and household needs

| Need | Current support | Gap |
|---|---|---|
| Vegetarian / eggetarian / non-vegetarian | EXISTS — `diet`, `dietAllows`, binary `dietType` | — |
| Allergy-safe | EXISTS — hard gate, fail-closed on `needs_review` | Server-authoritative guarantee blocked on B0.8.9 |
| Vegan | **Not supported** | `DietTag` has no `vegan`; dairy is pervasive. Adding it is a policy change, not a filter — **do not fake it** |
| Budget-conscious | EXISTS — `budgetMax`, `computeCostPerServing` (estimates) | Per-meal budget only; no weekly budget |
| Student / one-person | PARTIAL — `People = 1..4`, `defaultServings` | Recipes are authored for 2 and scaled; scaling to 1 is supported |
| Family-sized | PARTIAL — scales to 4 only | No 5–8 household model, though Indian joint families exist; `People` type caps at 4 |
| Fasting / vrat / occasion | ABSENT | No occasion model; festival content would need provenance first |
| Equipment limits | PARTIAL — `prefs.equipment` exists, matcher ignores it | Wiring it is a Phase E ranking change, not a UI change |

**Ordering rule restated:** food safety always precedes relevance. A cheaper, faster, perfectly
matched recipe that conflicts with a saved allergy is **not shown at all**.

**Vegan decision:** recorded as an open question in the register (D9) rather than implemented,
because "vegan, only where supported by explicit policy" (vision §7) means: no vegan badge until
every ingredient in the recipe can be proven non-animal. `ASSUMED_PANTRY` and dairy-heavy gravies
make that a data problem, not a label problem.

---

## 10. Information architecture decision

### 10.1 The question

Vision §8 proposes Home / Discover / My Kitchen / Grocery List / Profile and immediately warns
against "automatically introducing five new navigation destinations".

### 10.2 Recommendation: **four tabs, two segments in My Kitchen**

| Option | Assessment |
|---|---|
| **A. Five tabs** (add Grocery) | Rejected. With the existing centre Scan action, the bar becomes six targets — on a 320 px viewport that is ~53 px each, below comfortable touch width, and it demotes Scan from signature action to one of six. It also gives permanent top-level status to a surface that is empty most days (shopping is weekly; the kitchen is daily). |
| **B. Kitchen with segments: "In the house" \| "To buy"** | **Recommended.** The two are the same domain (household food supply) at two states of the same object. A segmented control makes the `Want → Have` transition one tap, keeps four tabs + Scan intact, and puts the grocery list exactly where a user looks for "what do I have". |
| **C. Grocery inside Profile or a sheet from Home** | Rejected. Hides a core loop-closing surface behind a settings-like entry and breaks the recipe → list hand-off. |

**Conditions that would reverse this decision** (so it is a decision, not a dogma):

1. The list becomes a *shared household* object with its own multi-user dynamics.
2. Receipt scanning makes list maintenance a daily loop rather than a weekly one.
3. The list consistently holds > 15 active rows with its own filtering/budget needs.

If any of those happen, promote to a fifth destination and revisit the Scan placement — not before.

### 10.3 Navigation consequences

- `BottomNav` and `TopNav` **keep their four tabs**. The Kitchen tab label becomes "Kitchen" (already),
  with the screen's own header reading "My Kitchen".
- The **Scan disc stays central** and unchanged — it is the signature action and the entry to both
  scan modes.
- The router (`Screen` union in `screens.ts`) gains at most one screen only when the consumption
  review needs a full surface rather than a sheet; that is a Phase C/D decision, not B.
- **No URL routing is introduced.** The app has none today; adding it is a separate programme and
  must not ride in on grocery work.

---

## 11. Sitemap

```
RUCHI
├── Home ..................................... moment 2 — the decision
│   ├── Meal context header (EXTEND)
│   ├── Cook with what you have (EXISTS)
│   ├── Almost there + missing list (EXISTS)
│   ├── Use before it expires (BLOCKED — Phase C)
│   ├── Faster than delivery / editorial rails (EXISTS)
│   └── Empty states → Kitchen or Scan (EXTEND)
├── Discover ................................. the catalogue
│   ├── Search (EXISTS)
│   ├── Mood / Meal / Ingredient / Style (EXISTS)
│   ├── Filter sheet: time, diet, dietType (EXISTS)
│   └── Regional collections (BLOCKED — D7 + content)
├── Kitchen ("My Kitchen") ................... moments 1 and 4
│   ├── Segment: In the house
│   │   ├── Grouped inventory list (EXTEND)
│   │   ├── Quantity editor (NEW)
│   │   ├── Expiry editor (EXISTS)
│   │   ├── Storage grouping (NEW)
│   │   └── "What can I make right now?" (EXISTS)
│   └── Segment: To buy
│       ├── Grocery list grouped by market section (NEW)
│       ├── Row origin + required quantity (NEW)
│       ├── Purchased → move to kitchen (NEW)
│       └── Scan a list (→ Scan, list mode) (NEW)
├── Scan ..................................... a verb, not a destination
│   ├── Mode: ingredients on a surface (EXISTS)
│   ├── Mode: written list (NEW)
│   ├── Review & correct rows (EXTEND)
│   └── Destination: list / kitchen / both (NEW)
├── Profile .................................. preferences and trust
│   ├── Diet & allergies (EXISTS)
│   ├── Budget, servings, skill, equipment (EXISTS)
│   └── Language & terminology (NEW, decision-gated)
├── Meal detail .............................. journey E, steps 1–5
└── Cooking .................................. journey E, steps 6–9
```

---

## 12. Screen inventory

| Screen | Role | Status | Moment |
|---|---|---|---|
| `HomeScreen` | Decide what to cook | EXTEND (add meal context, honest empty states) | 2 |
| `DiscoverScreen` | Browse and search the catalogue | EXISTS (regional blocked) | — |
| `KitchenScreen` | Maintain the kitchen; host the list | EXTEND (segments, quantities, grouping) | 1, 4 |
| — Grocery segment (within Kitchen) | Manage wants and purchases | **NEW** | 4 |
| `ScanScreen` | Capture → review → confirm | EXTEND (list mode, destinations) | 1, 4 |
| `MealDetailScreen` | Availability, servings, start cooking | EXTEND (actionable missing list) | 3 |
| `CookingMode` | Cook | EXTEND (terminal consumption review) | 3, 5 |
| `ProfileScreen` | Preferences and trust | EXISTS (+ language later) | — |

**No screen is proposed for removal.** No screen is duplicated. The only genuinely new *screen* is
the grocery segment; every other change is an extension of an existing surface — which is the
strongest evidence that this IA is an evolution rather than a parallel product.

---

## 13. State matrix for new and extended surfaces

| Surface | Empty | Loading | Error | Confirmation | Success |
|---|---|---|---|---|---|
| Kitchen inventory | "Nothing tracked yet" + add/scan actions | Skeleton rows (existing `Skeleton`) | "Couldn't read your kitchen" + retry — **never** an empty kitchen | — | Item appears with its real quantity state |
| Quantity editor | — | — | Invalid number inline | "Set to 500 g?" for parsed values | Saved state visible on the row |
| Grocery list | "Your list is empty — add from a recipe or scan a list" | Skeleton | "Couldn't load your list" + retry | "Move 4 items into your kitchen?" | Items appear under "In the house" |
| Scan (list mode) | "No text found" + retry | Line-by-line skeleton | Per-row unresolved, not whole-flow failure | "Add 6 items to your list?" | Confirmed rows only; unresolved shown separately |
| Consumption review | "Nothing to reconcile" | — | "Couldn't update your kitchen" — retain the review, do not lose it | "Update your kitchen?" with per-row choice | Kitchen shows the new amounts; reversal available |
| Regional shelf | **Do not render** an empty shelf | — | — | — | Only with real attributed recipes |

**Rule:** an empty shelf is a claim that we looked and found nothing relevant. Where the *data* to
look does not exist (regional, seasonal), the shelf is not rendered at all.

---

## 14. Reusable components

| Need | Reuse | New |
|---|---|---|
| Quantity input + unit picker | `Unit` type, `unit-conversion.ts` | `QuantityField` (with "unknown" as a first-class option) |
| List rows (kitchen, grocery, scan review) | `Card`, `Chip`, `MetaLine` | one `SupplyRow` shared by all three — prevents three divergent row designs |
| Segmented control | none | `Segmented` (Kitchen: In the house / To buy) |
| Scan review table | existing review UI in `ScanScreen` | per-row alternatives popover |
| Missing items | `MissingIngredientList` | "add to list" action on the same component |
| Sheets | existing modal/shadow tokens (`--shadow-modal`) | `ConfirmSheet` for purchases and consumption |
| Empty states | `EmptyState` | new copy only |
| Skeletons | `Skeleton`, `RecipeGridSkeleton` | `SupplyListSkeleton` |

**One shared row component is a hard requirement.** The same ingredient appearing in the kitchen, on
the list and in a scan review must look and behave identically, or users will edit the wrong one.

---

## 15. Cross-screen invariants

1. A quantity is rendered by exactly one component, in exactly one format, everywhere.
2. An unknown quantity never renders as a number anywhere, including inside prose.
3. `Want` never appears in a `Have` context; the only transition is an explicit confirmed action.
4. Safety state is computed once and displayed identically on every surface.
5. No screen shows a recommendation that the engine did not produce for that user.
6. Every destructive action is reversible, or confirmed, or both — never neither.
7. Navigation depth never exceeds 3 from any tab for a daily action.
8. No new destination without a decision record explaining why the existing four could not host it.

---

## 16. Non-goals in this document

- No routing/URL work, no nav restructure, no screen implementation.
- No visual design of any surface (see the design system document).
- No decision on Q1–Q6; those are framed in the register, not resolved here.
- Regional and seasonal journeys are **specified as blocked**, not invented.
