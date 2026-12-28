"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — pantry
// ─────────────────────────────────────────────────────────────
// The kitchen as a real household inventory: quantity, unit, category,
// storage, price, expiry, minimum stock and notes — plus the fast path
// (add an ingredient with no quantity) that the product was built on.
//
// Legacy quick-add entries arrive as quantity-unknown records from the
// household store's migration. Nothing is ever invented to fill them.

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  Clock3,
  History,
  Minus,
  PackagePlus,
  Plus,
  Refrigerator,
  ScanLine,
  Search,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { Button, Card, EmptyState, Note, SectionTitle } from "@/components/ui";
import { useRuchi } from "@/lib/store";
import { useHousehold } from "@/lib/store/household";
import { useScreen } from "@/lib/store/screens";
import { useScreenMemory } from "@/lib/store/screen-memory";
import { INGREDIENTS } from "@/lib/data/ingredients";
import {
  PANTRY_CATEGORIES,
  STORAGE_LABELS,
  expiryCopy,
  expiryStatus,
  isLowStock,
  isOutOfStock,
  legacyPresenceSync,
  pantryCategoryFor,
  type PantryCategory,
  type StorageLocation,
} from "@/lib/household/pantry";
import { formatINR, GROCERY_UNITS, paiseToRupees, rupeesToPaise, type GroceryUnit } from "@/lib/household/units";

const CATEGORY_LABEL = new Map(PANTRY_CATEGORIES.map((c) => [c.id, c.label]));

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

