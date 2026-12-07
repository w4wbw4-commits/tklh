import { describe, expect, it } from "vitest";
import { DEALS } from "@/data/tklhCatalog.v2";
import { buildRequest, checkContact, checkReview, EMPTY_CONTACT, hasVenue, isLocationLink, normalizePhone, packageDeal, parseRequest, requestDetails, requestMessage } from "@/lib/order/request";
import type { CartLine } from "@/lib/order/order";

const both1 = DEALS.find(d => d.section === "both" && d.tier === "basic");
if (!both1) throw new Error("The approved both-sections package 1 must exist");
const pkgLines: CartLine[] = [{ key: `pkg:${both1.key}`, qty: 1 }];
const svcLines: CartLine[] = [{ key: "band:b10", qty: 1 }, { key: "photo:m1", qty: 1 }];
const form = { date: "2027-01-14", men: "100", women: "١٠٠" };
const contact = { ...EMPTY_CONTACT, name: "محمد العتيبي", phone: "0551234567", consent: true, location: "https://maps.app.goo.gl/abc123" };

describe("«ثبّت طلبك» request", () => {
  it("deposit keeps the existing rule: 20% rounded up to the next 500 (الباقة 1 للقسمين shows 6,000)", () => {
    expect(both1.total).toBe(29030);
    expect(buildRequest(pkgLines, form, contact.name, "2026-12-07T00:00:00.000Z", "TK-26-AB12").deposit).toBe(6000);
  });
  it("accepts a Saudi mobile in every written form and refuses anything else", () => {
    expect(normalizePhone("٠٥٥ ١٢٣ ٤٥٦٧")).toBe("0551234567");
    expect(normalizePhone("+966 55 123 4567")).toBe("0551234567");
    expect(normalizePhone("551234567")).toBe("0551234567");
    expect(normalizePhone("0451234567")).toBe("");
    expect(normalizePhone("055123456")).toBe("");
  });
  it("blocks a missing or past date and an empty guest count", () => {
    const now = new Date("2026-12-07T09:00:00");
    expect(checkReview({ date: "", men: "100", women: "" }, now).date).toBe("date");
    expect(checkReview({ date: "2026-12-06", men: "100", women: "" }, now).date).toBe("pastDate");
    expect(checkReview({ date: "2026-12-07", men: "", women: "٠" }, now)).toEqual({ guests: "guests" });
    expect(checkReview(form, now)).toEqual({});
  });
  it("blocks sending without consent, a name or a valid mobile", () => {
    expect(checkContact({ ...contact, consent: false }, pkgLines)).toEqual({ consent: "consent" });
    expect(checkContact({ ...contact, phone: "12345" }, pkgLines)).toEqual({ phone: "phone" });
    expect(checkContact({ ...contact, name: " م " }, pkgLines)).toEqual({ name: "name" });
  });
  it("asks for the event location only when the order has no hall and no package", () => {
    expect(hasVenue(pkgLines)).toBe(true);
    expect(checkContact({ ...contact, location: "" }, pkgLines)).toEqual({});
    expect(checkContact({ ...contact, location: "" }, svcLines)).toEqual({ location: "locEmpty" });
    expect(checkContact({ ...contact, location: "maps.google.com/x" }, svcLines)).toEqual({ location: "locLink" });
    expect(isLocationLink("http://maps.google.com/x")).toBe(false);
    expect(checkContact(contact, svcLines)).toEqual({});
  });
  it("routes a package order to the package table's tier and a services order to none", () => {
    expect(packageDeal(pkgLines)?.tier).toBe("basic");
    expect(packageDeal(svcLines)).toBeUndefined();
  });
  it("keeps name, phone and location out of the WhatsApp text and of the copy on the device", () => {
    const req = buildRequest(svcLines, form, contact.name, "2026-12-07T00:00:00.000Z", "1A2B3C4D");
    for (const text of [requestMessage(req, true), requestMessage(req, false), JSON.stringify(parseRequest(JSON.parse(JSON.stringify({ ...req, phone: contact.phone, location: contact.location }))))]) {
      expect(text).not.toContain("0551234567"); expect(text).not.toContain("العتيبي"); expect(text).not.toContain("maps.app");
    }
    expect(requestMessage(req, true)).toContain("1A2B3C4D");
    expect(parseRequest(req)?.firstName).toBe("محمد");
  });
  it("saves the extra fields inside the JSON, with the location only for an order without a hall", () => {
    const at = "2026-12-07T00:00:00.000Z";
    const svc = requestDetails(svcLines, buildRequest(svcLines, form, contact.name, at, "1A2B3C4D"), { ...contact, time: "eve" }, "ar");
    expect(svc).toMatchObject({ kind: "order", contact_time: "eve", consent: true, consent_at: at, location: contact.location, menGuests: 100, womenGuests: 100 });
    expect(svc.total).toBe(svc.subtotal - svc.discount);
    const pkg = requestDetails(pkgLines, buildRequest(pkgLines, form, contact.name, at, "TK-26-AB12"), contact, "ar");
    expect(pkg).not.toHaveProperty("location");
    expect(pkg.total).toBe(29030);
  });
});
