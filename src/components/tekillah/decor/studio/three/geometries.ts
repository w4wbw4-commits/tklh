/**
 * Reusable procedural flower geometries (unit size, built once, shared by every instance).
 * Each type has its own silhouette — not just a different colour.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const cache = new Map<string, THREE.BufferGeometry>();
const once = (key: string, build: () => THREE.BufferGeometry) => { let g = cache.get(key); if (!g) { g = build(); cache.set(key, g); } return g; };

function clean(g: THREE.BufferGeometry) {
  // mergeGeometries needs identical attribute sets
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (k !== "position" && k !== "normal") out.deleteAttribute(k);
  return out;
}
function petal(r: number, w: number, open: number) {
  // a cupped petal: a slice of a sphere
  return new THREE.SphereGeometry(r, 8, 6, 0, w, open, 1.05);
}

/** Rose: tight spiral bud wrapped by cupped petals. */
export const roseGeometry = (detail: number) => once(`rose${detail}`, () => {
  const parts: THREE.BufferGeometry[] = [];
  const rings = detail > 0 ? [[5, 1.0, 0.55], [4, 0.78, 0.4], [3, 0.55, 0.25]] : [[5, 1.0, 0.55], [3, 0.6, 0.3]];
  rings.forEach(([n, r, open], ri) => {
    for (let i = 0; i < n; i++) {
      const g = petal(r, 1.5, open);
      g.rotateY((i / n) * Math.PI * 2 + ri * 0.6);
      parts.push(clean(g));
    }
  });
  const bud = new THREE.SphereGeometry(0.32, 8, 6); bud.scale(1, 1.25, 1); bud.translate(0, 0.25, 0);
  parts.push(clean(bud));
  const g = mergeGeometries(parts)!; g.computeVertexNormals(); return g;
});

/** Peony: big, flat, layered ruffled bloom. */
export const peonyGeometry = (detail: number) => once(`peony${detail}`, () => {
  const parts: THREE.BufferGeometry[] = [];
  const layers = detail > 0 ? [[10, 0.82, 0.05, 0.5], [8, 0.58, 0.18, 0.75], [7, 0.34, 0.3, 1.0], [5, 0.15, 0.4, 1.2]] : [[8, 0.8, 0.05, 0.5], [6, 0.45, 0.22, 0.9]];
  layers.forEach(([n, rad, y, tilt], li) => {
    for (let i = 0; i < n; i++) {
      const g = new THREE.SphereGeometry(0.42, 7, 5); g.scale(1, 0.22, 0.62);
      g.rotateX(-tilt); g.translate(0, y, rad);
      g.rotateY((i / n) * Math.PI * 2 + li * 0.35);
      parts.push(clean(g));
    }
  });
  const g = mergeGeometries(parts)!; g.computeVertexNormals(); return g;
});

/** Hydrangea: a dome covered by many small florets. */
export const hydrangeaGeometry = (detail: number) => once(`hydrangea${detail}`, () => {
  const parts: THREE.BufferGeometry[] = [];
  const dome = new THREE.SphereGeometry(0.86, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55); parts.push(clean(dome));
  const n = detail > 0 ? 46 : 24, golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 0.85, r = Math.sqrt(1 - y * y), th = golden * i;
    const p = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r).multiplyScalar(0.9);
    const f = new THREE.OctahedronGeometry(0.17, 0); f.scale(1, 0.35, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().normalize());
    f.applyQuaternion(q); f.translate(p.x, p.y, p.z);
    parts.push(clean(f));
  }
  const g = mergeGeometries(parts)!; g.computeVertexNormals(); return g;
});

/** Baby's breath: airy cloud of tiny florets on thin stems. */
export const babyBreathGeometry = (detail: number) => once(`baby${detail}`, () => {
  const parts: THREE.BufferGeometry[] = [];
  let seed = 7; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const sprays = detail > 0 ? 9 : 5;
  for (let s = 0; s < sprays; s++) {
    const tip = new THREE.Vector3((R() - 0.5) * 1.8, 0.4 + R() * 0.9, (R() - 0.5) * 1.2);
    const stem = new THREE.CylinderGeometry(0.018, 0.018, tip.length(), 3, 1, true);
    stem.translate(0, tip.length() / 2, 0);
    stem.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().normalize()));
    stem.translate(0, -0.6, 0);
    parts.push(clean(stem));
    for (let k = 0; k < (detail > 0 ? 4 : 3); k++) {
      const d = new THREE.IcosahedronGeometry(0.09 + R() * 0.05, 0);
      d.translate(tip.x + (R() - 0.5) * 0.35, tip.y - 0.6 + (R() - 0.5) * 0.3, tip.z + (R() - 0.5) * 0.35);
      parts.push(clean(d));
    }
  }
  const g = mergeGeometries(parts)!; g.computeVertexNormals(); return g;
});

export const leafGeometry = () => once("leaf", () => { const g = new THREE.SphereGeometry(1, 8, 4); g.scale(1, 0.1, 0.42); return g; });

export const FLOWER_GEOMETRY = { rose: roseGeometry, peony: peonyGeometry, hydrangea: hydrangeaGeometry, babyBreath: babyBreathGeometry } as const;
