"use client";

import { useState } from "react";
import { ALLERGENS } from "@/lib/food/allergens";
import { CookingSheet } from "@/components/cooking/CookingSheet";

export interface AllergySavePayload {
  allergies: string[];
  allergyStatus: "confirmed_none" | "confirmed_selection";
}

export type AllergySaveResult = { ok: true } | { ok: false; reason: "storage" };

/**
 * Inline allergy preference confirmation body.
 *
 * Safety rules:
 *  - existing confirmed allergies are never overwritten automatically;
 *  - "no known allergies" is never preselected — it needs an explicit click;
 *  - a failed device save keeps the dialog open and the recipe unchanged;
 *  - closing returns to the same recipe with no navigation.
 */
export function AllergyReviewBody({
  recipeName,
  initialAllergies,
  onSave,
  onSaved,
  onClose,
}: {
  recipeName?: string;
  initialAllergies: readonly string[];
  onSave: (payload: AllergySavePayload) => AllergySaveResult;
  onSaved: (payload: AllergySavePayload) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<string[]>(() => [...initialAllergies]);
  const [noneChosen, setNoneChosen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const unknown = selected.filter((id) => !ALLERGENS.some((a) => a.id === id));
  const knownSelected = selected.filter((id) => ALLERGENS.some((a) => a.id === id));
  const canConfirm = noneChosen || knownSelected.length > 0;

  const toggle = (id: string) => {
    setError(null);
    setNoneChosen(false);
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id],
    );
  };

  const chooseNone = () => {
    setError(null);
    setSelected([]);
    setNoneChosen(true);
  };

  const confirm = () => {
    if (!canConfirm || saving) return;
    setSaving(true);
    setError(null);
    const payload: AllergySavePayload = {
      allergies: noneChosen ? [] : knownSelected,
      allergyStatus: noneChosen ? "confirmed_none" : "confirmed_selection",
    };
    const result = onSave(payload);
    setSaving(false);
    if (!result.ok) {
      setError(
        "We couldn't save your allergy preferences on this device. Check browser storage and try again. Cooking stays paused until this saves.",
      );
      return;
    }
    onSaved(payload);
  };

  return (
    <>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 id="allergy-review-title" className="font-display text-[22px] font-semibold">
            Confirm your allergy preferences
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">
            {recipeName
              ? `Before we start ${recipeName}, tell us if any of these apply to you.`
              : "Before we start cooking, tell us if any of these apply to you."}{" "}
            We ask once so we can keep dishes with your allergens out of your cooking plan.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close allergy preferences"
          className="rounded-full px-2 py-1 text-[20px] leading-none text-muted hover:text-ink"
        >
          ×
        </button>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Allergies">
        {ALLERGENS.map((allergen) => {
          const isSelected = selected.includes(allergen.id);
          return (
            <button
              key={allergen.id}
              type="button"
              onClick={() => toggle(allergen.id)}
              aria-pressed={isSelected && !noneChosen}
              className={`min-h-[44px] rounded-full px-4 text-[13.5px] font-semibold transition-colors ${
                isSelected && !noneChosen
                  ? "bg-ink text-cream"
                  : "border border-line bg-surface text-ink hover:border-line-strong"
              }`}
            >
              {allergen.label}
            </button>
          );
        })}
      </div>

      {unknown.length > 0 && (
        <div className="mt-3 rounded-2xl border border-gold/40 bg-gold-soft/70 p-3 text-[12px] text-gold">
          <p className="font-semibold">Unrecognised saved entries</p>
          <p className="mt-0.5">Remove entries we don&apos;t recognise before confirming.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {unknown.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => toggle(id)}
                aria-label={`Remove unrecognised allergy ${id}`}
                className="rounded-full bg-surface px-3 py-1.5 text-[11.5px] font-semibold text-ink"
              >
                {id} ×
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={chooseNone}
        aria-pressed={noneChosen}
        className={`mt-4 flex min-h-[48px] w-full items-center justify-between rounded-2xl border px-4 text-left text-[14px] font-semibold transition-colors ${
          noneChosen
            ? "border-sage bg-sage-soft text-sage"
            : "border-line bg-surface text-ink hover:border-line-strong"
        }`}
      >
        I have no known food allergies
        <span aria-hidden>{noneChosen ? "✓" : "○"}</span>
      </button>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-gold-soft px-3 py-2.5 text-[12.5px] font-medium leading-relaxed text-gold"
        >
          {error}
        </p>
      )}

      <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
        This is a filter, not a guarantee. Recipes can contain traces or cross-contact we
        don&apos;t know about. Always check labels and ingredients before cooking.
      </p>

      <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[48px] flex-1 rounded-2xl border border-line bg-surface px-4 text-[14px] font-semibold text-ink hover:border-line-strong"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={confirm}
          disabled={!canConfirm || saving}
          aria-disabled={!canConfirm || saving}
          className="min-h-[48px] flex-[1.3] rounded-2xl bg-flame-cta px-4 text-[15px] font-bold text-white shadow-cta disabled:cursor-not-allowed disabled:bg-flame-soft disabled:text-flame-text"
        >
          {saving ? "Saving…" : noneChosen ? "Confirm no allergies" : "Confirm and continue"}
        </button>
      </div>
      {!canConfirm && (
        <p className="mt-2 text-center text-[12px] text-muted">
          Select any allergies that apply, or choose “I have no known food allergies”.
        </p>
      )}
    </>
  );
}

/** Standalone sheet for the direct-cooking allergy gate. */
export function AllergyReviewSheet(props: {
  recipeName?: string;
  initialAllergies: readonly string[];
  onSave: (payload: AllergySavePayload) => AllergySaveResult;
  onSaved: (payload: AllergySavePayload) => void;
  onClose: () => void;
}) {
  return (
    <CookingSheet id="allergy-review" labelledBy="allergy-review-title" onClose={props.onClose}>
      <AllergyReviewBody {...props} />
    </CookingSheet>
  );
}
