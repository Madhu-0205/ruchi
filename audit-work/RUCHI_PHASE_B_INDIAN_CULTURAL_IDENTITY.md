# RUCHI — PHASE B: INDIAN CULTURAL IDENTITY FRAMEWORK

**Status:** framework only. Read-only phase. No recipe, ingredient, image or token was added.
**Date:** 2026-11-27
**Baseline:** `main` @ `9bb67bd`; 163 recipes, 93 ingredients measured from source.
**Companions:** `RUCHI_PHASE_B_PRODUCT_EXPERIENCE_ARCHITECTURE.md` §9, and the decision register D7/D8.

---

## 1. Position: culture as capability

The vision's rule is unambiguous: authenticity must be demonstrated **through functionality and
content**, not through a saffron palette, mandalas or festival decoration. This document therefore
sorts every cultural claim into one of three kinds, and refuses to mix them:

| Kind | Meaning | Where it lives |
|---|---|---|
| **Structural** | The product's nouns, states and flows match how the household actually works | data model, journeys |
| **Lexical** | The product recognises and displays the household's own words | `aliases[]`, recognition, display |
| **Editorial** | Editorial framing, collections, photography, storytelling | curated catalogue |

RUCHI is strong in **editorial** today (the catalogue has real voice) and weak in **lexical**
(measured below) and **structural** (presence-only kitchen). The plan is not "add more Indian
colour"; it is *shift weight from editorial to lexical and structural.*

### 1.1 Four rules of representation

- **R1 — No stereotyping.** A region is not a flavour. Punjab is not "butter and cream", Bengal is not
  "fish and sweets". Each region is described by its *range* and its *techniques*, with representative
  dish families rather than a signature cliché.
- **R2 — Variation is the norm, not noise.** No dish has one authentic version. Every dish record must
  be able to hold household and community variations without electing a winner (§7).
- **R3 — Sourced or silent.** A regional attribution, a seasonality claim, or a technique description
  ships only with a recorded source or a recorded reviewer. Unattributed cultural claims are cut.
