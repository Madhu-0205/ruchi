# RUCHI — Indian Visual Identity Audit

Phase A · read-only · 27 November 2026
Companions: `RUCHI_MASTER_PRODUCT_QUALITY_AUDIT.md`, `RUCHI_INDIAN_CULINARY_AUTHENTICITY_AUDIT.md` (ICA-04 typography).

Evidence base: `src/app/globals.css`, `src/app/layout.tsx`, all seven screen components,
`ui.tsx`, `RecipeCard`, `RecipeStory`, `FoodVisual`, `BottomNav`, `TopNav`, and the existing
screenshots in `audit-work/`. **No screen was opened in a browser during this audit**; all
rendered-behaviour statements are marked as such.

---

## 1. The design system that exists

### 1.1 Colour (measured tokens, `globals.css`)

| Token | Value | Role |
|---|---|---|
| `--color-cream` | `#fbf4e9` | page |
| `--color-cream-deep` | `#f4e9d8` | recessed field |
| `--color-surface` | `#fff9f1` | cards |
| `--color-ink` | `#422719` | headings, wordmark |
| `--color-ink-soft` | `#5c3d2a` | strong body |
| `--color-muted` | `#7c6656` | secondary text (documented 4.5:1 on cream) |
| `--color-line` | `#e8d9c8` | hairlines |
| `--color-flame` | `#c9562b` | terracotta accent |
| `--color-flame-text` | `#8f3d1a` | 6.7:1 on cream, 5.3:1 on flame-soft |
| `--color-flame-cta` | `#b2471f` | button fill, white label 5.5:1 |
| `--color-gold` / `-text` | `#8b6526` / `#6f4f1d` | brass, savings (6.8:1) |
| `--color-sage` / `-soft` | `#35452d` / `#e9eee0` | botanical green |
| `--color-olive` / `-text` | `#858744` / `#5f612c` | large text only (6.0:1) |

This is already the vision's palette: warm ivory, terracotta, turmeric/ochre, botanical
green, muted brass, earthy neutrals. Contrast ratios are documented inline beside the tokens,
which is rare and valuable. **The indigo the vision mentions is the only missing hue.**

### 1.2 Typography

- Display: **Fraunces** (variable, `SOFT`/`WONK`/`opsz`), `--font-display`.
- Body: **Inter**, `--font-sans`.
- Both loaded with `subsets: ["latin"]` in `src/app/layout.tsx`.
- Scale tokens (`text-display-xl`, `lede`, `kicker`, `hairline`) give an editorial hierarchy.

No Devanagari, Telugu, Tamil, Bengali or Gurmukhi face is loaded. Consequence: the 22 Telugu
recipe titles and the one Telugu ingredient alias render in whatever the OS supplies. On iOS
that is usually a different serif; on Android it varies by vendor. The result is an
inconsistent, sometimes cramped line inside the most identity-bearing element on the recipe
screen (see ICA-04).

### 1.3 Shape, depth, motion

Radii from 0.5rem to 2rem, soft warm shadows (`--shadow-soft/card/lifted/modal`), a
restrained easing token (`--ease-out-soft`), and named animations (rise, fade, shimmer,
pulse, scanline). Motion is used for presence, not decoration: `Reveal`, `NumberFlow`,
`RecipeStory` scroll beats, a scanline on the scanner.

`RecipeStory` is explicitly built to be skippable, `aria-hidden` (decorative), transform/
opacity only, and reduced-motion-safe — an unusually disciplined implementation.

### 1.4 The "photography" decision

There is **no food photography** and no image CDN. `Recipe.heroEmoji` is the only visual
identity, rendered by `FoodVisual` as: a deterministic warm paper gradient (six palettes
keyed by recipe id) + an ivory plate with rim, well and contact shadow + the dish's emoji on
the plate + a hand-drawn botanical garnish, all inline SVG/CSS.

This is a legitimate, coherent editorial system, and it avoids the two traps the vision
warns about (generic AI food photos, wrong dish for a recipe). It is *not* the same thing as
authentic food photography, and the emoji glyph itself varies by platform — the same dish
looks different on iOS, Android and Windows.

---

## 2. Screen-by-screen assessment

| Screen | System coherence | Notes |
|---|---|---|
| Home | Strong | Editorial hero, featured pick, two supporting sections, recently cooked; `HeroVisual` is decorative and `aria-hidden` |
| Discover | Strong | Group eyebrows ("What's your mood?", "By meal", "By ingredient", "By style"), deterministic shelves, filter sheet |
| Recipe detail | Strongest | Cuisine line, Telugu title, hero visual, YOU HAVE / YOU NEED / OPTIONAL / PANTRY split, nutrition with `—`, cost estimate, story section |
| Cooking mode | Strong | One step at a time, heat + timer + done-cue + safety, `aria-live` announcements, progress |
| Kitchen | Coherent but thin | Emoji map for ~27 ingredients, expiry chips, recommendation rail |
| Scan | Coherent | Camera/upload, scanline, confirm rows, confidence routing, photo-access messaging |
| Profile | Coherent | Stats, preferences, allergy review states with `role="alert"`/`status`, account actions |

**Empty states:** six `EmptyState` usages across screens; copy is product-voiced rather than
generic ("Nothing obvious yet."). **Loading states:** no route-level `loading.tsx`; the app is
client-rendered screens, so skeletons are component-level (`ShimmerSweep`).
**Error states:** `error.tsx`, `global-error.tsx`, `not-found.tsx` exist at app level.

### 2.1 Accessibility (verified in code, not audited with assistive tech)

