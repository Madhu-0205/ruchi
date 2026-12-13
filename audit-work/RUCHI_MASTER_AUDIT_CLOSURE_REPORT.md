# RUCHI — Master Audit Closure Report

Phase A · read-only assessment · 27 November 2026

---

## 1. Work completed

Eight audit documents were produced under `audit-work/`:

1. `RUCHI_MASTER_PRODUCT_QUALITY_AUDIT.md` — architecture, cross-cutting findings, strengths,
   readiness.
2. `RUCHI_RECIPE_AND_FOOD_ACCURACY_AUDIT.md` — catalogue facts, ten findings (RFA-01…RFA-10).
3. `RUCHI_NUTRITION_AND_CALCULATION_AUDIT.md` — three-layer nutrition architecture, nine
   findings (NCA-01…NCA-09), regression matrix.
4. `RUCHI_INDIAN_CULINARY_AUTHENTICITY_AUDIT.md` — measured regional representation, six
   findings (ICA-01…ICA-06), region/claim framework.
5. `RUCHI_RECOMMENDATION_AND_GROCERY_INTELLIGENCE_AUDIT.md` — twelve-group feasibility table,
   nine findings (RGI-01…RGI-09), journey coverage.
6. `RUCHI_INDIAN_VISUAL_IDENTITY_AUDIT.md` — measured tokens, typography, screens,
   accessibility, six findings (IVI-01…IVI-06).
7. `RUCHI_MASTER_TRANSFORMATION_ROADMAP.md` — phases M0–M7, dependencies, acceptance
   criteria, testing strategy, risks, ten open decisions.
8. `RUCHI_MASTER_AUDIT_CLOSURE_REPORT.md` (this).

Nothing was implemented. No recipe, ingredient, schema, migration, dependency, environment
file, token, asset or configuration was modified.

---

## 2. Files inspected

**Data and types** — `src/lib/types/index.ts`; `src/lib/data/ingredients.ts`; `recipes.ts`;
`recipes-a.ts` … `recipes-j.ts`; `schemas.ts`; `diet.ts`; `taxonomy.ts`; `help.ts` (referenced
via tests).

**Engines** — `src/lib/engine/nutrition.ts`, `units.ts`, `match.ts`, `search.ts`, `parse.ts`,
`cooking-session.ts`, `cooking-navigation.ts`; `src/lib/food/recommendation-policy.ts`,
`allergens.ts`, `canonical-food.ts`, `identity-map.ts`, `nutrition-types.ts`,
`nutrition-integration.ts`, `nutrition-provenance.ts`, `measurement-resolver.ts`,
`unit-conversion.ts`, `edible-portion.ts`, `measurement-types.ts`, `catalog-migration.ts`.

**State and persistence** — `src/lib/store/index.ts` (inventory/preferences actions and
ownership paths), `screens.ts`, `scan-goals.ts`, `persistence/envelope.ts`,
`persistence/defaults.ts`, `persistence/migration.ts`, `persistence/storage.ts`.

**Scan and AI** — `src/lib/scan/confirm.ts`, `phase.ts`, `photo-access.ts`;
`src/lib/ai/schemas.ts`, `scan.ts`; `src/app/api/analyze-ingredients/route.ts` (via tests and
schemas).

**Recommendation surfaces** — `src/components/screens/HomeScreen.tsx` (filters, recommend,
editorial, hero), `KitchenScreen.tsx`, `DiscoverScreen.tsx`, `MealDetailScreen.tsx`,
`CookingMode.tsx` (step rendering, aria), `ProfileScreen.tsx` (allergy states),
`ScanScreen.tsx` (input, confirm); `RecipeCard.tsx`, `RecipeStory.tsx`, `FoodVisual.tsx`,
`ui.tsx`, `BottomNav.tsx`.

**Visual system** — `src/app/globals.css`, `src/app/layout.tsx`, `src/app/error.tsx`,
`global-error.tsx`, `not-found.tsx`.

**Notifications** — `src/lib/notifications/opportunities.ts`, `pipeline.ts`, `policy.ts`
(referenced).

**Repository** — `package.json`, `.gitignore`, `README.md` (skimmed), the `audit-work/`
inventory (roughly 170 pre-existing documents and screenshots, including the earlier Phase B
package), `docs/product/`.

---

## 3. Verification performed (exact results)

| Check | Result |
|---|---|
| `git branch --show-current` | `main` |
| `git rev-parse HEAD` | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| `git status --porcelain \| wc -l` at start | 300 |
| `npx tsc --noEmit` | exit 0 |
| `npx vitest run` | 93 files passed, 1 skipped; 1406 tests passed, 1 skipped; exit 0 |
| Data counts (`tsx`/`node` over the modules) | 163 recipes, 572 steps, 993 ingredient lines, 221 optional, 93 ingredients, 90 used, 0 dangling references, 37 incomplete recipes / 39 unresolved lines |
| Cuisine distribution | 17 distinct labels; "Indian" 70 (63 literal + 7 via `INDIAN`), zero Northeast/Telangana/Odisha/Goa labels |
| Telugu inventory | 22 `teluguName`, 1 Telugu-script ingredient alias, 9 romanised Telugu aliases, 1 wrong merge (`dosakaya`) |
| Nutrition drift (declared vs computed, 2 servings) | 0 recipes over 3 g protein / 40 kcal |
| Ingredient nutrient/price coverage | 93/93 prices; 58/93 fibre; 4 `pieceMass`, 12 legacy `avgPieceG` |
| Design tokens | 24 colour/shadow/motion tokens read; contrast ratios documented inline; no indigo |
| Fonts | `Inter` + `Fraunces`, both `subsets: ["latin"]` — no Indian-script face |
| `git diff --check` | run at closure (result in §5) |

