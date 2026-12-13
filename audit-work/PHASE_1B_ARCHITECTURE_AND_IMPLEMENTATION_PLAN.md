# RUCHI — Phase 1B: Food Data Foundation Architecture & Implementation Plan

**Audit mode:** read-only planning only. No implementation, no migrations, no config changes, no deployment, no Git operations.
**Repository:** `/Users/madhu/Documents/ruchi`
**Branch:** `main`
**HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1`
**Baseline snapshot for this turn:** 67 tracked modifications; 116 untracked entries.

---

## 1. Executive summary

Phase 1A acceptance has passed. This means RUCHI’s cooking flow, handoff, completion semantics, optional-ingredient selection, and partial-estimate visibility are now behaving as intended in the browser.

Phase 1B is about the food and nutrition data *foundation*, not about adding new user-facing features.

The current repository has a working, internally consistent, but *not independently sourced* nutrition system:

- Ingredients, recipes, units, and nutrition are manually authored.
- Count-based foods often lack a verified piece mass, so they either fall to a 1 gram assumption in the current engine behavior or are unresolved/pending in Phase 1A.
- Serving scaling is inconsistent between display and calculation unless the recent fix/review was already applied; the project must pick and enforce one policy.
- Optional ingredients are handled via a selection input in newer code paths, but the data model still does not cleanly distinguish “assumed included” from “confirmed included”.
- Cost and savings comparisons mix per-serving and whole-recipe bases unless the recent remediation corrected that.
- Nutrition snapshots are engine-derived and not versioned against an external source file.

The recommended Phase 1B sequence is:

1. **1B.0** — food-data policy and canonical model approval
2. **1B.1** — canonical food identity, aliases, preparation state
3. **1B.2** — explicit unit, gram, density, and portion conversions
4. **1B.3** — nutrition facts with provenance, completeness, and versioning
5. **1B.4** — unified nutrition/cost engine plus recipe handoff and completion semantics
6. **1B.5** — validation tests and regression coverage, including the Cheese Maggi completion-vs-per-serving semantics
7. **1B.6** — existing catalog migration and data-quality review

Do not start any subphase yet. This document is the planning artifact.

---

## 2. Current baseline and safety assurance

### 2.1 Baseline used for analysis

- Branch: `main`
- HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`

### 2.2 Worktree state used for analysis

Before reading source for this plan, the following was observed:

- Tracked modifications: 67
- Untracked entries: 116

No Git destructive operation was run during this planning turn.

### 2.3 Safety boundary

This plan is created in response to a strict read-only task.

- No source files were edited.
- No tests were edited.
- No config was edited.
- No migrations or database schemas were edited.
- No dependencies were installed.
- No servers were started.
- No environment variables or credentials were changed.
- No infrastructure was modified.

Only one new file is created: `audit-work/PHASE_1B_ARCHITECTURE_AND_IMPLEMENTATION_PLAN.md`.

---

## 3. Existing architecture and data-model inventory

### 3.1 What RUCHI currently has

Based on the files read this turn and the prior audit documents, RUCHI currently has:

- A curated recipe dataset split across multiple recipe files under `src/lib/data/`.
- A thin ingredient catalog with some aliases and regional names.
- A small fixed unit vocabulary.
- A nutrition engine that converts recipe ingredients into per-serving nutrition and cost.
- A recipe detail screen that shows servings, optional toggles, missing ingredients, and a delivery-math comparison.
- A cooking mode that hands off servings and optional selection and eventually logs completion.
- A persistence layer with owner partitioning and Supabase cloud mirroring for profile/history/notifications.

### 3.2 What it does not have yet

- Independent nutrition provenance, source IDs, or versions.
- Reliable count-to-gram conversion for all count-based foods.
- A global serving-scaling policy enforced in one place for display, nutrition, and cost.
- A clearly separated “optional included vs skipped” data pipeline used everywhere.
- Micronutrients beyond the current small set.
- Preparation state, edible portion, cooked yield, and density where needed.
- Any of the future features (plans, inventory ledger, barcode, recommendations) as implemented capability.

---

## 4. Source files relevant to this plan

The following are the real files that matter most for the food-data foundation, with the role each plays.

