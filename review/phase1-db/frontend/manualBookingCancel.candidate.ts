// STAGED CANDIDATE (Phase 1 / 012) — not imported by the app. Apply only after migration 012.
//
// Replaces the partner portal's "delete the whole day" for manual bookings:
//   src/components/tekillah/vendor/VendorCalendar.tsx  remove() / removeById()
//   src/pages/vendor/PartnerOverview.tsx              onCancelBooking (manual rows)
// with ONE server call that removes only the targeted reservation:
//   * venue section booking  -> { section: "men" | "women" } (the other section, its closure or
//     its online booking stay untouched);
//   * hourly appointment     -> { slotFrom: "18:00" } (other appointments stay);
//   * anything else          -> whole manual layer of the day (online bookings stay).
// The invoice is never deleted: pass its number and it is marked cancelled with the reason.
// "فتح اليوم" for a pure closure keeps using setManualAvailability(status: null).
import { supabase as db } from "@/integrations/supabase/client";
const rpc = db.rpc.bind(db) as unknown as (fn: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;

export const cancelManualBooking = (a: {
  vendorId: string; date: string; section?: "men" | "women" | null; slotFrom?: string | null;
  invoiceNumber?: string | null; reason?: string | null;
}) =>
  rpc("cancel_manual_booking", {
    _vendor_id: a.vendorId, _date: a.date, _section: a.section ?? null,
    _slot_from: a.slotFrom ?? null, _invoice_number: a.invoiceNumber ?? null, _reason: a.reason ?? null,
  });

export const manualCancelErrorMessage = (msg: string, L: (ar: string, en: string) => string) =>
  msg.includes("manual_booking_not_found") ? L("لم نجد هذا الحجز اليدوي — حدّث الصفحة.", "Manual booking not found — refresh.")
  : msg.includes("not_authorized") ? L("غير مصرح", "Not authorized")
  : msg;
