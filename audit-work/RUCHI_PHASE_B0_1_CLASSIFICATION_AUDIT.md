# RUCHI — Phase B0.1 Classification Audit
## Allergen Classification Evidence Matrix

Date: 2026-11-14
Scope: all 93 catalog ingredient ids. Source of truth: `src/lib/food/allergens.ts` (`INGREDIENT_ALLERGENS`).
Companion: `RUCHI_PHASE_B0_1_IMPLEMENTATION_REPORT.md`.

### How to read this matrix

- **Allergen IDs** — subset of the ten canonical ids (`milk, egg, wheat, peanut, tree_nut, sesame, soy, fish, shellfish, mustard`). "none" means the ingredient is not any of the ten; it is still classified, not unreviewed.
- **Confidence** — `High` (direct ingredient identity), `Medium (conservative assumption)` or `Medium (judgement call)` (composition inferred from typical product form), `Low` (identity unknown).
- **Composite** — `Yes` for ingredients that are themselves mixtures/derived forms whose allergen content depends on composition or brand.
- **Review status** — `Reviewed`, `Reviewed (conservative, evidence pending)` or `Unresolved — identity unknown`.

Confidence is deliberately conservative: an ingredient is never upgraded to `High` without a single, unambiguous identity. Composite and branded ingredients stay at `Medium` until supplier/label evidence exists.

### Ambiguous ingredient review

| Ingredient | Classification | Rationale | Confidence | Status |
|---|---|---|---|---|
| Coconut (`coconut`, `coconut-milk`, `coconut-oil`) | tree_nut | US FALCPA treats coconut as a tree nut; EU guidance differs. Conservative for an Indian catalog where coconut is common. | Medium (conservative) | Reviewed (conservative, evidence pending) |
| Sambar powder | mustard | South Indian sambar powder conventionally contains mustard seed; brand composition varies. | Medium (conservative) | Reviewed (conservative, evidence pending) |
| Soy sauce | soy + wheat | Brewed soy sauce contains wheat. Tamari (wheat-free) is a different product not represented in the catalog. | Medium (conservative) | Reviewed (conservative, evidence pending) |
| Bread | wheat | Wheat declared; commercial bread may also carry milk or egg traces not represented here. | Medium (conservative) | Reviewed (conservative, evidence pending) |
| Breadcrumbs | wheat | Wheat declared; commercial products may carry milk/egg traces. | Medium (conservative) | Reviewed (conservative, evidence pending) |
| Papdi (`chaat-papdi`) | wheat | Deep-fried maida (refined wheat) crisps. | Medium (conservative) | Reviewed (conservative, evidence pending) |
| Pani puri shells | wheat | Semolina/rava (wheat) shells. | Medium (conservative) | Reviewed (conservative, evidence pending) |
| Rava / sooji | wheat | Semolina is wheat. | Medium (conservative) | Reviewed (conservative, evidence pending) |
| Atta | wheat | Whole-wheat flour. | Medium (conservative) | Reviewed (conservative, evidence pending) |
| Maida | wheat | Refined wheat flour. | Medium (conservative) | Reviewed (conservative, evidence pending) |
| Noodles | wheat | Instant-noodle cakes are wheat-based; tastemaker composition varies by brand. | Medium (conservative) | Reviewed (conservative, evidence pending) |
| Bread crumbs | wheat | Wheat declared. | Medium (conservative) | Reviewed (conservative, evidence pending) |
| Generic `oil` | **unknown** (no allergen declared, but `unknown: true`) | Source identity is not stated in the catalog. Cannot be promised safe for peanut, sesame or mustard allergies. Fails closed when any allergy is selected. | Low | Unresolved — identity unknown |
| Mustard oil | mustard | Direct. | High | Reviewed |
| Coconut oil | tree_nut | Derived from coconut; see coconut. | Medium (conservative) | Reviewed (conservative, evidence pending) |
| Vinegar | none | Assumed spirit vinegar; malt vinegar would contain gluten. | Medium (judgement call) | Reviewed (note documents assumption) |
| Oats | none | Oats are not wheat, but cross-contact with wheat is common in milling. | Medium (judgement call) | Reviewed (note documents assumption) |
| Green chutney | none | Composition is recipe-dependent; catalog version is herb/chili based. | Medium (judgement call) | Reviewed (note documents assumption) |
| Bread (commercial) | wheat only | Milk/egg traces not represented. | Medium (judgement call) | Reviewed (note documents assumption) |

### Conservative vs verified

- **Verified ingredient facts** (High): single-identity ingredients such as egg, paneer, milk, curd, tofu, peanut, cashew, fish, prawn, mustard seeds/oil, atta, maida, rava, ghee, butter, cheese, cream, coconut (as a tree nut under US practice is conservative, not verified), and all plainly non-allergenic produce, grains, pulses and spices.
- **Conservative product assumptions** (Medium): derived/branded/composite items where the catalog does not state composition — coconut (US practice), sambar powder, soy sauce, bread, breadcrumbs, papdi, pani puri shells, noodles, vinegar, oats, green chutney, and generic oil (which is treated as *unknown*, not safe).
- **No classification has been upgraded to verified without supporting evidence.** Supplier/label evidence would be required to move any Medium item to High.

