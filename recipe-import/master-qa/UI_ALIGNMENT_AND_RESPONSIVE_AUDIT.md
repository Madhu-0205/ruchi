# RUCHI Master QA — UI Alignment and Responsive Audit

Date: 2026-12-27. Headless Google Chrome (real viewport sizes) was used because the preview panel resize did not change the page width. Reduced-motion emulation was used so the intro settled before each capture.

## Viewport matrix checked

320×640, 360×740, 375×812, 390×844, 414×896, 430×932, 768×1024, 1024×768, 1280×800, 1440×900, 1920×1080.

Screens checked at every width: Home, Discover, Kitchen, Profile, Recipe (Paneer Bhurji), Planner, Grocery, Scan, Cooking (allergy gate), Builder. Total: 110 page checks before, 110 after.

Evidence:
- `evidence/visual-before/before-<screen>-<width>.png` (110 screenshots)
- `evidence/visual-before/before-metrics.json`
- `evidence/visual-after/after-<screen>-<width>.png` (110 screenshots)
- `evidence/visual-after/after-metrics.json`

## Defect found and fixed

### MQA-04 (P2): floating Ask RUCHI button overlapped content near the top of long screens

- Seen before: Discover 390/1024 over the notice/search area; Profile 320/1024 over stats and Recent Meals; Kitchen 320 over the search area; Builder 320/1024 over the right panel. The button was visible at page top because `fabVisible` was computed while the splash was still short (`max <= 0`), and it was not recomputed after content grew.
- Additional issue: Discover already has its own labelled “Ask RUCHI what to cook” entry, so the floating button was redundant there.
- Fix in `src/components/SafeArea.tsx`:
  - Exclude `discover` from `fabScreen`.
  - Observe `document.body` and `main` with `ResizeObserver` and recompute visibility when page height changes.
- After: the floating button is gone from Discover and is hidden at the top of long Profile/Kitchen/Builder pages. It still appears at the end of the page where bottom padding reserves space.

## Results after fixes

| Check | Result |
|-------|--------|
| Horizontal document overflow (110 checks) | 0 |
| Unhandled runtime exceptions (110 checks) | 0 |
| Broken images (110 checks) | 0 |
| Recipe sticky CTA bottom = viewport bottom at 320–768 | PASS (all 7 mobile/tablet widths) |
| Recipe sticky CTA at desktop ≥1024 | Mobile bar hidden; desktop hero button shown |
| Bottom nav fits at 320–768 | PASS (5 tabs, 91px bar, no overflow) |
| Top nav fits at 1024–1920 | PASS (no overflow) |
| FAB overlap on tested screens | Fixed (screenshots before/after) |
| Horizontal category rail cut-off | Expected scroll rail, document overflow is false |

## Notes

- The horizontal category chips on Discover and Kitchen are intentional scroll rails; they extend past the viewport inside a scrolling container and do not cause page overflow.
- No wholesale redesign was made. Existing shared button, card, nav and spacing tokens were kept.
