# RUCHI — Indian Culinary Authenticity Audit

Phase A · read-only · 27 November 2026
Companions: `RUCHI_RECIPE_AND_FOOD_ACCURACY_AUDIT.md`, `RUCHI_INDIAN_VISUAL_IDENTITY_AUDIT.md`.

---

## 1. What "authenticity" can mean here, evidentially

Three different claims must not be conflated:

1. **Representation** — which regions, dishes and ingredients exist in the catalogue. This is
   measurable and is measured below.
2. **Attribution** — whether a dish's stated cuisine/region is defensible. This needs
   sources; the repository currently stores none.
3. **Cultural depth** — whether the product understands technique, terminology, seasonality
   and household variation. This is qualitative and must not be invented.

Only (1) is fully verified here. (2) is assessed as "unverifiable from the repository".
(3) is assessed only where the code and content give evidence.

---

## 2. Representation, measured

### 2.1 Cuisine distribution (163 recipes, executed)

| Label | Count | What it actually is |
|---|---|---|
| Indian | 70 (63 literal + 7 via `INDIAN` constant in `recipes-j.ts`) | Nation-level; no region |
| South Indian | 33 | Zone spanning five states |
| North Indian | 19 | Zone |
| Indo-Chinese | 14 | Style, not a region |
| Maharashtrian | 7 | State |
| Continental | 4 | Non-Indian |
| Kerala | 3 | State |
| Hyderabadi | 3 | City (Telangana) |
| Mangalorean | 2 | Coastal city/community |
| Tamil Nadu | 1 | State |
| Tamil Chettinad | 1 | Sub-region + state |
| Kashmiri | 1 | Region |
| Karnataka | 1 | State |
| Gujarati | 1 | State |
| Bengali | 1 | State/ethnolinguistic |
| Andhra | 1 | State (divided in 2014) |
| Indian street food | 1 | Category, not a place |

**43% of the catalogue is "Indian"** — a label that cannot answer "show me Andhra food" or
"what do people eat in Assam". Zone labels (52 recipes) collapse five states into "South
Indian" and seven into "North Indian".

### 2.2 States named in the vision vs present in data

| Region | Required in vision | Present |
|---|---|---|
| Andhra Pradesh | yes | 1 recipe (plus "South Indian" items) |
| Telangana | yes | **0 labels** (3 "Hyderabadi" city labels) |
| Tamil Nadu | yes | 1 + 1 Chettinad (plus "South Indian") |
| Kerala | yes | 3 (plus "South Indian") |
| Karnataka | yes | 1 + 2 Mangalorean (plus "South Indian") |
| Punjab | yes | 0 labels (folded into "North Indian") |
| Jammu & Kashmir | yes | 1 ("Kashmiri") |
| Himachal, Haryana, Rajasthan, UP, Uttarakhand, Delhi | yes | **0 labels** |
| Maharashtra | yes | 7 |
| Gujarat | yes | 1 |
| Goa | yes | **0** |
| West Bengal | yes | 1 |
| Odisha, Bihar, Jharkhand | yes | **0** |
| Assam, Sikkim, Meghalaya, Manipur, Mizoram, Nagaland, Tripura, Arunachal | yes | **0** |

Zero recipes from the entire Northeast, zero from Odisha/Bihar/Jharkhand, zero from Goa,
zero from six of the eight named North Indian states. This is not a coverage gap at the
margin; it is a structural absence of half the country's culinary map.

### 2.3 Ingredient and technique coverage

93 ingredients, 90 used by recipes. Present and regionally meaningful: `curry-leaves`,
`mustard-seeds`, `mustard-oil`, `coconut`, `coconut-milk`, `tamarind`, `drumstick`,
`brinjal`, `pumpkin`, `poppy-seeds`, `kasuri-methi`, `pani-puri-shells`, `chaat-papdi`.
Absent but expected for the declared regions: `gongura` (roselle), `dosakaya` as its own
food, `sorakaya` (bottle gourd), `raw banana`, `yam`, `colocasia`, `bamboo shoot`,
`fermented soy (axone/peruyan)`, `mustard greens (sarson)`, `panch phoron`, `kokum`,
`bimbli`, `hog plum`, `fresh turmeric`, `ridge gourd`, `cluster beans`, `field beans`.

