/**
 * CANDIDATE — server-authoritative decor quote. Pure, no I/O, Deno + Node compatible.
 * Inputs come from the database (design row, partner inventory, availability);
 * nothing the browser sends (totals, "pending" lists, prices) is trusted.
 */

export interface InventoryItem {
  id: string; vendor_id: string; kind: string; variant: string; material: string | null; colors: string[];
  min_width_cm: number | null; max_width_cm: number | null; max_depth_cm: number | null; max_height_cm: number | null;
  quantity: number; unit: string; unit_price: number | string; includes: Record<string, unknown>; active: boolean;
}

/** Minimal shape read from the stored DesignV2 JSON (validated here, never assumed). */
export interface DesignInput {
  version: 2; id: string; baseKosha: string;
  stage: { type: string; width: number; depth: number; height: number; floor: string };
  backdrop: { kind: string; color: string; material: string; height: number };
  arches: { id: string; style: string; color: string; width: number; height: number }[];
  sofa: { shape: string; color: string; material: string; width: number };
  props: { id: string; kind: string }[];
  flowers: { groups: { id: string; type: string; colors: string[]; density: string; anchor: string; scale: number }[]; symmetry: string };
  lighting: { mode: string };
}

export interface Requirement { key: string; kind: string; variant: string; material?: string; colors?: string[]; qty: number; widthCm?: number; depthCm?: number; heightCm?: number }
export type LineStatus = "included" | "priced" | "short" | "missing";
export interface QuoteLine { key: string; kind: string; variant: string; material?: string; qty: number; status: LineStatus; itemId: string | null; unitPrice: number | null; amount: number; reason?: string }
export interface Quote {
  version: 1; designRef: string; vendorId: string; eventDate: string;
  available: boolean; basePrice: number | null; baseItemId: string | null;
  lines: QuoteLine[]; extrasTotal: number; total: number | null;
  complete: boolean; requiresCoordinatorConfirmation: true; computedAt: string;
}

const STEMS_PER_M = { soft: 7, mid: 13, full: 21 } as const;
const NUM = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const STR = (v: unknown) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : null);

/** Validate stored design JSON; returns null if anything structural is off. */
export function readDesign(raw: unknown): DesignInput | null {
  const o = raw as Record<string, any>;
  if (!o || o.version !== 2 || !STR(o.id) || !STR(o.baseKosha)) return null;
  const st = o.stage ?? {}, bd = o.backdrop ?? {}, so = o.sofa ?? {}, fl = o.flowers ?? {};
  const W = NUM(st.width, 400, 1200), D = NUM(st.depth, 200, 600), H = NUM(st.height, 20, 80);
  if (W == null || D == null || H == null || !STR(st.type) || !STR(st.floor)) return null;
  if (!STR(bd.kind) || !STR(bd.material) || NUM(bd.height, 250, 450) == null) return null;
  if (!STR(so.shape) || !STR(so.material) || !STR(so.color) || NUM(so.width, 160, 280) == null) return null;
  const arches = Array.isArray(o.arches) ? o.arches.slice(0, 3) : [];
  const props = Array.isArray(o.props) ? o.props.slice(0, 4) : [];
  const groups = Array.isArray(fl.groups) ? fl.groups.slice(0, 8) : [];
  if (arches.some((a: any) => !STR(a?.style) || NUM(a?.width, 120, 420) == null || NUM(a?.height, 180, 420) == null)) return null;
  if (props.some((p: any) => !STR(p?.kind))) return null;
  if (groups.some((g: any) => !STR(g?.type) || !STR(g?.density) || !STR(g?.anchor) || NUM(g?.scale, 0.6, 1.6) == null || !Array.isArray(g?.colors) || g.colors.length < 1 || g.colors.length > 3 || g.colors.some((c: unknown) => !STR(c)))) return null;
  return o as DesignInput;
}

/** Server quantity rule for flowers (independent of the browser preview). */
export function stemsFor(g: DesignInput["flowers"]["groups"][number], stageWidthCm: number, symmetric: boolean): number {
  const share: Record<string, number> = { "back-full": 0.9, "front-full": 0.9, "back-left": 0.26, "back-right": 0.26, "front-left": 0.2, "front-right": 0.2, "sofa-left": 0.08, "sofa-right": 0.08, arch: 0.45 };
  const per = STEMS_PER_M[g.density as keyof typeof STEMS_PER_M] ?? STEMS_PER_M.mid;
  const metres = (stageWidthCm / 100) * (share[g.anchor] ?? 0.25);
  const mirrored = symmetric && /-(left|right)$/.test(g.anchor) ? 2 : 1;
  return Math.max(1, Math.round(per * Math.max(0.6, metres) * g.scale * mirrored));
}

