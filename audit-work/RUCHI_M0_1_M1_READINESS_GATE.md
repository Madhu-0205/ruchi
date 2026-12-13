# RUCHI M0.1 — M1 Readiness Gate

Assessment of whether each foundation can carry M1 work. **No M1 work was started.**

---

## 1. Foundation status

| Foundation | State | M1 verdict |
|---|---|---|
| Allergy safety | Enforced at every production entry point; one latent policy-contract defect (F-01) | **READY for non-safety-critical M1 work; F-01 must close before any new recommendation surface is added** |
| Canonical ingredient identity | Single resolver, zero alias collisions, dosakaya correct, Telugu marks preserved | **READY** |
| Measurement conversion | No fabricated factors; one delegated resolver; water density only | **READY, but blocked as a *nutrition* input until a density dataset exists** |
| Nutrition integrity | Honest partials in engine, cards, detail and completion; hero and savings claims still misleading (F-02, F-03) | **NOT READY** — presentation honesty is a prerequisite for quantity/grocery/nutrition features |
| Recipe data trust | Recipes browsable/cookable; authored `nutritionPerServing` stale but unused (F-08) | **PARTIALLY READY** — fine for discovery, not for nutrition claims |
| Inventory / grocery foundations | Untouched by M0; identity + measurement are its prerequisites | **BLOCKED on F-02/F-03 (claims) and density dataset (quantities)** |
| B0.8 preference synchronization | Untouched; no M0 dependency demonstrated | **Keep separate** (unchanged) |

---

## 2. What can proceed independently in M1

1. **Identity expansion (safe):** verified regional aliases (`minapappu`, `kandipappu`,
   `senagapappu`, more Telugu-script forms) added to the existing catalog/resolver — no engine
   change, F-04.
2. **Policy hardening (small, self-contained):** F-01 — make `allergyPreferenceState` fail closed,
   make `allergyStatus` required, update fixtures.
3. **Measurement evidence dataset:** sourced densities and household capacities with the same
   provenance discipline as `measurement-evidence.ts`. This is the highest-leverage M1 task:
   it converts 162 partial recipes into complete ones *without* touching the conversion logic.
4. **Presentation honesty (must precede anything quantity-aware):** F-02, F-03, F-05 — partial
   markers on the hero, savings gated on completeness, unresolved reason surfaced instead of
   "piece weight" copy.
5. **History completeness marker:** F-06 requires a persisted-shape decision; schedule it as an
   explicit schema task with a migration design, not an incidental edit.

---

## 3. What must remain blocked

- Any grocery-quantity or inventory-arithmetic feature that assumes a tsp/tbsp/cup is a weight,
  until densities are sourced.
- Any recipe-level nutrition *claiming* verification while 162/163 recipes are partial.
- Any new personalised recommendation surface built on `evaluateRecipe` before F-01 closes,
  because the primitive still accepts a missing marker as confirmed.
- Any migration of historical dosakaya-as-cucumber records without an explicit, user-confirmed
  plan (no automatic reinterpretation).

---

## 4. Entry criteria for M1 (all must hold)

1. F-01 closed with a regression test asserting `needs_review` for a missing marker.
2. F-02 and F-03 closed: no surface presents a partial protein/kcal/₹ saving as complete.
3. F-05 copy corrected (state the real reason, surfaced from `resolveRecipeLines`).
4. Density dataset plan approved with provenance rules and an acceptance metric
   (`buildCatalogMigration().summary.recipesNutritionComplete`, currently 1/163).
5. Explicit owner decision recorded for F-06's persisted completeness flag.

---

## 5. Exit criteria for M1 (suggested)

- `recipesNutritionComplete` materially above the current 1/163 with every new value sourced.
- Zero UI surface renders a partial nutrient or cost without a marker (verified by render tests
  or a documented manual matrix, since RTL is absent today).
- Identity coverage includes the common Telugu staple names, with unknown inputs still failing
  safe.
