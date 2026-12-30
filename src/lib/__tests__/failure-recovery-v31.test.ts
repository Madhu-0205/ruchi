// RUCHI V3.1 — failure recovery and untrusted-input handling (10+ separate cases).

import { describe, expect, it } from "vitest";
import { scanPhaseAfter } from "@/lib/scan/phase";
import {
  changeConfirmItem,
  confirmItem,
  kitchenSelection,
  resolveCatalogId,
  type ConfirmItem,
} from "@/lib/scan/confirm";
import { visionAnalysisToRows } from "@/lib/ai/scan";
import { classifyProviderError } from "@/lib/ai/provider-errors";
import {
  classifyVisionError,
  classifyVisionResponse,
  isTransientScanError,
  scanErrorForFallback,
  scanErrorForSession,
} from "@/lib/ai/errors";
import { prepareImageForVision } from "@/lib/ai/image";
import { SCHEMA_VERSION, validateEnvelope } from "@/lib/store/persistence/envelope";

describe("V3.1 scan failure fallback and confirmation recovery", () => {
  it("sends a failed scan to the text fallback", () => {
    expect(scanPhaseAfter("scan-failed")).toBe("text");
  });

  it("sends both manual-entry links to the text phase", () => {
    expect(scanPhaseAfter("type-instead")).toBe("text");
    expect(scanPhaseAfter("or-type")).toBe("text");
  });

  it("returns from the text phase to photo capture", () => {
    expect(scanPhaseAfter("return-to-capture")).toBe("capture");
  });

  it("corrects an unmapped row through the shared ingredient parser", () => {
    const result = confirmItem({ key: "u1", name: "paneer", uncertain: true });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.item.id).toBe("paneer");
      expect(result.item.uncertain).toBe(false);
    }
  });

  it("refuses to confirm an unmapped row instead of guessing", () => {
    const result = confirmItem({ key: "u1", name: "xyzzy unknown food", uncertain: true });
    expect(result).toEqual({ ok: false, reason: "unmapped" });
  });

  it("canonicalizes an existing catalog id and clears uncertainty", () => {
    const result = confirmItem({
      key: "r1",
      id: "paneer",
      name: "wrong label",
      uncertain: true,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.item.id).toBe("paneer");
      expect(result.item.name).toBe("Paneer");
      expect(result.item.uncertain).toBe(false);
    }
  });

  it("refuses an empty correction name", () => {
    const result = changeConfirmItem({ key: "u1", name: "mystery", uncertain: true }, "   ");
    expect(result).toEqual({ ok: false, reason: "unmapped" });
  });

  it("applies a valid user correction to a catalog id", () => {
    const result = changeConfirmItem({ key: "u1", name: "mystery", uncertain: true }, "tofu");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.item.id).toBe("tofu");
      expect(result.item.uncertain).toBe(false);
    }
  });

  it("excludes uncertain and unmapped rows and returns them as unresolved", () => {
    const items: ConfirmItem[] = [
      { key: "a", id: "paneer", name: "Paneer", uncertain: false },
      { key: "b", id: "paneer", name: "Paneer again", uncertain: false },
      { key: "c", name: "mystery", uncertain: true },
      { key: "d", id: "tofu", name: "Tofu", uncertain: true },
      { key: "e", id: "not-in-catalog", name: "Ghost", uncertain: false },
    ];
    const selection = kitchenSelection(items);
    expect(selection.ids).toEqual(["paneer"]);
    expect(selection.unresolved.map((i) => i.key)).toEqual(["c", "d", "e"]);
  });

  it("surfaces model look-alikes as uncertain rows instead of dropping them", () => {
    const rows = visionAnalysisToRows({
      ingredients: [
        { catalogId: "paneer", label: "Paneer", confidence: 0.95, uncertain: false },
      ],
      uncertainItems: ["paneer-like cube"],
      notes: [],
      modelUsed: "test",
      elapsedMs: 1,
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ id: "paneer", uncertain: false });
    expect(rows[1]).toMatchObject({ name: "paneer-like cube", uncertain: true });
    expect(rows[1]?.id).toBeUndefined();
  });

  it("returns undefined when a raw name cannot be resolved to a catalog id", () => {
    expect(resolveCatalogId("xyzzy unknown")).toBeUndefined();
    expect(resolveCatalogId("Paneer")).toBe("paneer");
  });
});