- **R4 — Disputed origins stay disputed.** Where origin is contested (e.g. the wider family of
  biryani, or the many claims around *rasgulla*/*rosogolla*), the product describes the dish's
  presence in a region and never adjudicates ownership.

---

## 2. The missing structural element: a region taxonomy

Phase A1 recorded that `Recipe.cuisine` is a free string. Phase B measured what that actually
contains:

| `cuisine` value | Count |
|---|---|
| Indian | 70 |
| South Indian | 33 |
| North Indian | 19 |
| Indo-Chinese | 14 |
| Maharashtrian | 7 |
| Continental | 4 |
| Kerala | 3 |
| Hyderabadi | 3 |
| Mangalorean | 2 |
| Tamil Nadu | 1 |
| Tamil Chettinad | 1 |
| Kashmiri | 1 |
| Karnataka | 1 |
| Indian street food | 1 |
| Gujarati | 1 |
| Bengali | 1 |
| Andhra | 1 |
| **Total** | **163** |

*Measurement note: 156 of the 163 values are inline string literals; the 7 recipes in `recipes-j.ts`
use a shared `INDIAN` constant, so a naive text scan reports 63 "Indian" where the true count is 70.
That a straightforward count of a core field is this easy to get wrong is itself evidence for the
position below — `cuisine` is prose, not data.*

Three things follow immediately, and they are the honest core of this document:

1. **There is no region field.** `Recipe` has no `region`, `state` or `zone`. "South Indian" (33) and
   "Indian" (70) are *unbounded* — 63% of the catalogue cannot answer "which region?" at all.
2. **The taxonomy is inconsistent in kind.** Some values are zones (`South Indian`), some are states
   (`Kerala`), some are cities (`Hyderabadi`, `Mangalorean`), one is a style (`Tamil Chettinad`), one
   is a genre (`Indian street food`), one is a non-Indian cuisine (`Continental`).
3. **Regional retrieval is therefore not buildable on `cuisine` alone.** Filtering `cuisine ===
   "Andhra"` returns **one** recipe. A "Regional Discoveries" shelf built today would be either
   empty or dishonest — which is why it is marked **blocked** in the experience architecture §7.2.

**Proposal (not implemented, gated on Decision D7):** add orthogonal, multi-valued region metadata
rather than repurposing `cuisine`:

```
zone      : south | north | west | east | northeast        (single, required)
states    : string[]                                       (zero or more; "pan-Indian" possible)
tradition : string                                         (e.g. Chettinad, Awadhi, Mangalorean Catholic)
```

`cuisine` remains the display/marketing string and is **never** silently re-authored — existing
values stay as they are, and the new fields are populated only from sourced review. This satisfies
"no fabricated equivalence" and avoids a 163-recipe rewrite that would erase editorial voice.

---

## 3. Regional framework

For each zone: representative **dish families** (not a canon), the ingredient base, regional naming
patterns, techniques, meal contexts, seasonality, photography direction, and what a source must
establish before a recipe enters the catalogue. Dishes named here are **planning references**, not
catalogue entries, and carry no quantity, price or authenticity claim.

### 3.1 South India — Andhra Pradesh, Telangana, Tamil Nadu, Karnataka, Kerala

| Dimension | Content |
|---|---|
| Dish families | Pappu/kattu (dal with greens or vegetables), pulusu (tamarind-based), vepudu (dry fry), koora (curry), sambar/rasam/poriyal/kootu (TN), huli/palya/saaru (KA), avial/thoran/mezhukkupuratti (KL), biryani family (Hyderabadi, Ambur, Dindigul, Thalassery), tiffin (idli, dosa, vada, upma, pesara punugulu, pesarattu), rice-based meals with a rasam/sambar and a curd course. |
| Ingredient base | Rice (multiple grades), toor/urad/moong/chana dals, tamarind, curry leaf, mustard, asafoetida, coconut (fresh, milk, oil), sesame oil, dried red chili, gongura, drumstick, raw banana, yam, brinjal varieties, okra, dosakaya, sorakaya, ridge gourd, moringa, curry-leaf-heavy tempering, curd. |
| Regional naming | Telugu (*pappu, koora, vepudu, pulusu, charu*), Tamil (*paruppu, poriyal, kootu, kuzhambu, rasam*), Kannada (*huli, palya, saaru, tovve*), Malayalam (*thoran, avial, mezhukkupuratti, ishtu*). The same dish can carry four names — see §5. |
| Techniques | Tempering (*talimpu / tadka / phodni / thalippu*), pressure-cooking dal, tamarind extraction, coconut grinding on stone, steaming (idli), fermenting batter overnight, appam/cheena chatti cooking. |
| Meal contexts | Rice-first midday meal; tiffin in the morning and evening; festival-specific sweets (*pongal, payasam, ariselu*); fasting foods. |
| Seasonality | Mango (summer), gongura (monsoon-adjacent), drumstick and raw banana (year-round in the south), festival calendars (Pongal, Ugadi, Onam, Sankranti). |
| Photography direction | Banana leaf and steel plate service, rasam in a small tumbler, tempering caught mid-sizzle, coconut chutney in a stone-ground texture; daylight, no rustic props, no garnish that is not actually in the dish. |
| Source requirement | Regional home-cooking source or a named reviewer from the state; Telugu/Tamil/Kannada/Malayalam name verified by a native speaker; method recorded at household scale. |

### 3.2 North India — Punjab, Haryana, Himachal Pradesh, Uttar Pradesh, Uttarakhand, Jammu & Kashmir, Rajasthan

| Dimension | Content |
|---|---|
| Dish families | Dal (tadka, makhani, panchmel), sabzi (dry and gravied), roti/paratha/stuffed breads, rice (pulao, biryani family), paneer preparations, rajma-chawal, kadhi, chole, saag family, Kashmiri wazwan and *haakh*, Rajasthani *gatte*, *ker sangri*, Uttarakhandi *kafuli*, *bhatt* preparations. |
| Ingredient base | Wheat (atta, maida), ghee, mustard oil (east Punjab/UP), dairy (curd, paneer, milk), rajma, chana, urad, moong, mustard greens, fenugreek, spinach, turnip, lotus stem, dried red chili, whole spices (cardamom, clove, cinnamon, bay), Kashmiri chili, asafoetida, dried fenugreek leaf. |
| Regional naming | Punjabi and Hindi dominate; Kashmiri and Dogri terms for local dishes; hill-state names (*kafuli, bhatt, mandua*) are not Hindi words and must be recorded in their own form. |
| Techniques | Tandoor and tawa breads, slow *bhuna* frying, pressure-cooking rajma/chole, *dum* cooking, yogurt-based gravies, mustard-oil tempering, drying and storing (papad, wadiyan). |
| Meal contexts | Wheat-and-curd breakfast, one-pot lunch, bread-centred dinner; winter-heavy menus; fasting (*vrat*) foods; large-family quantities. |
| Seasonality | Winter greens and root vegetables, summer curd-based cooling dishes, monsoon pakora/fritters, festival sweets tied to Diwali/Holi/Lohri. |
| Photography direction | Tawa and iron kadai, ghee sheen, steam over dal, breads stacked in a cloth-lined basket; avoid the "dhaba cliché" (truck-art backdrops, copper handi props not used in the dish). |
| Source requirement | Per-state reviewer; Kashmiri and hill-state dishes must not be presented as generic "North Indian". |

### 3.3 West India — Maharashtra, Gujarat, Goa

| Dimension | Content |
|---|---|
| Dish families | Maharashtrian *pithla*, *zunka*, *misal*, *kothimbir vadi*, *puran poli*, *amti*, *usal*; Gujarati *dhokla*, *khandvi*, *undhiyu*, *shaak*, *farsan*, sweet-sour *kadhi*; Goan fish curry rice, *xacuti*, *vindalho*, *sorpotel*, coconut- and vinegar-based cooking. |
| Ingredient base | Jaggery, kokum, tamarind, peanuts, sesame, coconut (Goa/Konkan), rice (Goa/Konkan), bajra/jowar (Maharashtra), gram flour (Gujarat), mustard, curry leaf, dried fish (Goa), palm vinegar (Goa), asafoetida (Gujarati Jain cooking). |
| Regional naming | Marathi, Gujarati, Konkani — three distinct lexical systems, not one "Western" vocabulary. |
| Techniques | Steaming (dhokla, khandvi), gram-flour cooking, kokum souring, jaggery-sweet balancing, coconut-and-vinegar bases (Goa), Jain no-root-vegetable preparation. |
| Meal contexts | Gujarati thali structure (sweet-sour-savoury sequence), Maharashtrian street and home split, Goan Catholic and Hindu Goan kitchens as distinct traditions. |
| Seasonality | Mango and kokum (summer), Undhiyu (winter), monsoon fried snacks, festival-specific fasting menus. |
| Photography direction | Thali composition shot flat and honest, steel and brass service, dhokla cut to show crumb, kokum coloured curry; avoid over-stylised thali spreads with dishes the recipe does not contain. |
| Source requirement | Separate reviewers for Marathi, Gujarati and Goan (Konkani) traditions; Jain variants labelled explicitly, never assumed. |

### 3.4 East India — West Bengal, Odisha, Bihar, Jharkhand

| Dimension | Content |
|---|---|
| Dish families | Bengali: *macher jhol*, *shukto*, *chorchori*, *dalna*, *kosha mangsho*, *luchi*, *cholar dal*, *payesh*; Odia: *dalma*, *besara*, *pakhala*, *chhena poda*; Bihari: *litti chokha*, *sattu*, *dal pitha*, *thekua*; Jharkhandi: *dhuska*, *litti*, forest and millet-based preparations, *handia* (context only — not a cooking target). |
| Ingredient base | Rice (predominant), mustard oil, panch phoron (Bengali five-spice), poppy seeds, mustard paste, freshwater fish, coconut (Odia), sattu (Bihar), millets and forest produce (Jharkhand), dried lentil dumplings (*badi*). |
| Regional naming | Bengali, Odia, Bhojpuri/Magahi/Maithili, and tribal-language dish names — four unrelated lexical families that current aliases do not touch at all. |
| Techniques | Mustard-oil cooking, *phoron* tempering, fish-steaming and -frying, poppy-seed pastes, sun-drying (*badi*, *papad*), rice-water cooking (*pakhala*), sattu roasting. |
| Meal contexts | Rice-fish-vegetable sequence, *jol khabar* vs. formal meal, Bihari one-pot and travel foods, Jharkhand's millet and forest-food base. |
| Seasonality | Hilsa (monsoon), winter vegetables and *nolen gur* sweets, summer *pakhala*, festival-specific (*Poush*, *Rath*, *Chhath* foods). |
| Photography direction | Mustard oil's colour must be real, fish heads and bones shown as served, rice served in a mound not a mould; no "exotic Bengal" props. |
| Source requirement | Separate Bengali, Odia, Bihari and Jharkhandi reviewers. **Do not** treat "East Indian" as one cuisine. |

### 3.5 Northeast India — Assam, Meghalaya, Manipur, Mizoram, Nagaland, Tripura, Arunachal Pradesh, Sikkim

| Dimension | Content |
|---|---|
| Dish families | Assamese *masor tenga*, *khar*, *pitika*, *xukto*; Naga smoked and fermented preparations, *axone*-based dishes; Manipuri *eromba*, *chamthong*; Mizo *bai*; Meghalayan *jadoh*, *doh-khlieh*; Tripuri *muitru*; Sikkimese *momo*, *gundruk*, *kinema*; Arunachali bamboo-shoot preparations. |
| Ingredient base | Bamboo shoot (fresh and fermented), fermented soybean (*axone*, *kinema*, *hawaiijar*), smoked meat and fish, rice (including sticky rice), mustard greens, *gundruk*/*sinki*, wild herbs, chilies (including the extremely hot varieties — handled with explicit safety copy), *khar* (alkali from banana ash). |
| Regional naming | Assamese, Khasi, Garo, Meitei (Manipuri), Mizo, Nagamese and multiple Naga languages, Nepali (Sikkim), plus dozens of community languages. This is the region where "one name per dish" is most wrong. |
| Techniques | Fermentation (the defining technique), smoking, boiling rather than frying, bamboo-tube cooking, ash-alkali cooking, minimal oil, no tempering in many traditions. |
| Meal contexts | Rice-centred meals with boiled greens and fermented protein; community and festival feasts; pork and smoked-meat centrality in many (not all) communities. |
| Seasonality | Bamboo shoot (monsoon), fermented greens (winter prep), wild herbs and mushrooms (monsoon). |
| Photography direction | Bamboo and banana-leaf service, boiled (not seared) preparations photographed honestly — they will not look like restaurant food and must not be made to. Fermented ingredients shown as ingredients, not as props. |
| Source requirement | **Highest bar in the document.** Per-state, ideally per-community reviewer; fermentation safety notes required for home production; no dish enters from a secondary blog. |

**Coverage reality:** the catalogue currently contains **zero** recipes for this zone (no Northeast
`cuisine` value exists). The framework is defined so the gap is visible rather than silently filled
by mislabelled "Indian" recipes.

---

## 4. Representation ledger (measured, not intended)

| Zone | States in framework | Recipes attributed today | Honest status |
|---|---|---|---|
| South | 5 | ~37 (South Indian 33 + Kerala 3 + Tamil Nadu 1) plus subsets inside "Indian" | Present but **zone-level only**; state-level attribution is 5 recipes |
| North | 7 | ~22 (North Indian 19 + Kashmiri 1 + Hyderabadi 3 are contested placement) | Present at zone level; per-state thin |
| West | 3 | 7 Maharashtrian + 1 Gujarati + 2 Mangalorean | Maharashtra over-represented relative to Gujarat/Goa |
| East | 4 | 1 Bengali | Effectively absent |
| Northeast | 8 | **0** | Absent |
| Telugu (Andhra + Telangana) | 2 | **1 Andhra + 3 Hyderabadi** | Absent in substance — see §5 |

**Conclusion, stated for the record:** RUCHI's Indian identity today is *north-and-south-zonal with a
Telugu veneer*. The 5-zone framework is a **target**, not a description. Any later phase that
presents regional discovery must first close this gap with sourced recipes, and must not populate a
"Southeast/East/Northeast" shelf by relabelling existing entries.

---

## 5. Telugu and Andhra-first depth

### 5.1 What the code actually does today

`Ingredient.aliases[]` is the only recognition vocabulary. Measured against the fifteen terms named
in the brief, plus "Tamata" (the transliteration example the vision raises), matching is **case-insensitive exact after NFC + lowercase + whitespace collapse** —
nothing more (`normalizeCanonicalTerm` explicitly does not transliterate, stem or fuzzy match).

| Brief term | Resolves today? | Why |
|---|---|---|
| Pappu | Partly | Appears only inside `"pesara pappu"`, `"kandi pappu"`, `"minapa pappu"` — not as a standalone alias |
| Minapappu | **No** | Catalogue has `"minapa pappu"` (two words); the one-word spelling does not match |
| Senagapappu | **No** | No alias on `chana-dried` |
| Kandipappu | **No** | Catalogue has `"kandi pappu"` (two words) |
| Pesara pappu | **Yes** | Present on `moong-dal` |
| Palli | **Yes** | Present on `peanut` |
| Jeelakarra | **Yes** | Present on `cumin` |
| Avalu | **No** | No alias on `mustard-seeds` |
| Karivepaku | **No** | Catalogue has `"karvepaku"` — a spelling variant, which exact matching cannot bridge |
| Kothimeera | **Yes** | Present on `coriander-leaves` |
| Pachimirchi | **No** | No alias on `green-chili` |
| Chintapandu | **Yes** | Present on `tamarind` |
| Gongura | **No** | No ingredient exists at all (sorrel leaf) |
| Dosakaya | **Yes, but conflated** | Mapped onto `cucumber` — see §5.2 |
| Sorakaya | **No** | No alias on `pumpkin`/bottle gourd (and bottle gourd has no entry) |
| Tamata | **Yes** | Present on `tomato` |

Score: **7 of 16 resolve** — but one of those seven (Dosakaya) resolves to the *wrong* concept, so the
honest figure is **6 correct, 1 conflation**. Of the remaining 9, three fail only on
spelling/word-boundary and six are missing vocabulary entirely. This is the measured justification
for Decision D8.

### 5.2 The collision that must not be repeated

`cucumber` carries `"dosakaya"`. *Dosakaya* is a distinct vegetable (yellow cucumber / *Dosakai*)
with different cooking behaviour from the salad cucumber sold as *keera/kheera*. Recognising
"dosakaya" as `cucumber` will make a *dosakaya pulusu* look cookable when it is not, and will put the
wrong item on a shopping list. This is exactly the merge the vision forbids, and it is **live in the
catalogue today**. Phase B records it as a defect to correct in Phase D (with the safe direction:
create a distinct ingredient, keep the alias where it is genuinely correct).

### 5.3 Alias model (proposal, not implemented)

Recognition needs alias *kinds*, so that "close spelling" and "different language" and "same dish,
different household" stop being the same array:

| Kind | Example | Match rule | Safety |
|---|---|---|---|
| `exact` | `toor dal` | normalized equality | safe |
| `script` | `కందిపప్పు` | normalized equality after script normalization | safe |
| `variant` | `kandipappu` ↔ `kandi pappu` | whitespace-insensitive comparison | safe (same string, different tokenization) |
| `transliteration` | `kandipappu` from `కందిపప్పు` | rule-based ISO-style scheme, deterministic | safe if deterministic and reversible |
| `colloquial` | `kandi`, `pappu kaya`? | curated, reviewed | **requires review** |
| `distinct` | `dosakaya` ≠ `cucumber` | never merged | — |

The critical distinction: **deterministic transliteration is safe; fuzzy similarity is not.** Editing
distance 1 turns `palli` (peanut) into `pali`/`palli` variants and, worse, `chana` into `channa` into
`chana dal` (a different ingredient). Phase B's recommendation is therefore: *whitespace-insensitivity
plus deterministic transliteration plus curated colloquial aliases, with a confidence gate and an
always-visible "is this what you meant?" step — and no fuzzy auto-accept.* This is Decision D8.

### 5.4 Display, not translation

- **Recipe names** already have `teluguName` on **22 of 163** recipes (13.5%) — the field exists and
  is under-populated. Populate it from sourced review, not machine translation.
- **Ingredient display names** are English `name` plus aliases. A Telugu display name should be a
  *first-class field* (`nameTe`) rather than "whichever alias happens to be Telugu script" — that
  ambiguity is what allows `paneer` to have exactly one Telugu alias while 92 ingredients have none.
- **No UI string translation in Phase B or C.** Screen-level Telugu without a Telugu-speaking
  reviewer is a credibility risk larger than the benefit.
- **Typography debt:** the configured families are `Fraunces` (display) and `Inter` (sans). Neither is
  a Telugu-script family, so Telugu strings currently render in an OS fallback, at a different
  optical weight and line height than the surrounding English. This is a design-system requirement
  (see the design system document §3.3), and it is why "Telugu display" cannot be called done by
  adding a string to `teluguName`.

### 5.5 Andhra/Telangana meal grammar

Worth encoding as *structure*, because it is what makes suggestions feel native rather than
translated: rice + pappu/charu + koora + vepudu + curd/pachadi + appadam is the everyday plate.
Recommendations that assemble a *plate* (a dal, a vegetable, a fry) will read as familiar in a way
single-dish suggestions do not. Recorded as a Phase E/F opportunity, not a Phase B deliverable, and
explicitly **not** a claim that every Telugu household eats this way.

---

## 6. Measurement, technique and technique-vocabulary authenticity

Indian household cooking is measured in vessels, not grams. RUCHI's `Unit` type is
`count | g | ml | tbsp | tsp | cup | clove | packet`, and its conversion layer is careful. Two
authenticity gaps remain, and they are *lexical*, not numerical:

| Household term | What it means | Current state | Position |
|---|---|---|---|
| katori | Small bowl, ~150 ml by common convention but **not standardised** | absent | Recognise as an input, convert with an explicit visible assumption, never silently store as ml |
| glass / tumbler | ~200–250 ml, varies by household | absent | Same rule: show the conversion, let the user correct |
| "to taste" / "as needed" | Non-quantity | handled by `optional` + `ASSUMED_PANTRY` | Keep. Do not force a number. |
| "one lemon-sized tamarind" | Size reference | absent | Allowed only as precondition text, never converted to grams without a stated source |
| "till the oil separates" | Visual done-cue | `RecipeStep.lookFor` exists | **Already correct** — this is RUCHI's strongest authenticity feature |

The principle: **a household measure is a user-facing input, an SI value is an internal fact.** The
conversion is shown, attributed and correctable. This keeps T1 intact while letting a user enter
"2 katori" instead of guessing 300 ml.

Technique naming should follow region, not a single Hindi vocabulary: tempering is *talimpu* /
*tadka* / *phodni* / *thalippu* / *phoron* / *baghar*, and a step that says "tadka" to a Telugu
household reads as someone else's kitchen. Step text stays English-prose today; technique *terms*
should be recognisable per region as a later content pass, not machine-translated.

---

## 7. Recipe variation, provenance and attribution

### 7.1 Variations are first class

A dish record must be able to hold, without electing a winner:

```
dish: "pappu" (family)
variants: [
  { label: "mamidikaya pappu", household: "Telugu, Andhra", note: "raw mango in summer" },
  { label: "gongura pappu",    household: "Telugu, Andhra/Telangana", note: "sorrel leaf" },
  { label: "palakura pappu",   household: "Telugu", note: "spinach" },
]
```

Editorial rule: RUCHI never writes "the authentic version". It writes "a common Andhra home version"
or "one household's method", and where a variant is a family recipe, says so.

### 7.2 Recipe provenance record (schema direction, not implemented)

| Field | Purpose | Requirement |
|---|---|---|
| `source` | Where the method came from | Required: book, site, or named contributor |
| `sourceType` | `editorial` / `contributor` / `published` | Required |
| `reviewer` | Who verified regional accuracy | Required for any regional attribution |
| `reviewerRegion` | The reviewer's own food context | Required — a Bengali reviewer cannot sign off a Naga dish |
| `variationOf` | Links a variant to its dish family | Optional |
| `claims` | Any cultural/health claim made in copy, with its source | Required when copy makes such a claim |
| `lastReviewedAt` | Review freshness | Required |

**Facts vs. interpretation must be separable.** A record stores what the source says; the editorial
one-liner (RUCHI's voice) is marked as interpretation. This prevents a writer's flourish from
becoming a sourcing claim.

### 7.3 Cultural sensitivity rules

- No dish is framed as "poor man's food", "rustic", "exotic" or "tribal" as a compliment.
- Fasting, festival and religious-occasion foods are labelled by occasion, never presented as
  everyday defaults.
- Beef/pork/alcohol appear only where genuinely part of the tradition, with no euphemism and no
  editorialising; dietary filters must always be able to exclude them.
- Regional disputes are described, not adjudicated (R4).
- No "spice tolerance" framing that implies Indian food is uniformly hot — heat is per-dish data.

---

## 8. Visual authenticity and photography direction

### 8.1 The current, honest state

Every recipe carries `heroEmoji` (163/163) and `FoodVisual.tsx` renders deterministic inline SVG
(plate, palette, garnish) per recipe. The catalogue's own comment says **"no external images in
MVP"**. So RUCHI today has *illustrative identity*, not photography — and Phase B must not describe
it as the latter.

### 8.2 Standards for any future photography

| Rule | Detail |
|---|---|
| The dish must match the recipe | If the recipe has no cashew, no cashew appears. If it serves 2, the plate is not a banquet. |
| The vessel must be plausible | Steel plate/tumbler, banana leaf, iron kadai, tawa, pressure cooker, bamboo — matched to the region and the method actually used. |
| No invented garnish | Coriander on a dish that does not use it is a factual error, not styling. |
| Portion honesty | The photographed portion corresponds to the recipe's baseline servings. |
| Light | One direction, natural, no coloured gels; no "moody dark" treatment that hides the food's real colour. |
| No stock repetition | No image may represent two different dishes. |
| No cultural misrepresentation | No "Indian" props (rangoli, marigold, brass thali) unless the setting is actually that meal. |
| Attribution | Every photograph has a licence, a source and a captured-by record. |

### 8.3 Distinguishing real from illustrative

Three classes must never be conflated in the product or in documentation:

1. **Documentary photograph** — a real dish, cooked and shot. May be called a photograph.
2. **Illustration** — `FoodVisual` SVG, or commissioned artwork. Must be labelled as illustration.
3. **Generated image** — must never be presented as authentic documentary photography, and should be
   avoided for dish representation entirely (a generated "dal" is a claim about a real dish).

Phase B does not generate, commission or purchase any image. The decision about whether photography
replaces or supplements `FoodVisual` is **Decision D11 (open)**.

---

## 9. Content governance

| Concern | Rule | Owner |
|---|---|---|
| Recipe provenance | Every recipe has `source`, `sourceType`, `lastReviewedAt` before publication | Content lead |
| Regional attribution | Requires `reviewer` + `reviewerRegion` matching the claimed region | Regional reviewer |
| Ingredient terminology | New alias requires: canonical id, language, kind, and a native-speaker check for script forms | Lexicon owner |
| Language quality | No machine translation in user-facing copy; Telugu strings reviewed by a Telugu speaker | Telugu reviewer |
| Authenticity review | Sampled re-review each release; any disputed dish re-opened | Content lead |
| Cultural sensitivity | The §7.3 checklist applied at review, not at authoring | Reviewer |
| Image accuracy | Photograph must be of the recipe as written | Content lead |
| Variation handling | Variants live in a family; no "authentic" superlative | Editor |

**Governance is only real if it can block.** The gate: a recipe without provenance and reviewer
fields cannot be marked publishable, regardless of how good its copy is. That is a content-pipeline
rule for a later phase, recorded here as the standard.

---

## 10. Explicit non-claims of this document

- The 5-zone framework is **not** evidence of coverage. Measured coverage is in §4 and is thin.
- No regional dish named in §3 has been added, costed, sourced or verified.
- No claim is made that any listed dish "belongs" to one region exclusively.
- The Telugu analysis covers **16 sampled terms**, not the language.
- Nothing here changes safety, matching or nutrition behaviour.
