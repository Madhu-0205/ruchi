# RUCHI — PHASE B: DECISION REGISTER

**Status:** every decision below is **OPEN**. This register frames choices and recommends options;
it does not close them. Only the product owner can approve, and no decision here authorises
implementation.
**Date:** 2026-11-27 · **Baseline:** `main` @ `9bb67bd`
**Source of Q1–Q6:** `docs/product/RUCHI_PHASE_A1_CURRENT_STATE_ASSESSMENT.md` §9, reproduced
**verbatim** below (not paraphrased from any summary).

---

## 0. How to read this register

| Field | Meaning |
|---|---|
| **Question** | The exact open question, quoted where it originates in Phase A1 |
| **Why it blocks** | The specific work that cannot be specified until it is answered |
| **Alternatives** | Real options, with the mechanism of each — not a strawman set |
| **Consequences** | What each option makes easy, hard, or impossible |
| **Recommendation** | RUCHI's defensible default, with reasoning |
| **Trade-off accepted** | What the recommendation gives up — stated, not hidden |
| **Approval** | Exactly what the owner is being asked to approve |
| **Reversal cost** | What it costs if the decision is later changed |

**Decisions B may not make on its own** (vision §10, §13): inventory authority, synchronisation,
purchase tracking, consumption deduction, user confirmation, and data retention. These are marked
`OWNER APPROVAL REQUIRED` and remain blocked in every downstream phase until answered.

---

## Q1 — Inventory authority

> **"Is inventory authoritative on the server, device-local, or local-first with sync?"**

**Why it blocks:** Phase C's entire data model (table vs. envelope, revision field, concurrency,
idempotent writes) and the mitigation for risk A1-R3 (a local-only quantified inventory silently
diverging across devices and reinstall).

**Alternatives**

| Option | Mechanism | Strength | Weakness |
|---|---|---|---|
| **A. Device-local only** (status quo extended) | `KitchenItem` grows `qty`/`unit`; persists in the owner-partitioned IndexedDB envelope; `SCHEMA_VERSION` bump | Simplest; no migration; no RLS; today's privacy story is preserved exactly | Reinstall or second device loses the kitchen; guests→account adoption becomes harder; the notification cron still sees only `kitchen_mirror` ids |
| **B. Server-authoritative** | New Supabase table with owner RLS, revision, idempotency keys | Survives reinstall/device; enables household sharing later; matches `completed_meals` precedent | Every edit needs the network or a queue; the current app works offline-first for the kitchen; adds the exact concurrency problem B0.8 has been fighting |
| **C. Local-first with sync** | Local envelope is the working copy; an outbox pushes mutations; server is the durable log | Best UX; consistent with the existing outbox thinking in B0.8 | Most complex; needs conflict policy, tombstones, and a resolution rule for "both edited the paneer quantity" |

**Consequences of choosing wrong:** Option A chosen and later reversed means a migration of every
user's local kitchen into a table — a data-loss-shaped problem. Option B chosen while the app is
offline-hostile means the kitchen becomes unusable on a weak connection, which is RUCHI's actual
context (kitchens, not offices).

**Recommendation: C, sequenced as A-then-C.** Ship quantities locally first (Phase C), behind the
existing envelope with a `SCHEMA_VERSION` bump and migration, then add sync as a separate phase once
Q1 is approved and the conflict policy is designed. Rationale: it delivers user value without
committing to a sync design that is not yet specified, it does not regress offline behaviour, and it
keeps `kitchen_mirror` as the only server artefact until a real table exists.

**Trade-off accepted:** a period (possibly long) where the kitchen does not survive reinstall.
That must be disclosed in-product, not discovered by the user.

**Approval required:** which of A/B/C is the target end-state, and whether A-then-C is acceptable as
the interim. This is data retention and synchronisation — explicitly owner-only.

**Reversal cost:** A→C is a migration (moderate, and the reason to design the local schema with
server-compatible ids and revision fields from day one). C→B is a large rewrite.

---

## Q2 — Regional matching depth

> **"How far should regional matching go — curated aliases only, or transliteration + fuzzy with a
> confidence threshold?"**

**Why it blocks:** Phase D's matching contract, and risk A1-R4 (fuzzy matching can merge distinct
ingredients — vision §4 and §10 forbid silent merges).

**Measured context:** of 16 sampled Telugu terms, **6 resolve correctly, 1 resolves wrongly**
(`dosakaya` → `cucumber`), 3 fail only on spelling/word boundaries, 6 are absent vocabulary.

**Alternatives**

