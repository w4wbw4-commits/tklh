import { describe, expect, it } from "vitest";
import { DEALS } from "@/data/tklhCatalog.v2";
import * as source from "@/data/tklhCatalog.v2";
import { dealFor, dealTotal, dealsOf, resolveSlug, tenPercentRule } from "@/lib/packageDeals";
import { createPackage, grand, DEFAULT_EVENT } from "@/lib/tklhPackages";

const FOOT = { men: [13950, 20830, 31230], women: [25880, 34060, 50740], both: [29030, 44090, 71170] } as const;

describe("ready packages", () => {
  it("has 9 packages: 3 sections × الباقة 1 · 2 · 3", () => { expect(DEALS).toHaveLength(9); for (const s of ["men", "women", "both"] as const) expect(dealsOf(s).map(d => d.name)).toEqual(["الباقة 1", "الباقة 2", "الباقة 3"]); });
  it("package total is the sum of its base lines and matches the file totals", () => { for (const s of ["men", "women", "both"] as const) expect(dealsOf(s).map(dealTotal)).toEqual([...FOOT[s]]); for (const d of DEALS) expect(d.total).toBe(dealTotal(d)); });
  it("saving shown is the separate-services figure minus the package total", () => { for (const d of DEALS) expect(d.saving).toBe(d.separate - d.total); expect(dealFor("tklh", "men")).toMatchObject({ separate: 22830, saving: 2000 }); });
  it("the package page totals each package exactly at 100 guests per section", () => { for (const d of DEALS) expect(grand(createPackage(d.tier, { ...DEFAULT_EVENT, men: d.section === "women" ? 0 : 100, women: d.section === "men" ? 0 : 100 }))).toBe(d.total); });
  it("maps old tier slugs and the file keys", () => { expect(resolveSlug("basic")).toEqual({ tier: "basic" }); expect(resolveSlug("tklh")).toEqual({ tier: "tklh" }); expect(resolveSlug("premium")).toEqual({ tier: "premium" }); expect(resolveSlug("w-plus")).toEqual({ tier: "premium", section: "women" }); expect(resolveSlug("royal")).toEqual({ tier: "tklh", section: "both" }); expect(resolveSlug("gold")).toBeNull(); });
  it("ships sale prices only", () => { expect(JSON.stringify(source)).not.toMatch(/margin|cost|uplift/i); });
});

describe("10% rule (حنا لك تِكله)", () => {
  it("keeps the most expensive service at full price and takes 10% off every other, rounded to the nearest 10", () => {
    const r = tenPercentRule([{ service: "hall", price: 12420 }, { service: "photo", price: 2030 }, { service: "band", price: 4970 }]);
    expect(r.services).toEqual([{ service: "hall", full: 12420, discount: 0, charged: 12420 }, { service: "photo", full: 2030, discount: 200, charged: 1830 }, { service: "band", full: 4970, discount: 500, charged: 4470 }]);
    expect(r.total).toBe(18720); expect(r.discount).toBe(700);
  });
  it("counts all decor as one service", () => { const r = tenPercentRule([{ service: "decor", price: 7000 }, { service: "decor", price: 1100 }, { service: "photo", price: 5900 }]); expect(r.services).toEqual([{ service: "decor", full: 8100, discount: 0, charged: 8100 }, { service: "photo", full: 5900, discount: 590, charged: 5310 }]); });
  it("keeps a package full price and discounts the first added service: 3,110 becomes 2,800", () => {
    const r = tenPercentRule([{ service: "package", price: 44090, packageLine: true }, { service: "cars", price: 3110 }]);
    expect(r.services).toEqual([{ service: "cars", full: 3110, discount: 310, charged: 2800 }]);
    expect(r).toMatchObject({ packageTotal: 44090, discount: 310, total: 46890 });
  });
  it("discounts every added service with a package, keeping decor grouped", () => {
    const r = tenPercentRule([{ service: "package", price: 44090, packageLine: true }, { service: "cars", price: 3110 }, { service: "decor", price: 7000 }, { service: "decor", price: 1100 }]);
    expect(r.services).toEqual([{ service: "cars", full: 3110, discount: 310, charged: 2800 }, { service: "decor", full: 8100, discount: 810, charged: 7290 }]);
    expect(r).toMatchObject({ packageTotal: 44090, discount: 1120, total: 54180 });
  });
});
