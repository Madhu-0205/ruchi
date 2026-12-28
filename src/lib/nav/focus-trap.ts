"use client";

// ─────────────────────────────────────────────────────────────
// RUCHI — modal focus handling
// ─────────────────────────────────────────────────────────────
// A modal dialog must keep keyboard focus inside itself, close on Escape
// when dismissal is allowed, and return focus to the control that opened it.

import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "iframe",
  "[contenteditable='true']",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function focusableItems(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    if (el.getAttribute("aria-hidden") === "true") return false;
    const style = window.getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none") return false;
    return el.getClientRects().length > 0;
  });
}

function focusElement(el: HTMLElement): void {
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
}

type ControlIdentity = {
  tag: string;
  id: string;
  ariaLabel: string | null;
  type: string | null;
  text: string;
};

function identifyControl(el: HTMLElement): ControlIdentity {
  return {
    tag: el.tagName.toLowerCase(),
    id: el.id,
    ariaLabel: el.getAttribute("aria-label"),
    type: el.getAttribute("type"),
    text: (el.innerText || "").trim().slice(0, 80),
  };
}

function findEquivalentControl(identity: ControlIdentity): HTMLElement | null {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(identity.tag));
  return (
    candidates.find((el) => {
      if (el.closest('[role="dialog"]')) return false;
      if (el.getClientRects().length === 0) return false;
      return (
        el.id === identity.id &&
        el.getAttribute("aria-label") === identity.ariaLabel &&
        el.getAttribute("type") === identity.type &&
        (el.innerText || "").trim().slice(0, 80) === identity.text
      );
    }) ?? null
  );
}

export type FocusTrapOptions = {
  /** Element to focus on open. Defaults to the first focusable child. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Called on Escape. Omit when the dialog must not be dismissed. */
  onEscape?: () => void;
};

export function useFocusTrap(
  active: boolean,
  containerRef: RefObject<HTMLElement | null>,
  options: FocusTrapOptions = {},
): void {
  const { initialFocusRef, onEscape } = options;
  const escapeRef = useRef(onEscape);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    escapeRef.current = onEscape;
  });

  // Remember the last control focused outside a dialog. Some openers (for
  // example a keyboard-submitted form) have already blurred to <body> by
  // the time the dialog effect runs.
  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.closest('[role="dialog"]')) return;
      lastFocusedRef.current = target;
    };
    document.addEventListener("focusin", onFocusIn, true);
    return () => document.removeEventListener("focusin", onFocusIn, true);
  }, []);

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;

    const current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previous =
      current && current !== document.body && current !== document.documentElement
        ? current
        : lastFocusedRef.current;
    const previousIdentity = previous ? identifyControl(previous) : null;

    const focusInitial = () => {
      const items = focusableItems(container);
      const target = initialFocusRef?.current ?? items[0] ?? container;
      if (target === container && !container.hasAttribute("tabindex")) {
        container.setAttribute("tabindex", "-1");
      }
      focusElement(target);
    };
    focusInitial();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!e.defaultPrevented && escapeRef.current) {
          e.preventDefault();
          escapeRef.current();
        }
        return;
      }
      if (e.key !== "Tab") return;

      const items = focusableItems(container);
      if (items.length === 0) {
        e.preventDefault();
        if (!container.hasAttribute("tabindex")) container.setAttribute("tabindex", "-1");
        focusElement(container);
        return;
      }

      const first = items[0]!;
      const last = items[items.length - 1]!;
      const activeEl = document.activeElement;
      const inside = activeEl instanceof Node && container.contains(activeEl);

      if (e.shiftKey) {
        if (!inside || activeEl === first) {
          e.preventDefault();
          focusElement(last);
        }
      } else if (!inside || activeEl === last) {
        e.preventDefault();
        focusElement(first);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    const restoreFocus = () => {
      const target =
        previous?.isConnected
          ? previous
          : previousIdentity
            ? findEquivalentControl(previousIdentity)
            : null;
      if (!target) return;
      const active = document.activeElement;
      const bodyFocused = active === document.body || active === document.documentElement;
      const stillInDialog = active instanceof Node && container.contains(active);
      if (bodyFocused || stillInDialog) focusElement(target);
    };

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      restoreFocus();
      // Some closing overlays unmount or finish their exit animation after
      // this cleanup. Re-check soon after so focus never ends on <body>.
      window.requestAnimationFrame(restoreFocus);
      window.setTimeout(restoreFocus, 120);
      window.setTimeout(restoreFocus, 320);
    };
    // containerRef and initialFocusRef are stable ref objects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
}
