# Phase 1B.6 — Catalog Audit (read-only)

**Date:** 2026-11-12
**Mode:** read-only discovery. No catalog data was changed, merged, renamed or migrated.

---

## 1. Preflight

| Item | Value |
| --- | --- |
| Branch | `main` |
| HEAD | `9bb67bd0226d3d258589e26681e07a724ae04eb1` |
| Working tree at preflight | 204 entries, 73 tracked modified (pre-existing Phase 1B.1–1B.5.1 work preserved) |
| Reports reviewed | 1B.3 implementation, 1B.4 implementation + closure, 1B.5 implementation + closure + final closure, 1B.5.1 implementation + consumer + closure |
| Baseline suite | 1217 passed, 1 skipped before this phase |
| Baseline typecheck | exit 0 |

Known pre-existing test issue: `store-shape-check.test.ts` spawns a `node` +
`typescript` process per test (~0.5–1.0 s each) and can time out at the 5 s
default when the host is loaded. It passed in both full-suite runs of this phase
(load 5.5). Not modified.

## 2. Catalog size

| Measure | Count |
| --- | --- |
| Ingredients | **93** |
| Aliases (declared) | **350** |
| Recipes | **163** (10 dataset files) |
| Recipe–ingredient lines | **1493** |
| Ingredients with a fibre datum | 58 |

Categories: vegetable 25, grain 14, pantry 13, spice 12, condiment 9, protein 9,
dairy 6, fat 5.

## 3. Ingredient classification

| Class | Count | Notes |
| --- | --- | --- |
| Canonical identity confirmed | **93 / 93** | every id matches `^[a-z0-9][a-z0-9._-]*$`, has a display name, and is unique |
| Missing identity metadata | **0** | no invalid id, empty name or alias-less record |
| Duplicate candidates | **0** | no shared display name, no pair sharing ≥2 aliases |
| Alias collisions | **0** | no normalized term owned by two foods |
| Alias candidates | 350 | all deterministic (NFC + lowercase + whitespace collapse) |
| Verified measurement | **4** | `pieceMass.confidence === "verified"` (e.g. egg 50 g USDA, cheese 28 g, spring onion 15 g) |
| Estimated measurement | **11** | legacy `avgPieceG` carried as `estimated`, source labelled legacy/unverified |
| Unresolved measurement | **78** | 73 are never counted by any recipe; **5 are counted and have no mass** |
| Verified nutrition | **0** | no approved composition source yet |
| Estimated nutrition | **93** | all `nutrition-v1` / `ruchi-legacy-catalog` / `unreviewed` |
| Unavailable nutrition | **0** | every food has at least energy/protein/carb/fat records |
| Fibre unavailable | 35 | no fibre datum; recorded as `unavailable`, never `0` |
| Conflicting evidence | **0** | no contradictions found; 5 evidence *gaps* (below) |

### The five review items (count used, no mass)

| Food | Count usages | Why unresolved |
| --- | --- | --- |
| `brinjal` | in `baingan-bharta`, `avial`, … | no `pieceMass`, no `avgPieceG` |
| `chaat-papdi` | chaat recipes | same |
| `curry-leaves` | 30+ recipes (garnish) | same |
| `drumstick` | `avial`, sambar family | same |
| `pani-puri-shells` | pani puri | same |

No mass was invented for any of them. Their count quantity stays unresolved, and
their recipes are reported incomplete by the engine (unchanged behaviour).

## 4. Recipe relationship audit

| Check | Result |
| --- | --- |
| Ingredient references resolving to a catalog food | **1493 / 1493** (0 unknown ids) |
| Duplicate ingredient lines within a recipe | **0** |
| Invalid quantities (non-finite or ≤ 0) | **0** |
| Invalid unit values | **0** |
| Optional lines | present and audited per recipe; none dropped or re-quantified |
| Serving scaling consistency (per-serving vs total ÷ 2) | **163 / 163** consistent |
| Nutrition complete | **126** recipes |
| Nutrition incomplete | **37** recipes — all caused by the five unresolved count foods (curry-leaves garnish dominates) |
| Nutrition entirely unavailable | 0 recipes |

Preparation states: the engine resolves `raw` by default; no recipe declares a
preparation-specific mass, so no preparation conversion is assumed.

## 5. What this audit does NOT claim

- It does not claim the nutrition values are verified — they are all
  `estimated` / `unreviewed` from the legacy catalog, exactly as before.
- It does not claim the 5 unresolved measurements are wrong; they are an
  evidence gap, not a data error.
- It does not claim replacement food identities exist; no duplicate or alias
  collision was found in the current catalog.
