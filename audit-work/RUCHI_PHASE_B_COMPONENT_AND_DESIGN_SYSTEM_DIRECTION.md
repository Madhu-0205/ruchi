# RUCHI — PHASE B: COMPONENT & DESIGN SYSTEM DIRECTION

**Status:** direction only, read-only phase. No token, component, font or asset was changed.
**Date:** 2026-11-27 · **Baseline:** `main` @ `9bb67bd`
**Measured from:** `src/app/globals.css`, `src/app/layout.tsx`, `src/components/ui.tsx`,
`src/components/BottomNav.tsx`, `src/components/TopNav.tsx`, `src/components/FoodVisual.tsx`.

---

## 1. The starting point is better than the vision assumes

The vision (§5, §8) asks for a palette "inspired by turmeric, terracotta, leaf green, warm ivory,
deep indigo, brass, earthy natural tones". The repository already implements most of that list, with
contrast ratios chosen deliberately and commented in the CSS. Quoting the actual tokens:

```css
--color-cream: #fbf4e9;          /* warm cream: page */
--color-cream-deep: #f4e9d8;     /* recessed cream */
--color-surface: #fff9f1;        /* soft ivory: cards */
--color-surface-warm: #fffdf8;   /* lifted warm white */
--color-ink: #422719;            /* warm dark brown: headings + wordmark */
--color-ink-soft: #5c3d2a;
--color-muted: #7c6656;          /* 4.5:1 on cream */
--color-line: #e8d9c8;
--color-flame: #c9562b;          /* terracotta */
--color-flame-deep: #a8431f;
--color-flame-soft: #f5d4bd;
--color-flame-text: #8f3d1a;     /* 6.7:1 cream · 5.3:1 flame-soft */
--color-flame-cta: #b2471f;      /* white label 5.5:1 */
--color-gold: #8b6526;           /* muted ochre for savings + reward */
--color-gold-soft: #f5ead2;
--color-sage: #35452d;           /* deep botanical green */
--color-sage-soft: #e9eee0;
--color-olive: #858744;
--color-olive-soft: #eff0de;
```

| Vision reference | Exists? | Token |
|---|---|---|
| Terracotta | **Yes** | `--color-flame` `#c9562b` |
| Warm ivory | **Yes** | `--color-cream` / `--color-surface` |
| Leaf green | **Yes** | `--color-sage` `#35452d`, `--color-olive` |
| Brass | **Yes** | `--color-gold` `#8b6526` |
| Turmeric | **Partly** | implicit in `--color-gold-soft` `#f5ead2`; no saturated turmeric token |
| Earthy natural tones | **Yes** | `--color-ink` `#422719`, `--color-line` |
| Deep indigo | **No** | absent — the one genuinely missing direction |

**Consequence:** Phase B does **not** propose a new palette. Replacing a contrast-verified system
with a fresh one to look more "premium" would be a regression with no user benefit. The proposal is
narrow: add indigo only where it earns a semantic job, and stop treating the palette as the thing
that makes RUCHI Indian.

---

## 2. What "premium" means here (and what it must not mean)

| Premium is | Premium is not |
|---|---|
| Generous, consistent whitespace | More decoration |
| One typographic hierarchy used everywhere | More font sizes |
| Restraint in colour, confidence in scale | Gradients and glows |
| Motion that explains a transition | Motion that announces itself |
| Honest empty states | Illustrated filler |
| Fast, quiet interactions | Animated everything |

The existing code already reflects this: `--shadow-soft` through `--shadow-modal` form a single
elevation ladder; `--ease-out-soft: cubic-bezier(0.22, 1, 0.36, 1)` is one easing family;
`useReducedMotion` is respected in both nav bars.

**Rule for later phases:** any new surface uses the existing elevation ladder and easing family.
A new shadow or a new curve is a design-system change and needs the same review as a token change.

---

## 3. Typography

### 3.1 Current

`Fraunces` (display, via `next/font/google`) + `Inter` (sans), exposed as `--font-display` and
`--font-sans`, with a documented editorial scale (`kicker`, `lede`, `text-display-xl`,
`text-display-hero`, `text-display-lg`).

### 3.2 Assessment

The Fraunces/Inter pairing is a genuinely editorial choice — a serif with warmth for dish names and
headings, a neutral grotesque for data. It matches the vision's "modern editorial design" without
needing change. **Keep it.**

### 3.3 The Telugu gap (a real defect, not a preference)