| Option | Mechanism | Catches | Risk |
|---|---|---|---|
| **A. Curated aliases only** | Extend `aliases[]`; exact normalized match | Typos not at all; one-word vs two-word spelling not at all | None new; harmless but weak |
| **B. A + whitespace-insensitive matching** | Compare with spaces removed (`kandipappu` ≡ `kandi pappu`) | Most real spelling variation in Indian transliteration | Very low — same letters, different tokenisation |
| **C. B + deterministic transliteration** | Rule-based scheme (ISO 15919-style) generating Roman forms from script aliases | `కందిపప్పు` typed in Roman; consistent cross-script search | Low if deterministic and reversible; no similarity guessing |
| **D. C + fuzzy (edit distance, phonetic)** | Similarity threshold + confirm step | Genuine typos | **High** — `chana`/`channa`/`chana dal`, `palli`/`pali`, `methi`/`methi` variants; silent wrong merges are a safety and shopping hazard |

**Recommendation: C, with D explicitly rejected for auto-accept.** Fuzzy matching may exist only as a
*suggestion the user confirms* ("did you mean chana dal?") and never as an automatic resolution.
Whitespace-insensitivity plus deterministic transliteration covers the actual failure mode
(Telugu speakers typing Roman script) without the merge risk. The `dosakaya` conflation must be fixed
first, as it is a live wrong-merge.

**Trade-off accepted:** typos still fail. That is the correct failure: "we don't recognise this" is
recoverable; "we silently chose the wrong ingredient" is not.

**Approval required:** confirmation that fuzzy matching is suggestion-only, and that transliteration
is in scope for Phase D.

**Reversal cost:** low — alias kinds are additive; removing fuzzy later is easier than removing a
wrong merge's consequences.

---

## Q3 — Photography

> **"Does 'authentic food photography' mean licensed real photographs replacing `FoodVisual`, or an
> evolution of the current vector identity?"**

**Why it blocks:** Phase H's scope, licensing cost, and the visual identity of the entire product.

**Alternatives**

| Option | Consequence |
|---|---|
| **A. Real photography for every recipe** | Highest authenticity signal; requires 163+ shoots or licensed images with per-dish accuracy review; raises the bar for every future recipe; licensing and provenance become an ongoing cost |
| **B. Keep `FoodVisual` vector identity, refine it** | Zero licensing risk; perfectly consistent; honest as illustration; but cannot satisfy "authentic food photography" as the vision states it |
| **C. Hybrid: photography for a curated set (regional collections, hero recipes), vector identity elsewhere** | Ships the vision's feeling where it matters most; keeps consistency where photography is absent; avoids a mixed-quality grid if the boundary is by *surface*, not by *recipe* |

**Recommendation: C, boundary by surface.** Photography on regional collections, seasonal features and
recipe detail hero; `FoodVisual` retained for grid cards and anywhere a photo is unavailable — with
the *same* surface never mixing the two. Rationale: a half-photographed grid looks broken, but a
deliberate editorial/illustrative system looks designed.

**Trade-off accepted:** the product will not be "all photography", and the vision's §6 must be read as
a direction rather than an immediate requirement.

**Approval required:** budget/licensing appetite, and permission for photography to be partial.

**Reversal cost:** low for C→A (add images); painful for A→B (sunk licensing, expectation reset).

---

## Q4 — Quantity confidence model

> **"Should quantity confidence be a first-class user-visible state (four levels) or a derived flag?"**

**Why it blocks:** whether `KitchenItem` carries an explicit confidence enum + provenance, or a single
boolean that the UI infers from.

**Alternatives**

| Option | Mechanism | Consequence |
|---|---|---|
| **A. Derived flag** | `qty?: number` + `unit?: Unit`; presence of `qty` means "known" | Cheapest; cannot distinguish "user typed 500 g" from "OCR guessed 500 g" — which is exactly the distinction T1 needs |
| **B. First-class enum** | `quantityConfidence: "exact" \| "estimated" \| "unknown"` + `source: "manual" \| "scan" \| "purchase" \| "recipe"` | Renderable, auditable; one extra field; every write must declare its confidence |
| **C. Full provenance record** | B + per-write history | Best auditability; largest scope |

**Recommendation: B.** The vision's five states (present-known / present-estimated / present-unknown /
absent / unknown-existence) collapse to three confidence levels plus absence, and the *source* is what
makes "estimated" honest. A derived flag cannot answer "did the user tell us this, or did a model?" —
which is the safety question.

**Trade-off accepted:** every write path must set confidence; a missing value is a bug, so the type
should make it required.

