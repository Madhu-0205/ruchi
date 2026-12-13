import { describe, expect, it } from "vitest";
import { scanPhaseAfter } from "@/lib/scan/phase";

describe("scan phase transitions", () => {
  it("'Type instead' opens manual entry", () => {
    expect(scanPhaseAfter("type-instead")).toBe("text");
  });

  it("'Or type' opens manual entry", () => {
    expect(scanPhaseAfter("or-type")).toBe("text");
  });

  it("a scanner failure falls back to manual entry", () => {
    expect(scanPhaseAfter("scan-failed")).toBe("text");
  });

  it("'Use another photo' returns to capture", () => {
    expect(scanPhaseAfter("return-to-capture")).toBe("capture");
  });
});