### Composite ingredients and cross-contact

The registry models **ingredient presence only**. It does not model:

- "May contain" / cross-contact statements on packaged foods (maggi, bread, sauces, papdi).
- Trace allergens introduced by shared equipment or milling.
- Brand-specific composition differences (sambar powder, garam masala, soy sauce, vinegar).

These are handled as uncertainty, not as safety:

- A recipe containing a composite ingredient with an incomplete declaration is **not** guaranteed allergen-free even when it passes the filter.
- Generic `oil` is classified as **unknown** and fails closed when any allergy is selected.
- User-facing wording (Profile) states: "This is a filter, not a guarantee: recipes can contain composite ingredients, traces or cross-contact we don't know about. Always check labels and the ingredient list before cooking."
- Meal detail banners state the specific conflict or "We can't confirm this dish is free of your allergens."

The app must not claim that filtering guarantees an allergy-safe meal.

### Full matrix (93 ingredients)

| Ingredient ID | Canonical name | Allergen IDs | Classification source / rationale | Confidence | Composite | Review status |
|---|---|---|---|---|---|---|
| `egg` | Eggs | egg | Direct classification from ingredient identity. | High | No | Reviewed |
| `paneer` | Paneer | milk | Direct classification from ingredient identity. | High | No | Reviewed |
| `chicken-breast` | Chicken | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `curd` | Curd / yogurt | milk | Direct classification from ingredient identity. | High | No | Reviewed |
| `tofu` | Tofu | soy | Direct classification from ingredient identity. | High | No | Reviewed |
| `soya-chunks` | Soya chunks | soy | Direct classification from ingredient identity. | High | No | Reviewed |
| `moong-dal` | Moong dal | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `toor-dal` | Toor dal | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `urad-dal` | Urad dal | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `chana-dried` | Chana (dried chickpeas) | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `rajma` | Rajma (kidney beans) | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `peanut` | Peanuts | peanut | Direct classification from ingredient identity. | High | No | Reviewed |
| `cashew` | Cashews | tree_nut | Direct classification from ingredient identity. | High | No | Reviewed |
| `onion` | Onion | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `tomato` | Tomato | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `potato` | Potato | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `capsicum` | Capsicum | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `carrot` | Carrot | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `green-chili` | Green chili | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `peas` | Green peas | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `spinach` | Spinach | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `cabbage` | Cabbage | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `cauliflower` | Cauliflower | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `spring-onion` | Spring onion | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `mushroom` | Mushroom | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `okra` | Okra (bhindi) | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `curry-leaves` | Curry leaves | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `mint` | Mint leaves | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `coconut` | Coconut | tree_nut | Direct/conservative classification. Note: Coconut is classed as a tree nut per US labelling practice; EU guidance treats it separately. | Medium (conservative assumption) | No | Reviewed (conservative, evidence pending) |
| `banana` | Banana | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `cucumber` | Cucumber | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `sweet-corn` | Sweet corn | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `rice` | Rice | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `rava` | Rava (sooji) | wheat | Direct/conservative classification. Note: Rava/sooji is semolina (wheat). | Medium (conservative assumption) | Yes | Reviewed (conservative, evidence pending) |
| `bread` | Bread | wheat | Direct/conservative classification. Note: Wheat declared; commercial bread may also carry milk or egg traces not represented here. | Medium (conservative assumption) | Yes | Reviewed (conservative, evidence pending) |
| `oats` | Oats | none | No declarable allergen among the ten. Note: Oats are not wheat, but cross-contact with wheat is common in milling. | Medium (judgement call) | No | Reviewed (note documents assumption) |
| `poha` | Poha (flattened rice) | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `atta` | Wheat flour (atta) | wheat | Direct classification from ingredient identity. | Medium (conservative assumption) | Yes | Reviewed (conservative, evidence pending) |
| `besan` | Besan (gram flour) | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `noodles` | Instant noodles | wheat | Direct/conservative classification. Note: Instant-noodle cakes are wheat-based; tastemaker composition varies by brand. | Medium (conservative assumption) | Yes | Reviewed (conservative, evidence pending) |
| `maida` | Maida (all-purpose flour) | wheat | Direct classification from ingredient identity. | Medium (conservative assumption) | Yes | Reviewed (conservative, evidence pending) |
| `corn-flour` | Corn flour | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `idli-batter` | Idli / dosa batter | none | Direct classification: none of the ten allergens. | High | Yes | Reviewed |
| `oil` | Oil | none | No reliable identity in catalog; classified unknown (fail-closed). | Low | No | Unresolved — identity unknown |
| `ghee` | Ghee | milk | Direct classification from ingredient identity. | High | No | Reviewed |
| `butter` | Butter | milk | Direct classification from ingredient identity. | High | No | Reviewed |
| `salt` | Salt | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `turmeric` | Turmeric | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `chili-powder` | Chili powder | none | Direct classification: none of the ten allergens. | High | Yes | Reviewed |
| `coriander-powder` | Coriander powder | none | Direct classification: none of the ten allergens. | High | Yes | Reviewed |
| `black-pepper` | Black pepper | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `cumin` | Cumin seeds | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `mustard-seeds` | Mustard seeds | mustard | Direct classification from ingredient identity. | High | No | Reviewed |
| `garam-masala` | Garam masala | none | Direct classification: none of the ten allergens. | High | Yes | Reviewed |
| `green-chutney` | Green chutney | none | No declarable allergen among the ten. Note: Composition is recipe-dependent; the catalog version is herb/chili based. | Medium (judgement call) | Yes | Reviewed (note documents assumption) |
| `chaat-masala` | Chaat masala | none | Direct classification: none of the ten allergens. | High | Yes | Reviewed |
| `sambar-powder` | Sambar powder | mustard | Direct/conservative classification. Note: Commercial sambar powder commonly includes mustard. | Medium (conservative assumption) | Yes | Reviewed (conservative, evidence pending) |
| `ginger-garlic` | Ginger-garlic paste | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `ginger` | Ginger | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `garlic` | Garlic | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `soy-sauce` | Soy sauce | soy, wheat | Direct/conservative classification. Note: Brewed soy sauce contains wheat. | Medium (conservative assumption) | Yes | Reviewed (conservative, evidence pending) |
| `vinegar` | Vinegar | none | No declarable allergen among the ten. Note: Assumed spirit vinegar; malt vinegar would contain gluten. | Medium (conservative assumption) | No | Reviewed (conservative, evidence pending) |
| `milk` | Milk | milk | Direct classification from ingredient identity. | High | No | Reviewed |
| `lemon` | Lemon | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `coriander-leaves` | Coriander leaves | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `bread-crumbs` | Breadcrumbs | wheat | Direct classification from ingredient identity. | Medium (conservative assumption) | Yes | Reviewed (conservative, evidence pending) |
| `sugar` | Sugar | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `tamarind` | Tamarind paste | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `tea` | Tea powder | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `water` | Water | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `mutton` | Mutton | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `fish` | Fish | fish | Direct classification from ingredient identity. | High | No | Reviewed |
| `prawn` | Prawns | shellfish | Direct classification from ingredient identity. | High | No | Reviewed |
| `cheese` | Cheese | milk | Direct classification from ingredient identity. | High | No | Reviewed |
| `cream` | Fresh cream | milk | Direct classification from ingredient identity. | High | No | Reviewed |
| `coconut-milk` | Coconut milk | tree_nut | Direct/conservative classification. Note: Derived from coconut; see coconut note. | Medium (conservative assumption) | Yes | Reviewed (conservative, evidence pending) |
| `coconut-oil` | Coconut oil | tree_nut | Direct/conservative classification. Note: Derived from coconut; see coconut note. | Medium (conservative assumption) | Yes | Reviewed (conservative, evidence pending) |
| `rice-flour` | Rice flour | none | Direct classification: none of the ten allergens. | High | Yes | Reviewed |
| `sabudana` | Sabudana (sago) | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `moth-beans` | Matki (moth beans) | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `brinjal` | Brinjal (eggplant) | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `poppy-seeds` | Poppy seeds (posto) | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `kasuri-methi` | Kasuri methi | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `baking-soda` | Baking soda | none | Direct classification: none of the ten allergens. | High | Yes | Reviewed |
| `puffed-rice` | Puffed rice | none | Direct classification: none of the ten allergens. | High | Yes | Reviewed |
| `chaat-papdi` | Chaat papdi | wheat | Direct/conservative classification. Note: Deep-fried maida crisps. | Medium (conservative assumption) | Yes | Reviewed (conservative, evidence pending) |
| `nylon-sev` | Nylon sev | none | Direct classification: none of the ten allergens. | High | Yes | Reviewed |
| `pani-puri-shells` | Pani puri shells | wheat | Direct/conservative classification. Note: Semolina/rava shells. | Medium (conservative assumption) | Yes | Reviewed (conservative, evidence pending) |
| `tamarind-chutney` | Tamarind-dates chutney | none | Direct classification: none of the ten allergens. | High | Yes | Reviewed |
| `mustard-oil` | Mustard oil | mustard | Direct classification from ingredient identity. | High | No | Reviewed |
| `beans-french` | French beans | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `drumstick` | Drumstick | none | Direct classification: none of the ten allergens. | High | No | Reviewed |
| `pumpkin` | Pumpkin | none | Direct classification: none of the ten allergens. | High | No | Reviewed |

TOTAL: 93
