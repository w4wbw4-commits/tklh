import { describe, expect, it } from "vitest";
import { closesFor } from "./onePopover";

describe("one open list or date picker at a time", () => {
  it("closes an open window when another one opens", () => { expect(closesFor("date", { id: "city", parents: [] })).toBe(true); });
  it("keeps a window open when it is the one that opened", () => { expect(closesFor("city", { id: "city", parents: [] })).toBe(false); });
  it("keeps a window open when the new list opens inside it", () => { expect(closesFor("date", { id: "month", parents: ["date"] })).toBe(false); });
});
