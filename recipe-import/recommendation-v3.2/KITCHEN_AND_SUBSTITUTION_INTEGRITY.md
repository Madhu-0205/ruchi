# Kitchen and Substitution Integrity

## Quantity-aware readiness

`matchRecipes` now calls `evaluateIngredientReadiness` when a pantry is supplied.
It checks each required ingredient against actual stock, including:

- Quantity sufficiency
- Expired stock
- Unknown quantities
- Replacements (selected and available)

## Substitution rules

- Only recipe‑authored substitution rules are used.
- Diet and allergy policy is applied to each swap.
- A replacement is `usable` only when it is present, unexpired and sufficient
  (or confirmed by the user).
- `cookedPantryRequirements` maps the selected replacement to the effective
  ingredient and quantity for post‑cooking pantry deduction.

## False-ready prevention

`readyForCooking` is computed from `evaluateIngredientReadiness` and stored in
`MatchScore`. `recommend()` filters out any dish where `readyForCooking` is
false, so no dish is labelled “CAN_COOK_NOW” when a mandatory ingredient is
short or expired.

## Tests

- `ingredient-readiness-v31.test.ts` – replacement pantry requirements.
- `kitchen-quantity-v31.test.ts` – quantity arithmetic.
- `substitutions-v31.test.ts` – substitution safety.
