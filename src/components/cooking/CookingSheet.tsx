"use client";

import { useRef, type ReactNode } from "react";
import { useBackClose } from "@/lib/nav/overlay";
import { useFocusTrap } from "@/lib/nav/focus-trap";

/**
 * Shared modal shell for the recipe prep sheets. One mounted shell can swap
 * body content (allergy confirmation → ingredient check) without closing and
 * reopening the overlay history entry.
 */
export function CookingSheet({
  id,
  labelledBy,
  onClose,
  width = "lg",
  children,
}: {
  id: string;
  labelledBy: string;
  onClose: () => void;
  width?: "lg" | "xl";
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useBackClose(true, id, onClose);
  useFocusTrap(true, dialogRef, { onEscape: onClose });

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end bg-black/50 sm:items-center sm:justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={`max-h-[88dvh] w-full overflow-y-auto rounded-t-3xl border-t border-line bg-cream p-5 pb-[max(env(safe-area-inset-bottom),20px)] text-ink shadow-lifted sm:rounded-3xl sm:border ${
          width === "xl" ? "sm:max-w-xl" : "sm:max-w-lg"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
