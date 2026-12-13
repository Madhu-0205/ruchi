# RUCHI — Visual, Motion and Interaction Audit (Phase A)

**Date:** 2026-11-12
**Method:** design-token and component inspection, plus browser measurement at 390 × 844 on
`next dev`. No source modified. Contrast and screen-reader claims are **not** independently
measured unless stated.

---

## 1. Design foundation

| Layer | Implementation | Assessment |
| --- | --- | --- |
| Colour | `globals.css:9-46` — cream `#fbf4e9`, ivory `#fff9f1`, cocoa ink `#422719`, terracotta `#c9562b`, sage `#35452d`, ochre `#8b6526` | Coherent, warm, premium; no neon, no glassmorphism except nav chrome |
| Typography | Fraunces (display) + Inter (sans) via `next/font`; fluid `clamp()` scale (`text-display-hero/xl/lg/md`) | Strong editorial hierarchy; 5-step scale |
| Surfaces | `rounded-3xl`/`rounded-[2rem]`, warm 1 px borders, 3 shadow levels | Consistent, restrained |
| Texture | fixed SVG grain (`globals.css:236`), warm radial glow | Subtle, does not compete |
| Iconography | lucide, 1.8–2.4 px strokes | Consistent |

## 2. What the screens look like today

- Food is **not photographed**. `FoodVisual` renders an SVG plate with a deterministic
  palette, a botanical garnish and the dish emoji at 46 % of the frame
  (`FoodVisual.tsx:75-215`). [B] every card's image role is a plate + emoji.
- The result is consistent and unmistakably RUCHI, but it cannot make anyone hungry. The
  brief's photography standard (§10) is unmet by design of the current dataset
  (`heroEmoji`, `schemas.ts:99`).

## 3. Browser measurements (390 × 844, dev server)

| Measure | Result |
| --- | --- |
| Horizontal overflow | none (`scrollWidth = clientWidth = 390`) |
| Bottom navigation tab height | 74 px (≥ 44 target) |
| Standalone text actions | "All recipes →" 21 px, "Browse →" 21 px, "Search all" 37 px — **below 44 px** |
| Recipe ingredient scaling | 1 → 4 people: banana 1→4, oats 20→80 g, milk 150→600 ml — correct |
| Cooking screen | full-screen, nav hidden, "STEP 1 OF 3", timer present |
| Loaded images | 2 (logo only) |

## 4. Accessibility

| Item | Status |
| --- | --- |
| Card semantics | **Good** — `role="button"`, `tabIndex=0`, Enter/Space (`ui.tsx:92-108`) |
| Focus-visible rings | present on interactive cards and buttons |
| ARIA labels on icon buttons | present (Home 22, Profile 24, Scan 14 occurrences) |
| `aria-current` on nav | present |
| Reduced motion | CSS media query (`globals.css:468`) + `useReducedMotion` in nav/cooking |
| Skip link | **absent** (grep found none) |
| Focus management on screen change | **absent** — `SafeArea` swaps screens without moving focus or announcing |
| Focusable control inside `aria-hidden` | **present** — `HomeScreen.tsx:1322` wrapper + `:1350` button |
| Heading structure | h1 per screen; Home's demo card uses a heading inside a button |
| Contrast | token comments claim ≥ 4.5:1 for text tints; **not independently measured** in this phase |
| Touch targets | 3 text actions under 44 px at 390 px |
| Keyboard journey | cards are reachable; no tested end-to-end keyboard path |

**VIS-01 (Medium):** add a skip link and move focus to the screen's `h1` on navigation.
Acceptance: Tab offers "Skip to content"; entering a recipe focuses its heading.

**VIS-02 (Medium):** enlarge `All recipes →`, `Browse →`, `Search all` to ≥ 44 px hit area
(padding is enough; no visual change needed).

## 5. Motion

- Framer Motion for page transitions, nav underline (`layoutId`), servings thumb, scroll
  reveals; CSS keyframes for shimmer/scanline.
- `PageTransition` deliberately does not hold the incoming screen behind an exit animation
  (`SafeArea.tsx:216-224`) — correct for navigation.
- Reduced motion respected in the two places motion could disorient (nav, cooking).
- No observed animation blocking a primary action. [B]
- Risk: the empty-kitchen hero runs an infinite floating chip (`y` loop). It is decorative
  and small, but it never stops; consider pausing when off-screen.

## 6. Interaction quality

| Interaction | Finding |
| --- | --- |
| Horizontal rails | `overflow-x-auto` + hidden scrollbar, no scroll snap; discoverability depends on a cut-off card |
| Sticky recipe CTA | `sticky bottom-4` can overlap content on short viewports; not observed broken at 390 |
| Cooking lock | body scroll locked while cooking; nav hidden |
| Empty states | present and specific (Home, Discover, Kitchen) |
| Loading states | scan has phases; AI re-rank is silent by design; no skeletons for recipe grids (instant data, acceptable) |
| Destructive actions | no confirmation on kitchen clear (EX-09) |
| Error states | sync error surfaces in Profile; scan errors handled |

## 7. Performance risks (static)

| Risk | Evidence | Impact |
| --- | --- | --- |
| Repeated `computeNutrition` in Home render | `HomeScreen.tsx:528,886,1095,1131` — called per card per render (6 + 8 cards) | avoidable CPU during scroll/filter changes |
| No `useMemo` around editorial `computeNutrition` results | `:336-345` sorts once, but card props recompute each render | re-render cost |
| Discover memoizes per-card facts | `DiscoverScreen.tsx:52-73` | good |
| Zero images | no LCP image, tiny payload | LCP likely text-fast; visual goal unmet |
| Framer Motion on many cards | `Reveal` per card | acceptable, but watch low-end Android |

**VIS-03 (Medium):** memoize per-card facts on Home the way Discover already does.
Acceptance: scrolling Home does not recompute nutrition for unchanged recipes.

## 8. Verdict

| Area | Verdict |
| --- | --- |
| Design language coherence | **PASS** |
| Editorial typography | **PASS** |
| Photography | **NOT MET** (0/163) |
| Mobile layout at 390 | **PASS** (no overflow) |
| Touch targets | **PARTIAL** (3 undersized actions) |
| Keyboard/screen-reader basics | **PARTIAL** (no skip link, no focus management, one aria-hidden focusable) |
| Reduced motion | **PASS** |
| Performance evidence | **NOT MEASURED** (no Lighthouse/INP run in this phase) |
