# RUCHI — PHASE B: PRODUCT EXPERIENCE ARCHITECTURE

**Status:** architecture only. Read-only phase — no source, schema, dependency, token, navigation
or asset change was made.
**Date:** 2026-11-27
**Baseline:** branch `main`, HEAD `9bb67bd`. Working tree carries the pre-existing 293 status
entries; Phase B adds only new files under `audit-work/`.
**Inputs:** `docs/product/RUCHI_PHASE_A1_CURRENT_STATE_ASSESSMENT.md` (Phase A1), the master
product vision (§1–§15), and a direct read of the codebase.
**Companion documents (this package):**
`RUCHI_PHASE_B_INDIAN_CULTURAL_IDENTITY.md`,
`RUCHI_PHASE_B_USER_JOURNEYS_AND_INFORMATION_ARCHITECTURE.md`,
`RUCHI_PHASE_B_DECISION_REGISTER.md`,
`RUCHI_PHASE_B_COMPONENT_AND_DESIGN_SYSTEM_DIRECTION.md`,
`RUCHI_PHASE_B_ROADMAP_AND_DEPENDENCIES.md`,
`RUCHI_PHASE_B_CLOSURE_REPORT.md`.

> **Gate statement.** B0.8.9 and the approval gate are untouched by this document. Nothing here
> authorises implementation. Phase E (inventory-aware recommendations making safety claims) cannot
> begin while the server-authoritative preference/allergy architecture remains unapproved — see
> §10 and the roadmap's gate analysis.

---

## 1. What Phase B is and is not

Phase B is the **experience contract**: the agreement about what RUCHI should feel like, what the
user can do, what the system is allowed to claim, and how the screens fit together. It is not a
design file, not a schema, and not a build plan.

| Phase B decides | Phase B does not decide |
|---|---|
| Experience principles and trust rules | Table shapes, RLS policies, migration order |
| Journey step sequences and states | React component implementations |
| Information architecture and navigation | Which library renders a sheet |
| What a recommendation may claim | The scoring weights |
| Cultural content standards | The actual recipes to commission |
| Decision *framing* and recommendation | The decisions themselves (owner approval) |

Every proposal below is labelled **EXISTS** (already in the product), **EXTEND** (changes an
existing surface) or **NEW** (does not exist in any form). A proposal that cannot be labelled
against real code was cut.

---

## 2. Product thesis

RUCHI's existing promise is narrow and good: *tell me what I can cook right now with what I have.*
Its weakness is not ambition, it is **coverage of the loop around that promise** — a household
cannot keep a truthful kitchen in the app, cannot turn a missing-ingredient list into a shopping
trip, and cannot close the loop after cooking.

The Phase B thesis:

> RUCHI becomes the app that knows your kitchen, speaks your household's food language, and closes
> the loop from *what's in the house* → *what to cook* → *what to buy* → *what got used* — without
> ever inventing a number it does not have.

Three consequences that shape every decision below:

1. **Truth before richness.** A sparse, honest recommendation beats a full grid of guesses. This
   is already RUCHI's character (`recommend()` filters `missing.length === 0`); Phase B extends the
   discipline rather than relaxing it.
2. **Language is functionality.** Indian households do not say "toor dal"; they say *kandi pappu*,
   *arhar*, *tuvaram paruppu*. Recognition of the household's own words is a feature, not localisation
   polish (§6 of the cultural identity document).
3. **The kitchen is a place, not a filter.** Today `inventory` is a `KitchenItem[]` used only to
   answer "can I cook this". Phase B treats the kitchen as a maintained object with its own
   responsibilities, states and honesty rules.

---

## 3. Six experience pillars

Each pillar is stated so that it can be failed. A pillar that cannot be failed is decoration.

| # | Pillar | Passes when | Fails when |
|---|---|---|---|
| P1 | **Cookable now, honestly** | Every "you can cook this" is true against the user's own kitchen | A recipe appears cookable because a quantity was assumed |
| P2 | **The household's words** | A user's regional name for an ingredient resolves, or is honestly unresolved | A name silently maps to the wrong ingredient |
| P3 | **A kitchen you can trust** | The user can correct, date and quantify what they own | The app shows a quantity the user never entered |
| P4 | **A loop that closes** | Shopping → inventory → cooking → consumption is one continuous, reversible path | Cooking silently mutates inventory |
| P5 | **Reasons, not percentages** | Every recommendation says why in the user's terms | A fabricated "92% match" appears |
| P6 | **Quietly premium** | The interface earns trust through restraint, typography and rhythm | Indian identity is expressed only through motifs |

