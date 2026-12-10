import { describe, expect, it } from "vitest";
import { PROFILES } from "@/design/occasions";
import { bandsOf, clampGuests, guestCap, occasionResult, toggleDetail, usesPriceFile } from "./occasion";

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
  it("keeps the site's wedding bands", () => {
    expect(bandsOf("wedding").map(b => b.key)).toEqual(["under_50", "50_75", "75_100", "100_150", "over_150"]);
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
