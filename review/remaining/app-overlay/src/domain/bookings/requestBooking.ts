// Customer booking request (isolated candidate). One entry point: validate the form, re-check the exact
// scope with the server, then insert ONE pending booking. The database triggers remain the final judge
// (price floor, manual holds, overlaps, suspension, hourly time); nothing here confirms anything.
import { db } from "@/domain/client";
import { serviceAvailability, type SectionKey } from "@/domain/availability/scoped";
import { isHourlyCategory, mapRequestError, validateRequest, INTERVAL_MESSAGE, type RequestErrorKind } from "./hourlyTime";

export interface BookingRequestInput {
  customerId: string;
  vendorId: string;
  category: string;
  packageId: string | null;
  date: string;
  section?: SectionKey | null;
  start?: string | null;
  end?: string | null;
  price: number | null;
  guests?: number | null;
}
export type BookingRequestResult =
  | { ok: true; bookingId: string; status: string }
  | { ok: false; kind: RequestErrorKind | "validation" | "unavailable"; ar: string; en: string };

export async function packageDurations(ids: string[]): Promise<Record<string, number>> {
  if (!ids.length) return {};
  const { data, error } = await db.from("packages").select("id, duration_hours").in("id", ids);
  if (error || !data) return {};
  return Object.fromEntries((data as { id: string; duration_hours: number | null }[])
    .filter((r) => Number(r.duration_hours) > 0).map((r) => [r.id, Number(r.duration_hours)]));
}

export async function requestBooking(i: BookingRequestInput): Promise<BookingRequestResult> {
  const hourly = isHourlyCategory(i.category);
  const v = validateRequest({ category: i.category, date: i.date, start: i.start, end: i.end });
  if (v) return { ok: false, kind: "validation", ar: INTERVAL_MESSAGE[v][0], en: INTERVAL_MESSAGE[v][1] };
  if (!i.price || i.price <= 0) return { ok: false, kind: "price", ar: "لا يوجد سعر منشور لهذه الخدمة؛ تواصل مع المنسق.", en: "No published price; contact the coordinator." };
  const section = i.category === "hall" ? (i.section ?? "both") : null;
  try {
    // courtesy re-check (stale page, restored draft, direct link) — the insert is validated again by the server
    const r = await serviceAvailability(i.vendorId, i.packageId, {
      date: i.date, section: section ?? undefined, start: hourly ? i.start ?? undefined : undefined, end: hourly ? i.end ?? undefined : undefined,
    });
    if (r.state === "unavailable")
      return { ok: false, kind: "unavailable", ar: "هذا الموعد لم يعد متاحاً لدى المزوّد. اختر وقتاً أو تاريخاً آخر.", en: "This slot is no longer available." };
    const { data, error } = await db.from("bookings").insert({
      customer_id: i.customerId, vendor_id: i.vendorId, package_id: i.packageId, event_date: i.date,
      booking_section: section, start_time: hourly ? i.start : null, end_time: hourly ? i.end : null,
      total_price: i.price, guest_count: i.guests ?? null, status: "pending",
    } as never).select("id, status").single();
    if (error || !data) { const m = mapRequestError(error?.message); return { ok: false, ...m }; }
    const row = data as { id: string; status: string };
    return { ok: true, bookingId: row.id, status: row.status };
  } catch (e) {
    const m = mapRequestError(e instanceof Error ? e.message : String(e));
    return { ok: false, ...m };
  }
}
