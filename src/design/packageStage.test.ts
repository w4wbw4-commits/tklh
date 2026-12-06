import { describe, expect, it } from "vitest";
import { SECTIONS, dealsOf, isLine } from "@/lib/packageDeals";
import { DECOR_LOOKS, SECTION_LOOKS, lookByName, lookLineName, looksOf } from "./decorLooks";
import { PACKAGE_NAMES, splitLine } from "./packageNames";

const lines = SECTIONS.flatMap(dealsOf).flatMap(d => d.lines.filter(isLine).map(l => ({ d, l })));

describe("package window texts", () => {
  it("names the packages by number without touching stored names", () => {
    expect(PACKAGE_NAMES).toEqual({ basic: ["الباقة 1", "Package 1"], tklh: ["الباقة 2", "Package 2"], premium: ["الباقة 3", "Package 3"] });
  });
  it("splits every package line into name and detail without losing a word", () => {
    for (const { l } of lines) for (const text of [l.name, l.nameEn]) {
      const { name, detail } = splitLine(text);
      expect(name.length).toBeGreaterThan(0);
      expect(text.startsWith(name)).toBe(true);
      expect(text.endsWith(detail)).toBe(true);
      expect(name.length + detail.length).toBeLessThanOrEqual(text.length);
    }
  });
});

describe("decor looks", () => {
  it("offers the approved three looks per section and none for men", () => {
    expect(SECTION_LOOKS).toEqual({ men: [], women: ["d6", "d2", "d7"], both: ["d5", "d3", "d1"] });
    expect(looksOf("women").map(l => l.name)).toEqual(["دوائر الموف", "مصابيح العنّاب", "أقواس العاج"]);
    expect(looksOf("both").map(l => l.name)).toEqual(["سرب الطيور", "ستائر الزيتون", "فروع الورد"]);
  });
  it("finds each package's own look among its section's looks and writes its line name as the price file does", () => {
    for (const { d, l } of lines.filter(x => x.l.look)) {
      const look = lookByName(l.look);
      expect(look && SECTION_LOOKS[d.section].includes(look.id)).toBe(true);
      expect(l.name.startsWith(lookLineName(look!)[0])).toBe(true);
      expect(l.nameEn.startsWith(lookLineName(look!)[1])).toBe(true);
    }
    expect(lines.filter(x => x.l.look && x.d.section === "men")).toHaveLength(0);
  });
  it("keeps detail stops in file order, with no d7-4", () => {
    for (const look of DECOR_LOOKS) expect(look.stops.map(s => s.file)).toEqual([...look.stops.map(s => s.file)].sort((a, b) => a - b));
    expect(DECOR_LOOKS.find(l => l.id === "d7")!.stops.map(s => s.file)).toEqual([1, 2, 3, 5, 6]);
  });
});
