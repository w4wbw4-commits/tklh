/**
 * Price split + exportable specification.
 * Only the base kosha price is known (from the catalog). Anything structural
 * that differs from the base is a customization request priced by the coordinator.
 * Client amounts stay preliminary; the server is authoritative later.
 */
import { presetFor, findKosha } from "./presets";
import { layoutScene } from "./layout";
import { validateDesign } from "./validate";
import {
  L_STAGE, L_FLOOR, L_BACKDROP, L_BACK_MAT, L_ARCH, L_ARCH_ANCHOR, L_SOFA, L_SOFA_MAT, L_SOFA_ANCHOR, L_PROP, L_PROP_ANCHOR,
  L_FLOWER, L_FLOWER_ANCHOR, L_DENSITY, L_SYMMETRY, L_LIGHT, colorName, type DesignV2,
} from "./schema";

export const COORDINATOR_NOTE = "التوفر والسعر النهائي يؤكده المنسق";
export const INCLUDED_NOTE = "الألوان والترتيب مشمولة بالسعر";
export const FEASIBILITY_NOTE = "تصور مبدئي — التنفيذ الفعلي يؤكده المنسق والمزود";

export interface PendingItem { key: string; label: string }
export interface PriceSplit { knownBasePrice: number | null; baseCode: string | null; included: string[]; pending: PendingItem[] }

const dims = (d: DesignV2) => `${d.stage.width}×${d.stage.depth}×${d.stage.height}`;
const countBy = <T,>(list: T[], key: (t: T) => string) => list.reduce<Record<string, number>>((m, t) => { const k = key(t); m[k] = (m[k] ?? 0) + 1; return m; }, {});

export function priceSplit(d: DesignV2): PriceSplit {
  const p = presetFor(d.baseKosha, d.id);
  const k = findKosha(d.baseKosha);
  const pending: PendingItem[] = [];
  const add = (key: string, label: string) => pending.push({ key, label });
  if (d.stage.type !== p.stage.type) add("stage.type", `نوع المسرح: ${L_STAGE[d.stage.type]}`);
  if (dims(d) !== dims(p)) add("stage.size", `مقاسات المسرح: ${dims(d)} سم`);
  if (d.stage.floor !== p.stage.floor) add("stage.floor", `أرضية المسرح: ${L_FLOOR[d.stage.floor]}`);
  if (d.backdrop.kind !== p.backdrop.kind) add("backdrop.kind", `الخلفية: ${L_BACKDROP[d.backdrop.kind]}`);
  if (d.backdrop.material !== p.backdrop.material) add("backdrop.material", `خامة الخلفية: ${L_BACK_MAT[d.backdrop.material]}`);
  if (d.backdrop.height !== p.backdrop.height) add("backdrop.height", `ارتفاع الخلفية: ${d.backdrop.height} سم`);
  const archSig = (a: DesignV2["arches"][number]) => `${a.style}:${a.width}:${a.height}`;
  const baseArches = p.arches.map(archSig);
  d.arches.forEach((a, i) => { if (baseArches[i] !== archSig(a)) add(`arch.${a.id}`, `${L_ARCH[a.style]} ${a.width}×${a.height} سم`); });
  if (d.arches.length < p.arches.length) add("arch.removed", "إزالة قوس من التنسيق الأساسي");
  if (d.sofa.shape !== p.sofa.shape) add("sofa.shape", `شكل الكنب: ${L_SOFA[d.sofa.shape]}`);
  if (d.sofa.material !== p.sofa.material) add("sofa.material", `خامة الكنب: ${L_SOFA_MAT[d.sofa.material]}`);
  if (d.sofa.width !== p.sofa.width) add("sofa.width", `عرض الكنب: ${d.sofa.width} سم`);
  const pc = countBy(d.props, x => x.kind), bc = countBy(p.props, x => x.kind);
  for (const kind of Object.keys(pc)) if ((pc[kind] ?? 0) > (bc[kind] ?? 0)) add(`prop.${kind}`, `إضافة ${L_PROP[kind as keyof typeof L_PROP]} ×${pc[kind] - (bc[kind] ?? 0)}`);
  d.flowers.groups.forEach((g, i) => {
    if (g.type !== "mixed") add(`flowers.${g.id}.type`, `نوع الورد: ${L_FLOWER[g.type]}`);
    if (g.density === "full") add(`flowers.${g.id}.full`, "ورد مليان");
    if (g.scale > 1) add(`flowers.${g.id}.scale`, `مجموعة ورد أكبر (${Math.round(g.scale * 100)}%)`);
    if (i >= p.flowers.groups.length) add(`flowers.${g.id}.extra`, `مجموعة ورد إضافية: ${L_FLOWER_ANCHOR[g.anchor]}`);
  });
  if (d.lighting.mode === "accent") add("lighting.accent", "إضاءة مسرح مركّزة");
  return {
    knownBasePrice: k?.price ?? null,
    baseCode: k?.code ?? null,
    included: ["ألوان الورد والكنب والخلفية والأقواس", "ترتيب الورد والكنب والديكور", "الإضاءة الدافئة أو المحايدة أو المحيطية"],
    pending,
  };
}