### 4.1 Data model files

- `src/lib/data/ingredients.ts` — ingredient catalog with names, aliases, categories, units, piece-mass fallback fields, nutrition per 100 g/ml, cost, and comments about IFCT-style rounded values.
- `src/lib/data/schemas.ts` — shape/validation guidance for ingredients and nutrition.
- `src/lib/data/recipes.ts` and the recipe files under `src/lib/data/` — recipe definitions, ingredient references, optional flags, steps, nutrition snapshots, substitutions, delivery comparisons.

### 4.2 Engine files

- `src/lib/engine/units.ts` — gram conversion and serving factor logic.
- `src/lib/engine/nutrition.ts` — nutrition and cost calculation.

### 4.3 UI and handoff files

- `src/components/screens/MealDetailScreen.tsx` — detail screen for servings, optionals, missing ingredients, nutrition band, delivery math, start-to-cook handoff.
- `src/components/screens/CookingMode.tsx` — cooking session, servings start, step instructions, timers, completion logging.

### 4.4 Types

- `src/lib/types/index.ts` — core shared types used by data, engine, and UI.

### 4.5 Persistence

- `src/lib/store/index.ts` — store shape and persistence/owner-partition handling.
- `src/lib/store/screens.ts` — client-side screen routing.
- Persistence envelope and owner-key files under `src/lib/store/persistence/`.

### 4.6 Auth/cloud boundary

- `src/middleware.ts`, `src/lib/auth/*`, and Supabase-related data files — identity, cloud sync, and profile/history side of the system.

These are relevant because future nutrition history, targets, or inventory cannot be built without understanding the same auth/ownership boundaries.

---

## 5. Current data model inventory

### 5.1 Ingredient catalog

Current practical shape seen in the project:

- Canonical ingredient identifier.
- Display name.
- Some aliases, including limited regional/native-script names.
- Category classification.
- Unit such as count, g, ml, tbsp, tsp, cup, clove, packet.
- Nutrition fields per 100 g/ml.
- Cost per 100 g/ml as a typical metro India reference.
- A helper for piece-mass or average-piece-mass where relevant.

### 5.2 Recipe model

Current practical shape seen in the project:

- Recipe identity and descriptive fields.
- A list of ingredient references with quantity, unit, optional flag, and scalability.
- Baseline serving count.
- A nutrition snapshot per serving.
- Steps, substitutions, equipment, tips.
- A delivery comparison cost used for the “savings” messaging.

### 5.3 Calculation pipeline in the current code

The practical flow today is:

1. Ingredient catalog supplies per-100 g/ml nutrition and cost and an optional piece mass.
2. `units.ts` resolves an ingredient line into grams depending on unit and piece mass.
3. `nutrition.ts` converts grams to nutrient contributions, sums them, divides by servings, and also calculates cost.
4. The detail screen and cooking mode display or log the result.

Important current properties:

- Nutrition values originate from ingredient per-100 g/ml values, combined by the engine.
- Gram conversion happens in the unit layer.
- Unresolved or missing piece masses have historically been a weak point.
- Display, nutrition, and cost are all computed by related but not necessarily perfectly synchronized logic unless explicitly unified.

---

## 6. Current defects and limitations

This plan must preserve previously recorded findings. The most important are repeated below because they shape the architecture.

### 6.1 Critical data-quality issues

1. **Count-based foods without verified piece mass are unreliable.**  
   Bread, cheese, and some vegetable/condiment count lines do not always carry a usable piece mass. Depending on exact current code path, this either silently undercounts or is marked unresolved. This affects a large portion of the catalog.

2. **Serving scaling is not obviously consistent everywhere.**  
   Display and calculation can diverge for non-scalable ingredients unless a single serving factor is enforced.

3. **Nutrition snapshots are engine-derived, not independently sourced.**  
   This makes the numbers internally consistent but does not make them externally verified.

4. **Optional ingredient behavior must be explicit end to end.**  
   Optional items should not silently affect all calculations unless the user has confirmed them for the cook, and the UI should reflect that distinction.

5. **Cost/savings comparison basis must be consistent.**  
   Per-serving vs whole-recipe comparisons must share the same basis, or the savings message becomes misleading.

