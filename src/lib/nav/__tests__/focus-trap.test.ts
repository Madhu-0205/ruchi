// Focus-trap regressions for modal dialogs: initial focus, Tab containment,
// Escape close, and focus return to the opener.
//
// Vitest runs in node and no DOM library is installed. This file supplies a
// small fake document and a minimal React hook runner around the real hook.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFocusTrap, type FocusTrapOptions } from "@/lib/nav/focus-trap";

// ─────────────────────────────────────────────────────────────
// Minimal React hook runner (only useRef and useEffect are used)
// ─────────────────────────────────────────────────────────────

const hookRuntime = vi.hoisted(() => {
  type Effect = { fn: () => void | (() => void); deps?: readonly unknown[] };
  type Slot = { deps?: readonly unknown[]; cleanup?: () => void };

  const state = {
    refIndex: 0,
    refSlots: [] as { current: unknown }[],
    effectSlots: [] as Slot[],
    pending: [] as Effect[],
  };

  function sameDeps(a?: readonly unknown[], b?: readonly unknown[]): boolean {
    if (!a || !b) return false;
    if (a.length !== b.length) return false;
    return a.every((value, index) => Object.is(value, b[index]));
  }

  return {
    reset() {
      state.refIndex = 0;
      state.refSlots = [];
      state.effectSlots = [];
      state.pending = [];
    },
    useRef<T>(initial: T) {
      const index = state.refIndex++;
      if (!(index in state.refSlots)) state.refSlots[index] = { current: initial };
      return state.refSlots[index] as { current: T };
    },
    useEffect(fn: () => void | (() => void), deps?: readonly unknown[]) {
      state.pending.push({ fn, deps });
    },
    beginRender() {
      state.refIndex = 0;
      state.pending = [];
    },
    flushEffects() {
      state.pending.forEach((effect, index) => {
        const previous = state.effectSlots[index];
        if (previous && sameDeps(previous.deps, effect.deps)) return;
        previous?.cleanup?.();
        const cleanup = effect.fn();
        state.effectSlots[index] = {
          deps: effect.deps,
          cleanup: typeof cleanup === "function" ? cleanup : undefined,
        };
      });
      state.pending = [];
    },
    unmount() {
      for (const slot of state.effectSlots) slot.cleanup?.();
      state.effectSlots = [];
    },
  };
});

vi.mock("react", () => ({
  useEffect: hookRuntime.useEffect,
  useRef: hookRuntime.useRef,
}));

// ─────────────────────────────────────────────────────────────
// Minimal fake DOM
// ─────────────────────────────────────────────────────────────

type FakeEvent = {
  target?: unknown;
  key?: string;
  shiftKey?: boolean;
  defaultPrevented: boolean;
  preventDefault(): void;
};

let doc!: FakeDocument;

function focusEvent(target: unknown): FakeEvent {
  return { target, defaultPrevented: false, preventDefault() {} };
}

function keydown(key: string, shiftKey = false): FakeEvent {
  return {
    key,
    shiftKey,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
}

class FakeNode {
  parent: FakeNode | null = null;
  children: FakeNode[] = [];

  get isConnected(): boolean {
    return rootOf(this) === doc.documentElement;
  }

  contains(node: unknown): boolean {
    if (!(node instanceof FakeNode)) return false;
    if (node === this) return true;
    return this.children.some((child) => child.contains(node));
  }
}

function rootOf(node: FakeNode): FakeNode {
  let current = node;
  while (current.parent) current = current.parent;
  return current;
}

const FOCUSABLE_MARKER = "[tabindex]:not([tabindex='-1'])";

function descendants(root: FakeNode): FakeElement[] {
  const result: FakeElement[] = [];
  const walk = (node: FakeNode) => {
    for (const child of node.children) {
      if (child instanceof FakeElement) {
        result.push(child);
        walk(child);
      }
    }
  };
  walk(root);
  return result;
}

class FakeElement extends FakeNode {
  tagName: string;
  id = "";
  innerText = "";
  focusable = false;
  rendered = true;
  display = "block";
  visibility = "visible";
  private attrs = new Map<string, string>();

  constructor(tag: string) {
    super();
    this.tagName = tag.toUpperCase();
  }

  getAttribute(name: string): string | null {
    return this.attrs.has(name) ? (this.attrs.get(name) ?? null) : null;
  }

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }

  hasAttribute(name: string): boolean {
    return this.attrs.has(name);
  }

  getClientRects(): { width: number; height: number }[] {
    return this.rendered ? [{ width: 10, height: 10 }] : [];
  }

  closest(selector: string): FakeElement | null {
    if (selector !== '[role="dialog"]') return null;
    if (this.getAttribute("role") === "dialog") return this;
    return this.parent instanceof FakeElement ? this.parent.closest(selector) : null;
  }

  querySelectorAll(selector: string): FakeElement[] {
    if (selector.includes(FOCUSABLE_MARKER)) {
      return descendants(this).filter((node) => node.focusable);
    }
    return descendants(this).filter(
      (node) => node.tagName.toLowerCase() === selector.toLowerCase(),
    );
  }

  focus(_options?: { preventScroll?: boolean }): void {
    if (doc.activeElement === this) return;
    doc.activeElement = this;
    doc.dispatch("focusin", focusEvent(this), true);
  }
}

