import { CATALOG, type DecorItem, type Venue } from "@/data/tklhCatalog";
import { DEALS, V2, type DayKey, type Deal } from "@/data/tklhCatalog.v2";
import { dealLines, tenPercentRule } from "@/lib/packageDeals";
import { DEFAULT_EVENT, dayType, num } from "@/lib/tklhPackages";
import { carPhotos } from "@/design/carPhotos";
import { DECOR_LOOKS, lookLineName } from "@/design/decorLooks";
import { designSummary, isPieceKind, parsePieceDesign, pieceDetail, type PieceDesign } from "@/lib/decor/pieces";
import { PACKAGE_NAMES, VENUE_EN } from "@/design/packageNames";
import { CAR_MAX_DAYS, DECOR_SUB_NAMES, PHOTO_EN, ROLES, VENUE_NAME_EN, VENUE_WORDS_EN, type Cat, type DecorSub, type OrderCat, type Pair, type RoleId } from "@/design/store";

/**
 * The order (cart) of the services store. A line stores only what the customer chose (key, quantity and a few
 * options); names and prices are read from the approved price file every time, so a stored order can never
 * carry an old price, a cost, or any personal data.
 * Keys: venue:<id> · decor:<id> · hosp:<role> · dinner:cook|buffet · photo:m1..m5|w1..w3|x-… · band:b10|extra · car:<index> · pkg:<deal key>
 */
/** `studio`: the choices made in «صمّم تنسيقك» (a decor piece keeps its own; a package keeps the whole design). */
export interface CartLine { key: string; qty: number; color?: number; driver?: boolean; look?: string; studio?: PieceDesign }
export interface OrderItem { key: string; cat: OrderCat; id: string; qty: number; name: Pair; detail: Pair; unit: number; thumb?: string }
export interface OrderForm { date: string; men: string; women: string }

export const catOf = (key: string) => key.slice(0, key.indexOf(":")) as OrderCat;
export const idOf = (key: string) => key.slice(key.indexOf(":") + 1);
const en = (word: string) => VENUE_WORDS_EN[word] ?? word;

/** Day type of the order's date; without a date the mid-week price is shown as the starting price. */
export const dayOf = (date: string): DayKey => (/^\d{4}-\d{2}-\d{2}$/.test(date) ? dayType(date) : "mid");
/** A venue bought on its own: the solo price of that day, as supplied. */
export const venuePrice = (v: Venue, day: DayKey = "mid"): number | null => v.solo?.[day] ?? v.solo?.mid ?? null;
export const storeVenues = () => CATALOG.venues;
/** Decor pieces sold in the store: the wedding pieces that have a single-service price. */
export const storeDecor = (kind: DecorSub): DecorItem[] => CATALOG.decor.filter(x => x.kind === kind && x.solo != null && !x.tags.includes("graduation") && x.type !== "طاولة شبكة");
export const decorName = (x: DecorItem): Pair => [`${DECOR_SUB_NAMES[x.kind].one[0]} ${x.code}`, `${DECOR_SUB_NAMES[x.kind].one[1]} ${x.code}`];
export const daysText = (days: number): Pair => [days === 1 ? "يوم واحد" : days === 2 ? "يومين" : `${days} أيام`, days === 1 ? "1 day" : `${days} days`];
const SECTION_TEXT: Record<Deal["section"], Pair> = { men: ["قسم الرجال", "Men's section"], women: ["قسم النساء", "Women's section"], both: ["القسمين", "Both sections"] };
export const packageGuests = (section: Deal["section"]) => ({ men: section === "women" ? 0 : DEFAULT_EVENT.men, women: section === "men" ? 0 : DEFAULT_EVENT.women });
const guestsPair = (men: number, women: number): Pair => [
  [men ? `${num(men)} رجل` : "", women ? `${num(women)} امرأة` : ""].filter(Boolean).join(" و"),
  [men ? `${num(men)} men` : "", women ? `${num(women)} women` : ""].filter(Boolean).join(" and "),
];
const LAB_CAT: Record<string, Cat> = { "المكان": "venue", "التنسيق": "decor", "الضيافة": "hosp", "العشاء": "dinner", "التصوير": "photo", "الفرقة": "band", "سيارة العريس": "car" };
/** Services a ready package already holds, so the order does not offer them again. */
export const packageIncludes = (dealKey: string): Cat[] => { const deal = DEALS.find(d => d.key === dealKey); return deal ? [...new Set(dealLines(deal).map(l => LAB_CAT[l.lab]).filter(Boolean))] : []; };