### 6.2 Other limitations relevant to Phase 1B

- Limited nutrient fields today.
- No explicit preparation state or cooked yield model.
- Limited regional/native-language coverage.
- Ingredient catalog is small relative to the recipe breadth.
- No versioned source line per nutrition value.
- No validation that catches nonsensical conversions.

---

## 7. Target canonical food-data model

The goal is to evolve RUCHI from “manual catalog plus engine” into “traceable food-data foundation.”

### 7.1 A. Food identity

A canonical food should have:

- Stable canonical ID.
- Canonical display name.
- Food category.
- Aliases, including regional/transliterated names.
- Language and script metadata where known.
- Generic-food vs brand-food distinction.
- An identity/status field such as `active`, `deprecated`, or `merge_candidate`.
- A version or effective date when nutrition changes.

The point is to avoid duplicate foods just because they have multiple spellings or regional names.

### 7.2 B. Food preparation state

Preparation state should be modeled separately from identity:

- Examples: raw, boiled, steamed, fried, roasted, pressure-cooked, dried, fermented, ready-to-eat.
- Raw and cooked forms should not be assumed to share identical nutrition per 100 g.
- Each preparation variant can be linked to the canonical food but should carry its own yield/water-change notes where known.
- Recipe ingredients can then declare both the food and the intended preparation state.

### 7.3 C. Edible portion and measurement

The model should support:

- Grams and kilograms.
- Millilitres and litres.
- Pieces, slices, cups, tablespoons, teaspoons, cloves, packets.
- Small/medium/large size variants where used.
- An edible-portion concept for inedible waste.
- Density-dependent volume-to-weight conversion only where evidence exists.

Rules:

- No silent assumption that 1 piece = 1 g.
- No silent assumption that 1 ml = 1 g for all foods.
- No silent assumption that all slices or cups are equal.
- Unknown or unverified conversions must remain unresolved or require confirmation.
- Volume-to-weight conversions should be explicit and tied to the food whenever possible.

### 7.4 D. Nutrition facts

A nutrition record should include:

- The canonical food it belongs to.
- The preparation state it applies to.
- The basis, normally per 100 g edible portion.
- Energy, protein, carbohydrates, fat, saturated fat, fiber, total sugars, sodium, and other micronutrients as future extensions.
- Source name.
- Source reference/identifier where available.
- Publication/version where available.
- Verification or confidence status.
- Record version or effective date.

It should distinguish:

- Verified source-backed values.
- Calculated values.
- Estimated values.
- Unknown/unavailable values.

Do not invent missing nutrition values. If a value is unknown, say so.

### 7.5 E. Recipe ingredient composition

Recipes should reference:

- Canonical food ID.
- Amount.
- Unit.
- Preparation state.
- Edible portion consideration.
- Optional/required status.
- Whether the user has selected inclusion for this cook.
- Conversion status: resolved or unresolved for the current portion.

This should connect directly to current serving and optional-ingredient behavior, but with cleaner semantics.

### 7.6 F. Recipe nutrition calculation

Phase 1B should define one authoritative calculation pipeline.

Requirements:

- One nutrition/cost engine.
- Consistent serving scaling used by display, detail, cooking, and completion.
- Consistent optional-ingredient handling.
- Explicit unresolved-data behavior, not silent estimation.
- Reproducible results for a given dataset version.

---

## 8. Entity relationships

The following is a planning-level conceptual model, not a schema commitment.

