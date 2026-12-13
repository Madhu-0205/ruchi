# RUCHI — PHASE A1: CURRENT PRODUCT & ARCHITECTURE ASSESSMENT

**Status:** assessment only. No source, schema, dependency, configuration or navigation change was made.
**Date:** 2026-11-27
**Governing document:** the master product vision (sections 1–15).
**Purpose:** establish, from the actual codebase, what already exists, what partially exists, and what does not exist — before any phase proposes work.

> This document does not approve implementation. Vision §14 states that the B0.8 allergy/preference
> synchronization work is a prerequisite for any capability depending on its unresolved safety
> guarantees, and that B0.8.9 and the approval gate must not be bypassed. Nothing here changes that.

---

## 1. Method

Read-only inspection of the repository at branch `main`, HEAD `9bb67bd`.

- Directory and route inventory of `src/`, `supabase/migrations/`, `docs/`.
- Full read of the domain types, the matching engine, the recommendation policy, the scan
  confirmation boundary, the canonical-identity modules, the kitchen screen and the SQL schema.
- Keyword sweep across `src/` for the capabilities the vision adds (`grocery`, `shopping`,
  `inventory`, `receipt`, `barcode`, `OCR`, `price`, `camera`).
- Counts taken from the files, not from documentation claims.

**Not verified in this phase:** the app was not built, started, or browsed; no screen was viewed;
no test suite was executed; no database was contacted. Statements about behaviour are statements
about the source, not about a running system.

---

## 2. System shape today

| Aspect | Current state |
|---|---|
| Framework | Next.js 15.4 (App Router), React 19, TypeScript 5.8 |
| State | Zustand 5; one store (`src/lib/store/index.ts`, 1,940 lines) plus a screen router |
| Persistence | IndexedDB, owner-partitioned envelope, `SCHEMA_VERSION = 2` |
| Backend | Supabase (Postgres + RLS), 7 migrations |
| Auth | Clerk, with guest/device-owner and account-switch semantics |
| AI | Gemini 2.5 Flash vision via `POST /api/analyze-ingredients` (server-only) |
| Catalogue | 163 recipes (10 files), 93 ingredients, single `Ingredient` type |
| Tests | 94 Vitest files under `src/**/__tests__`; shell verifiers for DB/ledger/stats/E2E/notify |
| Navigation | Client-side screen router: `home`, `discover`, `kitchen`, `profile`, `meal`, `cooking`, `scan` |

**This is already a substantial cooking product, not a prototype.** Nutrition provenance,
unit conversion, edible-portion handling, allergy policy, owner-partitioned persistence and
notification plumbing all exist and are separately tested.

---

## 3. Capability inventory

Legend: **EXISTS** (implemented and wired) · **PARTIAL** (foundation present, product capability absent) · **ABSENT**.

### 3.1 What the vision preserves (§2)

| Vision requirement | State | Where |
|---|---|---|
| Recipe and cooking experience | EXISTS | `screens/CookingMode.tsx`, `engine/cooking-session.ts`, `engine/cooking-navigation.ts` |
| Recommendation architecture | EXISTS | `engine/match.ts`, `food/recommendation-policy.ts` |
| Food catalogue and ingredient identity | EXISTS | `data/ingredients.ts` (93), `food/canonical-food.ts`, `food/identity-map.ts` |
| Diet and allergy safety | EXISTS | `food/allergens.ts`, `food/recommendation-policy.ts` |
| Ingredient scanning | EXISTS | `screens/ScanScreen.tsx`, `ai/scan.ts`, `scan/confirm.ts` |
| Gemini analysis route | EXISTS | `app/api/analyze-ingredients/route.ts` |
| Auth and guest experience | EXISTS | `lib/auth/*` (13 modules) |
| Serving calculations | EXISTS | `engine/units.ts` (`servingFactor` / `scaledQuantity` / `scaleForServings`), applied by nutrition and cost |
| Nutrition and measurement foundations | EXISTS | `food/nutrition-*` (5 modules), `food/measurement-*`, `food/unit-conversion.ts` |
| Structure and design foundations | EXISTS | `components/ui.tsx`, `FoodVisual.tsx`, editorial type scale, tokens |

Nothing in the vision requires replacing these. The gap is **not** "no engine"; it is that the
existing engine reasons about *presence only* — see §5.

### 3.2 Home groceries (§3)

