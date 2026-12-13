// ─────────────────────────────────────────────────────────────
// RUCHI — no-guest contract (production transformation)
// ─────────────────────────────────────────────────────────────
// Guest MODE (an explicit flag/action/persisted key) has been REMOVED from
// RUCHI. The product is guest-first instead: a settled "no session" state
// renders the app with the device's local data, and sign-in is optional.
// That is a shell decision (SafeArea), not a store mode — so these tests
// still encode the no-machinery contract:
//
//  1. SOURCE — the store source contains no guest machinery (flag, action,
//     persisted key, or flow state).
//  2. BEHAVIOR — a real module rehydrate with legacy data in
//     localStorage must NOT revive a guest mode: with no account the flow
//     resolves "unauthenticated", and any history stays local-only until
//     the user signs in.
//  3. SIGN-OUT — always resolves "unauthenticated".
// ─────────────────────────────────────────────────────────────

import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  installMemoryStorage,
  memoryStorage,
  readLegacySnapshot,
  resetMemoryStorage,
} from "./persistence-harness";

vi.mock("@/lib/engine/analytics", () => ({ track: vi.fn() }));

const STORE_PATH = resolve(__dirname, "..", "index.ts");

// The guest-era data a user's localStorage may still hold (old shape is
// deliberately approximate — the real rehydrate must tolerate it).
const LEGACY_GUEST_STORE = {
  state: {
    name: "",
    history: [
      {
        id: "legacy-1",
        recipeId: "egg-maggi",
        recipeName: "Meal from the guest era",
        cookedAt: Date.now() - 60 * 60 * 1000,
        servings: 1,
        proteinG: 12,
        calories: 380,
        cost: 35,
        deliveryCompareCost: 90,
      },
    ],
    localOwner: null,
  },
  version: 1,
};

function installLegacyStorage(): void {
  // A device that has only ever held the pre-P1 flat snapshot. P1 must migrate
  // it and leave the original bytes in place.
  installMemoryStorage();
  memoryStorage.set("ruchi.store.v1", JSON.stringify(LEGACY_GUEST_STORE));
}

async function freshImport() {
  vi.resetModules();
  const mod = await import("../index");
  // The real boot step (as on a page load): attach the listener + settle the
  // initial session probe. Hydration is identity-aware now, so the settled
  // state arrives after the probe AND the partition load.
  mod.initAuthListener();
  await vi.waitFor(() => expect(mod.useRuchi.getState().authReady).toBe(true));
  await vi.waitFor(() => expect(mod.useRuchi.getState().persistenceReady).toBe(true));
  return mod;
}

describe("no-guest contract", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    resetMemoryStorage();
    // Enough window surface for the store module's boot side effects:
    // the recovery-redirect probe reads location.search/hash, and the
    // auth listener attaches only in a browser-like environment.
    vi.stubGlobal("window", {
      location: { origin: "http://localhost:3000", search: "", hash: "", pathname: "/" },
      history: { replaceState: vi.fn() },
    });
    vi.stubGlobal("crypto", globalThis.crypto ?? { randomUUID: () => "t-1" });
    installLegacyStorage();
  });

  it("store source contains no guest machinery", () => {
    const src = readFileSync(STORE_PATH, "utf8");
    expect(src).not.toMatch(/guestMode/i);
    expect(src).not.toMatch(/enterGuestMode/i);
    expect(src).not.toMatch(/unauthenticated-guest/);
    expect(src).not.toMatch(/guest/i);
  });

  it("a legacy store does NOT revive a guest mode — flow resolves unauthenticated", async () => {
    const { useRuchi, deriveAuthFlowState } = await freshImport();
    const s = useRuchi.getState();
    expect(s.authReady).toBe(true);
    expect(s.account).toBeNull();
    // The decisive assertion: "unauthenticated", never "unauthenticated-guest".
    expect(deriveAuthFlowState(s)).toBe("unauthenticated");
    expect("guestMode" in s).toBe(false);
  });

  it("migrates the legacy snapshot without deleting it, and shows its data", async () => {
    const { useRuchi } = await freshImport();
    const s = useRuchi.getState();
    expect(s.history.map((m) => m.recipeId)).toEqual(["egg-maggi"]);
    // The v1 bytes are the recovery copy: presence is the contract.
    expect(readLegacySnapshot()?.state.localOwner).toBeNull();
    expect(readLegacySnapshot()?.state.history).toHaveLength(1);
  });

  it("sign-out clears session state; the flow always resolves unauthenticated", async () => {
    const { useRuchi, deriveAuthFlowState } = await freshImport();
    useRuchi.getState().signOut();
    await vi.waitFor(() => expect(useRuchi.getState().persistenceReady).toBe(true));
    const s = useRuchi.getState();
    expect(s.account).toBeNull();
    expect(deriveAuthFlowState(s)).toBe("unauthenticated");
  });
});