```mermaid
erDiagram
    FOOD ||--o{ FOOD_ALIAS : "names"
    FOOD ||--o{ FOOD_PREPARATION : "preparation states"
    FOOD ||--o{ FOOD_NUTRIENT : "nutrition records"
    FOOD ||--o{ UNIT_CONVERSION : "food-specific conversions"
    FOOD ||--o{ PORTION : "household portions"

    FOOD_ALIAS {
        string alias_id
        string food_id
        string alias
        string language
        string script
        string region
        string alias_type
    }

    FOOD {
        string food_id
        string canonical_name
        string food_group
        string default_preparation_state
        decimal edible_portion_percent
        decimal density_g_per_ml
        decimal piece_mass_g
        string source_id
        string confidence
        string status
        string version
    }

    FOOD_PREPARATION {
        string preparation_id
        string food_id
        string state
        decimal yield_factor
        decimal water_change_percent
        string source_id
    }

    FOOD_NUTRIENT {
        string food_id
        string preparation_id
        string nutrient_id
        decimal amount_per_100g_edible
        string unit
        string basis
        string source_id
        string confidence
        string completeness
    }

    UNIT_CONVERSION {
        string conversion_id
        string food_id
        string from_unit
        decimal to_grams
        boolean density_assumption
        boolean edible_portion_applied
        string source
    }

    PORTION {
        string portion_id
        string food_id
        string label
        decimal grams
        string household_unit
        string source
    }

    RECIPE ||--o{ RECIPE_INGREDIENT : "uses"
    RECIPE ||--o{ RECIPE_NUTRIENT : "nutrition snapshot"
    RECIPE ||--o{ RECIPE_SUBSTITUTION : "substitutions"
    RECIPE ||--o{ RECIPE_STEP : "steps"

    RECIPE {
        string recipe_id
        string name
        string cuisine
        string diet
        string[] meal_slots
        string[] equipment
        int baseline_servings
        int time_min
        string difficulty
        string source_id
        string version
    }

    RECIPE_INGREDIENT {
        string recipe_id
        string food_id
        string preparation_id
        decimal amount
        string unit
        boolean optional
        boolean scalable
        int sort_order
    }

    RECIPE_NUTRIENT {
        string recipe_id
        int serving_basis
        string nutrient_id
        decimal amount
        string source
        string confidence
        string completeness
    }

    RECIPE_SUBSTITUTION {
        string missing_food_id
        string use_food_id
        decimal amount
        string unit
        string allergen_notes
        string source
    }

    RECIPE_STEP {
        string recipe_id
        string step_id
        int step_index
        string title
        string text
        string heat
        int duration_min
        string look_for
        string safety
        boolean consumption_relevant
    }
```

Notes on relationships:

- `FOOD` is the canonical center.
- `FOOD_ALIAS` handles regional names without duplicating the food.
- `FOOD_PREPARATION` separates raw/cooked/processed nutrition.
- `FOOD_NUTRIENT` is preparation-aware and source-aware.
- `UNIT_CONVERSION` and `PORTION` make gram conversions explicit.
- `RECIPE_INGREDIENT` references both food and preparation when relevant.

---

## 9. Nutrition calculation flow

The target flow should be deterministic and traceable.

```mermaid
flowchart TD
    A[Recipe selected + servings chosen] --> B[Build recipe ingredient list]
    B --> C{optional included?}
    C -->|yes| D[include selected optional lines]
    C -->|no| E[exclude unconfirmed optional lines]
    D --> F[resolve each line to grams]
    E --> F
    F --> G{resolved?}
    G -->|yes| H[convert using explicit unit/piece/density]
    G -->|no| I[mark unresolved; do not fabricate grams]
    H --> J[lookup nutrient per 100 g for food + preparation]
    I --> K[exclude from total or show partial estimate]
    J --> L[sum contributions]
    L --> M[divide by servings]
    M --> N[produce per-serving + batch totals + provenance summary]
    K --> N
```

Important properties of this flow:

- Optional inclusion is explicit.
- Unresolved lines do not silently become grams.
- The same conversion and scaling rules apply to detail, cooking, and completion.
- The result should be reproducible for a given dataset version.

---

## 10. Source strategy and licensing considerations

### 10.1 Desired priorities

A sensible India-first priority order is:

1. Authoritative Indian food composition references where available and lawfully usable.
2. Other reputable public nutrient databases where appropriate.
3. Explicitly calculated values derived from a documented method.
4. Explicitly marked estimates for foods with insufficient data.
5. Unavailable values marked as unknown.

### 10.2 Indian Food Composition Tables

Potentially relevant:

- Indian Food Composition Tables are a common reference for Indian foods.
- They are a plausible primary source for Indian ingredient nutrition, preparation, and regional foods.
- Before importing anything, the project must confirm the exact edition, coverage, permitted use, attribution requirements, and whether any derived values can be stored in RUCHI.

