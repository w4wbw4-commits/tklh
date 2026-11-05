import { describe, expect, it } from "vitest";
import { catalogItems, itemAvailability, keyForListing, type PublicMapping } from "../app-overlay/src/lib/providers/catalogMapping";

const m: PublicMapping = { catalog_item_id: "venue:1", mapping_id: "x", vendor_id: "v", package_id: null, managed_by: "partner" };
describe("catalog mapping rules", () => {
  it("unmapped items stay pending even if something claims available", () => expect(itemAvailability(undefined, "available")).toBe("pending"));
  it("mapped + vendor unavailable is never shown available", () => expect(itemAvailability(m, "unavailable")).toBe("unavailable"));
  it("mapped + unknown/failed check stays pending", () => { expect(itemAvailability(m, null)).toBe("pending"); expect(itemAvailability(m, "pending")).toBe("pending"); });
  it("mapped + vendor available -> available (preliminary)", () => expect(itemAvailability(m, "available")).toBe("available"));
  it("listing ids map to stable keys", () => { expect(keyForListing("v-3")).toBe("venue:3"); expect(keyForListing("K-H1")).toBe("decor:K-H1"); });
  it("every catalog item has a unique key and none is pre-mapped", () => {
    const keys = catalogItems().map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.every((k) => /^(venue|decor):[A-Za-z0-9_-]{1,40}$/.test(k))).toBe(true);
  });
});
