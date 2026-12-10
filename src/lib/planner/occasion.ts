// R7: the rules of the planner per occasion (pure, tested). Display settings live in `src/design/occasions.ts`.
import { PROFILES, type Band, type Profile } from "@/design/occasions";
import { BUDGET_BANDS, type EventTypeKey } from "@/components/tekillah/wizard/journeyData";
import { BAND_CEILING } from "@/design/planner";

export const profileOf = (type: EventTypeKey | ""): Profile => PROFILES[type || "wedding"];

/** The budget choices of an occasion. Weddings keep the site's own bands. */
export const bandsOf = (type: EventTypeKey | ""): Band[] =>
  profileOf(type).bands ?? BUDGET_BANDS.filter(b => b.key !== "undecided").map(b => ({ key: b.key, label: [b.ar, b.en], max: BAND_CEILING[b.key] ?? null }));

/** The counter limit: per section when split, the occasion's total otherwise. */
export const guestCap = (type: EventTypeKey | "", splitNow: boolean) => { const p = profileOf(type); return p.split && !splitNow ? (p.capAll ?? p.cap) : p.cap; };
export const clampGuests = (n: number, cap: number) => Math.max(0, Math.min(cap, Math.round(n) || 0));

/** Customer's answers in the details block: group key → chosen options (Arabic text, whatever language was shown). */
export type Details = Record<string, string[]>;
export const toggleDetail = (d: Details, group: string, value: string, multi?: boolean): Details => {
  const cur = d[group] ?? [];
  const next = cur.includes(value) ? cur.filter(v => v !== value) : multi ? [...cur, value] : [value];
  const out = { ...d }; if (next.length) out[group] = next; else delete out[group]; return out;
};
/** The chosen options in the profile's order, as [Arabic, English] pairs. */
export const detailPairs = (type: EventTypeKey | "", d: Details) =>
  (profileOf(type).ex ?? []).flatMap(g => g.options.filter(o => (d[g.key] ?? []).includes(o[0])));

/**
 * Omar, 10 Dec 2026: the price file holds wedding prices only, so only a wedding shows them.
 * Every other occasion gets no number per service and no total until the coordinator prices it.
 */
export const usesPriceFile = (type: EventTypeKey | "") => type === "wedding";
export interface ResultLine { key: string; price: number | null }
/** `priceOf` is asked only for occasions the price file covers; an unpriced service never adds to the total. */
export function occasionResult(type: EventTypeKey | "", services: string[], priceOf: (key: string) => number | null = () => null) {
  const lines: ResultLine[] = services.map(key => ({ key, price: usesPriceFile(type) ? priceOf(key) : null }));
  const priced = lines.filter(l => l.price != null);
  return { lines, total: priced.length ? priced.reduce((s, l) => s + (l.price as number), 0) : null };
}
