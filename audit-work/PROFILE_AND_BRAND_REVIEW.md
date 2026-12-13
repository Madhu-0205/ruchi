# RUCHI — Product Design Excellence Review

**Date:** 6 November 2026
**Scope:** Profile screen (deep audit) + app-wide brand, design-system, copy, accessibility and responsiveness review.
**Mode:** Read-only inspection. **No application code was modified, committed, pushed or deployed.**
**Status:** Awaiting approval before any implementation.

---

## 0. Method, evidence and limitations

### What was inspected

- The live app on the local dev server (`http://localhost:3100`, Next.js dev, `PORT=3100`), driven in a real Chromium session at **320 × 640**, **390 × 844** and **1280 × 820**.
- DOM structure, computed styles, contrast maths, hit-target measurements and accessible-name queries read directly from the running page.
- Source for every claim: `src/components/screens/*`, `src/components/{AuthCard,SafeArea,BottomNav,TopNav,ui,FoodVisual}.tsx`, `src/lib/store/index.ts`, `src/lib/engine/nudge.ts`, `src/app/globals.css`.
- 12 screenshots saved to `audit-work/` (index in §12).

### Limitations (stated up front, not buried)

1. **The reference screenshot supplied in the brief was not available to me as a file.** It is not in the workspace, and I cannot see images attached to earlier context. I therefore audited the *live* Profile screen. The symptoms described in the brief — a save-progress card containing what look like empty controls — **reproduced exactly**, and I was able to trace them to a concrete defect (§1). Every finding below is evidence from the running app, not inference from the screenshot.
2. **The signed-in Profile branch could not be rendered.** This is itself a finding: the auth listener is never initialised, so a session can never be restored in a fresh tab (§1.1). Signed-in-only surfaces — the account action row, "Cooking stats", notification opt-in, feedback form, synced-state pills — are therefore assessed **from source only** and are marked `[code-only]` wherever they appear. They could not be visually verified without working auth.
3. A Supabase session **is** stored in this browser (`sb-gnsyvkcabegdzhqbpqyy-auth-token`), and the persisted store records a real `localOwner` UUID. The app still renders the signed-out Profile. That contradiction is the core of the P0.
4. The working tree contains one pre-existing uncommitted change from the previous task (`src/components/screens/HomeScreen.tsx`, Phase 2 Item 1 — unified empty-kitchen experience). This review treats it as current state and does not touch it.

---

## 1. PART 1 — Profile screen audit

### 1.1 Finding P0 — The "empty controls" are a permanently-stuck loading skeleton caused by an auth listener that is never started

This is the single most important finding in the review, and it is a **confirmed rendering defect**, not a design preference.

#### What the user sees

At 390 px, the save-progress card renders:

- the RUCHI mark and the headline **"Save your cooking progress."**
- body copy: *"Keep your streak, meals and preferences safe — and follow you to any device."*
- then **three bordered blank boxes** and a grey block, stacked, with no labels, no placeholders, no button.

Measured in the live DOM, that card contains:

```
inputs: 0     labels: 0     buttons: 0
skeletonChildren: 3   skeletonHeight: 176   aria-hidden="true"
cardText: "Save your cooking progress.Keep your streak, meals and
           preferences safe — and follow you to any device."
```

So there is **no control at all** — not a broken input, an empty input, or an unlabelled input. The card is content-free and action-free by construction.

#### Why

The three boxes are the loading branch of `AuthCard`:

`src/components/AuthCard.tsx:155-164`

```tsx
{!authReady ? (
  <div aria-hidden="true" className="mt-5 space-y-3">
    <div className="h-[52px] animate-pulse-soft rounded-xl border border-line bg-cream-deep/40" />
    <div className="h-[52px] animate-pulse-soft rounded-xl border border-line bg-cream-deep/40" />
    <div className="h-[52px] animate-pulse-soft rounded-xl bg-cream-deep/60" />
  </div>
) : (
  <form …>
```

`authReady` is:

- initialised to `false` — `src/lib/store/index.ts:481`
- set to `true` **only** inside `initAuthListener()` — `src/lib/store/index.ts:888-913` (the `set({ authReady: true, … })` is at 912)

And `initAuthListener` has **no call sites in application code**. It is referenced only by its definition and by tests. Nothing in `SafeArea`, `page.tsx`, `providers`, or the Supabase client bootstrap calls it.

Therefore `authReady` is permanently `false`, `AuthCard` is permanently in its skeleton branch, and the card renders three blank boxes forever. The `animate-pulse-soft` opacity loop makes them look like disabled/empty fields in a still screenshot and like a hung loader in motion.

#### Consequences beyond the visual bug

1. **Session restore never happens.** A valid stored session is ignored: `account` stays `null`, so cloud stats, notification settings, cloud history merge and backup status never load. On this machine a signed-in user is silently downgraded to a guest with local data.
2. **`deriveAuthFlowState` never leaves `"initializing"`** (`src/lib/store/index.ts:1059-1066`), so `authFlow` is stuck and `WelcomeGate` **never mounts**. The comment contract in `src/components/SafeArea.tsx` ("the app mounts only behind a session") is violated: the full app shell renders for a user the app believes is unauthenticated.
3. **Screen-reader users get nothing.** The skeleton is `aria-hidden="true"`, so assistive tech announces a card with a headline and no controls. There is no "Loading your account…", no status, no retry. WCAG 3.3.2 (Labels or Instructions) and 4.1.3 (Status Messages) both fail here.
4. **The card's copy is a promise the product cannot currently keep** ("follow you to any device") while the user's progress is device-local and unbacked.
5. **It silently disables the entire account feature set** — sign-in, sign-up, password recovery, backup, sign-out, account deletion. None of those can be reached, because their only entry point is the form inside this card. This is why no signed-in screen could be captured.
6. **It hides the gate**, so a first-run user is dropped into the app with no onboarding. Whatever the intended first-run experience is, it is not running.

#### Confirmed vs recommended

| | |
|---|---|
| **Confirmed defect** | Yes — reproducible in a fresh tab at 320/390/1280, verified in DOM and source. |
| **Severity** | **P0.** Account functionality is unreachable; a privacy/trust promise is shown while unmet; the auth gate is bypassed. |
| **Root cause** | Missing boot call, not a styling issue. |
| **Minimal fix** | Call `initAuthListener()` exactly once on app mount (client-only), before/alongside `hydrate`. |
| **Secondary fix** | `AuthCard` should never render an indefinite silent skeleton: add visible "Checking your session…" text, a `role="status"` announcement, and a timeout fallback that renders the form with "Couldn't check your session — sign in again." |

Two implementation notes for whoever picks this up (not done here):

- The call must be idempotent and client-only (`useEffect` in `SafeArea`, or a guarded module bootstrap), and must not change the offline/local-data path.
- There is an existing test that exercises `initAuthListener` itself. It passes because it calls the function directly; **it cannot catch this class of bug.** A source-contract test asserting the call site exists (or a mount test asserting `authReady` flips) is what would have caught it. Worth adding with the fix.

#### One product decision is required

Once auth initialises, `WelcomeGate` will start gating. That is a **behaviour change for every existing user with no session** (including everyone currently using the app as a guest). Two coherent options:

- **A (gate intended):** fix the boot call, accept that signed-out users now see the welcome gate, and make guest entry an explicit, tested path.
- **B (guest-first intended):** fix the boot call *and* remove/downgrade the gate so guests keep the app, with sign-in offered non-blockingly (as §2.2 proposes for Profile).

I recommend **B** on product grounds — the app's whole value proposition works without an account, and a hard gate on a cooking app is a conversion cliff — but this is a decision for you, and it changes what "correct" means for finding 1.1. The boot fix is required either way.

---

### 1.2 What the card's controls *should* be

`AuthCard`'s real branch (`src/components/AuthCard.tsx:166-193`) is a sign-in / sign-up / forgot-password form:

| Element | Current implementation | Problem |
|---|---|---|
| Email field | `<input type="email" placeholder="you@example.com">` — **no `<label>`, no `aria-label`** (line 167-175) | Accessible name is the placeholder, which disappears on input; WCAG 3.3.2 / 4.1.2 risk. Every other input in the app is labelled (`DiscoverScreen:135`, `KitchenScreen:162`, `ProfileScreen` name field) — this is the inconsistency. |
| Password field | placeholder-only, same issue (178-190) | Same. |
| Submit | `Button` with spinner while busy | Fine, but no error region with `role="alert"`; errors appear as a small `text-flame` line (12.5-13 px, 3.96:1 on cream — fails AA for body text). |
| Mode switch | "Sign in / Create account / Forgot password" text buttons | No `aria-live` when the form mode changes; keyboard focus is not moved. |

Recommended: label both fields (visible `<label>` at 12 px, or `sr-only` label plus persistent placeholder), `aria-describedby` for the error, `role="status"` on the busy state, and a single primary action per mode.

---

### 1.3 Are the account actions visible and understandable? `[code-only]`

`src/components/screens/ProfileScreen.tsx:234-257` renders **four** buttons in one non-wrapping flex row inside the account card:

```
Back up now   ·   Sign out   ·   Delete account   ·   Privacy & deletion
(flame, flex-1)   (quiet)       (destructive)        (quiet)
```