Present and good:

- Global `:focus-visible` outline and a `prefers-reduced-motion` block in `globals.css`.
- `aria-current="page"` on nav items; `aria-label="Primary"` on the bottom nav; the scan
  button has an explicit label.
- `aria-live="polite"` / `role="status"` in cooking and profile; `role="alert"` on allergy
  errors; `aria-hidden` on decorative visuals; `useReducedMotion` respected by Framer
  components.
- Tap targets: nav items are icon+label full-height buttons; the scan disc is 36 px inside a
  64 px column.

Gaps:

- No automated accessibility test (no axe/jest-axe in the suite). Contrast is documented by
  hand-annotation, not checked by a test.
- The 10 px uppercase nav label is small for low-vision users (contrast is 4.94:1, which
  passes, but size is at the floor).
- `FoodVisual`'s emoji is the only signal distinguishing dishes on a card without reading the
  title; where the visual is `aria-hidden` this is correct for screen readers, but it means
  colour/emoji alone carries recognition for sighted low-literacy users.
- No visible language switcher and no `lang` attributes on Telugu text, so a screen reader
  pronounces Telugu titles with an English voice.

---

## 3. Findings

### IVI-01 — Telugu and other Indian scripts have no font and no language metadata (High)

As above: `subsets: ["latin"]` for both faces, no `lang="te"` on Telugu titles, no
script-specific line height. Correction: add a Telugu face (e.g. Noto Sans/Serif Telugu)
for display and body with `unicode-range`, set `lang` on the element, and re-check the
`text-display-xl` line height at 1.15–1.25 for Telugu's taller ascenders/descenders.
Devanagari, Tamil and Bengali should follow the same pattern before those languages ship.

**Status.** Verified in code; visual result not inspected.

### IVI-02 — Identity is restrained to the point of being generic in-product (Medium)

The tokens are Indian-editorial, but the *applied* language is mostly a warm neutral system:
cards, hairlines, one accent. The Indian signal comes from the plate visual, the serif and
copy voice. There is no textile/block-print layer, no motif system, no brass/copper material
treatment, and no indigo. This is defensible (restraint beats stereotype) but it means the
"born in India" feeling is carried by content and colour temperature rather than by craft.

**Correction (direction, not implementation).** Extend rather than replace: one functional
motif system (e.g. a block-print border used only on section dividers and the story scene),
one deep indigo token for a single semantic role (e.g. "confirmed"/success, or evening mode),
and material treatment on the plate visual rather than decorative mandalas. Explicitly reject
saffron-green-national-flag coding and mandala wallpaper.

**Status.** Assessment, not a defect.

### IVI-03 — Emoji as the only dish identity (Medium)

`heroEmoji` is a single glyph; the palette is derived from the id, so two unrelated dishes can
share an emoji (`🍛` on both a curry and a rice dish) and the glyph differs per platform.
There is no dish-specific visual, which the vision's photography section explicitly requires.

**Correction.** Decide the photography strategy deliberately, in this order:
(a) license a small, dish-specific photo set for the top N dishes, with `source`+`license`
stored and a hard rule that an image is never reused for another dish;
(b) keep the illustrated plate as the fallback and for offline/low-data;
(c) never use generated food images as evidence of authenticity.
This is a content-licensing programme, not a CSS task.

**Status.** Verified; strategy unresolved.

### IVI-04 — No motion budget statement (Low)

Animations are tasteful but unbudgeted: Home runs `Reveal`, `NumberFlow`, hero motion and a
personality rotation; RecipeStory adds scroll-driven beats. On a low-end Android device
(the actual target) this is the most likely source of jank. There is no performance budget
or measurement in the repo.

**Correction.** Define a budget (e.g. no more than one transform-animated group per viewport,
no scroll listeners on cooking mode) and measure on a mid-range Android before adding more.

**Status.** Unverified (no profiling performed).

### IVI-05 — Colour is contrast-annotated but not contrast-tested (Medium)

The comments assert ratios (4.5:1, 6.7:1, 5.5:1). They are plausible and were clearly
computed, but nothing prevents a future token edit from breaking them silently.

**Correction.** A unit test that parses the tokens and asserts WCAG AA for each documented
pair; that is a 30-line test and it protects the whole system.

**Status.** Verified absence of such a test.

### IVI-06 — Responsive design is real but desktop is secondary (Low)

45 `lg:` usages across screens; mobile-first layouts, `max-w-md` bottom nav, clamped hero
type, single-column cooking mode. Desktop gets wider grids rather than a distinct layout.
Acceptable for an India-first mobile product; recorded so it is a choice, not an accident.

---

## 4. Direction (proposed, not implemented)

**Keep:** the cream/terracotta/brass/sage palette, Fraunces + Inter, the plate visual, the
hairline/eyebrow editorial grammar, the restrained motion, the documented contrast discipline.

**Add:** Telugu (and later Devanagari/Tamil/Bengali) webfonts with `lang` metadata; one deep
indigo token in a single semantic role; one functional block-print motif used sparingly; a
material treatment (brass rim, copper patina) only inside the plate visual.

**Reject:** a saffron-green national palette, mandalas as wallpaper, "ethnic" texture on every
surface, stock or generated food photos, and any motif that costs readability.

---

## 5. Verdict

Visually, RUCHI is already the product the vision describes — warm, editorial, Indian by
temperature and craft rather than by cliché. The genuine gaps are typographic (no Indian
script support), photographic (none, by design, with no decided path), and evidentiary
(contrast claimed in comments, never tested). None requires a redesign; all require
discipline.
