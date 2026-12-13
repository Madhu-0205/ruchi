# RUCHI — PHASE B: ROADMAP & DEPENDENCIES

**Status:** planning only, read-only phase. Nothing here is scheduled, estimated in currency, or
authorised.
**Date:** 2026-11-27 · **Baseline:** `main` @ `9bb67bd`
**Companions:** decision register (Q1–Q6, D7–D12), journeys & IA, experience architecture §6.

---

## 1. The sequencing principle

Phases are ordered by **what unblocks what**, not by what looks impressive. Three rules govern the
order:

1. **Data before claims.** No surface may claim a quantity, a region or a season before that data
   exists. This is why "Use Before It Expires" and "Regional Discoveries" are deferred even though
   they are the most attractive shelves.
2. **Safety is never on the critical path of a feature.** Phase E is gated, and the gate is not
   movable by deadline pressure.
3. **Every phase is independently reviewable and independently shippable** (vision §14). No phase
   depends on a later phase to make sense.

---

## 2. Phase map (C–J)

### Phase C — Quantified inventory

| Aspect | Content |
|---|---|
| **Goal** | The kitchen can hold a truthful quantity, a confidence level and a source |
| **Depends on** | Phase B (this package); **Q1** (authority/target state); **Q4** (confidence model) |
| **Deliverables** | `KitchenItem` extension with `qty`/`unit`/`confidence`/`source`; envelope `SCHEMA_VERSION` bump + migration + rollback; kitchen grouping and `QuantityField`; "unknown" as a first-class state; tests for migration from presence-only data |
| **Exit criteria** | An existing user's presence-only kitchen migrates without loss; unknown never renders as `0`; every write declares confidence and source; rollback restores the pre-migration envelope |
| **Explicitly not in C** | Consumption deduction, list, scanning, ranking changes |
| **Risk** | A1-R2 (envelope migration corrupting existing kitchens) — highest-severity technical risk in the whole programme |

### Phase D — List-shaped scanning and normalisation

| Aspect | Content |
|---|---|
| **Goal** | A photographed list becomes structured, reviewable rows |
| **Depends on** | C (destination model: list vs kitchen vs both); **Q2** (matching depth); Q1 (where a list lives) |
| **Deliverables** | Scan *mode* selection on the existing route; line segmentation; quantity parsing to `{qty, unit}` + raw string; per-row confidence with alternatives; alias kinds + deterministic transliteration; fix the `dosakaya`→`cucumber` conflation; unchanged `scan/confirm.ts` boundary |
| **Exit criteria** | Uncertain or uncatalogued rows can never reach inventory by any path; parsed quantities are editable and marked estimated; transliteration is deterministic and unit-tested against a fixed vocabulary; no fuzzy auto-accept |
| **Explicitly not in D** | Receipt scanning, price extraction, OCR of printed bills |
| **Risk** | A1-R4 (wrong merges), A1-R5 (model-fabricated quantities entering inventory) |

### Phase E — Inventory-aware recommendations

| Aspect | Content |
|---|---|
| **Goal** | Recommendations reason about quantity, not presence |
| **Depends on** | C; **B0.8.9 + the approval gate** for any safety claim; Q6 (which groups); Q5 (consumption, only if the phase touches it) |
| **Deliverables** | Quantity-aware eligibility ("enough for 2 servings"), expiry-pressure ranking, "missing only one" as a first-class group, equipment-aware filtering, honest explanations for all of it |
| **Exit criteria** | No recipe is claimed cookable on an assumed quantity; every group is populated only from real matches; the six computable groups from Q6 ship; safety exclusions remain absolute |
| **Blocked by** | **B0.8.9** — see §3. Without it, E may ship only as *"no conflict with your saved preferences"*, never *"safe"*. |
| **Risk** | A1-R1 (fabricated sufficiency), A1-R7 (empty shelves) |

### Phase F — Shopping and purchase

| Aspect | Content |
|---|---|
| **Goal** | The gap between "what I need" and "what I have" becomes a usable list |
| **Depends on** | C (quantities), D (scan destination), D8 (placement), D10 (price policy) |
| **Deliverables** | Grocery segment in My Kitchen; row origin; recipe-derived required quantity; duplicate prevention vs kitchen; mark purchased → inventory with confirmation; category grouping from `Ingredient.category` |
| **Exit criteria** | No row without origin; nothing auto-purchased; no price presented as fact; the list never merges into inventory |
| **Risk** | D10 — money claims are the fastest way to lose trust |

### Phase G — Explanation and match quality