### 10.3 USDA FoodData Central

Potentially relevant:

- Broad coverage and widely used.
- Useful for generic foods, some Indian foods, and cross-checking.
- It is not India-specific, so values may not match local varieties, preparation, or market forms.

### 10.4 General licensing cautions

- Source facts are not the same as source permission.
- Even if a DB is public, bulk use may have attribution, citation, or redistribution conditions.
- Do not claim licensing permission unless the project has evidence for the chosen edition and intended use.
- Do not auto-scrape or auto-import without confirming law, attribution, and technical appropriateness.

### 10.5 Conflicting records

When two sources disagree:

- Keep both records traceable.
- Prefer the source with stronger coverage for the specific food and preparation.
- Keep the original value visible, not silently overwritten.
- Mark which source is currently selected and why.

---

## 11. Data validation and quality controls

Phase 1B should add validation rules for:

- Duplicate food identities and alias collisions.
- Negative or absurd quantities.
- Impossible gram conversions.
- Missing preparation state where required.
- Incorrect serving scaling.
- Nutrition totals outside reasonable ranges.
- Missing source attribution for non-trivial values.
- Stale or conflicting nutrition records.
- Invalid optional ingredient references.
- Unknown unit conversions used without a traceable assumption.

### 11.1 Proposed automated test matrix

At minimum, tests should cover:

- Count foods with and without piece mass.
- Serving scaling 1/2/3/4 for display, nutrition, and cost using one shared policy.
- Optional included vs excluded totals.
- Unresolved lines producing partial-estimate behavior and no fabricated grams.
- Cost and savings basis consistency.
- Recipe handoff preserving servings and optional selections.
- Completion semantics: what is logged, per-serving vs batch, and what is displayed.
- Regression fixtures for Cheese Maggi, Masala Omelette, Paneer Curry, Dal Rice, and Masala Egg Sandwich.

---

## 12. The Cheese Maggi completion semantics issue

This is the specific issue the user asked Phase 1B planning to resolve analytically.

### 12.1 What was observed

In recent browser evidence, Cheese Maggi completion showed the same **per-serving** figures for both 1-serving and 2-serving cooks:

- 1 serving completion: 17 g protein · 641 kcal.
- 2 serving completion: 17 g protein · 641 kcal.

Meanwhile, cooking step text changed with servings:

- 1 serving step text: 200 ml water.
- 2 serving step text: 400 ml water.

### 12.2 Interpretation

This does not require assuming a defect until the actual intended contract is defined.

Two plausible contracts exist:

1. **Completion shows per-serving nutrition**, and the batch size is a separate fact.  
   In that case, the same per-serving number for 1 and 2 servings can be intentional, and the real question is whether the logged whole-batch totals and the displayed batch totals are also correct and consistent.

2. **Completion should show both per-serving and batch totals**, and the user should not have to guess whether the headline is “per serving” or “total batch.”  
   In that case, the current UI is ambiguous even if not mathematically wrong.

### 12.3 Recommended regression rule

Phase 1B should require a regression test that asserts, for the same recipe and optional configuration:

- The cooking step text scales with servings.
- The completion screen’s headline is explicitly labeled as per-serving or batch.
- If a batch total is shown, it equals per-serving value times servings.
- If a savings/cost line is shown, it uses the same basis for both cooking and completion.
- The logged meal record matches what the user saw.

This makes the expected behavior explicit rather than assuming the previous behavior was wrong.

---

## 13. Backward compatibility and migration strategy

The safe transition should keep RUCHI working throughout.

### 13.1 What can remain

- Existing recipe IDs.
- Existing ingredient IDs as the starting point for canonical foods.
- Existing UI flow and screen structure.
- Existing persistence and ownership boundaries.

### 13.2 What should be extended

- Ingredient identity to support aliases, preparation, provenance, and confidence.
- Unit conversion to be explicit and food-specific where needed.
- Nutrition records to include source, basis, completeness, and version.
- Recipe ingredient composition to carry preparation and conversion status.

### 13.3 What may eventually need replacement

- Legacy count-to-gram “unknown becomes grams” behavior.
- Mixed serving-scaling rules.
- Engine-derived-only snapshots without provenance.

