// Inline allergy confirmation persistence and failed-save recovery.
// Uses the real owner-partitioned storage harness, not an in-memory shortcut.

import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES } from "@/lib/store/persistence/defaults";
import {
  hydrateLocalPersistence,
  resetOwnerPersistenceForTests,
  useRuchi,
} from "../index";
import {
  installMemoryStorage,
  readStoredEnvelope,
  resetMemoryStorage,
} from "./persistence-harness";

const UNOWNED = "local:unowned";

const neutralState = {
  account: null,
  localOwner: null,
  name: "",
  inventory: [],
  history: [],
  lastCookedAt: undefined,
  prefs: DEFAULT_PREFERENCES,
  nudges: [],
  lastNudges: {},
  notificationChannels: {},
  notificationTypePrefs: {},
  attention: { lastShown: null, suppressionUntil: null },
  pausedCooking: null,
  adoptionNotice: null,
  identityUnavailable: false,
  persistenceError: null,
  cloudSyncAt: undefined,
  cloudStats: null,
  recentCooked: [],
  cookingSessionToken: null,
  syncError: false,
  activeOwner: null,
  persistenceReady: false,
};

beforeEach(() => {
  resetMemoryStorage();
  resetOwnerPersistenceForTests();
  useRuchi.setState({ ...neutralState });
});

describe("saveAllergyPreferences", () => {
  it("persists an explicit confirmation in the owner partition", async () => {
    await hydrateLocalPersistence();
    expect(useRuchi.getState().prefs.allergyStatus).toBe("needs_review");

    const result = useRuchi.getState().saveAllergyPreferences({
      allergies: ["milk"],
      allergyStatus: "confirmed_selection",
    });
    expect(result).toEqual({ ok: true });
    expect(useRuchi.getState().prefs.allergies).toEqual(["milk"]);
    expect(useRuchi.getState().prefs.allergyStatus).toBe("confirmed_selection");

    const stored = readStoredEnvelope();
    const partition = stored?.partitions[UNOWNED] as
      | { prefs?: { allergies?: string[]; allergyStatus?: string } }
      | undefined;
    expect(partition?.prefs?.allergies).toEqual(["milk"]);
    expect(partition?.prefs?.allergyStatus).toBe("confirmed_selection");
  });

  it("saves no-allergies only when explicitly requested", async () => {
    await hydrateLocalPersistence();
    const result = useRuchi.getState().saveAllergyPreferences({
      allergies: [],
      allergyStatus: "confirmed_none",
    });
    expect(result).toEqual({ ok: true });
    expect(useRuchi.getState().prefs.allergyStatus).toBe("confirmed_none");
    expect(useRuchi.getState().prefs.allergies).toEqual([]);
  });

  it("rolls back and reports failure when the device write fails", async () => {
    await hydrateLocalPersistence();
    // Existing unconfirmed saved entries must survive a failed confirmation.
    useRuchi.setState({
      prefs: {
        ...useRuchi.getState().prefs,
        allergies: ["milk"],
        allergyStatus: "needs_review",
      },
    });

    const storage = globalThis.localStorage;
    storage.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    let result: { ok: true } | { ok: false; reason: "storage" };
    try {
      result = useRuchi.getState().saveAllergyPreferences({
        allergies: [],
        allergyStatus: "confirmed_none",
      });
    } finally {
      installMemoryStorage();
    }

    expect(result).toEqual({ ok: false, reason: "storage" });
    expect(useRuchi.getState().prefs.allergies).toEqual(["milk"]);
    expect(useRuchi.getState().prefs.allergyStatus).toBe("needs_review");
    expect(useRuchi.getState().persistenceError).toBe("storage");
  });
});
