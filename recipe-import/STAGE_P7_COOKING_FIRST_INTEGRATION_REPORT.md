# STAGE P7 — COOKING-FIRST INTEGRATION REPORT

Date: 2026-12-29
Scope: inspect and verify the existing cooking-first journey against staged recipes. No second ingredient-matching or cooking engine was added. Staged recipes are not active in production, so UI/device flows were verified through code inspection and unit tests, not physical or authenticated browser testing.

## 1. Existing architecture verified

| Area | Actual code behavior | P7 result |
|---|---|---|
| Automatic Kitchen check | `evaluateIngredientReadiness()` matches recipe lines by canonical `ingredientId` against `inventoryIds`; optional and assumed-pantry lines handled separately; selected swaps replace lines. | **PASS** for all 35 staged recipes with canonical ids. |
| Availability states | Available, unknown, missing (explicitly marked), replaced, pantry and optional states exist. Insufficient known quantity is **not implemented** because Kitchen is presence-only (`qtyKnown` field exists; comment says MVP presence). | **PASS with known limitation**; no quantity engine invented. |
| Start Cooking decision | `decideStartAction()` order: allergy review → hard conflict (`blocked_conflict`) → ingredient review → `cook`. | **PASS**: tests cover review_allergy, review_ingredients, blocked_conflict and cook. |
| Inline allergy review | `MealDetailScreen` opens inline allergy sheet; saving recomputes readiness/decision; invalid swaps dropped. | **PASS (code inspection)**; not physically clicked. |
| Guided cooking | `CookingMode` uses one-step guidance, timers/read-aloud, `adaptInstructionForPlan()` for plan swaps; back closes sheets first. | **PASS (code inspection and adapter tests)**. |
| Navigation/history | Existing `go("cooking", { recipeId, servings, optionalIds, substitutions })`, return context and screen memory untouched. | **PASS (unchanged code)**; not browser-tested. |
| Auth/allergy restrictions | Existing fail-closed allergy/diet policy untouched; no bypass added. | **PASS (tests)**. |

## 2. Issues found and action taken

1. **Instruction adapter punctuation bug:** `adaptInstructionForPlan()` used `\b` around the full original ingredient name. For an existing name ending in punctuation (for example `Chicken mince (ground chicken)`), the trailing word boundary failed, so the original name remained in step text after a chicken-breast swap. Fixed in `src/lib/cooking/readiness.ts`: word boundaries are now used only when both ends are word characters; otherwise the escaped full name is replaced. All 24 implemented swaps now show the replacement name and no remaining original name in adapted step text (tested).
2. **ThaliHero time derivation:** it derived prep/cook from `timeMin * 0.35`. Now uses stored `prepMin`/`cookMin` when available. This matters for #31 (485 total / 480 rest). Not physically viewed.
3. **Pantry swap limitation:** the model does not offer replacements for assumed-pantry ingredients. Therefore the proposed #1 garam-masala → pav-bhaji-masala swap is marked unsupported and removed; no workaround was added.

## 3. Staged recipe integration results

- All 35 recipes use existing recipe schema; all lines are scalable and gram-based.
- All required non-pantry items are unknown until confirmed; new ingredients are not silently treated as pantry.
- Dry soya (`soya-granules`), boiled soya (`soya-boiled`), cooked pulses and dry rice are distinct canonical ids. Having one state does not satisfy another.
- Replacement selection is explicit; readiness re-evaluates selected replacements, and `buildCookingPlan()` recalculates nutrition using authored `qty`/`unit`. No automatic replacement exists.
- Selected servings are preserved in readiness and plan inputs; quantities scale linearly; times/temperatures do not scale.
- Replacement messages carry cooking-method adjustments; step adaptation replaces names only. This known model limitation is stated in the substitution report. Any swap requiring a hidden method/non-name change would be unsupported; the 24 implemented swaps use visible notes.
- Allergy review and conflict recovery remain actionable through existing screens; hard conflicts remain blocked.

## 4. Recommendation integration

- `evaluateRecipe`, `dietAllows`, `mealRoleAllowsContext`, `filterForUser` and the existing matcher were reused. The matcher now accepts an optional staged `recipes` pool for verification; default remains active `RECIPES`.
- Staged roles: complete meals are eligible for meal/lunch/dinner as appropriate; breakfast recipes only breakfast/meal; #32 and #35 are `dessert` (not complete dinner); #33 is `snack`. Desserts/snacks did not match the complete-meal context in tests.
- #31 overnight oats is not `quick`, total is 485 min; with `timeMax: 30` it is not described as a 15-minute meal. It remains an honest breakfast recipe that requires refrigeration; dish copy/steps state 8 hours. No special recipe code.
- Dietary and allergy gates: all 35 pass only for suitable diet with confirmed allergy preferences; `needs_review` blocks personalised recommendations; milk/soy/fish/wheat/composite conflicts and unknowns behave as declared.
- Regional alias search: `korralu` resolves to foxtail millet; `fennel powder` resolves to fennel seeds inside #20.

## 5. Entry points and navigation checks

Code paths for recipe opening, Kitchen matching, Start Cooking, allergy sheet, cooking mode, back/exit and completion are unchanged and existing tests for those paths pass. No new route or duplicate completion path was added. Because the 35 recipes are staged and invisible to production screens, a real user cannot open them yet; full UI journey verification remains **NOT VERIFIED** until P8 activation and an authorized UI check.

## 6. Blockers / follow-ups for P8

- Activate recipes only with image manifest entries and real WebP files; otherwise active image integrity tests must fail.
- Consider human-readable formatting for 485 minutes on cards/detail/cookbook.
- Kitchen quantity tracking remains presence-only; do not promise "insufficient quantity" detection.
- Do not silently enable pantry swaps or any new matching engine.
