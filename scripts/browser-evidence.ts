import { RECIPES } from "../src/lib/data/recipes";
import { evaluateRecipe } from "../src/lib/food/recommendation-policy";
import { matchRecipes, recommend, recommendationGroups } from "../src/lib/engine/match";

// capture one scenario
const scan = ["potato","tomato","onion","green-chili"];
const diet = "vegetarian" as const;
const now = Date.now();
const f = { hasIds: scan, intents:[], timeMax:0, budgetMax:0, servings:2, diet, allergyStatus:"confirmed_none" as any, context:"scan" as const, scannedIds:scan };
const groups = recommendationGroups(f);
const result = {
  viewport: {width:390,height:844},
  scan,
  diet,
  groups: Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,(v as any[]).map((x:any)=>({id:x.recipe.id,name:x.recipe.name,category:x.category,missing:x.missing,ready:x.readyForCooking}))])),
  allIds: groups.readyToCook.map(x=>x.recipe.id).concat(
    groups.readyAfterCheckingQuantities.map(x=>x.recipe.id),
    groups.cookWithReplacement.map(x=>x.recipe.id),
    groups.oneIngredientMissing.map(x=>x.recipe.id),
    groups.twoIngredientsMissing.map(x=>x.recipe.id),
    groups.moreUsingScannedIngredients.map(x=>x.recipe.id)
  )
};
import fs from "fs";
fs.writeFileSync("recipe-import/recommendation-v3.2.4/browser-results.json", JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
