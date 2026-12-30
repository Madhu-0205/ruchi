# KITCHEN INVENTORY INTEGRITY — KITCHEN INTELLIGENCE V3

## Authoritative Model

Single source: household pantry store (`useHousehold().pantry`) + legacy inventory (`useRuchi().inventory`).

Reconciled via `legacyPresenceSync()` in `src/lib/household/pantry.ts`:
- A pantry ingredient counts as present unless ALL its lines are out of stock (quantity 0).
- Ingredient ids with no pantry line keep legacy presence.
- Zero quantity never counts as available.
- Expired stock excluded via `expiryStatus()` returning "expired".

## Inventory States Supported

| State | Implementation |
|---|---|
| AVAILABLE | `usableQuantity(item)` returns non-null, quantity > 0, not expired |
| PARTIALLY_AVAILABLE | quantity present but < required (grocery calculates deficit) |
| PRESENT_QUANTITY_UNKNOWN | `quantity === null` (legacy quick-add migration) |
| MISSING_FROM_KITCHEN | no pantry line, no legacy entry |
| CONFIRMED_MISSING | user marks explicitly (markedMissingIds in readiness) |
| OUT_OF_STOCK | `isOutOfStock()` → quantity !== null && quantity <= 0 |
| EXPIRED | `expiryStatus()` returns "expired" |
| QUANTITY_UNRESOLVED | units incompatible → `subtractQuantities` returns null |
| PANTRY_ASSUMED | `isAssumedPantry()` from ingredients data |
| OPTIONAL | `ri.optional === true` in recipe |
| REPLACEMENT_AVAILABLE | buildReplacementOptions with availability "in_kitchen" |
| REPLACEMENT_SELECTED | sanitizeReplacements validates and keeps valid |
| REPLACEMENT_NEEDS_CONFIRMATION | replacement with unknown quantity |

## Key Rules Enforced

1. Zero quantity never counts as available: `isOutOfStock()` checks `quantity <= 0`.
2. Expired stock never counts: `expiryStatus()` returns "expired" for past dates.
3. Newer measured pantry record overrides stale presence: `legacyPresenceSync()` reconciles.
4. Unknown quantities never invented: `quantity === null` preserved through migration and deduction.
5. Multiple batches handled: `addPurchase()` combines quantities via `addQuantities()`.
6. Cooking deduction idempotent: `consumeOnce()` checks appliedKeys array.
7. Cross-account isolation: RLS on Supabase tables (owner-scoped).

## Files
- src/lib/household/pantry.ts: PantryItem, InventoryTransaction, deductRequirements, consumeOnce, addPurchase, legacyPresenceSync, expiryStatus
- src/lib/household/units.ts: Quantity, conversions, toBase/fromBase
- src/lib/cooking/readiness.ts: evaluateIngredientReadiness, sanitizeReplacements
- src/lib/store/household.ts: persistence layer
- src/lib/store/index.ts: legacy inventory + pendingScannedIds
