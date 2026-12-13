# RUCHI — Product Experience Roadmap (Phase A proposal)

**Date:** 2026-11-12
**Constraint:** build on the existing stack and verified food foundation. Nothing here is
implemented yet; Phase B (architecture/design) must be reviewed before code.

---

## 1. Sequencing principle

Trust first, then the kitchen, then the appetite, then the architecture. A beautiful home
screen over an unsafe recommendation engine is worse than a plain one. Waves 1–2 are
correctness work; 3–4 are the premium experience; 5 is verification.

## 2. Wave 1 — Trust and safety (blocking)

| Work | Findings | Acceptance |
| --- | --- | --- |
| Allergy model + editor + hard filter across every surface | EX-01 | zero allergen recipes in any recommendation/search/route; test enumerates surfaces |
| Apply diet to Home editorial and all rails | EX-03 | vegetarian user sees zero non-veg ids anywhere on Home |
| Confirmation + undo for kitchen clear | EX-09 | no single-tap data loss |
| Batch vs per-serving consistency in history | DAT-01 | a 4-serving cook reads correctly everywhere |
| Honest price qualifiers + date | DAT-03 | every ₹ has "est." and a source date |

Dependencies: none beyond existing store. Risk: allergy alias mapping needs care (93
ingredients, 350 aliases); start with explicit allergen ingredient ids + derived tags.

## 3. Wave 2 — Kitchen that behaves like a kitchen

| Work | Findings | Acceptance |
| --- | --- | --- |
| Inventory quantities/units/price/purchase date | EX-05 | 500 g paneer minus 200 g leaves 300 g |
| Append-only adjustment ledger | EX-05/06 | one row per manual change and per confirmed cook |
| Confirmed deduction on completion, partial consumption, undo | EX-06 | no deduction on view or mid-cook exit; exactly once |
| Expiry surfaced in Home + Kitchen with counts | — | expiry section reflects real dates |

Dependencies: persistence envelope migration; Supabase schema for signed-in users.
Risk: offline/local-first merge conflicts → use per-item revision + last-write-wins with
ledger rows, never a silent overwrite.

## 4. Wave 3 — Make it make you hungry

| Work | Findings | Acceptance |
| --- | --- | --- |
| Photography pipeline: per-recipe images, credits, derivatives | EX-02 | published recipes have matching images; CLS 0 |
| Image-content audit (dish vs photo) | EX-02 | zero unexplained mismatches |
| Fallback art direction (current FoodVisual) for missing images | EX-02 | consistent card heights |
| Ingredient preparation states | EX-12 | every line can show "finely chopped" |
| Prep/cook/rest time split | EX-11 | totals equal sums; cards and detail agree |
| Meal-slot home | EX-07 | time-of-day shelf correctness |
| Batch nutrition toggle | EX-13 | per-serving and batch from one calculation |

Dependencies: image sourcing/licensing is the long pole; start with 30 high-traffic dishes.
Risk: AI-generated food images can misrepresent a dish — reject obvious artifacts.

## 5. Wave 4 — Architecture and personalization

| Work | Findings | Acceptance |
| --- | --- | --- |
| Real routes + history + deep links | EX-04 | refresh/back/share work; recipe URL renders directly |
| Feedback loop ("more like this") with transparent store | EX-19 | changes next ranking; inspectable |
| Equipment filtering | EX-10 | oven-less user never sees oven-only recipes |
| Serving labels honest ("4" not "4+") | EX-17 | label equals behaviour |
| Tone pass on all content pools | EX-15 | no violent/shaming language |
| Scan guest path or explicit expectation | EX-16 | no dead end for guests |

## 6. Wave 5 — Verification and polish

| Work | Acceptance |
| --- | --- |
| Full Phase D journey suite (18 scenarios) | 18/18 with screenshots |
| Performance measurement (LCP/INP/CLS at p75) | targets met or documented |
| Accessibility audit (axe + keyboard + screen reader) | zero critical defects |
| Home render memoization | no redundant nutrition work while scrolling |
| Skip link + focus management | keyboard journey complete |

## 7. Explicit non-goals

- No new nutrition engine, no parallel food identity, no new AI provider.
- No streaks, social feed, gamification or tracking beyond existing local analytics.
- No data migration without a reviewed plan; no production DB change in audit/design phases.

## 8. Order of delivery

Wave 1 → Wave 3 (parallel start on photography sourcing) → Wave 2 → Wave 4 → Wave 5.
Photography sourcing has the longest lead time and should begin during Wave 1 even though
its UI lands in Wave 3.
