// Partner calendar: explicit, separate actions per manual record (Phase 1, isolated).
//  - "Cancel manual booking"  -> cancel_manual_booking_entry (016; verifies the target IS a booking)
//  - "Remove manual closure"  -> remove_manual_closure       (016; verifies the target IS a closure)
// The calendar lists every record of the day and the partner picks one; nothing is inferred from
// click order. Invoices are only cancelled together with their own booking; history is always kept.
import { db } from "@/domain/client";

type Status = "blocked" | "booked" | "pending" | null | undefined;
export interface CalendarRow {
  vendor_id: string; date: string; status: Status; note: string | null;
  men_status?: Status; women_status?: Status; booking_id?: string | null;
}
export type Section = "men" | "women";
export type EntryAction =
  | { fn: "cancel_manual_booking_entry"; args: { _vendor_id: string; _date: string; _section: Section | null; _slot_from: string | null; _invoice_number: string | null; _reason: string } }
  | { fn: "remove_manual_closure"; args: { _vendor_id: string; _date: string; _section: Section | null } };
export interface ManualEntry {
  key: string; kind: "booking" | "closure"; section: Section | null;
  slot?: { from: string; to: string | null }; customer?: string | null; invoice?: string | null; action: EntryAction;
}

const meta = (note: string | null) => {
  try { const m = note ? JSON.parse(note) : null; return m && m.kind === "manual" ? m : null; } catch { return null; }
};
const held = (s: Status) => s === "booked" || s === "pending";
export const REASON = "إلغاء من تقويم الشريك";

/** Pure: every manual record on this calendar day, each with exactly one explicit action. */
export function manualEntries(row: CalendarRow): ManualEntry[] {
  if (row.booking_id) return []; // platform booking — handled from orders only
  const m = meta(row.note) ?? {};
  const base = { _vendor_id: row.vendor_id, _date: row.date };
  const out: ManualEntry[] = [];
  const booking = (section: Section | null, key: string, slot?: { from: string; to: string | null; invoice_number?: string; customer_name?: string }, invoice?: string | null) =>
    out.push({ key, kind: "booking", section, slot: slot ? { from: slot.from, to: slot.to } : undefined,
      customer: slot?.customer_name ?? m.customer_name ?? null, invoice: invoice ?? null,
      action: { fn: "cancel_manual_booking_entry", args: { ...base, _section: section, _slot_from: slot?.from ?? null, _invoice_number: invoice ?? null, _reason: REASON } } });
  const closure = (section: Section | null, key: string) =>
    out.push({ key, kind: "closure", section, action: { fn: "remove_manual_closure", args: { ...base, _section: section } } });

  const sections: Array<[Section, Status]> = [["men", row.men_status], ["women", row.women_status]];
  if (sections.some(([, s]) => s)) {
    const bothSet = sections.every(([, s]) => s);
    for (const [sec, s] of sections) {
      const other = sec === "men" ? row.women_status : row.men_status;
      // own section invoice first; a single legacy invoice shared by two booked sections is never cancelled per section
      const secInv = m.section_invoices?.[sec] ?? (held(other) ? null : m.invoice_number ?? null);
      if (held(s)) booking(bothSet ? sec : null, `booking-${sec}`, undefined, secInv);
      else if (s === "blocked") closure(sec, `closure-${sec}`);
    }
    return out;
  }
  if (row.status === "blocked") { closure(null, "closure-day"); return out; }
  if (!held(row.status)) return out;
  const slots: Array<{ from: string; to?: string; invoice_number?: string; customer_name?: string }> = Array.isArray(m.slots) ? m.slots : [];
  if (!slots.length) { booking(null, "booking-day", undefined, m.invoice_number ?? null); return out; }
  for (const s of slots) {
    // a shared legacy invoice is only cancelled with the last remaining slot, never per slot
    const inv = s.invoice_number ?? (slots.length === 1 ? m.invoice_number ?? null : null);
    booking(null, `slot-${s.from}`, { ...s, to: s.to ?? null }, inv);
  }
  return out;
}

const rpc = db.rpc.bind(db) as unknown as (fn: string, a: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
export async function runManualEntry(entry: ManualEntry) {
  return rpc(entry.action.fn, entry.action.args);
}
