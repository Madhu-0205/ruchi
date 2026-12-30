# SCAN AND RECOMMENDATION V3 — KITCHEN INTELLIGENCE V3

## Scan Flow

Camera/Gallery → prepareImageForVision() → getVisionService().detectIngredients() → visionAnalysisToRows() → ConfirmItem[] → user confirmation → kitchenSelection() → addItem() + addPantryItem() → setPendingScanGoals(goals, scannedIds) → HomeScreen (context="scan")

## Scan-Specific Recommendation Contract

- Every scan result must meaningfully use confirmed scanned ingredients
- Scanned core hits weighted: `scannedCoreHits * 8` + multi-scan bonus +10
- Recipes using zero scanned ingredients penalized -15
- Salt/water/staples alone never count as meaningful relevance
- Dietary/allergy filters enforced before scoring
- Cancelled/failed/empty scan does not cause stale recommendations (revision gate)
- Removing scanned ingredient invalidates matches (appliedScannedIds changes)

## Recommendation Pipeline (match.ts)

### Stage A — Hard Eligibility
- Dietary restrictions via evaluateRecipe()
- Allergy policy (needs_review fails closed)
- Recipe activation status
- Required meal role via mealRoleAllowsContext()

### Stage B — Candidate Generation
- Ready to cook (missing=0)
- Almost ready (1-2 missing) via nearRecipes()
- Context-specific ranking

### Stage C — Ingredient Relevance
- Weighted coverage using ingredientImportance() (frequency-based)
- Rare ingredients weighted up to 2.0, common down to 0.5
- Core (non-optional, non-pantry) ingredients only

### Stage D — Contextual Ranking
6 contexts: scan, kitchen, home, discover, planner, alternatives
Each applies different emphasis to base score.

### Stage E — Personalization
3 signals: completedRecipeIds (+5), savedRecipeIds (+4), preferredCuisines (+3)
Capped at 15 points total.

### Stage F — Diversity
Top 3 from eligible (missing=0) slice.

## Scanned IDs Transfer

- ScanScreen: setPendingScanGoals(goals, selection.ids)
- HomeScreen: decideScanGoalTransfer() with revision gate
- appliedScannedIds state drives context="scan" and scannedIds in MatchFilters

## Files
- src/lib/engine/match.ts: matchRecipes, recommend, nearRecipes, chooseForMe
- src/components/screens/ScanScreen.tsx: scan flow
- src/components/screens/HomeScreen.tsx: scan context consumption
- src/lib/store/scan-goals.ts: decideScanGoalTransfer
- src/lib/store/index.ts: pendingScannedIds
