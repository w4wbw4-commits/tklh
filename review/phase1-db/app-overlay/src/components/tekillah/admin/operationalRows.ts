// Pure helpers for the admin operational view (Phase 1 / 015).
export interface OpRow {
  row_key: string;
  source: "platform" | "manual";
  kind: "customer_booking" | "manual_booking" | "manual_closure" | "manual_history";
  vendor_id: string;
  business_name: string;
  category: string;
  package_name: string | null;
  event_date: string | null;
  section: string | null;
  start_time: string | null;
  end_time: string | null;
  status: string;
  customer_name: string | null;
  customer_phone: string | null;
  amount: number | null;
  invoice_number: string | null;
  booking_id: string | null;
  created_at: string | null;
  updated_at: string | null;
  details: Record<string, unknown> | null;
}

export const KIND_LABEL: Record<OpRow["kind"], string> = {
  customer_booking: "حجز عبر تِكله",
  manual_booking: "حجز يدوي من الشريك",
  manual_closure: "إغلاق تقويم",
  manual_history: "سجل التعديلات",
};
export const SECTION_LABEL: Record<string, string> = { men: "الرجال", women: "النساء", both: "القاعة كاملة" };
export const STATUS_LABEL: Record<string, string> = {
  pending: "بانتظار", confirmed: "مؤكد", completed: "مكتمل", cancelled: "ملغى", rejected: "مرفوض",
  booked: "محجوز", blocked: "مغلق",
  manual_availability_set: "تعديل التقويم", manual_created: "إنشاء حجز/إغلاق يدوي", manual_updated: "تعديل حجز/إغلاق يدوي", manual_deleted: "حذف صف التقويم", manual_booking_cancelled: "إلغاء حجز يدوي", manual_slot_end_time_set: "تحديد وقت النهاية",
};

/**
 * Counts per real item. Rows are unique by row_key, so a day holding a men booking and a women
 * closure counts one booking + one closure — never "one day" and never twice. Cancelled/rejected
 * platform bookings stay visible in the list but are not counted as active bookings.
 */
export function summarize(rows: OpRow[]) {
  const unique = new Map(rows.map((r) => [r.row_key, r]));
  const list = [...unique.values()];
  const active = (r: OpRow) => !["cancelled", "rejected"].includes(r.status);
  return {
    platform: list.filter((r) => r.kind === "customer_booking" && active(r)).length,
    manual: list.filter((r) => r.kind === "manual_booking").length,
    closures: list.filter((r) => r.kind === "manual_closure").length,
    history: list.filter((r) => r.kind === "manual_history").length,
  };
}
