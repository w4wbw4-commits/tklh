// R7: the rules of the planner per occasion (pure, tested). Display settings live in `src/design/occasions.ts`.
import { PROFILES, type Band, type Profile } from "@/design/occasions";
import { CATEGORIES, EXTRA_SERVICES, type CategoryDef, type EventTypeKey } from "@/components/tekillah/wizard/journeyData";

export const profileOf = (type: EventTypeKey | ""): Profile => PROFILES[type || "wedding"];

/** The budget choices of an occasion (choice ranges, not prices). */
export const bandsOf = (type: EventTypeKey | ""): Band[] => profileOf(type).bands;

/** The quick guest range a count falls in ("" when there is no count), as the model's grOf. */
export const rangeOf = (type: EventTypeKey | "", n: number) => (n > 0 ? profileOf(type).ranges.find(r => n > r.from && (r.open || n <= r.value))?.key ?? "" : "");
/** A press on a quick range sets the counter to the range's own count; a second press on the same one clears it. */
export const pickRange = (type: EventTypeKey | "", key: string, current: number) => {
  const r = profileOf(type).ranges.find(x => x.key === key); if (!r) return current;
  return current === r.value ? 0 : r.value;
};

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

/** R9: the picked services the price file cannot price (the model's rz-extra). They show as extra requests and never enter a total. */
export const extraAsks = (type: EventTypeKey | "", selected: string[]): CategoryDef[] => (type ? CATEGORIES[type] : []).filter(c => EXTRA_SERVICES.includes(c.key) && selected.includes(c.key));
/** «X ر.س للضيف»: the shown total divided by the guests, worked out on the page (no stored price). Weddings only, like every other price. */
export const perGuest = (type: EventTypeKey | "", total: number, guests: number) => (usesPriceFile(type) && total > 0 && guests > 0 ? Math.round(total / guests) : null);
/** Same services, whatever the order. */
export const sameServices = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every(x => b.includes(x));
