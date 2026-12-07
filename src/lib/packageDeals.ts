import { DEALS, V2, type Deal, type DealLine, type DealHead } from "@/data/tklhCatalog.v2";

/** The nine ready packages: 3 sections × الباقة 1 · 2 · 3, exactly as supplied in the price file. */
export type DealTier = Deal["tier"];
export type Section = Deal["section"];
export const SECTIONS: Section[] = ["men", "women", "both"];
export const isLine = (l: DealLine | DealHead): l is DealLine => "price" in l;
export const dealLines = (deal: Deal) => deal.lines.filter(isLine);
export const dealFor = (tier: DealTier, section: Section) => DEALS.find(d => d.tier === tier && d.section === section) as Deal;
export const dealsOf = (section: Section) => DEALS.filter(d => d.section === section);
/** Package total = sum of its base lines. */
export const dealTotal = (deal: Deal) => dealLines(deal).reduce((sum, l) => sum + l.price, 0);
export const linePrice = (key: string, lab: string) => dealLines(DEALS.find(d => d.key === key) as Deal).find(l => l.lab === lab)?.price ?? 0;

/** Old /package/:tier slugs keep working (they open the القسمين package of that level); the file's own keys work too. */
export function resolveSlug(slug?: string): { tier: DealTier; section?: Section } | null {
  if (slug === "basic" || slug === "tklh" || slug === "premium") return { tier: slug };
  const deal = DEALS.find(d => d.key === slug);
  return deal ? { tier: deal.tier, section: deal.section } : null;
}

/** A named decor look sold as one package line (price as supplied, marked estimated in the file). */
export interface Look { id: string; name: string; price: number; cls: "A" | "B" | "C"; text: string }
const LOOK_CLASS: Record<DealTier, Look["cls"]> = { basic: "C", tklh: "B", premium: "A" };
export const LOOKS: Look[] = DEALS.flatMap(d => dealLines(d).filter(l => l.look).map(l => ({ id: l.look as string, name: l.look as string, price: l.price, cls: LOOK_CLASS[d.tier], text: l.name })));
export const lookOf = (id?: string | null) => (id ? LOOKS.find(l => l.id === id) ?? null : null);
export const lookFor = (tier: DealTier, section: Section) => lookOf(dealLines(dealFor(tier, section)).find(l => l.look)?.look);
export const completeDecor = (cls: Look["cls"]) => { const [entrance, table, terrace] = V2.completeByClass[cls]; return { entrance, table, terrace }; };

/**
 * «حنا لك تِكله» 10% rule for an order of single services: lines are grouped by service (all decor is one
 * service), the most expensive service stays at full price and every other service gets 10% off, rounded to
 * the nearest 10. With a package, every individual service gets the discount instead; the package line
 * is never discounted. This is a customer discount, not a deposit or a fee.
 */
export interface OrderLine { service: string; price: number; packageLine?: boolean }
export interface ServiceCharge { service: string; full: number; discount: number; charged: number }
export function tenPercentRule(lines: OrderLine[]): { services: ServiceCharge[]; packageTotal: number; discount: number; total: number } {
  const packageTotal = lines.filter(l => l.packageLine).reduce((s, l) => s + l.price, 0);
  const hasPackage = lines.some(l => l.packageLine);
  const groups = new Map<string, number>();
  for (const l of lines) if (!l.packageLine) groups.set(l.service, (groups.get(l.service) ?? 0) + l.price);
  const top = [...groups.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const services = [...groups.entries()].map(([service, full]) => {
    const charged = !hasPackage && service === top ? full : Math.round(full * 0.9 / 10) * 10;
    return { service, full, discount: full - charged, charged };
  });
  const discount = services.reduce((s, x) => s + x.discount, 0);
  return { services, packageTotal, discount, total: packageTotal + services.reduce((s, x) => s + x.charged, 0) };
}
