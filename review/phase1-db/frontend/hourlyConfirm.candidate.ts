// STAGED CANDIDATE (Phase 1 / 013) — not imported by the app. Apply only after migration 013.
// src/components/tekillah/vendor/VendorBookings.tsx setStatus(id, "confirmed"): for hourly categories
// (isHourlyCategory) open a small "وقت البداية / وقت النهاية" dialog and call confirmHourlyBooking.
// Partner calendar: a manual appointment with no end time shows "أضف وقت النهاية" -> setManualSlotEndTime.
import { supabase as db } from "@/integrations/supabase/client";
const rpc = db.rpc.bind(db) as unknown as (fn: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;

export const confirmHourlyBooking = (bookingId: string, start: string, end: string) =>
  rpc("confirm_hourly_booking", { _booking_id: bookingId, _start: start, _end: end });
export const setManualSlotEndTime = (vendorId: string, date: string, from: string, to: string) =>
  rpc("set_manual_slot_end_time", { _vendor_id: vendorId, _date: date, _from: from, _to: to });

export const hourlyErrorMessage = (msg: string, L: (ar: string, en: string) => string) =>
  msg.includes("hourly_time_required") ? L("حدّد وقت البداية والنهاية قبل التأكيد.", "Set start and end time before confirming.")
  : msg.includes("hourly_time_invalid") ? L("وقت النهاية يجب أن يكون بعد البداية.", "End time must be after start.")
  : msg.includes("time_held_manually") || msg.includes("booking_conflict") || msg.includes("availability_has_booking")
    ? L("هذا الوقت يتداخل مع حجز آخر.", "This time overlaps another booking.")
  : msg;
