/**
 * V1 <-> V2 conversion, sanitising parser and rebasing.
 * The V1 `Studio` remains the persisted compatibility view (summary, WhatsApp,
 * receipt), so `toV1(fromV1(s))` must equal `s` for every valid V1 studio.
 */
import type { ColorKey, Studio } from "@/lib/decorStudio";
import { FLOWER_KEYS } from "@/lib/decorStudio";
import { presetFor } from "./presets";
import {
  DESIGN_VERSION, LIMITS, newId, oneOf, isColorKey,
  STAGE_TYPES, FLOORS, BACKDROP_KINDS, BACKDROP_MATERIALS, ARCH_STYLES, ARCH_ANCHORS, SOFA_SHAPES, SOFA_MATERIALS, SOFA_ANCHORS,
  PROP_KINDS, PROP_ANCHORS, FLOWER_TYPES, FLOWER_ANCHORS, DENSITIES, SYMMETRIES, LIGHT_MODES,
  type DesignV2, type FlowerGroup, type Arch, type Prop, type LightMode, type FlowerAnchor,
} from "./schema";

const V1_LIGHT: Record<Studio["light"], LightMode> = { warm: "warm", white: "neutral", dim: "ambient" };
const V2_LIGHT: Record<LightMode, Studio["light"]> = { warm: "warm", neutral: "white", ambient: "dim", accent: "warm" };

function spreadGroups(st: Studio): { groups: FlowerGroup[]; symmetry: DesignV2["flowers"]["symmetry"] } {
  const base = { type: "mixed" as const, colors: [...st.flowers], density: st.density, scale: 1 };
  switch (st.spread) {
    case "both": return { symmetry: "symmetric", groups: [{ id: "flowers-1", ...base, anchor: "back-left" }] };
    case "right": return { symmetry: "asymmetric", groups: [{ id: "flowers-1", ...base, anchor: "back-right" }] };
    case "left": return { symmetry: "asymmetric", groups: [{ id: "flowers-1", ...base, anchor: "back-left" }] };
    case "full": return { symmetry: "symmetric", groups: [{ id: "flowers-1", ...base, anchor: "back-full" }] };
  }
}

export function fromV1(st: Studio, id?: string): DesignV2 {
  const d = presetFor(st.base, id);
  const fl = spreadGroups(st);
  return {
    ...d,
    backdrop: { ...d.backdrop, color: st.back },
    sofa: { ...d.sofa, color: st.sofa, anchor: st.sofaPos },
    flowers: fl,
    lighting: { mode: V1_LIGHT[st.light] },
    notes: st.notes,
  };
}

const hasAnchor = (gs: FlowerGroup[], a: FlowerAnchor) => gs.some(g => g.anchor === a);

/** Lossy projection onto the V1 shape used by summaries and WhatsApp. */
export function toV1(d: DesignV2): Studio {
  const gs = d.flowers.groups;
  const colors: ColorKey[] = [];
  for (const g of gs) for (const c of g.colors) if (!colors.includes(c) && colors.length < 3) colors.push(c);
  const flowers = colors.filter((c): c is typeof FLOWER_KEYS[number] => (FLOWER_KEYS as readonly string[]).includes(c));
  const sym = d.flowers.symmetry === "symmetric";
  const right = hasAnchor(gs, "back-right") || hasAnchor(gs, "front-right") || hasAnchor(gs, "sofa-right");
  const left = hasAnchor(gs, "back-left") || hasAnchor(gs, "front-left") || hasAnchor(gs, "sofa-left");
  const spread: Studio["spread"] = hasAnchor(gs, "back-full") || hasAnchor(gs, "front-full") ? "full" : sym || (left && right) ? "both" : right ? "right" : left ? "left" : "both";
  return {
    base: d.baseKosha,
    flowers: flowers.length ? flowers : ["blush", "white"],
    sofa: d.sofa.color,
    back: d.backdrop.color,
    spread,
    density: gs[0]?.density ?? "mid",
    sofaPos: d.sofa.anchor,
    light: V2_LIGHT[d.lighting.mode],
    notes: d.notes,
  };
}

