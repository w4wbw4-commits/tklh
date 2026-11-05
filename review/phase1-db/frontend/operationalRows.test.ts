import { describe, expect, it } from "vitest";
import { summarize, type OpRow } from "../app-overlay/src/components/tekillah/admin/operationalRows";

const row = (p: Partial<OpRow>): OpRow => ({
  row_key: "k", source: "manual", kind: "manual_booking", vendor_id: "v", business_name: "x", category: "hall",
  package_name: null, event_date: "2033-05-10", section: null, start_time: null, end_time: null, status: "booked",
  customer_name: null, customer_phone: null, amount: null, invoice_number: null, booking_id: null,
  created_at: null, updated_at: null, details: null, ...p,
});

describe("admin operational counts", () => {
  it("a day with a men booking and a women closure counts one booking and one closure", () => {
    const c = summarize([
      row({ row_key: "m:1:men", section: "men" }),
      row({ row_key: "m:1:women", section: "women", kind: "manual_closure", status: "blocked" }),
    ]);
    expect(c).toEqual({ platform: 0, manual: 1, closures: 1, history: 0 });
  });
  it("two hourly slots on one day count as two manual bookings", () => {
    expect(summarize([row({ row_key: "m:2:slot:10:00" }), row({ row_key: "m:2:slot:18:00" })]).manual).toBe(2);
  });
  it("the same row delivered twice is counted once", () => {
    expect(summarize([row({ row_key: "b:1", kind: "customer_booking", source: "platform", status: "pending" }), row({ row_key: "b:1", kind: "customer_booking", source: "platform", status: "pending" })]).platform).toBe(1);
  });
  it("cancelled and rejected platform bookings are listed but not counted as active", () => {
    expect(summarize([
      row({ row_key: "b:1", kind: "customer_booking", status: "cancelled" }),
      row({ row_key: "b:2", kind: "customer_booking", status: "rejected" }),
      row({ row_key: "b:3", kind: "customer_booking", status: "confirmed" }),
    ]).platform).toBe(1);
  });
  it("a closure is never counted as a booking", () => {
    expect(summarize([row({ row_key: "m:3:day", kind: "manual_closure", status: "blocked" })])).toEqual({ platform: 0, manual: 0, closures: 1, history: 0 });
  });
});
