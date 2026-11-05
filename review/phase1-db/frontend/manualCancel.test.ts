import { describe, expect, it, vi } from "vitest";
vi.mock("@/domain/client", () => ({ db: { rpc: () => Promise.resolve({ error: null }) } }));
import { planManualCancel } from "../app-overlay/src/domain/availability/manualCancel";

const V = "v1", D = "2030-03-20";
const note = (m: object) => JSON.stringify({ kind: "manual", ...m });

describe("partner calendar delete -> targeted cancellation", () => {
  it("men booking next to a women closure cancels only the men section with its invoice", () => {
    const s = planManualCancel({ vendor_id: V, date: D, status: "booked", men_status: "booked", women_status: "blocked",
      note: note({ section: "men", invoice_number: "INV-1" }) }, false);
    expect(s).toEqual([{ fn: "cancel_manual_booking", args: expect.objectContaining({ _section: "men", _invoice_number: "INV-1", _slot_from: null }) }]);
  });
  it("whole-venue booking cancels the day (no section)", () => {
    const s = planManualCancel({ vendor_id: V, date: D, status: "booked", note: note({ invoice_number: "INV-2" }) }, false);
    expect(s[0]).toMatchObject({ fn: "cancel_manual_booking", args: { _section: null, _invoice_number: "INV-2" } });
  });
  it("closure-only day lifts the hold, never cancels an invoice", () => {
    const s = planManualCancel({ vendor_id: V, date: D, status: "blocked", women_status: "blocked", note: note({ section: "women" }) }, false);
    expect(s).toEqual([{ fn: "set_manual_availability", args: { _vendor_id: V, _date: D, _status: null, _men: null, _women: null, _note: null } }]);
  });
  it("legacy plain-text closure lifts the hold", () => {
    expect(planManualCancel({ vendor_id: V, date: D, status: "blocked", note: "صيانة" }, false)[0].fn).toBe("set_manual_availability");
  });
  it("hourly day with two slots cancels each slot with its own invoice", () => {
    const s = planManualCancel({ vendor_id: V, date: D, status: "booked",
      note: note({ slots: [{ from: "10:00", invoice_number: "A" }, { from: "18:00", invoice_number: "B" }] }) }, true);
    expect(s.map((x) => x.fn === "cancel_manual_booking" && [x.args._slot_from, x.args._invoice_number])).toEqual([["10:00", "A"], ["18:00", "B"]]);
  });
  it("platform booking rows are never cancelled from the calendar", () => {
    expect(planManualCancel({ vendor_id: V, date: D, status: "booked", note: null, booking_id: "b1" }, false)).toEqual([]);
  });
});
