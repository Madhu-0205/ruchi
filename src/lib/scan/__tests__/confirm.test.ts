import { describe, expect, it } from "vitest";
import {
  changeConfirmItem,
  confirmItem,
  kitchenSelection,
  type ConfirmItem,
} from "@/lib/scan/confirm";

function row(partial: Partial<ConfirmItem> & Pick<ConfirmItem, "key" | "name">): ConfirmItem {
  return { uncertain: true, ...partial };
}

describe("scan confirmation", () => {
  it("maps a valid uncertain ingredient to a catalog id", () => {
    const result = confirmItem(row({ key: "a", name: "eggs" }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.item.id).toBe("egg");
      expect(result.item.name).toBe("Eggs");
      expect(result.item.uncertain).toBe(false);
    }
  });

  it("rejects an unmapped ingredient instead of silently confirming it", () => {
    const result = confirmItem(row({ key: "b", name: "unicorn tears" }));
    expect(result).toEqual({ ok: false, reason: "unmapped" });
  });

  it("never saves a rejected ingredient", () => {
    const items = [
      row({ key: "keep", name: "tomato", id: "tomato", uncertain: false }),
      row({ key: "reject", name: "onion", id: "onion", uncertain: false }),
    ];
    const selection = kitchenSelection(items.filter((i) => i.key !== "reject"));
    expect(selection.ids).toEqual(["tomato"]);
    expect(selection.unresolved).toEqual([]);
  });

  it("replaces an ingredient when the user changes it", () => {
    const original = row({ key: "c", name: "unicorn tears" });
    const changed = changeConfirmItem(original, "paneer");
    expect(changed.ok).toBe(true);
    if (changed.ok) {
      expect(changed.item.id).toBe("paneer");
      expect(changed.item.uncertain).toBe(false);
    }
  });

  it("keeps an invalid correction unresolved", () => {
    const changed = changeConfirmItem(row({ key: "d", name: "eggs" }), "unicorn tears");
    expect(changed.ok).toBe(false);
  });

  it("produces catalog ids suitable for a recommendation request after confirmation", () => {
    const items = [
      row({ key: "e", name: "eggs" }),
      row({ key: "f", name: "tomato" }),
    ].map((item) => {
      const result = confirmItem(item);
      if (!result.ok) throw new Error("fixture should map");
      return result.item;
    });

    const selection = kitchenSelection(items);
    expect(selection.ids).toEqual(["egg", "tomato"]);
    expect(selection.unresolved).toHaveLength(0);
    // Recommendation calls only ever receive catalog-backed ids.
    expect(selection.ids.every((id) => /^[a-z0-9-]+$/.test(id))).toBe(true);
  });

  it("reports every excluded row — no silent ingredient loss", () => {
    const items: ConfirmItem[] = [
      row({ key: "valid", name: "rice", id: "rice", uncertain: false }),
      row({ key: "unconfirmed", name: "paneer", id: "paneer", uncertain: true }),
      row({ key: "unmapped", name: "unicorn tears", uncertain: true }),
      row({ key: "bad-id", name: "Mystery", id: "not-in-catalog", uncertain: false }),
    ];

    const selection = kitchenSelection(items);
    expect(selection.ids).toEqual(["rice"]);
    expect(selection.unresolved.map((i) => i.key)).toEqual([
      "unconfirmed",
      "unmapped",
      "bad-id",
    ]);
    expect(selection.ids.length + selection.unresolved.length).toBe(items.length);
  });

  it("deduplicates repeated catalog ids", () => {
    const selection = kitchenSelection([
      row({ key: "1", name: "egg", id: "egg", uncertain: false }),
      row({ key: "2", name: "eggs", id: "egg", uncertain: false }),
    ]);
    expect(selection.ids).toEqual(["egg"]);
  });

  it("counts only unique, valid ids that will actually be saved", () => {
    const selection = kitchenSelection([
      row({ key: "1", name: "egg", id: "egg", uncertain: false }),
      row({ key: "2", name: "eggs", id: "egg", uncertain: false }),
      row({ key: "3", name: "rice", id: "rice", uncertain: false }),
      row({ key: "4", name: "paneer", id: "paneer", uncertain: true }),
      row({ key: "5", name: "Mystery", id: "not-in-catalog", uncertain: false }),
    ]);
    expect(selection.ids).toEqual(["egg", "rice"]);
    expect(selection.ids).toHaveLength(2);
  });
});
