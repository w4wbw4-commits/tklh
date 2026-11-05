// Partner calendar "delete" → targeted, history-keeping cancellation (Phase 1, isolated).
// Never deletes the vendor_availability row directly. Uses the tested server functions:
//   cancel_manual_booking (012) for a manual booking / one section / one hourly slot,
//   set_manual_availability (009) to lift a whole-day closure that has no booking.
import { db } from "@/domain/client";

type Status = "blocked" | "booked" | "pending" | null | undefined;
export interface CalendarRow {
  vendor_id: string; date: string; status: Status; note: string | null;
  men_status?: Status; women_status?: Status; booking_id?: string | null;
}
export type CancelStep =
  | { fn: "cancel_manual_booking"; args: { _vendor_id: string; _date: string; _section: string | null; _slot_from: string | null; _invoice_number: string | null; _reason: string } }
  | { fn: "set_manual_availability"; args: { _vendor_id: string; _date: string; _status: null; _men: null; _women: null; _note: null } };

const meta = (note: string | null) => {
  try { const m = note ? JSON.parse(note) : null; return m && m.kind === "manual" ? m : null; } catch { return null; }
};

export const REASON = "إلغاء من تقويم الشريك";

/** Pure: which server calls cancel exactly the manual entry shown in this calendar row. */
export function planManualCancel(row: CalendarRow, hourly: boolean): CancelStep[] {
  if (row.booking_id) return []; // platform booking — cancelled from orders only
  const m = meta(row.note);
  const base = { _vendor_id: row.vendor_id, _date: row.date, _reason: REASON };
  const holdsBooking = [row.status, row.men_status, row.women_status].some((s) => s === "booked" || s === "pending");
  if (!m || !holdsBooking) {
    // closure only (no booked/pending section): lift the hold; nothing to cancel or invoice
    return [{ fn: "set_manual_availability", args: { _vendor_id: row.vendor_id, _date: row.date, _status: null, _men: null, _women: null, _note: null } }];
  }
  const slots: Array<{ from: string; invoice_number?: string }> = Array.isArray(m.slots) ? m.slots : [];
  if (hourly && slots.length > 1) {
    // one call per slot so every slot's invoice is cancelled and logged; the last clears the day
    return slots.map((s) => ({ fn: "cancel_manual_booking" as const, args: { ...base, _section: null,
      _slot_from: s.from, _invoice_number: s.invoice_number ?? m.invoice_number ?? null } }));
  }
  const bothHeld = !!row.men_status && !!row.women_status;
  const section = (m.section === "men" || m.section === "women") && bothHeld ? m.section : null;
  return [{ fn: "cancel_manual_booking", args: { ...base, _section: section, _slot_from: null,
    _invoice_number: m.invoice_number ?? (slots[0]?.invoice_number ?? null) } }];
}

const rpc = db.rpc.bind(db) as unknown as (fn: string, a: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;

export async function cancelManualEntry(row: CalendarRow, hourly: boolean) {
  const steps = planManualCancel(row, hourly);
  if (!steps.length) return { error: { message: "platform_booking" } };
  for (const s of steps) {
    const { error } = await rpc(s.fn, s.args);
    if (error) return { error };
  }
  return { error: null };
}
