import { expect, it } from "vitest";
import { DEFAULT_DESIGN, orderPieceKinds } from "./pieces";
it("a package already includes the kosha, so studio store saves cannot add a second kosha", () => {
  const design = { ...DEFAULT_DESIGN, ids: { kosha: "K-H1", entrance: "E-A113", table: "R-H1106" } };
  expect(orderPieceKinds(design, true)).toEqual(["entrance", "table"]);
  expect(orderPieceKinds(design, false)).toEqual(["kosha", "entrance", "table"]);
});
