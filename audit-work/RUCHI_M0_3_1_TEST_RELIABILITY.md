# RUCHI M0.3.1 — Test reliability report

Date: 8 December 2026

## Commands actually run

| Command | Result | Exit |
| --- | --- | --- |
| `npx tsc --noEmit` | no diagnostics | 0 |
| `npx next lint` | “No ESLint warnings or errors” (Next 15 deprecation notice only) | 0 |
| `npx vitest run` | 100 test files passed, 1 skipped; **1,551 passed, 1 skipped** (1,552) | 0 |
| `npx vitest run src/lib/branding.test.ts` | 20/20 pass | 0 |
| `npx next build` | compiled, 10/10 static pages generated, route table emitted | 0 |
| `bash supabase/tests/verify-0009.sh` | 41 PASS, 0 FAIL | 0 |
| `curl` against dev server | `/` 200; `/food/*.jpg` 200; `_next/image` 200 | 0 |

Full-suite duration: ~7.4 s. Vitest reports 101 workers; the suggested `isolate: false` speed-up was not applied because the suite is already quick and per-file isolation is the safer default.

## Deterministic engines covered

- `src/lib/household/__tests__/household.test.ts` — 18/18. Includes the brief’s mandatory case: 4 people × 75 g × 30 days = 9 kg, stock 2 kg, missing 7 kg, 5 kg packs at ₹300 → 2 packs, ₹600, closing 3 kg. Also 600 g + 0.7 kg − 500 g = 800 g at ₹40/kg = ₹32; budget ₹2,000 − ₹650 − ₹1,500 = ₹150 overspend; unknown price/stock; pack optimisation; quick-bill discount; meal aggregation.
- `src/lib/household/__tests__/planner.test.ts` — 9/9. Natural-language parsing, deterministic generation, budget trimming.
- Existing cooking, nutrition, cost, allergy, recommendation, Ask RUCHI and branding suites remain in the run.

## Database verification

`supabase/tests/verify-0009.sh` creates a throwaway local database, applies `0001`→`0009` in order, and asserts:

- 0009 applies cleanly and is idempotent;
- all 10 household tables have RLS enabled, 4 owner policies, and no `anon` grant;
- unknown pantry quantity stays `NULL`;
- one pantry row per `(user, ingredient)`;
- duplicate purchase key, duplicate expense key and duplicate meal slot are rejected;
- user B cannot read or write user A’s rows;
- `anon` is refused at the privilege layer;
- the 0001 identity tables still exist.

## Reliability notes

- The two failures found in the full run were real expectation drift after the intentional palette change and the Home logo swap. They were fixed in source/tests, not silenced. No `eslint-disable`, `@ts-ignore`, skipped test or weakened assertion was added.
- One test was already skipped before this pass and remains skipped; it is not counted as a pass.
- Lint initially flagged conditional hooks in `CookingMode` after voice state was added. The state was moved above the early returns; lint is now clean. A purity warning for `Date.now()` was fixed by moving the clock read into a module-level function.
- `next lint` is deprecated in Next 16; the project still uses it successfully today.

## Unverified

- No hosted Supabase run, no live Gemini call, no browser end-to-end runner (Playwright/Cypress) in this pass.
- The production build was re-run after the final middleware and Home cost changes: exit 0, 10/10 static pages. The later responsive pass changed only Tailwind class strings; `tsc --noEmit` and `next lint` were re-run after it (both 0), and the affected screens were inspected at 360/390/430/768/1024/1440/1920 px. The production build was not re-run a second time for class-only changes.
