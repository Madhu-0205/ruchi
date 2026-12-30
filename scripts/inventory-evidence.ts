import { consumeOnce, deductRequirements } from "../src/lib/household/pantry";
import fs from "fs";

const now = Date.now();
const pantry = [
  { id:"p1", ingredientId:"paneer", name:"Paneer", quantity:250, unit:"g", category:"dairy", storage:"fridge", updatedAt:now },
] as any;
const reqs = [{ ingredientId:"paneer", quantity:{ value:200, unit:"g" } as any }];
const before = JSON.parse(JSON.stringify(pantry));
const result = consumeOnce({ items: pantry, appliedKeys: [] }, reqs, "cook:test:paneer", now);
const after = result.items;
const tx = {
  sessionId: "cook:test:paneer",
  before,
  after,
  applied: result.applied,
  deductions: result.deductions,
  transactionCount: result.deductions.length,
  doubleClick: consumeOnce({ items: after, appliedKeys: result.appliedKeys }, reqs, "cook:test:paneer", now).applied === false
};
fs.writeFileSync("recipe-import/recommendation-v3.2.4/inventory-transactions.json", JSON.stringify(tx,null,2));
console.log(JSON.stringify(tx,null,2));