Techniques represented: tadka/tempering, pressure cooking, fermentation (idli/dosa batter as
a purchased ingredient, not taught), shallow fry, simmer, steam (idli). Absent as taught
techniques: smoking, bamboo-steam, sun-drying, pitan (alkali cooking), jhol water-curry
balances, and any explicit "rest/ferment overnight" step outside a purchased batter.

---

## 3. Findings

### ICA-01 — No region model; `cuisine` is free text (High)

`Recipe` has `cuisine: string` and no `region`. Consequences:

- Two recipes can claim "South Indian" and be from different states with different
  techniques, and no query can separate them.
- Regional shelves use regexes over that string
  (`taxonomy.ts`: `SOUTH_INDIAN = /south|kerala|karnataka|tamil|andhra/i`,
  `NORTH_INDIAN = /north|punjabi|mughlai/i`). "Hyderabadi" matches neither, so the three
  Hyderabadi recipes appear on no regional shelf; "Kashmiri" matches neither; "Gujarati"
  and "Bengali" match neither.
- The matcher's Indian intent bonus checks a hand-written list of substrings
  (`match.ts`: `includes("indian") || "hyderabadi" || "chettinad" || "andhra"`), a fourth
  place where regional meaning is encoded.

**Correction.** Add a structured, evidence-gated location model (state + optional
sub-region/city + optional community/context), keep `cuisine` as the display string, and
derive every shelf/predicate from the structured field. Allowed values should be an explicit
list, not a regex.

**Regression test.** Every recipe has a region from the allowed set; no regional shelf is
selected by string matching; a category cannot be empty (taxonomy already enforces
`MIN_CATEGORY_RECIPES`).

**Status.** Verified.

### ICA-02 — No provenance, no claim states, no reviewer (High)

There is nowhere in the type system to record "this dish is documented in X", "this is a
household variation", "the origin is disputed", or "reviewed by a culinary reviewer on
date". Copy therefore makes claims the data cannot support — e.g. Andhra Chicken Curry's
"Guntur-hot" description is a stylistic assertion, and Appam's "Kerala lacy rice pancakes"
is safe but unlinked to any source.

**Correction.** Introduce a provenance record (source id, type: cookbook/peer-reviewed/
household interview, page/URL, reviewer, reviewedAt, claim confidence) and a claim state
(`verified | source-supported | household variation | disputed | unverified`). Never mark a
recipe verified because it "looks right".

**Status.** Verified absence.

### ICA-03 — `dosakaya` merged into generic cucumber (Critical; full detail RFA-02)

The one Telugu ingredient name most associated with Andhra cooking is currently an alias of
salad cucumber. Beyond the nutrition error, this actively misrepresents Andhra food: dosakaya
pappu made with cucumber is not dosakaya pappu.

**Correction and test:** as RFA-02. Additionally, when `dosakaya` is added, decide explicitly
whether `cucumber` also needs `keera`/`kheera` retained (they are Hindi/Urdu for cucumber and
are correctly placed today).

**Status.** Verified.

### ICA-04 — Telugu is a caption, not a capability (High)

Measured:

- 22 of 163 recipes (13%) have `teluguName`; it is rendered only on the recipe detail screen
  (`MealDetailScreen.tsx:194`) and used as a search signal (`search.ts:200`, +40 score).
- Exactly **one** ingredient alias is written in Telugu script: `పన్నీర్` on `paneer`.
- Nine romanised Telugu-ish aliases exist across the catalog: `pesara pappu` (moong-dal),
  `kandi pappu` (toor-dal), `minapa pappu` (urad-dal), `pallilu` (peanut), `karvepaku`
  (curry-leaves), `jeelakarra` (cumin), `aavalu` (mustard), `kothimeera` (coriander-leaves),
  `chintapandu` (tamarind), plus the incorrect `dosakaya` (cucumber).
