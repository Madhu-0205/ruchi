# RUCHI — Phase 1A.3.1 Cooking Mode Remediation Report

**Date:** 11 November 2026  
**Scope:** Cooking-mode step navigation defect only  
**Branch:** `main`  
**HEAD:** `9bb67bd0226d3d258589e26681e07a724ae04eb1`  
**Verdict:** **PASS — step counter and instruction body remain synchronized**

---

## 1. Root cause

The cooking step body was wrapped in:

```tsx
<AnimatePresence mode="wait">
  <motion.div key={stepIndex} {...stepTransition}>
```

`mode="wait"` deliberately holds the incoming step until the outgoing step's exit animation completes. If that exit lifecycle is delayed or does not complete, the previous step remains mounted or the content region is empty while the counter, which reads `stepIndex` directly, has already advanced. That is exactly the audit evidence: the counter showed Step 2/3 or Step 4/4 while the body retained step 1 or rendered blank.

The defect was not in the step data, step indexing, the cooking-session engine, or completion state. No stale closure or incorrect array selection was found. The counter and body both derived from `stepIndex`; the wait-mode transition was preventing the body from committing.

The same wait-mode gate existed at the app-shell level in `SafeArea.tsx`. During browser verification with the document hidden, animation frames were paused, so no screen transition completed and every navigation control appeared dead. Because entering cooking mode is itself a screen transition, that gate was a direct dependency of this remediation and was corrected in the same way: the incoming screen mounts immediately and the old screen may finish exiting without blocking it.

---

## 2. Files changed

### Modified

- `src/components/screens/CookingMode.tsx`
  - Removed `AnimatePresence mode="wait"` around the keyed step body.
  - Step body is now a directly keyed `motion.div`; each step mounts immediately.
  - Uses `StepInstruction` for the visible title and scaled instructions.
  - Next/Back use clamped navigation helpers.
  - Recipe changes reset to the correct initial step; only a pause for the same recipe resumes.

- `src/components/SafeArea.tsx`
  - Removed `mode="wait"` from the screen-level `AnimatePresence`.
  - Screen content is no longer held behind an exit animation. This is the same correctness rule as the step body and was required for navigation to work reliably.

### Added

- `src/lib/engine/cooking-navigation.ts`
  - `nextCookingStep`, `previousCookingStep`, `initialCookingStep`.

- `src/components/cooking/StepInstruction.tsx`
  - Pure rendered title and serving-scaled instruction body. No transition state.

- `src/lib/engine/__tests__/cooking-navigation.test.ts`
  - Next, Back, bounds, rapid sequences, empty/single-step recipes, resume/reset semantics.

- `src/components/__tests__/cooking-step-instruction.test.ts`
  - Actual rendered markup for every step of Cheese Maggi and Masala Egg Sandwich, including final-step non-empty content and 3-serving scaling.

No recipes, nutrition calculations, database, auth, persistence architecture, dependencies or deployments were changed.

---

## 3. Behaviour after the fix

1. Counter and body use the same `stepIndex`.
2. Next advances exactly one clamped step.
3. Back returns exactly one clamped step.
4. Rapid repeated clicks cannot move outside the valid range.
5. Each step renders its own title and instruction text.
6. The final step renders non-empty instructions and the completion action.
7. The old body cannot remain mounted or render blank behind a waiting exit.
8. Changing recipes starts at step 0 unless a pause exists for that exact recipe.
9. Existing timers remain keyed to the current step; browser pause/resume was rechecked.
10. Early exit still records no completion.
11. Completion remains guarded by the existing synchronous one-shot guard.
12. No recipe-specific hardcoding was introduced.

---

## 4. Tests added

Focused tests: **18 passed**

- `cooking-navigation.test.ts` — 5 tests
- `cooking-step-instruction.test.ts` — 4 tests
- Existing `cooking-session.test.ts` — 9 tests

Regression specifics:

- First step renders its own title and body.
- Every step of both audited recipes renders a distinct, non-empty body.
- Cheese Maggi step 2 renders “Cheese, off heat” and not “Cook the noodles”.
- Cheese Maggi final step renders “Serve hot” and its final instruction.
- Masala Egg Sandwich final step renders “Build it” (also verified in the browser).
- Serving scaling appears in the rendered body (`4½ eggs` at 3 servings).
- Multiple Next and Back actions stay within bounds.
- Rapid repeated Next/Back sequences remain monotonic and valid.
- Mismatched paused recipe resets to step 0; matching pause resumes and clamps.
- Early exit never records completion.
- Completion guard claims only once, including rapid repeated claims.

