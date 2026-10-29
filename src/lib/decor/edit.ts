/** Pure editing operations used by drag, resize and keyboard controls in both views. */
import { layoutScene, sofaAnchorPos, propAnchorPos, archAnchorPos, flowerAnchorBox } from "./layout";
import { validateDesign, errorsFor } from "./validate";
import {
  LIMITS, SOFA_ANCHORS, PROP_ANCHORS, ARCH_ANCHORS, FLOWER_ANCHORS,
  type DesignV2, type SofaAnchor, type PropAnchor, type ArchAnchor, type FlowerAnchor,
} from "./schema";

export type AnyAnchor = SofaAnchor | PropAnchor | ArchAnchor | FlowerAnchor;
export interface AnchorPoint { anchor: AnyAnchor; x: number; z: number; y: number }

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(v)));
const clampF = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(v * 20) / 20));

/** Valid anchor points for an object (by source id), in scene cm. */
export function anchorsFor(d: DesignV2, id: string): AnchorPoint[] {
  if (id === "sofa") return SOFA_ANCHORS.map(a => ({ anchor: a, ...sofaAnchorPos(d, a), y: 0 }));
  if (d.props.some(p => p.id === id)) return PROP_ANCHORS.map(a => ({ anchor: a, ...propAnchorPos(d, a), y: 0 }));
  if (d.arches.some(a => a.id === id)) return ARCH_ANCHORS.map(a => ({ anchor: a, ...archAnchorPos(d, a), y: 0 }));
  const g = d.flowers.groups.find(g => g.id === id);
  if (g) {
    const L = d.arches.length ? layoutScene(d).arches[0] : null;
    return FLOWER_ANCHORS.filter(a => a !== "arch" || L).map(a => {
      if (a === "arch" && L) return { anchor: a, x: L.x, z: L.z, y: L.h };
      const b = flowerAnchorBox(d, a, g.scale, g.density);
      return { anchor: a, x: b.x, z: b.z, y: b.h / 2 };
    });
  }
  return [];
}

export function currentAnchor(d: DesignV2, id: string): AnyAnchor | null {
  if (id === "sofa") return d.sofa.anchor;
  return d.props.find(p => p.id === id)?.anchor ?? d.arches.find(a => a.id === id)?.anchor ?? d.flowers.groups.find(g => g.id === id)?.anchor ?? null;
}

export function moveObject(d: DesignV2, id: string, anchor: AnyAnchor): DesignV2 {
  if (id === "sofa" && (SOFA_ANCHORS as readonly string[]).includes(anchor)) return { ...d, sofa: { ...d.sofa, anchor: anchor as SofaAnchor } };
  if ((PROP_ANCHORS as readonly string[]).includes(anchor) && d.props.some(p => p.id === id)) return { ...d, props: d.props.map(p => (p.id === id ? { ...p, anchor: anchor as PropAnchor } : p)) };
  if ((ARCH_ANCHORS as readonly string[]).includes(anchor) && d.arches.some(a => a.id === id)) return { ...d, arches: d.arches.map(a => (a.id === id ? { ...a, anchor: anchor as ArchAnchor } : a)) };
  if ((FLOWER_ANCHORS as readonly string[]).includes(anchor)) return { ...d, flowers: { ...d.flowers, groups: d.flowers.groups.map(g => (g.id === id ? { ...g, anchor: anchor as FlowerAnchor } : g)) } };
  return d;
}

/** Resize by a delta in cm (dx = width, dy = height). Results are clamped to LIMITS. */
export function resizeObject(d: DesignV2, id: string, dx: number, dy: number): DesignV2 {
  if (id === "stage") return { ...d, stage: { ...d.stage, width: clamp(d.stage.width + dx, LIMITS.stageWidth), depth: clamp(d.stage.depth + dy, LIMITS.stageDepth) } };
  if (id === "backdrop") return { ...d, backdrop: { ...d.backdrop, height: clamp(d.backdrop.height + dy, LIMITS.backdropHeight) } };
  if (id === "sofa") return { ...d, sofa: { ...d.sofa, width: clamp(d.sofa.width + dx, LIMITS.sofaWidth) } };
  if (d.arches.some(a => a.id === id)) return { ...d, arches: d.arches.map(a => (a.id === id ? { ...a, width: clamp(a.width + dx, LIMITS.archWidth), height: clamp(a.height + dy, LIMITS.archHeight) } : a)) };
  const g = d.flowers.groups.find(g => g.id === id);
  if (g) {
    const box = flowerAnchorBox(d, g.anchor, 1, g.density);
    const ref = Math.max(60, box.w || 200);
    return { ...d, flowers: { ...d.flowers, groups: d.flowers.groups.map(x => (x.id === id ? { ...x, scale: clampF(x.scale * (1 + (dx + dy) / ref), LIMITS.flowerScale) } : x)) } };
  }
  return d;
}

/** Neighbouring anchor in a screen direction (for arrow keys). */
export function stepAnchor(d: DesignV2, id: string, dir: "left" | "right" | "up" | "down"): AnyAnchor | null {
  const cur = currentAnchor(d, id);
  const list = anchorsFor(d, id);
  const here = list.find(a => a.anchor === cur);
  if (!here) return null;
  const vec = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] }[dir];
  let best: AnchorPoint | null = null, bestScore = Infinity;
  for (const a of list) {
    if (a.anchor === cur) continue;
    const dx = a.x - here.x, dz = a.z - here.z;
    const along = dx * vec[0] + dz * vec[1];
    if (along <= 1) continue;
    const across = Math.abs(dx * vec[1] - dz * vec[0]);
    const score = along + across * 2;
    if (score < bestScore) { bestScore = score; best = a; }
  }
  return best?.anchor ?? null;
}

/** Apply an edit only if it does not create a new error on the edited object. */
export interface EditResult { ok: boolean; design: DesignV2; message: string }
export function tryEdit(d: DesignV2, next: DesignV2, id: string): EditResult {
  const before = new Set(errorsFor(validateDesign(d), id).map(e => e.message));
  const after = errorsFor(validateDesign(next), id).filter(e => !before.has(e.message));
  return after.length ? { ok: false, design: d, message: after[0].message } : { ok: true, design: next, message: "" };
}
