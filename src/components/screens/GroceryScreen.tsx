"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — grocery calculator
// ─────────────────────────────────────────────────────────────
// Three honest modes, one engine:
//   A. Quick bill      — an unlimited editable shopping ticket
//   B. Family monthly  — consumption × people × days, stock-aware
//   C. Meal-plan list  — the plan's ingredients, merged and priced
//
// Numbers come from `lib/household/grocery`. The screen never adds up
// money itself. Unknown prices are shown as "Unpriced", never invented;
// unknown stock is flagged, never assumed full.
//
// Desktop is an editor + sticky paper receipt; mobile is the editor with
// a receipt that expands over it.

import { useMemo, useState } from "react";
import {
  Check,
  ClipboardList,
  Copy,
  Download,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  Share2,
  ShoppingBasket,
  Sparkles,
  Trash2,
  Wallet,
} from "lucide-react";
import { SectionTitle } from "@/components/ui";
import { useHousehold } from "@/lib/store/household";
import { useRuchi } from "@/lib/store";
import { useScreen } from "@/lib/store/screens";
import {
  computeQuickBill,
  confirmedTotalPaise,
  conversionsFor,
  planHouseholdGroceries,
  planMealGroceries,
  type GroceryLine,
  type QuickBillLineInput,
} from "@/lib/household/grocery";
import {
  budgetSummary,
  formatINR,
  GROCERY_UNITS,
  paiseToRupees,
  rupeesToPaise,
  type GroceryUnit,
} from "@/lib/household/units";
import { stockRecord } from "@/lib/household/pantry";
import { HOUSEHOLD_STAPLES } from "@/lib/data/staples";
import { getRecipe, RECIPES } from "@/lib/data/recipes";
import { INGREDIENTS } from "@/lib/data/ingredients";

type Mode = "quick" | "household" | "plan";

interface QuickItem {
  id: string;
  name: string;
  quantity: string;
  unit: GroceryUnit;
  unitPrice: string;
  packSize: string;
  packPrice: string;
  discount: string;
  ingredientId?: string;
}

const QUICK_ADDS = ["Rice", "Toor dal", "Onion", "Tomato", "Milk", "Eggs", "Oil", "Atta", "Sugar", "Salt"];

function newItem(name = "", ingredientId?: string): QuickItem {
  return {
    id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    quantity: "",
    unit: "kg",
    unitPrice: "",
    packSize: "",
    packPrice: "",
    discount: "",
    ...(ingredientId ? { ingredientId } : {}),
  };
}

function toPaise(value: string): number | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || value.trim() === "") return null;
  return rupeesToPaise(n);
}

function ingredientIdForName(name: string): string {
  const clean = name.trim().toLowerCase();
  const found = INGREDIENTS.find(
    (i) => i.name.toLowerCase() === clean || i.aliases.some((a) => a.toLowerCase() === clean),
  );
  return (
    found?.id ?? clean.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ?? "custom-item"
  ) || "custom-item";
}

