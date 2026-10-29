import { describe, expect, it } from "vitest";
import { computeQuote, readDesign, requirements, stemsFor } from "../../core/quote.ts";
import { DESIGN, VENDOR, OTHER_VENDOR, item } from "../fixtures.ts";

const design = readDesign(JSON.parse(JSON.stringify(DESIGN)))!;
const base = item({ kind: "base", variant: "K-H20", unit_price: 6080, includes: {
  stage: { variant: "royal", max_width_cm: 800 }, floor: { variant: "marble" }, sofa: { variant: "royal", material: "velvet" },
  backdrop: { variant: "curtains" }, arch: { variant: "round", count: 1 }, flower: { variant: "mixed", stems: 200 },
} });
const inventory = [
  base,
  item({ kind: "prop", variant: "candles", unit_price: 150, quantity: 6 }),
  item({ kind: "flower", variant: "hydrangea", unit_price: 18, colors: ["blue", "white"], unit: "stem", quantity: 400 }),
  item({ kind: "lighting", variant: "accent", unit_price: 900 }),
];

describe("server quote", () => {
  it("rejects malformed stored designs", () => {
    expect(readDesign({ ...DESIGN, stage: { ...DESIGN.stage, width: 99999 } })).toBeNull();
    expect(readDesign({ ...DESIGN, version: 1 })).toBeNull();
    expect(readDesign({ ...DESIGN, flowers: { ...DESIGN.flowers, groups: [{ ...DESIGN.flowers.groups[0], colors: [] }] } })).toBeNull();
  });
  it("prices only from the partner's inventory and includes what the base covers", () => {
    const q = computeQuote({ design, vendorId: VENDOR, eventDate: "2026-11-19", available: true, inventory, now: new Date(0) });
    const by = Object.fromEntries(q.lines.map(l => [l.key, l]));
    expect(by.stage.status).toBe("included");
    expect(by.sofa.status).toBe("included");
    expect(by["prop.prop-1"]).toMatchObject({ status: "priced", amount: 150 });
    const stems = stemsFor(design.flowers.groups[1], 800, true);
    expect(by["flowers.g2"]).toMatchObject({ status: "priced", qty: stems, amount: stems * 18 });
    expect(by.lighting.amount).toBe(900);
    expect(q.basePrice).toBe(6080);
    expect(q.complete).toBe(true);
    expect(q.total).toBe(6080 + 300 + stems * 18 + 900);
    expect(q.requiresCoordinatorConfirmation).toBe(true);
  });
  it("never returns a total when something is missing, short, or the partner is booked", () => {
    const noLight = inventory.filter(i => (i as { kind: string }).kind !== "lighting");
    const q1 = computeQuote({ design, vendorId: VENDOR, eventDate: "d", available: true, inventory: noLight });
    expect(q1.lines.find(l => l.key === "lighting")?.status).toBe("missing");
    expect(q1.total).toBeNull();
    const fewCandles = inventory.map(i => ((i as { variant: string }).variant === "candles" ? { ...(i as object), quantity: 1 } : i)) as never[];
    const q2 = computeQuote({ design, vendorId: VENDOR, eventDate: "d", available: true, inventory: fewCandles });
    expect(q2.lines.filter(l => l.status === "short")).toHaveLength(1);
    expect(q2.total).toBeNull();
    const q3 = computeQuote({ design, vendorId: VENDOR, eventDate: "d", available: false, inventory });
    expect(q3.complete).toBe(false);
    expect(q3.total).toBeNull();
  });
  it("ignores another partner's inventory and inactive items", () => {
    const foreign = inventory.map(i => ({ ...(i as object), vendor_id: OTHER_VENDOR })) as never[];
    const q = computeQuote({ design, vendorId: VENDOR, eventDate: "d", available: true, inventory: foreign });
    expect(q.basePrice).toBeNull();
    expect(q.total).toBeNull();
    const inactive = computeQuote({ design, vendorId: VENDOR, eventDate: "d", available: true, inventory: inventory.map(i => ({ ...(i as object), active: false })) as never[] });
    expect(inactive.lines.every(l => l.status === "missing")).toBe(true);
  });
  it("rejects items whose dimensions do not fit, and colours not stocked", () => {
    const wide = { ...design, stage: { ...design.stage, width: 1000 } };
    const q = computeQuote({ design: wide, vendorId: VENDOR, eventDate: "d", available: true, inventory });
    expect(q.lines.find(l => l.key === "stage")?.status).toBe("missing");
    const pink = { ...design, flowers: { ...design.flowers, groups: [design.flowers.groups[0], { ...design.flowers.groups[1], colors: ["fuchsia"] }] } };
    expect(computeQuote({ design: pink, vendorId: VENDOR, eventDate: "d", available: true, inventory }).lines.find(l => l.key === "flowers.g2")?.status).toBe("missing");
  });
  it("lists one requirement per object in the design", () => {
    expect(requirements(design).map(r => r.key)).toEqual(["stage", "floor", "backdrop", "arch.arch-1", "sofa", "prop.prop-1", "prop.prop-2", "flowers.g1", "flowers.g2", "lighting"]);
  });
});
