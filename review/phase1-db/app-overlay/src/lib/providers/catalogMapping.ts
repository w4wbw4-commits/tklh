// Phase 1 isolated (migration 017): catalog item <-> verified vendor mapping, pure rules + thin I/O.
// A mapping is an explicit admin decision; nothing here derives one from names or images.
import { CATALOG } from "@/data/tklhCatalog";

export type ManagedBy = "platform" | "partner";
export interface PublicMapping { catalog_item_id: string; mapping_id: string; vendor_id: string; package_id: string | null; managed_by: ManagedBy }
export interface CatalogItemRef { key: string; group: "venue" | "decor"; code: string; title: string }

/** Every catalog item with its stable mapping key (`venue:<id>` / `decor:<id>`). */
export const catalogItems = (): CatalogItemRef[] => [
  ...CATALOG.venues.map((v) => ({ key: `venue:${v.id}`, group: "venue" as const, code: v.id, title: v.name })),
  ...CATALOG.decor.map((d) => ({ key: `decor:${d.id}`, group: "decor" as const, code: d.code, title: d.desc })),
];
/** Listing id used by search/packages -> mapping key. */
export const keyForListing = (listingId: string) =>
  listingId.startsWith("v-") ? `venue:${listingId.slice(2)}` : `decor:${listingId}`;

export type ItemAvailability = "pending" | "available" | "unavailable";
/**
 * Customer-facing state of a catalog item.
 *  - unmapped                              -> pending (coordinator confirms)
 *  - mapped, vendor check says unavailable -> unavailable
 *  - mapped, vendor check says available   -> available (still preliminary; the server confirms at request time)
 *  - mapped, check failed / unknown        -> pending (never shown as available)
 */
export function itemAvailability(mapping: PublicMapping | undefined, vendorState: ItemAvailability | null | undefined): ItemAvailability {
  if (!mapping) return "pending";
  if (vendorState === "unavailable") return "unavailable";
  if (vendorState === "available") return "available";
  return "pending";
}
export const managedLabel = (m: ManagedBy | undefined) =>
  m === "platform" ? "عنصر تديره تِكله" : m === "partner" ? "مخزون الشريك" : "غير مربوط — بانتظار تأكيد المنسق";