- Missing entirely: `pachimirchi` (green chilli), `gongura` (roselle), `sorakaya` (bottle
  gourd), `senagapappu` (chana dal — the catalog has `senagalu`, whole chickpeas),
  `karivepaku` as a spelling variant of `karvepaku`, `vankaya` (brinjal), `dondakaya`
  (ivy gourd), `chikkudukaya` (broad beans), `munagakaya` (drumstick).
- No transliteration variants are modelled at all: the resolver is exact-normalised match
  only (`canonical-food.ts`), so `karivepaku`, `karivepaaku`, `karivepaku ` (with a trailing
  space is normalised, spacing inside is not) behave differently. There is no
  user-confirmed fuzzy path.
- No Telugu font is loaded. `src/app/layout.tsx` imports `Inter` and `Fraunces` with
  `subsets: ["latin"]`; Telugu titles therefore render in a system fallback inside
  `font-display` context, breaking the typographic system precisely on the screen where
  cultural identity is claimed.

**Correction.** Three separate pieces of work, in this order: (a) a sourced Telugu alias
table with language/script/region metadata; (b) deterministic transliteration with variant
support and a *user-confirmed* suggestion for ambiguous input — never silent conversion;
(c) a Telugu webfont in the display and body stacks with correct line height.

**Regression test.** Table-driven: each Telugu alias resolves to exactly one canonical id;
no alias resolves to two; `karivepaku`/`karvepaku` both resolve; an ambiguous term returns
`ambiguous`; a fuzzy suggestion is never auto-applied.

**Status.** Verified counts; font fallback verified in `layout.tsx` (rendered appearance not
inspected in a browser).

### ICA-05 — No seasonality, festival or occasion data (Medium)

No field, no content, no taxonomy. The recommendation vision includes "seasonal dishes" and
"special occasion and festival cooking"; the data cannot support either. Copy mentions
festival only once, inside a substitution note (ghee as "the festival version").

**Correction.** Add occasion/season as *sourced* metadata with an explicit "unknown" default;
do not tag dishes by guesswork. Ship the recommendation group only where the tag exists.

**Status.** Verified.

### ICA-06 — Regional claims in copy are unhedged (Medium)

Examples from the catalogue: "Bengal's poppy-seed potatoes", "Coastal Karnataka dry
chicken", "Kerala's mixed-veg coconut stew", "Guntur-hot, onion-tamarind country curry".
These are mostly defensible descriptions, but the product has no mechanism to distinguish
"documented regional dish" from "our version inspired by the region". Aloo Posto's optional
mustard oil and Avial's inclusion of curd are exactly the household-variation cases that
should say so.

**Correction.** One sentence of claim discipline per recipe ("A common Bengali home version;
mustard oil is traditional"), backed by the provenance record from ICA-02.

**Status.** Verified by reading; culinary correctness itself is **unverified** — no reviewer
or source exists to confirm it.

---

## 4. Framework proposal (no implementation)

**Region model.** `state` (28 states + 8 UTs, explicit list) + optional `subRegion`
(e.g. Chettinad, Malnad, Mithila) + optional `city` (Hyderabad, Mangalore) + optional
`community` *only where documented* + `context` (`home | restaurant | street | temple |
festival`). `cuisine` remains a display string derived from these, never the source.

**Claim model.** `verified | source-supported | household variation | disputed | unverified`,
with source and reviewer recorded. A recipe cannot be promoted without a source id.

**Representation measurement without forced equality.** Track four numbers per state:
(a) recipes attributed, (b) ingredients native to the region available, (c) techniques
taught, (d) sourced claims. Publish the matrix. Do not chase equal counts — chase *evidence*
and *coverage of everyday cooking*, and say plainly where the catalogue is thin.

**Editorial rule.** Never claim exclusive ownership of a shared dish; never merge two foods
because the names resemble each other; never present one household's version as the
canonical one.

---

## 5. Verdict

RUCHI's Indian identity today is real but shallow: warm, respectful, technically competent
recipes from a narrow slice of the country, with a Telugu veneer rather than Telugu
capability. The fastest honest improvement is not 200 new recipes; it is a structured region
and provenance model, the `dosakaya` correction, a sourced Telugu alias table, and one
Telugu font — after which regional content can be added without inventing anything.
