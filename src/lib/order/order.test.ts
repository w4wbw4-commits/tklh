import { describe, expect, it } from "vitest";
import { orderMessage, orderTotals, putLine, resolve, sanitize, toDigits, type CartLine } from "./order";

const VENUE: CartLine = { key: "venue:amsiya", qty: 1 };
const KOSHA: CartLine = { key: "decor:K-H1", qty: 1 };
const BAND: CartLine = { key: "band:b10", qty: 1 };

describe("the order", () => {
  it("venue + kosha + band: only the cheaper two get 10% off, rounded to the nearest 10", () => {
    const t = orderTotals([KOSHA, VENUE, BAND]);
    expect(t.groups.map(g => [g.cat, g.full, g.discount])).toEqual([["venue", 12420, 0], ["band", 4970, 500], ["decor", 2340, 230]]);
    expect(t).toMatchObject({ sub: 19730, discount: 730, total: 19000 });
  });
  it("the WhatsApp text shows the same numbers and no name", () => {
    const text = orderMessage([KOSHA, VENUE, BAND], { date: "2026-12-22", men: "150", women: "120" });
    expect(text).toContain("المجموع: 19,730 ريال"); expect(text).toContain("خصم حنا لك تِكله: 730 ريال"); expect(text).toContain("الإجمالي: 19,000 ريال");
    expect(text).toContain("التاريخ: 2026-12-22"); expect(text).toContain("الضيوف: 150 رجل و120 امرأة"); expect(text).not.toMatch(/الاسم|name/i);
    expect(orderMessage([KOSHA], { date: "", men: "", women: "" }, false)).not.toMatch(/[\u0600-\u06FF]/);
  });
  it("all decor counts as one service", () => {
    const t = orderTotals([KOSHA, { key: "decor:E-A107", qty: 1 }, { key: "photo:m1", qty: 1 }]);
    expect(t.groups.map(g => [g.cat, g.full, g.discount])).toEqual([["decor", 3670, 0], ["photo", 2030, 200]]);
  });
  it("a package line is never discounted and comes first", () => {
    const t = orderTotals([BAND, { key: "pkg:m-tklh", qty: 1 }]);
    expect(t.groups[0]).toMatchObject({ cat: "pkg", full: 20830, discount: 0 }); expect(t.sub).toBe(20830 + 4970);
  });
  it("package plus G-Class discounts the car to 2,800 and shares that total with WhatsApp", () => {
    const lines: CartLine[] = [{ key: "pkg:royal", qty: 1 }, { key: "car:0", qty: 1 }];
    const t = orderTotals(lines);
    expect(t.groups.find(g => g.cat === "car")).toMatchObject({ full: 3110, discount: 310 });
    expect(t).toMatchObject({ sub: 47200, discount: 310, total: 46890 });
    const text = orderMessage(lines, { date: "", men: "", women: "" });
    expect(text).toContain("الإجمالي: 46,890 ريال");
  });
  it("keeps one venue, one car, one package and one photography package per section", () => {
    let lines = putLine([VENUE], { key: "venue:kindah", qty: 1 }); expect(lines.map(l => l.key)).toEqual(["venue:kindah"]);
    lines = putLine(putLine(lines, { key: "photo:m1", qty: 1 }), { key: "photo:w2", qty: 1 }); lines = putLine(lines, { key: "photo:m3", qty: 1 });
    expect(lines.map(l => l.key)).toEqual(["venue:kindah", "photo:w2", "photo:m3"]);
    lines = putLine(putLine(lines, { key: "car:0", qty: 2 }), { key: "car:1", qty: 1 }); expect(lines.filter(l => l.key.startsWith("car:"))).toHaveLength(1);
    lines = putLine(putLine(lines, { key: "pkg:m-basic", qty: 1 }), { key: "pkg:w-plus", qty: 1 }); expect(lines.filter(l => l.key.startsWith("pkg:")).map(l => l.key)).toEqual(["pkg:w-plus"]);
  });
  it("reads prices from the price file: venue by day, car with or without a driver per day", () => {
    expect(resolve({ key: "venue:masina", qty: 1 }, "mid")?.unit).toBe(14950); expect(resolve({ key: "venue:masina", qty: 1 }, "fri")?.unit).toBe(17250);
    expect(resolve({ key: "car:0", qty: 3 })).toMatchObject({ unit: 3110, qty: 3 }); expect(resolve({ key: "car:0", qty: 1, driver: true })?.unit).toBe(3580);
    expect(resolve({ key: "car:0", qty: 30 })?.qty).toBe(7);
  });
  it("drops stored lines that are not in the price file and never keeps extra fields", () => {
    const lines = sanitize([{ key: "decor:K-H1", qty: 1, name: "x", phone: "0500000000" }, { key: "decor:nope", qty: 1 }, { key: 5 }, null, { key: "hosp:sabbab", qty: "4" }]);
    expect(lines).toEqual([{ key: "decor:K-H1", qty: 1 }, { key: "hosp:sabbab", qty: 4 }]); expect(sanitize("x")).toEqual([]);
  });
  it("converts Arabic digits", () => { expect(toDigits("١٥٠")).toBe("150"); });
});
