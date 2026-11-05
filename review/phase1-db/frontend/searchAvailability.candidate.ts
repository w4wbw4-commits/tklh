// STAGED CANDIDATE (Phase 1 / 012) — not imported by the app. Apply only after migration 012.
//
// Customer search rule that matches the server's final confirmation rules:
//   * venues (hall): men / women / whole-venue sections (unchanged 009 rule);
//   * other day services (catering, decor, other): one indivisible day — men/women columns on
//     their rows are ignored, exactly like prevent_double_booking / booking_respects_manual_holds;
//   * hourly trades (photography, cars, dj, beauty): only a whole-day hold hides the day;
//     with a requested time, the vendor is hidden only when it overlaps a busy window.
//
// src/domain/availability/service.ts — ADD:
//   export const listSearchAvailability = (from: string, to: string) =>
//     db.rpc("availability_for_dates_v2" as never, { _from: from, _to: to } as never);
// src/components/tekillah/wizard/StepVendors.tsx (availability filter, ~line 276) — REPLACE with:
//   const { data: avail } = await availabilityService.listSearchAvailability(eventDate, eventDate);
//   const byVendor = indexSearchDays((avail ?? []) as SearchDay[]);
//   visible = mapped.filter((v) => isOfferable(byVendor.get(v.id), { category: v.category, section }));
//   and show OFFER_LABEL[offerState(...)] as the vendor card's badge (hourly cards read "بانتظار تأكيد المزوّد للوقت").
// (the wizard has no time picker today; pass start/end when one exists.)

export type SectionKey = "men" | "women" | "both";
type Status = "blocked" | "booked" | "pending" | null | undefined;
export interface Slot { from: string; to: string | null }
export interface SearchDay {
  vendor_id: string;
  date: string;
  category: string;
  status: Status;
  men_status?: Status;
  women_status?: Status;
  whole_day: boolean;
  busy: Slot[];
}
export interface SearchRequest { category: string; section?: SectionKey; start?: string; end?: string }

export const HOURLY_CATEGORIES = ["photography", "cars", "dj", "beauty"] as const;
export const isHourly = (c?: string | null) => (HOURLY_CATEGORIES as readonly string[]).includes(c ?? "");
const holds = (s: Status) => s === "booked" || s === "pending" || s === "blocked";
const hm = (t: string) => t.slice(0, 5);

export const overlaps = (busy: Slot[], start: string, end: string) =>
  busy.some((b) => hm(start) < (b.to ? hm(b.to) : "24:00") && hm(b.from) < hm(end));

/** Can this vendor be offered as available for the request? No row = free. */
export function isOfferable(day: SearchDay | null | undefined, req: SearchRequest): boolean {
  if (!day) return true;
  if (isHourly(req.category)) {
    if (day.whole_day) return false;
    if (req.start && req.end) return !overlaps(day.busy ?? [], req.start, req.end);
    return true; // part of the day is still bookable; the server checks the chosen time
  }
  if (req.category !== "hall") return !holds(day.status);
  const split = (day.men_status ?? null) !== null || (day.women_status ?? null) !== null;
  if (!split) return !holds(day.status);
  const men = !holds(day.men_status), women = !holds(day.women_status);
  const sec = req.section ?? "both";
  return sec === "men" ? men : sec === "women" ? women : men && women;
}

/**
 * Three states shown to the customer. Hourly services without a chosen time are never "available":
 * the request is sent as pending and the partner must set + confirm the time (server rule 013).
 */
export type Offer = "available" | "unavailable" | "pending_confirmation";
export function offerState(day: SearchDay | null | undefined, req: SearchRequest): Offer {
  if (!isOfferable(day, req)) return "unavailable";
  if (isHourly(req.category) && !(req.start && req.end)) return "pending_confirmation";
  return "available";
}
export const OFFER_LABEL: Record<Offer, [string, string]> = {
  available: ["متاح", "Available"],
  unavailable: ["غير متاح", "Unavailable"],
  pending_confirmation: ["التوفر بانتظار تأكيد المزوّد للوقت", "Availability pending provider confirmation"],
};

export const indexSearchDays = (rows: SearchDay[]) => {
  const m = new Map<string, SearchDay>();
  rows.forEach((r) => m.set(r.vendor_id, r));
  return m;
};

/** Partner calendar: men/women sections are offered for venues only. */
export const partnerSectionsApply = (category?: string | null) => category === "hall";