| Requirement | State | Evidence |
|---|---|---|
| A kitchen inventory exists at all | EXISTS | `useRuchi().inventory: KitchenItem[]` |
| Add / remove / clear items | EXISTS | `addItem`, `removeItem`, `clearKitchen` |
| Expiry date per item, editable from UI | EXISTS | `KitchenItem.expiresAt`, `setItemExpiry`, `ExpiryEditor` |
| "Expiring soon" surfacing | EXISTS | `KitchenScreen` `expiringSoon` (< 2 days), `engine/nudge.ts` |
| Canonical identity per item | EXISTS | `ingredientId` → catalogue |
| Display name / regional aliases per item | PARTIAL | Aliases exist on the *catalogue*, not on the user's item; "Tamata" (vision §4) does not resolve — matching is exact-normalized only |
| **Quantity + unit** | **ABSENT** | `KitchenItem` has `qtyKnown?: boolean` and no `qty`/`unit`; the type comment says "MVP: track presence, not quantity" |
| Quantity confidence | ABSENT | — |
| Category grouping in the kitchen | ABSENT (derivable) | `Ingredient.category` exists; the kitchen UI does not group |
| Purchase date | ABSENT | only `addedAt` |
| Storage location | ABSENT | `Storage` type exists for recipes, unused for inventory |
| Price / purchase source | ABSENT | ingredient `costPer100` exists as a catalogue estimate, not a purchase record |
| User notes | ABSENT | — |
| Inventory source (manual / scan / receipt / barcode) | ABSENT | `ScanScreen` adds ids with no provenance field |
| Present-but-unknown-quantity distinction | ABSENT | a single boolean cannot express the vision's five states |
| Consume / cook-completion deduction | **ABSENT** | cooking completion records history; it never touches `inventory` |
| "How many servings do I have?" | ABSENT | impossible without quantities |

**Conclusion (§3):** the kitchen is a **presence set**. The vision requires a **quantified
inventory with confidence and provenance**. That is a data-model change, not a UI change, and it
is the single largest structural gap in the product.

### 3.3 Smart grocery-list scanning (§4)

| Requirement | State |
|---|---|
| Camera/upload → AI extraction → review → save | EXISTS for **ingredient photos** (`ScanScreen`) |
| Canonical matching of extracted names | EXISTS (`parseIngredientText`, `scan/confirm.ts`) |
| Uncertain rows surfaced, never auto-saved | EXISTS (`kitchenSelection()` rejects uncatalogued rows and returns them) |
| Original text retained for audit | PARTIAL — the raw model label is shown pre-confirmation; nothing is persisted after save |
| **Grocery *list* input mode** (handwritten/printed/screenshot/receipt) | **ABSENT** — the route is tuned for ingredients on a surface, not a list of lines |
| Quantity + unit extraction into structured fields | PARTIAL — `quantity?: string` is a display string; it is never parsed into `{qty, unit}` |
| Confidence-based ambiguity handling | PARTIAL — binary `uncertain` flag; no score, no alternative-candidate UI |
| Regional/transliterated matching ("Tamata", "Senagapappu") | PARTIAL — only aliases literally present in the 93-ingredient catalogue resolve; no transliteration or fuzzy layer |
| Destination choice (list vs inventory vs both) | ABSENT — no shopping list exists |
| Receipt workflow | ABSENT |

**Conclusion (§4):** the *trust boundary* the vision demands is already built and tested
(`scan/confirm.ts` is exactly the "never auto-convert uncertain OCR into inventory" rule). The
extraction target must be broadened from "ingredients in a photo" to "lines in a list", and the
output must become structured quantities.

### 3.4 Personalised recommendation engine (§5)

| Vision input | State |
|---|---|
| Diet preference | EXISTS — hard gate (`dietAllows`) |
| Allergy safety | EXISTS — hard gate, fail-closed (`isRecipeAllergenSafe`) |
| Ingredients at home | EXISTS — presence set |
| **Ingredient quantities and confidence** | **ABSENT** — the matcher receives `hasIds: string[]` only |
| Taste preferences | PARTIAL — `prefs.cuisines` and `Intent` tags |
| Meal type / time of day | PARTIAL — `Recipe.category` exists; no time-of-day driver on Home |
| Cooking time | EXISTS — `timeMax` ranker |
| Budget | EXISTS — `budgetMax` ranker, `computeCostPerServing` |
| Nutritional requirements | PARTIAL — protein contributes to score; `fitnessGoal` exists |
| Expiring ingredients | ABSENT from ranking — `expiresAt` is used for a banner, not for scoring |
| Recipe difficulty | EXISTS — `difficulty` |
| Equipment | PARTIAL — `prefs.equipment` and `Recipe.equipment` exist; matcher does not read them |
| Explicit feedback | PARTIAL — analytics events exist; no feedback → ranking loop |

