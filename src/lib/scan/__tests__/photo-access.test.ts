import { describe, expect, it } from "vitest";
import { scanErrorForSession } from "@/lib/ai/errors";
import { photoAccessFor, photoAccessMessage } from "@/lib/scan/photo-access";

const account = { id: "user-1" };

function canLaunch(authReady: boolean, signedIn: boolean): boolean {
  return photoAccessFor(authReady, signedIn ? account : null) === "ready";
}

describe("photo access gate", () => {
  it("blocks the camera while the auth probe is unresolved", () => {
    expect(photoAccessFor(false, null)).toBe("checking");
    expect(canLaunch(false, false)).toBe(false);
  });

  it("keeps blocking while unresolved even if an account is cached", () => {
    expect(photoAccessFor(false, account)).toBe("checking");
    expect(canLaunch(false, true)).toBe(false);
  });

  it("blocks a signed-out user with an account prompt", () => {
    expect(photoAccessFor(true, null)).toBe("signed-out");
    expect(canLaunch(true, false)).toBe(false);
    expect(photoAccessMessage("signed-out")).toMatch(/needs a free account/i);
  });

  it("launches only for a confirmed authenticated account", () => {
    expect(photoAccessFor(true, account)).toBe("ready");
    expect(canLaunch(true, true)).toBe(true);
  });

  it("explains the unresolved state without a loading dead end", () => {
    expect(photoAccessMessage("checking")).toMatch(/checking your account/i);
    expect(photoAccessMessage("checking")).toMatch(/type what you have/i);
  });

  it("maps an expired session to the sign-in recovery message", () => {
    expect(scanErrorForSession("auth-required", true)).toBe("session-expired");
    expect(scanErrorForSession("auth-required", false)).toBe("sign-in-required");
  });
});
