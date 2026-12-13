// Regression: a confirmed purchase must record the amount the user saw.
// Before this rule, one line left at quantity 0 with no price made the whole
// ticket "unpriced", and the confirm handler recorded a ₹0 expense while the
// ticket showed a real subtotal.

import { describe, expect, it } from "vitest";
import { confirmedTotalPaise } from "../grocery";

describe("confirmed purchase total", () => {
  it("counts the priced lines being bought and ignores quantity-0 placeholders", () => {
    expect(
      confirmedTotalPaise([
        { quantity: 2, totalPaise: 12000 },
        { quantity: 0, totalPaise: null },
      ]),
    ).toBe(12000);
  });

  it("blocks when a line being bought has no price", () => {
    expect(
      confirmedTotalPaise([
        { quantity: 2, totalPaise: 12000 },
        { quantity: 1, totalPaise: null },
      ]),
    ).toBeNull();
  });

  it("returns null when nothing is being bought", () => {
    expect(confirmedTotalPaise([{ quantity: 0, totalPaise: null }])).toBeNull();
  });
});
