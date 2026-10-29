import { CATALOG, type Venue } from "@/data/tklhCatalog";
import { studioText, type Studio, type DecorCall } from "@/lib/decorStudio";
import type { DesignV2 } from "@/lib/decor/schema";

export const TIERS = ["basic", "tklh", "premium"] as const;
export type Tier = typeof TIERS[number];
export const REC_TIER: Tier = "tklh";
export const TIER_NAMES: Record<Tier, string> = { basic: "الأساسية", tklh: "تكله", premium: "المميزة" };
export const TIER_DESCRIPTIONS: Record<Tier, string> = { basic: "كل اللي تحتاجه ليلتك، مرتب ومضمون", tklh: "ليلة كاملة بكل تفاصيلها، وكل شي علينا", premium: "خطوة فوق الأساسية، وفيها الفرقة" };
export const ORDER = ["hall", "decor", "dinner", "hosp", "photo", "band", "sound", "cars"] as const;
export type Service = typeof ORDER[number];
export type Slot = "hall" | "entrance" | "table" | "kosha" | "terrace" | "dinner" | "photoM" | "photoW" | "band" | "dj" | "vip";
export const SERVICE_NAMES: Record<Service, string> = { hall: "قاعة", decor: "تنسيق وديكور", dinner: "عشاء", hosp: "ضيافة", photo: "تصوير", band: "فرقة", sound: "صوتيات", cars: "سيارات" };
export const SVC_SLOTS: Record<Service, Slot[]> = { hall: ["hall"], decor: ["entrance", "table", "kosha", "terrace"], dinner: ["dinner"], hosp: ["vip"], photo: ["photoM", "photoW"], band: ["band"], sound: ["dj"], cars: [] };
export const SLOT_NAMES: Record<Slot, string> = { hall: "القاعة", entrance: "مدخل الاستقبال", table: "طاولة الاستقبال", kosha: "الكوشة", terrace: "تعليقة السقف والممر (التراس)", dinner: "العشاء", photoM: "تصوير قسم الرجال", photoW: "تصوير قسم النساء", band: "الفرقة الشعبية", dj: "DJ قسم النساء", vip: "طاولات ضيافة VIP للممر" };
export const OPTIONAL_SLOTS: Slot[] = ["terrace", "photoM", "photoW", "band", "dj", "vip"];
export interface EventDetails { date: string; men: number; women: number; type: string }
export const DEFAULT_EVENT: EventDetails = { date: "2026-11-19", men: 100, women: 100, type: "زواج" };
export type Selections = Record<Slot, string | null> & { _ex: Record<string, boolean>; studio?: Studio; studioV2?: DesignV2; decorCall?: DecorCall; decorMode?: "call" | "studio" };
export interface PackageState { event: EventDetails; selections: Selections; services: Service[]; quantities: Record<string, number>; modified: boolean }
export interface Option { id: string; name: string; description: string; cost: number; img?: string; photos?: string[]; temp?: boolean; available?: boolean; reason?: string; cls?: string; featured?: boolean }
export interface Extra { key: string; name: string; description: string; unit: number; quantity: number; adjustable?: boolean; optional?: boolean }
export const sale = (price: number) => price;
export const num = (value: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
export const dayType = (date: string): "mid" | "we" | "fri" => { const day = new Date(`${date}T12:00:00`).getDay(); return day === 5 ? "fri" : day === 4 || day === 6 ? "we" : "mid"; };
export function venueState(v: Venue, event: EventDetails): { ok: boolean; why?: string } {
  if (v.price[dayType(event.date)] == null) return { ok: false, why: "متاحة وسط الأسبوع فقط" };
  if (event.men > v.capMen || event.women > v.capWomen) return { ok: false, why: `تكفي ${v.capMen} رجال و ${v.capWomen} نساء` };
  return { ok: true };
}
export function hallFor(tier: Tier, event: EventDetails): string | null {
  const dt = dayType(event.date);
  const pool = CATALOG.venues.filter(v => venueState(v, event).ok).sort((a, b) => (a.price[dt] ?? 0) - (b.price[dt] ?? 0));
  const first = pool[0]; if (!first) return null;
  if (tier === "tklh") return (pool.find(v => (v.price[dt] ?? 0) >= (first.price[dt] ?? 0) * 1.8) ?? pool[pool.length - 1]).id;
  return first.id;
}
export function tierPick(tier: Tier, event: EventDetails): Selections {
  const d = tier === "basic" ? ["K-H3", "E-A102", "R-H1103"] : tier === "tklh" ? ["K-H19", "E-A113", "R-H1110"] : ["K-H20", "E-A110", "R-H1112"];
  return { hall: hallFor(tier, event), kosha: d[0], entrance: d[1], table: d[2], terrace: tier === "tklh" ? "T-5004" : null, dinner: "full", photoM: tier === "tklh" ? "md" : "m", photoW: "w", band: tier === "basic" ? null : tier === "tklh" ? "b14" : "b10", dj: tier === "tklh" ? "djp" : "djb", vip: tier === "tklh" ? "S-s3" : null, _ex: { zaffa: tier === "tklh", smoke: tier === "tklh", wasifa: tier !== "basic", fruit: true } };
}
export const createPackage = (tier: Tier, event = DEFAULT_EVENT): PackageState => ({ event: { ...event }, selections: tierPick(tier, event), services: ORDER.filter(s => s !== "cars"), quantities: {}, modified: false });
export function optionsFor(slot: Slot, state: PackageState): Option[] {
  const { event, quantities } = state;
  if (slot === "hall") return CATALOG.venues.map(v => { const st = venueState(v, event); return { id: v.id, name: v.name, description: `${v.type} · ${v.area} · ${v.mode}`, cost: v.price[dayType(event.date)] ?? 0, img: v.photos[0], photos: v.photos, temp: v.tempPhotos, available: st.ok, reason: st.why }; });
  if (["entrance", "table", "kosha", "terrace", "vip"].includes(slot)) return CATALOG.decor.filter(x => x.kind === slot && (event.type === "حفلات تخرج" || !x.tags.includes("graduation")) && (x.type !== "طاولة شبكة" || /خطوبة|ملكة/.test(event.type) || state.selections.table === x.id)).map(x => ({ id: x.id, name: x.code, description: x.desc + (slot === "vip" ? " · طقم 8 طاولات" : ""), cost: x.price, img: x.img, cls: x.cls, featured: x.featured }));
  const n = event.men + event.women;
  const sheep = quantities.sheep ?? Math.ceil(n / 10);
  if (slot === "dinner") return [{ id: "full", name: "عشاء متكامل", description: `72 للفرد · ${n} ضيف`, cost: Math.ceil(72 * n / 10) * 10 }, { id: "sheep", name: "طبخ ذبايحك", description: `${sheep} ذبيحة تجيبها، ونطبخها ونقدمها · 240 للذبيحة`, cost: 240 * sheep }];
  if (slot === "photoM") return [{ id: "m", name: "مصوران", description: "فيديو وصور غير محدودة · برومو 8 دقائق", cost: 3380 }, { id: "md", name: "مصوران + درون", description: "نفس التغطية مع لقطات جوية", cost: 4050 }];
  if (slot === "photoW") return [{ id: "w", name: "مصورة", description: "تغطية قسم النساء كاملة", cost: 8100 }];
  if (slot === "band") return [10, 14, 18].map(n => ({ id: `b${n}`, name: `فرقة ${n} رجال`, description: "عرضة استقبال بالزي الرسمي وسيوف وأعلام، وسامري بعد العشاء · 4 ساعات", cost: ({ 10: 4320, 14: 6210, 18: 8100 } as Record<number, number>)[n] }));
  if (slot === "dj") return [{ id: "djb", name: "DJ أساسي", description: "جهاز DJ + 2 سماعة + مشرفة", cost: 1220 }, { id: "djp", name: "DJ متقدم", description: "جهاز DJ + 4 سماعات + مشرفة", cost: 1760 }];
  return [];
}
export function extras(service: Service, event: EventDetails): Extra[] {
  const n = event.men + event.women;
  if (service === "sound") return [{ key: "zaffa", name: "كشاف الزفة", description: "مع مشرفة", unit: 540, quantity: 1, optional: true }, { key: "smoke", name: "جهاز البخار", description: "مع مشرفة", unit: 540, quantity: 1, optional: true }];
  if (service !== "hosp") return [];
  return [
    { key: "qahwaji", name: "قهوجي · قسم الرجال", description: "شاهي وقهوة ونعناع مع العدة لكل الضيوف", unit: 780, quantity: 1 },
    { key: "qahwajia", name: "قهوجية · قسم النساء", description: "شاهي وقهوة ونعناع لكل الضيوف", unit: 810, quantity: 1 },
    { key: "sabbab", name: "صبّاب بالزي السعودي", description: "واحد لكل 50 رجل", unit: 170, quantity: Math.max(1, Math.ceil(event.men / 50)), adjustable: true },
    { key: "trays", name: "صواني ضيافة حالي ومالح", description: "صينية لكل 50 ضيف", unit: 250, quantity: Math.max(2, Math.ceil(n / 50)), adjustable: true },
    { key: "fruit", name: "فواكه", description: "", unit: 410, quantity: 1, optional: true },
    { key: "tdeco", name: "تزيين طاولات القاعة", description: "فازة وورد، مناديل، صحون، كارت ترحيب · للطاولة", unit: 60, quantity: Math.ceil(n / 8), adjustable: true, optional: true },
    { key: "cleanM", name: "عامل نظافة · الرجال", description: "واحد لكل 100 رجل", unit: 170, quantity: Math.max(1, Math.ceil(event.men / 100)), adjustable: true },
    { key: "workerW", name: "عاملة · النساء", description: "واحدة لكل 50 امرأة", unit: 210, quantity: Math.max(1, Math.ceil(event.women / 50)), adjustable: true },
    { key: "wasifa", name: "وصيفة", description: "", unit: 540, quantity: 1, optional: true },
    { key: "tools", name: "أدوات النظافة", description: "", unit: 1350, quantity: 1 }
  ];
}
export const slotLine = (slot: Slot, state: PackageState) => optionsFor(slot, state).find(o => o.id === state.selections[slot]);
export function svcTotal(service: Service, state: PackageState): number {
  if (!state.services.includes(service)) return 0;
  return SVC_SLOTS[service].reduce((sum, slot) => sum + (slotLine(slot, state)?.cost ?? 0), 0) + extras(service, state.event).reduce((sum, x) => sum + ((!x.optional || state.selections._ex[x.key]) ? x.unit * (state.quantities[x.key] ?? x.quantity) : 0), 0);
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
  const lines = ORDER.filter(s => state.services.includes(s)).map(s => `${SERVICE_NAMES[s]}: ${SVC_SLOTS[s].map(sl => slotLine(sl, state)?.name).filter(Boolean).join(" / ")} · ${num(svcTotal(s, state))} ر.س`);
  const text = [`باقة ${TIER_NAMES[tier]}${ticket ? ` · ${ticket}` : ""}`, `التاريخ: ${state.event.date}`, `${state.event.men} رجل + ${state.event.women} امرأة`, ...lines, ...(state.selections.studio ? [`تصوري: ${studioText(state.selections.studio)}`, ...(state.selections.studio.notes ? [`ملاحظاتي: ${state.selections.studio.notes}`] : [])] : []), ...(state.selections.decorCall ? [`مكالمة مع منسق: ${state.selections.decorCall.slot}`] : []), `الإجمالي: ${num(grand(state))} ر.س`].join("\n");
  return `https://wa.me/966564343704?text=${encodeURIComponent(text)}`;
}