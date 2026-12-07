import { DEALS } from "@/data/tklhCatalog.v2";
import { CATS, type Cat, type OrderCat, type Pair } from "@/design/store";
import type { ContactTime, FieldError } from "@/design/booking";
import { catOf, dayOf, idOf, orderTotals, packageIncludes, toDigits, type CartLine, type OrderForm } from "@/lib/order/order";
import { deposit, num } from "@/lib/tklhPackages";

/**
 * «ثبّت طلبك»: checks, the saved request and its copy on the device. Pure: no network and no React.
 * The copy kept on the device holds a first name only: never the phone, the family name or the event location.
 */
export interface Contact { name: string; phone: string; time: ContactTime; consent: boolean; location: string }
export const EMPTY_CONTACT: Contact = { name: "", phone: "", time: "any", consent: false, location: "" };
export interface RequestItem { cat: OrderCat; name: Pair; detail: Pair; qty: number; unit: number; thumb?: string }
/** What the customer asked for, as it was at the moment of sending (display prices only). */
export interface OrderRequest {
  ref: string; at: string; firstName: string; date: string; men: number; women: number;
  items: RequestItem[]; off: OrderCat[]; covers: Cat[]; sub: number; discount: number; total: number; deposit: number;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const todayIso = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
export const guestCount = (text: string) => Math.min(9999, Number(toDigits(text).replace(/\D/g, "")) || 0);
/** A Saudi mobile as 05XXXXXXXX; Arabic digits, spaces and the +966 form are accepted. Returns "" when it is not one. */
export function normalizePhone(text: string): string {
  let d = toDigits(text).replace(/\D/g, "");
  if (d.startsWith("00966")) d = d.slice(5); else if (d.startsWith("966")) d = d.slice(3);
  if (/^5\d{8}$/.test(d)) d = `0${d}`;
  return /^05\d{8}$/.test(d) ? d : "";
}
export const isLocationLink = (text: string) => { const v = text.trim(); return v.length <= 500 && /^https:\/\/[^\s/]+\.[^\s/]+\S*$/i.test(v); };
/** A hall or a package in the order means the place is known; otherwise the customer tells us where the event is. */
export const hasVenue = (lines: CartLine[]) => lines.some(l => catOf(l.key) === "venue" || catOf(l.key) === "pkg");
export const packageDeal = (lines: CartLine[]) => { const l = lines.find(x => catOf(x.key) === "pkg"); return l ? DEALS.find(d => d.key === idOf(l.key)) : undefined; };
export const firstName = (name: string) => name.trim().split(/\s+/)[0]?.slice(0, 40) ?? "";

export type Errors = Partial<Record<"date" | "guests" | "name" | "phone" | "location" | "consent", FieldError>>;
export function checkReview(form: OrderForm, now = new Date()): Errors {
  const e: Errors = {};
  if (!ISO.test(form.date)) e.date = "date"; else if (form.date < todayIso(now)) e.date = "pastDate";
  if (guestCount(form.men) + guestCount(form.women) <= 0) e.guests = "guests";
  return e;
}
export function checkContact(c: Contact, lines: CartLine[]): Errors {
  const e: Errors = {};
  if (c.name.trim().length < 2) e.name = "name";
  if (!normalizePhone(c.phone)) e.phone = "phone";
  if (!hasVenue(lines) && !isLocationLink(c.location)) e.location = c.location.trim() ? "locLink" : "locEmpty";
  if (!c.consent) e.consent = "consent";
  return e;
}

/** The request as sent: lines with their names and display prices, totals through the order's own rule, and the existing deposit rule. */
export function buildRequest(lines: CartLine[], form: OrderForm, name: string, at: string, ref = ""): OrderRequest {
  const t = orderTotals(lines, dayOf(form.date));
  const covers = CATS.filter(c => lines.some(l => catOf(l.key) === c || (catOf(l.key) === "pkg" && packageIncludes(idOf(l.key)).includes(c))));
  return {
    ref, at, firstName: firstName(name), date: form.date, men: guestCount(form.men), women: guestCount(form.women),
    items: t.groups.flatMap(g => g.items).map(i => ({ cat: i.cat, name: i.name, detail: i.detail, qty: i.qty, unit: i.unit, ...(i.thumb ? { thumb: i.thumb } : {}) })),
    off: t.groups.filter(g => g.discount > 0).map(g => g.cat), covers, sub: t.sub, discount: t.discount, total: t.total, deposit: deposit(t.total),
  };
}

/** What the team reads in the saved request (inside the existing JSON column): the lines, totals and how to reach the customer. */
export function requestDetails(lines: CartLine[], req: OrderRequest, contact: Contact, lang: "ar" | "en") {
  const details = {
    kind: "order" as const, v: 1, ref: req.ref,
    items: req.items.map(i => ({ cat: i.cat, name: i.name[0], detail: i.detail[0], qty: i.qty, unit: i.unit })),
    subtotal: req.sub, discount: req.discount, total: req.total, deposit: req.deposit,
    date: req.date, menGuests: req.men, womenGuests: req.women, guests: req.men + req.women,
    contact_time: contact.time, consent: true, consent_at: req.at, language: lang,
    ...(hasVenue(lines) ? {} : { location: contact.location.trim() }),
    lines: lines.map(l => ({ ...l })),
  };
  // the stored JSON has a size limit: the raw lines are the first thing to leave, the readable items always stay
  if (JSON.stringify(details).length > 16000) return { ...details, lines: [] };
  return details;
}

export const longDate = (date: string, ar = true) => {
  if (!ISO.test(date)) return "";
  return new Intl.DateTimeFormat(ar ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${date}T12:00:00`));
};
export const guestsText = (men: number, women: number, ar = true) => (ar ? `${num(men)} رجل و${num(women)} امرأة` : `${num(men)} men and ${num(women)} women`);

/** The WhatsApp follow-up: request number, date, guest counts, total and lines only. Never a name, a phone or a location. */
export function requestMessage(req: OrderRequest, ar = true, extra = ""): string {
  const k = ar ? 0 : 1;
  return [
    ar ? `السلام عليكم، أبي أتابع طلبي في تِكله رقم ${req.ref}` : `Hello, I would like to follow up my TKLH request number ${req.ref}`,
    ...(extra ? [extra] : []),
    `${ar ? "التاريخ" : "Date"}: ${longDate(req.date, ar)}`,
    `${ar ? "الضيوف" : "Guests"}: ${guestsText(req.men, req.women, ar)}`,
    `${ar ? "الإجمالي المبدئي" : "Preliminary total"}: ${ar ? `${num(req.total)} ريال` : `SAR ${num(req.total)}`}`,
    ...req.items.map(i => `- ${i.name[k]}${i.qty > 1 ? ` × ${i.qty}` : ""}`),
  ].join("\n");
}

// ---- the copy kept on this device -------------------------------------------------------------
export const REQUESTS_KEY = "tklh_requests_v1";
const CAT_SET = new Set<string>([...CATS, "pkg"]);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const int = (v: unknown, max = 100_000_000) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 0 ? Math.min(max, n) : 0; };
const pair = (v: unknown): Pair => (Array.isArray(v) ? [str(v[0], 300), str(v[1], 300)] : ["", ""]);
/** Reads one stored request, keeping only the known fields. Returns null when it is not a request. */
export function parseRequest(raw: unknown): OrderRequest | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>; const ref = str(r.ref, 24);
  if (!/^[A-Z0-9-]{4,24}$/.test(ref) || !ISO.test(str(r.date, 10)) || !Array.isArray(r.items)) return null;
  const items = r.items.slice(0, 80).map((x): RequestItem | null => {
    if (!x || typeof x !== "object") return null; const i = x as Record<string, unknown>;
    if (!CAT_SET.has(str(i.cat, 10))) return null;
    const thumb = str(i.thumb, 200);
    return { cat: i.cat as OrderCat, name: pair(i.name), detail: pair(i.detail), qty: Math.max(1, int(i.qty, 5000)), unit: int(i.unit), ...(thumb.startsWith("/") ? { thumb } : {}) };
  }).filter((x): x is RequestItem => !!x);
  if (!items.length) return null;
  const cats = (v: unknown) => (Array.isArray(v) ? v.filter((c): c is string => typeof c === "string" && CAT_SET.has(c)) : []);
  return {
    ref, at: str(r.at, 30), firstName: firstName(str(r.firstName, 40)), date: str(r.date, 10), men: int(r.men, 9999), women: int(r.women, 9999), items,
    off: cats(r.off) as OrderCat[], covers: cats(r.covers).filter(c => c !== "pkg") as Cat[], sub: int(r.sub), discount: int(r.discount), total: int(r.total), deposit: int(r.deposit),
  };
}
export function loadRequests(): OrderRequest[] {
  try { const raw = JSON.parse(localStorage.getItem(REQUESTS_KEY) ?? "[]"); return (Array.isArray(raw) ? raw : []).map(parseRequest).filter((x): x is OrderRequest => !!x).slice(0, 5); } catch { return []; }
}
/** Keeps the last five requests, newest first. `parseRequest` guarantees nothing but the known fields is written. */
export function rememberRequest(req: OrderRequest) {
  const clean = parseRequest(req); if (!clean) return;
  try { localStorage.setItem(REQUESTS_KEY, JSON.stringify([clean, ...loadRequests().filter(r => r.ref !== clean.ref)].slice(0, 5))); } catch { /* private browsing */ }
}

// ---- dashboard ticks and the guest list, on the device only ------------------------------------
export interface PlanGuest { name: string; side: "m" | "w"; count: number }
export interface PlanState { done: Record<string, boolean>; guests: PlanGuest[] }
export const planKey = (ref: string) => `tklh_plan_${ref}`;
export function loadPlan(ref: string): PlanState {
  try {
    const raw = JSON.parse(localStorage.getItem(planKey(ref)) ?? "{}") as Partial<PlanState>;
    const done: Record<string, boolean> = {}; for (const [k, v] of Object.entries(raw.done ?? {})) if (v === true && k.length <= 40) done[k] = true;
    const guests = (Array.isArray(raw.guests) ? raw.guests : []).slice(0, 500).map(g => ({ name: str(g?.name, 80).trim(), side: g?.side === "w" ? "w" as const : "m" as const, count: Math.max(1, int(g?.count, 999)) })).filter(g => g.name);
    return { done, guests };
  } catch { return { done: {}, guests: [] }; }
}
export const savePlan = (ref: string, state: PlanState) => { try { localStorage.setItem(planKey(ref), JSON.stringify(state)); } catch { /* private browsing */ } };