| Vision output requirement | State |
|---|---|
| Distinct recommendation groups (12 named) | PARTIAL — 3 match categories (`CAN_COOK_NOW`, `ADAPTABLE`, `ONE_OR_FEW_AWAY`), a separate `nearRecipes` "almost there" section, plus Discover editorial sections |
| Category driven by actual matching | EXISTS — `recommend()` strictly filters `missing.length === 0`; AI may reorder only within the eligible slice and may not add recipes |
| Explanation of every recommendation | EXISTS in structure — `reason` + `why[]` (uses N of M ingredients, protein, minutes, ₹/serving) |
| Missing / available / sufficient-quantity explanation | PARTIAL — missing and available are exact; "sufficient quantity" is unanswerable without quantities |
| Safety as hard gate, never a ranking penalty | EXISTS — `recommendation-policy.ts` excludes before scoring; `evaluateCooking()` blocks cooking while allergy state is unreviewed |
| Safety must not be overridable by score | EXISTS — no code path adds an excluded recipe back |

**Conclusion (§5):** the *policy and explanation skeleton is genuinely good*. Three of the
vision's thirteen ranking inputs are missing outright (quantities/confidence, expiry pressure,
feedback) and one is half-wired (equipment). The twelve named categories can be built as labelled
views over the existing match results, but several of them (Best Matches, Use Before It Expires,
Missing Only One Ingredient) are currently *uncomputable or misleading* without quantities.

### 3.5 Shopping intelligence (§6)

**ABSENT as a domain.** The keyword sweep finds no `grocery`, `shopping list`, or purchase flow in
`src/`. What exists is the negative half of the problem: `missing: string[]` on every match, and
`MissingIngredientList.tsx`, which displays what a recipe lacks. There is no list to add to, no
purchased state, no move-to-inventory, no unit-aware quantities, no category organisation, and no
"why is this on my list" provenance.

This is net-new, but it is **not** a new engine: it consumes `MatchScore.missing` and
`KitchenItem`, both of which already exist.

### 3.6 The daily cooking journey (§7)

| Step | State |
|---|---|
| See what can be cooked | EXISTS (`HomeScreen`, `KitchenScreen` "What can I make right now?") |
| Choose a dish, see available/missing | EXISTS (`MealDetailScreen`, `MissingIngredientList`) |
| Adjust servings | EXISTS (`servings` carried into cooking; single multiplier) |
| Follow instructions | EXISTS (`CookingMode`, step timers, done-cues, safety notes) |
| Complete cooking | EXISTS (history, savings, streak RPC) |
| Review consumption | **ABSENT** |
| Update inventory | **ABSENT** (deliberately not automatic — which matches vision §3) |

The loop is open at exactly the point the vision closes it: completion → consumption → inventory.

### 3.7 Premium UI/UX (§8)

Existing foundation: an editorial type system (`kicker`, `lede`, `font-display`, `text-display-xl`),
a restrained token palette (`cream`, `ink`, `flame`, `line`, `surface`), hairline rules, deliberate
card composition, `framer-motion` with `useReducedMotion` respected, 4-tab navigation with an
emphasised scan action, and inline-SVG food identity (`FoodVisual.tsx` — plate, palette, garnish,
deterministic per recipe).

Against §8's directions: typography, spacing discipline, hierarchy, empty states, consistent icons
and reduced-motion handling are already in the spirit of the vision. The clear gaps are
**authentic food photography** (the catalogue is emoji-glyph + SVG by explicit design: "no external
images in MVP") and **formal accessibility verification** (contrast is reasoned about in code
comments; there is no audit).

### 3.8 Information architecture (§9)

The existing structure is Home / Discover / Kitchen / Profile with a centre Scan action — which is
already very close to the proposed Home / Discover / My Kitchen / Grocery List / Profile, minus a
Grocery List destination. Vision §9 says to determine whether existing screens can be extended;
the honest answer from the code is **yes**: `KitchenScreen` is a natural My Kitchen, `ScanScreen`
already owns the scan journey, and a Grocery List would be a fifth destination or a Kitchen
sub-tab. No navigation rewrite is required.

### 3.9 Matching and data quality (§10)

