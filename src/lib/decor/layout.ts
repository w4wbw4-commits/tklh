/**
 * Scene layout in centimetres — the one geometry both renderers draw.
 * x: right(+)/left(−) as seen from the guests, centred on the stage.
 * z: 0 at the front edge of the stage, `depth` at the backdrop.
 * y: height above the stage surface.
 */
import { rng, COL, type ColorKey } from "@/lib/decorStudio";
import {
  SOFA_DEPTH, SOFA_HEIGHT, PROP_SIZE, mirrorAnchor, L_FLOWER, L_PROP, L_ARCH,
  type DesignV2, type Arch, type FlowerGroup, type FlowerType, type FlowerAnchor, type SofaAnchor, type PropAnchor, type ArchAnchor, type PropKind,
} from "./schema";

export type ObjectKind = "stage" | "backdrop" | "arch" | "sofa" | "prop" | "flowers";
export interface Box { x: number; z: number; w: number; d: number; h: number }
export interface SceneObject extends Box { id: string; kind: ObjectKind; label: string; sourceId: string; mirrored: boolean; movable: boolean; resizable: boolean }
export interface Bloom { x: number; y: number; z: number; r: number; type: Exclude<FlowerType, "mixed">; color: ColorKey; rot: number }
export interface Leaf { x: number; y: number; z: number; rot: number; s: number }
export interface FlowerLayout extends SceneObject { group: FlowerGroup; blooms: Bloom[]; leaves: Leaf[]; arch?: ArchLayout }
export interface ArchLayout extends SceneObject { arch: Arch }
export interface SceneLayout {
  stage: SceneObject & { type: DesignV2["stage"]["type"]; floor: DesignV2["stage"]["floor"] };
  backdrop: SceneObject & { kind: DesignV2["backdrop"]["kind"]; color: ColorKey; material: DesignV2["backdrop"]["material"] };
  arches: ArchLayout[];
  sofa: SceneObject & { shape: DesignV2["sofa"]["shape"]; color: ColorKey; material: DesignV2["sofa"]["material"] };
  props: (SceneObject & { propKind: PropKind })[];
  flowers: FlowerLayout[];
  lighting: DesignV2["lighting"]["mode"];
  bloomCount: number;
  bloomCap: number;
}

export const DEFAULT_BLOOM_CAP = 520;

// ---------- anchors ----------
export function sofaAnchorPos(d: DesignV2, a: SofaAnchor) {
  const W = d.stage.width;
  return { x: a === "right" ? W * 0.22 : a === "left" ? -W * 0.22 : 0, z: d.stage.depth * 0.55 };
}
export function archAnchorPos(d: DesignV2, a: ArchAnchor) {
  const W = d.stage.width;
  return { x: a === "right" ? W * 0.3 : a === "left" ? -W * 0.3 : 0, z: d.stage.depth - 18 };
}
export function propAnchorPos(d: DesignV2, a: PropAnchor) {
  const W = d.stage.width, D = d.stage.depth, s = a.endsWith("right") ? 1 : -1;
  return a.startsWith("front") ? { x: s * (W / 2 - 50), z: 45 } : { x: s * (W / 2 - 45), z: D * 0.5 };
}
const DENS_H = { soft: 70, mid: 100, full: 135 } as const;
const DENS_PER_M = { soft: 7, mid: 13, full: 21 } as const;

export function flowerAnchorBox(d: DesignV2, a: FlowerAnchor, scale: number, density: FlowerGroup["density"]): Box {
  const W = d.stage.width, D = d.stage.depth, h = DENS_H[density] * scale;
  const s = a.endsWith("right") ? 1 : -1;
  const sofa = sofaAnchorPos(d, d.sofa.anchor);
  switch (a) {
    case "back-right": case "back-left": return { x: s * W * 0.33, z: D - 50, w: W * 0.26 * scale, d: 70 * scale, h };
    case "back-full": return { x: 0, z: D - 45, w: W * 0.9, d: 60 * scale, h: h * 0.85 };
    case "front-right": case "front-left": return { x: s * W * 0.34, z: 32, w: W * 0.2 * scale, d: 44 * scale, h: h * 0.45 };
    case "front-full": return { x: 0, z: 26, w: W * 0.9, d: 40 * scale, h: h * 0.35 };
    case "sofa-right": case "sofa-left": return { x: sofa.x + s * (d.sofa.width / 2 + 38 * scale), z: sofa.z, w: 62 * scale, d: 62 * scale, h: h * 0.85 };
    case "arch": return { x: 0, z: D - 18, w: 0, d: 20, h };
  }
}

