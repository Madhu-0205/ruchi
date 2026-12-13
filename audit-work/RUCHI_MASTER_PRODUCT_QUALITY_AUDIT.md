# RUCHI — Master Product Quality Audit

Phase: A (read-only architecture and product-quality assessment)
Date: 27 November 2026
Branch: `main` · HEAD `9bb67bd0226d3d258589e26681e07a724ae04eb1`
Working tree baseline at start: 300 status entries (293 modified/untracked + 7 Phase B documents)
Status: **Read-only. No source, migration, dependency, asset or configuration file was changed.**

---

## 1. Purpose and method

This audit establishes what RUCHI actually is today: its architecture, its data, its safety
guarantees, and the distance between the product vision and the shipped system. It does not
propose a redesign of working structure and it does not implement anything.

Method:

1. Read the repository, not the prompt, not earlier summaries.
2. Prefer executable evidence: `tsc --noEmit` (exit 0), `vitest run`
   (93 files passed, 1 skipped; 1406 tests passed, 1 skipped), data counts computed
   directly from the TypeScript data modules with `tsx`/`node`.
3. Every finding carries a file anchor and is marked **verified** (observed in code or in a
   command's output) or **unverified** (inference that needs runtime confirmation).
4. Findings are separated from assumptions and recommendations throughout.

The eight requested documents are cross-referenced:

| Document | Covers |
|---|---|
| `RUCHI_MASTER_PRODUCT_QUALITY_AUDIT.md` (this) | Architecture, cross-cutting findings, readiness |
| `RUCHI_RECIPE_AND_FOOD_ACCURACY_AUDIT.md` | Recipes, ingredients, quantities, steps |
| `RUCHI_NUTRITION_AND_CALCULATION_AUDIT.md` | Nutrition architecture, conversions, scaling |
| `RUCHI_INDIAN_CULINARY_AUTHENTICITY_AUDIT.md` | Regional representation, Telugu, provenance |
| `RUCHI_RECOMMENDATION_AND_GROCERY_INTELLIGENCE_AUDIT.md` | Recommendation feasibility, inventory, grocery |
| `RUCHI_INDIAN_VISUAL_IDENTITY_AUDIT.md` | Design system, screens, typography, photography, a11y |
| `RUCHI_MASTER_TRANSFORMATION_ROADMAP.md` | Phases, dependencies, acceptance criteria |
| `RUCHI_MASTER_AUDIT_CLOSURE_REPORT.md` | Work completed, verification, limitations |

---

## 2. What exists today (measured, not assumed)

### 2.1 Runtime and stack

Next.js 15 (App Router), React 19, TypeScript 5.8, Zustand 5, Tailwind CSS 4,
Framer Motion, Clerk 7 (feature-gated), Supabase JS, `@google/genai`, `web-push`, Zod.
Capacitor Android shell is present. No image CDN, no food photography.

### 2.2 Application structure (lines of code, measured)

| Area | LOC | Role |
|---|---|---|
| `src/lib/data` | 14,538 | 163 recipes, 93 ingredients, taxonomy, schemas, diet |
| `src/lib/store` | 10,220 | Zustand store, persistence envelope, adoption, deletion |
| `src/components` | 9,174 | 7 screens + shared UI, food visuals |
| `src/lib/food` | 7,822 | Canonical identity, allergens, measurement, nutrition records |
| `src/lib/engine` | 4,652 | Matching, nutrition, units, search, parse, cooking session |
| `src/app/api` | 1,397 | Scan analysis, notifications, account delete, identity |
| `src/lib/scan` | 328 | Confirm boundary, phases, photo access |

Screens are a client-side switch (`src/lib/store/screens.ts`):
`home | discover | kitchen | profile | meal | cooking | scan`.
There is **no URL router**: deep links are query parameters consumed on mount
(`/ ?resume=`, `?category=`), and Back is an in-app history stack. This is a real product
constraint, recorded as MPQ-06.

### 2.3 The five subsystems that actually decide what a user sees

1. **Identity** — `src/lib/data/ingredients.ts` (`INGREDIENTS`, aliases,
   `normalizeCanonicalTerm`), plus two later layers: `src/lib/food/canonical-food.ts`
   and `src/lib/food/identity-map.ts`, plus the text parser `src/lib/engine/parse.ts`.
2. **Eligibility (safety)** — `src/lib/food/recommendation-policy.ts` + `allergens.ts`.
   One documented rule: diet and allergens are hard gates, `needs_review` fails closed.
3. **Matching** — `src/lib/engine/match.ts`: deterministic score, strict primary
   eligibility (all core ingredients owned), with substitutions in a separate "Almost
   there" list.
4. **Nutrition and cost** — `src/lib/engine/nutrition.ts` over `units.ts`
   (`resolveGrams`), with an explicit per-nutrient availability model.
5. **Persistence** — `src/lib/store/persistence/envelope.ts` (`SCHEMA_VERSION = 2`),
   owner-key partitioning, adoption, deletion; server mirroring via Supabase routes.

The architecture is coherent and, unusually for a product at this stage, explicitly
safety-conscious. The most important structural fact is that **the two authoritative
subsystems disagree with each other**: the engine still uses its own gram conversion
(`engine/units.ts`), while `food/measurement-resolver.ts` is documented as authoritative
but is not on any production path. See NCA-01 and MPQ-02.

---

## 3. Verified strengths

These are load-bearing and must be preserved by any transformation.

- **S1. Safety has one policy module and real fail-closed semantics.**
  `recommendation-policy.ts` classifies every ingredient against ten allergens, unknown
  ingredients return `unknown` (not safe), and generic `oil` deliberately fails closed for
  peanut/sesame/mustard. Tests exist (`allergen-policy`, `allergy-confirmation`).
- **S2. Nutrition never fabricates a zero.** `NutritionAvailability` is per nutrient;
  `formatNutrient` prints `—`; `normalizeNutrition` refuses to read a legacy `0` as data.
  This is better than most shipped nutrition UIs.
- **S3. Matching refuses to pretend.** Relevance gate requires ≥2 owned core ingredients or
  full coverage; primary recommendations require *all* core ingredients owned; substitutions
  are quarantined in a labelled section; AI can reorder but never add
  (`recommend()` filters `eligible` first).
- **S4. Every recipe step carries a done-cue.** 572 steps, 572 `lookFor` values,
  70 explicit safety notes, 425 contextual help links. This is the product's real moat.
- **S5. The scan boundary is honest.** `scan/confirm.ts` only admits rows that map to a real
  catalog id and are explicitly confirmed; excluded rows are returned, never silently
  dropped. Quantities from vision are carried but (see RGI-06) not persisted.
- **S6. Persistence is versioned and owner-partitioned** with migration, read-back
  verification and account-deletion paths, all covered by tests.
- **S7. The visual system is already an Indian editorial system**, not a generic template:
  measured terracotta/ivory/sage/brass tokens with documented contrast ratios, a serif
  display face (Fraunces) and a hand-drawn SVG plate visual instead of stock photos
  (`src/components/FoodVisual.tsx`).
- **S8. Build health is real**: `tsc --noEmit` exits 0; 1406 tests pass across 93 files.

---

## 4. Critical findings (all areas)

Severity: Critical = can harm trust or safety now; High = product claim not supported;
Medium = quality/consistency debt; Low = polish.

| ID | Severity | Finding | Area doc |
|---|---|---|---|
| MPQ-01 | **Critical** | Allergy review gate is bypassed by every `matchRecipes`/`recommend` caller that omits `allergyStatus`; unreviewed users receive personalised recommendations | this doc §5.1 |
| MPQ-02 | High | Two measurement systems with contradictory rules; the "authoritative" resolver is not wired to the engine | NCA-01 |
| MPQ-03 | High | Three separate ingredient-resolution implementations with different normalisation | RFA-05 |
| MPQ-04 | High | `dosakaya` is an alias of generic `cucumber`; a distinct Andhra ingredient is merged away | RFA-02 / ICA-03 |
| MPQ-05 | High | Grocery intelligence does not exist: no list, no purchase, no quantities, no receipt/list scanning | RGI-05 |
| MPQ-06 | Medium | No URL routing; browser Back and shareable deep links are not real navigation | §5.2 |
| MPQ-07 | High | Regional model is a free-text `cuisine` string with no region field; 43% of recipes are "Indian" | ICA-01 |
| MPQ-08 | High | Ingredient nutrition has no per-row source; the whole catalog is `estimated` + `unreviewed` | NCA-04 |

The per-area documents carry the full register (IDs RFA-, NCA-, ICA-, RGI-, IVI-).

### 5.1 MPQ-01 — the allergy review gate is not actually closed (Critical)

**Observed.** `MatchFilters.allergyStatus` is optional and the gate is written as:

```ts
// src/lib/engine/match.ts:99
if (f.allergies && !isRecipeAllergenSafe(r, f.allergies, f.allergyStatus)) continue;
```

An empty array is truthy, so the branch always runs, but `isRecipeAllergenSafe` only
rejects a review state when it is *passed*:

```ts
// src/lib/food/recommendation-policy.ts:88
if (allergyStatus === "needs_review" || allergyStatus === "unrecognized") return false;
```

Callers that omit the field therefore fall through to allergen assessment with an empty
selection, which returns `safe`:

- `src/components/screens/KitchenScreen.tsx:99` — `recommend({... diet, allergies})`,
  no `allergyStatus`.
- `src/components/screens/HomeScreen.tsx:245` — `shown = aiRecs ?? recs`, where
  `recs = recommend(filters)` and `filters` includes `allergyStatus`… but the empty-list
  case still passes; the editorial grid is gated, the primary picks are not.
- `src/lib/notifications/opportunities.ts` — `evaluateRecipe(recipe, { diet, allergies })`
  with no `allergyStatus` (several sites, e.g. the explicit-followup builder), and
  `recommend(f)` built without it.

**Why it matters.** The product states, in code comments and in Profile copy, that
unconfirmed allergy preferences pause personalised recommendations. A brand-new user has
`allergyStatus: "needs_review"` (`persistence/defaults.ts:14`). In practice that user can be
shown "cook this now" picks and can receive a push notification naming a dish. If their
stored allergies are `[]` because they never reviewed, that is not evidence of safety.

**Evidence.** The grep for `allergyStatus` shows it is passed by Home's editorial memo,
Discover and search, and *not* by Kitchen, the notification opportunity builders, or the
`MatchFilters` objects constructed in `notifications/opportunities.ts:546`.

**Recommended correction.** Make `allergyStatus` a required field of `MatchFilters` (or
derive it from a `PreferenceSlice` object rather than parallel fields), and have
`matchRecipes` call `evaluateRecipe` instead of re-implementing the gate. Compile-time
required fields would have caught every omission.

**Regression test requirement.** A `needs_review` user with `allergies: []` must get zero
personalised recommendations from Home, Kitchen, Discover and each notification
opportunity builder — asserted at the policy layer *and* at each caller.

**Dependencies.** None. This is a small, high-value fix and should precede any new
recommendation surface.

**Status.** Verified in code. Not fixed (read-only phase).

### 5.2 MPQ-06 — navigation is a client switch, not routing (Medium)

`src/lib/store/screens.ts` documents "client-side, no URL routing for MVP". Consequences:
browser Back does not leave a screen reliably, a recipe cannot be linked or refreshed into,
and notification deep links must be consumed by a mounted listener. For a product whose
journey is "scan → cook → finish", this is survivable today but blocks sharing, web search
and any future multi-tab or PWA-restore behaviour. Recorded, not changed.

---

## 6. Product assessment

**What RUCHI genuinely is:** a deterministic, safety-aware "cook from what you have"
engine with an unusually good step-cue dataset, wrapped in a warm editorial Indian visual
system, with a real (if narrow) vision scanner and honest uncertainty labels.

**What it is not yet:**

- Not a regional Indian cookbook: 70 of 163 dishes are generically "Indian", one recipe is
  Andhra, none are Telangana, Odia, Assamese or from any Northeastern state (ICA-01).
- Not a Telugu product: 22 recipes carry a Telugu title, exactly one ingredient alias is in
  Telugu script, and nine romanised Telugu terms exist (ICA-04).
- Not a grocery product: inventory is a set of present ingredient ids; there is no list, no
  quantity, no purchase, no reconciliation (RGI-05).
- Not a dependable nutrition product: five nutrients, universal spoon-to-gram factors, no
  per-row sources, 37 recipes with incomplete conversions (NCA-01…NCA-04).
- Not a regional recommender: discovery shelves are mood/meal/ingredient/style; "South
  Indian" and "North Indian" are regex matches over a free-text field.

**Highest-leverage sequence** (detailed in the roadmap): close the allergy gate (MPQ-01),
settle ingredient identity including `dosakaya` (MPQ-04), unify measurement (MPQ-02), then
give quantity its own model before any grocery feature (MPQ-05), and only then expand the
regional catalogue with sourced content (MPQ-07).

---

## 7. Readiness statement

The codebase is in good enough shape to extend rather than rewrite: one matcher, one
nutrition calculator, one persistence envelope, one safety policy, 1406 passing tests.
The transformation risk is not architectural rot; it is (a) a safety gate that is not
closed at its call sites, (b) data whose provenance is asserted rather than recorded, and
(c) cultural claims the catalogue cannot yet support.

Nothing in this document authorises implementation. Phase B0.8.9 and its approval gate
remain untouched and independent.
