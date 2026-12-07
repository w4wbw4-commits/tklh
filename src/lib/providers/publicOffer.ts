import { CATALOG, type Venue } from "@/data/tklhCatalog";
import { resolve, venuePrice, type OrderItem } from "@/lib/order/order";

export interface ProviderOffer {
  /** Order key of the price-file item, as the order stores it. */
  key: string;
  item: OrderItem;
  venue: Venue;
  /** Sale price per day type. */
  days: { mid: number; we: number; fri: number } | null;
}

const sameName = (text: string) => text.normalize("NFC").replace(/\s+/g, " ").trim();

/**
 * What a public provider page may sell. Owner's rule: only a venue provider whose name is
 * exactly the name of a venue on sale in the price file is that item; it shows the TKLH
 * sale price and can be added to the order. A similar name, a hidden venue or any other
 * provider gets no price and no add button. The provider's own prices are never read here.
 */
export function providerOffer(provider: { business_name: string; category: string }, venues: Venue[] = CATALOG.venues): ProviderOffer | null {
  if (provider.category !== "hall") return null;
  const name = sameName(provider.business_name ?? "");
  const venue = name ? venues.find(v => v.active !== false && sameName(v.name) === name) : undefined;
  if (!venue) return null;
  const key = `venue:${venue.id}`;
  const item = resolve({ key, qty: 1 });
  if (!item) return null;
  const mid = venuePrice(venue, "mid"); const we = venuePrice(venue, "we"); const fri = venuePrice(venue, "fri");
  return { key, item, venue, days: mid != null && we != null && fri != null ? { mid, we, fri } : null };
}

const DIGITS = /[\d٠-٩۰-۹]/g;
/** Removes phone numbers, e-mail addresses and links from a provider's free text before it is shown publicly. */
export function stripContacts(text: string | null | undefined): string {
  return (text ?? "")
    .replace(/(?:https?:\/\/|www\.|wa\.me\/)\S+/gi, "")
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "")
    .replace(/[+\d٠-٩۰-۹][\d٠-٩۰-۹\s\-().]{6,}[\d٠-٩۰-۹]/g, run => ((run.match(DIGITS) ?? []).length >= 9 ? "" : run))
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** WhatsApp text of «اسأل عن التوفر»: the provider's business name only, nothing about the customer. */
export const enquiryText = (businessName: string, ar: boolean) =>
  ar ? `السلام عليكم، أبي أسأل عن توفر ${businessName.trim()} في تاريخ زواجي` : `Hello, I would like to ask about the availability of ${businessName.trim()} on my wedding date`;
