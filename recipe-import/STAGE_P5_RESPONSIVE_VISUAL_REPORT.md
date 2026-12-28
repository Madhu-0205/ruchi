# STAGE P5 — RESPONSIVE VISUAL REPORT

Date: 2026-12-26
App: `http://127.0.0.1:3100/` (production build, Next.js 15.5.28).
Browser: local Chromium browser panel on this computer. Screenshots were viewed directly; DOM measurements were used only as a supplement.

## 1. Viewport results

| Surface | 390 × 844 | 430 × 932 | 768 × 1024 | 1440 × 900 |
|---|---|---|---|---|
| Home | **PASS** — screenshot viewed: mobile layout, thali, search form, chips, bottom nav; `scrollWidth 390`; 31 images, 0 failed | **PASS** — screenshot viewed at 430 (session start) + DOM `scrollWidth 430`, 31 images, 0 failed | **PASS** — screenshot viewed: clean single-column layout, sections and cards; `scrollWidth 768`, 31 images, 0 failed | **PASS** — screenshots viewed (P4 and P5): full layout, cards, estimates |
| Discover / Cookbook screen | **PASS** — screenshots viewed (top and Breakfast cards): heading, "Chapters/Shelves", notice banner, chapters chips, cards with images, 10 min / 15g EST. PROTEIN / 249 EST. KCAL / ₹17 EST., "3 missing"; `scrollWidth 390`, 50 images, 0 failed | Not screenshotted (DOM: no overflow at 430 in earlier pass) — **NOT VERIFIED (visual)** | Not screenshotted — **NOT VERIFIED (visual)** | **PASS** — screenshots viewed (top; scrolled to Breakfast cards). 15 chapters, 50 images, 0 failed. `Breakfast` heading sits at y≈1011 below the chips; content is present, only below the first viewport |
| Search ("paneer") | Not screenshotted — **NOT VERIFIED (visual)** | — | — | **PASS** — screenshot viewed: query typed, "RESULTS FOR “PANEER” 29 dishes", first cards with images and estimates; 0 failed images |
| Recipe detail | **PASS** — screenshot viewed (Masala Omelette): allergy banner, 4:3 hero image, Telugu name, title, description, block, times/estimates; `scrollWidth 390`, 0 failed images. (Paneer Bhurji / Soya Pav Bhaji details also checked in DOM at 390/1440) | Not screenshotted — **NOT VERIFIED (visual)** | Not screenshotted — **NOT VERIFIED (visual)** | **PASS** — screenshots viewed (Paneer Bhurji): hero image, banner, title, Telugu, description, 15 min · 22g protein · ₹49/serving · Vegetarian, estimate bar, servings control. Serving 1 → 4 changed kcal 438 → 412 and kept protein 22 g, time 15 m, cost ₹49, with the selected pill moving |
| Cookbook (printable `/cookbook`) | Not screenshotted — **NOT VERIFIED (visual)** | — | — | **PASS** — screenshot viewed: RUCHI One-Pan Kitchen, contents with 3 sections and 10 dishes, images; 10 images, 0 failed |
| Profile | **PASS** — screenshot viewed: "Your profile", empty cooked state, Household money (₹8,000 / ₹0 / ₹8,000), sign-in entry "Sign in or create an account", allergy review prompt | — | — | Same screen reachable (top nav) — not re-screenshotted |
| Meal planner | — | — | — | **PASS (empty state)** — verified in Stage P4 screenshot; no plan created. Populated plan **NOT VERIFIED** |
| Ingredient scan | — | — | — | **NOT VERIFIED** — requires normal sign-in + completed allergy review; not bypassed |
| Confirmation screen | — | — | — | **NOT VERIFIED** — requires a real scan result |
| Recommendations (live) | — | — | — | **NOT VERIFIED** — no live scan; automated engine checks PASS |
| Cooking mode | — | — | — | **NOT VERIFIED** — `Start cooking` disabled by the unconfirmed-allergy gate; blocked state itself is visible and explained on detail pages |

## 2. Console and network review

- **Console messages:** `preview_debug logs` returned **no console messages** (no errors, no warnings captured) during the Home → Cookbook → Search → Recipe detail session.
- **Network:** all script, font and image requests returned HTTP 200 or 304, **except** a batch of in-flight `/_next/image` requests that ended with `FAILED: net::ERR_ABORTED` during navigation/size changes (e.g. `tomato-omelette.webp?w=384`, `paneer-rice-bowl.webp?w=750`). The same assets were requested at other widths and returned 200. No HTTP 4xx/5xx response was observed. These are cancelled requests during page transitions, not missing assets.
- **Image failures:** 0 images with `naturalWidth === 0` on every surface checked.
- **Horizontal overflow:** none, at 390, 430, 768, 1440.

## 3. Observations (not fixed)

1. **Minor content mismatch (legacy):** `masala-omelette` description says "The 8-minute breakfast that never misses." while its listed total time is 10 min. Pre-existing; reported for owner decision.
2. **Touch target sizes:** several controls are below 44 px in height — suggestion chips (32 px tall), "Scan" (35 px), "Browse cookbook" text link (19 px) at 768. Width is sufficient; no overlap observed. Reported as a minor accessibility observation; no redesign performed.
3. **Above-the-fold density:** on Desktop Cookbook, the chapter heading starts at y≈1011 below the header/chips area, so the first viewport is header/controls only. Content is present (no layout bug), but the first cards need a scroll.
4. **Layout shift and loading-state behaviour** were not instrumented (no CLS measurement, no slow-network throttling). **NOT VERIFIED.**

## 4. Result

390: Home, Discover, Recipe detail, Profile PASS (screenshots). 768 and 430: Home PASS (screenshots); other screens verified by DOM/no-overflow only (visual NOT VERIFIED at 430/768). 1440: Home, Discover, Search, Recipe detail, printable cookbook PASS. Protected surfaces (scan, confirmation, live recommendations, cooking mode, populated planner) are **NOT VERIFIED** pending owner sign-in and allergy review. No redesign was made.