| Requirement | State |
|---|---|
| Canonical identity, not raw text | EXISTS — `resolveIngredientId`, `normalizeCanonicalTerm` |
| Aliases / regional names | PARTIAL — 93 ingredients carry curated aliases incl. Telugu; coverage is thin |
| Transliteration ("Tamata") | **ABSENT** — exact normalized match only, explicitly no fuzzy/stemming |
| Quantity compatibility | ABSENT (no quantities) |
| Unit conversion | EXISTS and careful — `unit-conversion.ts`, `measurement-resolver.ts`, `edible-portion.ts` |
| Preparation states | PARTIAL — in recipe steps, not in matching |
| Substitutions | EXISTS — per-recipe `substitutions` only; the engine "never invents swaps" |
| Optional vs mandatory | EXISTS — `optional`, plus `ASSUMED_PANTRY` (salt/oil/spices never block) |
| Classification reasons | EXISTS — category + `reasons[]` + `why[]` |
| Safety classification | EXISTS — `evaluateRecipe` returns an exclusion kind and a user-facing reason |

### 3.10 Nutrition and cooking accuracy (§11)

Strong: per-nutrient availability (`known`/`estimated`/`unavailable`) so a missing value is never
rendered as `0`; provenance and versioning modules; validation; `computeNutrition()` derives from
ingredients rather than trusting declared values; serving changes flow through one multiplier;
`timeMin` is total (prep vs cook is **not** split — a §11 gap).

### 3.11 Privacy and user control (§12)

Better than typical: owner-partitioned IndexedDB envelope (v2) with explicit account-switch and
device-kitchen semantics, `review/OWNER_PARTITIONED_PERSISTENCE_GAP_CLOSURE_REPORT.md`, RLS on every
user table, append-only `completed_meals`, DB-computed streaks via `SECURITY DEFINER`, and an
`/api/account/delete` route. Guest boundaries are a first-class concept in the store.

Gaps for §12: no inventory/grocery data model to protect yet; no per-purpose consent for image
processing beyond the existing scan flow; no documented retention policy for scan artefacts (none
are retained today).

### 3.12 Technical architecture (§13)

No duplicate stores, no parallel recommendation engine, no second ingredient registry — the vision's
prohibitions are currently satisfied. Concerns for the phases ahead: the single 1,940-line Zustand
store is already the most-edited file in the system and will absorb inventory, list and consumption
actions; `KitchenItem` is persisted in the local envelope, so any field addition is a schema-version
event with migration and rollback semantics.

---

## 4. Server-side reality

| Table | Purpose | Relevant to the vision? |
|---|---|---|
| `profiles` | preferences core + `extras` jsonb | preferences only — **no inventory** |
| `completed_meals` | append-only cooked history | consumption source of truth for §7 |
| `cooking_streaks` | DB-computed | untouched by the vision |
| `beta_feedback` | feedback | — |
| `cooking_completions` | completion dedupe | relevant to consumption idempotency |
| `notification_prefs` | includes `kitchen_mirror jsonb` (`{ids, updatedAt}`) | **not inventory** — a cron convenience mirror of ids only |
| `notification_send_log`, `notification_ledger` | delivery audit | — |

**The kitchen is device-local.** `kitchen_mirror` exists solely so the notification cron can see
ingredient ids; it has no quantities, no expiry, no provenance, and is never read back into the
app. A quantified inventory that must survive reinstall and follow the account requires a real
server table with ownership, revision, concurrency and idempotent writes — which is exactly the
class of problem the B0.8 work already establishes patterns for.

---

## 5. The three structural gaps

1. **Inventory is presence-only.** Every downstream promise in the vision — "how many servings do
   I have", "use before it expires", "you have 7 of 8 ingredients", quantity confidence, shopping
   quantities — depends on `qty`/`unit`/confidence existing on a kitchen item. Until then those
   claims would be fabricated, which vision §5 and §15 forbid.
2. **No grocery domain.** Shopping list, purchase, receipt and inventory-source are absent end to
   end (data, engine, UI).
3. **Scanning is ingredient-shaped, not list-shaped.** The trust boundary is right; the extractor,
   the quantity parser and the destination model are missing.

---

## 6. Reuse map (no parallel systems)