| Aspect | Content |
|---|---|
| **Goal** | Every recommendation explains itself in the household's terms |
| **Depends on** | E |
| **Deliverables** | Copy system for reasons; "why this?" surface; quantity/missing explanation; removal of any score/percentage language |
| **Exit criteria** | No percentage or rank number appears anywhere; every explanation is derivable from real data; unavailable nutrition still renders `—` |
| **Risk** | Copy drifting into claims the engine cannot support |

### Phase H — Premium UI/UX and identity

| Aspect | Content |
|---|---|
| **Goal** | The product feels considered, Indian and modern — through structure, not decoration |
| **Depends on** | B (this package); **Q3** (photography); D7 (region taxonomy) for regional collections; D12 (language scope) |
| **Deliverables** | `SupplyRow`/`QuantityBadge`/`Segmented`/`ConfirmSheet`; typography work incl. a Telugu-script family if D12 proceeds; photography per Q3 boundary; regional collection surfaces once content exists |
| **Exit criteria** | One quantity renderer; no mixed photography/SVG in one rail; Telugu strings render with `lang` and correct line-height; no decorative motif layer |
| **Risk** | A1-R8 (emoji/SVG vs photography is unresolved intent); scope creep into a rebrand |

### Phase I — Integration and regression

| Aspect | Content |
|---|---|
| **Goal** | The loop closes end to end without breaking what exists |
| **Depends on** | C–H |
| **Deliverables** | Journey-level tests for A–G; consumption reconciliation (Q5) if not already in E; regression coverage for the 94 existing Vitest files; envelope migration/rollback drills |
| **Exit criteria** | The four trust rules (T1–T4) hold across every journey; no existing Vitest test is weakened or removed; migration rollback rehearsed |
| **Risk** | Silent regressions in safety policy or nutrition availability |

### Phase J — Accessibility, security, production

| Aspect | Content |
|---|---|
| **Goal** | Ready for households, not just for demos |
| **Depends on** | H, I |
| **Deliverables** | Accessibility audit (contrast, targets, screen reader, keyboard, zoom); security review of any new server surface; privacy review of scan retention; performance budget; production readiness |
| **Exit criteria** | No unaddressed critical a11y defect; no scan artefact retained beyond its stated purpose; RLS verified on any new table; documented retention policy |
| **Risk** | Shipping a privacy regression alongside a convenience feature |

---

## 3. The B0.8.9 gate (analysis, not negotiation)

**What the gate is:** B0.8.9 is the independent safety approval for the B0.8 allergy/preference
synchronisation architecture. Phase A1 recorded that B0.8.8 reached "NOT RESOLVED" (deliberately) on
A-10/F-03 and only partial resolution on A-8/A-9. The current production safety guarantee is
**client-side and fail-closed**.

**What it blocks, precisely:**

| Capability | Blocked? | Why |
|---|---|---|
| Storing quantities in the kitchen (C) | **No** | Quantity is not a safety property |
| Scanning a list into a shopping list (D) | **No** | No safety claim is made |
| Shopping and purchase (F) | **No** | No safety claim is made |
| Recommendations that say *"no conflict with your saved preferences"* (E) | **No** | This is exactly what the current gate can support |
| Recommendations that say *"safe for you"*, or that imply a server-verified guarantee (E) | **YES** | Requires the unapproved server-authoritative architecture |
| Anywhere that syncs allergy preferences across devices before approval | **YES** | That *is* the B0.8 architecture |
| Household/multi-user safety guarantees | **YES** | Out of scope until approval |

**Hard rule carried forward:** no phase may describe the safety model as stronger than it is. The
wording contract is: *"no known conflict with your saved preferences"* — never *"safe"*, never
*"verified"*, never *"allergy-free"*.

**What Phase B has done about it:** nothing except state the boundary. Phase B does not review,
modify, re-scope or bypass B0.8.9. If B0.8.9 later finds the architecture unsound, Phases C, D and F
remain valid (they are safety-independent), and Phase E's wording stays as above.

---

## 4. Dependency graph

```
                         B0.8.9 (independent safety approval)
                                │  gates only safety *claims*, not data work
                                ▼
B (this package)
 ├── Q1 ──► C (quantities) ──┬──► E (inventory-aware ranking) ──► G (explanations)
 │        │                 │              ▲
 │        └── Q4 ──► C      │              │ B0.8.9 gate applies here
 │                          ├──► F (shopping)   ▲
 │                          │        ▲         │
 │                          └──► D (list scan) ┘
 │                                   ▲
 ├── Q2 ─────────────────────────────┘
 │
 ├── D8 (placement) ──► C, F
 ├── D7 (region taxonomy) ──► F/H (regional collections) — content-gated
 ├── Q3 (photography) ──► H
 ├── D12 (language) ──► H, Profile
 ├── D9 (vegan)  ──► G (blocked by policy)
 ├── D10 (price) ──► F
 └── D11 (household size) ──► E, scaling

C + D + E + F + G + H ──► I (integration) ──► J (a11y, security, production)
```

