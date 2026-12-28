# RUCHI — STAGE UX-1: Route and Interaction Matrix

Legend: **Browser** = exercised in the real Chromium tab at 390×844 against the production build. **Source** = audited in code and covered indirectly by existing/new tests. **N/V** = not verified.

| Entry point / control | Destination | Result | Evidence |
|-----------------------|-------------|--------|----------|
| Bottom nav — Home | Home (`/`) | PASS (Browser) | Tab click → `/`; heading “What's for dinner, really?” |
| Bottom nav — Discover | Discover (`?screen=discover`) | PASS (Browser) | Tab click → URL `?screen=discover`, “The cookbook” |
| Bottom nav — Scan | Scan (`?screen=scan`) | PASS (source + unit route) | `go("scan")`; route store tested |
| Bottom nav — Kitchen | Kitchen (`?screen=kitchen`) | PASS (source) | `go("kitchen")` |
| Bottom nav — Profile | Profile (`?screen=profile`) | PASS (Browser) | Tab click → `?screen=profile`, “Your profile” |
| Top nav (desktop) — Home/Discover/Plan/Groceries/Kitchen/Profile, Ask, Scan, wordmark | Same screens / Ask sheet / Scan | PASS (source) | Same `useScreen.go` authority; Desktop layout checked at 1440 (no overflow) |
| Home — Scan / Kitchen / Build your own thali / Planner / Grocery | Scan / Kitchen / Builder / Planner / Grocery | PASS (source) | Existing `go()` calls now use history bridge |
| Home — featured thali “View recipe” | Recipe detail (id + servings) | PASS (Browser) | Home → `?screen=meal&id=idli&servings=1` → Back → Home `/` |
| Home — recipe cards / recommendation cards | Recipe detail | PASS (source) | Same `go("meal",{recipeId})`; route stack unit-tested |
| Home — “Cook this” | Cooking mode | PASS (source) | `go("cooking",{recipeId,servings})`; blocked state handled by Cooking overlay |
| Home — “Open the cookbook” / “Browse cookbook” | Discover | PASS (source) | `go("discover")` |
| Discover — search input | Filtered results | PASS (Browser) | Query `egg` → results shown; survives recipe detail Back |
| Discover — Chapters/Shelves, chapter chips, filters, cards | Same Discover context | PASS (Browser + memory test) | Query + results + scroll 420 restored after Back; filter fields held in `useScreenMemory` |
| Discover — recipe card | Recipe detail | PASS (Browser) | `?screen=meal&id=egg-bhurji&servings=1`; Back → Discover `?screen=discover`, query `egg`, scroll 420 |
| Discover — printable cookbook link | `/cookbook` (Next Link client nav) | PASS (source) | Rendered with `next/link`; browser Back returns to Discover route |
| Discover — Ask RUCHI button | Ask sheet | PASS (source, shared overlay hook) | `openAsk()` → overlay entry → Back closes |
| Recipe detail — Back | Origin screen with state | PASS (Browser) | Discover → Paneer Bhurji → Back → Discover with search restored |
| Recipe detail — Start cooking (eligible) | Cooking mode with recipe + servings 4 | PASS (Browser) | Confirmed no allergies → button enabled → `?screen=cooking&id=paneer-bhurji&servings=4` |
| Recipe detail — Start cooking (needs review) | Disabled + reason + Review action | PASS (Browser + test) | Both buttons disabled, `#cook-blocked-reason`, “Review allergy preferences” button |
| Recipe detail — Review allergy preferences | Profile, allergies focused | PASS (Browser) | URL `?screen=profile&section=allergies`; `#allergies` focused, top 96px; return banner shown |
| Profile — confirm “I have no allergies” | Confirmed state; return banner updates | PASS (Browser) | Banner text changed to “Your allergy preferences are saved…” |
| Profile — Return to recipe | Same recipe with same servings | PASS (Browser) | Returned to `?screen=meal&id=paneer-bhurji&servings=4`, 4 still selected, Start cooking enabled |
| Recipe detail — allergy conflict | Hard block + eligible alternative | PASS (Browser + test) | Milk selected: “Contains milk & dairy…”, both buttons disabled, “Try Egg Bhurji instead”; alternative opened Egg Bhurji with Start cooking enabled |
| Recipe detail — Save / Add to plan / Add groceries / Ask RUCHI | Local actions / Ask sheet | PASS (source, unchanged) | Existing handlers preserved |
| Recipe detail — Ingredients “You have / not in your kitchen yet” | Ingredient lists | PASS (Browser + test) | Copy now distinguishes unconfirmed inventory |
| Recipe detail — invalid recipe URL | Not-found card | PASS (Browser) | `?screen=meal&id=does-not-exist` → “We couldn't find that recipe.” + Back + Go to Home |
| Cooking mode — Exit | Recipe detail, same servings | PASS (Browser) | Exit from `?screen=cooking…servings=4` → `?screen=meal&id=paneer-bhurji&servings=4` |
| Cooking mode — first step | No Previous control | PASS (Browser) | `STEP 1 OF 6`, no step Back button |
| Cooking mode — step Back (step 2+) | Previous step | PASS (Browser) | Step 2 shows Back step button |
| Cooking mode — Next / final “I made it 🎉” | Step progression / completion once | PASS (Browser + existing guard tests) | Reached Step 6 of 6, “I made it”, completion view “DINNER DONE… 1 meal” |
| Completion — Back to kitchen | Home, cooking entry replaced | PASS (Browser) | URL `/`; browser Back went to recipe detail, not Cooking |
| Completion — Cook it again | Same recipe from step 1, new cook allowed | PASS (source + existing guard test) | `completionGuardRef.current.reset()` |
| Cooking mode — Allergy review action | Profile with return destination | PASS (source; same flow as recipe detail) | `go("profile",{section:"allergies",returnTo:{meal,recipeId,servings,optionalIds}})` |
| Cooking mode — Stop dialog / Help / Substitutions | Open sheet; Back closes sheet first | PASS (source, shared `useBackClose`) | Overlay entries wired for `cook-stop`, `cook-help`, `cook-sub`; not each exercised in browser |
| Ask RUCHI sheet | Back closes sheet, stays on screen | PASS (Browser) | Back: dialog closed, URL/screen unchanged (Paneer Bhurji) |
| Profile — Privacy & account deletion | `/privacy` | PASS (Browser) | Client route; h1 “Privacy & account deletion” |
| Privacy — Back to RUCHI | Profile `?screen=profile` | PASS (Browser) | Returned to `?screen=profile`, “Your profile” |
| Profile — delete-account dialog | Back dismisses dialog first | PASS (source, shared hook) | `useBackClose` on `delete-account`; not exercised in browser |
| Browser Back / Forward | Previous/next screen with context | PASS (Browser) | In-page `history.back()` → Profile; `history.forward()` → Discover with query `egg`, scroll ~420 |
| Refresh on recipe URL | Same recipe + servings | PASS (Browser) | Reload preserved Paneer Bhurji + serving 4; Back → Home |
| Auth / allergy return after sign-in | Stay on intended screen | N/V (owner-dependent) | Source: `onOwnerChange()` keeps current safe screen; signed-in owner state not visible in this run |

## Journeys from the request that map to different existing surfaces

- **Kitchen → Available ingredients → Recommendations → Recipe detail → Back**: the Kitchen screen is the pantry/inventory manager; inventory-based recommendations are rendered on Home (and Discover search/shelves), not on a separate Kitchen recommendations screen. Home recommendation cards use the same `go("meal")` → Back path verified above. No new recommendations screen was invented.
- **Scan → Ingredient confirmation → Recommendations → Recipe detail → Back**: Scan confirm publishes goal chips and returns to Home, where the goal transfer is consumed and recommendations appear. The Scan flow itself was not rebuilt; Back from a recommendation opened from Home returns to Home with state preserved.
- **Favorites or saved recipes**: saved recipes are the Discover “Saved recipes” chapter and the Home saved shelf; Discover context memory keeps the chapter selected across recipe detail.
- **Meal planner → Selected meal → Recipe detail**: the planner screen does not currently open recipe detail from a planned meal (it manages slots in place). Planner range/start dates are preserved across navigation; no new planner detail link was added.