| New capability | Extends | Must not create |
|---|---|---|
| Quantified inventory | `KitchenItem` + `engine/units.ts` + `Unit` | a second unit system |
| Grocery list | `MatchScore.missing`, `Ingredient.category` | a second missing-ingredient computation |
| List scanning | `analyze-ingredients` route, `ai/scan.ts`, `scan/confirm.ts` | a second vision route or confirm boundary |
| Inventory-aware ranking | `matchRecipes` filters, `recommendation-policy` ordering | a second scorer |
| Explanations | `reason` + `why[]` | a second copy layer |
| Consumption | `CookingMode` completion + `completed_meals` | a second completion path |
| Alias/transliteration | `identity-map.ts`, `canonical-food.ts` | a parallel registry |

---

## 7. Phase readiness and sequencing

| Phase | Readiness | Blocking dependency |
|---|---|---|
| A. Assessment | **this document** | — |
| B. Journeys and IA | Ready to start | none; must not change navigation before B closes |
| C. Inventory model and workflows | Ready to specify | B; and a decision on §9 open question Q1 |
| D. List scanning and normalisation | Ready to specify | C (destination model); Q2 (regional matching) |
| E. Inventory-aware recommendations | **Conditionally blocked** | C, plus **B0.8.9 and the approval gate** for any safety-dependent eligibility |
| F. Shopping and purchase | Ready to specify | C |
| G. Explanation and match quality | Partially blocked | E |
| H. Premium UI/UX | Ready to specify | B; Q3 (photography) |
| I. Integration and regression | Ready | C–H |
| J. Accessibility, security, production | Ready | H, I |

**Hard rule carried forward:** E cannot claim "safe for you" while the server-authoritative
preference/allergy architecture remains unapproved. Today's safety gate is client-side and
fail-closed; that is a defensible local guarantee, not the server guarantee the vision's §5 assumes.

---

## 8. Risks

| ID | Risk | Severity |
|---|---|---|
| A1-R1 | Building quantity-aware claims on a presence-only model would fabricate sufficiency. | HIGH |
| A1-R2 | `KitchenItem` change is a persisted-envelope schema migration; skipping versioning corrupts existing kitchens. | HIGH |
| A1-R3 | A local-only quantified inventory silently diverges across devices and reinstall. | HIGH |
| A1-R4 | Fuzzy/transliterated matching can merge distinct ingredients; vision §4 forbids silent merges and §10 forbids invented equivalence. | HIGH |
| A1-R5 | Extending the vision route to lists risks model-fabricated quantities entering inventory. The existing confirm boundary must stay the only write path. | HIGH |
| A1-R6 | The single 1,940-line store absorbs 3 more domains; reviewability degrades. | MED |
| A1-R7 | Twelve recommendation categories can become empty decorative sections — explicitly forbidden by §5. | MED |
| A1-R8 | Emoji/SVG visuals vs §8's photography requirement is unresolved product intent, not a bug. | MED |

---

## 9. Open questions for the product owner (not resolved here)

| ID | Question | Why it blocks |
|---|---|---|
| Q1 | Is inventory authoritative on the server, device-local, or local-first with sync? | Determines C's data model, revision/concurrency design and R3 mitigation |
| Q2 | How far should regional matching go — curated aliases only, or transliteration + fuzzy with a confidence threshold? | Determines D's matching contract and R4 exposure |
| Q3 | Does "authentic food photography" mean licensed real photographs replacing `FoodVisual`, or an evolution of the current vector identity? | Determines H's scope and asset/licensing work |
| Q4 | Should quantity confidence be a first-class user-visible state (four levels) or a derived flag? | Determines whether §3's five states are modelled explicitly |
| Q5 | Does completion deduction require confirmation on every cook, or a review sheet with a default? | Directly affects §7 friction and §3's "never automatic" rule |
| Q6 | Which of the twelve recommendation categories ship first, given several need quantities? | Prevents shipping uncomputable sections |

---

## 10. Assessment conclusion

RUCHI today is a coherent, tested cooking product with an honest safety policy, a deterministic
matching engine, real measurement/nutrition foundations and a design language already close to the
vision's tone. The vision is therefore an **extension**, not a rebuild — which is what it asks for.

Three things are genuinely missing, and they are structural rather than cosmetic: **quantities on
inventory**, **a grocery domain**, and **list-shaped extraction**. Two things the vision assumes are
stronger than assumed: the safety gate and the scan confirmation boundary. One thing the vision
assumes is weaker than assumed: server-authoritative inventory does not exist in any form.

Nothing in this phase grants approval to implement. The next authorised step is Phase B
(journeys and information architecture), and Phase E remains gated on B0.8.9.
