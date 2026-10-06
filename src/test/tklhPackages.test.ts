import { describe, expect, it } from "vitest";
import { CATALOG } from "@/data/tklhCatalog";
import { createPackage, grand, dayType, venueState, optionsFor, deposit, paymentSchedule, weekdaySaving, svcTotal } from "@/lib/tklhPackages";

describe("Catalog package pricing", () => {
  it("preserves the exact supplied catalog", () => { expect(CATALOG.decor).toHaveLength(65); expect(CATALOG.venues).toHaveLength(6); });
  it("matches all three acceptance totals", () => { expect(grand(createPackage("basic"))).toBe(48360); expect(grand(createPackage("tklh"))).toBe(87500); expect(grand(createPackage("premium"))).toBe(56860); });
  it("classifies week days exactly", () => { expect(dayType("2026-11-19")).toBe("we"); expect(dayType("2026-11-20")).toBe("fri"); expect(dayType("2026-11-21")).toBe("we"); expect(dayType("2026-11-18")).toBe("mid"); });
  it("disables null-day prices and oversized halls", () => { const lumiere = CATALOG.venues.find(v => v.id === "lumiere"); if (!lumiere) throw new Error("missing hall"); expect(venueState(lumiere, createPackage("basic").event).ok).toBe(false); expect(venueState(CATALOG.venues[0], { date: "2026-11-18", men: 130, women: 100, type: "زواج" }).ok).toBe(false); });
  it("calculates quantities, removals and deposit without adding margin", () => { const s = createPackage("basic"); s.selections.dinner = "sheep"; s.quantities.sheep = 12; expect(svcTotal("dinner", s)).toBe(2880); s.services = s.services.filter(s => s !== "dinner"); expect(svcTotal("dinner", s)).toBe(0); expect(deposit(48360)).toBe(10000); const p = paymentSchedule(87500); expect(p.first + p.month + p.week).toBe(87500); });
  it("filters event-specific items", () => { const s = createPackage("basic"); expect(optionsFor("entrance", s).some(o => o.id === "E-A109")).toBe(false); expect(optionsFor("table", s).some(o => o.id === "R-H1111")).toBe(false); s.event.type = "حفلات تخرج"; expect(optionsFor("entrance", s).some(o => o.id === "E-A109")).toBe(true); });
  it("suggests Wednesday with 2000 savings", () => { expect(weekdaySaving(createPackage("basic"))).toMatchObject({ date: "2026-11-18", saving: 2000 }); });
});