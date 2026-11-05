import { describe, it, expect } from "vitest";
import { isOfferable, overlaps, partnerSectionsApply, type SearchDay } from "./searchAvailability.candidate";

const day = (p: Partial<SearchDay>): SearchDay => ({ vendor_id: "v", date: "2029-01-01", category: "hall", status: null, whole_day: false, busy: [], ...p });

describe("customer search availability (matches server rules)", () => {
  it("free day is offerable", () => expect(isOfferable(null, { category: "hall" })).toBe(true));
  it("venue men booking hides men and whole venue, keeps women", () => {
    const d = day({ status: "booked", men_status: "booked" });
    expect(isOfferable(d, { category: "hall", section: "men" })).toBe(false);
    expect(isOfferable(d, { category: "hall", section: "both" })).toBe(false);
    expect(isOfferable(d, { category: "hall", section: "women" })).toBe(true);
  });
  it("venue whole-day manual booking hides every section", () => {
    const d = day({ status: "booked" });
    for (const s of ["men", "women", "both"] as const) expect(isOfferable(d, { category: "hall", section: s })).toBe(false);
  });
  it("catering with a men-section row is one indivisible day", () => {
    const d = day({ category: "catering", status: "booked", men_status: "booked" });
    expect(isOfferable(d, { category: "catering", section: "women" })).toBe(false);
  });
  it("decor with a women-section row is one indivisible day", () => {
    const d = day({ category: "decor", status: "pending", women_status: "pending" });
    expect(isOfferable(d, { category: "decor", section: "men" })).toBe(false);
  });
  it("hourly partial day stays offerable without a time", () => {
    expect(isOfferable(day({ category: "photography", status: "booked", busy: [{ from: "18:00", to: "20:00" }] }), { category: "photography" })).toBe(true);
  });
  it("hourly overlapping time is hidden, non-overlapping kept", () => {
    const d = day({ category: "dj", status: "booked", busy: [{ from: "18:00", to: "20:00" }] });
    expect(isOfferable(d, { category: "dj", start: "18:30", end: "19:30" })).toBe(false);
    expect(isOfferable(d, { category: "dj", start: "20:00", end: "22:00" })).toBe(true);
    expect(isOfferable(d, { category: "dj", start: "14:00", end: "16:00" })).toBe(true);
  });
  it("hourly whole-day hold hides the day", () => {
    expect(isOfferable(day({ category: "cars", status: "blocked", whole_day: true }), { category: "cars" })).toBe(false);
  });
  it("touching ranges do not overlap", () => expect(overlaps([{ from: "10:00", to: "12:00" }], "12:00", "13:00")).toBe(false));
  it("partner sections only for venues", () => {
    expect(partnerSectionsApply("hall")).toBe(true);
    expect(partnerSectionsApply("catering")).toBe(false);
    expect(partnerSectionsApply("decor")).toBe(false);
  });
});

import { offerState } from "./searchAvailability.candidate";
describe("hourly three-state presentation (013)", () => {
  const d = (p: Partial<SearchDay>) => ({ vendor_id: "v", date: "x", category: "photography", status: null, whole_day: false, busy: [], ...p }) as SearchDay;
  it("no time chosen -> pending confirmation, never 'available'", () => expect(offerState(null, { category: "photography" })).toBe("pending_confirmation"));
  it("time chosen and free -> available", () => expect(offerState(d({ busy: [{ from: "18:00", to: "20:00" }] }), { category: "beauty", start: "10:00", end: "11:00" })).toBe("available"));
  it("open-ended manual slot blocks to end of day", () => expect(offerState(d({ busy: [{ from: "18:00", to: null }] }), { category: "cars", start: "22:00", end: "23:00" })).toBe("unavailable"));
  it("open-ended slot leaves earlier hours", () => expect(offerState(d({ busy: [{ from: "18:00", to: null }] }), { category: "dj", start: "15:00", end: "17:00" })).toBe("available"));
  it("whole-day hold -> unavailable", () => expect(offerState(d({ whole_day: true }), { category: "photography" })).toBe("unavailable"));
  it("venue unaffected", () => expect(offerState(null, { category: "hall", section: "men" })).toBe("available"));
});