**Every numeric claim in the eight documents comes from one of the commands above.** Claims
that could not be executed (rendered appearance, screen-reader behaviour, performance on
device) are explicitly marked unverified in the relevant document.

---

## 4. Limitations

- **No browser session.** No screen was opened, clicked or screenshotted in this phase.
  Visual conclusions are from tokens, class names and component code, plus the pre-existing
  screenshots in `audit-work/` (not newly reviewed at pixel level).
- **No device or assistive-technology testing.** Accessibility findings are code-level.
- **No runtime nutrition or matching measurements beyond module execution.** The engine was
  exercised through `tsx`, not through the UI.
- **No external culinary verification.** No recipe was checked against a cookbook, dataset or
  reviewer. All attribution statements are therefore "unverified" by definition.
- **No network, database, migration or deployment activity.** Supabase/Clerk/Gemini were not
  contacted.
- **Line anchors** are given where observed; where a function name is cited instead, it is
  because the anchor is the symbol rather than a stable line number.
- **`audit-work/` is untracked** in this repository's current state (as are all prior audit
  documents). Nothing was committed or staged; the documents exist on disk and are visible in
  `git status` as untracked files.

---

## 5. Repository integrity at closure

Recorded honestly, including pre-existing dirt that this phase did not touch:

- Branch and HEAD unchanged from the start of the session.
- Eight new untracked Markdown files, all under `audit-work/`.
- No tracked file modified by this phase; the pre-existing 293 modified/untracked entries
  (including `M docs/NOTIFICATION_LAYER.md`, `M src/...` application files and
  `?? supabase/migrations/0007_cooking_stats_dedupe.sql`) are exactly as they were found.
- `git diff --check` after the writes: **exit 0**, no whitespace errors.
- `git status --porcelain | wc -l`: **300 at start → 308 at closure**, a delta of exactly the
  eight documents listed in §1.
- `find src supabase scripts package.json next.config.ts .env.example -newermt "2026-11-27 19:30"`:
  **0 files** — no application source, migration, script or configuration file was touched.
- Total deliverable size: 1,903 lines across the eight documents.

---

## 6. Findings summary

**Critical (2):**

- MPQ-01 / RGI-03 — the allergy review gate is open at every caller that omits
  `allergyStatus`; unreviewed users receive personalised recommendations and notifications.
- RFA-02 / ICA-03 — `dosakaya` is merged into generic `cucumber`.

**High (9):**

- MPQ-02 / NCA-01 — universal spoon/cup/packet gram factors on 76% of ingredient lines.
- MPQ-03 / RFA-05 — three ingredient-resolution implementations.
- MPQ-05 / RGI-04–05 — no quantity model, no grocery intelligence.
- MPQ-07 / ICA-01 — no region model; 43% "Indian"; whole regions absent.
- MPQ-08 / NCA-04 — no per-row nutrition source; everything estimated/unreviewed.
- RFA-03 — 37 recipes cannot resolve all their ingredients to grams.
- RGI-02 — equipment/skill/goal cannot influence recommendations.
- ICA-02 — no provenance or claim state, so cultural claims are unbacked.
- ICA-04 / IVI-01 — Telugu is a caption (22 titles, 1 alias) with no Telugu font.

**Medium/Low:** recorded in the area documents (declared nutrition duplication, fibre
coverage, cost freshness, raw/cooked basis, step-text scaling, expiry not used in
recommendations, vision quantities discarded, emoji-only visuals, untested contrast, no
automated a11y tests, no URL routing).

**Verified strengths:** fail-closed allergen classification with success/failure tests;
per-nutrient availability with `—` instead of fake zeros; strict "you can cook this" gate with
substitutions quarantined; 572/572 steps with done-cues; honest scan confirmation boundary;
versioned owner-partitioned persistence; a genuinely Indian editorial design system;
typecheck and 1406 tests green.

---

## 7. Unresolved decisions

Ten decisions are open in the roadmap §6 (D-A … D-J): allergy-gate semantics, quantity
authority, nutrition dataset, photography strategy, region depth, grocery scope, Telugu
matching, the "Indian" label, seasoning in totals, and the fate of declared nutrition.

None was silently decided. Where a leaning exists it is written as a recommendation, not a
decision.

---

## 8. Recommended next phase

**M0 — Trust closure**, and only M0: close the allergy gate by construction, unify ingredient
identity, correct `dosakaya`, and add the four missing regression tests. It is small, it
removes the only Critical safety defect found, and every later phase depends on it.

Phase B0.8.9 (the independent safety approval gate) remains a separate prerequisite and was
not analysed, modified or advanced in this phase. Any future implementation must pass it
independently; nothing in these documents should be read as approval.