**Critical path:** B → Q1 → C → E. Everything else is parallelisable after C.

---

## 5. Risk register

| ID | Risk | Severity | Owner decision | Mitigation |
|---|---|---|---|---|
| B-R1 | Envelope migration plus quantities corrupts existing kitchens | **HIGH** | — | Version bump, migration test from real presence-only data, rollback drill in C |
| B-R2 | Quantity shown that the user never entered | **HIGH** | Q4 | Confidence + source required on every write; single `QuantityBadge` renderer |
| B-R3 | Wrong ingredient merge via fuzzy/transliteration | **HIGH** | Q2 | Deterministic only; fuzzy suggestion-only; fix `dosakaya` first |
| B-R4 | Model-parsed quantities enter inventory | **HIGH** | — | `scan/confirm.ts` boundary unchanged; parsed = estimated, always editable |
| B-R5 | "Safe" wording on a client-side gate | **HIGH** | B0.8.9 | Wording contract in §3; copy review at G and J |
| B-R6 | Silent consumption deduction | **HIGH** | Q5 | Sheet with conservative defaults; reversal; T4 tests in I |
| B-R7 | Empty decorative shelves | MED | Q6 | Only render populated groups; blocked groups not shipped |
| B-R8 | Regional coverage claimed but not present | **HIGH** | D7 | Measured ledger; no shelf without sourced content |
| B-R9 | Grocery list and inventory drift into one list | MED | D8 | Three-noun model enforced by type and component |
| B-R10 | Price totals read as a bill | MED | D10 | Estimates labelled with basis |
| B-R11 | 1,940-line store absorbs more domains and review quality drops | MED | — | New actions behind domain modules; no new engines |
| B-R12 | Telugu strings render in mismatched fallback | MED | D12 | Script family + `lang` + line-height before any "Telugu support" claim |
| B-R13 | Photography lands half-finished across a grid | MED | Q3 | Boundary by surface, never by recipe |
| B-R14 | Accessibility deferred to the end and then cut | MED | — | Requirements specified per surface in B; audited in J with blocking defects |

---

## 6. Relative sizing (no currency estimates)

Sizing is **relative complexity**, stated so it can be argued with, not a schedule.

| Phase | Size | Why |
|---|---|---|
| C | **L** | Persisted-model change + migration + new UI states + tests; the highest-risk phase |
| D | **L** | Vision prompt changes, parsing, alternatives UI, transliteration, vocabulary work |
| E | **M** | Ranking changes on existing engine, but the safety gate makes review heavy |
| F | **M** | New domain, but simple state machine and heavy reuse of `SupplyRow` |
| G | **S** | Copy and surfaces over existing data |
| H | **L** | Design system work + photography decisions + typography + regional surfaces |
| I | **M** | Integration and regression across everything |
| J | **M** | Audit-driven fixes, security/privacy review |

Content work (regional recipes, provenance, Telugu names) is **not sized here** because it is
editorial labour, not engineering, and must be scoped with the content owner after D7.

---

## 7. Approval checklist

Before any phase starts, the owner should be able to answer:

- [ ] **Q1** — is the target local, server, or local-first-with-sync? Is A-then-C acceptable?
- [ ] **Q4** — does confidence become a first-class field with a source?
- [ ] **Q2** — is fuzzy matching suggestion-only?
- [ ] **Q5** — is deduction never automatic, with conservative defaults?
- [ ] **Q6** — are six recommendation groups acceptable for the first wave?
- [ ] **D7** — is a region taxonomy added, with `cuisine` left intact?
- [ ] **D8** — is the grocery list a segment inside My Kitchen?
- [ ] **Q3 / D12** — photography and language scope, so H can be specified
- [ ] **B0.8.9** — is the gate's exact wording contract accepted for Phase E?
- [ ] **Content** — who is the regional reviewer of record, and for which zones?

---

## 8. What this roadmap is not

- It is not a schedule, a budget, or a commitment.
- It does not authorise any phase to start.
- It does not reorder B0.8.9 or the approval gate.
- It does not promise all twelve recommendation groups, all five zones of content, or photography
  everywhere — those are decided by Q3, Q6 and D7, and by content capacity.
