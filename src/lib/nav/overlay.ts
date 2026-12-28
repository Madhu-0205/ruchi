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

export function useBackClose(active: boolean, id: string, close: () => void): void {
  const closeRef = useRef(close);

  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!active) return;
    useScreen.getState().pushOverlay(id);
    const unsubscribe = useScreen.subscribe((state, prev) => {
      if (prev.overlayId === id && state.overlayId !== id) {
        closeRef.current();
      }
    });
    return () => {
      unsubscribe();
      // Closed from the UI: remove the overlay entry we pushed.
      if (useScreen.getState().overlayId === id) {
        useScreen.getState().closeOverlay(id);
      }
    };
  }, [active, id]);
}
