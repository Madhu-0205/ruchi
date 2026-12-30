"use client";

import { Card } from "@/components/ui";
import type { ReadinessItem, RecipeReadiness } from "@/lib/cooking/readiness";

export interface ReadinessActions {
  onHave: (ingredientId: string) => void;
  onMarkMissing: (ingredientId: string) => void;
  onSelectReplacement: (missingId: string, useId: string) => void;
  onClearReplacement: (missingId: string) => void;
  /** Add the quantified shortfall for one ingredient to the grocery list. */
  onAddShortfall?: (ingredientId: string) => void;
}

function formatQty(q: { value: number; unit: string }): string {
  const value = Math.round(q.value * 100) / 100;
  return `${value} ${q.unit}`;
}

function statusLine(item: ReadinessItem): string {
  const q = item.quantity;
  if (item.status === "available") {
    if (q) {
      if (q.available && q.status === "sufficient") {
        return `Available: ${formatQty(q.available)}. Required: ${formatQty(q.required)}.`;
      }
      return "Confirmed you have enough.";
    }
    return "In your Kitchen. Quantity is not tracked — check you have enough.";
  }
  if (q) {
    if (q.status === "insufficient" && q.shortBy) {
      return `Available: ${q.available ? formatQty(q.available) : "0"}. Required: ${formatQty(q.required)}. Short by: ${formatQty(q.shortBy)}.`;
    }
    if (q.status === "expired") {
      return "Expired stock in your Kitchen is excluded. Required: " + formatQty(q.required) + ".";
    }
    if (q.status === "zero") {
      return `Out of stock in your Kitchen. Required: ${formatQty(q.required)}.`;
    }
    if (q.needsConfirmation) {
      return `Required: ${formatQty(q.required)}. Quantity is not recorded — confirm you have enough.`;
    }
  }
  if (item.status === "unknown") {
    return "Not recorded in your Kitchen — you may still have it.";
  }
  if (item.status === "missing") {
    return "You marked this as missing.";
  }
  return "";
}

