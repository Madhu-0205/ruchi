"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — "what about the pantry already on this device?"
// ─────────────────────────────────────────────────────────────
// Shown once, the first time an account signs in on a device that holds
// guest records. Nothing is uploaded until the user chooses:
//   • Import → the rows are merged into this account and uploaded once;
//   • Keep   → nothing is uploaded and the guest rows stay on the device.

import { useRef } from "react";
import { formatINR } from "@/lib/household/units";
import { useFocusTrap } from "@/lib/nav/focus-trap";
import type { GuestImportDecision, GuestLedgerSummary } from "@/lib/household/import";

function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export default function HouseholdImportPrompt({
  summary,
  accountLabel,
  onChoose,
}: {
  summary: GuestLedgerSummary;
  accountLabel: string;
  onChoose: (decision: GuestImportDecision) => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, dialogRef);

  const parts = [
    countLabel(summary.pantryCount, "pantry item", "pantry items"),
    countLabel(summary.purchaseCount, "purchase", "purchases"),
    summary.spentPaise > 0 ? `${formatINR(summary.spentPaise)} spent` : null,
    countLabel(summary.listCount, "grocery list", "grocery lists"),
    countLabel(summary.planCount, "planned meal", "planned meals"),
  ].filter((part): part is string => Boolean(part));

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-ink/45 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="household-import-title"
    >
      {/* The card is capped to the visible height and scrolls inside: a long
          account name can make it taller than a 390 × 844 screen. */}
      <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl bg-cream p-5 shadow-lifted">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-flame-text">
          This device
        </p>
        <h2
          id="household-import-title"
          className="mt-1.5 break-words font-display text-[22px] font-semibold leading-tight"
        >
          Move your kitchen into {accountLabel}?
        </h2>
        <p className="mt-2 break-words text-[13.5px] leading-relaxed text-muted">
          This device has {parts.join(", ")} saved without an account. You can
          import them into {accountLabel}, or keep them only on this device.
        </p>
        <p className="mt-2 text-[12px] leading-relaxed text-muted">
          Nothing is uploaded until you choose. If you keep them, they stay
          here and are not added to any account.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
          <button
            type="button"
            onClick={() => onChoose("import")}
            className="min-h-[46px] flex-1 break-words rounded-full bg-ink px-4 py-3 text-[13.5px] font-semibold text-cream transition-transform active:scale-[0.98]"
          >
            Import into {accountLabel}
          </button>
          <button
            type="button"
            onClick={() => onChoose("keep")}
            className="min-h-[46px] flex-1 rounded-full border border-line px-4 py-3 text-[13.5px] font-semibold text-ink transition-colors hover:bg-cream-deep"
          >
            Keep on this device
          </button>
        </div>
      </div>
    </div>
  );
}