### 13.4 Stability rules

- Keep existing recipe IDs stable.
- Do not break existing recipes; expand fields rather than deleting meaning.
- Recompute nutrition snapshots only through the single approved engine.
- Preserve historical completion records with their original meaning and timestamp, even if the food dataset later improves.
- Introduce dataset versioning so a recipe’s nutrition can be understood against a specific catalog version.

### 13.5 Rollback

- Rollback is easier if the new food model is additive and the engine remains deterministic.
- If a new field is added, old code paths must either ignore it safely or be updated together.
- Dataset changes should be versioned so a regression can be reverted without editing every recipe file manually.

---

## 14. Phased implementation roadmap

### 14.0 1B.0 — Food-data policy and canonical model approval

- Objective: agree on canonical food identity, units, preparation, nutrition fields, provenance, and version policy before writing data.
- Expected changes: a written canonical-data policy and approved type definitions.
- Likely files: `src/lib/types/index.ts`, `src/lib/data/schemas.ts`, a new or extended food/catalog design document.
- Dependencies: none internal; depends on user approval of this plan.
- Risks: scope creep into features; premature migration.
- Acceptance criteria: policy document reviewed and approved; the model is documented and testable conceptually.
- Out of scope: any actual import, migration, UI feature, or persistence change.

---

### 14.1 1B.1 — Canonical ingredient identity and alias model

- Objective: stabilize ingredient identity, aliases, regional names, generic vs brand distinction, and status.
- Expected changes: canonical food/ingredient model and alias structure; initial mapping of current ingredient IDs into the new shape.
- Likely files: ingredient catalog and types; possibly a new food identity module.
- Dependencies: 1B.0.
- Risks: aliasing collisions, regional name ambiguity.
- Acceptance criteria: no duplicate canonical foods created from name variants; aliases are traceable to one canonical food; existing IDs remain stable.
- Required tests: alias collisions, duplicate identity detection, lookup by alias.
- Rollback: keep existing ingredient records untouched until mapping is verified.
- Out of scope: unit conversions, nutrition values, migration of recipes.

---

### 14.2 1B.2 — Unit conversion and edible-portion foundation

- Objective: make gram, volume, and count conversions explicit, food-aware, and reject silent fallbacks where unsafe.
- Expected changes: conversion service with source/traceability; piece/portion masses where justified; edible portion and density support.
- Likely files: `src/lib/engine/units.ts`, related types, catalog piece/portion extensions.
- Dependencies: 1B.0 and likely 1B.1.
- Risks: changing conversion behavior too broadly too fast; inventing masses without evidence.
- Acceptance criteria: every supported count/volume conversion is explicit; unresolved conversions remain unresolved; conversion logic is shared across display/nutrition/cost.
- Required tests: conversion correctness, unresolved-line behavior, serving factor consistency, and regression for affected recipes.
- Rollback: old conversion function preserved or wrapped until new one is verified.
- Out of scope: full nutrition provenance, recommendation changes, inventory.

---

### 14.3 1B.3 — Nutrition facts, provenance, and versioning

- Objective: add source, basis, confidence, completeness, and version to nutrition records.
- Expected changes: nutrition record model and provenance fields; independent reference data where appropriate; dataset versioning concept.
- Likely files: `src/lib/types/index.ts`, nutrition engine, recipes data, possibly new nutrition fixture/validation files.
- Dependencies: 1B.2.
- Risks: overcommitting to a source before licensing is confirmed; rewriting snapshots without review.
- Acceptance criteria: each nutrition value has a source/basis/confidence; missing values are marked unknown; snapshots are tied to a dataset version.
- Required tests: provenance presence, unknown-value handling, independent fixture validation for a stratified sample, snapshot recomputation review.
- Rollback: old snapshot values retained alongside new provenance until review is complete.
- Out of scope: full IFCT/USDA import without approval.

---

### 14.4 1B.4 — Unified nutrition calculation and recipe integration