Neither `Fraunces` nor `Inter` is a Telugu-script family. Today, Telugu strings — the `రుచి` wordmark
in `TopNav`, the 22 `teluguName` recipe fields — render through the OS fallback font. Consequences:

- optical weight and x-height mismatch against adjacent English;
- line-height clipping on Telugu's taller ascenders/descenders (Telugu has no case, but longer
  ascender/descender extents);
- inconsistent rendering across Android/iOS/desktop, which is a brand problem more than a
  typographic one.

**Requirement for any Telugu display work:** a Noto Sans/Serif Telugu family loaded alongside, with:
- a Telugu-specific line-height (target ≈ 1.6–1.75 for body, not the Latin 1.45);
- `lang="te"` attributes so the browser and screen readers switch correctly;
- a fallback chain that never silently drops to a Latin-only font.

This must be verified on a real device before any "Telugu support" claim. Phase B specifies it; it
does not implement it.

---

## 4. Colour semantics (proposal, not implemented)

The palette should carry *meaning* before it carries decoration. Proposed semantic assignments,
using existing tokens wherever possible:

| Meaning | Token | Status |
|---|---|---|
| Page | `--color-cream` | EXISTS |
| Card / raised | `--color-surface`, `--shadow-card` | EXISTS |
| Primary action | `--color-flame-cta` | EXISTS |
| Safety **exclusion** (never a suggestion) | `--color-ink` + a plain explanation; **no red** | Proposal — safety is a statement, not an alarm |
| Allergy / "not for you" explanation | `--color-ink-soft` on `--color-cream-deep` | Proposal |
| Savings / value | `--color-gold` | EXISTS |
| Freshness / expiring | `--color-gold-text` on `--color-gold-soft` | EXISTS (used for savings today — reuse deliberately, do not add a third amber) |
| Trust state of data (estimated, unknown) | `--color-muted` + explicit words | Proposal — declare uncertainty in words, not colour alone |
| Deep indigo | (new token) | **Proposal only if approved** — one job: editorial "regional" collections. Not a UI chrome colour. |

**Accessibility constraint on semantics:** colour must never be the only signal. "Estimated",
"unknown" and "expired" all require a word, because colour alone fails both contrast and
colour-blind users.

---

## 5. Component inventory

### 5.1 Existing primitives (`src/components/ui.tsx`)

`Button`, `ShimmerSweep`, `GlassSurface`, `Card`, `Chip`, `Pill`, `SectionTitle`, `Eyebrow`,
`SectionDisplay`, `SectionHeading`, `MetaLine`, `NumberFlow`, `RingProgress`, `Stat`, `Note`,
`EmptyState`, `Skeleton`, `RecipeGridSkeleton`.

Plus domain components: `RecipeCard`, `RecipeStory`, `FoodVisual`, `MissingIngredientList`,
`RuchiLogo`, `LogoIntro`, `SafeArea`, `WelcomeGate`, `AuthCard`, `TopNav`, `BottomNav`, motion
wrappers in `motion.tsx`.

**Assessment:** this is a real foundation, not a prototype set. Every new surface should be composed
from these before a new primitive is proposed.

### 5.2 Components Phase C–H will need

| Component | Purpose | Composed from | New primitives |
|---|---|---|---|
| `SupplyRow` | One row for kitchen item, grocery row, scan row | `Card`, `Chip`, `MetaLine` | yes — shared across three surfaces by requirement |
| `QuantityField` | Number + unit + explicit "unknown" | `Button`, `Chip` | yes |
| `QuantityBadge` | Renders exact / about / some / unknown consistently | `Chip` | yes — the single renderer for the cross-screen invariant |
| `Segmented` | "In the house" \| "To buy" | `Chip`/`Card` | yes |
| `ConfirmSheet` | Purchase confirmation, consumption review | `--shadow-modal`, `Button` | yes |
| `StorageGroupHeader` | Grouping by category/storage | `SectionHeading` | no |
| `OriginLabel` | "for Paneer Butter Masala" | `MetaLine` | no |
| `ConfidenceChip` | "estimated" / "confirmed" | `Chip` | yes |
| `SourceNotice` | "we couldn't read your kitchen" | `Note` | no |
| `SupplyListSkeleton` | Loading rows | `Skeleton` | yes |
| `ReversalBar` | "Undo this kitchen update" | `Note`, `Button` | yes |

**Hard rule (from the IA document §14):** one `QuantityBadge` and one `SupplyRow` exist. Three
divergent row designs is the failure mode this prevents.

