// Ad-hoc recipe audit: reads the real dataset and prints suspected defects.
// Run: npx tsx scripts/audit-recipes.mts
import { RECIPES } from "../src/lib/data/recipes";
import { INGREDIENTS } from "../src/lib/data/ingredients";
import { computeNutrition } from "../src/lib/engine/nutrition";

const INDEX = new Map(INGREDIENTS.map((i) => [i.id, i]));
const VAGUE = /\b(a splash|splash|a handful|handful|a little|little bit|some |as needed|to taste|generous|approx\.?|about)\b/i;
const out: Record<string, string[]> = {};

function flag(id: string, msg: string) {
  (out[id] ||= []).push(msg);
}

for (const r of RECIPES) {
  const allText = r.steps.map((s) => `${s.title}. ${s.text} ${s.lookFor} ${s.safety ?? ""}`).join(" ");
  const lower = allText.toLowerCase();
  const ids = new Set(r.ingredients.map((i) => i.ingredientId));

  // 1. unknown ingredient ids
  for (const i of r.ingredients) if (!INDEX.has(i.ingredientId)) flag(r.id, `unknown ingredient ${i.ingredientId}`);

  // 2. vague measures in method
  for (const s of r.steps) {
    const m = `${s.text}`.match(VAGUE);
    if (m) flag(r.id, `vague "${m[0]}" in step ${s.id}`);
  }

  // 3. water maths language
  if (/\bremaining (water|stock|liquid)|reserve[ds]? (the )?(water|liquid)|half the water|rest of the water\b/i.test(allText) && !ids.has("water")) {
    flag(r.id, "refers to remaining water but lists no water");
  }
  if (ids.has("water") && /remaining|reserve/i.test(allText)) flag(r.id, "partial water wording — check total is stated");

  // 4. oil listed but never used in method / oil used but not listed
  const fatIds = ["oil", "ghee", "butter", "coconut-oil", "mustard-oil", "olive-oil"];
  const hasFat = fatIds.find((f) => ids.has(f));
  if (hasFat && !/(oil|ghee|butter)/i.test(allText)) flag(r.id, `fat ${hasFat} listed but no fat step`);
  if (!hasFat && /\b(heat|add|warm|pour) (\d[^.]{0,20})?(oil|ghee|butter)\b/i.test(allText)) flag(r.id, "method uses fat but no fat ingredient");

  // 5. raw/cooked distinction
  if (ids.has("rice") && /\bcooked rice\b/i.test(allText) && !/raw rice|uncooked/i.test(allText)) flag(r.id, "rice listed raw, method says cooked rice");
  if (/\b(cooked|boiled) (rice|dal|toor dal|moong dal|chana|rajma)\b/i.test(allText) && ids.has("rice")) flag(r.id, "check cooked/raw rice wording");

  // 6. optional garnish mandatory in method
  for (const line of r.ingredients.filter((i) => i.optional)) {
    const ing = INDEX.get(line.ingredientId);
    const word = (ing?.name ?? line.ingredientId).toLowerCase().split(" ")[0];
    if (!word || word.length < 4) continue;
    const used = new RegExp(`\\b${word}`, "i").test(allText);
    if (used && !/optional/i.test(allText)) flag(r.id, `optional ${line.ingredientId} named in method without "optional"`);
  }

  // 7. timing adds up
  const sum = (r.prepMin ?? 0) + (r.cookMin ?? 0) + (r.restMin ?? 0);
  if (r.prepMin !== undefined && r.cookMin !== undefined && Math.abs(sum - r.timeMin) > 0) {
    flag(r.id, `time ${r.timeMin} != prep+cook+rest (${sum})`);
  }
  if (r.prepMin === undefined && r.cookMin === undefined) flag(r.id, "no prep/cook split");

  // 8. diet vs ingredients
  const meat = r.ingredients.some((i) => /chicken|mutton|fish|prawn|egg|keema/i.test(i.ingredientId));
  const egg = r.ingredients.some((i) => i.ingredientId === "egg");
  if (r.diet === "veg" && meat) flag(r.id, "veg recipe lists meat/egg");
  if (r.diet === "egg" && r.ingredients.some((i) => /chicken|mutton|fish|prawn/.test(i.ingredientId))) flag(r.id, "egg recipe lists meat");
  if (r.diet === "nonveg" && !r.ingredients.some((i) => /chicken|mutton|fish|prawn|keema/.test(i.ingredientId))) flag(r.id, "nonveg recipe lists no meat");
  if (r.diet === "veg" && egg) flag(r.id, "veg recipe lists egg");

  // 9. Telugu
  if (!r.teluguName) flag(r.id, "missing Telugu name");

  // 10. duplicate ingredient lines
  const seen = new Set<string>();
  for (const i of r.ingredients) {
    if (seen.has(i.ingredientId)) flag(r.id, `duplicate ingredient line ${i.ingredientId}`);
    seen.add(i.ingredientId);
  }

  // 11. nutrition sanity: computed vs declared
  const calc = computeNutrition(r, 2);
  if (calc && calc.calories > 0) {
    const diff = Math.abs(calc.calories - r.nutritionPerServing.calories) / r.nutritionPerServing.calories;
    if (diff > 0.35) flag(r.id, `declared ${r.nutritionPerServing.calories} kcal vs computed ${Math.round(calc.calories)}`);
  }

  // 12. serving time wording
  if (/\bfor \d+ (people|servings)\b/i.test(allText)) flag(r.id, "method states a serving count");
}

// duplicate names / ids
const names = new Map<string, string[]>();
for (const r of RECIPES) {
  const k = r.name.toLowerCase().trim();
  names.set(k, [...(names.get(k) ?? []), r.id]);
}
for (const [n, list] of names) if (list.length > 1) flag(list.join(","), `duplicate name ${n}`);

const flagged = Object.entries(out);
console.log(`recipes ${RECIPES.length}, flagged ${flagged.length}`);
for (const [id, msgs] of flagged) console.log(`\n${id}\n  - ${msgs.join("\n  - ")}`);
console.log("\ncounts by kind:");
const kinds = new Map<string, number>();
for (const msgs of Object.values(out)) for (const m of msgs) {
  const k = m.split(/[ —]/)[0].replace(/\d+/g, "#").slice(0, 48);
  kinds.set(k, (kinds.get(k) ?? 0) + 1);
}
for (const [k, v] of [...kinds].sort((a, b) => b[1] - a[1])) console.log(`${v}\t${k}`);
