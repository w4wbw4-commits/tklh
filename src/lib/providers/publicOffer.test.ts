import { describe, expect, it } from "vitest";
import { ALL_VENUES, CATALOG } from "@/data/tklhCatalog";
import { enquiryText, providerOffer, stripContacts } from "./publicOffer";

const hall = (business_name: string, category = "hall") => ({ business_name, category });

describe("public provider page", () => {
  it("each of the five price-file venues, by its exact name, shows the price-file sale price", () => {
    const expected: Record<string, [string, number, number, number]> = {
      "قاعة أمسية أحلى الليالي": ["venue:amsiya", 12420, 12420, 12420],
      "منتجع ماسينا": ["venue:masina", 14950, 17250, 17250],
      "عسيب نجد · القاعة الثانية": ["venue:aseeb2", 23000, 23000, 23000],
      "منتجع كندة": ["venue:kindah", 27600, 34500, 34500],
      "عسيب نجد · القاعة الأولى": ["venue:aseeb1", 39100, 39100, 39100],
    };
    expect(CATALOG.venues.map(v => v.name).sort()).toEqual(Object.keys(expected).sort());
    for (const [name, [key, mid, we, fri]] of Object.entries(expected)) {
      const offer = providerOffer(hall(`  ${name} `))!;
      expect(offer.key).toBe(key);
      expect(offer.days).toEqual({ mid, we, fri });
      expect(offer.item.unit).toBe(mid);
    }
  });

  it("a similar name is not a match: no price and nothing to add", () => {
    for (const name of ["قاعة الأمسية الذهبية", "ماسينا", "منتجع ماسينا 2", "قاعة تكله", ""]) expect(providerOffer(hall(name)), name).toBeNull();
  });

  it("a provider that is not a venue never matches, whatever its name", () => {
    expect(providerOffer(hall("منتجع ماسينا", "decor"))).toBeNull();
  });

  it("hidden venues never match", () => {
    const hidden = ALL_VENUES.filter(v => !v.active);
    expect(hidden.length).toBeGreaterThan(0);
    for (const v of hidden) {
      expect(providerOffer(hall(v.name)), v.name).toBeNull();
      expect(providerOffer(hall(v.name), ALL_VENUES), v.name).toBeNull();
    }
  });

  it("phone numbers, e-mails and links are removed from provider text; guest counts stay", () => {
    expect(stripContacts("للحجز 0530466460 أو a.b@mail.com")).toBe("للحجز أو");
    expect(stripContacts("اتصل +966 53 046 6460")).toBe("اتصل");
    expect(stripContacts("واتساب ٠٥٣٠٤٦٦٤٦٠ https://wa.me/966530466460")).toBe("واتساب");
    expect(stripContacts("تتسع ل 300 رجال و200 نساء")).toBe("تتسع ل 300 رجال و200 نساء");
  });

  it("the enquiry text holds the provider name only", () => {
    expect(enquiryText(" قاعة تكله ", true)).toBe("السلام عليكم، أبي أسأل عن توفر قاعة تكله في تاريخ زواجي");
  });
});