export default function GroceryScreen() {
  const go = useScreen((s) => s.go);
  const pantry = useHousehold((s) => s.pantry);
  const prices = useHousehold((s) => s.prices);
  const setPrice = useHousehold((s) => s.setPrice);
  const prefs = useHousehold((s) => s.prefs);
  const mealPlans = useHousehold((s) => s.mealPlans);
  const expenses = useHousehold((s) => s.expenses);
  const groceryLists = useHousehold((s) => s.groceryLists);
  const saveGroceryList = useHousehold((s) => s.saveGroceryList);
  const deleteGroceryList = useHousehold((s) => s.deleteGroceryList);
  const duplicateGroceryList = useHousehold((s) => s.duplicateGroceryList);
  const recordPurchase = useHousehold((s) => s.recordPurchase);
  const setBudget = useHousehold((s) => s.setBudget);
  const savedRecipes = useHousehold((s) => s.savedRecipes);

  const [mode, setMode] = useState<Mode>("quick");
  const [quickItems, setQuickItems] = useState<QuickItem[]>([
    newItem("Rice"),
    newItem("Toor dal"),
    newItem("Onions"),
  ]);
  const [budget, setBudgetText] = useState(String(paiseToRupees(prefs.monthlyBudgetPaise)));
  const [purchaseKey, setPurchaseKey] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [confirmedAmount, setConfirmedAmount] = useState<number | null>(null);
  const [savedFlash, setSavedFlash] = useState<string | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  // ── Mode B state ─────────────────────────────────────────
  const [people, setPeople] = useState(prefs.householdSize);
  const [days, setDays] = useState(30);
  const [include, setInclude] = useState<Record<string, boolean>>(
    Object.fromEntries(HOUSEHOLD_STAPLES.map((s) => [s.id, true])),
  );
  const [perPerson, setPerPerson] = useState<Record<string, string>>(
    Object.fromEntries(HOUSEHOLD_STAPLES.map((s) => [s.id, String(s.perPersonPerDay)])),
  );
  const [reserveDays, setReserveDays] = useState(3);

  // ── Mode C state ─────────────────────────────────────────
  const [pickedRecipes, setPickedRecipes] = useState<string[]>(
    () => {
      const fromPlan = [...new Set(mealPlans.map((p) => p.recipeId).filter(Boolean) as string[])];
      if (fromPlan.length > 0) return fromPlan.slice(0, 6);
      return [...savedRecipes.slice(0, 3), "tomato-pappu", "veg-pulao", "masala-dosa"].slice(0, 4);
    },
  );
  const [planServings, setPlanServings] = useState(4);

  const budgetPaise = Math.max(0, rupeesToPaise(Number(budget) || 0));
  const monthStart = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  }, []);
  const confirmedSpend = expenses.filter((e) => e.at >= monthStart).reduce((s, e) => s + e.amountPaise, 0);

  // ── A. quick bill ────────────────────────────────────────
  const bill = useMemo(() => {
    const inputs: QuickBillLineInput[] = quickItems
      .filter((i) => i.name.trim() || i.quantity.trim())
      .map((i) => {
        const unitPrice = toPaise(i.unitPrice);
        const packPrice = toPaise(i.packPrice);
        const discountValue = Number(i.discount);
        return {
          id: i.id,
          name: i.name.trim() || "Unnamed item",
          quantity: Number(i.quantity) || 0,
          unit: i.unit,
          unitPricePaise: unitPrice,
          packSize: Number(i.packSize) || null,
          packPricePaise: packPrice,
          discount:
            Number.isFinite(discountValue) && discountValue > 0 && i.discount.trim() !== ""
              ? { kind: "percent" as const, value: discountValue }
              : null,
        };
      });
    return computeQuickBill(inputs, budgetPaise, confirmedSpend);
  }, [quickItems, budgetPaise, confirmedSpend]);

  // ── B. monthly household ─────────────────────────────────
  const householdPlan = useMemo(() => {
    const lines = HOUSEHOLD_STAPLES.filter((s) => include[s.id]).map((s) => {
      const ppd = Number(perPerson[s.id]);
      const price = prices[s.id];
      const reserveValue = (Number(perPerson[s.id]) || 0) * people * reserveDays;
      const packPrice = price ? Math.round(price.paise * (s.packSize ?? 0)) : 0;
      return {
        id: s.id,
        name: s.name,
        perPersonPerDay:
          Number.isFinite(ppd) && ppd > 0 ? { value: ppd, unit: s.unit } : undefined,
        perDay: s.perHouseholdPerDay ? { value: s.perHouseholdPerDay, unit: s.unit } : undefined,
        available: (() => {
          const item = pantry.find((p) => p.ingredientId === s.id);
          if (!item || item.quantity === null) return item ? null : undefined;
          return { value: item.quantity, unit: item.unit };
        })(),
        reserve:
          Number.isFinite(reserveValue) && reserveValue > 0
            ? { value: reserveValue, unit: s.unit }
            : undefined,
        price: price ? { paise: price.paise, unit: price.unit } : null,
        pack:
          s.packSize && packPrice > 0
            ? { id: `${s.id}-pack`, size: { value: s.packSize, unit: s.unit }, pricePaise: packPrice }
            : null,
        conversions: conversionsFor(s.id),
        category: s.category,
      };
    });
    return planHouseholdGroceries({
      people,
      days,
      lines,
      budgetPaise,
      confirmedPaise: confirmedSpend,
      conversionsFor,
    });
  }, [budgetPaise, confirmedSpend, days, include, pantry, people, perPerson, prices, reserveDays]);

  // ── C. meal plan ─────────────────────────────────────────
  const mealGroceries = useMemo(() => {
    const meals = pickedRecipes.map((recipeId) => ({ recipeId, servings: planServings }));
    return planMealGroceries({
      meals,
      getRecipe,
      stock: stockRecord(pantry),
      prices: Object.fromEntries(
        Object.entries(prices).map(([id, p]) => [id, { paise: p.paise, unit: p.unit }]),
      ),
      budgetPaise,
      confirmedPaise: confirmedSpend,
    });
  }, [budgetPaise, confirmedSpend, pantry, pickedRecipes, planServings, prices]);

  const activeTotal =
    mode === "quick" ? bill.totalPaise : mode === "household" ? householdPlan.totals.totalPaise : mealGroceries.totals.totalPaise;
  const activeBudget =
    mode === "quick" ? bill.budget : mode === "household" ? householdPlan.budget : mealGroceries.budget;
  // After a confirmed trip the working list is no longer "planned": its cost
  // is already in the expense ledger. Counting both made the same ₹120 read
  // as ₹240 of budget use, so the post-confirm ticket shows spend only.
  const shownTotal = confirmed && confirmedAmount !== null ? confirmedAmount : activeTotal;
  const shownBudget =
    confirmed && confirmedAmount !== null
      ? budgetSummary({
          budgetPaise,
          confirmedPaise: confirmedSpend,
          plannedPaise: 0,
        })
      : activeBudget;

  const lineCount =
    mode === "quick"
      ? bill.lines.length
      : mode === "household"
        ? householdPlan.lines.length
        : mealGroceries.lines.length;

  const updateItem = (id: string, patch: Partial<QuickItem>) => {
    setConfirmed(false);
    setConfirmedAmount(null);
    setQuickItems((items) => items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  };

  // ── confirm / export ─────────────────────────────────────
  const purchasePayload = useMemo(() => {
    if (mode === "quick") {
      return bill.lines
        .filter((l) => l.netPaise !== null && l.quantity > 0)
        .map((l) => {
          const item = quickItems.find((i) => i.id === l.id);
          return {
            ingredientId: item?.ingredientId ?? ingredientIdForName(l.name),
            name: l.name,
            quantity: l.quantity,
            unit: l.unit,
            pricePaise: l.netPaise ?? undefined,
          };
        });
    }
    const lines = mode === "household" ? householdPlan.lines : mealGroceries.lines;
    return lines
      .filter((l) => l.purchase && l.purchase.value > 0)
      .map((l) => ({
        ingredientId: l.id,
        name: l.name,
        quantity: l.purchase!.value,
        unit: l.purchase!.unit,
        pricePaise: l.purchasePaise ?? undefined,
      }));
  }, [bill.lines, householdPlan.lines, mealGroceries.lines, mode, quickItems]);

  // The amount actually being confirmed. `activeTotal` is null whenever any
  // listed line is unpriced — including a line left at quantity 0 — so using
  // it here recorded a ₹0 expense while the ticket showed a real subtotal.
  // Only the items in the purchase payload count; an unpriced item that is
  // actually being bought blocks the confirmation instead of undercounting it.
  const confirmedTotal = useMemo(() => {
    if (purchasePayload.length === 0) return null;
    if (mode === "quick") {
      return confirmedTotalPaise(
        bill.lines.map((line) => ({ quantity: line.quantity, totalPaise: line.netPaise })),
      );
    }
    const lines = mode === "household" ? householdPlan.lines : mealGroceries.lines;
    return confirmedTotalPaise(
      lines.map((line) => ({
        quantity: line.purchase?.value ?? 0,
        totalPaise: line.purchasePaise,
      })),
    );
  }, [purchasePayload.length, mode, bill.lines, householdPlan.lines, mealGroceries.lines]);

  const confirm = () => {
    if (confirmedTotal === null) {
      setSavedFlash("Add a price to every item you are buying before confirming.");
      return;
    }
    const key = purchaseKey ?? `purchase-${Date.now().toString(36)}`;
    if (!purchaseKey) setPurchaseKey(key);
    const ok = recordPurchase({
      key,
      items: purchasePayload,
      totalPaise: confirmedTotal,
      note: `Grocery purchase · ${mode}`,
    });
    if (ok) {
      // Keep the recommendation engine's presence list in step with the
      // pantry ledger. Quantities stay in the household store; presence is
      // what recipe matching reads.
      for (const item of purchasePayload) {
        useRuchi.getState().addItem(item.ingredientId);
      }
      setConfirmed(true);
      setConfirmedAmount(confirmedTotal);
      setSavedFlash("Purchases recorded in your pantry and budget.");
    }
  };

  const receiptText = () => {
    const head = "RUCHI — grocery list";
    const body =
      mode === "quick"
        ? bill.lines.map((l) => `${l.name} — ${l.quantity} ${l.unit}${l.netPaise !== null ? ` — ${formatINR(l.netPaise)}` : " — unpriced"}`)
        : (mode === "household" ? householdPlan.lines : mealGroceries.lines).map(
            (l) =>
              `${l.name} — buy ${l.purchase?.value ?? 0} ${l.purchase?.unit ?? l.missing.unit}${
                l.purchasePaise !== null ? ` — ${formatINR(l.purchasePaise)}` : " — unpriced"
              }`,
          );
    return [head, ...body, `Total: ${activeTotal === null ? "unpriced" : formatINR(activeTotal)}`].join("\n");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(receiptText());
      setSavedFlash("List copied.");
    } catch {
      setSavedFlash("Could not copy — select the list and copy manually.");
    }
  };

  const share = async () => {
    const text = receiptText();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: "RUCHI grocery list", text });
        return;
      } catch {
        /* fall through to copy */
      }
    }
    void copy();
  };

  const downloadCsv = () => {
    const rows = [["Item", "Quantity", "Unit", "Cost (INR)"]];
    if (mode === "quick") {
      for (const l of bill.lines) {
        rows.push([l.name, String(l.quantity), l.unit, l.netPaise === null ? "" : String(paiseToRupees(l.netPaise))]);
      }
    } else {
      for (const l of mode === "household" ? householdPlan.lines : mealGroceries.lines) {
        rows.push([
          l.name,
          String(l.purchase?.value ?? 0),
          l.purchase?.unit ?? l.missing.unit,
          l.purchasePaise === null ? "" : String(paiseToRupees(l.purchasePaise)),
        ]);
      }
    }
    const csv = rows.map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ruchi-grocery-list.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveList = () => {
    const items =
      mode === "quick"
        ? quickItems
            .filter((i) => i.name.trim())
            .map((i) => ({
              id: i.id,
              ingredientId: i.ingredientId ?? ingredientIdForName(i.name),
              name: i.name.trim(),
              quantity: Number(i.quantity) || 0,
              unit: i.unit,
              unitPricePaise: toPaise(i.unitPrice) ?? undefined,
            }))
        : (mode === "household" ? householdPlan.lines : mealGroceries.lines)
            .filter((l) => l.purchase && l.purchase.value > 0)
            .map((l) => ({
              id: l.id,
              ingredientId: l.id,
              name: l.name,
              quantity: l.purchase!.value,
              unit: l.purchase!.unit,
              unitPricePaise: l.purchasePaise ?? undefined,
            }));
    saveGroceryList({
      name:
        mode === "quick"
          ? `Shopping list · ${new Date().toLocaleDateString("en-IN")}`
          : mode === "household"
            ? `${people} people · ${days} days`
            : `Meal plan · ${pickedRecipes.length} recipes`,
      mode,
      items,
      totalPaise: activeTotal,
      ...(mode === "household" ? { people, days } : {}),
    });
    setSavedFlash("List saved.");
  };

  const openSaved = (id: string) => {
    const list = groceryLists.find((l) => l.id === id);
    if (!list) return;
    setQuickItems(
      list.items.map((i) => ({
        ...newItem(i.name, i.ingredientId),
        id: i.id,
        quantity: String(i.quantity),
        unit: i.unit,
        unitPrice: i.unitPricePaise ? String(paiseToRupees(i.unitPricePaise)) : "",
      })),
    );
    setMode("quick");
    setSavedFlash(`Opened “${list.name}”.`);
  };

  return (
    <div className="pt-8 lg:pt-12">
      <header className="mb-6">
        <p className="kicker">Household money</p>
        <h1 className="mt-2 font-display text-display-xl font-semibold">Grocery calculator</h1>
        <p className="lede mt-2.5 max-w-xl">
          Price a shopping trip, a month for the family, or exactly what your meal plan needs.
          No account required. Nothing is guessed.
        </p>
        <hr className="hairline mt-6" />
      </header>

      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Calculation mode">
        {[
          { id: "quick" as const, label: "Quick bill", hint: "One shopping trip" },
          { id: "household" as const, label: "Family month", hint: "Consumption × days" },
          { id: "plan" as const, label: "Meal plan", hint: "From your recipes" },
        ].map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={mode === tab.id}
            onClick={() => {
              setMode(tab.id);
              setPurchaseKey(null);
              setConfirmed(false);
            }}
            className={`rounded-2xl px-4 py-2.5 text-left transition-colors ${
              mode === tab.id
                ? "bg-ink text-cream shadow-soft"
                : "border border-line bg-surface text-ink hover:border-line-strong"
            }`}
          >
            <span className="block text-[13.5px] font-bold">{tab.label}</span>
            <span className={`block text-[10.5px] font-medium ${mode === tab.id ? "text-cream/65" : "text-muted"}`}>
              {tab.hint}
            </span>
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,390px)] lg:items-start">
        <div className="min-w-0">
          {mode === "quick" && (
            <section aria-label="Quick grocery bill">
              <div className="mb-3 flex flex-wrap items-center gap-1.5">
                {QUICK_ADDS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setQuickItems((items) => [...items, newItem(name)])}
                    className="min-h-[44px] sm:min-h-[36px] rounded-full border border-line bg-surface px-3 text-[12px] font-semibold hover:border-line-strong"
                  >
                    + {name}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                {quickItems.map((item, index) => (
                  <div key={item.id} className="rounded-2xl border border-line bg-surface p-3 shadow-soft">
                    <div className="flex items-center gap-2">
                      <span className="menu-num w-6 shrink-0 text-[12px] text-muted">{index + 1}</span>
                      <input
                        value={item.name}
                        onChange={(e) => updateItem(item.id, { name: e.target.value })}
                        placeholder="Grocery item"
                        aria-label={`Item ${index + 1}`}
                        className="min-w-0 flex-1 bg-transparent text-[14px] font-semibold outline-none placeholder:text-muted/60"
                      />
                      <button
                        type="button"
                        onClick={() => setQuickItems((items) => items.filter((i) => i.id !== item.id))}
                        aria-label={`Remove ${item.name || "item"}`}
                        className="rounded-full p-1.5 text-muted hover:text-flame-deep"
                      >
                        <Trash2 size={15} aria-hidden />
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <Field label="Qty">
                        <input
                          inputMode="decimal"
                          value={item.quantity}
                          onChange={(e) => updateItem(item.id, { quantity: e.target.value })}
                          placeholder="1"
                          className="w-full bg-transparent text-[13px] tabular-nums outline-none"
                        />
                      </Field>
                      <Field label="Unit">
                        <select
                          value={item.unit}
                          onChange={(e) => updateItem(item.id, { unit: e.target.value as GroceryUnit })}
                          className="w-full bg-transparent text-[13px] outline-none"
                        >
                          {GROCERY_UNITS.map((u) => (
                            <option key={u} value={u}>{u}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="₹ / unit">
                        <input
                          inputMode="decimal"
                          value={item.unitPrice}
                          onChange={(e) => updateItem(item.id, { unitPrice: e.target.value })}
                          placeholder="—"
                          className="w-full bg-transparent text-[13px] tabular-nums outline-none"
                        />
                      </Field>
                      <Field label="Discount %">
                        <input
                          inputMode="decimal"
                          value={item.discount}
                          onChange={(e) => updateItem(item.id, { discount: e.target.value })}
                          placeholder="0"
                          className="w-full bg-transparent text-[13px] tabular-nums outline-none"
                        />
                      </Field>
                    </div>
                    <details className="mt-1.5">
                      <summary className="cursor-pointer text-[11px] font-semibold text-muted">
                        Pack pricing (optional)
                      </summary>
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        <Field label="Pack size">
                          <input
                            inputMode="decimal"
                            value={item.packSize}
                            onChange={(e) => updateItem(item.id, { packSize: e.target.value })}
                            placeholder="5"
                            className="w-full bg-transparent text-[13px] outline-none"
                          />
                        </Field>
                        <Field label="Pack ₹">
                          <input
                            inputMode="decimal"
                            value={item.packPrice}
                            onChange={(e) => updateItem(item.id, { packPrice: e.target.value })}
                            placeholder="300"
                            className="w-full bg-transparent text-[13px] outline-none"
                          />
                        </Field>
                      </div>
                    </details>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setQuickItems((items) => [...items, newItem()])}
                className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line-strong bg-cream/40 text-[13px] font-semibold text-muted hover:text-ink"
              >
                <Plus size={15} aria-hidden /> Add another item
              </button>
            </section>
          )}

          {mode === "household" && (
            <section aria-label="Family monthly groceries">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Field label="People">
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={people}
                    onChange={(e) => setPeople(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                    className="w-full bg-transparent text-[14px] font-semibold outline-none"
                  />
                </Field>
                <Field label="Days">
                  <input
                    type="number"
                    min={1}
                    max={62}
                    value={days}
                    onChange={(e) => setDays(Math.max(1, Math.min(62, Number(e.target.value) || 1)))}
                    className="w-full bg-transparent text-[14px] font-semibold outline-none"
                  />
                </Field>
                <Field label="Budget ₹">
                  <input
                    inputMode="decimal"
                    value={budget}
                    onChange={(e) => {
                      setBudgetText(e.target.value);
                      setBudget(Math.max(0, rupeesToPaise(Number(e.target.value) || 0)));
                    }}
                    className="w-full bg-transparent text-[14px] font-semibold outline-none"
                  />
                </Field>
                <Field label="Reserve days">
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={reserveDays}
                    onChange={(e) => setReserveDays(Math.max(0, Math.min(30, Number(e.target.value) || 0)))}
                    className="w-full bg-transparent text-[14px] font-semibold outline-none"
                  />
                </Field>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {[7, 15, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDays(d)}
                    className={`min-h-[44px] sm:min-h-[34px] rounded-full px-3 text-[12px] font-semibold ${
                      days === d ? "bg-ink text-cream" : "border border-line bg-surface text-ink"
                    }`}
                  >
                    {d} days
                  </button>
                ))}
              </div>

              <p className="mt-3 rounded-2xl border border-gold/20 bg-gold-soft px-3 py-2 text-[11.5px] leading-relaxed text-gold-text">
                Quantities below are editable starting estimates for one person per day — not
                universal requirements. Adjust them to how your household actually eats.
              </p>

              <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-surface">
                <div className="hidden grid-cols-[minmax(0,1fr)_88px_100px_88px] gap-2 border-b border-line bg-cream/60 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.1em] text-muted sm:grid">
                  <span>Item</span>
                  <span>Per person</span>
                  <span>₹ / unit</span>
                  <span className="text-right">Buy</span>
                </div>
                {HOUSEHOLD_STAPLES.map((staple) => {
                  const line = householdPlan.lines.find((l) => l.id === staple.id);
                  const price = prices[staple.id];
                  return (
                    <div
                      key={staple.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 border-b border-line/60 px-3 py-2.5 last:border-0 sm:grid-cols-[minmax(0,1fr)_88px_100px_88px] sm:items-center sm:gap-2 sm:py-2"
                    >
                      <label className="flex min-w-0 items-center gap-2 text-[13px] font-medium sm:order-1">
                        <input
                          type="checkbox"
                          checked={!!include[staple.id]}
                          onChange={(e) => setInclude((s) => ({ ...s, [staple.id]: e.target.checked }))}
                          className="h-4 w-4 shrink-0 accent-[var(--color-flame)]"
                        />
                        <span className="truncate">{staple.name}</span>
                      </label>
                      <span className="justify-self-end whitespace-nowrap text-right text-[12px] tabular-nums text-muted sm:order-4">
                        {line ? (
                          <>
                            <span className="sm:hidden">Buy </span>
                            <span className="font-semibold text-ink">
                              {line.purchase?.value ?? 0}{"\u00a0"}{line.purchase?.unit ?? ""}
                            </span>
                          </>
                        ) : (
                          "—"
                        )}
                      </span>
                      <div className="col-span-2 grid grid-cols-2 gap-2 sm:contents">
                        <label className="block sm:order-2">
                          <span className="mb-0.5 block text-[9px] font-bold uppercase tracking-[0.1em] text-muted sm:hidden">
                            Per person
                          </span>
                          <input
                            inputMode="decimal"
                            aria-label={`${staple.name} per person per day`}
                            value={perPerson[staple.id] ?? ""}
                            onChange={(e) => setPerPerson((s) => ({ ...s, [staple.id]: e.target.value }))}
                            className="w-full rounded-lg border border-line bg-cream/40 px-1.5 py-1 text-[13px] tabular-nums outline-none sm:text-[12px]"
                          />
                        </label>
                        <label className="block sm:order-3">
                          <span className="mb-0.5 block text-[9px] font-bold uppercase tracking-[0.1em] text-muted sm:hidden">
                            ₹ / {staple.unit}
                          </span>
                          <input
                            inputMode="decimal"
                            aria-label={`${staple.name} price per ${staple.unit}`}
                            placeholder="—"
                            value={price ? String(paiseToRupees(price.paise)) : ""}
                            onChange={(e) => {
                              const value = Number(e.target.value);
                              if (Number.isFinite(value) && value >= 0 && e.target.value.trim() !== "") {
                                setPrice(staple.id, rupeesToPaise(value), staple.unit);
                              }
                            }}
                            className="w-full rounded-lg border border-line bg-cream/40 px-1.5 py-1 text-[13px] tabular-nums outline-none sm:text-[12px]"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                “Buy” already subtracts what your pantry records. Leave a price blank and the line
                stays unpriced rather than invented.
              </p>
            </section>
          )}

          {mode === "plan" && (
            <section aria-label="Meal plan groceries">
              <div className="flex flex-wrap items-center gap-2">
                <Field label="Servings per meal">
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => setPlanServings((s) => Math.max(1, s - 1))} className="rounded-full border border-line p-1" aria-label="Fewer servings"><Minus size={13} /></button>
                    <span className="min-w-[20px] text-center text-[14px] font-bold">{planServings}</span>
                    <button type="button" onClick={() => setPlanServings((s) => Math.min(20, s + 1))} className="rounded-full border border-line p-1" aria-label="More servings"><Plus size={13} /></button>
                  </div>
                </Field>
                <button
                  type="button"
                  onClick={() => go("planner")}
                  className="ml-auto inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 text-[12.5px] font-semibold text-ink underline decoration-line-strong underline-offset-4"
                >
                  <Sparkles size={14} aria-hidden /> Build a plan
                </button>
              </div>

              <div className="mt-3 flex max-h-56 flex-wrap gap-1.5 overflow-y-auto rounded-2xl border border-line bg-surface p-2.5">
                {RECIPES.filter((r) => r.category !== "drink")
                  .slice(0, 40)
                  .map((r) => {
                    const selected = pickedRecipes.includes(r.id);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          setPickedRecipes((ids) =>
                            ids.includes(r.id) ? ids.filter((id) => id !== r.id) : [...ids, r.id],
                          )
                        }
                        className={`min-h-[44px] sm:min-h-[34px] rounded-full px-3 text-[11.5px] font-semibold ${
                          selected ? "bg-sage-soft text-sage" : "border border-line bg-cream/50 text-ink"
                        }`}
                      >
                        {r.name}
                      </button>
                    );
                  })}
              </div>

              <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface">
                {mealGroceries.lines.length === 0 && (
                  <p className="p-5 text-[13px] text-muted">Pick a few recipes to build the list.</p>
                )}
                {mealGroceries.lines.map((line) => (
                  <div key={line.id} className="grid grid-cols-[1fr_auto] items-center gap-2 border-b border-line/60 px-3 py-2 last:border-0">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold">{line.name}</p>
                      <p className="text-[11px] text-muted">
                        Need {line.required.value} {line.required.unit}
                        {line.stockUnknown ? " · stock unknown" : ` · have ${line.available.value} ${line.available.unit}`}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[12px] font-semibold tabular-nums">
                        {line.purchase?.value ?? 0} {line.purchase?.unit ?? ""}
                      </p>
                      <input
                        inputMode="decimal"
                        aria-label={`Price per ${line.required.unit} for ${line.name}`}
                        placeholder={prices[line.id] ? String(paiseToRupees(prices[line.id]!.paise)) : "₹ / unit"}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          if (Number.isFinite(value) && value >= 0 && e.target.value.trim() !== "") {
                            setPrice(line.id, rupeesToPaise(value), line.required.unit);
                          }
                        }}
                        className="mt-1 w-24 rounded-lg border border-line bg-cream/40 px-1.5 py-0.5 text-right text-[11px] outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Saved lists */}
          {groceryLists.length > 0 && (
            <section className="mt-8">
              <SectionTitle>Saved lists</SectionTitle>
              <ul className="grid gap-2 sm:grid-cols-2">
                {groceryLists.slice(0, 6).map((list) => (
                  <li key={list.id} className="rounded-2xl border border-line bg-surface p-3">
                    <p className="truncate text-[13px] font-semibold">{list.name}</p>
                    <p className="text-[11.5px] text-muted">
                      {list.items.length} items · {list.totalPaise === null ? "unpriced" : formatINR(list.totalPaise)} ·{" "}
                      {new Date(list.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => openSaved(list.id)} className="min-h-[44px] sm:min-h-[32px] rounded-full bg-ink px-3 text-[11.5px] font-semibold text-cream">
                        Open
                      </button>
                      <button type="button" onClick={() => duplicateGroceryList(list.id)} className="min-h-[44px] sm:min-h-[32px] rounded-full border border-line px-3 text-[11.5px] font-semibold">
                        Duplicate
                      </button>
                      <button type="button" onClick={() => deleteGroceryList(list.id)} aria-label={`Delete ${list.name}`} className="ml-auto rounded-full p-1.5 text-muted hover:text-flame-deep">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* ── Receipt ───────────────────────────────────────── */}
        <aside className="scroll-mt-24 lg:sticky lg:top-24">
          <button
            type="button"
            onClick={() => setReceiptOpen((v) => !v)}
            aria-expanded={receiptOpen}
            aria-controls="grocery-receipt"
            className="mb-3 flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border border-line bg-surface py-2 pl-4 pr-[4.5rem] text-left shadow-soft lg:hidden"
          >
            <span className="text-[12px] font-bold uppercase tracking-[0.12em] text-muted">
              Receipt
            </span>
            <span className="flex items-center gap-3">
              <span className="text-[16px] font-bold tabular-nums text-ink">
                {shownTotal === null ? "Unpriced" : formatINR(shownTotal)}
              </span>
              <span className="text-[12px] font-semibold text-flame-text">
                {receiptOpen ? "Hide" : "Show"}
              </span>
            </span>
          </button>
          <div
            id="grocery-receipt"
            className={`receipt-paper relative overflow-hidden rounded-2xl p-5 ${receiptOpen ? "block" : "hidden lg:block"}`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-dashed border-line-strong pb-3">
              <div>
                <p className="font-display text-[18px] font-semibold">RUCHI</p>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                  {mode === "quick" ? "Shopping ticket" : mode === "household" ? "Household month" : "Meal plan list"}
                </p>
              </div>
              <ShoppingBasket size={20} aria-hidden className="text-flame" />
            </div>

            <p className="mt-2 text-[10.5px] text-muted">
              {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })} ·{" "}
              {lineCount} lines
            </p>

            <ul className="mt-3 max-h-[42vh] space-y-2 overflow-y-auto pr-1 text-[12.5px]">
              {mode === "quick" &&
                bill.lines.map((l) => (
                  <li key={l.id} className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{l.name}</span>
                      <span className="block text-[10.5px] text-muted">
                        {l.quantity} {l.unit}
                        {l.packs !== null ? ` · ${l.packs} pack${l.packs === 1 ? "" : "s"}` : ""}
                        {l.discountPaise > 0 ? ` · −${formatINR(l.discountPaise)}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 whitespace-nowrap tabular-nums">
                      {l.netPaise === null ? "—" : formatINR(l.netPaise)}
                    </span>
                  </li>
                ))}

              {mode !== "quick" &&
                (mode === "household" ? householdPlan.lines : mealGroceries.lines).map((l) => (
                  <ReceiptLine key={l.id} line={l} />
                ))}
            </ul>

            <div className="mt-3 border-t border-dashed border-line-strong pt-3 text-[12.5px]">
              <div className="flex justify-between">
                <span className="text-muted">Total</span>
                <span className="font-display text-[20px] font-semibold tabular-nums">
                  {shownTotal === null ? "Unpriced" : formatINR(shownTotal)}
                </span>
              </div>
              <div className="mt-1 flex justify-between text-[11.5px] text-muted">
                <span>Remaining budget</span>
                <span className={`tabular-nums ${shownBudget.remainingPaise < 0 ? "font-bold text-flame-deep" : ""}`}>
                  {formatINR(shownBudget.remainingPaise)}
                </span>
              </div>
              {shownBudget.overspendPaise > 0 && (
                <p className="mt-1 rounded-lg bg-flame-soft px-2 py-1 text-[11px] font-semibold text-flame-deep">
                  Over budget by {formatINR(shownBudget.overspendPaise)}
                </p>
              )}
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-cream-deep" aria-hidden>
                <div
                  className={`h-full rounded-full ${shownBudget.remainingPaise < 0 ? "bg-flame" : "bg-sage"}`}
                  style={{ width: `${shownBudget.usedFraction * 100}%` }}
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={confirm}
                disabled={purchasePayload.length === 0 || confirmed}
                className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-flame-cta px-3 text-[13px] font-bold text-white shadow-cta disabled:opacity-45"
              >
                {confirmed ? <Check size={15} /> : <Wallet size={15} />}
                {confirmed ? "Purchases recorded" : "Confirm purchases"}
              </button>
              <IconAction onClick={saveList} icon={<ClipboardList size={14} />} label="Save" />
              <IconAction onClick={() => window.print()} icon={<Printer size={14} />} label="Print" />
              <IconAction onClick={copy} icon={<Copy size={14} />} label="Copy" />
              <IconAction onClick={share} icon={<Share2 size={14} />} label="Share" />
              <IconAction onClick={downloadCsv} icon={<Download size={14} />} label="CSV" />
              <IconAction
                onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(receiptText())}`, "_blank")}
                icon={<RefreshCw size={14} />}
                label="WhatsApp"
              />
            </div>

            {savedFlash && (
              <p role="status" className="mt-2 text-[11.5px] font-semibold text-sage">
                {savedFlash}
              </p>
            )}
            <p className="mt-3 text-[10px] leading-relaxed text-muted">
              Nutrition and cost are estimates. Prices are the ones you entered, never live market
              rates.
            </p>
          </div>

        </aside>
      </div>
    </div>
  );
}

function ReceiptLine({ line }: { line: GroceryLine }) {
  return (
    <li className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="block truncate font-medium">{line.name}</span>
        <span className="block text-[10.5px] text-muted">
          buy {line.purchase?.value ?? 0} {line.purchase?.unit ?? line.missing.unit}
          {line.stockUnknown ? " · check stock" : ""}
          {line.status === "covered" ? " · in stock" : ""}
        </span>
      </span>
      <span className="shrink-0 tabular-nums">
        {line.purchasePaise === null ? "—" : formatINR(line.purchasePaise)}
      </span>
    </li>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block rounded-xl border border-line bg-cream/45 px-2.5 py-1.5">
      <span className="block text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted">{label}</span>
      {children}
    </label>
  );
}

function IconAction({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-[44px] sm:min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-2 text-[11.5px] font-semibold hover:border-line-strong"
    >
      {icon}
      {label}
    </button>
  );
}