The card's content width at 390 px is **318 px** (358 px card − 40 px padding). The four labels plus `px-5` padding and two icons come to roughly **500–550 px** before gaps — about 1.7× the available width. Because the row is `flex … gap-2` with no `flex-wrap`, each button shrinks to its minimum content width and each label wraps — producing four narrow, multi-line towers, with the primary action ("Back up now") reduced to the narrowest block on the row. (Estimate from type metrics and paddings; the branch itself was unreachable, see `[code-only]`.)

That is a **high-confidence layout defect from measurement** rather than a preference. I could not photograph it, because with auth stuck (§1.1) this branch is unreachable.

It is also an *information architecture* problem independent of width: three of the four actions are permanently on-screen inside a card whose primary job is "your progress is saved". Recommended:

- **One** primary action in the card (`Back up now` full-width, or a status row "Backed up · just now" + `Sync`).
- `Sign out`, `Delete account`, `Privacy & deletion` move into a single **"Account & data"** section lower on the screen, as list rows (`Sign out` plain, `Delete account` destructive, `Privacy & deletion` a link) — 44 px rows, separated by hairlines.
- Deletion confirmation stays a dialog, but must gain `aria-labelledby`, initial focus, focus trap, Escape-to-close and focus return (§7).

---

### 1.4 Are the account benefits accurately described?

Current: **"Keep your streak, meals and preferences safe — and follow you to any device."**

Three problems, in order of severity:

1. **"streak" is outside approved product scope.** The brief explicitly excludes streak messaging and functionality. It appears here, in `ProfileScreen.tsx:354,358`, `CookingStatsCard` (940-956), `AuthCard.tsx:125`, `HomeScreen.tsx:564-570`, `CookingMode.tsx:748,862`, `nudge.ts:77-105`, the delete-account confirmation (`ProfileScreen.tsx:277`), and the privacy page (`app/privacy/page.tsx:39,66,88`). Profile is the worst place for it because it is a *settings* surface: users read it as a product claim.
2. **"safe" / "follow you to any device" is currently false** — auth never initialises, so nothing follows the user anywhere. Even after the fix, "safe" is a strong word for a client-side sync that has no restore path described to the user.
3. **"preferences"** are already device-local and always have been; nothing about them is "kept safe" by signing in.

Recommended copy (accurate, no scope creep):

> **Save your cooking progress.**
> Keep your meals and preferences on every device you cook with.
> `Sign in or create an account` · *Free. You can keep cooking without one.*

If guest mode is authorised (option B above), the "you can keep cooking without one" line is essential — it removes the implied coercion.

---

### 1.5 Do the weekly statistics communicate tracked data correctly?

Two separate stat surfaces exist on one screen, with **different data sources and different counting rules**:

| Surface | Source | Rule |
|---|---|---|
| **This week** (`ProfileScreen.tsx:320-372`, card at 322) | `weeklyProgress(state)` — `src/lib/store/index.ts:1005-1035` | Counts **every** history row in the last 7 days, local device only |
| **Cooking stats** (`CookingStatsCard`, `ProfileScreen.tsx:890-978`) | server `cooking_stats` | Deduped per cook (the server dedupes a double-fired "done" tap) |

So for the same user the two can disagree, and there is no explanation of which is authoritative. Confirmed issues:

1. **Duplication.** Two bands of numbers ("This week", then "Cooking stats" with all-time totals and a week strip) on a 2,600 px mobile screen. Each is individually reasonable; together they read as padding.
2. **Zero-value card.** When the week is empty, the card renders `0 meals cooked` and `0g protein` directly beneath a header that already says *"No home-cooked meals yet this week."* The screenshot shows exactly this. A stat card that only ever says zero is noise.
3. **Broken grid when savings are zero.** `grid-cols-3` (line 324) with only two children leaves the third column empty, so the two stats are squeezed into two-thirds of the width with a visible hole on the right.
4. **"saved ₹94"** appears without an "est." qualifier in the week card, while the recent-meal rows say *"saved ~₹94"*. Estimates must be consistently marked as estimates.
5. **No per-day visualisation, and no need for one.** There is no 7-dot week strip in this build (an earlier draft of this review claimed one — corrected). The week card is three numeric cells only, so the fix is fewer numbers, not more chrome.

Recommended: **one** stats surface, with source made explicit.