export default function KitchenScreen() {
  const go = useScreen((s) => s.go);
  const legacyInventory = useRuchi((s) => s.inventory);
  const addLegacyItem = useRuchi((s) => s.addItem);
  const removeLegacyItem = useRuchi((s) => s.removeItem);

  const pantry = useHousehold((s) => s.pantry);
  const addPantryItem = useHousehold((s) => s.addPantryItem);
  const removePantryItem = useHousehold((s) => s.removePantryItem);
  const setPantryQuantity = useHousehold((s) => s.setPantryQuantity);
  const updatePantryItem = useHousehold((s) => s.updatePantryItem);
  const undoLastTransaction = useHousehold((s) => s.undoLastTransaction);
  const transactions = useHousehold((s) => s.transactions);
  const migrateKitchen = useHousehold((s) => s.migrateKitchen);

  const now = useNow();

  // Persisted for the session so Kitchen → scan/add → Back keeps the view.
  const query = useScreenMemory((s) => s.kitchen.query);
  const category = useScreenMemory((s) => s.kitchen.category) as "all" | PantryCategory;
  const patchKitchen = useScreenMemory((s) => s.patchKitchen);
  const setQuery = (q: string) => patchKitchen({ query: q });
  const setCategory = (c: "all" | PantryCategory) => patchKitchen({ category: c });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New-item draft
  const [pick, setPick] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState<GroceryUnit>("g");
  const [storage, setStorage] = useState<StorageLocation>("pantry");
  const [price, setPrice] = useState("");
  const [minStock, setMinStock] = useState("");
  const [expiry, setExpiry] = useState("");

  // Stable signature so the sync runs when pantry quantities or legacy items
  // change, not only when their counts change.
  const syncSig = useMemo(
    () =>
      pantry.map((p) => `${p.ingredientId}:${p.quantity}`).join(",") +
      "|" +
      legacyInventory.map((i) => i.ingredientId).join(","),
    [pantry, legacyInventory],
  );

  // Keep presence in sync both ways: every in-stock pantry line is visible to
  // the recommendation engine, and every legacy quick-add is a pantry line.
  // An out-of-stock line (quantity 0) is not presence.
  useEffect(() => {
    const { add, remove } = legacyPresenceSync(
      pantry,
      legacyInventory.map((i) => i.ingredientId),
    );
    for (const id of add) addLegacyItem(id);
    for (const id of remove) removeLegacyItem(id);
    const pantryIds = new Set(pantry.map((p) => p.ingredientId));
    const hasMissingLegacy = legacyInventory.some((i) => !pantryIds.has(i.ingredientId));
    if (hasMissingLegacy) {
      migrateKitchen(legacyInventory);
    }
    // Runs when pantry quantities or legacy items change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncSig]);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return INGREDIENTS.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.aliases.some((a) => a.toLowerCase().includes(q)),
    ).slice(0, 8);
  }, [query]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pantry.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (INGREDIENTS.find((i) => i.id === item.ingredientId)?.aliases ?? []).some((a) =>
          a.toLowerCase().includes(q),
        )
      );
    });
  }, [pantry, category, query]);

  const lowStock = pantry.filter(isLowStock);
  const expiring = pantry.filter((p) =>
    ["soon", "today", "expired"].includes(expiryStatus(p.expiryDate, now)),
  );
  const outOfStock = pantry.filter(isOutOfStock);
  const unknown = pantry.filter((p) => p.quantity === null);

  const add = (ingredientId: string, name: string) => {
    const qty = Number(quantity);
    addPantryItem({
      ingredientId,
      name,
      quantity: quantity.trim() === "" ? null : Number.isFinite(qty) ? qty : null,
      unit,
      category: pantryCategoryFor(ingredientId),
      storage,
      ...(expiry ? { expiryDate: new Date(`${expiry}T12:00:00`).getTime() } : {}),
      ...(price.trim() !== "" ? { pricePaise: rupeesToPaise(Number(price) || 0) } : {}),
      ...(minStock.trim() !== "" ? { minStock: Number(minStock) || 0 } : {}),
    });
    addLegacyItem(ingredientId);
    setPick("");
    setQuery("");
    setQuantity("");
    setPrice("");
    setMinStock("");
    setExpiry("");
    setAdding(false);
    setError(null);
  };

  const quickAdd = (ingredientId: string, name: string) => {
    addPantryItem({ ingredientId, name, quantity: null, unit: "g", category: pantryCategoryFor(ingredientId) });
    addLegacyItem(ingredientId);
    setQuery("");
  };

  const remove = (id: string, ingredientId: string) => {
    removePantryItem(id);
    removeLegacyItem(ingredientId);
  };

  const selectedCandidate = useMemo(
    () => INGREDIENTS.find((i) => i.id === pick),
    [pick],
  );

  return (
    <div className="pt-8 lg:pt-12">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="kicker">The pantry</p>
          <h1 className="mt-2 font-display text-display-xl font-semibold">Kitchen</h1>
          <p className="lede mt-2.5 max-w-lg">
            What you actually have, with quantities when you know them. RUCHI only promises a dish
            when the stock is really there.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => go("scan")}>
            <ScanLine size={15} aria-hidden /> Scan
          </Button>
          <Button variant="flame" onClick={() => setAdding((v) => !v)}>
            <PackagePlus size={15} aria-hidden /> Add item
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Items" value={String(pantry.length)} />
        <Stat label="Low stock" value={String(lowStock.length)} tone={lowStock.length > 0 ? "gold" : "ink"} />
        <Stat label="Expiring" value={String(expiring.length)} tone={expiring.length > 0 ? "flame" : "ink"} />
        <Stat label="Quantity unknown" value={String(unknown.length)} tone="muted" />
      </div>

      {(lowStock.length > 0 || expiring.length > 0 || outOfStock.length > 0) && (
        <div className="mt-3 space-y-2">
          {outOfStock.length > 0 && (
            <Note tone="flame">
              <AlertTriangle size={14} className="mr-1 inline" aria-hidden />
              Out of stock: {outOfStock.map((i) => i.name).join(", ")}. Shopping list?{" "}
              <button type="button" onClick={() => go("grocery")} className="underline underline-offset-2">
                Open calculator
              </button>
            </Note>
          )}
          {lowStock.length > 0 && (
            <Note tone="gold">
              Running low: {lowStock.slice(0, 5).map((i) => i.name).join(", ")}
              {lowStock.length > 5 ? ` +${lowStock.length - 5}` : ""}.
            </Note>
          )}
          {expiring.length > 0 && (
            <Note tone="sage">
              <Clock3 size={14} className="mr-1 inline" aria-hidden />
              Use first: {expiring.slice(0, 4).map((i) => i.name).join(", ")}.
            </Note>
          )}
        </div>
      )}

      {/* Add form */}
      {adding && (
        <Card className="mt-4 p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-bold">Add to the pantry</p>
              <p className="text-[11.5px] text-muted">Quantity is optional. Presence alone still unlocks recipes.</p>
            </div>
            <button type="button" onClick={() => setAdding(false)} aria-label="Close add form" className="text-muted">
              <X size={16} />
            </button>
          </div>

          <div className="relative mt-3">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
            <input
              value={pick || query}
              onChange={(e) => {
                setPick("");
                setQuery(e.target.value);
              }}
              placeholder="Search — English, తెలుగు, हिंदी"
              aria-label="Search ingredients to add"
              className="w-full rounded-xl border border-line bg-cream/40 py-2.5 pl-9 pr-3 text-[13px] outline-none focus:border-ink/35"
            />
          </div>
          {query.trim() && !pick && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {candidates.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setPick(c.id);
                    setQuery(c.name);
                  }}
                  className="rounded-full border border-line bg-surface px-3 py-1.5 text-[12px] font-semibold hover:border-line-strong"
                >
                  {c.name}
                </button>
              ))}
              {candidates.length === 0 && (
                <p className="text-[12px] text-muted">
                  Not in the catalog. Scan it or add a packaged item from the grocery list instead.
                </p>
              )}
            </div>
          )}

          {selectedCandidate && (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Field label="Quantity">
                <input
                  inputMode="decimal"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="optional"
                  className="w-full bg-transparent text-[13px] outline-none"
                />
              </Field>
              <Field label="Unit">
                <select value={unit} onChange={(e) => setUnit(e.target.value as GroceryUnit)} className="w-full bg-transparent text-[13px] outline-none">
                  {GROCERY_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </Field>
              <Field label="Storage">
                <select value={storage} onChange={(e) => setStorage(e.target.value as StorageLocation)} className="w-full bg-transparent text-[13px] outline-none">
                  {Object.entries(STORAGE_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </Field>
              <Field label="Min stock">
                <input inputMode="decimal" value={minStock} onChange={(e) => setMinStock(e.target.value)} placeholder="—" className="w-full bg-transparent text-[13px] outline-none" />
              </Field>
              <Field label="Price ₹ (optional)">
                <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="—" className="w-full bg-transparent text-[13px] outline-none" />
              </Field>
              <Field label="Expiry (optional)">
                <input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className="w-full bg-transparent text-[12px] outline-none" />
              </Field>
              <div className="col-span-2 flex items-end">
                <Button variant="flame" className="w-full" onClick={() => add(selectedCandidate.id, selectedCandidate.name)}>
                  Add {selectedCandidate.name}
                </Button>
              </div>
            </div>
          )}
          {error && <p role="alert" className="mt-2 text-[12px] text-flame-deep">{error}</p>}
        </Card>
      )}

      {/* Search + filters */}
      <div className="mt-5 flex flex-col gap-2">
        <div className="relative w-full sm:max-w-md">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search the pantry"
            aria-label="Search the pantry"
            className="w-full rounded-2xl border border-line bg-surface py-3 pl-9 pr-3 text-[13.5px] shadow-soft outline-none focus:border-ink/35"
          />
        </div>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible">
          <button
            type="button"
            onClick={() => setCategory("all")}
            className={`min-h-[44px] sm:min-h-[36px] shrink-0 rounded-full px-3 text-[11.5px] font-semibold ${
              category === "all" ? "bg-ink text-cream" : "border border-line bg-surface text-ink"
            }`}
          >
            All
          </button>
          {PANTRY_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`min-h-[44px] sm:min-h-[36px] shrink-0 rounded-full px-3 text-[11.5px] font-semibold ${
                category === c.id ? "bg-ink text-cream" : "border border-line bg-surface text-ink"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {query.trim() && !adding && candidates.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {candidates.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => quickAdd(c.id, c.name)}
              className="rounded-full border border-line bg-surface px-3 py-1.5 text-[12px] font-semibold hover:border-line-strong"
            >
              + {c.name}
            </button>
          ))}
        </div>
      )}

      {/* Items */}
      {pantry.length === 0 ? (
        <div className="mt-5">
          <EmptyState
            icon={<Refrigerator size={20} />}
            title="Your kitchen is empty."
            body="Add what you actually have — eggs, rice, that sad onion in the corner. Quantity is optional; you can fill it in later."
            action={<Button onClick={() => setAdding(true)}>Add the first ingredient</Button>}
          />
        </div>
      ) : filtered.length === 0 ? (
        <p className="mt-6 text-[13px] text-muted">Nothing matches this search.</p>
      ) : (
        <div className="mt-4 space-y-2">
          {filtered.map((item) => {
            const low = isLowStock(item);
            const out = isOutOfStock(item);
            const exp = expiryStatus(item.expiryDate, now);
            const ingredient = INGREDIENTS.find((i) => i.id === item.ingredientId);
            return (
              <div key={item.id} className="rounded-2xl border border-line bg-surface p-3 shadow-soft sm:p-4">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cream-deep text-[18px]" aria-hidden>
                    {ingredient?.category === "vegetable" ? "🥬" : ingredient?.category === "dairy" ? "🥛" : ingredient?.category === "protein" ? "🥚" : "🫙"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <p className="text-[14px] font-semibold">{item.name}</p>
                      <span className="text-[10.5px] uppercase tracking-[0.08em] text-muted">
                        {CATEGORY_LABEL.get(item.category) ?? item.category} · {STORAGE_LABELS[item.storage]}
                      </span>
                      {out && <span className="rounded-full bg-flame-soft px-2 py-0.5 text-[10px] font-bold text-flame-deep">Out</span>}
                      {low && !out && <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-bold text-gold-text">Low</span>}
                      {exp !== "none" && exp !== "ok" && (
                        <span className="rounded-full bg-flame-soft px-2 py-0.5 text-[10px] font-bold text-flame-deep">
                          {expiryCopy(exp, item.expiryDate, now)}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
                      <span className="font-semibold text-ink">
                        {item.quantity === null ? "Quantity not recorded" : `${item.quantity} ${item.unit}`}
                      </span>
                      {item.minStock !== undefined && <span>min {item.minStock} {item.unit}</span>}
                      {item.pricePaise !== undefined && <span>{formatINR(item.pricePaise)}</span>}
                      {item.purchaseDate && (
                        <span>bought {new Date(item.purchaseDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                      )}
                    </div>
                    {item.notes && <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{item.notes}</p>}

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditing(editing === item.id ? null : item.id)}
                        className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1 rounded-full border border-line px-2.5 text-[11.5px] font-semibold"
                      >
                        Edit
                        <ChevronDown size={11} className={editing === item.id ? "rotate-180" : ""} aria-hidden />
                      </button>
                      {item.quantity !== null && item.quantity > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPantryQuantity(item.id, Math.max(0, Math.round((item.quantity! - 1) * 1000) / 1000))
                          }
                          aria-label={`Reduce ${item.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line"
                        >
                          <Minus size={13} />
                        </button>
                      )}
                      {item.quantity !== null && (
                        <button
                          type="button"
                          onClick={() =>
                            setPantryQuantity(item.id, Math.round((item.quantity! + 1) * 1000) / 1000)
                          }
                          aria-label={`Increase ${item.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line"
                        >
                          <Plus size={13} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => remove(item.id, item.ingredientId)}
                        aria-label={`Delete ${item.name}`}
                        className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-flame-deep"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    {editing === item.id && (
                      <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-cream/50 p-2 sm:grid-cols-3">
                        <Field label="Quantity">
                          <input
                            inputMode="decimal"
                            defaultValue={item.quantity ?? ""}
                            onBlur={(e) =>
                              setPantryQuantity(
                                item.id,
                                e.target.value.trim() === "" ? null : Number(e.target.value) || 0,
                              )
                            }
                            className="w-full bg-transparent text-[12.5px] outline-none"
                          />
                        </Field>
                        <Field label="Unit">
                          <select
                            value={item.unit}
                            onChange={(e) => updatePantryItem(item.id, { unit: e.target.value as GroceryUnit })}
                            className="w-full bg-transparent text-[12.5px] outline-none"
                          >
                            {GROCERY_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                          </select>
                        </Field>
                        <Field label="Min stock">
                          <input
                            inputMode="decimal"
                            defaultValue={item.minStock ?? ""}
                            onBlur={(e) =>
                              updatePantryItem(item.id, {
                                minStock: e.target.value.trim() === "" ? undefined : Number(e.target.value) || 0,
                              })
                            }
                            className="w-full bg-transparent text-[12.5px] outline-none"
                          />
                        </Field>
                        <Field label="Expiry">
                          <input
                            type="date"
                            defaultValue={
                              item.expiryDate ? new Date(item.expiryDate).toISOString().slice(0, 10) : ""
                            }
                            onChange={(e) =>
                              updatePantryItem(item.id, {
                                expiryDate: e.target.value
                                  ? new Date(`${e.target.value}T12:00:00`).getTime()
                                  : undefined,
                              })
                            }
                            className="w-full bg-transparent text-[12px] outline-none"
                          />
                        </Field>
                        <Field label="Price ₹">
                          <input
                            inputMode="decimal"
                            defaultValue={item.pricePaise !== undefined ? paiseToRupees(item.pricePaise) : ""}
                            onBlur={(e) =>
                              updatePantryItem(item.id, {
                                pricePaise:
                                  e.target.value.trim() === "" ? undefined : rupeesToPaise(Number(e.target.value) || 0),
                              })
                            }
                            className="w-full bg-transparent text-[12.5px] outline-none"
                          />
                        </Field>
                        <Field label="Notes">
                          <input
                            defaultValue={item.notes ?? ""}
                            onBlur={(e) => updatePantryItem(item.id, { notes: e.target.value || undefined })}
                            className="w-full bg-transparent text-[12.5px] outline-none"
                          />
                        </Field>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* History */}
      <section className="mt-8">
        <SectionTitle
          right={
            <div className="flex gap-2">
              <button type="button" onClick={undoLastTransaction} className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-muted hover:text-ink">
                <Undo2 size={12} aria-hidden /> Undo
              </button>
              <button type="button" onClick={() => setShowHistory((v) => !v)} className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-muted hover:text-ink">
                <History size={12} aria-hidden /> {showHistory ? "Hide" : "History"}
              </button>
            </div>
          }
        >
          Inventory activity
        </SectionTitle>
        {showHistory ? (
          transactions.length === 0 ? (
            <p className="text-[12.5px] text-muted">No changes recorded yet.</p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
              {transactions.slice(0, 25).map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-2 text-[12px]">
                  <span className="min-w-0">
                    <span className="font-semibold capitalize">{t.kind}</span>
                    <span className="ml-2 text-muted">{t.ingredientId}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-muted">
                    {t.delta === null ? "—" : `${t.delta > 0 ? "+" : ""}${t.delta}`} ·{" "}
                    {new Date(t.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                  </span>
                </li>
              ))}
            </ul>
          )
        ) : (
          <p className="text-[12px] text-muted">
            {transactions.length} changes recorded. Cooking deductions, purchases and manual edits
            are all logged and deduplicated by event.
          </p>
        )}
      </section>

      <div className="mt-8 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => go("grocery")}>
          Grocery calculator
        </Button>
        <Button variant="ghost" onClick={() => go("home")}>
          Back to Home
        </Button>
      </div>
    </div>
  );
}

function Stat({ label, value, tone = "ink" }: { label: string; value: string; tone?: "ink" | "gold" | "flame" | "muted" }) {
  const color = tone === "gold" ? "text-gold-text" : tone === "flame" ? "text-flame-deep" : tone === "muted" ? "text-muted" : "text-ink";
  return (
    <div className="rounded-2xl border border-line bg-surface px-3 py-2.5">
      <p className={`font-display text-[20px] font-semibold tabular-nums ${color}`}>{value}</p>
      <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block rounded-xl border border-line bg-surface px-2.5 py-1.5">
      <span className="block text-[9px] font-bold uppercase tracking-[0.12em] text-muted">{label}</span>
      {children}
    </label>
  );
}
