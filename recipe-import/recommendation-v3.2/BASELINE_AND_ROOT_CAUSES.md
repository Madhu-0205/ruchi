# Recommendation V3.2 — Baseline and Root Causes

## Baseline

- Branch: main
- HEAD: 944bc1377919ab9d7d26b5fd4a50b08b60a537ba
- Recipes: 264
- Ingredients: 184
- WebP images: 267
- Tests before changes: 2,301 passed, 1 skipped
- Active AI provider: Gemini (unchanged)
- Recommendation engine: `src/lib/engine/match.ts`

## Root causes found

1. **Scan relevance was not prioritised by defining ingredients.**  
   A scan of potato, tomato, onion and green chilli could surface dishes that
   only share common supporting ingredients (paneer masala, chicken curry,
   prawn masala) because every core match carried the same weight.

2. **Quantity-aware readiness was not part of recommendation ranking.**  
   `matchRecipes` only checked ingredient presence. A recipe needing 200 g paneer
   could still be labelled “CAN_COOK_NOW” when only 150 g existed.

3. **Scan context was not visible or clearable on Home.**  
   Scanned ingredients were applied internally but the user could not see or
   clear the active scan filter.

4. **Alias gaps for Indian language terms.**  
   Some Telugu and Hindi terms were missing from the canonical alias table.

## Changes made

- Added ingredient role classification (defining / primary / supporting / flavour / pantry / optional) to the shared matcher.
- Boosted defining and primary scanned ingredients; penalised matches that only use supporting ingredients.
- Wired quantity-aware pantry readiness into `matchRecipes` when a pantry is supplied.
- Added `readyForCooking` to `MatchScore` and excluded non-ready dishes from primary recommendations.
- Added a visible, clearable scan context on Home.
- Passed pantry and reference time from Home into the matcher.
- Added aliases for missing Indian-language terms.

## Verification

- `npm run typecheck`: exit 0
- `npm run lint`: exit 0
- `npx vitest run`: 143 files passed + 1 skipped, 2,301 passed, 1 skipped
- `npm run build`: pending final check
- `git diff --check`: pending final check