**Approval required:** none beyond accepting the schema direction; but the *UI* consequence (showing
"estimated") is a product-visible choice the owner should see.

**Reversal cost:** low (additive), high if launched as A and later found to be un-auditable.

---

## Q5 — Consumption confirmation

> **"Does completion deduction require confirmation on every cook, or a review sheet with a default?"**

**Why it blocks:** Journey E's terminal step, and T4 ("never automatic").

**Alternatives**

| Option | Mechanism | Consequence |
|---|---|---|
| **A. Silent deduction** | On completion, subtract scaled quantities | Violates T4 outright; the most common source of a kitchen that stops being trusted |
| **B. Review sheet, no defaults** | Every row starts unchecked | Safest; maximum friction; users will skip it and the kitchen goes stale |
| **C. Review sheet with smart defaults** | Rows default to "used" only where quantity is known and the recipe is exact; otherwise skipped | Balances accuracy and friction; needs the confidence model from Q4 |
| **D. Opt-in reconciliation** | Sheet offered, off by default per user preference | Lowest friction; risks a permanently stale kitchen |

**Recommendation: C, with D as a user preference.** The default must be conservative (deduct only what
we are confident about) and the whole sheet must be one-tap skippable. Reversibility is mandatory.

**Trade-off accepted:** extra taps at the moment of accomplishment; mitigated by smart defaults and a
"skip and don't ask again this week" preference.

**Approval required:** confirmation that deduction is *never* automatic, and that the default is
conservative. This is consumption deduction — owner-only.

**Reversal cost:** medium — changing defaults after launch changes user data expectations.

---

## Q6 — Recommendation categories, first wave

> **"Which of the twelve recommendation categories ship first, given several need quantities?"**

**Why it blocks:** Phase E/F scope, and risk A1-R7 (empty decorative sections, explicitly forbidden).

**Measured position (experience architecture §7.2):** **6 of 12 are computable and truthful today**;
6 are blocked on quantities, region taxonomy, or season data.

| Ship now (no new data) | Blocked | Blocked on |
|---|---|---|
| Cook With What You Have | Use Before It Expires | Phase C quantities |
| Quick Indian Meals | Andhra and Telugu Favourites | D7 + sourced content |
| Budget-Friendly Cooking | Regional Discoveries | D7 + sourced content |
| Missing Only One Ingredient | Seasonal Food | season data + provenance |
| High-protein / dietary goals | Today's Breakfast/Lunch/Dinner (time-of-day) | explicit meal-slot logic |
| Recently cooked / cook again | Evening Snacks (as a *time* claim) | category view only — ship as category, not time |

**Recommendation:** ship the six computable groups, plus Snacks as a *category* view. Do not ship a
group unless it can be populated from real matches; a shelf that is sometimes empty is worse than a
shelf that does not exist.

**Trade-off accepted:** the Home screen will look less rich than the vision's §9 sketch. That is the
honest trade.

**Approval required:** acceptance that 6 groups are deferred, with their dependencies named.

**Reversal cost:** none — deferred groups are additive.

---

## New decisions surfaced by Phase B

These were not in Phase A1. They emerged from reading the code and are equally binding.

### D7 — Region taxonomy

**Question:** Do we add `zone` / `states[]` / `tradition` to `Recipe`, or overload `cuisine`?
**Why it blocks:** Journey F entirely; the "Andhra and Telugu Favourites" and "Regional Discoveries"
groups; any claim of regional breadth.
**Context:** 17 distinct `cuisine` values mixing zones, states, cities, styles and a non-Indian
cuisine; 70 recipes say only "Indian"; `cuisine === "Andhra"` returns **1** recipe. (Counting this
field correctly already defeated a literal-string scan: `recipes-j.ts` uses a shared `INDIAN`
constant for 7 recipes.)
**Recommendation:** add orthogonal metadata; **never** re-author existing `cuisine`. Populate only from
sourced review.
**Approval required:** yes — it changes the recipe contract and implies a content programme.
**Reversal cost:** low (additive fields), high if `cuisine` were overloaded and had to be unpicked.

### D8 — Grocery list placement

**Question:** Fifth navigation destination, or a segment inside My Kitchen?
**Why it blocks:** IA and every entry point into the list.
**Recommendation:** segment inside My Kitchen ("In the house" | "To buy"), four tabs retained, with
explicit reversal conditions (shared household list; receipt-driven daily use; >15 active rows).
**Approval required:** yes — it is a navigation decision the owner should see.
**Reversal cost:** low while the data model is shared; moderate once deep links/screens depend on it.

### D9 — Vegan support