export function IngredientReadinessSummary({ readiness }: { readiness: RecipeReadiness }) {
  const percent =
    readiness.totalRequired === 0
      ? 100
      : Math.round((readiness.readyCount / readiness.totalRequired) * 100);
  return (
    <div
      className="rounded-3xl border border-line bg-surface p-4 shadow-soft sm:p-5"
      data-testid="readiness-summary"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-flame-text">
            Kitchen check
          </p>
          <p className="mt-1 font-display text-[21px] font-semibold leading-snug">
            {readiness.headline}
          </p>
          <p className="mt-1 text-[13.5px] leading-relaxed text-muted">
            {readiness.summaryLine}
          </p>
        </div>
        {readiness.totalRequired > 0 && (
          <span
            className="shrink-0 rounded-full bg-sage-soft px-3 py-1.5 text-[13px] font-bold text-sage"
            aria-label={`${readiness.readyCount} of ${readiness.totalRequired} ingredients available`}
          >
            {readiness.readyCount}/{readiness.totalRequired}
          </span>
        )}
      </div>
      {readiness.totalRequired > 0 && (
        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-cream"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={readiness.totalRequired}
          aria-valuenow={readiness.readyCount}
          aria-label="Ingredient readiness"
        >
          <div
            className="h-full rounded-full bg-sage transition-[width] duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      )}
    </div>
  );
}

export function IngredientReadinessGroups({
  readiness,
  actions,
}: {
  readiness: RecipeReadiness;
  actions: ReadinessActions;
}) {
  const hasAvailable = readiness.availableItems.length > 0;
  const hasCheck = readiness.toCheckItems.length > 0 || readiness.replacedItems.length > 0;

  return (
    <div className="space-y-3">
      {hasAvailable && (
        <Card className="p-4 sm:p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-sage">
            Available in your Kitchen
          </p>
          <ul className="mt-2.5 space-y-2">
            {readiness.availableItems.map((item) => (
              <li
                key={item.ingredientId}
                className="flex items-start justify-between gap-3 text-[14px]"
              >
                <span className="flex min-w-0 items-center gap-2 font-semibold">
                  <span aria-hidden className="text-sage">
                    ✓
                  </span>
                  <span className="truncate">{item.name}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-bold text-flame-deep">{item.qtyText}</span>
                  <span className="block text-[11px] text-muted">
                    {item.quantity?.available
                      ? `Available: ${formatQty(item.quantity.available)}`
                      : item.quantity
                        ? "Confirmed"
                        : "quantity not tracked"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {hasCheck && (
        <Card className="border-dashed p-4 sm:p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-flame-deep">
            Ingredients to check or obtain
          </p>
          {readiness.unknownCount > 0 && (
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              Let&apos;s check what you have. Your Kitchen list only records what you added —
              an empty list does not mean your kitchen is empty.
            </p>
          )}
          <ul className="mt-2.5 space-y-3">
            {readiness.replacedItems.map((item) => (
              <li key={item.ingredientId} className="rounded-xl bg-cream/70 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold">
                      Using <span className="text-sage">{item.replacement?.name}</span> instead of{" "}
                      {item.name}
                    </p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                      {item.replacement?.qtyText
                        ? `${item.replacement.qtyText}. `
                        : ""}
                      {item.replacement?.message}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      Original amount: {item.qtyText}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => actions.onClearReplacement(item.ingredientId)}
                    className="shrink-0 rounded-full border border-line bg-surface px-3 py-1.5 text-[11.5px] font-semibold text-ink hover:border-line-strong"
                  >
                    Use original
                  </button>
                </div>
              </li>
            ))}
            {readiness.toCheckItems.map((item) => (
              <li key={item.ingredientId} className="rounded-xl bg-cream/50 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold">
                      {item.name}
                      <span className="ml-1.5 whitespace-nowrap font-medium text-muted">
                        {item.qtyText}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
                      {statusLine(item)}
                    </p>
                    {item.replacementRejectedReason && (
                      <p className="mt-0.5 text-[11.5px] font-medium text-flame-deep">
                        {item.replacementRejectedReason}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => actions.onHave(item.ingredientId)}
                      className="rounded-full bg-ink px-3 py-1.5 text-[11.5px] font-semibold text-cream hover:bg-ink-soft"
                    >
                      {item.quantity ? "I have enough" : "I have this"}
                    </button>
                    {item.status === "unknown" && (
                      <button
                        type="button"
                        onClick={() => actions.onMarkMissing(item.ingredientId)}
                        className="rounded-full bg-ink/[0.055] px-3 py-1.5 text-[11.5px] font-semibold text-ink hover:bg-ink/10"
                      >
                        I don&apos;t have it
                      </button>
                    )}
                    {actions.onAddShortfall &&
                      item.quantity &&
                      (item.quantity.shortBy || item.quantity.status === "not_tracked") && (
                        <button
                          type="button"
                          onClick={() => actions.onAddShortfall?.(item.ingredientId)}
                          className="rounded-full border border-line bg-surface px-3 py-1.5 text-[11.5px] font-semibold text-ink hover:border-line-strong"
                        >
                          Add {formatQty(item.quantity.shortBy ?? item.quantity.required)} to groceries
                        </button>
                      )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {readiness.toCheckItems.length > 0 && (
        <Card className="p-4 sm:p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-soft">
            Suitable alternatives
          </p>
          <ul className="mt-2.5 space-y-3">
            {readiness.toCheckItems.map((item) => (
              <li key={item.ingredientId}>
                <p className="text-[13px] font-semibold">
                  {item.name}
                  <span className="ml-1.5 font-medium text-muted">
                    {item.status === "unknown" ? "Not in your Kitchen list" : "Missing"}
                  </span>
                </p>
                {item.replacements.length > 0 ? (
                  <div className="mt-1.5 space-y-2">
                    {item.replacements.map((option) => (
                      <div
                        key={`${option.missingId}:${option.useId}`}
                        className="rounded-xl border border-line bg-cream/40 p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-semibold">
                              {option.name}
                              <span className="ml-2 text-[11px] font-medium text-sage">
                                {option.availabilityLabel}
                              </span>
                            </p>
                            {option.qtyText && (
                              <p className="mt-0.5 text-[12px] font-semibold text-ink">
                                {option.qtyText}
                              </p>
                            )}
                            <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
                              {option.message}
                            </p>
                            {option.reason && (
                              <p className="mt-0.5 text-[11.5px] font-medium text-flame-deep">
                                {option.reason}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => actions.onSelectReplacement(item.ingredientId, option.useId)}
                            disabled={!option.usable}
                            aria-disabled={!option.usable}
                            aria-label={`Use ${option.name} instead of ${item.name}`}
                            className="shrink-0 rounded-full bg-sage px-3 py-1.5 text-[11.5px] font-semibold text-cream hover:bg-sage/90 disabled:cursor-not-allowed disabled:bg-cream-deep disabled:text-muted"
                          >
                            Use {option.name.toLowerCase()}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-1 text-[12px] leading-relaxed text-muted">
                    <p>No suitable replacement found.</p>
                    {item.blockedReplacements.map((blocked) => (
                      <p key={blocked.useId} className="mt-0.5">
                        {blocked.name}: {blocked.reason}
                      </p>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {readiness.unknownCount > 0 && (
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
              Alternatives come only from this recipe&apos;s verified swaps. RUCHI never guesses
              with your dinner.
            </p>
          )}
        </Card>
      )}
    </div>
  );
}

export function IngredientReadinessPanel({
  readiness,
  actions,
}: {
  readiness: RecipeReadiness;
  actions: ReadinessActions;
}) {
  return (
    <section id="ingredients" aria-label="Kitchen check" className="scroll-mt-24 space-y-3">
      <IngredientReadinessSummary readiness={readiness} />
      <IngredientReadinessGroups readiness={readiness} actions={actions} />
    </section>
  );
}

/** Body of the ingredient check sheet, rendered inside CookingSheet. */
export function IngredientCheckBody({
  readiness,
  actions,
  onClose,
  onStart,
}: {
  readiness: RecipeReadiness;
  actions: ReadinessActions;
  onClose: () => void;
  onStart: () => void;
}) {
  const blocked = !readiness.readyForCooking;

  return (
    <>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 id="ingredient-check-title" className="font-display text-[22px] font-semibold">
            Check your ingredients
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">
            Confirm what you have or choose a suitable replacement. Nothing is marked as
            missing unless you say so.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close ingredient check"
          className="rounded-full px-2 py-1 text-[20px] leading-none text-muted hover:text-ink"
        >
          ×
        </button>
      </div>
      <IngredientReadinessSummary readiness={readiness} />
      <div className="mt-3">
        <IngredientReadinessGroups readiness={readiness} actions={actions} />
      </div>
      <div
        className="sticky bottom-0 mt-4 border-t border-line bg-cream pt-3"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {blocked && (
          <p role="status" className="mb-2 text-[12px] leading-relaxed text-muted">
            Confirm or replace every required ingredient to start cooking.
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] flex-1 rounded-2xl border border-line bg-surface px-4 text-[14px] font-semibold text-ink hover:border-line-strong"
          >
            Back to recipe
          </button>
          <button
            type="button"
            onClick={onStart}
            disabled={blocked}
            aria-disabled={blocked}
            aria-describedby={blocked ? "ingredient-check-blocked" : undefined}
            className="min-h-[48px] flex-[1.4] rounded-2xl bg-flame-cta px-4 text-[15px] font-bold text-white shadow-cta disabled:cursor-not-allowed disabled:bg-flame-soft disabled:text-flame-text"
          >
            Start cooking
          </button>
        </div>
        {blocked && <span id="ingredient-check-blocked" className="sr-only">Confirm or replace every required ingredient to start cooking.</span>}
      </div>
    </>
  );
}
