import { describe, expect, it } from "vitest";
import { studioEnglish } from "./studioEn";
import * as schema from "@/lib/decor/schema";
import { COL } from "@/lib/decorStudio";

const AR = /[\u0600-\u06ff]/;
describe("studioEnglish", () => {
  it("leaves no Arabic in any studio option or colour name", () => {
    const labels = Object.entries(schema).filter(([k]) => k.startsWith("L_")).flatMap(([, v]) => Object.values(v as Record<string, string>));
    for (const s of [...labels, ...Object.values(COL).map(c => c.n)]) expect(studioEnglish(s), s).not.toMatch(AR);
  });
  it("translates built sentences phrase by phrase and keeps numbers", () => {
    expect(studioEnglish("حذف قوس 2")).toBe("Delete Arch 2");
    expect(studioEnglish("ارتفاع الخلفية: 260 سم")).not.toMatch(AR);
    expect(studioEnglish("ارتفاع الخلفية: 260 سم")).toContain("260");
  });
  it("uses the fallback for free text it cannot translate", () => {
    expect(studioEnglish("كوشة بتفاصيل خاصة من المزود", "Kosha design")).toBe("Kosha design");
  });
});
