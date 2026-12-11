import { describe, expect, it } from "vitest";
import { PROFILES } from "@/design/occasions";
import { bandsOf, clampGuests, guestCap, occasionResult, pickRange, rangeOf, toggleDetail, usesPriceFile } from "./occasion";

describe("planner per occasion", () => {
  it("gives a birthday its own budget bands", () => {
    expect(bandsOf("birthday").map(b => b.label[0])).toEqual(["أقل من 3 آلاف", "3 – 5 آلاف", "5 – 10 آلاف", "10 – 20 ألف", "أكثر من 20 ألف"]);
  });
  it("takes conferences up to «أكثر من 500 ألف»", () => {
    expect(bandsOf("conference").map(b => b.label[0])).toEqual(["أقل من 50 ألف", "50 – 100 ألف", "100 – 250 ألف", "250 – 500 ألف", "أكثر من 500 ألف"]);
  });
  it("words the malka, graduation and other bands like the model", () => {
    expect(bandsOf("malka").map(b => b.label[0])).toEqual(["5 – 10 آلاف", "10 – 20 ألف", "20 – 30 ألف", "30 – 50 ألف", "50 – 70 ألف"]);
    expect(bandsOf("graduation")[0].label[0]).toBe("أقل من 5 آلاف");
    expect(bandsOf("other").map(b => b.label[0])).toEqual(["أقل من 10 آلاف", "10 – 25 ألف", "25 – 50 ألف", "50 – 100 ألف", "أكثر من 100 ألف"]);
  });
  it("gives weddings the model's seven bands (Omar, 11 Dec 2026)", () => {
    expect(bandsOf("wedding").map(b => b.label[0])).toEqual(["أقل من 50 ألف", "50 – 70 ألف", "70 – 90 ألف", "90 – 110 ألف", "110 – 130 ألف", "130 – 150 ألف", "أكثر من 150 ألف"]);
    expect(bandsOf("wedding").map(b => b.max)).toEqual([50000, 70000, 90000, 110000, 130000, 150000, null]);
  });
  it("offers the model's quick guest ranges under each wedding counter", () => {
    expect(PROFILES.wedding.ranges.map(r => r.label[0])).toEqual(["حتى 50", "50 – 100", "100 – 150", "150 – 200", "200 – 250", "250 – 300", "300 – 400", "400 – 500", "أكثر من 500"]);
  });
  it("sets the counter from a quick range and marks the range a typed count falls in", () => {
    expect(pickRange("wedding", "g3", 0)).toBe(200); expect(rangeOf("wedding", 200)).toBe("g3"); expect(rangeOf("wedding", 150)).toBe("g2");
    expect(pickRange("wedding", "gm", 200)).toBe(600); expect(rangeOf("wedding", 900)).toBe("gm");
    expect(pickRange("wedding", "g3", 200)).toBe(0); expect(rangeOf("wedding", 0)).toBe("");
  });
  it("keeps a malka's quick ranges inside its 250 limit", () => {
    expect(Math.max(...PROFILES.malka.ranges.map(r => r.value))).toBe(250); expect(PROFILES.malka.ranges.some(r => r.open)).toBe(false);
  });
  it("splits men and women only for weddings and malka", () => {
    expect(Object.entries(PROFILES).filter(([, p]) => p.split).map(([k]) => k).sort()).toEqual(["engagement", "malka", "wedding"]);
  });
  it("limits a malka to 250 per section, 500 in total", () => {
    expect(guestCap("malka", true)).toBe(250); expect(guestCap("malka", false)).toBe(500);
    expect(clampGuests(900, guestCap("malka", true))).toBe(250);
  });
  it("uses each occasion's slider scale and step", () => {
    expect([PROFILES.birthday.gmax, PROFILES.birthday.step, PROFILES.birthday.cap]).toEqual([200, 5, 1000]);
    expect([PROFILES.conference.gmax, PROFILES.conference.step, PROFILES.conference.cap]).toEqual([3000, 50, 20000]);
    expect([PROFILES.wedding.gmax, PROFILES.wedding.step, PROFILES.wedding.cap]).toEqual([1000, 10, 5000]);
  });
  it("draws tables for birthday, newborn and other, rows for conference and graduation", () => {
    expect(["birthday", "newborn", "other"].map(k => PROFILES[k as "birthday"].seat)).toEqual(["tables", "tables", "tables"]);
    expect(["conference", "graduation"].map(k => PROFILES[k as "birthday"].seat)).toEqual(["theatre", "theatre"]);
  });
  it("lets «تحتاج كمان» hold several choices and the other groups one", () => {
    let d = toggleDetail({}, "need", "بث مباشر", true); d = toggleDetail(d, "need", "ترجمة فورية", true);
    expect(d.need).toEqual(["بث مباشر", "ترجمة فورية"]);
    d = toggleDetail(d, "kind", "مؤتمر"); d = toggleDetail(d, "kind", "معرض"); expect(d.kind).toEqual(["معرض"]);
    expect(toggleDetail(d, "kind", "معرض").kind).toBeUndefined();
  });
  it("never shows a wedding price on another occasion", () => {
    expect(usesPriceFile("wedding")).toBe(true);
    for (const t of ["malka", "engagement", "conference", "birthday", "newborn", "graduation", "other"] as const) {
      const r = occasionResult(t, ["photography", "hospitality"], () => 5000);
      expect(r.lines.every(l => l.price === null)).toBe(true); expect(r.total).toBeNull();
    }
  });
  it("leaves an unpriced service out of the total", () => {
    const r = occasionResult("wedding", ["photography", "oud"], key => (key === "photography" ? 4000 : null));
    expect(r.total).toBe(4000); expect(r.lines[1].price).toBeNull();
  });
});

