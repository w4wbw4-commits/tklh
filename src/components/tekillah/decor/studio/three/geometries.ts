/**
 * Procedural flower geometries built from real petal surfaces (unit size, built once,
 * shared by every instance). Each petal is a cupped, curling surface placed on a
 * golden-angle spiral, with a baked colour gradient (darker throat, lighter edges)
 * that multiplies the per-instance colour. Each type keeps its own silhouette.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const cache = new Map<string, THREE.BufferGeometry>();
const once = (key: string, build: () => THREE.BufferGeometry) => { let g = cache.get(key); if (!g) { g = build(); cache.set(key, g); } return g; };
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

function clean(g: THREE.BufferGeometry) {
  // mergeGeometries needs identical attribute sets: position, normal, color
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (k !== "position" && k !== "normal" && k !== "color") out.deleteAttribute(k);
  if (!out.attributes.color) out.setAttribute("color", new THREE.Float32BufferAttribute(new Array(out.attributes.position.count * 3).fill(1), 3));
  return out;
}

export interface PetalSpec {
  len: number; width: number;
  /** angle from vertical at the base (0 = closed bud, π/2 = flat open) */
  tilt: number;
  /** extra outward bend accumulated toward the tip (petal curl) */
  curl: number;
  /** cross-cupping depth (edges toward the flower centre) */
  cup: number;
  /** wavy edge amplitude (peony ruffles) */
  ruffle?: number;
  /** outline: "rose" wide rounded tip, "leaf" pointed, "round" eucalyptus coin */
  outline?: "rose" | "leaf" | "round";
  /** colour multiplier at the throat and at the edge */
  shade?: [number, number];
  segU?: number; segV?: number;
}

const halfWidth = (v: number, outline: PetalSpec["outline"]) => {
  if (outline === "leaf") return Math.sin(Math.PI * Math.min(1, v * 1.02)) ** 0.9 * (1 - 0.35 * v);
  if (outline === "round") return Math.sin(Math.PI * v) ** 0.55;
  return Math.max(0, Math.sin(Math.PI * (0.06 + 0.88 * v))) ** 0.55 * (0.55 + 0.45 * Math.min(1, v * 1.6));
};

/** One petal surface, growing along +Y at the origin, front face toward +Z (outward). */
export function petalGeometry(p: PetalSpec): THREE.BufferGeometry {
  const nu = p.segU ?? 4, nv = p.segV ?? 5;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const [shIn, shOut] = p.shade ?? [0.62, 1];
  // spine by integrating the bending angle
  const spine: { y: number; z: number; phi: number }[] = [];
  let y = 0, z = 0;
  for (let j = 0; j <= nv; j++) {
    const v = j / nv, phi = p.tilt + p.curl * v * v;
    spine.push({ y, z, phi });
    const ds = p.len / nv; y += Math.cos(phi) * ds; z += Math.sin(phi) * ds;
  }
  for (let j = 0; j <= nv; j++) {
    const v = j / nv, s = spine[j], w = halfWidth(v, p.outline) * p.width;
    const ny = -Math.sin(s.phi), nz = Math.cos(s.phi); // surface normal in the y–z plane
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1;
      const x = u * w;
      let off = -p.cup * u * u * w; // edges curl toward the centre
      if (p.ruffle) off += p.ruffle * w * Math.sin(u * 7.5 + v * 5) * v;
      pos.push(x, s.y + ny * off, s.z + nz * off);
      const k = shIn + (shOut - shIn) * Math.min(1, v * 1.25) * (1 - 0.12 * Math.abs(u));
      const throat = 1 - Math.min(1, v * 1.6); // 1 at the base
      col.push(k, k * (1 - 0.03 * throat), k * (1 - 0.12 * throat));
    }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function place(g: THREE.BufferGeometry, azimuth: number, radius: number, y: number) {
  g.translate(0, 0, radius); g.rotateY(azimuth); g.translate(0, y, 0); return clean(g);
}

/** Garden rose: tight spiral bud wrapped by progressively opening, cupped and curling petals. */
export const roseGeometry = (detail: number) => once(`rose${detail}`, () => {
  const parts: THREE.BufferGeometry[] = [];
  const n = detail > 0 ? 22 : 12, seg = detail > 0 ? { segU: 4, segV: 5 } : { segU: 3, segV: 3 };
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1); // 0 = centre, 1 = outermost
    const g = petalGeometry({
      // a tight cone of furled petals in the middle, wide reflexed guard petals outside
      len: 0.36 + 0.66 * t, width: 0.2 + 0.46 * t,
      tilt: 0.04 + 1.05 * t ** 1.8, curl: 0.1 + 1.15 * t ** 2.2, cup: 1.15 - 0.6 * t,
      shade: [0.36 + 0.2 * t, 0.8 + 0.2 * t], ...seg,
    });
    parts.push(place(g, i * GOLDEN, 0.015 + 0.17 * t, -0.42 + 0.14 * (1 - t)));
  }
  const g = mergeGeometries(parts)!; g.computeVertexNormals(); return g;
});

