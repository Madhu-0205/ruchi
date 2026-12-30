# Stage P8 — Nutrition and Safety Report

## Nutrition
- All 35 recipes have `testStatus: "estimated"`.
- `computeNutritionBreakdown` is complete for every recipe at 1 serving.
- Serving scaling was checked at 1, 2, 3, 4 and 6 servings.
- `quick` tag count among the 35: 24.
- `high-protein` tag count among the 35: 29.

## Safety
- All recipes pass `validateDietClassification`.
- Fish, milk and soy allergen conflicts are detected as unsafe.
- Pressure-cooker steps include a steam-release safety note.
- Raw kidney bean warning is present for rajma.
- Poultry recipes require 74°C at the centre.
- Fish recipe requires 63°C or flake opaque.
- Egg recipes require 71°C.

## Timing
- #31 total time is 485 minutes (5 prep + 480 rest).
- #32 total time is 20 minutes (5 prep + 15 rest) and requires a blender.
- Recipe time is the sum of prep, cook and rest minutes.