class FakeDocument {
  documentElement = new FakeElement("html");
  body = new FakeElement("body");
  activeElement: FakeElement;
  private listeners: { type: string; fn: (event: FakeEvent) => void; capture: boolean }[] = [];

  constructor() {
    this.documentElement.children.push(this.body);
    this.body.parent = this.documentElement;
    this.activeElement = this.body;
  }

  addEventListener(type: string, fn: (event: FakeEvent) => void, capture = false): void {
    this.listeners.push({ type, fn, capture });
  }

  removeEventListener(type: string, fn: (event: FakeEvent) => void, capture = false): void {
    this.listeners = this.listeners.filter(
      (listener) => !(listener.type === type && listener.fn === fn && listener.capture === capture),
    );
  }

  dispatch(type: string, event: FakeEvent, capture = false): void {
    for (const listener of this.listeners) {
      if (listener.type === type && listener.capture === capture) listener.fn(event);
    }
  }

  querySelectorAll(selector: string): FakeElement[] {
    return descendants(this.documentElement).filter(
      (node) => node.tagName.toLowerCase() === selector.toLowerCase(),
    );
  }
}

let frames: (() => void)[] = [];
let timers: { callback: () => void; ms: number }[] = [];

type ElementInit = {
  id?: string;
  text?: string;
  focusable?: boolean;
  role?: string;
  ariaHidden?: string;
  rendered?: boolean;
};

function el(tag: string, init: ElementInit = {}): FakeElement {
  const node = new FakeElement(tag);
  if (init.id) node.id = init.id;
  if (init.text) node.innerText = init.text;
  if (init.focusable) node.focusable = true;
  if (init.role) node.setAttribute("role", init.role);
  if (init.ariaHidden) node.setAttribute("aria-hidden", init.ariaHidden);
  if (init.rendered === false) node.rendered = false;
  return node;
}

function append(parent: FakeNode, child: FakeNode): void {
  parent.children.push(child);
  child.parent = parent;
}

function remove(node: FakeElement): void {
  if (!node.parent) return;
  node.parent.children = node.parent.children.filter((child) => child !== node);
  node.parent = null;
}

function containerRef(dialog: FakeElement): { current: HTMLElement | null } {
  return { current: dialog as unknown as HTMLElement };
}

function focusableDialog() {
  const opener = el("button", { id: "open-ask", text: "Ask RUCHI", focusable: true });
  const dialog = el("div", { role: "dialog" });
  const first = el("input", { id: "ask-input", focusable: true });
  const middle = el("button", { id: "ask-send", text: "Send", focusable: true });
  const last = el("button", { id: "ask-close", text: "Close", focusable: true });
  append(doc.body, opener);
  append(doc.body, dialog);
  append(dialog, first);
  append(dialog, middle);
  append(dialog, last);
  return { opener, dialog, first, middle, last, ref: containerRef(dialog) };
}

function renderTrap(
  active: boolean,
  ref: { current: HTMLElement | null },
  options: FocusTrapOptions = {},
): void {
  hookRuntime.beginRender();
  // Test harness: run the real hook through the fake React runner.
  // eslint-disable-next-line react-hooks/rules-of-hooks
  useFocusTrap(active, ref, options);
  hookRuntime.flushEffects();
}

beforeEach(() => {
  hookRuntime.reset();
  doc = new FakeDocument();
  frames = [];
  timers = [];
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", {
    getComputedStyle(node: FakeElement) {
      return { display: node.display, visibility: node.visibility };
    },
    requestAnimationFrame(callback: () => void) {
      frames.push(callback);
      return frames.length;
    },
    setTimeout(callback: () => void, ms?: number) {
      timers.push({ callback, ms: ms ?? 0 });
      return timers.length;
    },
  });
  vi.stubGlobal("HTMLElement", FakeElement);
  vi.stubGlobal("Node", FakeNode);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ─────────────────────────────────────────────────────────────
// Tests
// ─────────────────────────────────────────────────────────────