export function requirements(d: DesignInput): Requirement[] {
  const out: Requirement[] = [
    { key: "stage", kind: "stage", variant: d.stage.type, qty: 1, widthCm: d.stage.width, depthCm: d.stage.depth, heightCm: d.stage.height },
    { key: "floor", kind: "floor", variant: d.stage.floor, qty: 1, widthCm: d.stage.width },
    { key: "backdrop", kind: "backdrop", variant: d.backdrop.kind, material: d.backdrop.material, qty: 1, widthCm: Math.round(d.stage.width * 0.95), heightCm: d.backdrop.height },
    ...d.arches.map(a => ({ key: `arch.${a.id}`, kind: "arch", variant: a.style, qty: 1, widthCm: a.width, heightCm: a.height })),
    { key: "sofa", kind: "sofa", variant: d.sofa.shape, material: d.sofa.material, colors: [d.sofa.color], qty: 1, widthCm: d.sofa.width },
    ...d.props.map(p => ({ key: `prop.${p.id}`, kind: "prop", variant: p.kind, qty: 1 })),
    ...d.flowers.groups.map(g => ({ key: `flowers.${g.id}`, kind: "flower", variant: g.type, colors: g.colors, qty: stemsFor(g, d.stage.width, d.flowers.symmetry === "symmetric") })),
  ];
  if (d.lighting.mode === "accent") out.push({ key: "lighting", kind: "lighting", variant: "accent", qty: 1 });
  return out;
}

const fits = (r: Requirement, it: Pick<InventoryItem, "min_width_cm" | "max_width_cm" | "max_depth_cm" | "max_height_cm">) =>
  (r.widthCm == null || ((it.min_width_cm == null || r.widthCm >= it.min_width_cm) && (it.max_width_cm == null || r.widthCm <= it.max_width_cm))) &&
  (r.depthCm == null || it.max_depth_cm == null || r.depthCm <= it.max_depth_cm) &&
  (r.heightCm == null || it.max_height_cm == null || r.heightCm <= it.max_height_cm);

/** Does the base kosha already cover this requirement? `includes[kind]` is set by the partner/admin. */
function includedByBase(r: Requirement, base: InventoryItem | null, used: Map<string, number>): boolean {
  if (!base) return false;
  const inc = base.includes?.[r.kind] as Record<string, unknown> | undefined;
  if (!inc || typeof inc !== "object") return false;
  if (typeof inc.variant === "string" && inc.variant !== r.variant) return false;
  if (typeof inc.material === "string" && r.material && inc.material !== r.material) return false;
  const lim = { min_width_cm: null, max_width_cm: (inc.max_width_cm as number) ?? null, max_depth_cm: (inc.max_depth_cm as number) ?? null, max_height_cm: (inc.max_height_cm as number) ?? null };
  if (!fits(r, lim)) return false;
  if (r.kind === "flower") {
    const stems = typeof inc.stems === "number" ? inc.stems : 0;
    const taken = used.get("flower") ?? 0;
    if (taken + r.qty > stems) return false;
    used.set("flower", taken + r.qty);
  } else {
    const count = typeof inc.count === "number" ? inc.count : 1;
    const taken = used.get(r.kind) ?? 0;
    if (taken + 1 > count) return false;
    used.set(r.kind, taken + 1);
  }
  return true; // colours and arrangement are always included (business rule)
}

const money = (v: number | string) => Math.round(Number(v) * 100) / 100;

export function computeQuote(input: { design: DesignInput; vendorId: string; eventDate: string; available: boolean; inventory: InventoryItem[]; now?: Date }): Quote {
  const { design, vendorId, eventDate, available } = input;
  const inv = input.inventory.filter(i => i.active && i.vendor_id === vendorId);
  const base = inv.find(i => i.kind === "base" && i.variant === design.baseKosha) ?? null;
  const stock = new Map<string, number>(inv.map(i => [i.id, i.quantity]));
  const used = new Map<string, number>();
  const lines: QuoteLine[] = requirements(design).map(r => {
    const line = { key: r.key, kind: r.kind, variant: r.variant, material: r.material, qty: r.qty };
    if (includedByBase(r, base, used)) return { ...line, status: "included" as const, itemId: base!.id, unitPrice: 0, amount: 0 };
    const candidates = inv.filter(i => i.kind === r.kind && i.variant === r.variant && (!r.material || !i.material || i.material === r.material)
      && (!r.colors || r.colors.every(c => i.colors.length === 0 || i.colors.includes(c))) && fits(r, i));
    if (!candidates.length) return { ...line, status: "missing" as const, itemId: null, unitPrice: null, amount: 0, reason: "not in partner inventory" };
    const item = candidates.find(i => (stock.get(i.id) ?? 0) >= r.qty) ?? null;
    if (!item) return { ...line, status: "short" as const, itemId: candidates[0].id, unitPrice: money(candidates[0].unit_price), amount: 0, reason: "insufficient quantity" };
    stock.set(item.id, (stock.get(item.id) ?? 0) - r.qty);
    const unitPrice = money(item.unit_price);
    return { ...line, status: "priced" as const, itemId: item.id, unitPrice, amount: money(unitPrice * r.qty) };
  });
  const extrasTotal = money(lines.reduce((s, l) => s + l.amount, 0));
  const basePrice = base ? money(base.unit_price) : null;
  const complete = available && base != null && lines.every(l => l.status === "included" || l.status === "priced");
  return {
    version: 1, designRef: design.id, vendorId, eventDate, available,
    basePrice, baseItemId: base?.id ?? null, lines, extrasTotal,
    total: complete && basePrice != null ? money(basePrice + extrasTotal) : null,
    complete, requiresCoordinatorConfirmation: true, computedAt: (input.now ?? new Date()).toISOString(),
  };
}