// R9 (Omar, 11 Dec 2026)
import { extraAsks, perGuest, sameServices } from "./occasion";
import { needsInterestForm, catalogServices } from "@/components/tekillah/wizard/catalogServices";
import { CATEGORIES } from "@/components/tekillah/wizard/journeyData";
import { computePackage } from "@/lib/matching/ranking";
import { grand, svcTotal } from "@/lib/tklhPackages";
describe("R9 planner rules", () => {
  it("a wedding offers the model's 10 services and malka its 8", () => {
    expect(CATEGORIES.wedding.map(c => c.ar)).toEqual(["قاعة", "ضيافة", "عشاء", "تصوير", "تنسيق وديكور", "فرقة رجال", "شاشات وصوتيات", "تأجير سيارات", "ركن عطور وعود", "ركن قهوة مختصة"]);
    expect(CATEGORIES.malka).toHaveLength(8);
  });
  it("services without a price ride along as extra requests and never decide the ending or the total", () => {
    const picked = ["hall", "dinner", "oud", "specialty", "other"];
    expect(needsInterestForm(picked)).toBe(false);
    expect(catalogServices(picked)).toEqual(["hall", "dinner"]);
    expect(extraAsks("wedding", picked).map(c => c.ar)).toEqual(["ركن عطور وعود", "ركن قهوة مختصة"]);
    expect(needsInterestForm(["oud"])).toBe(true);
  });
  it("only the picked services appear: no band unless the visitor picked it", () => {
    const event = { date: "2026-12-24", men: 300, women: 250, type: "زواج" };
    const s = computePackage("tklh", event, null, ["hall", "decor", "dinner", "hosp", "photo"]);
    expect(s.services).toEqual(["hall", "decor", "dinner", "hosp", "photo"]);
    expect(svcTotal("band", s)).toBe(0);
    expect(grand(s)).toBe(["hall", "decor", "dinner", "hosp", "photo"].reduce((n, x) => n + svcTotal(x as "hall", s), 0));
  });
  it("the per-guest figure is the total divided by the guests, for weddings only", () => {
    expect(perGuest("wedding", 89910, 350)).toBe(257);
    expect(perGuest("birthday", 89910, 350)).toBeNull();
    expect(perGuest("wedding", 89910, 0)).toBeNull();
  });
  it("compares services whatever the order", () => { expect(sameServices(["a", "b"], ["b", "a"])).toBe(true); expect(sameServices(["a"], ["a", "b"])).toBe(false); });
});