describe("useFocusTrap", () => {
  it("moves focus to the first visible control when the dialog opens", () => {
    const opener = el("button", { id: "open", text: "Ask", focusable: true });
    const dialog = el("div", { role: "dialog" });
    const hidden = el("button", { id: "hidden", focusable: true, ariaHidden: "true" });
    const unrendered = el("button", { id: "unrendered", focusable: true, rendered: false });
    const first = el("button", { id: "first", text: "One", focusable: true });
    const last = el("button", { id: "last", text: "Two", focusable: true });
    append(doc.body, opener);
    append(doc.body, dialog);
    append(dialog, hidden);
    append(dialog, unrendered);
    append(dialog, first);
    append(dialog, last);
    const ref = containerRef(dialog);

    renderTrap(false, ref);
    opener.focus();
    renderTrap(true, ref);
    expect(doc.activeElement).toBe(first);

    // initialFocusRef overrides the first focusable child.
    renderTrap(false, ref);
    renderTrap(true, ref, {
      initialFocusRef: { current: last as unknown as HTMLElement },
    });
    expect(doc.activeElement).toBe(last);
  });

  it("focuses the dialog container when it has no focusable controls", () => {
    const dialog = el("div", { role: "dialog" });
    append(doc.body, dialog);
    const ref = containerRef(dialog);

    renderTrap(false, ref);
    renderTrap(true, ref);
    expect(doc.activeElement).toBe(dialog);
    expect(dialog.getAttribute("tabindex")).toBe("-1");
  });

  it("keeps Tab and Shift+Tab inside the dialog", () => {
    const f = focusableDialog();
    renderTrap(false, f.ref);
    f.opener.focus();
    renderTrap(true, f.ref);
    expect(doc.activeElement).toBe(f.first);

    // Tab on the last control wraps to the first.
    f.last.focus();
    const forward = keydown("Tab");
    doc.dispatch("keydown", forward);
    expect(forward.defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(f.first);

    // Shift+Tab on the first control wraps to the last.
    f.first.focus();
    const backward = keydown("Tab", true);
    doc.dispatch("keydown", backward);
    expect(backward.defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(f.last);

    // A middle control keeps the browser's native Tab move.
    f.middle.focus();
    const middle = keydown("Tab");
    doc.dispatch("keydown", middle);
    expect(middle.defaultPrevented).toBe(false);
    expect(doc.activeElement).toBe(f.middle);

    // Focus that escaped outside the dialog is pulled back inside.
    f.opener.focus();
    const fromOutside = keydown("Tab");
    doc.dispatch("keydown", fromOutside);
    expect(fromOutside.defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(f.first);

    f.opener.focus();
    const fromOutsideBack = keydown("Tab", true);
    doc.dispatch("keydown", fromOutsideBack);
    expect(fromOutsideBack.defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(f.last);
  });

  it("closes on Escape only when an allowed handler is given", () => {
    const f = focusableDialog();
    const onEscape = vi.fn();
    renderTrap(false, f.ref);
    f.opener.focus();
    renderTrap(true, f.ref, { onEscape });

    const event = keydown("Escape");
    doc.dispatch("keydown", event);
    expect(event.defaultPrevented).toBe(true);
    expect(onEscape).toHaveBeenCalledTimes(1);

    // An Escape already handled elsewhere is not handled twice.
    const handled = keydown("Escape");
    handled.defaultPrevented = true;
    doc.dispatch("keydown", handled);
    expect(onEscape).toHaveBeenCalledTimes(1);

    // A re-render with a new handler uses the new handler.
    const next = vi.fn();
    renderTrap(true, f.ref, { onEscape: next });
    doc.dispatch("keydown", keydown("Escape"));
    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);

    // Without a handler the dialog stays open and Escape is not consumed.
    renderTrap(true, f.ref);
    const unhandled = keydown("Escape");
    doc.dispatch("keydown", unhandled);
    expect(unhandled.defaultPrevented).toBe(false);
  });

  it("returns focus to the opener when the dialog closes", () => {
    const f = focusableDialog();
    renderTrap(false, f.ref);
    f.opener.focus();
    renderTrap(true, f.ref);
    expect(doc.activeElement).toBe(f.first);

    renderTrap(false, f.ref);
    expect(doc.activeElement).toBe(f.opener);
  });

  it("returns focus to the last control focused outside the dialog when <body> holds focus", () => {
    const f = focusableDialog();
    renderTrap(false, f.ref);
    f.opener.focus();
    // A keyboard form submit can blur the opener before the dialog opens.
    doc.activeElement = doc.body;
    renderTrap(true, f.ref);
    expect(doc.activeElement).toBe(f.first);

    renderTrap(false, f.ref);
    expect(doc.activeElement).toBe(f.opener);
  });

  it("does not take focus from another control outside the dialog", () => {
    const f = focusableDialog();
    const other = el("button", { id: "other", text: "Elsewhere", focusable: true });
    append(doc.body, other);
    renderTrap(false, f.ref);
    f.opener.focus();
    renderTrap(true, f.ref);

    other.focus();
    renderTrap(false, f.ref);
    expect(doc.activeElement).toBe(other);
  });

  it("returns focus to a replaced opener by its control identity", () => {
    const f = focusableDialog();
    renderTrap(false, f.ref);
    f.opener.focus();
    renderTrap(true, f.ref);

    // The opener node is removed while the dialog is still open.
    remove(f.opener);
    renderTrap(false, f.ref);
    // No equivalent control exists yet: focus stays where it was.
    expect(doc.activeElement).toBe(f.first);

    // The screen re-renders with an equivalent opener after the dialog exits.
    remove(f.dialog);
    doc.activeElement = doc.body;
    const newOpener = el("button", { id: "open-ask", text: "Ask RUCHI", focusable: true });
    append(doc.body, newOpener);

    // The deferred restore after the exit animation finds the new opener.
    for (const frame of frames) frame();
    expect(doc.activeElement).toBe(newOpener);
  });
});
