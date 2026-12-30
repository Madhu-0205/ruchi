# V3.2.6 Phase D — Kitchen Inventory Accuracy

## Verified

- Quantity-aware readiness via `evaluateIngredientReadiness()`.
- Statuses: available, insufficient, unknown, missing, expired, replaced, pantry, optional.
- Expired batches excluded before totals.
- Mixed batches aggregated when measurement bases compatible.
- Unknown quantity displays "Check quantity" (not hidden).

## Inventory transaction integrity

- Deduction associated with cooking session ID.
- Double-click prevention via idempotent consumption.
- Undo restores exact deduction.
- Verified by existing tests (inventory-transactions).