/** Name, detail and unit price of a line, read from the price file. Returns null for a line that no longer exists. */
export function resolve(line: CartLine, day: DayKey = "mid"): OrderItem | null {
  const cat = catOf(line.key); const id = idOf(line.key); const qty = Math.max(1, Math.floor(Number(line.qty)) || 1);
  const item = (name: Pair, detail: Pair, unit: number, q = 1, thumb?: string): OrderItem => ({ key: line.key, cat, id, qty: q, name, detail, unit, thumb });
  if (cat === "venue") {
    const v = CATALOG.venues.find(x => x.id === id); const unit = v ? venuePrice(v, day) : null;
    return v && unit != null ? item([v.name, VENUE_NAME_EN[v.id] ?? v.name], [`${v.type} · ${v.area}`, `${en(v.type)} · ${en(v.area)}`], unit) : null;
  }
  if (cat === "decor") {
    const x = CATALOG.decor.find(d => d.id === id);
    return x && x.solo != null ? item(decorName(x), line.studio && isPieceKind(x.kind) ? pieceDetail(x.kind, line.studio) : [x.desc, ""], x.solo) : null;
  }
  if (cat === "hosp") {
    const role = ROLES[id as RoleId]; const price = V2.hospitality[id as RoleId]; if (!role || !price) return null;
    const men = role.section === "men";
    return item([`${price.n} · ${men ? "قسم الرجال" : "قسم النساء"}`, `${role.name[1]} · ${men ? "men's section" : "women's section"}`], [price.rule, role.ruleEn], price.solo, qty);
  }
  if (cat === "dinner") {
    if (id === "cook") return item(["طبخ الذبايح", "Cooking the sheep"], ["السعر للذبيحة", "Price per sheep"], V2.dinner.cook.solo, qty);
    if (id === "buffet") return item(["بوفيه", "Buffet"], ["12 سخان · السعر للشخص", "12 warmers · price per person"], V2.dinner.buffet.solo, qty);
    return null;
  }
  if (cat === "photo") {
    const P = V2.photography; const side = id[0]; const i = Number(id.slice(1)) - 1;
    if (side === "m" && P.men[i]) return item([`تصوير الرجال · الباقة ${i + 1}`, `Men's photography · package ${i + 1}`], [`${P.men[i].n} · ${P.men[i].hours}`, `${PHOTO_EN.men[i].n} · ${PHOTO_EN.men[i].hours}`], P.men[i].solo);
    if (side === "w" && P.women[i]) return item([`تصوير النساء · الباقة ${i + 1}`, `Women's photography · package ${i + 1}`], [`${P.women[i].n} · ${P.women[i].hours}`, `${PHOTO_EN.women[i].n} · ${PHOTO_EN.women[i].hours}`], P.women[i].solo);
    const x = P.womenAddons.find(a => a.id === id);
    return x ? item([x.n, PHOTO_EN.addons[x.id] ?? x.n], ["إضافات تصوير النساء", "Women's photography add-on"], x.solo) : null;
  }
  if (cat === "band") {
    if (id === "b10") return item(["فرقة 10 أشخاص", "Band of 10"], ["عرضة نجدية وسامري · 4 ساعات", "Najdi ardah and samri · 4 hours"], V2.band.ten.solo);
    if (id === "extra") return item(["شخص إضافي في الفرقة", "Extra band member"], ["فوق العشرة", "On top of the ten"], V2.band.extra.solo, qty);
    return null;
  }
  if (cat === "car") {
    const i = Number(id); const c = Number.isInteger(i) ? V2.cars.list[i] : undefined; if (!c) return null;
    const color = V2.cars.colors[line.color ?? 0] ?? V2.cars.colors[0]; const days = Math.min(CAR_MAX_DAYS, qty); const d = daysText(days);
    return item([`${c.n} ${c.year}`, `${c.en} ${c.year}`],
      [[color.ar, line.driver ? "مع سائق 12 ساعة" : "", d[0]].filter(Boolean).join(" · "), [color.en, line.driver ? "with a driver for 12 hours" : "", d[1]].filter(Boolean).join(" · ")],
      line.driver ? c.driver : c.solo, days, carPhotos(c.en, c.year)?.thumbs[0]);
  }
  if (cat === "pkg") {
    const deal = DEALS.find(d => d.key === id); if (!deal) return null;
    const look = line.look ? DECOR_LOOKS.find(l => l.id === line.look) : undefined; const g = packageGuests(deal.section); const guests = guestsPair(g.men, g.women);
    const venue = V2.venues.find(v => v.id === "amsiya")?.name ?? ""; const lookName = look ? lookLineName(look) : (["", ""] as Pair);
    const mine = line.studio && look ? designSummary(line.studio) : null; // the customer's own design: the package price does not change
    return item(PACKAGE_NAMES[deal.tier], [[SECTION_TEXT[deal.section][0], venue, guests[0], lookName[0], mine ? `تنسيقك: ${mine[0]}` : ""].filter(Boolean).join(" · "), [SECTION_TEXT[deal.section][1], VENUE_EN, guests[1], lookName[1], mine ? `Your design: ${mine[1]}` : ""].filter(Boolean).join(" · ")], deal.total);
  }
  return null;
}

