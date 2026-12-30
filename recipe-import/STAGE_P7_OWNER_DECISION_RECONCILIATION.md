# STAGE P7 — OWNER DECISION RECONCILIATION

Date: 2026-12-29
Scope: map the Stage P7 owner conditions to the actual Stage P6/P6.1 decision IDs. No new decision ID is invented. Implementation followed only these decisions and the P7 authorization.

## 1. Mapping of owner decisions to existing IDs

| P7 owner decision | Actual ID(s) | What was approved | What was implemented | Status |
|---|---|---|---|---|
| A — Recipe #8 soya weight | D-P6-06 (resolution of dry vs prepared soya; also depends on D-P6-02 and D-P6-03) | Owner now selects **30 g dry soya granules, subsequently soaked and squeezed** as an implementation default, not a verified reading of the author's intent. Source stays verbatim. | #8 staged with 30 g `soya-granules`. Steps say dry 30 g, hot-water soak 8 minutes, drain and squeeze, then cook until hot. Recalculated: 362 kcal / 23.79 g P / 49 g C / 8.1 g F / 11.6 g fibre. Dry `soya-granules` already exists for #1, so no extra identity was required. Kitchen matches dry granules by canonical id, not by `soya-chunks` or `soya-boiled`. | Implemented in staging |
| B — Timing schema | D-P6-12 (overnight oats + 485 min), with D-P6-04 (servings) and D-P6-13 (quick policy) | Raise `timeMin`/`restMin` max from 240 to 720. Preserve #31 5 prep + 480 refrigeration = 485 total; do not scale rest with servings; do not present as ready now. | Actual schema inspected; max set to 720 for both. #31 has prep 5, cook 0, rest 480, total 485. Existing derivation gives no `quick` tag. Steps require at least 8 h at <=4°C. No DB migration needed. `ThaliHero` now uses stored prep/cook. | Implemented; no migration required |
| C — Equipment | D-P6-13 (#32 blender requirement) | Add `blender` to equipment enum; #32 must identify blender; do not assume equipment is available. | Added `blender` to `Equipment` and schema enum. #32 uses `equipment: ["blender"]`. Existing equipment identities preserved. UI renders "blender" through existing equipment text. | Implemented |
| D — Nutrition | D-P6-02, D-P6-03 (profiles/evidence), D-P6-08 (tilapia), D-P6-09/10/11/14 (estimated amounts/defaults) | Conditionally approve estimated profiles only with honest evidence, state and limitations. Do not fabricate references/labels; do not treat missing as zero; preserve fail-closed allergens; do not overwrite existing nutrition. | Added 22 profiles with explicit `nutritionSource` text. Existing 162 untouched. New profiles remain estimated; references are named only where verified in P6.1. All staged lines resolve completely. Allergen `unknownFor` preserved for composites/flatbreads. | Implemented; label gaps remain |
| E — Substitutions | D-P6-15 (25 proposed swaps), with D-P6-06 (`soya-boiled` no dry swap) and D-P6-08 (no basa/kingfish) | Conditionally approve 25 swaps individually; reject/hold unsupported; no forced count; no auto replacement. | **24 of 25** implemented in staged recipes. **1 unsupported:** #1 `garam-masala` → `pav-bhaji-masala` (`garam-masala` is assumed-pantry; active readiness ignores/refuses pantry replacements). No #15 basa/kingfish, no #19/#24 dry-soya, no #8 swaps. | Implemented: 24; unsupported: 1 |

## 2. Decision A detail — #8 eligibility

- Clarification stored in recipe description, tips and step text: 30 g **dry** soya granules, soaked and squeezed before cooking; identified as an owner-selected implementation default.
- Quantity line: `{ soya-granules, 30 g }` (dry). No `soya-boiled` line, no hydration conversion, no invented dry-to-soaked ratio.
- Existing Kitchen matching: `soya-granules` is a non-pantry canonical id. Having `soya-boiled` or `soya-chunks` does not make dry granules available. Readiness correctly reports `soya-granules` as available only when that id is in the Kitchen or the user confirms it.
- Nutrition uses the dry profile (345 kcal / 52 P / 33 C / 0.5 F / 13 fibre per 100 g) and resolves completely.
- Eligibility: 362 kcal, 23.79 g unrounded protein (>=20, high-protein tag derived), 21 minutes total (not quick), fibre 11.6 g. No additional canonical identity was needed.
- Source file was not edited.

## 3. Decision B detail — timing semantics and consumers

Actual schema before change: `timeMin` integer 5–240, `prepMin` 0–120 optional, `cookMin` 0–120 optional, `restMin` 0–240 optional. After change: `timeMin` and `restMin` max 720; others unchanged. `timeMin` is total readiness time including prep, cooking and rest. `restMin` is non-active waiting time. No time is scaled by servings.

Audited consumers: `finalizeImported` (`quick` only when `timeMin <= 20`); `dataset.test` (component sum and quick assertion); `MealDetailScreen` (Prep/Cook/Rest/Total display); `RecipeStory`, `RecipeCard`, `FoodVisual` (raw minutes); `HomeScreen` (under-15 shelf, popular sort); `DiscoverScreen` (quick/hostel <=20, maxTime); `taxonomy` (<=20 filters, sort); `search` (maxTime, quick score <=15); `match` (timeFit ranker, 15-min reason); `attention` (quick-win <=20); `ThaliHero` (derived prep/cook — fixed to use stored values when present); `cookbook` (raw display); `/api/ask-ruchi` (separate step timer schema, unaffected); persistence/store (recipe catalog static; no recipe time row or DB constraint).

#31 preserves 5 + 0 + 480 = 485, is not quick, does not double-count rest, and cooking time is not scaled when servings change. Other long-rest recipes (#10 20 min, #17 20 min, #4/#14/#28/#30 8 min release) remain correctly separated in `restMin`.

## 4. Decision C detail — equipment audit

`Equipment` and `recipeSchema.equipment` now include `blender`; existing values `stove`, `kadai`, `pan`, `pot`, `pressure_cooker`, `oven`, `microwave`, `none` are unchanged. Searches of consumers show `MealDetailScreen` displays equipment using `replace("_", " ")`; no equipment-free inference exists. #32 is the only staged recipe using `blender`, with `equipment: ["blender"]`. No user preference default was changed; a user without blender is not automatically assumed to own one.

## 5. Decision D detail — nutrition approval limits

- **Reference/label named:** `broccoli` (USDA 170379), `tilapia` (USDA 175176), `paneer-low-fat` (Desi Fresh Foods label, 2025-03-13), `whole-wheat-chapati` (USDA 171844 proxy), `kala-chana-cooked` (USDA 173757 boiled chickpea proxy, not black-chana-specific), `soya-boiled` (published Clearcals estimate, provisional), `soya-granules` (follows existing RUCHI soya profile with USDA FNDDS cross-check; brand label required).
- **Provisional with no captured product label:** quinoa, rajma-cooked, sweet-potato, peri-peri-seasoning, zucchini, lettuce, pita-bread, foxtail-millet, skimmed-milk, masoor-dal, biryani-masala, roasted-chana, tomato-sauce, mozzarella, oat-flour. Existing `whey-protein` remains provisional and label-dependent.
- No new profile is labelled verified. Missing fibre is never shown as known zero except where the profile explicitly carries a value; nutrition completeness is explicit.
- Allergen profiles: soy for both soya ids; milk for low-fat paneer, skimmed milk, mozzarella; fish for tilapia; wheat plus fail-closed milk/soy/sesame for pita and chapati; fail-closed blends for peri-peri, biryani masala and tomato sauce. All other new single foods declare no allergen; oat-flour carries a cross-contact note. Existing generic oil fail-closed behaviour remains.

## 6. Decision E detail — substitution count

- P6.1 conditional approval: 25 swaps.
- Implemented and verified: **24**.
- Unsupported and not implemented: **1** — #1 `garam-masala` → `pav-bhaji-masala` 2.5 g. Reason: `garam-masala` is in `ASSUMED_PANTRY`; the active readiness/plan model excludes assumed-pantry lines from selectable replacements, so the user cannot select it and the plan cannot apply it. Building a workaround would create recipe-specific behaviour outside the shared model.
- Remaining unsupported categories from P6.1 remain absent: #15 basa/kingfish; #19/#24 boiled-soya to dry-soya; #8 swaps.

## 7. Final disposition under P7

| Measure | Count |
|---|---|
| Recipes prepared and staged | **35** (all pass deterministic checks under owner default for #8) |
| Recipes activated in live catalog | **0** (active remains 230) |
| Recipes held/rejected after P7 checks | **0** |
| New ingredient identities added | **22** |
| Substitutions implemented | **24** |
| Substitutions unsupported/hold | **1** (plus prior unsupported categories) |
| Images generated/registered | **0** |

No unrelated decision was treated as approved.
