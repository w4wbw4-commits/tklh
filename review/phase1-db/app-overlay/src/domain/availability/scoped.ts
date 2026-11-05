// Scoped customer availability (Phase 1 / 012–014). One entry point for every customer path.
// The database stays the final judge: these reads only decide what to show; booking inserts are
// still validated by the server triggers.
import { db } from "@/domain/client";
import { offerState, type Offer, type SearchDay, type SectionKey } from "./searchRules";

export type { Offer, SearchDay, SectionKey };
export interface Scope { date: string; section?: SectionKey; start?: string; end?: string }

/** Availability rows for a date range (state only, no PII). null = the read failed. */
export async function searchDays(from: string, to: string): Promise<SearchDay[] | null> {
  const { data, error } = await db.rpc("availability_for_dates_v2" as never, { _from: from, _to: to } as never);
  if (error) return null;
  return ((data ?? []) as SearchDay[]).map((r) => ({ ...r, busy: Array.isArray(r.busy) ? r.busy : [] }));
}

/** Index by vendor AND date, so a range read never mixes days. */
export const indexDays = (rows: SearchDay[]) => {
  const map = new Map<string, SearchDay>();
  rows.forEach((r) => map.set(`${r.vendor_id}|${String(r.date).slice(0, 10)}`, r));
  return map;
};

/**
 * State of one vendor (= one independent service record) for the requested scope.
 * A failed read is never reported as available.
 */
export function vendorOffer(rows: SearchDay[] | null, vendorId: string, category: string, scope: Scope): Offer {
  if (rows === null) return "pending_confirmation";
  const day = indexDays(rows).get(`${vendorId}|${scope.date}`);
  return offerState(day, { category, section: scope.section, start: scope.start, end: scope.end });
}

/** Exact server decision for one vendor + optional package (status, days, section, time, duration). */
export async function serviceAvailability(vendorId: string, packageId: string | null, scope: Scope) {
  const { data, error } = await db.rpc("service_availability" as never, {
    _vendor_id: vendorId, _package_id: packageId, _date: scope.date,
    _start: scope.start ?? null, _end: scope.end ?? null, _section: scope.section ?? "both",
  } as never);
  const row = (data as Array<{ state: Offer; reason: string }> | null)?.[0];
  if (error || !row) return { state: "pending_confirmation" as Offer, reason: "query_failed" };
  return row;
}

export const OFFER_LABEL: Record<Offer, string> = {
  available: "متاح في هذا التاريخ",
  unavailable: "غير متاح في هذا التاريخ",
  pending_confirmation: "التوفر بانتظار تأكيد المزوّد",
};