const clamp = (v: unknown, [lo, hi]: readonly [number, number], fallback: number) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : fallback;
  return Math.min(hi, Math.max(lo, Math.round(n * 100) / 100));
};
const str = (v: unknown, fallback: string, max = 40) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v.slice(0, max) : fallback);
const pick = <T extends string>(list: readonly T[], v: unknown, fallback: T): T => (oneOf(list, v) ? v : fallback);
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Parse untrusted JSON (localStorage, import, saved request) into a valid DesignV2, or null. */
export function parseDesign(raw: unknown): DesignV2 | null {
  const o = rec(raw);
  if (o.version !== DESIGN_VERSION || typeof o.baseKosha !== "string") return null;
  const base = presetFor(o.baseKosha, str(o.id, newId("design")));
  const st = rec(o.stage), bd = rec(o.backdrop), so = rec(o.sofa), fl = rec(o.flowers), li = rec(o.lighting);
  const arches: Arch[] = (Array.isArray(o.arches) ? o.arches : []).slice(0, LIMITS.maxArches).map((a, i) => {
    const r = rec(a);
    return { id: str(r.id, `arch-${i + 1}`), style: pick(ARCH_STYLES, r.style, "round"), color: isColorKey(r.color) ? r.color : "white", anchor: pick(ARCH_ANCHORS, r.anchor, "center"), width: clamp(r.width, LIMITS.archWidth, 340), height: clamp(r.height, LIMITS.archHeight, 300) };
  });
  const props: Prop[] = (Array.isArray(o.props) ? o.props : []).slice(0, LIMITS.maxProps).map((p, i) => {
    const r = rec(p);
    return { id: str(r.id, `prop-${i + 1}`), kind: pick(PROP_KINDS, r.kind, "candles"), anchor: pick(PROP_ANCHORS, r.anchor, "front-right") };
  });
  const groups: FlowerGroup[] = (Array.isArray(fl.groups) ? fl.groups : []).slice(0, LIMITS.maxGroups).map((g, i) => {
    const r = rec(g);
    const colors = (Array.isArray(r.colors) ? r.colors : []).filter(isColorKey).slice(0, LIMITS.maxGroupColors);
    return { id: str(r.id, `flowers-${i + 1}`), type: pick(FLOWER_TYPES, r.type, "mixed"), colors: colors.length ? colors : ["blush"], density: pick(DENSITIES, r.density, "mid"), anchor: pick(FLOWER_ANCHORS, r.anchor, "back-left"), scale: clamp(r.scale, LIMITS.flowerScale, 1) };
  });
  return {
    version: DESIGN_VERSION, id: base.id, baseKosha: base.baseKosha, presetId: typeof o.presetId === "string" ? str(o.presetId, base.baseKosha) : undefined, units: "cm",
    stage: { type: pick(STAGE_TYPES, st.type, base.stage.type), width: clamp(st.width, LIMITS.stageWidth, base.stage.width), depth: clamp(st.depth, LIMITS.stageDepth, base.stage.depth), height: clamp(st.height, LIMITS.stageHeight, base.stage.height), floor: pick(FLOORS, st.floor, base.stage.floor) },
    backdrop: { kind: pick(BACKDROP_KINDS, bd.kind, base.backdrop.kind), color: isColorKey(bd.color) ? bd.color : base.backdrop.color, material: pick(BACKDROP_MATERIALS, bd.material, base.backdrop.material), height: clamp(bd.height, LIMITS.backdropHeight, base.backdrop.height) },
    arches,
    sofa: { shape: pick(SOFA_SHAPES, so.shape, base.sofa.shape), color: isColorKey(so.color) ? so.color : base.sofa.color, material: pick(SOFA_MATERIALS, so.material, base.sofa.material), anchor: pick(SOFA_ANCHORS, so.anchor, "center"), width: clamp(so.width, LIMITS.sofaWidth, base.sofa.width) },
    props,
    flowers: { groups, symmetry: pick(SYMMETRIES, fl.symmetry, "symmetric") },
    lighting: { mode: pick(LIGHT_MODES, li.mode, "warm") },
    notes: typeof o.notes === "string" ? o.notes.slice(0, LIMITS.notes) : "",
  };
}

export const serializeDesign = (d: DesignV2) => JSON.stringify(d);

/** Switch to another base kosha: take its structure, keep the customer's colours, arrangement, lighting and notes. */
export function rebase(d: DesignV2, baseId: string): DesignV2 {
  const p = presetFor(baseId, d.id);
  return {
    ...p,
    backdrop: { ...p.backdrop, color: d.backdrop.color },
    sofa: { ...p.sofa, color: d.sofa.color, anchor: d.sofa.anchor },
    flowers: structuredClone(d.flowers),
    lighting: { ...d.lighting },
    notes: d.notes,
  };
}

/**
 * Pick the design to open: a saved V2 that still agrees with the saved V1
 * (same base and same V1 projection) wins; otherwise migrate the V1.
 */
export function resolveDesign(v1: Studio, v2: unknown): DesignV2 {
  const parsed = parseDesign(v2);
  if (parsed && parsed.baseKosha === v1.base && sameStudio(toV1(parsed), v1)) return parsed;
  return fromV1(v1, parsed?.id);
}

export function sameStudio(a: Studio, b: Studio) {
  return a.base === b.base && a.sofa === b.sofa && a.back === b.back && a.spread === b.spread && a.density === b.density && a.sofaPos === b.sofaPos && a.light === b.light && a.notes === b.notes && a.flowers.length === b.flowers.length && a.flowers.every((c, i) => c === b.flowers[i]);
}