**Question:** Add `vegan` to `DietTag` and ship vegan filtering?
**Why it blocks:** Journey G's vegan row; any vegan badge.
**Context:** `DietTag = veg | egg | nonveg`; dairy is pervasive across gravies; `ASSUMED_PANTRY`
includes items whose vegan status is not asserted anywhere.
**Recommendation:** **do not ship a vegan badge** until every ingredient has an asserted animal-product
status. A vegan claim built on "no dairy ingredient listed" is unsafe and dishonest. Keep the
question open; the vision itself says "vegan, only where supported by explicit policy".
**Approval required:** yes — a product policy decision.

### D10 — Price and budget claims

**Question:** May a grocery list show a budget total?
**Why it blocks:** Journey D step 9 and any "budget" surface beyond per-meal estimates.
**Context:** `costPer100` is a catalogue estimate for Indian metro pricing, not a purchase price. No
receipt data exists (receipt scanning is not proposed in Phase B).
**Recommendation:** show *estimated* cost only, labelled, with the estimate basis visible; never a
total that reads as a bill. A true budget needs user-entered prices or receipts — a later decision.
**Approval required:** yes — it determines what the product is allowed to say about money.

### D11 — Household size model

**Question:** Is `People = 1 | 2 | 3 | 4` sufficient?
**Why it blocks:** "family-sized meals" in Journey G; Indian joint households routinely cook for 6–10.
**Context:** recipes are authored for 2 and scaled by `servingFactor`; 4 is the hard ceiling in the
type, the UI and the preference model.
**Recommendation:** extend to 8 with an explicit "cooking for" concept (people vs. portions), because
scaling beyond 4 changes pan size, spice ratios and cooking time — not just multiplication. Treat as
a Phase E/F decision, not a type tweak.
**Approval required:** yes — it changes the recommendation contract.

### D12 — Language scope

**Question:** Recognition-first (aliases, transliteration, display names) or full UI translation?
**Why it blocks:** Profile's language surface; the `teluguName`/`nameTe` fields; typography.
**Context:** `teluguName` exists on 22/163 recipes; one Telugu-script ingredient alias in 93;
`Fraunces`/`Inter` carry no Telugu glyphs.
**Recommendation:** **recognition-first.** Ingredient names are data, not UI strings. Full UI
translation requires a Telugu reviewer as a standing role and a typography change; it should not
block the far cheaper recognition win.
**Approval required:** yes — scope and resourcing.

---

## Decision dependency map

```
Q1 (inventory authority)
 ├── Q4 (confidence model)  ── Q5 (consumption defaults)
 ├── Phase C data model
 ├── Phase D destination model (list vs kitchen vs both)
 └── Phase F purchase flow (D10)

Q2 (matching depth)
 └── Phase D recognition contract  ── dosakaya conflation fix

D7 (region taxonomy)
 ├── Journey F
 ├── Q6 blocked groups (Andhra/Telugu, Regional Discoveries)
 └── Phase H regional collections

Q3 (photography)  ── Phase H
D8 (grocery placement) ── Phase C/D IA
D9 (vegan) ── Journey G
D11 (household size) ── Phase E ranking + scaling
D12 (language scope) ── Profile language surface, typography
```

---

## Summary table

| ID | Decision | Status | Recommend | Owner approval | Blocks |
|---|---|---|---|---|---|
| Q1 | Inventory authority | OPEN | C, sequenced A-then-C | **Yes** | C, D, F |
| Q2 | Matching depth | OPEN | C; fuzzy suggestion-only | **Yes** | D |
| Q3 | Photography | OPEN | C, boundary by surface | **Yes** | H |
| Q4 | Confidence model | OPEN | First-class enum + source | Yes | C |
| Q5 | Consumption confirmation | OPEN | Review sheet, conservative defaults | **Yes** | E |
| Q6 | First recommendation groups | OPEN | Ship the 6 computable | Yes | E, F |
| D7 | Region taxonomy | OPEN | Orthogonal fields | **Yes** | F |
| D8 | Grocery placement | OPEN | Kitchen segment | Yes | C, D |
| D9 | Vegan support | OPEN | Do not ship a badge yet | **Yes** | G |
| D10 | Price/budget claims | OPEN | Estimates only, labelled | **Yes** | D, F |
| D11 | Household size | OPEN | Extend to 8 with portions | Yes | E |
| D12 | Language scope | OPEN | Recognition-first | **Yes** | H, Profile |

**No decision in this register is closed by Phase B. No phase may proceed on the assumption that a
recommendation here is an approval.**
