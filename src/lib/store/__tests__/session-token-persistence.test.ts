// Phase 2.6 verification: the cooking session token is the ONLY idempotency
// key the product has, and it is deliberately memory-only.
//
// `cookingSessionToken` is excluded from the store's `partialize`, so it never
// reaches the v2 envelope. Two consequences worth pinning:
//   • a withheld/confirmed duplicate tap within one mount reuses the token, so
//     the server records the session once (good);
//   • a reload loses the token, so a re-completion after a refresh mints a new
//     one and the server sees a second session (identity loss — the reason the
//     long-term fix stores a persisted per-meal id, not just a session token).

import { beforeEach, describe, expect, it } from "vitest";
import { memoryStorage, readStoredEnvelope } from "./persistence-harness";

import { hydrateLocalPersistence, resetOwnerPersistenceForTests, useRuchi } from "@/lib/store";

const UNOWNED = "local:unowned";

/** The device partition, which is what a signed-out session writes to. */
const persisted = (): Record<string, unknown> => {
  const envelope = readStoredEnvelope();
  return (envelope?.partitions?.[UNOWNED] ?? {}) as Record<string, unknown>;
};

beforeEach(async () => {
  memoryStorage.clear();
  resetOwnerPersistenceForTests();
  useRuchi.setState({
    account: null,
    localOwner: null,
    name: "",
    activeOwner: null,
    persistenceReady: false,
    persistenceError: null,
    adoptionNotice: null,
    identityUnavailable: false,
    cookingSessionToken: null,
  });
  await hydrateLocalPersistence();
});

describe("cooking session token", () => {
  it("never persists the session token to device storage", () => {
    useRuchi.setState({ name: "Kitchen" });
    useRuchi.getState().beginCookingSession();
    const token = useRuchi.getState().cookingSessionToken;
    expect(token).toBeTruthy();

    const stored = persisted();
    // Non-vacuous: the rest of the owner's slice really is there…
    expect(stored.name).toBe("Kitchen");
    // …and the token is not, in any form.
    expect(stored).not.toHaveProperty("cookingSessionToken");
    expect(JSON.stringify(readStoredEnvelope())).not.toContain(token!);
  });

  it("mints a different token per cooking session", () => {
    useRuchi.getState().beginCookingSession();
    const first = useRuchi.getState().cookingSessionToken;
    useRuchi.getState().beginCookingSession();
    const second = useRuchi.getState().cookingSessionToken;
    expect(first).toBeTruthy();
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
  });
});
