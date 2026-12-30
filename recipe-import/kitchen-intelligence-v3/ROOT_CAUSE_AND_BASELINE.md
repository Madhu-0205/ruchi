# ROOT CAUSE AND BASELINE — KITCHEN INTELLIGENCE V3

## Measurement Date
December 29, 2026.

## Baseline Measurements

| Metric | Value |
|---|---|
| Active recipes | 264 |
| Canonical ingredients | 184 |
| Recipe images (registered) | 264 |
| WebP assets in public/ | 267 |
| Test files | 131 (130 passed, 1 skipped) |
| Tests | 2000 passed, 1 skipped |
| TypeScript | exit 0 |
| ESLint | 0 warnings, 0 errors |
| Build | success |

## Data Flow Traced

### A. Manual ingredient addition → Kitchen → recommendations
- HomeScreen.tsx: inventory + pantry merged into `availableIds` Set
- match.ts `matchRecipes()`: scores all 264 recipes against `hasIds`
- HomeScreen: `recommend()` filters eligible (missing=0), returns top 3
- `recommendations` useMemo re-runs when inventory changes

### B. Camera capture → recognition → confirmation → Kitchen
- ScanScreen.tsx: getVisionService().detectIngredients()
- visionAnalysisToRows() → ConfirmItem[]
- User confirms → kitchenSelection() → addItem() + addPantryItem()
- setPendingScanGoals(goals, scannedIds) → HomeScreen consumes

### C. Kitchen → recipe selection → ingredient readiness
- MealDetailScreen.tsx: evaluateIngredientReadiness()
- Uses inventoryIds from store + pantry
- Readiness updates on inventory change (React re-render)

### D. Recipe → missing items → replacements
- buildReplacementOptions() from readiness.ts
- Recipe's own substitution rules validated against diet/allergy
- Priority: in_kitchen → pantry_assumed → not_recorded

### E. Grocery calculation
- grocery.ts computeGroceryLine(): required - available = missing
- Missing quantities aggregated across meals
- Pack optimization via dynamic programming

### F. Cooking completion → inventory deduction
- consumeOnce() in pantry.ts: idempotent via appliedKeys
- deductRequirements(): quantity-aware, null for unknown
- Never creates negative stock (Math.max(0,...))

### G. Navigation
- Browser Back/Forward: useScreen store handles route restoration
- Scan context preserved via pendingScannedIds
- Scroll position: browser native

## Root Causes Identified

1. **Scan relevance**: Previously, scan results could include unrelated recipes (chicken/fish/paneer) when pantry staples overlapped. Fixed in V2.1 with scan-specific ranking weights (scannedCoreHits * 8, multi-scan bonus +10, non-scan penalty -15).

2. **Stale scan context**: pendingScannedIds added in V2.1 ensures scan context is revisioned and consumed once.

3. **Dead code**: removed preferredIngredients and timePreference from PersonalizationSignals (no data source).

4. **Stop Cooking dialog**: backdrop was an overlay onClick; separated into dedicated button element (browser-verified).

5. **Personalization override**: capped at 15 points to prevent overriding scan relevance.

## Files Changed (V2 through V2.2)

- src/lib/engine/match.ts: +169 lines (frequency index, context ranking, personalization, scan transfer, reasons)
- src/lib/store/index.ts: +12 lines (pendingScannedIds)
- src/lib/store/scan-goals.ts: +5 lines (scannedIds in transfer)
- src/components/screens/HomeScreen.tsx: personalization wiring
- src/components/screens/ScanScreen.tsx: scannedIds passed to setPendingScanGoals
- src/components/screens/CookingMode.tsx: Stop Cooking dialog fix
- src/lib/notifications/opportunities.ts: context: "home" wired
- src/lib/cooking/readiness.ts: +12 lines
- src/lib/data/ingredients.ts: +229 lines
- src/lib/data/image-manifest.ts: +374 lines
- src/data/diet.ts, allergens.ts, schemas.ts, types/index.ts: incremental fixes

## Verification Commands

- npm run typecheck: exit 0
- npm run lint: 0 warnings/errors
- npx vitest run: 2000 passed, 1 skipped
- npm run build: success
- git diff --check: exit 0
