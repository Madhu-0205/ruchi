// ─────────────────────────────────────────────────────────────
// RUCHI — household grocery staples
// ─────────────────────────────────────────────────────────────
// Starting points for the monthly calculator. These are EDITABLE
// ESTIMATES, not universal requirements: every household eats rice,
// dal and oil differently, and the UI says so. No prices are included
// — RUCHI never invents a market price; the user enters what they pay.

import type { GroceryUnit } from "@/lib/household/units";
import type { PantryCategory } from "@/lib/household/pantry";

export interface Staple {
  id: string;
  name: string;
  category: PantryCategory;
  unit: GroceryUnit;
  /** editable starting estimate for one person, one day */
  perPersonPerDay: number;
  /** fixed household use per day (e.g. milk for tea) */
  perHouseholdPerDay?: number;
  packSize?: number;
  note?: string;
}

export const HOUSEHOLD_STAPLES: Staple[] = [
  { id: "rice", name: "Rice", category: "rice-grains", unit: "g", perPersonPerDay: 75, packSize: 5000 },
  { id: "atta", name: "Atta / wheat flour", category: "flour", unit: "g", perPersonPerDay: 60, packSize: 5000 },
  { id: "toor-dal", name: "Toor dal", category: "dal-pulses", unit: "g", perPersonPerDay: 30, packSize: 1000 },
  { id: "moong-dal", name: "Moong dal", category: "dal-pulses", unit: "g", perPersonPerDay: 15, packSize: 500 },
  { id: "urad-dal", name: "Urad dal", category: "dal-pulses", unit: "g", perPersonPerDay: 8, packSize: 500 },
  { id: "oil", name: "Cooking oil", category: "oils", unit: "ml", perPersonPerDay: 20, packSize: 1000 },
  { id: "sugar", name: "Sugar", category: "packaged", unit: "g", perPersonPerDay: 12, packSize: 1000 },
  { id: "salt", name: "Salt", category: "spices", unit: "g", perPersonPerDay: 6, packSize: 1000 },
  { id: "milk", name: "Milk", category: "dairy", unit: "ml", perPersonPerDay: 150, packSize: 500 },
  { id: "curd", name: "Curd", category: "dairy", unit: "g", perPersonPerDay: 80, packSize: 400 },
  { id: "egg", name: "Eggs", category: "eggs", unit: "piece", perPersonPerDay: 0.6, packSize: 6 },
  { id: "chicken", name: "Chicken", category: "meat", unit: "g", perPersonPerDay: 60, packSize: 500 },
  { id: "onion", name: "Onions", category: "vegetables", unit: "g", perPersonPerDay: 70 },
  { id: "tomato", name: "Tomatoes", category: "vegetables", unit: "g", perPersonPerDay: 60 },
  { id: "potato", name: "Potatoes", category: "vegetables", unit: "g", perPersonPerDay: 60 },
  { id: "spinach", name: "Leafy greens", category: "vegetables", unit: "g", perPersonPerDay: 40 },
  { id: "banana", name: "Fruit (seasonal)", category: "fruits", unit: "g", perPersonPerDay: 100 },
  { id: "tea", name: "Tea powder", category: "beverages", unit: "g", perPersonPerDay: 3, perHouseholdPerDay: 4 },
  { id: "coffee", name: "Coffee", category: "beverages", unit: "g", perPersonPerDay: 2 },
  { id: "chili-powder", name: "Chilli powder", category: "spices", unit: "g", perPersonPerDay: 4, packSize: 200 },
  { id: "turmeric", name: "Turmeric", category: "spices", unit: "g", perPersonPerDay: 2, packSize: 100 },
  { id: "dishwash", name: "Dishwash liquid", category: "household", unit: "ml", perPersonPerDay: 0, perHouseholdPerDay: 12 },
  { id: "detergent", name: "Laundry detergent", category: "household", unit: "g", perPersonPerDay: 0, perHouseholdPerDay: 25 },
];

export const STAPLE_BY_ID = new Map(HOUSEHOLD_STAPLES.map((s) => [s.id, s]));