/** Adds or updates a line. One venue, one car and one package per order; one photography package per section. */
export function putLine(lines: CartLine[], line: CartLine): CartLine[] {
  const cat = catOf(line.key); const id = idOf(line.key);
  const clash = (k: string) => k !== line.key && (
    (cat === "venue" || cat === "car" || cat === "pkg") ? catOf(k) === cat
      : cat === "photo" && (id[0] === "m" || id[0] === "w") ? catOf(k) === "photo" && idOf(k)[0] === id[0]
        : false);
  const rest = lines.filter(l => !clash(l.key));
  return rest.some(l => l.key === line.key) ? rest.map(l => (l.key === line.key ? line : l)) : [...rest, line];
}
export const removeLine = (lines: CartLine[], key: string) => lines.filter(l => l.key !== key);

/** Keeps only well-formed lines that still exist in the price file (used when reading the stored order). */
export function sanitize(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return [];
  let lines: CartLine[] = [];
  for (const r of raw.slice(0, 80)) {
    if (!r || typeof r !== "object" || typeof (r as CartLine).key !== "string") continue;
    const x = r as CartLine; const qty = Math.min(5000, Math.max(1, Math.floor(Number(x.qty)) || 1));
    const line: CartLine = { key: x.key, qty };
    if (Number.isInteger(x.color)) line.color = x.color; if (typeof x.driver === "boolean") line.driver = x.driver; if (typeof x.look === "string") line.look = x.look.slice(0, 8);
    const studio = parsePieceDesign(x.studio); if (studio && (catOf(x.key) === "decor" || catOf(x.key) === "pkg")) line.studio = studio;
    if (resolve(line)) lines = putLine(lines, line);
  }
  return lines;
}

export interface OrderGroup { cat: OrderCat; items: OrderItem[]; full: number; discount: number; charged: number }
/** Totals of the order through the one «حنا لك تِكله» 10% rule (tenPercentRule): the package first, then services from the most expensive down. */
export function orderTotals(lines: CartLine[], day: DayKey = "mid") {
  const items = lines.map(l => resolve(l, day)).filter(Boolean) as OrderItem[];
  const rule = tenPercentRule(items.map(i => ({ service: i.cat, price: i.unit * i.qty, packageLine: i.cat === "pkg" })));
  const of = (cat: OrderCat) => items.filter(i => i.cat === cat);
  const groups: OrderGroup[] = [
    ...(of("pkg").length ? [{ cat: "pkg" as OrderCat, items: of("pkg"), full: rule.packageTotal, discount: 0, charged: rule.packageTotal }] : []),
    ...[...rule.services].sort((a, b) => b.full - a.full).map(s => ({ cat: s.service as OrderCat, items: of(s.service as OrderCat), full: s.full, discount: s.discount, charged: s.charged })),
  ];
  return { items, groups, sub: groups.reduce((sum, g) => sum + g.full, 0), discount: rule.discount, total: rule.total, services: groups.length };
}

/** Arabic or Persian digits typed into a field become English digits. */
export const toDigits = (text: string) => text.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6f0));

const DETAIL_IN_MESSAGE: OrderCat[] = ["pkg", "decor", "car"];
/** The WhatsApp text: items, totals, date and guest counts only. Never a name or a phone number. */
export function orderMessage(lines: CartLine[], form: OrderForm, ar = true): string {
  const t = orderTotals(lines, dayOf(form.date)); const k = ar ? 0 : 1; const sar = (n: number) => (ar ? `${num(n)} ريال` : `SAR ${num(n)}`);
  const rows = t.groups.flatMap(g => g.items).map(i => `- ${i.name[k]}${i.qty > 1 ? ` × ${i.qty}` : ""} (${sar(i.unit * i.qty)})${DETAIL_IN_MESSAGE.includes(i.cat) && i.detail[k] ? `\n  ${i.detail[k]}` : ""}`);
  const men = form.men.replace(/\D/g, ""); const women = form.women.replace(/\D/g, "");
  return [
    ar ? "السلام عليكم، أبي أحجز من خدمات تِكله:" : "Hello, I would like to book from TKLH services:",
    ...rows,
    `${ar ? "المجموع" : "Subtotal"}: ${sar(t.sub)}`,
    ...(t.discount ? [`${ar ? "خصم حنا لك تِكله" : "TKLH discount"}: ${sar(t.discount)}`] : []),
    `${ar ? "الإجمالي" : "Total"}: ${sar(t.total)}`,
    ...(/^\d{4}-\d{2}-\d{2}$/.test(form.date) ? [`${ar ? "التاريخ" : "Date"}: ${form.date}`] : []),
    ...(men || women ? [`${ar ? "الضيوف" : "Guests"}: ${ar ? `${men || "0"} رجل و${women || "0"} امرأة` : `${men || "0"} men and ${women || "0"} women`}`] : []),
  ].join("\n");
}
