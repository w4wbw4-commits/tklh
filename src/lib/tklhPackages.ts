import { CATALOG, type Venue } from "@/data/tklhCatalog";
import { V2 } from "@/data/tklhCatalog.v2";
import { completeDecor, linePrice, lookFor, lookOf, type Section } from "@/lib/packageDeals";
import { studioText, type Studio, type DecorCall } from "@/lib/decorStudio";
import type { DesignV2 } from "@/lib/decor/schema";
import { carPhotos } from "@/design/carPhotos";

// Tier slugs stay as they are (the stored request tier and /package/:tier depend on them): basic = الباقة 1, tklh = الباقة 2, premium = الباقة 3.
export const TIERS = ["basic", "tklh", "premium"] as const;
export type Tier = typeof TIERS[number];
export const REC_TIER: Tier = "tklh";
export const TIER_NAMES: Record<Tier, string> = { basic: "الباقة 1", tklh: "الباقة 2", premium: "الباقة 3" };
export const TIER_DESCRIPTIONS: Record<Tier, string> = { basic: "كل اللي يحتاجه زواجك، مرتب", tklh: "ليلة كاملة بكل تفاصيلها، وكل شي علينا", premium: "خطوة فوق الأساسية، وفيها الفرقة" };
export const ORDER = ["hall", "decor", "dinner", "hosp", "photo", "band", "sound", "cars"] as const;
export type Service = typeof ORDER[number];
export type Slot = "hall" | "entrance" | "table" | "kosha" | "terrace" | "dinner" | "photoM" | "photoW" | "band" | "dj" | "vip" | "car";
export const SERVICE_NAMES: Record<Service, string> = { hall: "قاعة", decor: "تنسيق وديكور", dinner: "عشاء", hosp: "ضيافة", photo: "تصوير", band: "فرقة", sound: "صوتيات", cars: "سيارات" };
export const SVC_SLOTS: Record<Service, Slot[]> = { hall: ["hall"], decor: ["entrance", "table", "kosha", "terrace"], dinner: [], hosp: ["vip"], photo: ["photoM", "photoW"], band: ["band"], sound: ["dj"], cars: ["car"] };
export const DECOR_SLOTS: Slot[] = ["entrance", "table", "kosha", "terrace"];
export const SLOT_NAMES: Record<Slot, string> = { hall: "القاعة", entrance: "مدخل الاستقبال", table: "طاولة الاستقبال", kosha: "الكوشة", terrace: "تعليقة السقف والممر (التراس)", dinner: "العشاء", photoM: "تصوير قسم الرجال", photoW: "تصوير قسم النساء", band: "الفرقة الشعبية", dj: "DJ قسم النساء", vip: "طاولات ضيافة VIP للممر", car: "سيارة العريس" };
export const OPTIONAL_SLOTS: Slot[] = ["terrace", "photoM", "photoW", "band", "dj", "vip", "car"];
export interface EventDetails { date: string; men: number; women: number; type: string }
export const DEFAULT_EVENT: EventDetails = { date: "2026-12-24", men: 100, women: 100, type: "زواج" };
/** `look` = the package's decor line: its price follows the package level and stays when the customer changes pieces (`lookCustom`, estimated until the coordinator confirms). `carFixed` = the package's car line price (driver included); it applies whenever that car is the chosen one, whatever the driver switch says. */
export type Selections = Record<Slot, string | null> & { _ex: Record<string, boolean>; look?: string | null; lookCustom?: boolean; carFixed?: { id: string; price: number } | null; carColor?: string; studio?: Studio; studioV2?: DesignV2; decorCall?: DecorCall; decorMode?: "call" | "studio"; asks?: { items: string[]; other?: string } };
export interface PackageState { event: EventDetails; selections: Selections; services: Service[]; quantities: Record<string, number>; modified: boolean }
/** `cost` = price inside a package (base); `solo` = price when the service is bought alone. */
export interface Option { id: string; name: string; description: string; cost: number; solo?: number; img?: string; thumb?: string; gallery?: string[]; galleryThumbs?: string[]; photos?: string[]; temp?: boolean; available?: boolean; reason?: string; cls?: string; featured?: boolean; pending?: "venue" | "car" }
export interface Extra { key: string; name: string; description: string; unit: number; solo?: number; quantity: number; adjustable?: boolean; optional?: boolean }
export const sale = (price: number) => price;
export const num = (value: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
export const dayType = (date: string): "mid" | "we" | "fri" => { const day = new Date(`${date}T12:00:00`).getDay(); return day === 5 ? "fri" : day === 4 || day === 6 ? "we" : "mid"; };
export function venueState(v: Venue, event: EventDetails): { ok: boolean; why?: string } {
  if (v.price[dayType(event.date)] == null) return { ok: false, why: "متاحة وسط الأسبوع فقط" };
  if (event.men > v.capMen || event.women > v.capWomen) return { ok: false, why: `تكفي ${v.capMen} رجال و ${v.capWomen} نساء` };
  return { ok: true };
}
/** Which package section an event belongs to: guests on one side only = that section, otherwise القسمين. */
export const sectionOf = (event: EventDetails): Section => event.men > 0 && event.women <= 0 ? "men" : event.women > 0 && event.men <= 0 ? "women" : "both";
export const PACKAGE_VENUE = "amsiya";
/** The packages' venue is قاعة أمسية; when it cannot take the guests or date, the lowest-priced venue that can. */
export function hallFor(_tier: Tier, event: EventDetails): string | null {
  const dt = dayType(event.date);
  const pool = CATALOG.venues.filter(v => venueState(v, event).ok).sort((a, b) => (a.price[dt] ?? 0) - (b.price[dt] ?? 0));
  return (pool.find(v => v.id === PACKAGE_VENUE) ?? pool[0])?.id ?? null;
}
const BAND14 = linePrice("m-plus", "الفرقة");
const INCENSE = { standard: linePrice("m-tklh", "البخور والعود"), premium: linePrice("m-plus", "البخور والعود") };
const carId = (index: number) => `car${index + 1}`;
/** The picks that make each ready package (per section), so an untouched package totals exactly its supplied lines. */
export function tierPick(tier: Tier, event: EventDetails): Selections {
  const section = sectionOf(event); const m = section !== "women"; const w = section !== "men"; const mid = tier === "tklh"; const top = tier === "premium";
  const carPrice = linePrice("m-plus", "سيارة العريس");
  return { hall: hallFor(tier, event), kosha: null, entrance: null, table: null, terrace: null, vip: null, dinner: null, dj: null, look: w ? lookFor(tier, section)?.id ?? null : null,
    photoM: m ? (top ? "pm5" : mid ? "pm2" : "pm1") : null, photoW: w ? (top ? "pw3" : mid ? "pw2" : "pw1") : null, band: m ? (top ? "b14" : mid ? "b10" : null) : null,
    car: m && top ? carId(0) : null, carFixed: m && top ? { id: carId(0), price: carPrice } : null,
    _ex: { driver: m && top, incM: m && mid, incMx: m && top, incW: w && mid, incWx: w && top, "x-k1": w && (mid || top), "x-k2": w && top, "x-promo": w && top, "x-m6": w && top } };
}
export function tierServices(tier: Tier, event: EventDetails): Service[] {
  const section = sectionOf(event); const m = section !== "women"; const w = section !== "men";
  return ORDER.filter(s => s === "hall" || s === "dinner" || s === "hosp" || s === "photo" || (s === "decor" && w) || (s === "band" && m && tier !== "basic") || (s === "cars" && m && tier === "premium"));
}
/** A package's own contents plus other picks. The planner no longer uses it (R9: only the services the visitor picked appear); kept for the package page. */
export const packageServices = (tier: Tier, event: EventDetails, picked: Service[] = []): Service[] => { const own = tierServices(tier, event); return ORDER.filter(s => own.includes(s) || picked.includes(s)); };
export const createPackage = (tier: Tier, event = DEFAULT_EVENT): PackageState => ({ event: { ...event }, selections: tierPick(tier, event), services: tierServices(tier, event), quantities: {}, modified: false });
/** Customising a package's decor: the decor line keeps the package price, the matching catalog pieces fill any empty decor slot, and the price is marked estimated. */
export function clearLook(selections: Selections): Selections {
  const look = lookOf(selections.look); if (!look) return selections;
  const seed = { kosha: ({ A: "K-H19", B: "K-H21", C: "K-H3" } as const)[look.cls], ...completeDecor(look.cls) };
  return { ...selections, lookCustom: true, kosha: selections.kosha ?? seed.kosha, entrance: selections.entrance ?? seed.entrance, table: selections.table ?? seed.table, terrace: selections.terrace ?? seed.terrace };
}
export function optionsFor(slot: Slot, state: PackageState): Option[] {
  const { event, selections } = state; const dt = dayType(event.date);
  if (slot === "hall") return CATALOG.venues.map(v => { const st = venueState(v, event); return { id: v.id, name: v.name, description: `${v.type} · ${v.area} · ${v.mode}`, cost: v.price[dt] ?? 0, solo: v.solo?.[dt] ?? undefined, img: v.photos[0], photos: v.photos.length ? v.photos : undefined, temp: v.tempPhotos, available: st.ok, reason: st.why, pending: v.photosPending ? "venue" as const : undefined }; });
  if (["entrance", "table", "kosha", "terrace", "vip"].includes(slot)) return CATALOG.decor.filter(x => x.kind === slot && (event.type === "حفلات تخرج" || !x.tags.includes("graduation")) && (x.type !== "طاولة شبكة" || /خطوبة|ملكة/.test(event.type) || selections.table === x.id)).map(x => ({ id: x.id, name: x.code, description: x.desc + (slot === "vip" ? " · طقم 8 طاولات" : ""), cost: x.price, solo: x.solo, img: x.img, cls: x.cls, featured: x.featured }));
  const P = V2.photography;
  if (slot === "photoM") return P.men.map((x, i) => ({ id: `pm${i + 1}`, name: x.n, description: [x.hours, ...x.includes].join(" · "), cost: x.base, solo: x.solo, featured: x.popular }));
  if (slot === "photoW") return P.women.map((x, i) => ({ id: `pw${i + 1}`, name: x.n, description: [x.hours, ...x.includes].join(" · "), cost: x.base, solo: x.solo, featured: x.popular }));
  if (slot === "band") return [{ id: "b10", name: "فرقة 10 أشخاص", description: "عرضة نجدية وسامري · 4 ساعات", cost: V2.band.ten.base, solo: V2.band.ten.solo }, { id: "b14", name: "فرقة 14 شخص", description: "عرضة نجدية وسامري · 4 ساعات", cost: BAND14 }];
  if (slot === "dj") return [{ id: "djb", name: "DJ أساسي", description: "جهاز DJ + 2 سماعة + مشرفة", cost: 1220 }, { id: "djp", name: "DJ متقدم", description: "جهاز DJ + 4 سماعات + مشرفة", cost: 1760 }];
  if (slot === "car") { const driver = !!selections._ex?.driver; const list = V2.cars.list.map((c, i) => { const id = carId(i); const p = carPhotos(c.en, c.year); const fixed = selections.carFixed?.id === id && selections.car === id ? selections.carFixed.price : null; return { id, name: `${c.n} ${c.year}`, description: driver ? "مع سائق 12 ساعة" : "سعر اليوم", cost: fixed ?? (driver ? c.driver : c.base), solo: driver ? c.driver : c.solo, thumb: p?.thumbs[0], gallery: p?.full, galleryThumbs: p?.thumbs, pending: p ? undefined : "car" as const }; }); return [...list.filter(o => o.gallery), ...list.filter(o => !o.gallery)]; }
  return [];
}
/** Quantity-priced items of a service. Coverage rules come from the price file: قهوجي لكل 300 رجل، صبّاب لكل 50 رجل، مقدمة ضيافة لكل 42 امرأة، ذبيحة لكل 20 رجل. */
export function extras(service: Service, event: EventDetails, selections?: Selections): Extra[] {
  const { men, women } = event; const H = V2.hospitality; const D = V2.dinner; const list: Extra[] = [];
  if (service === "sound") return [{ key: "zaffa", name: "كشاف الزفة", description: "مع مشرفة", unit: 540, quantity: 1, optional: true }, { key: "smoke", name: "جهاز البخار", description: "مع مشرفة", unit: 540, quantity: 1, optional: true }];
  if (service === "hosp") {
    if (men > 0) list.push({ key: "qahwaji", name: `${H.qahwaji.n} · قسم الرجال`, description: H.qahwaji.rule, unit: H.qahwaji.base, solo: H.qahwaji.solo, quantity: Math.ceil(men / 300), adjustable: true }, { key: "sabbab", name: `${H.sabbab.n} · قسم الرجال`, description: H.sabbab.rule, unit: H.sabbab.base, solo: H.sabbab.solo, quantity: Math.ceil(men / 50), adjustable: true });
    if (women > 0) list.push({ key: "hostess", name: `${H.hostess.n} · قسم النساء`, description: H.hostess.rule, unit: H.hostess.base, solo: H.hostess.solo, quantity: Math.ceil(women / 42), adjustable: true });
    if (men > 0) list.push({ key: "incM", name: "ركن بخور وعود · قسم الرجال", description: "مبخرة وعود عند الاستقبال · السعر تقديري", unit: INCENSE.standard, quantity: 1, optional: true }, { key: "incMx", name: "ركن بخور وعود فاخر · قسم الرجال", description: "عود فاخر ومبخّر يدور على الضيوف طول الحفل · السعر تقديري", unit: INCENSE.premium, quantity: 1, optional: true });
    if (women > 0) list.push({ key: "incW", name: "ركن بخور وعود · قسم النساء", description: "مبخرة وعود عند الاستقبال · السعر تقديري", unit: INCENSE.standard, quantity: 1, optional: true }, { key: "incWx", name: "ركن بخور وعود فاخر · قسم النساء", description: "عود فاخر ومبخّرة تدور على الضيفات طول الحفل · السعر تقديري", unit: INCENSE.premium, quantity: 1, optional: true });
  }
  if (service === "dinner") {
    if (men > 0) list.push({ key: "cook", name: "طبخ الذبايح · قسم الرجال", description: `${D.cook.rule} · حنا نطبخ ونقدم مع المشاريب والجريش والقرصان`, unit: D.cook.base, solo: D.cook.solo, quantity: Math.ceil(men / 20), adjustable: true }, { key: "buffetM", name: "بوفيه الرجال", description: `${D.buffet.base} ريال للشخص`, unit: D.buffet.base, solo: D.buffet.solo, quantity: men, adjustable: true, optional: true });
    if (women > 0) list.push({ key: "buffetW", name: "بوفيه النساء", description: `12 سخان · ${D.buffet.base} ريال للشخص`, unit: D.buffet.base, solo: D.buffet.solo, quantity: women, adjustable: true });
  }
  if (service === "photo" && women > 0 && (!selections || selections.photoW)) for (const x of V2.photography.womenAddons) list.push({ key: x.id, name: x.n, description: "إضافات تصوير النساء", unit: x.base, solo: x.solo, quantity: 1, optional: true });
  if (service === "band" && (!selections || selections.band)) list.push({ key: "bandx", name: "شخص إضافي في الفرقة", description: "", unit: V2.band.extra.base, solo: V2.band.extra.solo, quantity: 1, adjustable: true, optional: true });
  return list;
}
export const slotLine = (slot: Slot, state: PackageState) => optionsFor(slot, state).find(o => o.id === state.selections[slot]);
const extrasOn = (service: Service, state: PackageState) => extras(service, state.event, state.selections).filter(x => !x.optional || state.selections._ex?.[x.key]);
export function svcTotal(service: Service, state: PackageState): number {
  if (!state.services.includes(service)) return 0;
  const look = service === "decor" ? lookOf(state.selections.look) : null;
  const slots = look ? look.price : SVC_SLOTS[service].reduce((sum, slot) => sum + (slotLine(slot, state)?.cost ?? 0), 0);
  return slots + extrasOn(service, state).reduce((sum, x) => sum + x.unit * (state.quantities[x.key] ?? x.quantity), 0);
}
/** What a service currently holds, in words, for cards, summaries and the WhatsApp follow-up. */
export function svcLabel(service: Service, state: PackageState): string {
  const look = service === "decor" ? lookOf(state.selections.look) : null;
  const picks = look && !state.selections.lookCustom ? [`تنسيق «${look.name}» كامل`] : SVC_SLOTS[service].map(slot => slotLine(slot, state)?.name).filter(Boolean) as string[];
  if (service === "cars" && picks.length && state.selections._ex?.driver) picks[0] += " · مع سائق 12 ساعة";
  return [...picks, ...extrasOn(service, state).map(x => { const q = state.quantities[x.key] ?? x.quantity; return q > 1 ? `${num(q)} × ${x.name}` : x.name; })].join(" · ");
}
export const grand = (state: PackageState) => ORDER.reduce((sum, svc) => sum + svcTotal(svc, state), 0);
export const totalOf = (selections: Selections, state: PackageState) => grand({ ...state, selections });
export const tierTotal = (tier: Tier, state: PackageState) => totalOf(tierPick(tier, state.event), state);
export const deposit = (total: number) => Math.ceil(total * .2 / 500) * 500;
export const paymentSchedule = (total: number) => { const first = deposit(total); const month = (total - first) * .6; return { first, month, week: total - first - month }; };
export const dateLabel = (date: string) => new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${date}T12:00:00`));
export function weekdaySaving(state: PackageState) {
  const venue = CATALOG.venues.find(v => v.id === state.selections.hall);
  if (!venue || dayType(state.event.date) === "mid") return null;
  const saving = (venue.price[dayType(state.event.date)] ?? 0) - (venue.price.mid ?? 0);
  if (saving <= 0) return null;
  for (const offset of [-1, -2, -3, 1, 2, 3]) { const d = new Date(`${state.event.date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + offset); const date = d.toISOString().slice(0, 10); if (dayType(date) === "mid") return { date, saving, venue: venue.name }; }
  return null;
}
export interface GalleryImage { path: string; title: string; description: string; group: "hall" | "decor"; temp?: boolean }
export function galleryImages(state: PackageState): GalleryImage[] {
  const images: GalleryImage[] = [];
  const venue = CATALOG.venues.find(v => v.id === state.selections.hall);
  if (state.services.includes("hall") && venue) images.push(...venue.photos.map(path => ({ path, title: venue.name, description: `${venue.type} · ${venue.area}`, group: "hall" as const, temp: venue.tempPhotos })));
  for (const slot of ["kosha", "entrance", "table", "terrace", "vip"] as Slot[]) { if (!state.services.includes(slot === "vip" ? "hosp" : "decor")) continue; const o = slotLine(slot, state); if (o?.img) images.push({ path: o.img, title: `${SLOT_NAMES[slot]} · ${o.name}`, description: o.description, group: "decor" }); }
  return images;
}
export function whatsappUrl(tier: Tier, state: PackageState, ticket?: string) {
  const lines = ORDER.filter(s => state.services.includes(s)).map(s => `${SERVICE_NAMES[s]}: ${svcLabel(s, state)} · ${num(svcTotal(s, state))} ر.س`);
  const text = [`${TIER_NAMES[tier]}${ticket ? ` · ${ticket}` : ""}`, `التاريخ: ${state.event.date}`, `${state.event.men} رجل + ${state.event.women} امرأة`, ...lines, ...(state.selections.studio ? [`تصوري: ${studioText(state.selections.studio)}`, ...(state.selections.studio.notes ? [`ملاحظاتي: ${state.selections.studio.notes}`] : [])] : []), ...(state.selections.decorCall ? [`مكالمة مع منسق: ${state.selections.decorCall.slot}`] : []), `الإجمالي: ${num(grand(state))} ر.س`].join("\n");
  return `https://wa.me/966564343704?text=${encodeURIComponent(text)}`;
}