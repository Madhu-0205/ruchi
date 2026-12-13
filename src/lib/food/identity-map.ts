/**
 * RUCHI — ingredient identity (compatibility entry point).
 *
 * Identity resolution is owned by `canonical-food.ts`: one normaliser, one
 * alias scan, one ambiguity rule. This module exists only so the historical
 * import path keeps working — it adds no logic, because a second resolver is
 * exactly the defect M0 removed.
 */

export {
  makeAlias,
  makeCanonicalFood,
  isValidIngredientId,
  registerAlias,
  resolveAgainstCatalog,
  resolveCanonicalTerm,
  /**
   * Historical name for canonical resolution. Same function, same result —
   * callers cannot reach a different identity table by importing this path.
   */
  resolveCanonicalTerm as resolveIngredientId,
} from "./canonical-food";
