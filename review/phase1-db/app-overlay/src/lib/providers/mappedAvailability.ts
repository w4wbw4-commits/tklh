// Phase 2 (isolated): customer display of catalog items that an admin explicitly linked to a verified vendor.
// Nothing here creates a link. Unlinked items, failed reads and unknown states stay "pending confirmation";
// "available" is shown only when the linked vendor's scoped server check says so, and it stays preliminary
// (the booking/request is validated again by the server).
import { useCallback, useEffect, useState } from "react";
import { db } from "@/domain/client";
import { serviceAvailability } from "@/domain/availability/scoped";
import { itemAvailability, keyForListing, type ItemAvailability, type PublicMapping } from "./catalogMapping";
import type { Listing } from "./catalog";

export const MAPPED_AVAILABLE = "متاح مبدئيًا لدى المزوّد المرتبط — التأكيد النهائي عند الطلب";
export const MAPPED_UNAVAILABLE = "غير متاح في هذا التاريخ لدى المزوّد المرتبط";

/** Pure: combine a catalog listing with its (optional) admin link and the linked vendor's state. */
export function applyMapping(l: Listing, m: PublicMapping | undefined, vendorState: ItemAvailability | null | undefined): Listing {
  if (!l.available) return { ...l, managedBy: m?.managed_by };          // catalog rules already exclude it (e.g. Friday)
  const s = itemAvailability(m, vendorState);
  if (s === "available") return { ...l, availability: "available", reason: MAPPED_AVAILABLE, managedBy: m!.managed_by };
  if (s === "unavailable") return { ...l, available: false, availability: "unavailable", reason: MAPPED_UNAVAILABLE, managedBy: m!.managed_by };
  return { ...l, managedBy: m?.managed_by };                              // pending, exactly as before
}

export const toItemState = (s: string | undefined): ItemAvailability =>
  s === "available" ? "available" : s === "unavailable" ? "unavailable" : "pending";

/** Loads the public link list once and the linked vendors' scoped state for the event date. */
export function useMappedAvailability(date: string | undefined) {
  const [maps, setMaps] = useState<Map<string, PublicMapping>>(new Map());
  const [states, setStates] = useState<Map<string, ItemAvailability>>(new Map());
  useEffect(() => {
    let off = false;
    db.rpc("catalog_mappings_public" as never).then(({ data, error }) => {
      if (off || error || !Array.isArray(data)) return;                    // read failed -> everything stays pending
      setMaps(new Map((data as PublicMapping[]).map((m) => [m.catalog_item_id, m])));
    });
    return () => { off = true; };
  }, []);
  useEffect(() => {
    setStates(new Map());
    if (!date || !maps.size) return;
    let off = false;
    Promise.all([...maps.values()].map(async (m) => {
      const r = await serviceAvailability(m.vendor_id, m.package_id, { date });
      return [m.catalog_item_id, toItemState(r.state)] as const;
    })).then((rows) => { if (!off) setStates(new Map(rows)); }).catch(() => undefined);
    return () => { off = true; };
  }, [date, maps]);
  return useCallback((l: Listing) => {
    const key = keyForListing(l.id);
    return applyMapping(l, maps.get(key), states.get(key));
  }, [maps, states]);
}
