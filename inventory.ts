import { RECIPES } from "./src/lib/data/recipes";
import { INGREDIENTS } from "./src/lib/data/ingredients";
import { RECIPE_IMAGE_MANIFEST } from "./src/lib/data/image-manifest";
const name = (id: string) => INGREDIENTS.find((i) => i.id === id)?.name ?? id;
const missing = RECIPES.filter((r) => !RECIPE_IMAGE_MANIFEST[r.id]);
console.log(JSON.stringify(missing.map((r) => ({
  id: r.id,
  name: r.name,
  telugu: r.teluguName ?? "",
  cuisine: r.cuisine,
  diet: r.diet,
  category: r.category,
  description: r.description,
  ingredients: r.ingredients.map((ri) => `${ri.qty}${ri.unit} ${name(ri.ingredientId)}`),
  method: r.steps.map((s) => s.title),
  equipment: r.equipment,
})), null, 2));