/** Peony: big, ruffled, layered bowl of many soft petals. */
export const peonyGeometry = (detail: number) => once(`peony${detail}`, () => {
  const parts: THREE.BufferGeometry[] = [];
  const n = detail > 0 ? 30 : 16, seg = detail > 0 ? { segU: 4, segV: 4 } : { segU: 3, segV: 3 };
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const g = petalGeometry({
      len: 0.32 + 0.6 * t, width: 0.3 + 0.38 * t,
      tilt: 0.25 + 1.05 * t ** 1.3, curl: 0.3 + 0.4 * t, cup: 0.75, ruffle: 0.18 + 0.12 * (1 - t),
      shade: [0.45, 0.92 + 0.08 * t], ...seg,
    });
    parts.push(place(g, i * GOLDEN * 1.02, 0.04 + 0.22 * t, -0.3 + 0.1 * (1 - t)));
  }
  const g = mergeGeometries(parts)!; g.computeVertexNormals(); return g;
});

/** Hydrangea: a dome packed with four-petal florets. */
export const hydrangeaGeometry = (detail: number) => once(`hydrangea${detail}`, () => {
  const parts: THREE.BufferGeometry[] = [];
  const dome = new THREE.SphereGeometry(0.72, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.62); // hidden under the florets
  const dc = new Float32Array(dome.attributes.position.count * 3).fill(0.42);
  dome.setAttribute("color", new THREE.BufferAttribute(dc, 3));
  parts.push(clean(dome));
  const n = detail > 0 ? 54 : 26;
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const yy = 1 - (i / (n - 1)) * 1.15, r = Math.sqrt(1 - yy * yy), th = GOLDEN * i; // florets wrap past the rim
    const p = new THREE.Vector3(Math.cos(th) * r, yy, Math.sin(th) * r).multiplyScalar(0.86);
    const floret: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 4; k++) {
      const pg = petalGeometry({ len: 0.2, width: 0.13, tilt: 1.35, curl: -0.25, cup: 0.25, outline: "round", shade: [0.78, 1], segU: 2, segV: 2 });
      pg.rotateX(-Math.PI / 2); // flat around the floret axis (+Y)
      pg.rotateY((k / 4) * Math.PI * 2 + i);
      floret.push(clean(pg));
    }
    const f = mergeGeometries(floret)!;
    f.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, p.clone().normalize()));
    f.translate(p.x, p.y, p.z);
    parts.push(f);
  }
  const g = mergeGeometries(parts)!; g.computeVertexNormals(); return g;
});

/** Baby's breath: airy sprays of tiny five-petal florets on thin stems. */
export const babyBreathGeometry = (detail: number) => once(`baby${detail}`, () => {
  const parts: THREE.BufferGeometry[] = [];
  let seed = 7; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const sprays = detail > 0 ? 9 : 5;
  const up = new THREE.Vector3(0, 1, 0);
  for (let s = 0; s < sprays; s++) {
    const tip = new THREE.Vector3((R() - 0.5) * 1.8, 0.4 + R() * 0.9, (R() - 0.5) * 1.2);
    const stem = new THREE.CylinderGeometry(0.012, 0.016, tip.length(), 3, 1, true);
    stem.translate(0, tip.length() / 2, 0);
    stem.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, tip.clone().normalize()));
    stem.translate(0, -0.6, 0);
    const sc = new Float32Array(stem.attributes.position.count * 3).fill(0.42);
    stem.setAttribute("color", new THREE.BufferAttribute(sc, 3));
    parts.push(clean(stem));
    for (let k = 0; k < (detail > 0 ? 5 : 3); k++) {
      const d = new THREE.IcosahedronGeometry(0.06 + R() * 0.04, 0);
      const c = new Float32Array(d.attributes.position.count * 3); for (let q = 0; q < c.length; q++) c[q] = 0.9 + R() * 0.1;
      d.setAttribute("color", new THREE.BufferAttribute(c, 3));
      d.translate(tip.x + (R() - 0.5) * 0.4, tip.y - 0.6 + (R() - 0.5) * 0.3, tip.z + (R() - 0.5) * 0.4);
      parts.push(clean(d));
    }
  }
  const g = mergeGeometries(parts)!; g.computeVertexNormals(); return g;
});

/** Leaf: a pointed blade folded along its midrib, slightly arched. */
export const leafGeometry = () => once("leaf", () => {
  // grows almost horizontally along +Z, centred on the origin like the old flattened sphere
  const a = petalGeometry({ len: 1.8, width: 0.42, tilt: 1.35, curl: 0.45, cup: -0.35, outline: "leaf", shade: [0.7, 1], segU: 2, segV: 5 });
  a.translate(0, 0, -0.85);
  const g = clean(a); g.computeVertexNormals(); return g;
});

export const FLOWER_GEOMETRY = { rose: roseGeometry, peony: peonyGeometry, hydrangea: hydrangeaGeometry, babyBreath: babyBreathGeometry } as const;
