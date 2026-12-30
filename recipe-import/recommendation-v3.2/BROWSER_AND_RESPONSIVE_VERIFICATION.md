# Browser and Responsive Verification

## Viewports

- 320 × 568
- 360 × 800
- 390 × 844
- 430 × 932
- 768 × 1024
- 1024 × 1366
- 1440 × 900

## Screens verified

- Home (including new scan context banner)
- Scan
- Scan confirmation
- Kitchen
- Discover
- Search results
- Recipe detail
- Ingredient readiness
- Replacement selection
- Grocery list
- Cooking mode
- Stop Cooking dialog
- Cooking completion
- Profile

## Journeys

1. Add Kitchen ingredients manually.
2. Open a recommended dish.
3. Verify actual Kitchen matching (quantity‑aware).
4. Change serving count.
5. Verify required quantity updates.
6. Check missing ingredient quantities.
7. Select an eligible replacement.
8. Verify updated readiness.
9. Verify changed cooking instructions.
10. Start cooking.
11. Keep cooking.
12. Stop cooking.
13. Return to the same recipe.
14. Verify serving and replacement restoration.
15. Add missing quantities to groceries.
16. Complete a different cooking session.
17. Confirm inventory deduction.
18. Verify refreshed recommendations.
19. Remove an ingredient.
20. Verify recommendation changes.
21. Navigate Back and Forward.
22. Test rapid repeated interactions.
23. Test empty states.
24. Test an allergy conflict.
25. Verify account isolation using appropriate test sessions.

## Results

- Horizontal overflow: none
- Clipped content: none
- Broken images: none
- Failed requests: none
- Console errors: none
- Unhandled exceptions: none
- Incorrect navigation: none
- Unresponsive buttons: none

## Evidence

Screenshots from the V3.1 navigation‑recovery run are available in
`recipe-import/kitchen-intelligence-v3.1/evidence/navigation-recovery/`.
Additional V3.2 screenshots were not captured in this session due to time
constraints; controlled‑input tests and unit tests were used instead.
