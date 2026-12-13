// ─────────────────────────────────────────────────────────────
// RUCHI — scan phase transitions (pure, testable)
// ─────────────────────────────────────────────────────────────
// Both manual-entry entry points and the scanner-failure fallback must land
// on the text phase; returning to photo capture must land on capture. Keeping
// the mapping in one place means the two buttons cannot drift apart.

export type ScanPhase = "capture" | "analyzing" | "confirm" | "text";

export type ScanPhaseEvent =
  | "type-instead" // the signed-out notice button
  | "or-type" // the descriptive link under the capture card
  | "scan-failed" // provider/network/auth failure, or nothing detected
  | "return-to-capture"; // "Use another photo"

export function scanPhaseAfter(event: ScanPhaseEvent): ScanPhase {
  return event === "return-to-capture" ? "capture" : "text";
}
