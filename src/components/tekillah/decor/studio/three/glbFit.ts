/**
 * Pure fitting maths for registered GLB models (no three.js / React import so it is unit-testable).
 * Input: the model's authored bounding box; output: scale + offset that put the model's
 * base-centre at the origin and fit it to the footprint layoutScene gives the slot (metres).
 */
import type { FitMode } from "./modelRegistry";

export interface Box3Like { min: [number, number, number]; max: [number, number, number] }
export interface Footprint { w: number; d: number; h: number }
export interface Fit { scale: [number, number, number]; offset: [number, number, number] }

const UNIT: Record<"m" | "cm", number> = { m: 1, cm: 0.01 };

export function fitModel(box: Box3Like, target: Footprint, mode: FitMode, units: "m" | "cm"): Fit {
  const u = UNIT[units];
  const size = [0, 1, 2].map(i => (box.max[i] - box.min[i]) * u) as [number, number, number];
  if (size.some(s => !(s > 0) || !Number.isFinite(s))) throw new Error("model has an empty or invalid bounding box");
  let s: [number, number, number];
  if (mode === "footprint") {
    // uniform scale that keeps proportions and stays inside the footprint
    const k = Math.min(target.w / size[0], target.d / size[2], target.h / size[1]);
    s = [k * u, k * u, k * u];
  } else if (mode === "height") {
    const k = target.h / size[1];
    s = [k * u, k * u, k * u];
  } else s = [u, u, u];
  // base-centre pivot: centre x/z, bottom on y = 0
  const cx = (box.min[0] + box.max[0]) / 2, cz = (box.min[2] + box.max[2]) / 2;
  return { scale: s, offset: [-cx * s[0], -box.min[1] * s[1], -cz * s[2]] };
}
