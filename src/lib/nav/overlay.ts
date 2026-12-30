"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — overlay Back dismissal
// ─────────────────────────────────────────────────────────────
// An open sheet or dialog pushes one history entry. A Back action (browser
// or Android system Back) pops that entry and closes only the overlay,
// instead of leaving the screen underneath. Closing the overlay from its
// own button removes the entry it pushed.

import { useEffect, useRef } from "react";
import { useScreen } from "@/lib/store/screens";

// Pending history-entry removals, keyed by overlay id. A React StrictMode
// remount runs the effect cleanup and the next setup in the same tick. The
// cleanup must not pop the browser entry straight away: that popstate would
// land after the remount and close the sheet the user just opened. The
// remount cancels the pending removal instead.
const pendingClose = new Map<string, ReturnType<typeof setTimeout>>();

export function useBackClose(active: boolean, id: string, close: () => void): void {
  const closeRef = useRef(close);

  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!active) return;
    const pending = pendingClose.get(id);
    if (pending !== undefined) {
      clearTimeout(pending);
      pendingClose.delete(id);
    }
    // A StrictMode remount leaves the overlay entry in place; do not push a
    // second entry for the same open sheet.
    if (useScreen.getState().overlayId !== id) {
      useScreen.getState().pushOverlay(id);
    }
    const unsubscribe = useScreen.subscribe((state, prev) => {
      if (prev.overlayId === id && state.overlayId !== id) {
        closeRef.current();
      }
    });
    return () => {
      unsubscribe();
      // Closed from the UI: remove the overlay entry we pushed. Deferred by
      // one task so a StrictMode remount can cancel it first.
      const timer = setTimeout(() => {
        pendingClose.delete(id);
        if (useScreen.getState().overlayId === id) {
          useScreen.getState().closeOverlay(id);
        }
      }, 0);
      pendingClose.set(id, timer);
    };
  }, [active, id]);
}
