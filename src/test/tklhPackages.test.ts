import { describe, expect, it } from "vitest";
import { ALL_VENUES, CATALOG } from "@/data/tklhCatalog";
import { V2 } from "@/data/tklhCatalog.v2";
import { createPackage, grand, dayType, venueState, optionsFor, extras, deposit, paymentSchedule, weekdaySaving, svcTotal, clearLook, DEFAULT_EVENT } from "@/lib/tklhPackages";

describe("Catalog package pricing", () => {
  it("keeps the 65 decor codes and prices them from the price file", () => { expect(CATALOG.decor).toHaveLength(65); for (const x of CATALOG.decor) { expect(x.price).toBe(V2.decor[x.id].base); expect(x.solo).toBe(V2.decor[x.id].solo); expect(x.img).toBeTruthy(); } });
  it("shows the five active venues and keeps the two hidden ones in code", () => { expect(CATALOG.venues.map(v => v.id)).toEqual(["amsiya", "masina", "aseeb2", "kindah", "aseeb1"]); expect(ALL_VENUES.filter(v => v.active === false).map(v => v.id).sort()).toEqual(["amaken", "lumiere"]); });
  it("prices قاعة أمسية at 10,800 in a package and 12,420 alone, every day", () => { const v = CATALOG.venues[0]; expect(v).toMatchObject({ capMen: 300, capWomen: 250, area: "شرق الرياض", photosPending: true }); expect(v.price).toEqual({ mid: 10800, we: 10800, fri: 10800 }); expect(v.solo).toEqual({ mid: 12420, we: 12420, fri: 12420 }); });
  it("old tier slugs total the القسمين packages", () => { expect(grand(createPackage("basic"))).toBe(29030); expect(grand(createPackage("tklh"))).toBe(44090); expect(grand(createPackage("premium"))).toBe(71170); });
  it("classifies week days exactly", () => { expect(dayType("2026-11-19")).toBe("we"); expect(dayType("2026-11-20")).toBe("fri"); expect(dayType("2026-11-21")).toBe("we"); expect(dayType("2026-11-18")).toBe("mid"); });
  it("disables oversized halls", () => { expect(venueState(CATALOG.venues[1], { date: "2026-11-18", men: 130, women: 100, type: "زواج" }).ok).toBe(false); });
  it("applies the coverage rules: قهوجي لكل 300 رجل، صبّاب لكل 50، مقدمة ضيافة لكل 42 امرأة، ذبيحة لكل 20 رجل", () => {
    const q = (service: "hosp" | "dinner", key: string, men: number, women: number) => extras(service, { ...DEFAULT_EVENT, men, women }).find(x => x.key === key)?.quantity;
    expect(q("hosp", "qahwaji", 100, 0)).toBe(1); expect(q("hosp", "qahwaji", 301, 0)).toBe(2); expect(q("hosp", "sabbab", 100, 0)).toBe(2); expect(q("hosp", "sabbab", 101, 0)).toBe(3);
    expect(q("hosp", "hostess", 0, 100)).toBe(3); expect(q("hosp", "hostess", 0, 84)).toBe(2); expect(q("dinner", "cook", 100, 0)).toBe(5); expect(q("dinner", "buffetW", 0, 100)).toBe(100);
  });
  it("calculates quantities, removals and the unchanged deposit", () => { const s = createPackage("basic"); expect(svcTotal("dinner", s)).toBe(700 + 1700); s.quantities.cook = 12; expect(svcTotal("dinner", s)).toBe(12 * 140 + 1700); s.services = s.services.filter(x => x !== "dinner"); expect(svcTotal("dinner", s)).toBe(0); expect(deposit(48360)).toBe(10000); expect(deposit(29030)).toBe(6000); const p = paymentSchedule(87500); expect(p.first + p.month + p.week).toBe(87500); });
  it("filters event-specific items", () => { const s = createPackage("basic"); expect(optionsFor("entrance", s).some(o => o.id === "E-A109")).toBe(false); expect(optionsFor("table", s).some(o => o.id === "R-H1111")).toBe(false); s.event.type = "حفلات تخرج"; expect(optionsFor("entrance", s).some(o => o.id === "E-A109")).toBe(true); });
  it("offers 5 men and 3 women photography packages at file prices", () => { const s = createPackage("basic"); expect(optionsFor("photoM", s).map(o => o.cost)).toEqual([1760, 3510, 4050, 6750, 8100]); expect(optionsFor("photoW", s).map(o => o.cost)).toEqual([5130, 7430, 13500]); });
  it("prices a car per day, and with a driver by the with-driver price", () => { const s = createPackage("basic"); s.selections.car = "car2"; s.services.push("cars"); expect(optionsFor("car", s)).toHaveLength(19); expect(svcTotal("cars", s)).toBe(2300); s.selections._ex.driver = true; expect(svcTotal("cars", s)).toBe(3110); });
  it("prices decor by its pieces once the package look is changed", () => { const s = createPackage("basic"); expect(svcTotal("decor", s)).toBe(7710); s.selections = clearLook(s.selections); expect(s.selections.look).toBeNull(); expect(svcTotal("decor", s)).toBe(1220 + 810 + 950 + 4730); });
  it("has no weekday saving on the packages venue and 2000 on منتجع ماسينا", () => { const s = createPackage("basic"); expect(weekdaySaving(s)).toBeNull(); s.selections.hall = "masina"; expect(weekdaySaving(s)).toMatchObject({ date: "2026-11-18", saving: 2000 }); });
});