P1–P5 have direct precedents in the existing code (`recommendation-policy.ts` is P1/P5; the scan
confirm boundary is P2; `CookingMode` completion is P4's missing half). P6 is where Phase B has the
most new to say, and where the codebase is already closest to the target (see the design system
document §2).

---

## 4. The four trust rules as product invariants

The vision's prohibitions are not guidelines; they are invariants with UI consequences. Each is
restated here as an enforceable rule, because every journey in the companion document is checked
against them.

| ID | Invariant | Enforcement point | UI consequence |
|---|---|---|---|
| T1 | **Never invent a quantity, price or expiry date.** | Only a user entry, a confirmed scan row, or a confirmed purchase may write a number. | Unknown quantity renders as *"quantity unknown"*, never `0`, never a plausible default. |
| T2 | **Safety is an eligibility gate, not a ranking penalty.** | `recommendation-policy.ts` excludes before scoring; `evaluateCooking()` blocks unreviewed allergy state. | An excluded recipe is absent, not dimmed. The reason is shown when the user asks why. |
| T3 | **Never represent unavailable nutrition as zero.** | `NutrientAvailability` (`known`/`estimated`/`unavailable`) per nutrient. | `—` for unavailable; totals labelled incomplete. Already implemented — Phase B must not regress it. |
| T4 | **Deduction only on deliberate completion with confirmation.** | `CookingMode` completion is the only path; a review sheet precedes any inventory write. | Viewing a recipe, adjusting servings or opening cooking mode never changes the kitchen. |

New consequence arising in Phase B: **T1 also forbids derived shopping quantities.** "You need 200 g
of paneer" may only be computed from a recipe's declared `RecipeIngredient` and the servings the
user chose — never from an assumed kitchen quantity. Where the recipe scale is unknown, the list
says "for 2 servings" rather than inventing a pack size.

---

## 5. Capability map — what changes, and what must not

| Capability | Label | What exists today | Phase B position |
|---|---|---|---|
| Recipe catalogue | EXISTS | 163 recipes, `recipes-a..j.ts`; `cuisine` is a free string, 17 distinct values | Untouched in B. Regional retrieval needs a taxonomy field — a decision, not a rewrite (Decision D7). |
| Cooking experience | EXISTS | `CookingMode`, step timers, done-cues, safety notes | Add one terminal state (consumption review). Do not restructure steps. |
| Matching engine | EXISTS | `matchRecipes(hasIds)`; `CAN_COOK_NOW`/`ADAPTABLE`/`ONE_OR_FEW_AWAY` | Phase C feeds it quantities; Phase B only specifies what the UI may claim. |
| Safety policy | EXISTS | `dietAllows`, `isRecipeAllergenSafe`, fail-closed on `needs_review` | **Immutable.** No Phase B surface may bypass it. |
| Recommendation shells | EXISTS | `reason` + `why[]`, `nearRecipes`, Discover editorial groups | Extend copy and grouping; no new scorer. |
| Kitchen inventory | EXTEND | `KitchenItem {id, ingredientId, addedAt, expiresAt?, qtyKnown?}` | Quantities, confidence, provenance, grouping, storage. Requires Q1 + Q4. |
| Grocery list | NEW | Absent end to end | A `Want` list distinct from `Have`. Consumes `MatchScore.missing`. |
| List scanning | EXTEND | Ingredient-photo scan with `scan/confirm.ts` trust boundary | Broaden the extraction target from *ingredients in a photo* to *lines in a list*; keep the boundary. |
| Regional identity | EXTEND | 93 ingredients with curated aliases; 1 Telugu-script alias | Alias kinds, spelling variants, script strategy, verified identity (Decision D8). |
| Meal-slot discovery | EXTEND | `RecipeCategory` + Discover groups | Time-of-day surfaces on Home, gated on real eligibility. |
| Photography | NEW | `heroEmoji` + `FoodVisual.tsx` SVG identity, "no external images in MVP" | Direction only; no assets generated or purchased here (Decision D11). |
| Consumption reconciliation | NEW | `completed_meals` records history; inventory untouched | The one genuinely new loop-closing surface (Decision Q5). |

**Explicitly forbidden in every later phase** (vision §2, §13): a second recipe engine, a second
ingredient registry, a second recommendation scorer, a second vision/AI route, a second unit
system. The reuse map in Phase A1 §6 is binding on Phase C onward.

---

## 6. The experience spine

One loop, five moments. Every screen in the product belongs to one of them.

```
              ┌──────────────────────────────────────────────┐
              │                                              │
   (1) THE KITCHEN          (2) THE DECISION      (3) THE COOK
   what I actually have  →  what to make of it  →  make it
              ↑                    │                     │
              │                    ↓                     ↓
   (5) RECONCILE  ←──── (4) THE GAP ────────→  (6) THE COMPLETION
   what got used          what to buy              it's done
```

| Moment | Owner screen | Existing support | Missing piece |
|---|---|---|---|
| 1. The kitchen | My Kitchen | `KitchenScreen`, add/remove/expiry | quantity, confidence, grouping, provenance |
| 2. The decision | Home | `HomeScreen`, `recommend()`, `nearRecipes` | honest quantity-aware explanation |
| 3. The cook | Meal detail → Cooking | `MealDetailScreen`, `CookingMode` | — |
| 4. The gap | Grocery List | `MatchScore.missing`, `MissingIngredientList` | the list itself |
| 5. Reconcile | Consumption review | `completed_meals` | the review sheet |
| 6. Completion | Cooking end | history, savings, streak | nothing new |

The spine makes one IA question answerable that pure navigation debate cannot: **the Grocery List
is moment 4, not moment 1.** It is generated *by* a decision and consumed *by* the kitchen. That
argues for adjacency to My Kitchen rather than a co-equal tab — position argued in the journeys and
IA document §4.

---

## 7. Recommendation experience

### 7.1 What the architecture already guarantees

`recommend()` computes eligibility, then an optional AI pass may only **reorder within the eligible
slice** — it can never add a recipe. That is a strong, unusual property and Phase B preserves it as
the contract: *personalisation may change order, never membership.*

### 7.2 The twelve groups, honestly assessed

Vision §9 lists twelve recommendation groups. Phase B refuses to promise twelve shelves. Each is
classified by what makes it **computable and truthful today**, with the existing matcher.

| Group | Computable today | Needs | Honest position at B |
|---|---|---|---|
| Cook With What You Have | **Yes** | — | Ship. It is `CAN_COOK_NOW`, already real. |
| Quick Indian Meals | **Yes** | `timeMin`, `Intent.quick` | Ship as a filter over eligible recipes. |
| Andhra and Telugu Favourites | **No** | region taxonomy (D7) + catalogue depth | **Blocked.** Only 1 recipe carries `cuisine: "Andhra"` and 3 `"Hyderabadi"`; a shelf built now would be a lie about breadth. |
| Today's Breakfast / Lunch / Dinner | **Partly** | `RecipeCategory` + time-of-day | Ship *after* meal-slot logic is explicit; must not invent a "today" preference. |
| Evening Snacks | **Partly** | `category: "snack"` (33 recipes) | Ship as a category view, not a time claim. |
| Budget-Friendly Cooking | **Yes** | `budgetMax`, `computeCostPerServing` | Ship. Cost is an estimate and must be labelled as one. |
| Use Before It Expires | **No** | quantity + expiry-aware ranking | **Blocked on Phase C.** `expiresAt` drives a banner, not a ranking; and expiry pressure without quantity is a guess. |
| Missing Only One Ingredient | **Yes** | `missing.length === 1` | Ship. Already derivable from `MatchScore.missing`. |
| Regional Discoveries | **No** | region taxonomy | **Blocked on D7.** |
| Seasonal Food | **No** | season data + provenance | **Blocked.** No season field exists; inventing seasons is a cultural fabrication. |
| High-protein / dietary goals | **Yes** | `protein`, `fitnessGoal` | Ship. |
| Recently cooked / cook again | **Yes** | `completed_meals` | Ship. |

**Net: 6 of 12 can ship truthfully without new data; 6 are blocked and must not be faked.** This is
Phase B's most important recommendation-experience finding, and it is recorded as Q6 in the decision
register.

### 7.3 The explanation contract

Every recommendation surface must render, from data that already exists:

1. **Why it is here** — one sentence in the household's terms ("you have everything except curd").
2. **Ingredient state** — available / missing / optional-not-counted, from `MatchScore`.
3. **Time and cost** — `timeMin`, `computeCostPerServing` labelled *estimated*.
4. **Safety state** — silence means "no known conflict with your saved preferences"; it must never
   mean "verified safe". When allergy state is `needs_review`, the surface says so once, plainly.
5. **No percentage, no score, no rank number.** `MatchScore` internals stay internal.

Forbidden copy: "92% match", "best for you", "doctor-approved", "perfectly balanced", "authentic"
as a bare claim.

---

## 8. The grocery domain: three nouns, not one

The single most common way grocery features go wrong is collapsing three different things into one
list. Phase B separates them explicitly:

| Noun | Meaning | Authority | Lives |
|---|---|---|---|
| **Have** | What is in the house now, with quantity + confidence | The kitchen inventory | My Kitchen |
| **Want** | What the household intends to buy | The grocery list | Grocery List |
| **Need** | What a chosen recipe requires beyond `Have` | Derived, never stored | Recipe detail / list preview |

Rules that follow:

- `Want` may be created from `Need` in one action, and each row records **why** it is there
  ("for Paneer Butter Masala"), satisfying the anti-"why is this on my list" requirement.
- Buying is a `Want → Have` transition requiring confirmation (T4's sibling rule: no silent
  promotion of an intention into an owned quantity).
- `Need` is always recomputed; it is never persisted as a second source of truth.
- `ASSUMED_PANTRY` (salt, oil, spices) never appears on a list by default — it would make every
  list noisy and every total wrong.

---

## 9. Language experience

Indian authenticity in RUCHI is delivered by three separate mechanisms that must not be conflated:

| Mechanism | Purpose | Data | Status |
|---|---|---|---|
| **Canonical identity** | One ingredient, many names | `Ingredient.id` + `aliases[]` | EXISTS |
| **Recognition** | Map what the user typed/said/scanned to an id | `normalizeCanonicalTerm` + exact alias match | EXISTS, deliberately narrow |
| **Display language** | Show the product in Telugu or English | none | ABSENT |

Phase B's position: **recognition is the priority, display language is the extension.** A Telugu
household gains more from "gongura resolves" than from a translated settings screen, and recognition
is the cheaper, safer capability (no translation debt, no layout debt).

Display language, when it comes, follows three rules: ingredient names are *data* not UI strings;
Telugu display never replaces English search; and no screen shows a machine-translated sentence
without review (see the cultural identity document §5.4).

---

## 10. Boundaries and non-goals for Phase B

Not proposed, not designed, not implied:

- No new navigation destination is implemented in this phase.
- No inventory schema, migration, store action or `KitchenItem` field is created.
- No image is generated, sourced or purchased; photography is specified, not acquired.
- No transliteration or fuzzy matching is implemented; only its contract is specified.
- No change to `recommendation-policy.ts`, `match.ts`, `scan/confirm.ts` or the Gemini route.
- No auth, persistence, envelope or `SCHEMA_VERSION` change.
- **No B0.8.9 work**, no approval-gate shortcut, no safety claim this document cannot support.

Phase E's dependency is stated once, plainly, and it is not negotiable by Phase B: **the current
safety gate is a client-side, fail-closed local guarantee.** Every "safe for you" claim the vision
assumes requires the server-authoritative preference/allergy architecture that B0.8.9 has not yet
approved. Until it does, RUCHI may say "no conflict with your saved preferences" and may not say
"safe".

---

## 11. Acceptance criteria for the experience

Phase B is satisfied only if all of the following are true at review. They are stated so a reviewer
can fail them.

| # | Criterion | How it is failed |
|---|---|---|
| AC-1 | No proposed surface claims a quantity, price or expiry the user did not provide | Any mock copy implying an assumed quantity |
| AC-2 | Every blocked recommendation group is labelled blocked with its dependency | A roadmap promising all twelve shelves |
| AC-3 | Grocery list and inventory are separate nouns with a defined transition | One merged "groceries" list |
| AC-4 | Consumption deduction requires confirmation and is reversible | Any auto-deduct path |
| AC-5 | Telugu terminology is described accurately, including what does not resolve today | Claiming "Tamata" resolves without evidence |
| AC-6 | Regional coverage is reported as measured, not as intended | Presenting the 5-zone framework as existing coverage |
| AC-7 | Navigation change is minimal and argued, not assumed | Five tabs "because the vision said so" |
| AC-8 | Every existing capability in Phase A1 §3 appears preserved in the capability map | A gap in the preservation table |
| AC-9 | Safety wording distinguishes "no known conflict" from "safe" | "Safe for you" copy |
| AC-10 | Each decision in the register is OPEN with a recommendation, not silently closed | A decision presented as settled |

---

## 12. Cross-references

- Cultural framework and measured regional coverage → `RUCHI_PHASE_B_INDIAN_CULTURAL_IDENTITY.md`
- Journeys A–G, sitemap, screen inventory, states →
  `RUCHI_PHASE_B_USER_JOURNEYS_AND_INFORMATION_ARCHITECTURE.md`
- Q1–Q6 verbatim plus new decisions D7–D12 → `RUCHI_PHASE_B_DECISION_REGISTER.md`
- Tokens, components, photography, accessibility →
  `RUCHI_PHASE_B_COMPONENT_AND_DESIGN_SYSTEM_DIRECTION.md`
- Phase C–J sequencing, gates, risks → `RUCHI_PHASE_B_ROADMAP_AND_DEPENDENCIES.md`
- Verification evidence and quality-gate results → `RUCHI_PHASE_B_CLOSURE_REPORT.md`
