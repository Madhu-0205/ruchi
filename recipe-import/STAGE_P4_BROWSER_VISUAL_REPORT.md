# STAGE P4 — BROWSER VISUAL REPORT

Date: 2026-12-26
App served from the production build (`npm run build`, then `next start` on `http://127.0.0.1:3100`, Next.js 15.5.28).
Browser: the local Chromium browser panel on this computer. No auth bypass, no profile edit, no data edit was made.

## 1. Browser image load check (all 20 new images)

Loaded each `/food/<id>.webp` in the page with `Image()` and read `naturalWidth × naturalHeight`:

**20 / 20 loaded at 1184 × 880** — `meaty-egg-cups`, `butter-garlic-herb-chicken`, `lemon-fried-chicken`, `coconut-fried-chicken`, `walnut-honey-chicken`, `chicken-breast-drumstick-leaves`, `chicken-mince-carrot-balls`, `garlic-chilli-chicken`, `chicken-bhuna-masala`, `tandoori-chicken-pasta`, `chicken-noodle-soup`, `peanut-dhaniya-anda-masala`, `fried-salmon-potato-salad`, `soya-potato-patties`, `soya-pav-bhaji`, `chickpea-masala-rice`, `paneer-cheese-grill-sandwich`, `chocolate-protein-porridge`, `chocolate-chia-pudding`, `peanut-butter-choc-chip-balls`. Status: **PASS**.

Network log showed `/_next/image?url=%2Ffood%2Fsoya-potato-patties.webp…`, `soya-pav-bhaji.webp`, `chocolate-protein-porridge.webp`, `paneer-cheese-grill-sandwich.webp` and other recipe images returning HTTP 200. No failed image request was seen in the captured log.

## 2. Surfaces checked

| Surface | Viewport | What was checked | Result | Status |
|---|---|---|---|---|
| Home | 1440 × 900 | Screenshot viewed. New images and cards render: High-Protein Chocolate Porridge (36 g est. protein / 423 est. kcal / ₹100 est., 10 min, alt matches), Paneer Cheese Grill Sandwich (23 g / 430 / ₹47, 12 min, alt matches). Thali, sections, titles and estimates intact. | No broken image, text overlap or layout break | PASS |
| Home | 390 × 844 | Screenshot viewed (top) + DOM: `innerWidth 390`, `scrollWidth 390` (no horizontal scroll), 31 images, 0 failed. Two new cards (porridge, grill sandwich) render at 356 × 267 CSS px, 4:3, from Next image at w=390. Mobile bottom nav visible. | No overflow, no failed image | PASS |
| Home | 430 × 932 | DOM: `innerWidth 430`, `scrollWidth 430`, 31 images, 0 failed. Screenshot frame was stale (browser tab hidden), so the 430 visual layout was not viewed. | No overflow, no failed image | PASS (DOM) / **NOT VERIFIED (visual)** |
| Home | 768 × 1024 | Screenshot viewed. Single-column card layout, images load, tags, times and estimates render without overlap. DOM: `scrollWidth 768`, 31 images, 0 failed. | Clean layout | PASS |
| Cookbook / Discover | 1440 × 900 | Screenshot viewed. "The cookbook" screen, Chapters/Shelves tabs, search field, filter button. Search for "Soya pav bhaji" → 17 dishes; Soya Pav Bhaji card shows the new image, 25 min, 30 g est. protein / 467 est. kcal / ₹42 est., 10 missing, title present, no Telugu line (telugu is `""`, not guessed). | Correct image, title, times, estimates | PASS |
| Search (inside Cookbook/Discover) | 1440 × 900 | Query "soya pav bhaji" returns the new recipe first with its image and no fallback placeholder. | Works | PASS |
| Recipe detail (`soya-pav-bhaji`) | 1440 × 900 | Screenshot viewed. Hero image served via `/_next/image?url=%2Ffood%2Fsoya-pav-bhaji.webp&w=3840&q=88` at 4:3 (no visible crop damage); wrapper `aria-label` matches the manifest alt; title, description, "Prep 10 min · Cook 15 min · Total 25 min", 30 g protein, 467 kcal, ₹42/serving, Vegetarian, servings 1/2/3/4/6, ingredient list and later sections render. | Correct image, crop, title, times, estimates, servings | PASS |
| Meal planner | 1440 × 900 | Screenshot viewed. "Meal planner" screen, plan prompt, suggestion chips, range tabs, cost/protein/budget zero state and empty state render. | Screen renders | PASS (empty state) |
| Meal planner — populated plan | — | No plan was created (that would call the AI planner and change state). | Not exercised | **NOT VERIFIED** |
| Cooking mode | — | "Start cooking" is shown disabled/faded on the recipe detail page. Banner: "Allergy compatibility hasn't been established for this dish because your allergy preferences need review. You can inspect the recipe, but cooking stays blocked until you confirm them in Profile → Allergies." | Blocked by the existing allergy-review state; not bypassed | **NOT VERIFIED** |
| Fallback (`FoodVisual` text-led fallback) | — | No recipe fallback appeared because all 230 recipes now resolve to an image. Unregistered-id fallback not exercised in the browser. | Not triggered | PASS (no fallback needed) / **NOT VERIFIED (unregistered-id fallback in browser)** |
| Console / network errors | — | Network log for image requests was checked (above). A full console error sweep was not completed. | — | **NOT VERIFIED (full console sweep)** |

## 3. Notes and limits

- The browser tab was hidden for part of the session and one navigation was interrupted by human input. The 430 screenshot came back stale, and Cookbook/Recipe detail were not re-checked at 390 after that. Mobile checks therefore cover Home at 390 by screenshot and Home at 390/430/768 by DOM measurements.
- No allergy profile was changed and no auth bypass was used. Cooking mode stays blocked until the owner confirms allergies in Profile → Allergies.
- Nothing in this report claims physical cooking verification. All nutrition and cost values are estimates shown by the app.

## 4. Summary

Desktop (1440) Home, Cookbook/Discover, Search and a full recipe detail page: PASS. Mobile Home at 390 and 768: PASS. 430/768 DOM checks: PASS. Cooking surface and populated meal planner: NOT VERIFIED (state-blocked / not exercised). Full console sweep: NOT VERIFIED.