Tests assert rendered static markup, not only state values. Full interactive state transitions were additionally exercised in the browser because no DOM testing library (`jsdom`, `react-test-renderer`, Testing Library, `happy-dom`) is installed, and dependency installation was prohibited.

---

## 5. Browser verification

Environment: local Chromium Preview, `http://localhost:3000`, Next.js 15.5.28, guest store.

| Check | Result |
|---|---|
| Cheese Maggi step 1 | **PASS** — Step 1 of 3, “Cook the noodles” |
| Cheese Maggi step 2 | **PASS** — Step 2 of 3, “Cheese, off heat” with its own body |
| Cheese Maggi step 3 | **PASS** — Step 3 of 3, “Serve hot” with final body and completion action |
| Back from step 3 | **PASS** — Step 2 of 3, “Cheese, off heat” |
| Early exit at step 2 | **PASS** — returned to detail, no cooking screen; completion record was not created |
| Masala Egg Sandwich rapid Next | **PASS** — Step 4 of 4, “Build it”, full instruction body, completion action present |
| Masala timer | **PASS** — started at 2:00, read 1:55 after ~2.2 s, Pause left it stopped |
| Completion action visibility | **PASS** — present on the final step of both recipes, absent from earlier-step checks |
| Recipe entry | **PASS** — fresh Masala cook started at Step 1 of 4 |

The browser document was `visibility: hidden` during part of the pass. Before the shell correction, Framer Motion's wait-mode exit never completed in that state and all navigation appeared dead. After removing the wait gate, real delivery of navigation, Next, Back, Exit, timer and card actions worked in the same environment.

---

## 6. Verification results

| Command | Exit | Result |
|---|---:|---|
| Focused cooking tests | 0 | 18 passed |
| `npx vitest run` | 0 | **977 passed, 1 skipped** (79 files passed, 1 skipped) |
| `npx tsc --noEmit` | 0 | No TypeScript errors |
| `npx eslint src` | 0 | No lint errors |
| `npm run verify:store` | 0 | No drift detected; 66 state members, 517 reads |
| `npm run build` | 0 | Production build compiled and generated all pages |
| `git diff --check` on changed files | 0 | No whitespace errors |

Known non-blocking test output:

- Vite warned about ESM syntax in `vitest.config.ts` loaded as CommonJS.
- Vitest reported that `localStorage` is unavailable without `--localstorage-file` in two worker warnings.
- Existing Clerk shell test emitted a React duplicate-key warning.

These warnings pre-date this remediation and did not fail any required command.

---

## 7. Git baseline and final reconciliation

### Baseline before Phase 1A.3.1

- Branch: `main`
- HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`
- Status entries: **154**
- Tracked changes: **67**
- Untracked files: **113**
- Prior Phase 1A.3 report present
- `CookingMode.tsx` already contained the initial step-body wait-gate removal from the preceding fix

### Final after Phase 1A.3.1

Final counts are recorded after the report and final status check:

- Branch: `main`
- HEAD: `9bb67bd0226d3d258589e26681e07a724ae04eb1`
- Status entries: **158**
- Tracked changes: **67**
- Untracked files: **118**
- New retained files: cooking navigation helper, step instruction component, two focused test files, and this report
- Additional tracked modification: `src/components/SafeArea.tsx` (the tracked-change count remains 67 because the baseline already included 67 tracked modifications and `CookingMode.tsx` was already one of them)
- No git reset, checkout, clean, stash, commit, push or rebase was performed.

Working tree still contains the pre-existing 67 tracked modifications and untracked audit/review assets. They were preserved. Temporary browser screenshots were not retained.

---

## 8. Remaining limitations

- Timer/pause was verified in the browser, not with a new automated timer test; the timer implementation was not changed.
- Completion idempotency is covered by `cooking-session.test.ts`; no new real completion record was written during this pass to avoid adding local meal history.
- Recipe switching reset is covered by the pure navigation test and a fresh-recipe browser start; there is no in-cooking recipe-switch control to exercise directly.
- The browser pass used real pointer/keyboard input, but the packaged browser tab was hidden during part of the run. After the shell gate was removed, navigation worked in that state; this also exposed and fixed a real stale-screen risk when animation frames pause.
- No real-account/database completion write was performed. No deployment, auth, persistence or nutrition work was started.

---

## 9. Stop condition

Remediation is complete and verified. No Phase 1B work, recipe additions, nutrition changes, migrations, dependency upgrades, auth/persistence changes or deployment were performed.

**Awaiting approval before any further phase.**
