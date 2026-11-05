// STAGED CANDIDATE (Phase 1, Tasks A + B) — not imported by the app. Apply only after 009/010.
//
// src/domain/vendors/service.ts — REPLACE deleteVendorCascade with:
import { supabase as db } from "@/integrations/supabase/client";
const rpc = db.rpc.bind(db) as unknown as (fn: string, a: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;

/** Suspend a partner: hidden from catalog, no new bookings, all history kept. Admin only (server-checked). */
export const suspendVendor = (id: string, reason?: string) =>
  rpc("admin_set_vendor_suspension", { _vendor_id: id, _suspend: true, _reason: reason ?? null });
/** Reactivate an approved partner. The server refuses non-approved partners. */
export const reactivateVendor = (id: string) =>
  rpc("admin_set_vendor_suspension", { _vendor_id: id, _suspend: false });

// src/components/tekillah/admin/AdminVendorsPanel.tsx — replace deleteVendor():
//   const suspend = async (id: string, reason?: string) => {
//     const { error } = await vendorsService.suspendVendor(id, reason);
//     if (error) { toast.error(error.message); return; }
//     toast.success(L("تم إيقاف الشريك", "Partner suspended")); await load();
//   };
//   + reactivate(id) symmetric; the "حذف نهائي" button becomes "إيقاف" / "إعادة تفعيل"
//   (same position and styling; label switches on vendor.active).

// src/domain/availability/service.ts — block/unblock never touch booking rows:
/** Venues (and any day that may already carry a booking): one server call that merges the
 *  partner's section hold with bookings in the other section. _status null lifts the hold. */
export const setManualAvailability = (a: { vendorId: string; date: string; status: "blocked" | "pending" | "booked" | null;
  men?: string | null; women?: string | null; note?: string | null }) =>
  rpc("set_manual_availability", { _vendor_id: a.vendorId, _date: a.date, _status: a.status,
    _men: a.men ?? null, _women: a.women ?? null, _note: a.note ?? null });

/** INSERT, not upsert: a day already carrying a booking returns `availability_has_booking`. */
export const block = (payload: { vendor_id: string; date: string; status: "blocked" | "pending" | "booked"; note?: string | null; men_status?: string | null; women_status?: string | null }) =>
  (db.from("vendor_availability") as any).insert({ ...payload, booking_id: null });
/** Removes the manual row only; booking-linked rows are left untouched. */
export const unblock = (vendorId: string, date: string) =>
  db.from("vendor_availability").delete().eq("vendor_id", vendorId).eq("date", date).is("booking_id", null);

/** Arabic/English message for the new server errors (shown in the existing toast). */
export const calendarErrorMessage = (msg: string, L: (ar: string, en: string) => string) =>
  msg.includes("availability_has_booking") ? L("يوجد حجز في هذا اليوم؛ ألغِ الحجز أو انقله أولًا", "This day has a booking; cancel or move it first")
  : msg.includes("date_held_manually") ? L("هذا اليوم محجوز يدويًا لدى الشريك", "The partner holds this day manually")
  : msg.includes("vendor_suspended") ? L("هذا الشريك موقوف حاليًا", "This partner is currently suspended")
  : msg;