- Signed out → local, labelled **"On this device · last 7 days"**.
- Signed in → server, labelled **"Your cooking · last 7 days"**, and local history merged/reconciled at the store level so numbers cannot diverge (data-layer change — flag, don't do it here).
- Empty state → the card is replaced by a single quiet line, not a 0/0 card.
- Layout → `grid-cols-2` when savings are zero, `grid-cols-3` otherwise; or a `StatBlock` row that lays out by count.

---

### 1.6 Is the "For You" messaging relevant and context-aware?

No — the nudge engine is time-of-day and habit driven, with no knowledge of the user's actual situation. Live examples captured on a Profile whose kitchen is **empty** and whose last cook was days ago:

- **"Your kitchen missed you. One quick meal tonight and the streak is back on."** (`nudge.ts:103-107` → rendered `ProfileScreen.tsx:377-386`)
- Habit copy: **"Not bad. 🔥 Keep the streak alive tonight."** (`nudge.ts:80-86`)
- Evening copy: *"Dinner is already in your kitchen. 15 minutes. A few rupees. Real protein."* (`nudge.ts:47-56`)

Problems:

1. **Streak** framing again — out of scope, and used as a guilt lever ("is back on").
2. **"tonight"** assumes a cooking time (excluded by the brief) *and* assumes the user is at home/awake/free.
3. **"Your kitchen missed you"** is anthropomorphic in a way that reads cute on Home and patronising on a settings screen. Profile is where users go to *change things*, not to be nudged.
4. **It contradicts the empty state one screen above.** The same screen says "No home-cooked meals yet this week" and "Your kitchen missed you… one quick meal tonight". The nudge does not check whether the user *can* cook (kitchen contents) before selling the comeback.
5. **Named "FOR YOU"** implies personalisation that isn't happening — it is a rotating copy pool, not a recommendation.

Recommended, in order of preference:

- **Remove the nudge from Profile entirely.** It belongs at most on Home, and only when the kitchen has ingredients and the copy is time-neutral. Profile should be stable and non-nagging.
- If it stays: one factual, non-temporal sentence plus one action, e.g. *"17 meals cooked so far. Cook again →"*, with no emoji, no streak, no "tonight".
- Rename the eyebrow from **FOR YOU** to something honest (`SUGGESTION`) or drop the eyebrow.

---

### 1.7 Vertical spacing and card proportions

Observed on the live 390 px screen (page height **2,646 px**):

- **Uniform `mt-8`/`mt-9 space-y-7` rhythm** (`ProfileScreen.tsx:386`, `490`) regardless of content relationship. Identity → stats → nudge → preferences → recent meals → notifications → footer all get the same gap, so nothing groups. Sections that belong together (name field, diet, skill, goal) read as separate islands.
- **`warm-glow` used as a card variant** (`ProfileScreen.tsx:322`, `920`; also `HomeScreen:1014`) produces an uneven, blotchy terracotta wash that differs from every other `bg-surface` card. It reads as a rendering artefact, not a treatment, and it is applied to two unrelated cards (week stats, cooking stats) and the empty-kitchen block. **`.warm-glow` is defined outside Tailwind's layers** (`globals.css:230+`), so it can override card backgrounds in ways the utility classes cannot — a maintainability trap. Confirm the intended use: at most one hero card per screen, or remove it.
- **Card padding varies**: `p-5` (recent meals container), `p-6`, `p-7` (empty kitchen), `p-5 sm:p-6` (account). Fine in a scale, but there is no stated rule.
- **The header block** ("Profile" / "Hey Tommy" / "Signed out…") uses a *different* eyebrow system from the rest of the app: `text-flame`, 12 px, tracking 0.2em, vs `.kicker` (10.5 px, 0.22em, `text-muted`, `globals.css:116-123`). Profile also skips the `.lede`/`.hairline` pairing that Home, Discover and Kitchen use. Consequence: Profile looks like a settings page bolted onto an editorial app.
- **Density**: preferences are six stacked blocks with generous internal gaps; the screen is long for the amount of content. Grouping diet/skill/goal/servings/budget into one card with hairline-separated `SettingRow`s would cut roughly a third of the height and improve scanning.

Recommended spacing contract (apply app-wide):

```
4 / 8 / 12 / 16 / 24 / 32 / 48 / 64
card padding: 20 mobile, 24 ≥sm
intra-card item gap: 12
between blocks inside a card: 24 + hairline
between cards/sections: 32 mobile, 48 ≥lg
screen bottom padding: 40 mobile (clear of nav), 64 desktop
```

---

### 1.8 Bottom navigation: balance and accessibility

Measured and photographed:

- **5 items**, Scan rendered as a raised 64 px flame square; 4 text items at **10 px uppercase, `text-muted/75`** (`BottomNav.tsx`), active state = flame icon + flame label + a 2 px top rule.
- **Contrast of inactive labels is 3.03:1** on cream (`muted/75` at 10 px) — **fails AA** (needs 4.5:1 at that size). Active labels are `text-ink` (≈12:1), not flame as an earlier draft of this review stated — corrected; only the icon and the 2 px rule are flame, which is fine for a graphic.
- **Optical imbalance**: the flame tile is ~1.4× the visual weight of the other four items, and it sits between Kitchen and Profile, so the right half of the bar carries Scan + Kitchen + Profile while the left carries Home + Discover. At 320 px the four text tabs get ~52 px each and **"DISCOVER" overflows its column** (visible in `audit-work/home-320.png`).
- **Hit targets**: the tab buttons are full-height in a comfortable bar (≥48 px), which is good. Scan's 64 px tile is fine. No complaint there.
- **Iconography**: Home = house, Discover = magnifier, Scan = viewfinder, Kitchen = fridge/cupboard, Profile = person. Mixed metaphors ("Discover" as search) and the Scan icon is a *scanner* frame, not a camera, while every CTA elsewhere uses `Camera`. Pick one Scan glyph.
- **Label semantics**: **KITCHEN** is the pantry/ingredients list, not a cooking surface; users may read "Kitchen" as "where I cook". Consider **PANTRY** (and it would sit naturally next to Scan) — but this is a naming decision, not a defect.

Recommended: inactive label `text-muted` (4.94:1) at 10.5–11 px, active label `flame-deep` (5.26:1), drop the `/75`; at `<360 px` either hide labels for the three least-used tabs or reduce tracking from `0.2em` to `0.08em`; unify the Scan icon with the `Camera` glyph used in CTAs.

---

### 1.9 Signed-in vs signed-out behaviour

| Behaviour | Current | Assessment |
|---|---|---|
| App entry, no session | Full app, no gate, no onboarding | Gate defeated by P0. Needs a decision (§1.1). |
| App entry, valid stored session | **Still signed out** — listener never starts | P0. |
| Profile, signed out | "Hey Tommy" (local name), 17 local meals, full preferences, sign-in card with no controls | Mixed identity: the screen implies an account while showing a sign-in form. |
| Profile, signed in | Unreachable | `[code-only]` — action row overflow, stats card, notifications, feedback all unverified visually. |
| Sign out | Unreachable | — |
| Delete account | Dialog exists (`ProfileScreen.tsx:266-304`) but only inside the signed-in branch → unreachable | — |

The signed-out Profile is also internally contradictory: local history is shown with per-meal savings, but the header says *"Signed out — your progress lives on this device"* while the card below asks you to save it, and the nudge says "your kitchen missed you". Three voices, one screen.

Recommended model (option B): the screen always renders the same skeleton; only the **account block** changes:

- Guest → compact "Save your progress" card with a real button.
- Signed in → status card: email, "Backed up just now", `Sync now` secondary.
- Never a form embedded in the screen; the form lives in a focused sheet/screen.

---

### 1.10 Small-mobile adaptation

Tested at **320 × 640** and **390 × 844**.

| Area | 320 px behaviour | Verdict |
|---|---|---|
| Bottom nav labels | "DISCOVER" wider than its 52 px slot; crowd/overflow | **Defect** |
| Header | "What's the plan, chef?" wraps to 2 lines and dominates the first screen (Home) | Acceptable, but the display scale has no small-screen step |
| Profile hero | "Hey Tommy" + 3-line supporting paragraph pushes preferences below the fold | Too much preamble on a settings screen |
| Recent meals | names truncate to `"Egg Ma…"` / `"Paneer …"`, dates wrap to 2–3 lines, `Cook again` is 30 px tall (`text-[12px] py-1.5`) | **Defect** (§7) |
| Preference chips | 40 px tall (`rounded-full px-4 py-2.5 text-sm`) vs 44 px `Chip` on Discover | Inconsistent + under target |
| Account actions | 4 buttons in 318 px | **Defect** (§1.3) |
| Stats grid | `grid-cols-3` with 2 items leaves a hole | **Defect** (§1.5) |
| Long email/name | Name field is `h-12` and full width — fine | Pass |

The screen never reflows structurally between 320 and 390 — it only compresses. There is no small-screen type step and no small-screen layout change below `sm`.

---

## 2. PART 2 — Brand and product consistency

### 2.1 Screen-by-screen

**Home** — The strongest screen. Clear hero, real engine output, one primary CTA, editorial rows. Problems: the empty-kitchen block is 3 bullet claims + a CTA inside a `warm-glow` card that looks like a different material; the final dark CTA band repeats the same "Scan ingredients" button a third time on one scroll; **dead code** `_SignatureScanOffer` (`HomeScreen.tsx:1241+`) still contains an unused alternate empty state with its own copy ("Scan, or just start tapping") and a malformed JSX line (`</p>            <h2 …`). That component should be deleted, not left as an alternative future design.

**Discover** — Good: kicker/heading/lede/hairline header, consistent `Chip` filters, real `RecipeCard` grid. Problems: the search field is **1,072 px wide** at 1280; the filter row and grid share no max-width; "Discover" duplicates Home's "All recipes →" destination with no differentiation in framing.

**Kitchen** — Good structure (add input, grouped ingredient chips, counts). Problems: the empty state's primary action is an **ink** button while every other Scan CTA is **flame** (three treatments exist: flame in TopNav and Home, ink in Kitchen empty, flame tile in the nav); the search/add input is also 1,072 px wide at desktop; "No matches for …" and "Try a different spelling" are two separate text blocks doing one job.

**Scan** — On desktop the panel is a **~1,900 px-wide dark slab** with a centred ~590 px column of text and a detached floating "Back" pill in the top-left of the viewport rather than in the panel. It reads as an unfinished full-bleed experiment. Copy claims *"processed instantly, never stored"* (`ScanScreen.tsx:389`) — accurate (I verified no storage uploads exist and images are not persisted), but stronger than it needs to be; and the panel never explains what to do if the photo is bad.

**Meal Details** — Editorial header, strong typography, good "why this works" reasoning. Problems: the opening line assumes dinner (`"Solid dinner. 💪"`, `MealDetailScreen.tsx:101-106`) at any hour; the recipe-story panel is a very large near-empty surface on desktop; nutrition/cost are labelled with a disclaimer only in Profile's footer, not next to the numbers.

**Cooking Mode** — Best-in-class interaction (step focus, big type, timer). Problems: streak copy in the completion state (`748`, `862`), and step action buttons are visually quieter than the step number — the primary "next" action should be the loudest thing on the screen.

**Profile** — §1.

**Auth / onboarding** — `AuthCard` only; no dedicated onboarding exists in the running app because the gate never mounts. The gate's copy (`WelcomeGate.tsx:65-69`) contains two claims to fix: *"tonight's dinner"* and *"Exact quantities … no guessing"*.

**Empty / error / loading states** — At least **four** patterns coexist: `EmptyState` component (ui.tsx), bespoke card blocks (Home empty kitchen, Kitchen empty, Profile recent meals), inline "No matches" text (Discover/Kitchen), and silent skeletons (AuthCard, recipe grids). Errors are 12.5–13 px flame text with no icon and no `role="alert"` in most places.

### 2.2 Cross-cutting inconsistency table

| Element | Variants found | Recommendation |
|---|---|---|
| Screen header | (a) kicker + `text-display-xl` + lede + hairline (Home/Discover/Kitchen); (b) flame 12 px eyebrow + `text-display-lg` + paragraph (Profile); (c) custom back bar + classification (Meal Detail) | One `ScreenHeader` component with `eyebrow`, `title`, `lede?`, `hairline`, `actions?` |
| Micro-label | `.kicker` 10.5 px/0.22em muted; `SectionTitle` 12 px/0.16em bold ink; Profile eyebrow 12 px/0.2em flame | One eyebrow token, two weights max |
| Primary CTA | flame rounded-2xl `px-8 py-4` with shimmer (Home), flame tile (nav), ink (Kitchen empty), border-secondary (Meal Detail) | Primary = flame everywhere; secondary = outline; never ink for a primary |
| Search input | Discover `/recipes`, Kitchen `/ingredients`, both 1,072 px desktop | Shared `SearchField` with `max-w-xl` at ≥lg |
| Card | `bg-surface` + `border-line` + `shadow-soft`; plus `warm-glow`, `liquid`, `glass` variants defined outside Tailwind layers | Keep exactly two: default card, and one "feature" card. Remove `glass`/`liquid` if unused |
| Radii | `rounded-xl`, `rounded-2xl`, `rounded-3xl`, `rounded-[2rem]`, `rounded-full` | Scale: 10 / 16 / 24 / full. Map `[2rem]` → 24 |
| Arbitrary type sizes | **138 occurrences** of `text-[10px]`–`text-[13px]` across the codebase | Replace with scale tokens (§4) |
| Empty state | 4 patterns | One `EmptyState` + one `InlineEmpty` |
| Loading | skeletons (grids), pulse boxes (auth), spinners (buttons), shimmer (CTA) | Skeletons for content, spinner for actions, never a skeleton for a form |
| Motion | Reveal, spring buttons, shimmer, pulse, marquee(?) | Respect reduced-motion (already implemented, `globals.css:461`); cap one celebratory motion per screen |

### 2.3 Unnecessary visual complexity

- Three simultaneous "textures" on the same screen (shimmer sweep, warm glow, soft shadow) in Home's empty state.
- The `FOR YOU` card duplicates what Home already does.
- Profile's hero paragraph (3 lines) on a settings screen.
- Double stats bands.
- The "saved ~₹" per recent meal row, per week card, and all-time — three places, three formats.

---

## 3. PART 3 — Product copy audit

**Positioning to test every line against:** *"Your ingredients. Your next delicious idea."*
Warm not childish · premium not intimidating · intelligent not complicated · authentic not generic · helpful not pushy.

### 3.1 Confirmed copy defects (unsupported, out-of-scope, or false)

| # | Copy | Location | Problem | Proposed |
|---|---|---|---|---|
| 1 | "Keep your **streak**, meals and preferences safe — and follow you to any device." | `AuthCard.tsx:125` | Streak = out of scope; "follow you to any device" currently false | "Keep your meals and preferences on every device you cook with." |
| 2 | "Your kitchen missed you. One quick meal **tonight** and the **streak** is back on." | `nudge.ts:103-107` → rendered in the FOR YOU card, `ProfileScreen.tsx:377-386` | Streak + time assumption + guilt, on a settings surface, contradicting the empty week directly above | Remove from Profile; if kept on Home: "Cook again when you're ready." |
| 2b | "🔥 {n} day streak" pill and "Cook tomorrow to grow the streak." | `ProfileScreen.tsx:354,358` | Streak framing; the pill appears above a 0-meal week | Remove the pill and the sentence; the streak concept is out of scope |
| 3 | "**Not bad. 🔥** Keep the streak alive tonight." | `nudge.ts:80-86` | Streak, emoji, time assumption, faint praise | "That's 17 meals. Nice work." (factual, no emoji) |
| 4 | "Dinner is already in your kitchen. 15 minutes. A few rupees. Real protein." | `nudge.ts:47-56` | Assumes dinner; asserts time/cost without knowing the recipe | "{n} min · {p}g protein · ~₹{c}" — computed values only |
| 5 | "Your kitchen already has **tonight's dinner**." / "Dinner, decided." | `HomeScreen.tsx:1140`, `HomeScreen.tsx:508` | Time assumption; presumes the answer | "Your kitchen already has your next meal." / "Your kitchen, understood." |
| 5b | "{n} meals" + "🔥 {n} day cooking streak" stat block | `HomeScreen.tsx:560-575` | Streak metric in the return-visit band (out of scope) | Keep meals and savings; drop the streak column |
| 6 | "…then it decides **dinner** from that." | `ScanScreen.tsx:365` | Time assumption | "…then suggests what to cook from it." |
| 7 | "**Solid dinner.** 💪" / "…no guessing" | `MealDetailScreen.tsx:101-106`, `HomeScreen:1036`, `WelcomeGate.tsx:68` | Dinner assumption; "no guessing"/"exact quantities" overclaims against estimated nutrition & costs | "23g protein. Good plate." / "Quantities, steps, protein and cost — all in one place." |
| 8 | "EXACT quantities, beginner steps, protein and cost — **no guessing**." | `HomeScreen.tsx:1036` | Nutrition and cost are estimates (the app itself disclaims them in `ProfileScreen.tsx:609`) | "Quantities, step-by-step method, protein and cost." |
| 9 | "**Warm, not childish**" violations: "Not bad. 🔥", "Your kitchen missed you.", "The pan remembers.", "You're basically a person who cooks." | `nudge.ts:82,104,117`, `weeklySummaryLine` | Cute > warm; the last one is faintly condescending in a stats context | Neutral + specific. e.g. "17 meals this week." |
| 10 | "FOR YOU" | `ProfileScreen.tsx:377` | Implies personalisation; it is a rotating pool | Remove the eyebrow, or "SUGGESTION" |
| 11 | "…processed instantly, **never stored**" | `ScanScreen.tsx:389` | True today, but an absolute privacy promise that any future logging would break | "Your photo is used only to read the ingredients." |
| 12 | "RUCHI picks **3–4** dishes you can actually make." | `HomeScreen.tsx:1035` | Hard-coded count the engine need not honour | "RUCHI picks dishes you can actually make." |
| 13 | "saved ₹94" (week card) vs "saved ~₹94" (rows) | `ProfileScreen.tsx:340`, `505` | Estimate marked inconsistently | Always `est. ₹94 saved` |
| 14 | 3-line hero paragraph on Profile | `ProfileScreen.tsx:~210-232` | Pushy preamble on a settings screen | One line max: "Signed out · progress on this device." |
| 15 | Guest mode never offered | `AuthCard` | Sign-in framed as the only way to keep data | "You can keep cooking without an account." |

### 3.2 Copy that is working — keep as the register

- "Nothing in the kitchen yet. Good — let's fix that." (warm, dry, not childish)
- "Show RUCHI what's in your kitchen."
- "One photo, three picks, one pan. That's the whole product."
- "Tap what's in your kitchen. No quantities needed."
- "Missing: + onion · or tomato"
- "RUCHI gives estimates, not medical or financial advice." (honest — extend this honesty to nutrition/cost everywhere)

### 3.3 Copy rules to codify

1. **No time-of-day assumptions.** Ban "tonight", "dinner", "this evening" as *defaults*. Use "your next meal", "when you're ready". Recipe names may of course contain them.
2. **No streaks, no habit-shaming, no loss framing.** ("missed you", "is back on", "keep it alive", "don't lose").
3. **Every number is either computed or marked estimated.** `~₹`, `est.`, `about 15 min`.
4. **One emoji maximum per screen, and only in celebration** — or zero. Current emoji density (🔥, 💪, 🙏, 🥚 icons) undercuts "premium".
5. **Second person, present tense, short sentences.** No "we", no exclamation marks, no rhetorical questions in product chrome (headline questions on Home are a deliberate brand device — keep only there).
6. **Settings surfaces never sell.** Profile explains and offers; it does not persuade.

---

## 4. PART 4 — Design system

### 4.1 Palette usage today

Tokens (`src/app/globals.css:12-31`): `cream #fbf4e9`, `cream-deep #f4e9d8`, `surface #fff9f1`, `ink #2a1a12`(ish), `ink-soft`, `muted #7c6656`, `flame #c9562b`, `flame-deep`, `flame-soft #f5d4bd`, `olive #858744`, `olive-soft`, `sage`, `gold #8b6526`, `gold-soft`, `line`, `line-strong`.

The seven brand colours are used consistently *as tints*; the failures are in **text-on-tint pairs**, where the mid-tone is used for small text:

| Pair | Ratio | Where | Verdict |
|---|---|---|---|
| `muted` on cream | **4.94** | body/secondary | Pass |
| `muted` on surface | **5.16** | card body | Pass |
| `muted` on cream-deep | 4.49 | recessed blocks | Marginal fail (4.5) |
| `muted/75` on cream | **3.03** | inactive bottom-nav labels, 10 px | **Fail** |
| `muted/75` on surface | 3.13 | as above | **Fail** |
| white on `flame` | **4.33** | primary CTA label, 16 px bold | **Fail** for normal text (passes only ≥18.66 px bold) |
| `flame-deep` on `flame-soft` | **4.31** | "Cook again", flame Pills | Fail |
| `gold` on `gold-soft` | **4.41** | savings pill | Fail |
| `olive` on cream | **3.47** | intro tagline 10.5 px | Fail |
| `olive` on `olive-soft` | 3.28 | tags | Fail |
| `flame` on cream | 3.96 | 12 px eyebrows | Fail |
| `flame` on surface | 4.14 | 12.5–13 px error text | Fail |

**Recommendation:** keep all seven hues (they are good and distinctive). Add *text-safe* variants used for any type under 18 px:

```
--color-flame-text:  #a8421f   /* ≈5.3:1 on cream, ≈4.6:1 on flame-soft */
--color-olive-text:  #6a6c33   /* ≈4.6:1 on cream */
--color-gold-text:   #7a5620   /* ≈5.0:1 on gold-soft */
--color-on-flame:    #fffaf4   /* with flame darkened to #b84a22 → 4.9:1 */
```

Or, less invasive and equally valid: **keep flame `#C9562B` as the brand hue for fills, and use `#A8421F` for all flame-coloured text.** Do not change the approved hex values themselves — add derived tokens.

Also: `--color-muted` is documented as "4.5:1 on cream" but `muted/75` is the value actually used for the most persistent text in the product (nav labels). Drop the opacity modifiers from text entirely.

### 4.2 Typography

Today: `text-display-hero`, `text-display-xl`, `text-display-lg`, `text-display-md` (`globals.css:191-214`), `.lede` 16/18, `.kicker` 10.5, plus **138 arbitrary `text-[10px]…text-[13px]`** values and multiple tracking values (0.16em, 0.18em, 0.2em, 0.22em).

Recommended scale (5 display steps, 4 text steps, 2 micro steps):

| Token | Size / line-height | Use |
|---|---|---|
| `display-hero` | 48 / 1.02 | Home hero at ≥lg only |
| `display-xl` | 34 / 1.08 (28 on mobile) | screen titles |
| `display-lg` | 26 / 1.15 | card titles, section leads |
| `display-md` | 21 / 1.25 | sub-headings |
| `title` | 17 / 1.35 | row titles, dish names |
| `body` | 15 / 1.6 | default |
| `body-sm` | 13.5 / 1.5 | meta |
| `label` | 11 / 1.2, tracking 0.14em, uppercase | eyebrows — **one** tracking value |
| `mono-num` | tabular-nums for all stats | numbers must not jitter |

Rules: nothing below **11 px** except legal; no arbitrary bracket sizes; one eyebrow style (`label`) used by `.kicker`, `SectionTitle`, and Profile; mobile display steps via `clamp()` rather than a new class per breakpoint.

### 4.3 Spacing, radii, shadows, states

- **Spacing:** adopt §1.7 contract; replace ad-hoc `mt-9`/`mt-10`/`mt-16`/`mt-20` with `section` (32/48) and `block` (16/24) utilities.
- **Radii:** 10 (inputs/chips), 16 (cards), 24 (feature cards), full (pills). Map `rounded-[2rem]` → 24, drop `rounded-3xl`/`2xl` mixing on the same screen.
- **Shadows:** keep `shadow-soft` (rest) and `shadow-lifted` (raised); `shadow-cta` on primary buttons only. Never shadows + `warm-glow` on the same element.
- **Interactive states:** define `default / hover / active / focus-visible / disabled / busy / selected / error` for Button, Chip, Row, Switch, Field. Today disabled states are missing on several controls (e.g. "Back up now" while syncing), and `:focus-visible` exists globally (`globals.css:454`) but is not tuned per surface (a flame ring on a flame button is invisible). Add `--focus-ring` at 2 px with 2 px offset, using `ink` on light and `cream` on dark.

### 4.4 Component gaps

Missing primitives that the screens keep re-implementing: `ScreenHeader`, `SettingRow` (label + description + control), `SegmentedControl` (diet/skill/goal today are three bespoke chip groups), `StatBlock`, `ListRow` (recent meals), `Section`/`Card` variants, `Field` (label + hint + error), `InlineEmpty`, `Banner` (offline / signed-out / needs-backup).

---

## 5. PART 5 — Food imagery and brand identity

**Current approach:** no photography anywhere. `FoodVisual` (`src/components/FoodVisual.tsx`) composes an inline-SVG plate — deterministic warm-paper gradient, ivory plate with rim and contact shadow, the dish's **emoji** glyph sitting on the plate, a botanical garnish — keyed off the recipe id. Zero network requests, zero layout shift, same dish always looks the same. That is a genuinely clever, brand-consistent solution and **it is the right base layer** for a product with no photography budget.

**Where it breaks down:**

1. **Emoji are not brand assets.** They render differently on iOS, Android, Windows and in Chromium on macOS; a "premium" product showing 🍳, 🥚, 🍛 at 40–90 px will look like a toy on some platforms and like a different product on others. Several dishes share the same glyph, so browse grids become visually indistinguishable.
2. **The emoji carries the identity, not the plate.** At card size the glyph is small (in recent-meal rows it is nearly invisible on cream), so the *dish* is not recognisable — only the plate is.
3. **One aspect ratio** (`16/10` on the hero, `1/1` in cards, `4/3` in rows) with `object-fit` on an SVG; there is no consistent crop contract.
4. **No fallback** for a recipe with no `emoji` — verify: `FoodVisual` should degrade to the plate + initial, not an empty plate.
5. **The home hero illustration** (ingredient chips cascading into a floating meal card) is a *diagram*, not food, and reads as a product demo — fine for an empty state, wrong as the permanent hero once a user has cooked.

**Recommendation (no purchases, no stock, no AI imagery):**

- **Keep `FoodVisual` as the system.** Formalise it: fixed `4:3`, `1:1` and `16:9` variants; plate + glyph + garnish always; a documented palette rotation.
- **Commission nothing yet.** Instead, establish an *ingredient* visual language with the same plate geometry: 8–12 hand-drawn SVG ingredient shapes (tomato, onion, egg, paneer, spinach, dal, rice, chilli, ginger, garlic, lemon, coriander) drawn to match the garnish line weight. These appear in the kitchen list, missing-item chips and the scan result — the three places where emoji currently look weakest. This is the highest-leverage imagery work and it is native SVG, so it costs no assets.
- **Recipe photography:** only worth it if you can shoot 12–20 dishes yourself in one consistent session (same light, same plate family, 45° angle, warm background, 4:3). If that is not happening in the next quarter, do not start with stock — a photography system with one real photo and twenty plates looks worse than twenty plates.
- **Fallbacks:** plate + monogram for missing glyphs; a neutral `EmptyState` illustration for no-results; never a grey box.

---

## 6. PART 6 — Accessibility and responsiveness

### 6.1 Confirmed issues

| # | Issue | Evidence | WCAG | Fix |
|---|---|---|---|---|
| A1 | Auth form inputs have **no labels** | `AuthCard.tsx:167-193` | 3.3.2, 1.3.1 | Visible or sr-only `<label>`; persistent hint |
| A2 | Auth skeleton is `aria-hidden`, indefinite, unannounced | `AuthCard.tsx:155-164` | 4.1.3 | Visible "Checking…" + `role="status"` + timeout fallback. (Root cause §1.1) |
| A3 | Inactive nav labels 3.03:1 at 10 px | `BottomNav.tsx` | 1.4.3 | `text-muted` (4.94), 11 px |
| A4 | Active nav label 3.96:1 | `BottomNav.tsx` | 1.4.3 | `flame-deep` / `flame-text` |
| A5 | Primary CTA white-on-flame **4.33:1** | `ui.tsx` Button flame, Home CTAs | 1.4.3 (16 px bold is below the 18.66 px bold threshold) | Darken fill to ~#b84a22 or use `ink` label |
| A6 | "Cook again" 4.31:1 **and** 30 px tall | `ProfileScreen.tsx:530` | 1.4.3, 2.5.8 | `flame-text` + 44 px |
| A7 | Savings pill gold-on-gold-soft 4.41:1 | recent meals | 1.4.3 | `gold-text` |
| A8 | Olive tagline 3.47:1 at 10.5 px | `WelcomeGate` intro | 1.4.3 | `olive-text` |
| A9 | Flame eyebrows/error text 3.96–4.14 at 12–13 px | multiple screens | 1.4.3 | `flame-text` |
| A10 | Settings switches are **32 × 56 px** (`h-8 w-14`) | `ProfileScreen.tsx:704`, `786` | 2.5.8 (24 px min — passes) but below the 44 px platform norm | Wrap in a 44 px row with the label as the tap target; or `h-9 w-16` |
| A11 | Preference chips ~40 px tall vs 44 px `Chip` elsewhere | `ProfileScreen.tsx:189-195` | 2.5.8 (passes 24) but inconsistent | Unify at 44 |
| A12 | Delete dialog: `role="dialog" aria-modal="true"` but **no labelledby, no initial focus, no focus trap, no Escape, no focus return** | `ProfileScreen.tsx:266-304` | 2.4.3, 4.1.2 | Add all five; or use a native `<dialog>` |
| A13 | Feedback confirmation ("Got it — thank you. 🙏") is a plain span | `ProfileScreen.tsx:582` | 4.1.3 | `role="status"` |
| A14 | Week strip days have no accessible names | `ProfileScreen.tsx:~330` | 1.1.1 | `aria-label="Mon, 1 meal"` + visible weekday initials |
| A15 | Single-select chip groups (Diet / Skill / Goal / Servings / Budget) are unlabelled groups of `aria-pressed` buttons — no `role="radiogroup"`, no `aria-labelledby` tying the visible label to the group | `ProfileScreen.tsx:189-195`, `~430-480` | 1.3.1, 4.1.2 | Group with `role="radiogroup" aria-labelledby`, `aria-checked`, arrow-key roving focus — or keep buttons but attach the label and announce the selection |
| A16 | 320 px: "DISCOVER" overflows its nav column | `audit-work/home-320.png` | 1.4.10 (reflow) | Reduce tracking / label size below 360 |
| A17 | Desktop: cards and search fields 1,072 px wide; Scan panel ~1,900 px | §7.2 | 1.4.10 (readability, not strictly reflow) | Content `max-w-[900px]` at ≥lg or a real two-column layout |
| A18 | Recent-meal rows: truncation to 7 characters + 3-line wrapping dates | `ProfileScreen.tsx:498-536` | 1.4.4 (no loss of info) | Reflow at <400 px (§7.3) |

### 6.2 What is already correct — do not regress

- Global `:focus-visible` ring (`globals.css:454`) — present and visible on light surfaces.
- `@media (prefers-reduced-motion: reduce)` block (`globals.css:461`) — present; verify the shimmer/pulse loops are covered by it (they animate `transform`/`opacity`, so confirm).
- `Chip` and primary buttons meet 44 px.
- Icon-only controls mostly carry `aria-label` (`Clear search`, `Toggle filters`, `Remove {ingredient}`).
- Search inputs are labelled on Discover and Kitchen.
- **Missing:** there is **no skip link** anywhere in the shell (`SafeArea`, `TopNav`) — with a fixed nav and long screens this should be added.
- Landmarks: navs are labelled (`aria-label="Primary"`, Discover's per-eyebrow subnav).
- Headings: `SectionTitle` renders a real `<h2>` by default (`ui.tsx:173-185`), so Profile's section structure is sound — keep it.

### 6.3 Responsive contract

| Breakpoint | Expected | Current |
|---|---|---|
| 320–359 | compact nav labels, single column, no truncation | nav overflow, truncation |
| 360–639 | single column, 20 px gutters | OK |
| 640–1023 (tablet) | 2-column grids, wider gutters, nav still bottom or side rail | only grid changes; layout is a stretched phone |
| ≥1024 | max-width content + optional secondary column, top nav | full-bleed stretching to 1,072 px |
| ≥1440 | centred, capped (`max-w-[1200px]`), generous margins | stretched |

The shell's `max-w-md lg:max-w-6xl` (`SafeArea.tsx`) is the source of the desktop stretching: it widens the *column* rather than introducing a **layout**. Profile at 1280 should be a 2-column settings layout (identity + stats left, preferences + recent meals right) with a 720 px max column, not one 1,072 px column.

---

## 7. Prioritised backlog P0–P3 (deliverable item 8)

### P0 — ship-blocking (breaks the product, not taste)

| ID | Item | Files | Effort |
|---|---|---|---|
| P0-1 | `initAuthListener()` never called → session never restored, account UI permanently loading, gate bypassed | `src/components/SafeArea.tsx` (mount effect) or `src/lib/store/index.ts` bootstrap | S |
| P0-2 | `AuthCard` indefinite silent skeleton → add status text, timeout fallback, retry | `src/components/AuthCard.tsx` | S |
| P0-3 | Account action row: 4 buttons in 318 px, no wrap → restructure (also fixes a11y ordering) `[code-only]` | `src/components/screens/ProfileScreen.tsx:234-257` | M |
| P0-4 | Product decision: gate vs guest-first (§1.1) — needed before P0-1 ships | — | decision |

### P1 — high impact on perceived quality and compliance

| ID | Item | Files |
|---|---|---|
| P1-1 | Contrast pass: nav labels, CTA label, flame/gold/olive text tokens | `globals.css`, `BottomNav.tsx`, `ui.tsx`, `ProfileScreen.tsx` |
| P1-2 | Auth inputs labelled; error `role="alert"`; busy `role="status"` | `AuthCard.tsx` |
| P1-3 | Recent-meal row reflow at <400 px; 44 px "Cook again"; no name truncation | `ProfileScreen.tsx:489-543` |
| P1-4 | One stats surface; zero-state hidden; `grid-cols-2` when 2 items; "on this device" labelling; dedupe local vs server | `ProfileScreen.tsx:320-372`, `890-978`; `store/index.ts:1005` |
| P1-5 | Remove streak / "tonight" / guilt copy from Profile, Home, Cooking Mode, nudge, auth, privacy | `nudge.ts`, `ProfileScreen.tsx`, `HomeScreen.tsx`, `CookingMode.tsx`, `AuthCard.tsx` |
| P1-6 | Delete dialog: labelledby + focus trap + Escape + focus return | `ProfileScreen.tsx:266-304` |
| P1-7 | Desktop layout: cap content width, 2-column Profile, constrain search fields | `SafeArea.tsx`, `ProfileScreen.tsx`, `DiscoverScreen.tsx`, `KitchenScreen.tsx` |
| P1-8 | `warm-glow` audit: one feature card max; move utilities into Tailwind layers | `globals.css:230+`, `ProfileScreen.tsx`, `HomeScreen.tsx` |

### P2 — consistency and system

| ID | Item |
|---|---|
| P2-1 | `ScreenHeader` component; unify Profile eyebrow with `.kicker` |
| P2-2 | Type scale tokens; eliminate 138 arbitrary sizes |
| P2-3 | `SettingRow` / `SegmentedControl` / `Field` / `ListRow` / `StatBlock` / `Banner` |
| P2-4 | Unify empty states (4 → 2) and loading states (4 → 2) |
| P2-5 | Unify Scan CTA (flame everywhere) and Scan glyph |
| P2-6 | Spacing scale sweep; Profile grouping (diet/skill/goal/servings/budget in one card) |
| P2-7 | Delete dead `_SignatureScanOffer`; fix malformed JSX at `HomeScreen.tsx:1241+` |
| P2-8 | Week strip accessible names + legend |
| P2-9 | Switch targets to 44 px rows; unify with chips |
| P2-10 | 320 px nav tracking/labels |

### P3 — craft and future

| ID | Item |
|---|---|
| P3-1 | Ingredient SVG set to replace emoji in kitchen/scan/missing chips |
| P3-2 | `FoodVisual` aspect-ratio variants + monogram fallback |
| P3-3 | Photography pilot (12–20 dishes, self-shot) — only after approval |
| P3-4 | Cooking Mode: make the primary step action the loudest element |
| P3-5 | Motion budget: one expressive moment per screen |
| P3-6 | Copy lint (banned terms: tonight/dinner-default/streak/exact/missed you) in CI |

---

## 8. Current vs proposed Profile experience (deliverable item 4)

### Current (as rendered at 390 px, 2,646 px tall)

```
[eyebrow] PROFILE
Hey Tommy
Signed out — your progress lives on this device.
(long supporting paragraph)

┌ Save your cooking progress ─────────────┐
│ copy: streak, meals, preferences…       │
│ ▢ 52px  (blank, aria-hidden)            │
│ ▢ 52px  (blank, aria-hidden)            │
│ ▢ 52px  (grey, aria-hidden)             │
│ (no inputs, no labels, no buttons)      │
└─────────────────────────────────────────┘

┌ This week (warm-glow) ──────────────────┐
│ No home-cooked meals yet this week      │
│ 0 meals cooked   0g protein   [ hole ]  │
└─────────────────────────────────────────┘

FOR YOU
Your kitchen missed you. One quick meal
tonight and the streak is back on.

Name        [ Tommy            ]
Diet        [veg][egg][non-veg]
Skill       [beginner][…]
Goal        [protein][…]
Servings    [1][2][3]
Budget      [₹][₹₹][₹₹₹]

Recent meals
┌ 🍳  Egg Ma…        saved ~₹94  ┐
│     5 Nov · 1 serving  [Cook again 30px]
├ 🍳  Paneer …                  ┤
│     3 Nov · 1 serving  [Cook again]
└───────────────────────────────┘

Notifications / Opportunity toggles …
[Privacy & deletion]  disclaimer footer
```

### Proposed

```
PROFILE                             (kicker, muted, one style)
Your kitchen, remembered.           (display-lg)
17 meals · 6 this week · since October

┌ Account ───────────────────────────────┐
│ Signed out                             │
│ Progress is on this device only.        │
│ [ Sign in or create an account ]        │
│ You can keep cooking without one.       │
└─────────────────────────────────────────┘
   (signed in →
    email · "Backed up just now" · [Sync]
    then one quiet row: Sign out)

┌ Your cooking · last 7 days ────────────┐
│ 6 meals    142g protein    est. ₹540   │
│ M T W T F S S   (labelled dots)        │
│ On this device            (or "Synced")│
└─────────────────────────────────────────┘
   (empty week → card omitted entirely)

┌ Preferences ───────────────────────────┐
│ Name            Tommy              →   │
│ Diet            Vegetarian         →   │
│ Skill           Beginner           →   │
│ Cooking for     2 servings         →   │
│ Budget          ₹₹                 →   │
└─────────────────────────────────────────┘
   (each row 56px, hairline separated,
    opens a sheet — no 6 loose chip groups)

Cooked recently                            (title)
┌ 🍳  Paneer Egg Bhurji                 ┐
│ 5 Nov · 1 serving · est. ₹94 saved     │
│ [ Cook again ]         (44px, quiet)   │
└────────────────────────────────────────┘

┌ Notifications ─────────────────────────┐
│ Weekly summary            [ on ]       │
└─────────────────────────────────────────┘

Help us improve  ▸   (collapsed)
─────────────────────────────────────────
Privacy & deletion · Estimates, not advice
```

What changes, in one line each:

1. One honest header line instead of a paragraph.
2. Account card always shows a **real** control, and states the truth about where data lives.
3. One stats band, source labelled, zero state omitted.
4. Nudge removed from Profile entirely.
5. Preferences become rows (scannable, 1/3 the height) instead of six chip blocks.
6. Recent meals become readable two-line rows with a 44 px action.
7. Notifications and feedback collapse to single rows.
8. Destructive/legal actions move to a quiet footer group, out of the primary card.

Estimated effect: page height at 390 px from ~2,646 px to ~1,450 px, with more information legible.

---

## 9. Proposed component hierarchy and design direction (deliverable item 9)

### Direction

**"A quiet kitchen notebook, not a dashboard."** Profile is a *record* and a *control panel*, not a place to be sold to. Editorial serif for the one heading, sans for everything operational, no glow, no nudges, no emoji. The screen should feel like the back page of a well-made cookbook: name, a few honest numbers, what you prefer, what you cooked, and the exits.

### Hierarchy

```
<ProfileScreen>
  <ScreenHeader eyebrow title lede? actions? />        ← new shared primitive
  <AccountCard state="guest" | "signedIn" | "checking">
    <AccountStatus />                                  ← email / backup state / spinner + text
    <PrimaryAction />                                  ← one only
    <QuietActionRow />                                 ← Sign out (signed in only)
  </AccountCard>
  <CookingStatsCard source="local" | "server">         ← one surface, existing component revised
    <StatRow items={[…]} />                            ← count-driven layout
    <WeekStrip labelled />
    <SourceNote />
  </CookingStatsCard>
  <PreferencesCard>
    <SettingRow label value onOpen />  × 5             ← opens <PreferenceSheet>
  </PreferencesCard>
  <RecentMeals>
    <ListRow                               ← new primitive
      visual={<FoodVisual size="sm" />}
      title secondary meta
      action={<Button variant="quiet" size="md">}
    />
    <InlineEmpty />
  </RecentMeals>
  <NotificationsCard><SettingRow … /></NotificationsCard>
  <FeedbackDisclosure />                               ← collapsed by default
  <FooterLinks />                                      ← Privacy & deletion, disclaimer
  <DeleteAccountDialog />                              ← modal, focus-trapped
</ProfileScreen>
```

New primitives live in `src/components/ui.tsx` (or `src/components/ui/` if it grows): `ScreenHeader`, `SettingRow`, `SegmentedControl`, `ListRow`, `StatBlock`/`StatRow`, `Field`, `InlineEmpty`, `Banner`, `Disclosure`, `Modal`.

`PreferenceSheet` (diet/skill/goal/servings/budget) is a new **presentation** component only — it reads and writes the same store fields; no logic changes.

---

## 10. Exact files per proposed change (deliverable item 10)

| Change | Files |
|---|---|
| P0-1 auth boot | `src/components/SafeArea.tsx` (mount effect) or `src/lib/store/index.ts` (guarded bootstrap); test: `src/**/store/*.test.ts` + new mount test |
| P0-2 card fallback | `src/components/AuthCard.tsx` |
| P0-3 account actions | `src/components/screens/ProfileScreen.tsx:234-257` |
| P1-1 contrast tokens | `src/app/globals.css` (add `*-text` tokens), `src/components/BottomNav.tsx`, `src/components/ui.tsx`, `src/components/screens/ProfileScreen.tsx` |
| P1-2 auth labels | `src/components/AuthCard.tsx` |
| P1-3 recent rows | `src/components/screens/ProfileScreen.tsx:489-543`, `src/components/FoodVisual.tsx` (size prop) |
| P1-4 stats | `src/components/screens/ProfileScreen.tsx:320-372`, `890-978`; `src/lib/store/index.ts:1005-1035` (**read-only compute** — no schema change) |
| P1-5 copy | `src/lib/engine/nudge.ts`, `src/components/screens/{ProfileScreen,HomeScreen,CookingMode,MealDetailScreen,ScanScreen,WelcomeGate}.tsx`, `src/components/AuthCard.tsx`, privacy page |
| P1-6 dialog a11y | `src/components/screens/ProfileScreen.tsx:266-304` (+ shared `Modal` if extracted) |
| P1-7 desktop | `src/components/SafeArea.tsx`, `ProfileScreen.tsx`, `DiscoverScreen.tsx`, `KitchenScreen.tsx`, `ScanScreen.tsx` |
| P1-8 warm-glow | `src/app/globals.css:230+`, `ProfileScreen.tsx`, `HomeScreen.tsx` |
| P2-1..6 system | `src/app/globals.css`, `src/components/ui.tsx`, all `src/components/screens/*` |
| P2-7 dead code | `src/components/screens/HomeScreen.tsx:1241+` |
| P3-1 ingredient SVG | new `src/components/IngredientGlyph.tsx`, `KitchenScreen.tsx`, Home missing-chips, `ScanScreen.tsx` results |
| P3-2 visual variants | `src/components/FoodVisual.tsx`, `RecipeCard` |

**Not touched, per scope:** scanner logic, Gemini calls, API routes/contracts, recommendation engine, recipe data, nutrition/cost maths, cooking step logic, Supabase schema/RLS/auth *logic*, analytics events, Capacitor/Android.

---

## 11. Regression risks and verification plan (deliverable item 11)

### Risks

| Change | Risk | Mitigation |
|---|---|---|
| P0-1 boot call | Gate starts blocking users; duplicate listeners in StrictMode; SSR/hydration mismatch; local-only users lose access if gate is hard | Idempotent guard + client-only effect; decide gate vs guest-first **first**; test signed-out, signed-in, expired-token, offline |
| P0-1 boot call | A previously-broken assumption ("no session" == "guest") may be load-bearing in tests/snapshots | Run full suite; check `WelcomeGate` tests |
| P0-2 fallback | Timeout too short on slow networks → flashes the form | 8 s timeout, cancel on resolve, only show fallback once |
| P1-4 stats | Changing display must not alter `weeklyProgress` semantics; server/local merge is data-layer | **Display-only in this pass**; do not merge histories without a separate approved change |
| P1-5 copy | Copy is asserted in tests; analytics strings may key off text | `grep` tests for strings; keep event names unchanged |
| P1-6 dialog | Focus trap can trap focus on unmount | Return focus to trigger; test keyboard-only |
| P1-7 layout | Max-width caps can break the Scan full-bleed design | Scope the cap to text screens; Scan handled separately |
| P2-2 type sweep | Visual regressions across every screen | One PR per screen group; screenshot 390 + 1280 before/after |
| Any | `warm-glow`/layer change alters every card at once | Move utilities into `@layer components` and diff visually first |

### Verification plan (per change, then at the end)

1. **Static:** `npx tsc --noEmit` → `npm run lint` → `npm test` → `npm run build`.
2. **Auth matrix (required for P0):** fresh tab signed out · signed in with stored session · expired token · signed out then in · sign out returns to guest Profile · delete-account dialog keyboard-only. Confirm `authReady` flips and `AuthCard` leaves the skeleton.
3. **Contrast:** re-measure every pair in §4.1 with the new tokens; no text below 4.5:1 except ≥18.66 px bold.
4. **Responsive:** 320 / 360 / 390 / 768 / 1280 / 1440. Specifically: nav label fit at 320, recent-meal row at 360, Profile 2-column at ≥1024, search field width at 1280.
5. **Keyboard:** Tab order through Profile (header → account → stats → preferences → recent → notifications → footer), visible focus on every control, Escape closes sheet/dialog, focus returns.
6. **Screen reader (VoiceOver):** form labels announced, stats labelled with units and period, week dots named, dialog titled, status messages announced.
7. **Reduced motion:** shimmer, pulse, reveals disabled/instant.
8. **Data:** a week with 0 cooks, 1 cook, multiple cooks on the same day, and savings = 0 must all render sane numbers with no empty grid columns.
9. **Regression screenshots:** Home, Discover, Kitchen, Scan, Meal Detail, Cooking Mode at 390 and 1280, compared before/after.

**Definition of done for the Profile pass:** no blank controls in any auth state; one labelled account action; one stats surface with a stated source; no streak/tonight copy on the screen; all text ≥4.5:1; all targets ≥44 px; 320 px has no clipping; signed-in and signed-out both photographed.

---

## 12. Evidence index

Screenshots in `audit-work/` (audit artefacts; not app assets):

| File | What it shows |
|---|---|
| `profile-mobile-top.png` | Profile header + the stuck account card, 390 px |
| `profile-mobile-full.png` | Full-page Profile, 390 px (2,646 px tall) |
| `profile-mobile-390.png` | Viewport capture |
| `profile-mobile-mid.png` | This-week card + FOR YOU nudge |
| `profile-mobile-prefs.png` | Preference chip blocks |
| `profile-mobile-bottom.png` | Recent meals, notifications, footer |
| `profile-desktop-1280.png` | Profile stretched to one 1,072 px column |
| `discover-desktop-1280.png` | 1,072 px search field + grid |
| `kitchen-desktop-1280.png` | Ink empty-state CTA vs flame elsewhere |
| `scan-desktop-1280.png` | Full-bleed dark slab + detached Back pill |
| `meal-desktop-1280.png` | Meal Detail / story panel |
| `home-320.png` | 320 px: nav label overflow ("DISCOVER"), "Cook tonight" chip |

---

## 13. What I did not do

- No application source file was modified.
- Nothing was committed, pushed or deployed.
- No dependency, asset, image or theme was added.
- The scanner, Gemini integration, API contracts, recommendation engine, recipe data, nutrition maths, cooking logic, auth logic, Supabase schema/RLS, analytics and Capacitor/Android config were read only where needed for evidence and left untouched.

**Next step is yours:** approve the P0 fix (and choose gate vs guest-first), or approve a subset of the P1 list. I will not implement anything until you say so.

---

## 14. Phase 2 implementation status

Everything in this review that concerns **Profile** was implemented in Phase 2. The audit text above is kept as the point-in-time record; this section is what shipped.

### Files changed

| File | Change |
|---|---|
| `src/app/globals.css` | Four derived, text-safe tokens added: `--color-flame-text #8f3d1a`, `--color-flame-cta #b2471f`, `--color-gold-text #6f4f1d`, `--color-olive-text #5f612c`. Approved brand hexes untouched. |
| `src/components/ui.tsx` | `Button` primary fill → `flame-cta` (white label 5.5:1, was 4.33:1). `Pill` savings/time tones → `gold-text` / `flame-text`. `Button` typed `ComponentProps<"button">` so `ref` composes (React 19). |
| `src/components/BottomNav.tsx` | Inactive labels `text-muted/75` → `text-muted` (4.94:1). Label row `py-1.5` → `py-2.5` (38 → 44 px+ targets). Active label stays `text-ink`. |
| `src/lib/store/index.ts` | `weeklyProgress` de-duplicates one dish per local day (`mealKey`) before counting — the same rule the server applies on `session_id`. No other maths touched. |
| `src/components/screens/ProfileScreen.tsx` | One statistics surface; recent-meal rows rebuilt; copy rewritten; delete dialog a11y; switch hit areas; two-column desktop layout; guest invitation instead of an always-open form. |
| `src/components/AuthCard.tsx` | "Optional — you can keep cooking without an account." added to the request form. |
| `src/lib/store/__tests__/weekly-progress.test.ts` | New: 5 tests for double-fire, same-day different dishes, out-of-window rows, the 7-day series and no invented savings. |
| `TopNav`, `HomeScreen`, `CookingMode`, `RecipeCard` | Primary fills moved from `bg-flame` to `bg-flame-cta` so every white-on-terracotta CTA label clears 4.5:1 (nine call sites). |

### Before → after

| Area | Before | After |
|---|---|---|
| Statistics | Two surfaces (device "This week" + server "Cooking stats") that could disagree; `0 meals / 0g` card under a header saying the same thing; empty third grid column at zero savings | One card, "Your cooking · last 7 days", from de-duplicated device history plus an "all time / on this device" row; whole card omitted when nothing has ever been cooked |
| Guest | Full sign-in form permanently at the top of Profile, no statement that the account was optional | Compact invitation (what an account saves, one primary action, "Optional — everything works without an account"); the shared form opens on request and closes with "Not now — keep cooking as a guest" |
| Signed in | "Backed up" pill asserted success unconditionally | Pill reads "Synced" only after a sync timestamp; failure reads "Retry pending" + honest sentence; actions wrap instead of overflowing |
| Recent meals | 11–13 px names clipped by a fixed row, dates like "12/10/2026", `Cook again` a text link | Two-line 15 px names, `Today` / `Yesterday` / `12 Oct`, 44 px `Cook again`, `est. ₹X saved` only when positive, real empty state |
| Copy | "Cook tonight", "Dinner", streak/target nudge inbox | No streak language, no assumed meal time, no guaranteed nutrition; the nudge inbox is gone from Profile |
| A11y | 3.03:1 nav labels, 4.33:1 CTA labels, 3.96:1 eyebrow/errors, 20 px switch, unlabelled delete dialog | All text ≥4.5:1, 44 px switch hit area, `aria-labelledby` + initial focus + Escape + focus return on the dialog, `role="group"` on each preference set, `role="status"` on feedback |
| Desktop | One 1,072 px column of phone cards | Two columns from `lg`: record (account, stats, preferences) left, recent meals / notifications / feedback right; content capped at `max-w-6xl` |

### Verified

- `npx tsc --noEmit`, `npm run lint`, `npm test` (722 tests: 721 passed, 1 skipped, after the double-count fix), `npm run build` — all clean.
- Live in Chromium at 320 / 360 / 390 / 430 / 768 / 1024 / 1280 / 1440 px: no horizontal overflow at any width, single column below `lg`, 524 + 524 px columns at 1280–1440, page height 2.7 k → 1.67 k on desktop.
- Empty state checked in a clean browser profile: no stats card, no 0/0, "Nothing marked cooked yet" header, recent-meals empty copy, no streak text.
- Screenshots: `phase2-390-guest.png`, `phase2-profile-1280.png`, `phase2-profile-1280-stats.png`.

### Still open (deliberately not in this phase)

- Authenticated Profile could not be re-inspected live: no credentials were supplied and the local Supabase session was signed out during P0 testing.
- `WelcomeGate` still promises "your kitchen backs up to your account" and only appears for recovery/confirmation flows.
- Preference chips still carry emoji; the audit's imagery/illustration pass is separate.
- The nav label reads "KITCHEN" for a pantry screen, and Discover uses a magnifier — naming/iconography decisions, not defects.

---

## 15. Final verification pass (statistics, CTAs, regressions)

### 15.1 Client week rule vs server session dedupe

| | Client `weeklyProgress` (`src/lib/store/index.ts:1094`) | Server `record_cooking_completion()` (`supabase/migrations/0003_cooking_stats.sql:135`) |
|---|---|---|
| Unit | one `recipeId` + one local day (`mealKey`, `index.ts:1044`) | one `session_id` (UNIQUE, `0003:51`) |
| Duplicate write | `logCookedMeal` **replaces** the same-day row for that recipe (`index.ts:540-549`) | `ON CONFLICT (session_id) DO NOTHING` → `'duplicate'` |
| Session identity | `beginCookingSession()` mints one token per CookingMode mount (`index.ts:746`) | `session_id = 's_' || user_id || ':' || token` (`0003:163`) |

They are equivalent **for the cases the app can actually produce**, because one cooking session = one recipe (CookingMode is per recipe), and a double-fired completion inside a session reuses the token while the local write replaces rather than appends. Two rows on one day for the same dish can only occur if the dish is genuinely cooked twice in two sessions — the server then stores two rows and counts two, while Profile shows one. That divergence is deliberate (the Profile counts distinct dishes per day) and is now pinned by `weekly-progress-equivalence.test.ts`.

**New defect found and fixed:** a history row with a non-finite `cookedAt` fell through both range comparisons (`NaN < x` and `NaN > x` are false) and was counted once in each of the seven days — an invalid record inflated the week sevenfold and inflated savings and protein with it. `weeklyProgress` now skips non-finite timestamps (`index.ts:1116`). Two tests cover it, including "a bad row must not suppress good ones".

**Data-layer defect — FIXED (migration 0007).** The client wrote every signed-in meal twice: `cooking_completions` via the RPC (`index.ts:558`) *and* the legacy `completed_meals` table via `syncMeals → insertCompletedMeals` (`index.ts:333-339`, `supabase-data.ts:150-170`). The old `cooking_stats` view unioned both tables (`0003:62-69`), so a post-migration meal counted twice.

- `supabase/migrations/0007_cooking_stats_dedupe.sql` — view rebuilt: `completed_meals` is read one row per (user, dish, local day) and only when the session log has no completion for that dish-day. `cooking_completions` remains session-level, so two genuine sessions of one dish on one day still count twice. No table, policy, grant or column changed; `security_invoker` re-asserted.
- `src/lib/auth/supabase-data.ts` — `fetchCompletedMeals()` now reads **both** stores and returns one entry per dish-day, session row winning. This is what stops `syncMeals` re-uploading a meal the RPC already recorded (the legacy mirror now runs only for pre-session-log history or a cook whose RPC failed), and it keeps cross-device restore complete.
- `src/lib/store/index.ts` — comment on the `missingRemotely` write path; no behaviour change beyond the new remote set.

Verified on a scratch PostgreSQL 17 database (created and dropped for the check, seeded with every case):

| Case | Rows | Before 0007 | After 0007 |
|---|---|---|---|
| Same meal in both tables | 1 completion + 1 legacy | 2 | **1** |
| Legacy-only meal | 1 legacy row | 1 | 1 |
| Two sessions, same dish, same day | 2 completions | 2 | 2 (intended) |
| Duplicate legacy rows, same dish-day | 2 legacy rows | 2 | 1 |
| **Total** | 9 rows, ₹379 savings | **9 meals / ₹379** | **6 meals / ₹279** |

Streak (5 distinct days), `last_completed_at`, per-user isolation and `security_invoker=true` all unchanged; the migration is idempotent (re-ran cleanly). New tests: 3 in `supabase-data.test.ts` (union, collapse, same dish different days) and 2 in `sync.test.ts` (no legacy mirror for a session-log meal; legacy mirror still preserves a meal whose RPC failed).

### 15.2 Authenticated Profile

Not verifiable live: this browser profile holds **no Supabase session** (`localStorage` has only `ruchi.store.v1`, `ruchi.analytics.v1`, `ruchi.content.v1`; `account` is deliberately excluded from `partialize`, `index.ts:885-900`, so it cannot be seeded). No credentials were requested or used. The signed-in branch was reviewed statically only: identity + sync pill (`ProfileScreen.tsx:240-262`), four wrapping actions incl. sign-out (`:264-288`), notification channel switches (`:700-720`), delete confirmation dialog (`:292-345`).

### 15.3 Nudge inbox removal

Removed from Profile: the effect that called `buildNudges()`, `upsertNudges()` and `markNudgesRead()`, plus the inbox markup. `lib/engine/nudge.ts` generates six nudges; five carried banned framing ("Dinner is already in your kitchen", "Breakfast?", "Keep the streak alive tonight", "One quick meal tonight and the streak is back on", and a savings celebration). Inventory/expiry context is still available on Kitchen, recipe suggestions on Home, and push "Dinner nudges" as an opt-in channel — so no capability is unreachable, but the single in-app suggestion panel is gone. `buildNudges`, `nudges`, `upsertNudges` and `markNudgesRead` now have **no UI consumer** (dead surface, still exercised by tests). Decision needed: retire the engine, or rebuild the inbox on Home with copy that obeys the product scope.

### 15.4 CTA fill (`bg-flame-cta` #b2471f)

| Surface | Element | Label | Ratio |
|---|---|---|---|
| TopNav | Scan pill (`TopNav.tsx:69`) | white 14 px 600 | 5.51:1 (hover 6.02:1) |
| Home | Scan/primary CTAs (`HomeScreen.tsx:825,1048,1147,1214,1261`) | white 16 px 700 | 5.51:1 |
| Discover | no flame CTA — cards open the detail screen | — | n/a |
| RecipeCard | "Cook this" (`RecipeCard.tsx:204`, used on Home/Kitchen via `onCook`) | white 14 px 700 | 5.51:1 |
| Meal Detail | "Start cooking" ×2 (`MealDetailScreen.tsx:163,396`, `variant="flame"` → `ui.tsx:38`) | white 16 px 700 | 5.51:1 |
| Cooking Mode | "Start" / "Next" (`CookingMode.tsx:467,565`) | white 14–15 px 700 | 5.51:1 |
| Scan | CTA is `bg-cream text-ink` on the dark slab (`ScanScreen.tsx:377`) — deliberately not flame | ink on cream | 12:1 |
| BottomNav | Scan tile icon (`BottomNav.tsx:39`) stays `bg-flame` — graphic only | white icon | 4.33:1 (≥3:1 for graphics) |

States: hover `bg-flame-deep` (#a8431f) 6.02:1; focus is global `:focus-visible` 2 px flame ring at 2 px offset (3.96:1 vs cream, ≥3:1 UI); pressed `active:scale` only, no colour change; disabled exists only on `Button` (`ui.tsx:47`, `disabled:opacity-40` + `pointer-events-none`), and disabled controls are exempt from contrast minimums. Reduced motion neutralises transitions/animations (`globals.css:468-480`).

Remaining cross-screen contrast issue (pre-existing, not a CTA): Scan's "Or type…" text button uses flame at 13 px (≈4.0:1 on cream) — below 4.5:1.
