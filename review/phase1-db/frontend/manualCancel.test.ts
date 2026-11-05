import { describe, expect, it, vi } from "vitest";
vi.mock("@/domain/client", () => ({ db: { rpc: () => Promise.resolve({ error: null }) } }));
import { manualEntries } from "../app-overlay/src/domain/availability/manualCancel";

const V = "v1", D = "2030-03-20";
const note = (m: object) => JSON.stringify({ kind: "manual", ...m });

describe("partner calendar: explicit booking vs closure actions", () => {
  it("men booking + women closure on the same day -> two separate, explicit records", () => {
    const e = manualEntries({ vendor_id: V, date: D, status: "booked", men_status: "booked", women_status: "blocked",
      note: note({ section: "men", invoice_number: "INV-1" }) });
    expect(e.map((x) => [x.kind, x.section, x.action.fn])).toEqual([
      ["booking", "men", "cancel_manual_booking_entry"], ["closure", "women", "remove_manual_closure"]]);
    expect(e[0].action.args).toMatchObject({ _section: "men", _invoice_number: "INV-1" });
    expect(e[1].action.args).toEqual({ _vendor_id: V, _date: D, _section: "women" });
  });
  it("whole-venue booking -> one booking record, day-level", () => {
    const e = manualEntries({ vendor_id: V, date: D, status: "booked", note: note({ invoice_number: "INV-2" }) });
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ kind: "booking", section: null, action: { args: { _section: null, _invoice_number: "INV-2" } } });
  });
  it("whole-day closure -> only a closure removal, never an invoice", () => {
    const e = manualEntries({ vendor_id: V, date: D, status: "blocked", note: null });
    expect(e).toEqual([expect.objectContaining({ kind: "closure", section: null, action: { fn: "remove_manual_closure", args: { _vendor_id: V, _date: D, _section: null } } })]);
  });
  it("hourly: one record per slot, each with its own invoice", () => {
    const e = manualEntries({ vendor_id: V, date: D, status: "booked",
      note: note({ slots: [{ from: "10:00", to: "12:00", invoice_number: "A" }, { from: "14:00", to: "16:00", invoice_number: "B" }] }) });
    expect(e.map((x) => [x.slot?.from, x.invoice])).toEqual([["10:00", "A"], ["14:00", "B"]]);
  });
  it("legacy slot without end time stays cancellable and is labelled as such (to = null)", () => {
    const e = manualEntries({ vendor_id: V, date: D, status: "booked", note: note({ slots: [{ from: "18:00" }], invoice_number: "L1" }) });
    expect(e[0]).toMatchObject({ slot: { from: "18:00", to: null }, invoice: "L1" });
  });
  it("shared legacy invoice is not cancelled per slot when several slots exist", () => {
    const e = manualEntries({ vendor_id: V, date: D, status: "booked", note: note({ invoice_number: "SH", slots: [{ from: "10:00" }, { from: "14:00" }] }) });
    expect(e.map((x) => x.invoice)).toEqual([null, null]);
  });
  it("platform booking is never offered from the calendar", () => {
    expect(manualEntries({ vendor_id: V, date: D, status: "booked", booking_id: "b1", note: null })).toEqual([]);
  });
});

describe("per-section invoices", () => {
  it("two separately booked sections each cancel only their own invoice", () => {
    const e = manualEntries({ vendor_id: V, date: D, status: "booked", men_status: "booked", women_status: "booked",
      note: note({ section: "both", invoice_number: "W-2", section_invoices: { men: "M-1", women: "W-2" } }) });
    expect(e.map((x) => [x.section, x.invoice])).toEqual([["men", "M-1"], ["women", "W-2"]]);
  });
  it("legacy: one invoice shared by two booked sections is not cancelled per section", () => {
    const e = manualEntries({ vendor_id: V, date: D, status: "booked", men_status: "booked", women_status: "booked", note: note({ invoice_number: "SH" }) });
    expect(e.map((x) => x.invoice)).toEqual([null, null]);
  });
});
