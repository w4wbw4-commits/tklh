import { describe, expect, it } from "vitest";
import { CATALOG } from "@/data/tklhCatalog";
import { DEALS } from "@/data/tklhCatalog.v2";
import { orderMessage, orderTotals, resolve, sanitize, storeDecor } from "@/lib/order/order";
import { DEFAULT_DESIGN, completeFor, designSummary, flowerColours, parsePieceDesign, pieceDetail, type PieceDesign } from "./pieces";

const design = (over: Partial<PieceDesign> = {}): PieceDesign => ({ ...DEFAULT_DESIGN, base: { ...DEFAULT_DESIGN.base }, ids: {}, ...over });
const koshaOf = (cls: "A" | "B" | "C") => CATALOG.decor.find(d => d.kind === "kosha" && d.cls === cls)!.id;

describe("«صمّم تنسيقك» choices", () => {
  it("an empty entrance or table tab picks the piece that completes the kosha's class", () => {
    const want = { A: ["E-A113", "R-H1106"], B: ["E-A107", "R-H1102"], C: ["E-A102", "R-H1103"] } as const;
    for (const cls of ["A", "B", "C"] as const) {
      expect(completeFor("entrance", koshaOf(cls), storeDecor("entrance"))).toBe(want[cls][0]);
      expect(completeFor("table", koshaOf(cls), storeDecor("table"))).toBe(want[cls][1]);
    }
  });

  it("writes the detail line of a piece as the brief gives it", () => {
    const d = design({ pal: "blush", dens: "mid", light: "warm", base: { sofa: "beige", back: "white", top: "white" } });
    expect(pieceDetail("kosha", d)[0]).toBe("الكنب بيج · ورد وردي بودري · متوسط · إضاءة دافية");
    expect(pieceDetail("kosha", d)[1]).not.toMatch(/[\u0600-\u06FF]/);
  });

  it("«مثل الصورة» paints with the piece's own flower colours", () => {
    const h1 = CATALOG.decor.find(x => x.id === "K-H1")!;
    expect(flowerColours(design(), h1)).toEqual(["white", "green", "pink"]);
    expect(flowerColours(design({ pal: "royal" }), h1)).toEqual(["burgundy", "red", "blush"]);
  });

  it("a designed piece keeps its price-file price in the order and carries its choices to WhatsApp", () => {
    const d = design({ pal: "blush", base: { sofa: "beige", back: "white", top: "white" } });
    const plain = resolve({ key: "decor:K-H1", qty: 1 })!; const made = resolve({ key: "decor:K-H1", qty: 1, studio: d })!;
    expect(made.unit).toBe(plain.unit);
    expect(made.detail[0]).toBe("الكنب بيج · ورد وردي بودري · متوسط · إضاءة دافية");
    expect(orderMessage([{ key: "decor:K-H1", qty: 1, studio: d }], { date: "", men: "", women: "" })).toContain("الكنب بيج · ورد وردي بودري");
  });

  it("a design saved with a package never changes the package price", () => {
    const deal = DEALS.find(x => x.section === "both")!; const key = `pkg:${deal.key}`;
    const d = design({ ids: { kosha: "K-H19", entrance: "E-A113" }, pal: "royal", look: "d3" });
    expect(orderTotals([{ key, qty: 1, look: "d3", studio: d }]).total).toBe(deal.total);
    const line = resolve({ key, qty: 1, look: "d3", studio: d })!;
    expect(line.detail[0]).toContain(`تنسيقك: ${designSummary(d)[0]}`);
    expect(designSummary(d)[0]).toBe("كوشة H19 (الكنب أبيض) · مدخل A113 (الخلفية أبيض) · ورد عنابي ملكي · متوسط · إضاءة دافية");
  });

  it("a stored design keeps only known values and existing pieces", () => {
    const d = parsePieceDesign({ ids: { kosha: "K-NOPE", entrance: "E-A113", table: "K-H1" }, pal: "neon", dens: "full", light: 5, base: { sofa: "black", top: "gold" } })!;
    expect(d).toEqual({ ids: { entrance: "E-A113" }, pal: "photo", dens: "full", light: "warm", base: { sofa: "white", back: "white", top: "gold" } });
    expect(parsePieceDesign("x")).toBeNull();
    expect(sanitize([{ key: "decor:K-H1", qty: 1, studio: { pal: "blush" } }])[0].studio?.pal).toBe("blush");
    expect(sanitize([{ key: "car:0", qty: 1, studio: { pal: "blush" } }])[0].studio).toBeUndefined();
  });
});
