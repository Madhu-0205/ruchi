// ─────────────────────────────────────────────────────────────
// RUCHI — photo access gate (pure, testable)
// ─────────────────────────────────────────────────────────────
// Camera/upload may launch ONLY for a confirmed authenticated account. An
// unresolved auth probe is a third state, not "signed out": it must block the
// picker without telling the user they need an account.

export type PhotoAccess = "checking" | "signed-out" | "ready";

export interface PhotoAccount {
  id: string;
}

export function photoAccessFor(
  authReady: boolean,
  account: PhotoAccount | null | undefined,
): PhotoAccess {
  if (!authReady) return "checking";
  return account ? "ready" : "signed-out";
}

/** The status shown next to the disabled photo actions. */
export function photoAccessMessage(access: PhotoAccess): string {
  switch (access) {
    case "checking":
      return "Checking your account — photo scanning unlocks in a moment. You can type what you have in the meantime.";
    case "signed-out":
      return "Scanning needs a free account. Sign in to use the camera, or type what you have below.";
    case "ready":
      return "";
  }
}
