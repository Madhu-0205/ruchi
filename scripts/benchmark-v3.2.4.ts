import { RECIPES } from "../src/lib/data/recipes";
import { matchRecipes, recommend, recommendationGroups } from "../src/lib/engine/match";
import { evaluateRecipe } from "../src/lib/food/recommendation-policy";
import { isAssumedPantry } from "../src/lib/data/ingredients";

const ingredients = ["potato","tomato","onion","green-chili","paneer","egg","rice","curd","spinach","bread","chicken-breast","toor-dal","oats","milk","banana"];

function combos(list: string[], k: number): string[][] {
  const out: string[][] = [];
  function rec(start: number, cur: string[]) {
    if (cur.length === k) { out.push([...cur]); return; }
    for (let i=start;i<list.length;i++) rec(i+1,cur.concat(list[i]!));
  }
  rec(0,[]);
  return out;
}

const allCombos = [...combos(ingredients,1),...combos(ingredients,2),...combos(ingredients,3)];
const scenarios = allCombos.slice(0,250).map((scan,i)=>({
  id: `S${String(i+1).padStart(3,"0")}`,
  family: scan.length===1?"single":scan.length===2?"pair":"triple",
  scan,
  diet: i%3===0?"vegetarian":i%3===1?"eggetarian":"non-vegetarian",
  allergies: i%5===0?["milk"]:i%7===0?["egg"]:[]
}));

const results:any[] = [];
let hit1=0,hit3=0,hit5=0,mrrSum=0,empty=0,relPositions=0,dietViolations=0,allergyViolations=0,falseReady=0;
const positives = scenarios.filter(s=>s.scan.length>0);
for (const s of positives) {
  const prefs = { diet: s.diet as any, allergies: s.allergies, allergyStatus: "confirmed_none" as any };
  const expected = RECIPES.filter(r=>{const core=r.ingredients.filter(ri=>!ri.optional && !isAssumedPantry(ri.ingredientId)); const hits=core.filter(ri=>s.scan.includes(ri.ingredientId)).length; const coverage=core.length?hits/core.length:0; const usesAll=s.scan.length>=2 && hits===s.scan.length; return hits>=1 && (hits>=2 && coverage>=0.3 || usesAll) && evaluateRecipe(r,prefs as any).allowed;}).map(r=>r.id);
  const f:any = { hasIds: s.scan, intents:[], timeMax:0, budgetMax:0, servings:2, diet:s.diet, allergies:s.allergies, allergyStatus:"confirmed_none", context:"scan", scannedIds:s.scan };
  const groups = recommendationGroups(f);
  const ranked = matchRecipes(f);
  const recs = [...groups.readyToCook,...groups.readyAfterCheckingQuantities,...groups.cookWithReplacement,...groups.oneIngredientMissing,...groups.twoIngredientsMissing,...groups.moreUsingScannedIngredients];
  const ids = recs.slice(0,5).map(r=>r.recipe.id);
  const firstRelIndex = ids.findIndex(id=>expected.includes(id));
  if (firstRelIndex>=0) {
    if (firstRelIndex<1) hit1++;
    if (firstRelIndex<3) hit3++;
    if (firstRelIndex<5) hit5++;
    mrrSum += 1/(firstRelIndex+1);
  }
  if (ids.length===0) empty++;
  for (const rid of ids) {
    const recipe = RECIPES.find(r=>r.id===rid);
    if (!recipe) continue;
    const decision = evaluateRecipe(recipe, prefs as any);
    if (!decision.allowed) dietViolations++;
  }
  for (const m of ranked.slice(0,5)) {
    if (m.readyForCooking && (m.quantityIssueIds?.length ?? 0) > 0) falseReady++;
  }
  const relInTop5 = ids.slice(0,5).filter(id=>expected.includes(id)).length;
  relPositions += relInTop5;
  results.push({ id:s.id, scan:s.scan, expected, returned:ids, firstRelIndex, relInTop5 });
}

const n = positives.length;
const precision = relPositions/(5*n);
const hit1r = hit1/n;
const hit3r = hit3/n;
const hit5r = hit5/n;
const mrr = mrrSum/n;

const out = {
  scenarios: scenarios.length,
  positiveScenarios: n,
  hitAt1: hit1r,
  hitAt3: hit3r,
  hitAt5: hit5r,
  precisionAt5: precision,
  mrr,
  emptyResultRate: empty/n,
  dietaryViolations: dietViolations,
  allergyViolations: null,
  falseReadyToCookRate: falseReady/(5*n),
  quantityShortageAccuracy: null,
  unsupportedSubstitutionCount: null,
  duplicateDeductionCount: null,
  numerators: { hit1, hit3, hit5, mrrNumerators: mrrSum, empty, relPositions },
  denominators: { totalPositive: n, precisionDenominator: 5*n }
};

import fs from "fs";
fs.writeFileSync("recipe-import/recommendation-v3.2.4/benchmark-results.json", JSON.stringify(out,null,2));
fs.writeFileSync("recipe-import/recommendation-v3.2.4/scenario-register.json", JSON.stringify({scenarios:results},null,2));
console.log(JSON.stringify(out,null,2));
