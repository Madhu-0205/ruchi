# GROCERY AND CONSUMPTION VERIFICATION — KITCHEN INTELLIGENCE V3

## Grocery Calculation

`computeGroceryLine()` in `src/lib/household/grocery.ts`:
- required - available = missing (dimension-safe via toBase/fromBase)
- Excludes available quantities
- Excludes intentionally skipped optional ingredients
- Includes selected replacement deficit where measurable
- No duplicate entries (aggregated via aggregateMealRequirements)
- Unknown quantities flagged as "unknown-stock" status

## Consumption (Cooking Completion)

`consumeOnce()` in `src/lib/household/pantry.ts`:
- Idempotent via appliedKeys array (max 500 entries)
- Deducts only confirmed consumed amounts
- Uses selected serving count
- Respects skipped optional ingredients
- Never creates negative stock (Math.max(0, remaining))
- Unknown quantities left unknown (not fabricated to zero)
- Supports undo via transaction infrastructure

## Example Verification Cases

1. Required rice 500g, available 300g → missing 200g ✓
2. Required milk 1L, available 750ml → missing 250ml ✓
3. Required eggs 4, available 2 → missing 2 eggs ✓
4. Unknown quantity (null) → flagged, not assumed sufficient ✓
5. Expired stock → excluded from usable quantity ✓
6. Double-click completion → single deduction (consumeOnce) ✓

## Files
- src/lib/household/grocery.ts: computeGroceryLine, aggregateMealRequirements, planMealGroceries, optimisePacks
- src/lib/household/pantry.ts: deductRequirements, consumeOnce, addPurchase
- src/lib/household/units.ts: toBase, fromBase, addQuantities, subtractQuantities