- Objective: one engine used by detail, cooking, completion, and cost; correct optional and serving semantics everywhere.
- Expected changes: unify serving factor and optional inclusion; ensure cooking handoff and completion use the same model as the detail screen; label completion values clearly.
- Likely files: `src/lib/engine/nutrition.ts`, `src/lib/engine/units.ts`, `MealDetailScreen.tsx`, `CookingMode.tsx`, store/state passing for servings/optional selection.
- Dependencies: 1B.2 and 1B.3.
- Risks: behavioral changes visible to users; regression in completion payload shape.
- Acceptance criteria: detail, cooking, and completion derive from the same computation; batch totals equal per-serving times servings; optional selections produce correct base/with-optional values; cost/savings basis is consistent.
- Required tests: serving scaling table, optional inclusion/exclusion, completion-vs-display consistency, cost basis equivalence, regression for the Cheese Maggi completion semantics.
- Rollback: keep prior handoff/completion outputs in tests until new behavior is accepted.
- Out of scope: new UI features beyond consistency fixes needed for correctness.

---

### 14.5 1B.5 — Validation and regression coverage

- Objective: make data integrity checkable and prevent future regressions.
- Expected changes: validation rules, dataset tests, regression fixtures, and failure tests for unsafe assumptions.
- Likely files: test files under `src/lib/engine/__tests__` and/or `src/lib/data/__tests__`, validation helpers.
- Dependencies: 1B.3 and 1B.4.
- Risks: over-testing internal implementation rather than visible contracts.
- Acceptance criteria: missing piece mass cannot silently become grams; unresolved lines cannot be fabricated; serving scaling is monotonic and consistent; optional and cost contracts are asserted.
- Required tests: the specific regression for the Cheese Maggi completion semantics, plus serving/optional/cost scenarios.
- Rollback: tests can be relaxed only through an explicit decision, not by silencing them.
- Out of scope: UI polish or new features.

---

### 14.6 1B.6 — Existing catalog migration and data-quality review

- Objective: migrate existing ingredient and recipe records into the new model safely and document quality issues.
- Expected changes: mapping of current catalog into canonical foods, reconciliation of aliases and piece masses, review of outliers, and a data-quality report.
- Likely files: ingredient catalog, recipe files, validation report, migration notes.
- Dependencies: 1B.1 through 1B.5.
- Risks: data-entry errors, incomplete coverage, editorial choices masquerading as facts.
- Acceptance criteria: existing recipe IDs preserved; mappings reviewed; unresolved items documented; quality issues cataloged with owners and next steps.
- Required tests: pre/post migration consistency checks, alias and ID stability tests, sampling review evidence.
- Rollback: migration should be reversible or versioned.
- Out of scope: bulk import from external DBs without source/licensing approval.

---

## 15. Risks and unresolved decisions

### 15.1 Top risks

- **Nutrition truthfulness vs internal consistency.** Internal consistency is already largely present; Phase 1B must raise truthfulness and provenance, not just consistency.
- **Piece-mass assumptions.** The biggest correctness risk is continuing to guess masses for count-based foods.
- **Serving-scaling ambiguity.** Display and calculation must not diverge again.
- **Completion semantics ambiguity.** The Cheese Maggi behavior is a symptom of an under-specified completion contract, not only a UI glitch.
- **Source licensing.** India-first sourcing is sensible, but importing data without license clarity is not acceptable.
- **Scope creep.** Phase 1B can easily drift into plans, inventory, and recommendations.

### 15.2 Unresolved decisions requiring approval

1. Whether completion should display per-serving only, batch only, or both, and how that is labeled.
2. Whether serving scaling should be strictly linear for all ingredients or keep a documented non-scalable restriction, and exactly what “non-scalable” means.
3. Which canonical nutrient set to support first.
4. Which source strategy to approve first and under what licensing evidence.
5. Whether to keep the current ingredient IDs with extensions or introduce a separate canonical food layer immediately.
6. Whether dataset changes should be versioned and reviewed before being shipped.

---

## 16. Future compatibility

This architecture should later support:

- Personal nutrition goals.
- Fat-loss, muscle-gain, and maintenance plans.
- Allergy and dietary restriction hard filters.
- Personalized meal recommendations.
- Kitchen inventory with purchase, quantity, expiry, and usage ledgers.
- Barcode-based food identification.
- Cooking assistant behavior.
- India-first regional meal recommendations.