describe("V3.1 provider and image failure classification", () => {
  it("classifies an aborted provider request as a retryable timeout", () => {
    expect(classifyProviderError(new Error("anything"), true)).toEqual({
      httpStatus: 504,
      code: "timeout",
      retryable: true,
    });
  });

  it("classifies a bad API key as a non-retryable auth failure", () => {
    const result = classifyProviderError(new Error("API key not valid"));
    expect(result).toMatchObject({ code: "provider-auth", retryable: false });
  });

  it("classifies a 429 quota response as retryable rate limiting", () => {
    expect(classifyProviderError({ status: 429 })).toEqual({
      httpStatus: 429,
      code: "rate-limited",
      retryable: true,
    });
  });

  it("classifies a 503 as a retryable unavailable provider", () => {
    expect(classifyProviderError({ status: 503 })).toEqual({
      httpStatus: 503,
      code: "provider-unavailable",
      retryable: true,
    });
  });

  it("classifies a safety refusal as non-retryable blocked", () => {
    expect(classifyProviderError(new Error("SAFETY blocked response"))).toEqual({
      httpStatus: 502,
      code: "blocked",
      retryable: false,
    });
  });

  it("classifies an unknown provider error as upstream failure", () => {
    expect(classifyProviderError(new Error("unexpected"))).toEqual({
      httpStatus: 502,
      code: "upstream-failure",
      retryable: false,
    });
  });

  it("maps route status codes to honest scan fallback reasons", () => {
    expect(classifyVisionResponse(401)).toBe("auth-required");
    expect(classifyVisionResponse(429)).toBe("rate-limited");
    expect(classifyVisionResponse(503)).toBe("provider-unavailable");
    expect(classifyVisionResponse(504)).toBe("provider-unavailable");
    expect(classifyVisionResponse(500, "not-configured")).toBe("server-error");
  });

  it("maps fallback reasons to UI scan states and session-aware sign-in states", () => {
    expect(scanErrorForFallback("network")).toBe("network");
    expect(scanErrorForFallback("rate-limited")).toBe("scanner-busy");
    expect(scanErrorForFallback("provider-unavailable")).toBe("scanner-busy");
    expect(scanErrorForFallback("no-ingredients-detected")).toBe("nothing-found");
    expect(scanErrorForFallback("server-error")).toBe("vision-unavailable");
    expect(scanErrorForSession("auth-required", false)).toBe("sign-in-required");
    expect(scanErrorForSession("auth-required", true)).toBe("session-expired");
    expect(isTransientScanError("network")).toBe(true);
    expect(isTransientScanError("scanner-busy")).toBe(true);
    expect(isTransientScanError("sign-in-required")).toBe(false);
  });

  it("classifies thrown vision errors into abort, network and unavailable", () => {
    const abort = new Error("aborted");
    abort.name = "AbortError";
    expect(classifyVisionError(abort)).toEqual({ kind: "abort" });
    expect(classifyVisionError(new TypeError("Failed to fetch"))).toEqual({ kind: "network" });
    expect(classifyVisionError(new Error("boom"))).toEqual({ kind: "unavailable" });
  });

  it("rejects an unsupported image type before decoding", async () => {
    const file = { type: "image/gif", size: 10 } as File;
    expect(await prepareImageForVision(file)).toEqual({ ok: false, reason: "unsupported-type" });
  });

  it("rejects an oversized image before decoding", async () => {
    const file = { type: "image/jpeg", size: 13 * 1024 * 1024 } as File;
    expect(await prepareImageForVision(file)).toEqual({ ok: false, reason: "too-large" });
  });
});

describe("V3.1 persistence recovery validation", () => {
  it("rejects a non-object document and preserves the raw value", () => {
    const raw = "not-json-object";
    const result = validateEnvelope(raw, 1);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("not-an-object");
      expect(result.raw).toBe(raw);
    }
  });

  it("rejects an unsupported schema version and a negative revision", () => {
    const wrongVersion = validateEnvelope({ version: 1 }, 1);
    expect(wrongVersion.ok).toBe(false);
    if (!wrongVersion.ok) expect(wrongVersion.reason).toBe("unsupported-version:1");

    const badRevision = validateEnvelope(
      { version: SCHEMA_VERSION, revision: -1, activeOwner: "local:unowned", partitions: {} },
      1,
    );
    expect(badRevision.ok).toBe(false);
    if (!badRevision.ok) expect(badRevision.reason).toBe("bad-revision");
  });

  it("repairs a malformed snapshot to safe defaults without erasing the partition", () => {
    const result = validateEnvelope(
      {
        version: SCHEMA_VERSION,
        revision: 3,
        activeOwner: "local:unowned",
        partitions: { "local:unowned": {} },
        device: {},
        migration: null,
        recovery: null,
      },
      1,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.repaired).toBe(true);
      const snapshot = result.envelope.partitions["local:unowned"]!;
      expect(snapshot.inventory).toEqual([]);
      expect(snapshot.prefs.allergyStatus).toBe("needs_review");
      expect(snapshot.prefs.allergies).toEqual([]);
    }
  });
});