/** Point along an arch outline, t ∈ [0,1] from the left foot to the right foot. Local coords (cm), y up from the stage. */
export function archPoint(a: Pick<Arch, "style" | "width" | "height">, t: number): { x: number; y: number } {
  const w = a.width, h = a.height;
  if (a.style === "moon") {
    const r = Math.min(w, h) / 2, cy = h - r, ang = Math.PI * 1.5 - t * Math.PI * 2; // start at bottom, go round
    return { x: Math.cos(ang) * r * -1, y: cy + Math.sin(ang) * r };
  }
  const r = w / 2, post = Math.max(0, h - (a.style === "pointed" ? w * 0.75 : r));
  const postLen = post, arcLen = a.style === "pointed" ? w * 0.95 : Math.PI * r;
  const total = postLen * 2 + arcLen, s = t * total;
  if (s <= postLen) return { x: -r, y: s };
  if (s >= postLen + arcLen) return { x: r, y: post - (s - postLen - arcLen) };
  const u = (s - postLen) / arcLen; // 0..1 along the arc
  if (a.style === "round") { const ang = Math.PI - u * Math.PI; return { x: Math.cos(ang) * r, y: post + Math.sin(ang) * r }; }
  // pointed (gothic): two arcs of radius w centred at the opposite foot, meeting at the apex
  const apexY = post + w * 0.75;
  if (u <= 0.5) { const k = u / 0.5; return { x: -r + k * r, y: post + Math.sin(k * Math.PI / 2) * (apexY - post) }; }
  const k = (u - 0.5) / 0.5; return { x: k * r, y: apexY - (1 - Math.cos(k * Math.PI / 2)) * (apexY - post) };
}

const TYPE_MIX: [Exclude<FlowerType, "mixed">, number][] = [["rose", 0.35], ["peony", 0.25], ["hydrangea", 0.25], ["babyBreath", 0.15]];
const RADIUS: Record<Exclude<FlowerType, "mixed">, number> = { rose: 9, peony: 13, hydrangea: 14, babyBreath: 7 };
const WEIGHTS = [[1], [0.62, 0.38], [0.5, 0.3, 0.2]];

function pickWeighted<T>(R: () => number, items: T[], weights: number[]): T {
  const r = R(); let acc = 0;
  for (let i = 0; i < items.length; i++) { acc += weights[i]; if (r <= acc) return items[i]; }
  return items[0];
}

function bloomsFor(seed: string, g: FlowerGroup, box: Box, count: number, arch?: ArchLayout): { blooms: Bloom[]; leaves: Leaf[] } {
  const R = rng(seed);
  const colors = g.colors.length ? g.colors : (["blush"] as ColorKey[]);
  const w = WEIGHTS[Math.min(colors.length, 3) - 1];
  const blooms: Bloom[] = [], leaves: Leaf[] = [];
  const grow = Math.sqrt(g.scale);
  for (let i = 0; i < count; i++) {
    const type = g.type === "mixed" ? pickWeighted(R, TYPE_MIX.map(t => t[0]), TYPE_MIX.map(t => t[1])) : g.type;
    const r = RADIUS[type] * grow * (0.8 + R() * 0.4);
    let x: number, y: number, z: number;
    if (arch) {
      const span = g.density === "soft" ? [0.32, 0.68] : g.density === "mid" ? [0.2, 0.8] : [0.04, 0.96];
      const t = span[0] + R() * (span[1] - span[0]);
      const p = archPoint(arch.arch, t);
      x = arch.x + p.x + (R() - 0.5) * 22 * grow; y = p.y + (R() - 0.5) * 22 * grow; z = arch.z + (R() - 0.5) * 16;
    } else {
      const xn = R() * 2 - 1;
      x = box.x + xn * box.w / 2;
      z = box.z + (R() - 0.5) * box.d;
      const yMax = Math.max(r, box.h * (1 - 0.55 * xn * xn));
      y = r * 0.6 + Math.pow(R(), 0.85) * (yMax - r * 0.6);
    }
    blooms.push({ x, y, z, r, type, color: pickWeighted(R, colors, w), rot: R() * Math.PI * 2 });
    if (R() < 0.45) leaves.push({ x: x + (R() - 0.5) * r * 2, y: Math.max(2, y - r * 0.6), z: z + (R() - 0.5) * 8, rot: -0.5 + R(), s: r * (0.8 + R() * 0.5) });
  }
  return { blooms, leaves };
}

function groupCount(g: FlowerGroup, box: Box, arch?: ArchLayout) {
  const metres = arch ? Math.max(1, (arch.arch.width + arch.arch.height) / 100) : Math.max(0.4, box.w / 100);
  return Math.round(DENS_PER_M[g.density] * metres * Math.sqrt(g.scale) * (arch ? 1 : Math.max(0.6, box.d / 60)));
}

