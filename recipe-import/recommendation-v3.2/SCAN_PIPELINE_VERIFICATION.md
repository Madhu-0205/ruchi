# Scan Pipeline Verification

## Scanned ingredients → recommendation flow

1. **User scans / uploads** → items stored in `items` state (editable, uncertain optional).
2. **Confirm and recommend** → `setPendingScanGoals(goals, selection.ids)` publishes scanned ids.
3. **Home receives** `appliedScannedIds` → passes to `matchRecipes` as `scannedIds`
   and enables scan context (`context: "scan"`).
4. **Matcher ranks** – scanned core ingredients receive a +6 bonus; if the recipe’s
   defining ingredient appears in the scan, +18 extra. Supporting-only matches are
   penalised -12.
5. **Ready check** – when pantry is supplied, `evaluateIngredientReadiness` is called;
   dishes that are not `readyForCooking` are excluded from primary results and shown
   only in the “Almost there” section via `nearRecipes()`.

## Expected behaviours

- A scan of paneer + onion + tomato recommends paneer‑related dishes first,
  then dishes using only onion/tomato as supporting ingredients (lower rank).
- If the user has only 150 g paneer in kitchen and a recipe needs 200 g, the
  recipe is NOT listed under “Cook with what you have”.
- The scan filter can be cleared with the “Clear scan filter” button, resetting
  recommendations to “home” context.

## Metrics from V3.1 benchmark (post‑fix)

- Hit Rate@3: 1.0
- Hit Rate@5: 1.0
- Precision@5: 0.965
- Scanned ingredient coverage: 1.0
- Empty result rate: 0
