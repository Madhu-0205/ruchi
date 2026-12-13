import { RECIPES } from "../src/lib/data/recipes";
import { INGREDIENTS } from "../src/lib/data/ingredients";
const INDEX = new Map(INGREDIENTS.map((i) => [i.id, i]));
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ");
function stems(id: string, name: string): string[] {
  const out = new Set<string>();
  for (const w of norm(name).split(/\s+/).filter((w) => w.length >= 4)) out.add(w);
  for (const w of id.split("-").filter((w) => w.length >= 4)) out.add(w);
  // common synonyms
  const syn: Record<string, string[]> = {
    "chicken-breast": ["chicken"], mutton: ["mutton", "lamb"], egg: ["egg", "eggs"],
    "rice-flour": ["rice flour"], curd: ["curd", "yogurt", "curd/yogurt"],
    "coriander-leaves": ["coriander"], "curry-leaves": ["curry leaves", "curry leaf"],
    "ginger-garlic": ["ginger-garlic", "ginger garlic", "ginger", "garlic"],
    "green-chili": ["green chili", "green chilli", "chili", "chilli", "chilies", "chillies"],
    "chili-powder": ["chili powder", "chilli powder", "chili", "chilli"],
    oil: ["oil"], ghee: ["ghee"], butter: ["butter"], salt: ["salt"],
    water: ["water"], tomato: ["tomato", "tomatoes"], onion: ["onion", "onions"],
    potato: ["potato", "potatoes", "aloo"], carrot: ["carrot", "carrots"],
    peas: ["peas"], capsicum: ["capsicum", "bell pepper", "pepper"],
    "black-pepper": ["black pepper", "pepper"], turmeric: ["turmeric"],
    milk: ["milk"], cream: ["cream"], paneer: ["paneer"], coconut: ["coconut"],
    mustard: ["mustard"], cumin: ["cumin", "jeera"], tamarind: ["tamarind"],
    lemon: ["lemon", "lime"], sugar: ["sugar"], besan: ["besan", "gram flour"],
    poha: ["poha"], rava: ["rava", "semolina", "sooji"], idli: ["idli"],
  };
  for (const s of syn[id] ?? []) out.add(s);
  return [...out];
}
let flagged = 0;
for (const r of RECIPES) {
  const stepsText = norm(r.steps.map((s) => `${s.title} ${s.text} ${s.lookFor} ${s.safety ?? ""}`).join(" "));
  const issues: string[] = [];
  for (const line of r.ingredients) {
    const ing = INDEX.get(line.ingredientId);
    const words = stems(line.ingredientId, ing?.name ?? line.ingredientId);
    if (!words.some((w) => stepsText.includes(w))) issues.push(`never used: ${line.ingredientId}${line.optional ? " (optional)" : ""}`);
  }
  if ((r as any).servings && !([1, 2, 3, 4, 6, 8].includes((r as any).servings))) issues.push(`servings=${(r as any).servings}`);
  if (r.steps.length < 2) issues.push(`steps=${r.steps.length}`);
  if (issues.length) { flagged++; console.log(`${r.id}: ${issues.join("; ")}`); }
}
console.log(`flagged ${flagged}/${RECIPES.length}`);
