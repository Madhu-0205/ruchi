# RUCHI — Stage D Regression Report

Date: 2026-12-22
Status: **PASS for code/tests/build; PARTIAL for browser; NOT VERIFIED for live API/auth E2E**

## 1. Commands and results

| Check | Command | Result | Evidence |
|---|---|---|---|
| TypeScript | `npm run typecheck` (`tsc --noEmit`) | **PASS** (exit 0) | No diagnostics |
| Lint | `npm run lint` (`next lint`) | **PASS** (exit 0) | No ESLint warnings or errors |
| Focused Stage D tests | `npx vitest run src/lib/data/__tests__/stage-d.test.ts` | **PASS** (6/6) | Role, aliases, allergens, serving scaling, nutrition completeness |
| Full regression | `npx vitest run` | **PASS** | 117 test files passed, 1 skipped; 1710 tests passed, 1 skipped |
| Production build | `npm run build` (`next build`) | **PASS** (exit 0) | 11/11 static pages generated; routes compiled |
| Dev server | `npm run dev -- -p 3100` on 127.0.0.1 | **PASS** | Ready; HTTP 200 `/` |
| Browser | Local Chromium preview | **PASS (partial)** | Cookbook search and new recipe detail rendered; see below |
| Live API scan | real image → Gemini recommendation | **NOT VERIFIED** | Not run; no 37 images; no authenticated live scan claim |

The one skipped test is the existing `src/lib/ai/__tests__/live-inference.smoke.test.ts` (environment-gated live smoke test); it was skipped, not failed or hidden.

## 2. Regression coverage verified

- Unique recipe IDs and 210 catalog count; 5 held Kulfi IDs absent.
- All ingredient references resolve; 144 ingredients, unique IDs, aliases present.
- Fruit-salt alias correction: ENO/fruit salt resolve to `fruit-salt`; baking soda remains `baking-soda`; existing `dhokla` keeps `baking-soda`.
- All new ingredients have explicit allergen profiles; legacy `dosakaya` remains fail-closed.
- Allergen policy and diet policy tests pass; fail-closed review state preserved.
- Serving scaling: new recipes scale from recipe-specific baselines; existing 173 stay at 2; 1/2/3/4/6 serving calculations checked for new recipes.
- Grocery/planner unit tests pass with baseline-aware grocery requirement.
- Declared nutrition matches deterministic engine where complete; full suite reports 210 complete recipes.
- Tags are derived from engine facts; high-protein tag requires ≥20 g calculated protein.
- No step duration exceeds recipe total time; all steps have done-cues.
- No new recipe uses unsupported “pressure cook” or “shallow-fry” language without safety (none use those phrases; oil safety notes added where frying).
- Role filtering tests pass for primary recommendations; planner and Home shelves filter small roles; search and detail remain accessible.
- Image assets: existing 175 WebP files and 173 manifest entries unchanged. New images are missing; not represented as present.
- Production build passes despite missing new images because FoodVisual has a fallback.

## 3. Browser verification detail

- Opened `http://127.0.0.1:3100/` in the Local browser tab.
- Cookbook search for “Paneer Bhurji Rice” returned the new `Paneer Bhurji Rice & Cucumber Raita` result among expected matches.
- Opened the new recipe detail: rendered name, Lunch category, 30 min, 29 g protein, 637 kcal, ₹64/serving, serving selector, recipe basis (2 servings), estimated yield, scaled ingredient amounts, equipment, allergy fail-closed notice and frozen cooking button.
- No console errors or failed network requests were observed in the checked logs; only Next.js Fast Refresh logs appeared.
- No new image rendered (missing asset); the existing placeholder fallback rendered correctly.
- Not verified: opening every new recipe, cooking-step completion under confirmed auth, mobile/responsive layouts, or image scan journey.

## 4. Live API / authentication verification

- No authenticated image-to-recommendation journey with real Gemini analysis was run.
- No claim is made that live Gemini vision or authenticated end-to-end flow was verified.
- No mock or relay result is presented as live verification.
- No environment variables, auth configuration, paid services, dependencies or database migrations were changed.

## 5. Unresolved issues

1. 37 missing new recipe images (image generator unavailable).
2. Live image-to-recommendation and authenticated cooking-flow verification not performed.
3. New ingredient density/piece-mass evidence not added because migration 0012 seed parity is enforced and migrations were out of scope.
