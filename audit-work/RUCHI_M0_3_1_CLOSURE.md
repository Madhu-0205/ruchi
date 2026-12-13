# RUCHI M0.3.1 — Closure report

Date: 8 December 2026
Decision: **Conditional pass for local delivery.** All local engineering gates pass. Live AI, hosted auth and physical-device checks remain open and are listed below; none of them is claimed as verified.

## Delivered in this transformation

| Phase | Delivered |
| --- | --- |
| 1 | Ask RUCHI inspected (sheet, scroll lock, kitchen context, Telugu/Roman-Telugu suggestion, allergy gate); four M0.3.1 reports written. |
| 2 | Warm ivory/espresso/terracotta/leaf palette, editorial display type, real food photography, logo restored in the masthead, no generic dashboard chrome. |
| 3 | Home rebuilt: greeting, one-line Ask, scan, rotating thali, first-run vs returning copy, today’s plan, 15-minute/₹100/protein shelves, budget, recommended, recently cooked, saved. |
| 4 | Kitchen is a real pantry: categories, quantities (or explicitly unknown), low stock, expiry, storage, price, minimum stock, notes, add/edit/delete, history/undo, legacy migration. |
| 5 | Standalone grocery calculator with Quick bill / Family month / Meal plan, sticky live receipt, pack pricing, budget, overspend, unknown prices kept unpriced, save/duplicate/print/CSV/copy/share/WhatsApp, confirmed purchase updates pantry, spend and budget once. |
| 6 | Planner for today/7 days/month/custom, four slots, guests, locks, leftovers, outside meals, generated plan priced and converted to one grocery list. |
| 7 | Discover is a 14-chapter cookbook with Shelves alternative, search, filters, photos, availability, servings, nutrition, cost, save, plan, groceries and cook. |
| 8 | Build-your-own thali with dish selection, portions, servings, totals and missing groceries; fully button-driven. |
| 9 | Scanner keeps uncertain rows, manual correction, quantity confirmation, retry, permission messaging; confirmed rows now also enter the pantry. Recommendations label ready/check/missing/shopping and enforce allergies. |
| 10 | Cooking mode: named timers, wake lock, read-aloud with Telugu voice preference, push-to-talk commands, step help, confirmed pantry deduction (idempotent key), leftovers. |
| 11 | Profile budget/expense panel with category split, projection, per-meal/per-person cost and month comparison; preferences for household, diet, allergies, skill, equipment, budget, spice, dislikes. |
| 12 | Migration `0009_household.sql`: 10 tables, RLS everywhere, idempotent purchases/expenses/events, nullable unknown quantities; no existing data altered. |
| 13 | Inspected at 320, 360, 390, 430, 768, 1024, 1440 and 1920 px; no root overflow at any width. Fixed a clipped recipe-card arrow and a clipped Cooking Mode top bar. |
| 14 | 1,551 tests pass, typecheck/lint/build pass, database verification passes, README updated, after-screenshots captured. |

## Evidence

- `npx vitest run` — 100 files passed, 1 skipped; 1,551 passed, 1 skipped.
- `npx tsc --noEmit` — 0.
- `npx next lint` — 0.
- `npx next build` — 0, 10/10 static pages.
- `bash supabase/tests/verify-0009.sh` — 41 PASS, 0 FAIL.
- Screenshots: `audit-work/after-home-1440-final.png`, `after-home-320.png`, `after-home-390.png`, `after-grocery-1440.png`, `after-grocery-390.png`, `after-planner-1440.png`, `after-planner-390.png`, `after-cooking-390.png`, `after-kitchen-1440.png`, `after-cookbook-1440.png`, `after-profile-1440.png`, `after-recipe-detail-1440.png`, `after-ask-ruchi-1440.png`.
- Before images already in the repository: `00-home-initial.png`, `discover-desktop-1280.png`, `kitchen-desktop-1280.png`, `meal-desktop-1280.png`, `profile-desktop-1280.png`.

## Responsive verification (8 December 2026)

Measured in the live preview after the final fixes. At each width, every screen below was opened through its real navigation path and checked for `documentElement.scrollWidth > innerWidth` and for text clipped by an `overflow: hidden/clip` box.

| Width | Home | Cookbook | Planner | Groceries | Kitchen | Profile | Ask RUCHI |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 360 | pass | pass | pass | pass | pass | pass | panel fits, input visible |
| 390 | pass | pass | pass | pass | pass | pass | panel fits, input visible |
| 430 | pass | pass | pass | pass | pass | pass | panel fits, input visible |
| 768 | pass | pass | pass | pass | pass | pass | panel fits, input visible |
| 1024 | pass | pass | pass | pass | pass | pass | panel fits, input visible |
| 1440 | pass | pass | pass | pass | pass | pass | panel fits, input visible |
| 1920 | pass | pass | pass | pass | pass | pass | panel fits, input visible |

- Root scroll width equalled the viewport at every width and on every screen; no horizontal page overflow.
- Below 1024 px the primary bar shows Home / Discover / Scan / Kitchen / Profile. Cookbook is “Discover”; Grocery and Planner are reached from Home’s Grocery calculator and Plan the week actions (both were opened that way for the measurements).
- The mobile screenshots include a wide blank margin on the right that is a capture-canvas artifact, not layout: `body`, `main` and the bottom nav each measured exactly 390 px wide in the DOM.

## Open items (not verified)

1. Live Gemini vision and Ask answers with a real key/session.
2. Hosted Supabase: sign-in, callback, sync, account switch, 401 recovery.
3. Real microphone voice commands and Telugu speech recognition quality.
4. OS print/PDF/native share/WhatsApp dialogs.
5. TalkBack/screen-reader traversal, Android hardware keyboard, Capacitor safe areas on a device.
6. Lighthouse performance/accessibility scores (not run; no score claimed).
7. ~~Production build re-run after the final middleware/Home cost fix.~~ Done: final `next build` exit 0, 10/10 static pages, after all edits.

## Recommendation

Ship the local build for review. Run the open items on a staging deployment with real credentials before calling the release production-ready. No unverified item should be described as working.