---

## 6. Interaction and motion

| Interaction | Motion | Constraint |
|---|---|---|
| Screen change | existing transition | respect `useReducedMotion` |
| Adding an item | `--animate-rise` | ≤ 400 ms; no bounce |
| Quantity change | `NumberFlow` if already used for that number class | never animate a number the user is typing |
| Confirmation sheet | `--shadow-modal` + fade | must be dismissible by gesture and by button |
| Scan review | `--animate-scanline` exists for capture only | never during review reading |
| Expiry approaching | no pulse | urgency is text, not animation |

**No celebratory animation for inventory updates.** Cooking completion already owns the moment of
reward (`NumberFlow`, `RingProgress`, savings); adding a second celebration to "you bought paneer"
would flatten both.

---

## 7. Photography and visual authenticity

The full standards live in `RUCHI_PHASE_B_INDIAN_CULTURAL_IDENTITY.md` §8 (dish accuracy, vessel
plausibility, no invented garnish, no stock repetition, three-class distinction between documentary
photograph / illustration / generated image). Design-system consequences:

| Surface | Visual type | Rule |
|---|---|---|
| Recipe grid card | `FoodVisual` SVG (today) | consistent, deterministic, per-recipe |
| Recipe detail hero | Decision Q3 | if photography, must be of *this* recipe |
| Regional collection header | photography (if Q3 = C) | never mixed with SVG in the same rail |
| Kitchen / grocery rows | no food imagery | icons and words; imagery would imply freshness claims |
| Scan review | the user's own photo | never a stock substitute |

**Do not** introduce decorative food photography into transactional surfaces. It reads as
advertising and undermines the "this is my kitchen" trust the inventory depends on.

---

## 8. Accessibility requirements

The existing code reasons about contrast in comments (`--color-muted` "4.5:1 on cream",
`--color-flame-text` "6.7:1 cream"). Phase B turns that instinct into a requirement set for the new
surfaces:

| Requirement | Detail |
|---|---|
| Contrast | Body text ≥ 4.5:1; large text ≥ 3:1. The existing `text-[10px]` nav labels at `--color-muted` are at the limit (commented as 4.94:1) — no smaller, no lighter. |
| Touch targets | ≥ 44×44 CSS px for every row action. Current nav tabs are ~48 px tall; grocery rows must match. |
| Screen readers | Every quantity announces number, unit and confidence ("500 grams, estimated"). Never "500 g" read as "500 gee". |
| Language | `lang="te"` on Telugu strings; `lang="en"` elsewhere. Ingredient names spoken in the user's language where available. |
| Keyboard | Sheets trap focus, restore focus on close; segmented control uses arrow keys. |
| Forms | Errors inline and programmatic; no error conveyed by colour alone. |
| Reduced motion | All transitions honour `useReducedMotion`; no parallax, no auto-playing motion. |
| Zoom | Usable at 200% with no content loss — the 320 px viewport is already the design floor (`home-320.png` exists in `audit-work/`). |
| Error copy | Plain, specific, actionable: "we couldn't read your kitchen — retry" not "Error 500". |

**Not verified in Phase B:** no audit was run, no screen was viewed, no assistive technology was
used. These are requirements, not results. A formal audit belongs to Phase J.

---

## 9. What Phase B refuses to do to the design system

- No palette replacement (the existing one is contrast-verified and closer to the vision than the
  vision assumes).
- No font replacement (`Fraunces`/`Inter` are correct for the editorial tone; Telugu needs an
  *addition*, not a substitution).
- No new component library, icon set, motion library or CSS framework.
- No "Indian theme" layer — no mandala patterns, ornamental borders, or festival decoration.
- No dark mode (not requested; would double every token's verification).
- No image assets generated or acquired.

---

## 10. Acceptance criteria

| # | Criterion |
|---|---|
| DS-1 | Every new surface is composed from existing primitives before a new primitive is proposed |
| DS-2 | Exactly one quantity renderer and one supply row exist across kitchen, list and scan |
| DS-3 | No new shadow, easing curve or colour enters without a documented semantic job |
| DS-4 | Every uncertainty is expressed in words, not colour alone |
| DS-5 | Telugu text has a script-appropriate family, line-height and `lang` attribute before any "Telugu display" claim |
| DS-6 | Motion respects `useReducedMotion` and never animates a value being typed |
| DS-7 | Contrast and target sizes are specified per surface, not left to implementation |
| DS-8 | Transactional surfaces carry no decorative food imagery |
