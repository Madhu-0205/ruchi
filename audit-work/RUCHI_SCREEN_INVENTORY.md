# RUCHI — Screen Inventory (Phase A)

**Date:** 2026-11-12
**Method:** source inspection of `src/app` and `src/components`, plus browser walkthrough at
390 × 844 on `next dev` (localhost:3017). No source modified.

---

## 1. Route-level inventory

| Route | File | Renders | Notes |
| --- | --- | --- | --- |
| `/` | `src/app/page.tsx` | `null` | The SPA shell lives in `SafeArea`; all app screens are client state |
| `/privacy` | `src/app/privacy/page.tsx` | Server-rendered policy | Only public document route |
| `/sso-callback` | `src/app/sso-callback/page.tsx` | Clerk handoff | Auth only |
| `error` / `global-error` / `not-found` | `src/app/*.tsx` | Fallbacks | — |
| `/api/analyze-ingredients` | `route.ts` | POST image → ingredients | Gemini 2.5 Flash → Flash-Lite fallback; 8 MiB cap |
| `/api/auth/identity` | `route.ts` | Session identity | — |
| `/api/account/delete` | `route.ts` | Account deletion | — |
| `/api/notifications/*` | 5 routes | subscribe / run / check / engagement / vapid | Web push |

## 2. App screens (client router)

Router: `src/lib/store/screens.ts` — `Screen = home | discover | kitchen | profile | meal |
cooking | scan`; history capped at 20; `go()`, `back()`, `backToHome()`.
Shell: `src/components/SafeArea.tsx`.

| # | Screen | Component | Entry points | Key UI | States |
| --- | --- | --- | --- | --- | --- |
| 1 | Home | `HomeScreen.tsx` (1 391 ln) | boot, nav | hero headline, demo card / featured meal, kitchen chips, "Cook something good", "Quick meals", scan CTA | empty kitchen, returning cook, context nudge, AI re-rank pending |
| 2 | Discover | `DiscoverScreen.tsx` (382 ln) | nav, deep link `?category` | search, filter sheet, 4 category groups, grid | searching, filtered, empty |
| 3 | Recipe detail | `MealDetailScreen.tsx` (465 ln) | card tap, Home featured | emoji hero, 4 stats, servings 1–4, story, HAVE/NEED/PANTRY, delivery math, tips, sticky CTA | have/need/optional, partial nutrition, scaled |
| 4 | Cooking | `CookingMode.tsx` (1 000 ln) | Start cooking, "Cook this", "Let RUCHI choose" | full-screen step, progress, servings, timer, help, exit confirm | running/paused timer, help loading, stop confirm, completed |
| 5 | Kitchen | `KitchenScreen.tsx` (294 ln) | nav | "What can I make now", ingredient search, inventory list, expiry chips | empty, expiring, expanded expiry |
| 6 | Profile | `ProfileScreen.tsx` (1 033 ln) | nav | identity, diet/budget/skill, history, privacy, delete | guest vs account, sync error |
| 7 | Scan | `ScanScreen.tsx` (960 ln) | nav Scan, Home CTA | camera/upload, note, text fallback, confirm | signed-out, permission needed, analysing, results, confirm |

## 3. Navigation chrome

| Component | Breakpoint | Behaviour |
| --- | --- | --- |
| `BottomNav.tsx` | `< lg` | 4 tabs + centred Scan; `aria-current`; 74 px targets [B] |
| `TopNav.tsx` | `≥ lg` | desktop logo + links |
| `WelcomeGate.tsx` | auth states | only recovery / confirmation-required |
| `LogoIntro.tsx` | boot | 1.75 s (0.35 s reduced motion) |

Visibility rule: `SafeArea.tsx` shows nav only on home/discover/kitchen/profile;
cooking is a full-screen overlay (`fixed inset-0 z-50`) with body scroll locked.

## 4. Missing screens vs the North Star

| Expected | Status |
| --- | --- |
| Meal-slot home (breakfast/lunch/snack/dinner) | absent (categories only in Discover) |
| Cooking completion history detail | partially in Profile |
| Allergy / dietary restriction editor | **absent** (pref exists, no UI) |
| Inventory quantity/price/barcode entry | absent |
| Recipe image gallery / photography surface | absent |
| Tomorrow's plan (evening) | absent |
| Onboarding / first-run intent capture | absent (guest-first, defaults applied silently) |

## 5. Screen-level evidence notes

- Home at 390 px: `scrollWidth === clientWidth === 390` — no horizontal overflow. [B]
- Home renders **chicken dishes first** for the default `eggetarian` user because the
  editorial rows bypass diet (`HomeScreen.tsx:336-345`). [B]
- Recipe page at 390 px: 4 stats, no prep/cook split, no batch totals, no ingredient prep
  state. [B]
- Cooking at 390 px: "STEP 1 OF 3", quantities reflect chosen servings, timer Start,
  Exit present, nav hidden. [B]
- Scan at 390 px: account gate for camera/upload; "Type instead" works. [B]
- Kitchen/Profile: source-only in this phase. [S]