export function layoutScene(d: DesignV2, opts: { bloomCap?: number } = {}): SceneLayout {
  const W = d.stage.width, D = d.stage.depth, H = d.stage.height;
  const cap = opts.bloomCap ?? DEFAULT_BLOOM_CAP;
  const stage = { id: "stage", sourceId: "stage", kind: "stage" as const, label: "المسرح", x: 0, z: D / 2, w: W, d: D, h: H, mirrored: false, movable: false, resizable: true, type: d.stage.type, floor: d.stage.floor };
  const backdrop = { id: "backdrop", sourceId: "backdrop", kind: "backdrop" as const, label: "الخلفية", x: 0, z: D, w: W * 0.95, d: 6, h: d.backdrop.height, mirrored: false, movable: false, resizable: true, kind2: undefined, color: d.backdrop.color, material: d.backdrop.material } as SceneLayout["backdrop"];
  backdrop.kind = "backdrop"; (backdrop as SceneLayout["backdrop"]).kind = "backdrop";
  const bd = { ...backdrop, kind: "backdrop" as const } as SceneLayout["backdrop"];
  Object.assign(bd, { kind: "backdrop" });
  const backdropKind = d.backdrop.kind;

  const arches: ArchLayout[] = d.arches.map(a => {
    const p = archAnchorPos(d, a.anchor);
    return { id: a.id, sourceId: a.id, kind: "arch", label: L_ARCH[a.style], x: p.x, z: p.z, w: a.width, d: 14, h: a.height, mirrored: false, movable: true, resizable: true, arch: a };
  });
  const sp = sofaAnchorPos(d, d.sofa.anchor);
  const sofa = { id: "sofa", sourceId: "sofa", kind: "sofa" as const, label: "الكنب", x: sp.x, z: sp.z, w: d.sofa.width, d: SOFA_DEPTH, h: SOFA_HEIGHT[d.sofa.shape], mirrored: false, movable: true, resizable: true, shape: d.sofa.shape, color: d.sofa.color, material: d.sofa.material };
  const props = d.props.map(p => {
    const pos = propAnchorPos(d, p.anchor), s = PROP_SIZE[p.kind];
    return { id: p.id, sourceId: p.id, kind: "prop" as const, label: L_PROP[p.kind], x: pos.x, z: pos.z, w: s.w, d: s.d, h: s.h, mirrored: false, movable: true, resizable: false, propKind: p.kind };
  });

  // flower groups (+ mirrored copies when symmetric)
  type Pending = { g: FlowerGroup; anchor: FlowerAnchor; mirrored: boolean; id: string };
  const pending: Pending[] = [];
  const used = new Set(d.flowers.groups.map(g => g.anchor));
  for (const g of d.flowers.groups) {
    pending.push({ g, anchor: g.anchor, mirrored: false, id: g.id });
    const m = mirrorAnchor(g.anchor);
    if (d.flowers.symmetry === "symmetric" && m !== g.anchor && !used.has(m)) { pending.push({ g, anchor: m, mirrored: true, id: `${g.id}~m` }); used.add(m); }
  }
  const boxes = pending.map(p => {
    const arch = p.anchor === "arch" ? arches[0] : undefined;
    const box = flowerAnchorBox(d, p.anchor, p.g.scale, p.g.density);
    if (arch) Object.assign(box, { x: arch.x, z: arch.z, w: arch.w + 30 * p.g.scale, h: arch.h });
    return { p, box, arch, n: p.anchor === "arch" && !arch ? 0 : groupCount(p.g, box, arch) };
  });
  const totalWanted = boxes.reduce((s, b) => s + b.n, 0);
  const k = totalWanted > cap ? cap / totalWanted : 1;
  const flowers: FlowerLayout[] = boxes.map(({ p, box, arch, n }) => {
    const { blooms, leaves } = bloomsFor(`${d.id}:${p.g.id}:${p.anchor}`, p.g, box, Math.round(n * k), arch);
    return { id: p.id, sourceId: p.g.id, kind: "flowers", label: L_FLOWER[p.g.type], ...box, mirrored: p.mirrored, movable: !p.mirrored, resizable: !p.mirrored, group: p.g, blooms, leaves, arch };
  });
  const bloomCount = flowers.reduce((s, f) => s + f.blooms.length, 0);
  return { stage, backdrop: { ...bd, kind: "backdrop", color: d.backdrop.color, material: d.backdrop.material, ...{ backdropKind } } as SceneLayout["backdrop"] & { backdropKind: typeof backdropKind }, arches, sofa, props, flowers, lighting: d.lighting.mode, bloomCount, bloomCap: cap };
}

/** All selectable objects, painter-ordered from back to front. */
export function sceneObjects(L: SceneLayout): SceneObject[] {
  return [L.backdrop, ...L.arches, ...L.flowers, L.sofa, ...L.props].sort((a, b) => b.z - a.z);
}

export const colorVar = (c: ColorKey) => COL[c].hex;
