import { describe, expect, it } from "vitest";
import { scanErrorForFallback, scanErrorForSession } from "@/lib/ai/errors";

describe("scan authentication error messaging", () => {
  it("a signed-out 401 is an account prompt, not an expired session", () => {
    expect(scanErrorForSession("auth-required", false)).toBe("sign-in-required");
  });

  it("a signed-in 401 is an expired session", () => {
    expect(scanErrorForSession("auth-required", true)).toBe("session-expired");
  });

  it("provider and network failures keep their existing classification", () => {
    expect(scanErrorForFallback("provider-unavailable")).toBe("scanner-busy");
    expect(scanErrorForFallback("network")).toBe("network");
    expect(scanErrorForFallback("server-error")).toBe("vision-unavailable");
  });
});
