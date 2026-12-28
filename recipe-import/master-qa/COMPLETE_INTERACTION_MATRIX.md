# RUCHI Master QA — Interaction Matrix

Legend: PASS = verified in real browser or targeted test; NOT VERIFIED = not exercised in this pass; FAIL = reproduced defect (see DEFECT_REGISTER.md).

## Navigation and recipe controls

| Component | Action | Expected | Destination | Status | Notes |
|-----------|--------|----------|-------------|--------|-------|
| BottomNav Home | Tap | Home | `/?screen=home` | PASS | 390px |
| BottomNav Discover | Tap | Discover | `?screen=discover` | PASS | Restores query via memory |
| BottomNav Scan | Tap | Scan | `?screen=scan` | PASS | |
| BottomNav Kitchen | Tap | Kitchen | `?screen=kitchen` | PASS | |
| BottomNav Profile | Tap | Profile | `?screen=profile` | PASS | |
| TopNav tabs | Tap | Same desktop sections | matching screen | NOT VERIFIED | Desktop 1440 resize did not apply in preview tool |
| Recipe card | Tap | Recipe detail | `?screen=meal&id=...` | PASS | Discover/Home cards |
| Recipe Back | Tap | Previous screen | previous stack entry | PASS | Discover/Home restored |
| Review allergy preferences | Tap | Profile allergies | `?screen=profile&section=allergies` | PASS | Real click verified |
| Return to recipe | Tap | Same recipe + servings | `?screen=meal&id=...&servings=...` | PASS | Real click verified |
| Start cooking (eligible) | Tap/click | Cooking mode | `?screen=cooking&id=...&servings=...` | PASS (state change) | Programmatic React click verified; real tap at viewport bottom is clipped by preview panel, not the app |
| Start cooking (needs review) | Tap | Disabled with explanation | none | PASS | Button disabled, banner explains why |
| Servings 1/2/3/4/6 | Tap | Quantities/nutrition update; URL updates | same route | PASS | 1 → 2 verified |
| Invalid recipe URL | Direct URL | Recoverable not-found state | none | PASS | Back + Go to Home |
| Invalid servings | URL | Dropped to valid default | same route | PASS | `abc`, `99` |
| Rapid tab switching | Rapid clicks | Last tab wins; URL and screen match | last tab | PASS | 5-tab rapid run; 0 exceptions |
| Rapid sequence Back/Forward | Browser Back/Forward | Visits screens in history order | Discover/Kitchen/Profile/Home | PASS | All 7 steps matched |
| Repeated tab tap | Tap active tab | No duplicate history entry | same screen | PASS | history.length stayed 20 |
| Ask close + immediate tab switch | Close then tab | Sheet closes; navigation succeeds | Discover | PASS | 30 ms gap; 0 exceptions; rerun after MQA-07 fix |

## Overlays

| Overlay | Back behavior | Status |
|---------|---------------|--------|
| Ask RUCHI | Back closes sheet only; Escape closes; focus returns to trigger | PASS (browser) | A11y audit PASS; close no longer reloads after MQA-07 fix |
| Cooking Stop confirmation | Shared `useBackClose`; Escape closes; focus returns | PASS (browser) | Browser Back, Keep cooking, Escape, Tab trap and focus return PASS |
| Cooking Help | Shared `useBackClose`; Escape closes; labelled dialog; focus returns | PASS (browser) | `role="dialog" aria-modal="true"`; Tab trap and focus return PASS |
| Substitution help | Shared `useBackClose`; Escape closes; labelled dialog; focus returns | PASS (browser) | `role="dialog" aria-modal="true"`; Tab trap and focus return PASS |
| Profile delete account | Shared `useBackClose`; focus trap in source | NOT VERIFIED individually | Owner sign-in required |
| Household import prompt | Focus trap in source | NOT VERIFIED individually | Import prompt not exercised in browser |

## Discover / Kitchen / Planner / Scan / Profile

| Area | Action | Status | Notes |
|------|--------|--------|-------|
| Discover search | Type query `egg` | PASS | 25 results; query, heading and scroll restored on Back |
| Discover filters/chapter | Change | PASS | Time filter 48→21; Reset 48; Dinner chapter 42; Shelves active category survives Back |
| Discover zero results | Search nonsense | PASS | “Nothing matches” + 0 dishes |
| Kitchen add/remove ingredient | Tap | PASS | Add item, quick-add 8, quantity +/−, reload persists, search filter, delete |
| Planner date/slot/remove | Tap | PASS | Build plan, Replace, servings +, lock/unlock, remove, Today/7 days |
| Planner → Grocery → Back | Tap/Back | PASS | Plan and 7-day range restored; refresh persists plan |
| Planner → recipe | Tap meal label | NOT AVAILABLE | Meal labels are not links |
| Scan image upload/analyze/cancel | Flow | NOT VERIFIED | No owner image supplied; live inference not run |
| Profile prefs save | Tap | PASS (allergy confirm) | Other prefs not repeated |
| Sign-in / session expiry / logout / account switch | Owner flow | NOT VERIFIED | Requires owner |
| Privacy & account deletion | Back | NOT VERIFIED | |

## Cooking lifecycle

| Step | Status | Notes |
|------|--------|-------|
| Start cooking → step 1 | PASS | `?screen=cooking&id=paneer-bhurji&servings=2` |
| Next / Previous | PASS | Steps 1→2→3→6 and Back verified in browser |
| Timer start / pause / cancel (Reset) | PASS | 3:00→2:59, pause held, Reset returned 3:00 |
| Stop / Help / Substitution | PASS | All three overlays opened and dismissed by browser Back and close controls |
| Exit to same recipe | PASS | Returns recipe with same servings; Start resumes saved step |
| Complete → "Back to home" | PASS | Completion view once; button goes Home |
| Browser Back / Forward after completion | PASS | Back = recipe, Forward = Home, never cooking |
| Refresh during cooking | PASS | Restores step and running timer |

## Authentication, data, API

| Area | Status | Notes |
|------|--------|-------|
| Guest state | PASS | Incognito guest tested |
| Sign-in / Google / email / cancel / errors | NOT VERIFIED | Owner required |
| Session restore / expiry | NOT VERIFIED | Owner required |
| Logout / account switching | NOT VERIFIED | Owner required |
| Promise/API error paths | NOT VERIFIED individually | Existing route tests pass |