export function designSpec(d: DesignV2) {
  const L = layoutScene(d);
  const split = priceSplit(d);
  return {
    kind: "tklh.kosha-design-spec",
    designId: d.id,
    version: d.version,
    units: d.units,
    baseKosha: { id: d.baseKosha, code: split.baseCode, knownBasePrice: split.knownBasePrice },
    stage: { type: L_STAGE[d.stage.type], width: d.stage.width, depth: d.stage.depth, height: d.stage.height, floor: L_FLOOR[d.stage.floor] },
    backdrop: { kind: L_BACKDROP[d.backdrop.kind], color: colorName(d.backdrop.color), material: L_BACK_MAT[d.backdrop.material], height: d.backdrop.height },
    arches: d.arches.map(a => ({ style: L_ARCH[a.style], color: colorName(a.color), position: L_ARCH_ANCHOR[a.anchor], width: a.width, height: a.height })),
    sofa: { shape: L_SOFA[d.sofa.shape], color: colorName(d.sofa.color), material: L_SOFA_MAT[d.sofa.material], position: L_SOFA_ANCHOR[d.sofa.anchor], width: d.sofa.width },
    props: d.props.map(p => ({ kind: L_PROP[p.kind], position: L_PROP_ANCHOR[p.anchor] })),
    flowers: {
      symmetry: L_SYMMETRY[d.flowers.symmetry],
      groups: d.flowers.groups.map(g => ({
        type: L_FLOWER[g.type], colors: g.colors.map(colorName), density: L_DENSITY[g.density], position: L_FLOWER_ANCHOR[g.anchor], scale: g.scale,
        // rough visual estimate of blooms in the preview (incl. mirrored copy); not an order quantity
        estimatedBlooms: L.flowers.filter(f => f.sourceId === g.id).reduce((s, f) => s + f.blooms.length, 0),
      })),
    },
    lighting: L_LIGHT[d.lighting.mode],
    notes: d.notes,
    pricing: { knownBasePrice: split.knownBasePrice, included: split.included, pendingCoordinatorPricing: split.pending.map(p => p.label), note: COORDINATOR_NOTE },
    warnings: validateDesign(d, L).map(i => i.message),
    disclaimer: FEASIBILITY_NOTE,
  };
}

export function specText(d: DesignV2): string {
  const s = designSpec(d);
  const lines = [
    `تصوّر كوشة تكله · ${s.designId}`,
    `الأساس: كوشة ${s.baseKosha.code ?? s.baseKosha.id}${s.baseKosha.knownBasePrice != null ? ` · السعر الأساسي ${s.baseKosha.knownBasePrice} ر.س` : ""}`,
    `المسرح: ${s.stage.type} · ${s.stage.width}×${s.stage.depth}×${s.stage.height} سم · أرضية ${s.stage.floor}`,
    `الخلفية: ${s.backdrop.kind} · ${s.backdrop.color} · ${s.backdrop.material} · ارتفاع ${s.backdrop.height} سم`,
    ...s.arches.map(a => `قوس: ${a.style} · ${a.color} · ${a.position} · ${a.width}×${a.height} سم`),
    `الكنب: ${s.sofa.shape} · ${s.sofa.color} · ${s.sofa.material} · ${s.sofa.position} · عرض ${s.sofa.width} سم`,
    ...s.props.map(p => `ديكور: ${p.kind} · ${p.position}`),
    `توزيع الورد: ${s.flowers.symmetry}`,
    ...s.flowers.groups.map(g => `ورد ${g.type}: ${g.colors.join(" و")} · ${g.density} · ${g.position} · حجم ${Math.round(g.scale * 100)}% · تقريبًا ${g.estimatedBlooms} زهرة بالمعاينة`),
    `الإضاءة: ${s.lighting}`,
    ...(s.notes ? [`ملاحظات: ${s.notes}`] : []),
    INCLUDED_NOTE,
    ...(s.pricing.pendingCoordinatorPricing.length ? ["طلبات تخصيص بانتظار التسعير:", ...s.pricing.pendingCoordinatorPricing.map(p => `- ${p} (${COORDINATOR_NOTE})`)] : []),
    ...(s.warnings.length ? ["ملاحظات المعاينة:", ...s.warnings.map(w => `- ${w}`)] : []),
    s.disclaimer,
  ];
  return lines.join("\n");
}