These are future compatibility requirements only. They are not authorization to build them now.

---

## 17. Recommended first implementation subphase

Recommended first subphase: **1B.1 plus the core of 1B.2 together**, but only after 1B.0 policy approval.

Reasoning:

- The most dangerous current weakness is not the UI; it is the reliability and traceability of food identity and gram conversion.
- Aliases and canonical identity affect search, matching, and future inventory/recommendation.
- Piece mass, explicit conversions, and edible portion affect the largest correctness risk: count-based foods and serving scaling.
- Nutrition provenance is important, but it should follow a stable identity and conversion foundation.

So the practical first move is:

1. Approve a canonical food/identity and alias model.
2. Approve a conversion policy that forbids silent 1 g fallbacks for count foods lacking evidence.
3. Then expand ingredient identity and piece/portion/conversion data in a controlled, tested way.

Nutrition provenance and snapshot versioning can follow once identity and conversion are stable.

---

## 18. Explicit approval gates

Phase 1B should not proceed past each gate without approval.

- **Gate 0:** Approve the Phase 1B food-data policy and canonical model described here.
- **Gate 1:** Approve the core food-identity and unit-conversion direction before any catalog changes.
- **Gate 2:** Approve the nutrition provenance model and which sources are in scope.
- **Gate 3:** Approve the unified calculation and completion semantics before recipe integration.
- **Gate 4:** Approve the validation and regression strategy before migration.
- **Gate 5:** Approve the migration and data-quality review plan before any catalog rewrite.

---

## 19. Final verification

After creating this report:

- Only one new file was created: `audit-work/PHASE_1B_ARCHITECTURE_AND_IMPLEMENTATION_PLAN.md`.
- No existing source, test, config, database, or environment file was changed.
- Branch and HEAD were unchanged during this turn.
- The tracked-modification and untracked-entry counts were used only as a baseline reference and were not acted on destructively.
- No existing user work was removed or overwritten.

Final baseline recheck for this turn:

- Branch: `main`
- HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`
- Tracked modifications: 67
- Untracked entries: 116

---

## 20. Final response summary

**Architecture report path:** `audit-work/PHASE_1B_ARCHITECTURE_AND_IMPLEMENTATION_PLAN.md`

**Current data-model summary:**
RUCHI currently has a manually authored ingredient catalog, recipe dataset, unit/nutrition engine, detail handoff, and cooking completion flow. It is internally consistent but not independently sourced, and it still has the classic food-data weaknesses: unreliable count-to-gram conversion, serving-scaling consistency risk, optional-ingredient clarity, cost-basis consistency, and snapshot provenance.

**Most important architectural risks:**
1. Count-based foods without evidence for piece mass.
2. Any drift between display, nutrition, and cost serving logic.
3. Unclear completion semantics for per-serving vs batch.
4. Premature or unverified external data imports.
5. Scope creep into plans/inventory/recommendations before the food foundation is sound.

**Proposed Phase 1B subphase sequence:**
1B.0 policy/model approval → 1B.1 canonical identity and aliases → 1B.2 unit conversion and edible portion → 1B.3 nutrition provenance and versioning → 1B.4 unified engine and recipe integration → 1B.5 validation and regression → 1B.6 catalog migration and data-quality review.

**Recommended first implementation subphase:**
1B.0 approval first, then 1B.1 together with the core of 1B.2, because food identity and explicit gram conversion are the highest-value, highest-risk foundation pieces.

**Important unresolved decisions requiring your approval:**
- Completion display semantics and labeling.
- Serving-scaling policy and the meaning of non-scalable ingredients.
- Initial canonical nutrient set.
- Approved source strategy and licensing basis.
- Whether to extend existing ingredient IDs or introduce a separate canonical food layer immediately.
- Whether dataset changes should be versioned and reviewed before release.

**Git/worktree safety verification:**
Read-only planning only. No modifications, installs, deployments, or Git operations were performed. Only the new Phase 1B architecture report was created. Branch, HEAD, and baseline counts were rechecked and matched the expected state.

**Stop:** implementation of Phase 1B has not started and is not authorized by this task. Waiting for your review and explicit approval.
