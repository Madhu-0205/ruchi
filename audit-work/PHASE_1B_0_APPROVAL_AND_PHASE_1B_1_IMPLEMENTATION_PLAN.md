# RUCHI — Phase 1B.0 Approval and Phase 1B.1 Implementation Plan

**Mode:** planning only. No source edits, no tests, no config, no migrations, no deployments, no Git operations.
**Repository:** `/Users/madhu/Documents/ruchi`
**Branch:** `main`
**HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1`

**Baseline this turn:**
- Tracked modifications: 67
- Untracked entries: 117

**Only new artifact in this step:** `audit-work/PHASE_1B_0_APPROVAL_AND_PHASE_1B_1_IMPLEMENTATION_PLAN.md`

---

## 1. What I inspected before planning

### 1.1 Documents reviewed
- `audit-work/PHASE_1B_ARCHITECTURE_AND_IMPLEMENTATION_PLAN.md`
- `audit-work/PHASE_1A_3_2_FINAL_ACCEPTANCE_REPORT.md`
- `audit-work/PHASE_0_PRODUCT_ARCHITECTURE_AUDIT.md`
- `audit-work/PHASE_1A_IMPLEMENTATION_REPORT.md`
- `audit-work/PHASE_1A_1_BROWSER_ACCEPTANCE_REPORT.md`
- `audit-work/PHASE_1A_2_IMPLEMENTATION_REPORT.md`
- `audit-work/PHASE_1A_3_1_COOKING_MODE_REMEDIATION_REPORT.md`

### 1.2 Source files inspected this turn
- `src/lib/data/ingredients.ts`
- `src/lib/data/schemas.ts`
- `src/lib/data/recipes.ts`
- `src/lib/engine/units.ts`
- `src/lib/engine/nutrition.ts`
- `src/lib/types/index.ts`

I did not assume the Phase 1B plan or prior audits. Where they disagreed with the source, I used the source.

---

## 2. Phase 1B.0 decisions

Phase 1B.0 is the approval gate. These decisions should be recorded before any catalog or identity code is written.

### 2.1 Canonical food identity strategy
- Continue using the existing ingredient ID space as the starting canonical identity for curated foods.
- Introduce a thin canonical-food/alias layer on top of that space only where it adds value, rather than inventing a separate food universe immediately.
- Keep existing ingredient IDs stable. Do not renumber or retire them as part of Phase 1B.1.
- Treat alias resolution as a lookup concern, not a global rename of catalog files.

### 2.2 Existing ID compatibility
- Existing ingredient IDs remain the primary internal key for now.
- Alias resolution may add secondary keys, but must not change recipe ingredient references during Phase 1B.1.
- Phase 1B.6 is where catalog quality review and any mapping cleanup can be revisited with approval.

### 2.3 Unit conversion rules
- No silent fallback to 1 gram for an unknown count-based food.
- Count-based foods require piece mass or explicit user-entered grams.
- Volume-to-weight conversions are explicit and labeled as catalog assumptions unless a food-specific source exists.
- Conversion behavior must be shared by display, nutrition, and cost.

### 2.4 Preparation states
- Prepare a preparation-state concept, but do not force every ingredient to declare multiple preparation variants in Phase 1B.1.
- Phase 1B.1 should define the shape and allow `raw/default` as the safe baseline.

### 2.5 Nutrition basis
- Keep per-100 g/ml as the core reference basis.
- Add explicit basis and completeness metadata where values are known.
- Mark unknown or unverified values as unknown rather than inventing numbers.

### 2.6 Nutrition provenance
- Phase 1B.1 should define provenance fields and source/confidence shape.
- Phase 1B.1 does not bulk-import source data.
- Existing values may continue as calculated/estimated until reviewed later.

### 2.7 Per-serving versus batch semantics
- Define the intended completion contract before changing any UI or logging.
- Recommended position for approval:
  - Completion should show **both** per-serving and whole-batch totals.
  - The headline must be explicitly labeled as per-serving or batch.
  - If batch is shown, batch = per-serving × servings, with servings coming from the actual cooking session.
  - Logged meal totals should match what the user saw, including servings.

This is a decision, not an implementation task. It should be approved in 1B.0.

---

## 3. Proposed canonical food model

This is the Phase 1B.1 shape. It is additive to current code, not a rewrite.

### 3.1 Canonical food record
- `foodId` — stable canonical ID
- `canonicalName` — primary display name
- `category` — food group
- `generic` — true for generic foods, false for brand-specific where applicable
- `defaultPreparationState` — default raw/cooked/processed assumption
- `status` — active / deprecated / merge_candidate
- `sourceId` — optional source reference
- `sourceConfidence` — verified / estimated / unknown
- `version` — record version or effective date
- `ediblePortionPercent` — optional edible-portion guidance
- `pieceMass` — optional explicit piece/portion mass with provenance
- `pieceMassFallbackG` — optional legacy average piece mass
- `aliases` — list of names/transliterations/regional terms
- `aliasMetadata` — language, script, region, alias type where known

### 3.2 Alias resolution
- Aliases may include:
  - common English names
  - Indian regional names
  - Telugu aliases where available
  - transliterations
- Resolution returns one canonical food only when evidence supports it.
- Ambiguous matches should not silently collapse two distinct foods.

### 3.3 Relationship to existing data
- Current `Ingredient.id` remains the primary internal identifier for curated foods.
- A canonical-food module can wrap or map to `Ingredient` without deleting it.
- Recipe ingredient references continue to use existing IDs during Phase 1B.1.

---

## 4. Measurement and nutrition policies

### 4.1 Measurement policy
- Grams and kilograms are canonical mass units.
- Millilitres and litres remain volume units; they are not assumed equal to grams except where explicitly documented.
- Pieces, slices, cups, tablespoons, teaspoons, cloves, and packets are household/scripture units with explicit conversion rules.
- Small/medium/large size variants are supported only when a size-to-mass mapping exists.
- Unresolved conversions stay unresolved.

### 4.2 Nutrition policy
- One authoritative calculation engine.
- All visible values should come from the same computation path.
- Verified, calculated, estimated, and unavailable values must be distinguishable.
- Never present an estimate as verified.
- Completion must explicitly state whether the headline is per-serving or batch.

---

## 5. Real-time engagement architecture

This is separate from food-data migration. Do not combine them in Phase 1B.1.

### 5.1 Engagement loop
- `USER ACTION → IMMEDIATE FEEDBACK → CONTEXTUAL RESPONSE → USER CONTROL`
- Every cooking and nutrition action should give lightweight, accessible feedback.
- Feedback should not depend on fake data or fake live updates.

### 5.2 Cooking companion
- Keep current navigation fixes intact.
- Guarantee that step counter and instruction content always remain synchronized.
- Treat step text scaling, timers, pause/resume/reset, and cook-again as core reliability features, not enhancements.
- Keep ingredient quantities visible and serving-aware where practical.

### 5.3 Context-aware recommendations
- Use real context: confirmed ingredients, quantities where available, diet, allergies, meal type, time, preferences.
- Allergies and strict dietary restrictions are hard filters.
- Ranking should be transparent and explainable.
- If the recommendation service is unavailable or stubbed, the UI must say so honestly.

### 5.4 Interactive nutrition
- Show per-serving and batch.
- Show ingredient-level contribution where useful.
- Show confidence and missing-data explanations.
- Avoid fake precision.

### 5.5 Notifications and personalization
- Notifications are opt-in and contextual.
- Do not introduce streak pressure or manufactured urgency.
- Personalization should be user-controlled and explicit.
- Do not silently change preferences.

### 5.6 Dependencies
Real-time engagement depends on reliable food data. In particular:
- Alias resolution affects search and discovery.
- Piece mass and gram conversion affect quantities shown during cooking.
- Completion semantics affect logged meal totals and any future nutrition history.

So engagement work should start after the food foundation decisions are approved.

---

## 6. Phase 1B.1 exact file-level implementation plan

Phase 1B.1 implements canonical food identity and alias resolution without changing existing recipe/ingredient IDs.

### 6.1 Files likely to be created or extended

1. **`src/lib/food/canonical-food.ts`** (new)
   - Canonical food record type.
   - Alias record type.
   - Alias resolution function.
   - Duplicate/collision checks.

2. **`src/lib/food/identity-map.ts`** (new)
   - Mapping between existing ingredient IDs and canonical foods.
   - Compatibility lookup for existing recipes.

3. **`src/lib/data/ingredients.ts`** (extended)
   - Add alias metadata and source/confidence fields where useful.
   - Keep existing IDs unchanged.

4. **`src/lib/types/index.ts`** (extended)
   - Add canonical food, alias, preparation-state, and provenance types.

5. **`src/lib/data/schemas.ts`** (extended)
   - Add schema validation for the new canonical-food and alias shapes.

6. **`src/lib/engine/units.ts`** (read/touched only if definitions change)
   - No behavioral change in Phase 1B.1 unless identity types change how piece mass is referenced.

7. **Regression tests**
   - `src/lib/food/__tests__/canonical-food.test.ts` (new)
   - `src/lib/data/__tests__/alias-resolution.test.ts` (new)

### 6.2 What Phase 1B.1 does
- Define canonical food and alias types.
- Add an alias resolution function that returns one canonical food where evidence supports it.
- Add duplicate prevention logic for aliases.
- Keep existing ingredient IDs and recipe references intact.
- Add regional/Telugu alias support in the data shape and resolution logic.
- Add test coverage for identity resolution and alias collisions.

### 6.3 What Phase 1B.1 does not do
- It does not bulk-import external food data.
- It does not change recipe IDs.
- It does not change current piece-mass computations beyond extending the data shape.
- It does not implement full preparation-state nutrition variants.
- It does not implement nutrition provenance import.

### 6.4 Dependencies
- Phase 1B.0 approval of the canonical model and ID compatibility decision.
- Agreement on whether canonical foods wrap existing ingredient IDs or sit alongside them.

---

## 7. Phase 1B.1 regression-test matrix

### 7.1 Identity and alias tests
- Same food with multiple aliases resolves to one canonical food.
- Distinct foods with overlapping common names do not collapse.
- Telugu aliases resolve where defined.
- Alias collision is detected and flagged.
- Canonical lookup by alias returns the expected canonical ID.

### 7.2 Compatibility tests
- Existing ingredient IDs remain valid after canonical layer is added.
- Recipe ingredient references are not broken by the alias layer.
- Alias resolution does not change existing catalog IDs.

### 7.3 Data-shape tests
- Canonical food record validates against the schema.
- Alias record validates against the schema.
- Missing optional fields do not prevent a valid canonical record.

### 7.4 Negative tests
- Empty alias list is allowed where appropriate.
- Ambiguous queries do not return an arbitrary match.
- Invalid alias metadata does not silently produce false identity merges.

---

## 8. Risks and unresolved decisions

### 8.1 Risks
- Introducing a canonical layer can confuse existing code if the wrapper semantics are unclear.
- Alias resolution can create false merges if evidence is weak.
- Adding regional/Telugu aliases requires care to avoid accidental collisions.
- Phase 1B.1 can drift toward data migration if the scope is not tightly held.

### 8.2 Unresolved decisions
- Whether canonical foods wrap existing ingredient IDs or exist alongside them.
- How much regional/Telugu alias coverage to add now versus later.
- Whether to define preparation states in Phase 1B.1 or defer most of that to later.
- The exact approval wording for per-serving versus batch completion semantics.
- Which provenance sources are in scope for future import.

---

## 9. Engagement dependencies on reliable food data

The engagement architecture depends on these food-foundation capabilities:

- Reliable alias resolution for search and kitchen matching.
- Reliable count-to-gram behavior for ingredient quantities during cooking.
- Explicit optional ingredient selection preserved end to end.
- Clear completion semantics for logged meal totals.
- Confidence and missing-data labeling for nutrition display.

Because of those dependencies, engagement features should be planned separately and sequenced after the food foundation decisions.

---

## 10. Recommended next action

Recommended next action:
- Approve Phase 1B.0 decisions as written, especially:
  - canonical identity strategy
  - existing ID compatibility
  - unit conversion rules
  - preparation-state approach
  - nutrition basis and provenance posture
  - per-serving vs batch completion semantics
- If approved, proceed to Phase 1B.1 implementation with the file-level plan above.

---

## 11. Safety verification for this planning step

- No source file was modified.
- No test file was modified.
- No config, database, dependency, environment, or infrastructure change was made.
- No Git destructive operation was run.
- Only one new file was created: `audit-work/PHASE_1B_0_APPROVAL_AND_PHASE_1B_1_IMPLEMENTATION_PLAN.md`.

Baseline recheck for this turn:
- Branch: `main`
- HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`
- Tracked modifications: 67
- Untracked entries: 117

---

**STOP.** Do not implement Phase 1B.1 yet. Wait for explicit approval of the Phase 1B.0 decisions and the Phase 1B.1 plan before changing any file.
