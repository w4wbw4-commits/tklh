/**
 * Real-time 3D preview. Draws the exact same layoutScene() output as the 2D editor,
 * converted from cm to metres. Hero pieces use licensed CC0 scans through the model
 * registry (procedural fallback when absent or failed); lighting is image-based from a
 * self-hosted CC0 hall HDRI, with soft shadows, ambient occlusion and filmic grading.
 */
import { tr } from "@/design/studioEn";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls, Environment, Lightformer, RoundedBox, ContactShadows } from "@react-three/drei";
import { EffectComposer, N8AO, Bloom, Vignette, ToneMapping, SMAA, BrightnessContrast } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { RGBELoader } from "three-stdlib";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { layoutScene, archPoint, type DesignV2, type SceneLayout, type FlowerLayout, type ArchLayout, type Bloom as BloomT } from "@/lib/decor";
import type { ColorKey } from "@/lib/decorStudio";
import hallHdr from "@/assets/hdri/marry_hall_1k.hdr.asset.json";
import { decorColor, tokenColor } from "./three/tokens";
import { FLOWER_GEOMETRY, leafGeometry } from "./three/geometries";
import { woodTexture, marbleTexture, fabricTexture, pbrTextures, type PhotoKey, type PbrSet } from "./three/textures";
import { GlbSlot, type Finish } from "./three/GlbSlot";
import type { ModelSlot } from "./three/modelRegistry";

export type CameraView = "front" | "angled" | "top";
export interface Scene3DProps {
  design: DesignV2;
  selected: string | null;
  onSelect: (id: string | null) => void;
  camera: CameraView;
  lowPower: boolean;
  reducedMotion: boolean;
  onCanvas?: (c: HTMLCanvasElement | null) => void;
  onReady?: () => void;
}

const M = 0.01; // cm → m
type Ctx = { H: number; D: number };
const toWorld = (c: Ctx, x: number, y: number, z: number): [number, number, number] => [x * M, (c.H + y) * M, (c.D / 2 - z) * M];
const NO_RAYCAST = () => null;

/** CC0 photo texture when it has loaded; the procedural map stays as the fallback. */
const NO_PBR: PbrSet = { map: null, normal: null, rough: null };
function usePbr(key: PhotoKey | null): PbrSet {
  const [, bump] = useState(0);
  const invalidate = useThree(s => s.invalidate);
  return key ? pbrTextures(key, () => { bump(n => n + 1); invalidate(); }) : NO_PBR;
}
/** Normal + roughness detail; normalScale kept subtle so fabric reads as weave, not as relief. */
const detail = (p: PbrSet, n = 0.6) => (p.normal ? { normalMap: p.normal, normalScale: new THREE.Vector2(n, n) } : {});
const roughMap = (p: PbrSet) => (p.rough ? { roughnessMap: p.rough } : {});

const PHOTO_FOR: Partial<Record<string, PhotoKey>> = { velvet: "velvet", satin: "satin", wood: "wood", fabric: "satin" };

function useMat(kind: "velvet" | "linen" | "leather" | "satin" | "fabric" | "wood" | "metal" | "paint", color: THREE.Color) {
  const pbr = usePbr(PHOTO_FOR[kind] ?? null);
  const photo = pbr.map;
  return useMemo(() => {
    const base = { color } as THREE.MeshPhysicalMaterialParameters;
    switch (kind) {
      case "velvet": return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.9, sheen: 1, sheenRoughness: 0.35, sheenColor: color.clone().lerp(new THREE.Color(1, 1, 1), 0.45), map: photo, ...detail(pbr, 0.5), ...roughMap(pbr) });
      case "linen": return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.96, sheen: 0.25, sheenColor: new THREE.Color(1, 1, 1), map: fabricTexture() });
      case "leather": return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 });
      case "satin": return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.42, sheen: 0.9, sheenRoughness: 0.25, sheenColor: new THREE.Color(1, 1, 1), map: photo, ...detail(pbr, 0.35), side: THREE.DoubleSide });
      // sheer voile: soft, light-catching, double sided
      case "fabric": return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.85, sheen: 0.7, sheenRoughness: 0.5, sheenColor: new THREE.Color(1, 1, 1), ...detail(pbr, 0.25), side: THREE.DoubleSide });
      case "wood": return new THREE.MeshStandardMaterial({ color, roughness: 0.75, map: photo ?? woodTexture(), ...detail(pbr, 0.5), ...roughMap(pbr) });
      // subdued brushed brass: fully metallic, medium roughness, colour pulled toward a muted tone
      case "metal": return new THREE.MeshStandardMaterial({ color: color.clone().lerp(new THREE.Color(0.85, 0.78, 0.62), 0.2), roughness: 0.34, metalness: 1, envMapIntensity: 1.5 });
      default: return new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.15, clearcoatRoughness: 0.4 });
    }
  }, [kind, color, photo, pbr]);
}

function pick(id: string, onSelect: (id: string) => void) {
  return { onClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onSelect(id); } };
}

// ---------- fabric surfaces ----------
/** Hanging drapery: tight gathered folds at the heading, opening and deepening toward the floor. */
function drapeGeometry(w: number, h: number, depth = 1, seed = 0, density = 44) {
  const sx = Math.min(360, Math.max(48, Math.round(w * density))), sy = 22;
  const g = new THREE.PlaneGeometry(w, h, sx, sy);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), v = y / h + 0.5; // v = 1 at the heading
    const gather = 1 + 0.45 * v;
    const amp = (0.026 + 0.05 * (1 - v)) * depth;
    const z = amp * (Math.sin(x * 38 * gather + 0.7 * Math.sin(x * 3.1 + seed) + seed) + 0.4 * Math.sin(x * 15.5 + 1.3 + seed * 2));
    p.setXYZ(i, x + 0.012 * Math.sin(y * 2.3 + x * 4), y + h / 2, z);
  }
  g.computeVertexNormals();
  return g;
}

/** Pleated panel whose top edge follows `top(x)` (metres), pleats slightly skewed like stretched fabric. */
function pleatedGeometry(x0: number, x1: number, top: (x: number) => number, skew: number) {
  const w = x1 - x0, sx = Math.min(300, Math.max(40, Math.round(w * 50))), sy = 14;
  const g = new THREE.PlaneGeometry(w, 1, sx, sy);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + x0 + w / 2, v = p.getY(i) + 0.5, y = v * top(x);
    const ph = x / 0.075 + v * skew;
    p.setXYZ(i, x, y, 0.03 * (Math.abs(Math.sin(Math.PI * ph)) - 0.64));
  }
  g.computeVertexNormals();
  return g;
}

/** y(x) sampler for a 2D path (the same wave outline the 2D drawing uses). */
function topSampler(path: THREE.Path) {
  const pts = path.getPoints(240).sort((a, b) => a.x - b.x);
  return (x: number) => {
    const i = pts.findIndex(p => p.x >= x); if (i < 0) return pts[pts.length - 1].y; if (i === 0) return pts[0].y;
    const a = pts[i - 1], b = pts[i]; const t = (x - a.x) / Math.max(1e-6, b.x - a.x); return a.y + (b.y - a.y) * t;
  };
}

// ---------- stage ----------
function stageOutline(type: SceneLayout["stage"]["type"], W: number, D: number): THREE.Shape {
  const w = (W / 2) * M, dz = D * M; // shape in (x, depth) with depth 0 at front
  const s = new THREE.Shape();
  s.moveTo(-w, 0);
  if (type === "circular") { s.quadraticCurveTo(0, -Math.min(dz * 0.35, 0.9), w, 0); }
  else if (type === "doubleArch") { s.quadraticCurveTo(-w / 2, -0.4, 0, 0); s.quadraticCurveTo(w / 2, -0.4, w, 0); }
  else s.lineTo(w, 0);
  s.lineTo(w, dz); s.lineTo(-w, dz); s.closePath();
  return s;
}

function Slab({ shape, h, y, D, mats }: { shape: THREE.Shape; h: number; y: number; D: number; mats: THREE.Material[] }) {
  const geo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 32 });
    // pure rotation (no mirroring, so face winding stays outward): extrusion → +y, shape depth → −z (back)
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, (D / 2) * M);
    g.computeVertexNormals();
    return g;
  }, [shape, h, D]);
  useEffect(() => () => geo.dispose(), [geo]);
  // receive only: a self-shadowing slab darkens its own top under soft (VSM) shadows; contact shadows ground it
  return <mesh geometry={geo} material={mats} position={[0, y, 0]} receiveShadow />;
}

function Stage({ L, onSelect }: { L: SceneLayout; onSelect: (id: string) => void }) {
  const { w: W, d: D, h: H, type, floor } = L.stage;
  const topColor = floor === "marble" ? tokenColor("--decor-white") : floor === "carpet" ? tokenColor("--decor-nude") : floor === "mirror" ? tokenColor("--decor-gray") : tokenColor("--decor-scene-6").clone().lerp(decorColor("wood"), 0.18);
  const raw = usePbr(floor === "wood" ? "wood" : floor === "marble" ? "marble" : null);
  // extrude caps carry UVs in metres: one texture tile ≈ 2.4 m of planks / marble slab
  const pbr = useMemo<PbrSet>(() => {
    const k = 1 / 2.4, cl = (t: THREE.Texture | null) => { if (!t) return null; const x = t.clone(); x.repeat.set(k, k); x.needsUpdate = true; return x; };
    return { map: cl(raw.map), normal: cl(raw.normal), rough: cl(raw.rough) };
  }, [raw.map, raw.normal, raw.rough]);
  const photo = pbr.map;
  const top = useMemo(() => {
    if (floor === "wood") return new THREE.MeshStandardMaterial({ color: topColor, roughness: 0.55, map: photo ?? woodTexture(), ...detail(pbr, 0.5), ...roughMap(pbr) });
    if (floor === "marble") return new THREE.MeshPhysicalMaterial({ color: topColor, roughness: 0.16, clearcoat: 0.5, clearcoatRoughness: 0.08, map: photo ?? marbleTexture(), ...detail(pbr, 0.3) });
    if (floor === "mirror") return new THREE.MeshStandardMaterial({ color: topColor, roughness: 0.06, metalness: 0.95 });
    return new THREE.MeshPhysicalMaterial({ color: topColor, roughness: 1, sheen: 0.6, sheenColor: new THREE.Color(1, 1, 1), map: fabricTexture() });
  }, [floor, topColor, photo, pbr]);
  const face = useMat("satin", tokenColor("--decor-scene-8"));
  const gold = useMat("metal", decorColor("gold"));
  const shape = useMemo(() => stageOutline(type, W, D), [type, W, D]);
  const h = H * M;
  return (
    <group {...pick("stage", onSelect)}>
      {type === "royal" ? (
        <>
          <Slab shape={stageOutline("straight", W + 40, D + 40)} h={h / 3} y={0} D={D + 40} mats={[face, face]} />
          <Slab shape={stageOutline("straight", W + 20, D + 20)} h={h / 3} y={h / 3} D={D + 20} mats={[face, face]} />
          <Slab shape={shape} h={h / 3} y={(2 * h) / 3} D={D} mats={[top, face]} />
          {[0, 1, 2].map(i => <mesh key={i} position={[0, (h / 3) * (i + 1) - 0.01, ((D + 40 - i * 20) / 2) * M]} material={gold}><boxGeometry args={[(W + 40 - i * 20) * M, 0.02, 0.02]} /></mesh>)}
        </>
      ) : type === "classic" ? (
        <>
          <Slab shape={shape} h={h} y={0} D={D} mats={[top, face]} />
          <mesh position={[0, h / 4, (D / 2 + 20) * M]} material={face} castShadow receiveShadow><boxGeometry args={[W * 0.7 * M, h / 2, 0.4]} /></mesh>
          <mesh position={[0, h - 0.02, (D / 2) * M + 0.005]} material={gold}><boxGeometry args={[W * M, 0.025, 0.02]} /></mesh>
        </>
      ) : type === "modern" ? (
        <>
          <Slab shape={shape} h={h * 0.55} y={h * 0.45} D={D} mats={[top, face]} />
          <mesh position={[0, h * 0.22, 0]} receiveShadow><boxGeometry args={[(W - 40) * M, h * 0.45, (D - 40) * M]} /><meshStandardMaterial color={tokenColor("--decor-scene-2")} roughness={0.8} /></mesh>
          <mesh position={[0, h * 0.45, (D / 2) * M - 0.01]}><boxGeometry args={[W * M, 0.015, 0.015]} /><meshStandardMaterial color={tokenColor("--decor-scene-11")} emissive={tokenColor("--decor-scene-11")} emissiveIntensity={2} /></mesh>
        </>
      ) : (
        <Slab shape={shape} h={h} y={0} D={D} mats={[top, face]} />
      )}
    </group>
  );
}

// ---------- backdrop ----------
function Backdrop({ L, c, onSelect }: { L: SceneLayout; c: Ctx; onSelect: (id: string) => void }) {
  const b = L.backdrop; const w = b.w * M, h = b.h * M;
  const color = decorColor(b.color);
  const kind = b.material === "fabric" ? "fabric" : b.material === "satin" ? "satin" : b.material === "wood" ? "wood" : "metal";
  const mat = useMat(kind, color);
  const panelMat = useMat(kind === "metal" || kind === "wood" ? kind : "satin", color);
  const gold = useMat("metal", decorColor("gold"));
  const [, y0, z0] = toWorld(c, 0, 0, b.z);
  const geos = useMemo(() => {
    if (b.backdropKind === "curtains") return { main: [drapeGeometry(w, h, 1.2)] };
    if (b.backdropKind === "panels") {
      // the same wave outline the 2D drawing uses, split into three overlapping pleated panels
      const s = new THREE.Path();
      s.moveTo(-w / 2, h * 0.8); s.bezierCurveTo(-w / 3, h * 1.1, -w / 6, h * 0.65, 0, h * 0.95); s.bezierCurveTo(w / 6, h * 1.25, w / 3, h * 0.7, w / 2, h * 0.9);
      const top = topSampler(s);
      return { main: [pleatedGeometry(-w / 2, -w / 6 + 0.1, top, 0.6), pleatedGeometry(-w / 6 - 0.1, w / 6 + 0.1, top, -0.4), pleatedGeometry(w / 6 - 0.1, w / 2, top, 0.8)], offsets: [0.02, -0.14, 0.05] };
    }
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    if (b.backdropKind === "arches") { s.lineTo(-w / 2, h * 0.65); s.absellipse(0, h * 0.65, w / 2, h * 0.35, Math.PI, 0, true); s.lineTo(w / 2, 0); }
    else { s.lineTo(-w / 2, h); s.lineTo(w / 2, h); s.lineTo(w / 2, 0); }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 3, curveSegments: 48 }); g.translate(0, 0, -0.08);
    const rim = b.backdropKind === "arches" ? new THREE.TubeGeometry(new THREE.CatmullRomCurve3(s.getPoints(64).filter(p => p.y > 0.01).map(p => new THREE.Vector3(p.x, p.y, 0.02))), 160, 0.03, 10, false) : null;
    return { main: [g], rim };
  }, [b.backdropKind, w, h]);
  useEffect(() => () => { geos.main.forEach(g => g.dispose()); (geos as { rim?: THREE.BufferGeometry | null }).rim?.dispose(); }, [geos]);
  const offsets = (geos as { offsets?: number[] }).offsets;
  const rim = (geos as { rim?: THREE.BufferGeometry | null }).rim;
  return (
    <group position={[0, y0, z0 - 0.04]} {...pick("backdrop", onSelect)}>
      {geos.main.map((g, i) => <mesh key={i} geometry={g} material={b.backdropKind === "panels" ? panelMat : mat} position={[0, 0, offsets?.[i] ?? 0]} castShadow receiveShadow />)}
      {rim && <mesh geometry={rim} material={gold} castShadow />}
      {b.backdropKind === "geometric" && [[-0.27, 0.5, 0.26, 0.72], [0, 0.53, 0.26, 0.86], [0.27, 0.48, 0.24, 0.68]].map(([fx, fy, fw, fh], i) => (
        <group key={i} position={[fx * w, fy * h, 0.03]}>
          {[[0, fh * h / 2, fw * w, 0.03], [0, -fh * h / 2, fw * w, 0.03], [-fw * w / 2, 0, 0.03, fh * h], [fw * w / 2, 0, 0.03, fh * h]].map(([x, y, bw, bh], j) => <mesh key={j} position={[x, y, 0]} material={gold} castShadow><boxGeometry args={[bw, bh, 0.03]} /></mesh>)}
        </group>
      ))}
      {b.backdropKind === "curtains" && <mesh position={[0, h, 0.06]} rotation={[0, 0, Math.PI / 2]} material={gold}><cylinderGeometry args={[0.022, 0.022, w + 0.16, 12]} /></mesh>}
    </group>
  );
}

/** The hall behind the kosha: backlit sheer curtains like the catalog photos. Decorative, not selectable. */
function HallSurround({ L, c, lowPower }: { L: SceneLayout; c: Ctx; lowPower: boolean }) {
  const wHall = Math.max(16, L.stage.w * M * 2.2), hHall = 6;
  const z = (c.D / 2 - L.backdrop.z) * M - 1.4;
  const geo = useMemo(() => drapeGeometry(wHall, hHall, 1.6, 2.1, lowPower ? 12 : 24), [wHall, lowPower]);
  useEffect(() => () => geo.dispose(), [geo]);
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: tokenColor("--decor-scene-10"), roughness: 0.9, sheen: 0.6, sheenColor: new THREE.Color(1, 1, 1), emissive: tokenColor("--decor-scene-11"), emissiveIntensity: 0.14, side: THREE.DoubleSide }), []);
  return <mesh geometry={geo} material={mat} position={[0, 0, z]} receiveShadow raycast={NO_RAYCAST} />;
}

function VenueFloor({ onSelect }: { onSelect: (id: string | null) => void }) {
  const pbr = usePbr("marble");
  const mat = useMemo(() => {
    const clone = (t: THREE.Texture | null) => { if (!t) return null; const x = t.clone(); x.repeat.set(12, 12); x.needsUpdate = true; return x; };
    return new THREE.MeshPhysicalMaterial({ color: tokenColor("--decor-scene-6"), roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.12, map: clone(pbr.map) ?? marbleTexture(), normalMap: clone(pbr.normal), normalScale: new THREE.Vector2(0.2, 0.2), envMapIntensity: 0.9 });
  }, [pbr.map, pbr.normal]);
  return <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={mat} onClick={() => onSelect(null)}><planeGeometry args={[40, 40]} /></mesh>;
}

/** Free-standing arch with an architectural moulding profile swept along the arch line. */
function ArchMesh({ a, c, onSelect }: { a: ArchLayout; c: Ctx; onSelect: (id: string) => void }) {
  const color = decorColor(a.arch.color);
  const mat = useMat(a.arch.color === "gold" ? "metal" : a.arch.color === "wood" ? "wood" : "paint", color);
  const gold = useMat("metal", decorColor("gold"));
  const { geo, feet } = useMemo(() => {
    const pts = Array.from({ length: 73 }, (_, i) => { const p = archPoint(a.arch, i / 72); return new THREE.Vector3(p.x * M, p.y * M, 0); });
    const curve = new THREE.CatmullRomCurve3(pts, a.arch.style === "moon");
    const prof = new THREE.Shape(); // stepped moulding, ~14 × 11 cm
    prof.moveTo(-0.07, -0.055); prof.lineTo(0.07, -0.055); prof.lineTo(0.07, 0.02); prof.quadraticCurveTo(0.068, 0.04, 0.05, 0.045);
    prof.lineTo(0.035, 0.055); prof.lineTo(-0.035, 0.055); prof.lineTo(-0.05, 0.045); prof.quadraticCurveTo(-0.068, 0.04, -0.07, 0.02); prof.closePath();
    const g = new THREE.ExtrudeGeometry(prof, { steps: 140, bevelEnabled: false, extrudePath: curve, curveSegments: 4 });
    g.computeVertexNormals();
    const f = a.arch.style === "moon" ? [] : [pts[0], pts[pts.length - 1]];
    return { geo: g, feet: f };
  }, [a.arch]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <group position={toWorld(c, a.x, 0, a.z)} {...pick(a.id, onSelect)}>
      <mesh geometry={geo} material={mat} castShadow receiveShadow />
      {feet.map((p, i) => <RoundedBox key={i} args={[0.22, 0.16, 0.2]} radius={0.015} position={[p.x, 0.08, 0]} material={a.arch.color === "gold" ? mat : gold} castShadow />)}
    </group>
  );
}

// ---------- sofa ----------
/** Crested royal back, the same silhouette as the 2D drawing, with a gold frame. */
function RoyalBack({ w, h, y, z, mat, gold }: { w: number; h: number; y: number; z: number; mat: THREE.Material; gold: THREE.Material }) {
  const { geo, frame } = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h * 0.62);
    s.quadraticCurveTo(-w * 0.25, h * 0.86, 0, h); s.quadraticCurveTo(w * 0.25, h * 0.86, w / 2, h * 0.62);
    s.lineTo(w / 2, 0); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 20 });
    const pts = s.getPoints(40).map(p => new THREE.Vector3(p.x, p.y, 0));
    const f = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 120, 0.018, 6, true);
    return { geo: g, frame: f };
  }, [w, h]);
  useEffect(() => () => { geo.dispose(); frame.dispose(); }, [geo, frame]);
  return (
    <group position={[0, y, z]}>
      <mesh geometry={geo} material={mat} castShadow />
      <mesh geometry={frame} material={gold} position={[0, 0, 0.165]} />
      <mesh position={[0, h + 0.05, 0.08]} material={gold}><sphereGeometry args={[0.045, 12, 10]} /></mesh>
    </group>
  );
}

const SOFA_SLOT: Record<SceneLayout["sofa"]["shape"], ModelSlot> = { classic: "sofa-classic", royal: "sofa-royal", curved: "sofa-curved", modern: "sofa-modern" };

function Sofa({ L, c, lowPower, onSelect }: { L: SceneLayout; c: Ctx; lowPower: boolean; onSelect: (id: string) => void }) {
  const so = L.sofa;
  const fp = useMemo(() => ({ w: so.w * M, d: so.d * M, h: so.h * M }), [so.w, so.d, so.h]);
  const colors = useMemo(() => ({ primary: decorColor(so.color), metal: decorColor("gold") }), [so.color]);
  return (
    <group position={toWorld(c, so.x, 0, so.z)} {...pick("sofa", onSelect)}>
      <GlbSlot slot={SOFA_SLOT[so.shape]} footprint={fp} colors={colors} finish={so.material as Finish} lowPower={lowPower} fallback={<ProceduralSofa L={L} />} />
    </group>
  );
}

function ProceduralSofa({ L }: { L: SceneLayout }) {
  const so = L.sofa; const w = so.w * M, d = so.d * M, h = so.h * M;
  const mat = useMat(so.material, decorColor(so.color));
  const gold = useMat("metal", decorColor("gold"));
  const legMat = useMat("metal", so.shape === "modern" ? decorColor("black") : decorColor("gold"));
  const seatH = 0.44, arm = so.shape === "modern" ? 0.1 : 0.2;
  const backH = h - seatH + 0.12;
  const r = so.shape === "modern" ? 0.03 : 0.07;
  return (
    <group>
      {/* plinth + two separate seat cushions read as upholstery rather than one block */}
      <RoundedBox args={[w - 0.06, 0.22, d - 0.12]} radius={0.04} smoothness={4} position={[0, 0.17, 0.03]} material={mat} castShadow receiveShadow />
      {[-1, 1].map(s => <RoundedBox key={s} args={[(w - 2 * arm) / 2 - 0.01, 0.15, d - 0.2]} radius={0.06} smoothness={5} position={[s * ((w - 2 * arm) / 4), seatH - 0.05, 0.06]} material={mat} castShadow receiveShadow />)}
      {so.shape === "curved" ? (
        <mesh position={[0, seatH + backH / 2 - 0.1, d * 0.15]} rotation={[0, Math.PI, 0]} material={mat} castShadow>
          <cylinderGeometry args={[w / 2, w / 2, backH, 48, 1, true, -Math.PI / 2.6, (Math.PI * 2) / 2.6]} />
        </mesh>
      ) : so.shape === "royal" ? (
        <RoyalBack w={w - 0.16} h={backH} y={seatH - 0.1} z={-d / 2 + 0.03} mat={mat} gold={gold} />
      ) : (
        <RoundedBox args={[w - 0.16, backH * 0.82, 0.18]} radius={r} smoothness={5} position={[0, seatH + backH * 0.41 - 0.1, -d / 2 + 0.12]} rotation={[-0.08, 0, 0]} material={mat} castShadow />
      )}
      {[-1, 1].map(s => (
        <group key={s} position={[s * (w / 2 - arm / 2), 0, 0.02]}>
          <RoundedBox args={[arm, 0.36, d - 0.06]} radius={so.shape === "modern" ? 0.02 : 0.08} smoothness={5} position={[0, seatH + 0.02, 0]} material={mat} castShadow />
          {(so.shape === "classic" || so.shape === "royal") && <mesh position={[0, seatH + 0.2, 0]} rotation={[Math.PI / 2, 0, 0]} material={mat}><cylinderGeometry args={[arm * 0.6, arm * 0.6, d - 0.08, 24]} /></mesh>}
        </group>
      ))}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => <mesh key={i} position={[sx * (w / 2 - 0.08), 0.03, sz * (d / 2 - 0.08)]} material={legMat} castShadow><cylinderGeometry args={[0.02, 0.014, 0.06, 12]} /></mesh>)}
    </group>
  );
}

function ProceduralCandles({ h }: { h: number }) {
  const wax = useMat("paint", tokenColor("--decor-scene-10"));
  const flame = useMemo(() => new THREE.MeshStandardMaterial({ color: tokenColor("--decor-scene-9"), emissive: tokenColor("--decor-scene-9"), emissiveIntensity: 3, toneMapped: false }), []);
  return <>{[[-0.15, 0.55], [0, 0.85], [0.15, 0.4]].map(([x, f], i) => <group key={i} position={[x, 0, 0]}><mesh position={[0, (h * f) / 2, 0]} material={wax} castShadow><cylinderGeometry args={[0.04, 0.04, h * f, 20]} /></mesh><mesh position={[0, h * f + 0.03, 0]} material={flame}><coneGeometry args={[0.015, 0.05, 8]} /></mesh></group>)}</>;
}

function PropMesh({ o, c, lowPower, onSelect }: { o: SceneLayout["props"][number]; c: Ctx; lowPower: boolean; onSelect: (id: string) => void }) {
  const gold = useMat("metal", decorColor("gold"));
  const white = useMat("paint", decorColor("white"));
  const pot = useMat("wood", decorColor("wood"));
  const leaf = useMat("paint", decorColor("green"));
  const flame = useMemo(() => new THREE.MeshStandardMaterial({ color: tokenColor("--decor-scene-9"), emissive: tokenColor("--decor-scene-9"), emissiveIntensity: 3, toneMapped: false }), []);
  const w = o.w * M, h = o.h * M;
  const fp = useMemo(() => ({ w, d: o.d * M, h }), [w, h, o.d]);
  const vaseFp = useMemo(() => ({ w: w * 0.8, d: w * 0.8, h: 0.42 }), [w]);
  const warm = tokenColor("--decor-scene-11");
  let body: JSX.Element;
  if (o.propKind === "candles") body = <><GlbSlot slot="candles" footprint={fp} lowPower={lowPower} fallback={<ProceduralCandles h={h} />} /><pointLight position={[0, h + 0.05, 0.1]} intensity={0.9} distance={2.2} decay={2} color={warm} /></>;
  else if (o.propKind === "lanterns") body = <>{[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => <mesh key={i} position={[sx * w * 0.45, h / 2, sz * w * 0.45]} material={gold} castShadow><boxGeometry args={[0.02, h, 0.02]} /></mesh>)}<mesh position={[0, h + 0.05, 0]} material={gold}><coneGeometry args={[w * 0.7, 0.12, 4]} /></mesh><mesh position={[0, h * 0.4, 0]} material={flame}><sphereGeometry args={[0.04, 10, 8]} /></mesh><pointLight position={[0, h * 0.4, 0]} intensity={0.6} distance={1.8} decay={2} color={warm} /></>;
  else if (o.propKind === "planters") body = <><mesh position={[0, h * 0.18, 0]} material={pot} castShadow><cylinderGeometry args={[w * 0.4, w * 0.3, h * 0.36, 28]} /></mesh>{[[0, 0.62, 0, 0.32], [-0.1, 0.52, 0.05, 0.24], [0.1, 0.55, -0.04, 0.26]].map(([x, y, z, r], i) => <mesh key={i} position={[x, h * y, z]} material={leaf} castShadow><icosahedronGeometry args={[w * r * 1.4, 1]} /></mesh>)}</>;
  else {
    // fluted column with a real ceramic vase on top
    const colH = h - 0.42;
    body = (
      <>
        <mesh position={[0, colH / 2, 0]} material={white} castShadow receiveShadow><cylinderGeometry args={[w * 0.2, w * 0.22, colH, 24]} /></mesh>
        {Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return <mesh key={i} position={[Math.cos(a) * w * 0.205, colH / 2, Math.sin(a) * w * 0.205]} material={white}><boxGeometry args={[0.012, colH * 0.86, 0.012]} /></mesh>; })}
        <RoundedBox args={[w * 0.62, 0.04, w * 0.62]} radius={0.01} position={[0, colH + 0.02, 0]} material={white} castShadow />
        <RoundedBox args={[w * 0.62, 0.06, w * 0.62]} radius={0.01} position={[0, 0.03, 0]} material={white} castShadow />
        <group position={[0, colH + 0.04, 0]}><GlbSlot slot="vase" footprint={vaseFp} lowPower={lowPower} fallback={<mesh position={[0, 0.16, 0]} material={white}><cylinderGeometry args={[w * 0.18, w * 0.12, 0.32, 20]} /></mesh>} /></group>
      </>
    );
  }
  return <group position={toWorld(c, o.x, 0, o.z)} {...pick(o.id, onSelect)}>{body}</group>;
}

// ---------- flowers (instanced per type) ----------
type BloomType = BloomT["type"];
const TYPES: BloomType[] = ["rose", "peony", "hydrangea", "babyBreath"];
/** Real arrangements overlap; slightly fuller blooms keep the same layout readable at 3D viewing distance. */
const BLOOM_3D = 1.75;

function FlowerInstances({ L, c, lowPower, onSelect }: { L: SceneLayout; c: Ctx; lowPower: boolean; onSelect: (id: string) => void }) {
  const invalidate = useThree(s => s.invalidate);
  const byType = useMemo(() => {
    const out: Record<BloomType, { b: BloomT; src: string }[]> = { rose: [], peony: [], hydrangea: [], babyBreath: [] };
    for (const f of L.flowers) for (const b of f.blooms) out[b.type].push({ b, src: f.sourceId });
    return out;
  }, [L.flowers]);
  const leaves = useMemo(() => {
    const out = L.flowers.flatMap(f => f.leaves.map(l => ({ l, src: f.sourceId })));
    if (lowPower) return out;
    // filler greenery tucked behind every bloom, derived only from the shared layout so 2D and 3D cannot drift
    for (const f of L.flowers) f.blooms.forEach((b, i) => {
      if (b.type === "babyBreath") return;
      const a = Math.sin(i * 12.9898 + b.x * 0.37) * Math.PI;
      out.push({ l: { x: b.x + Math.cos(a) * b.r * 0.9, y: b.y - b.r * 0.2, z: b.z + b.r * 0.6, rot: a, s: b.r * 0.55 }, src: f.sourceId });
    });
    return out;
  }, [L.flowers, lowPower]);
  const refs = useRef<Record<string, THREE.InstancedMesh | null>>({});
  const leafRef = useRef<THREE.InstancedMesh | null>(null);
  const mats = useMemo(() => ({
    // petals: soft sheen, double-sided, baked throat-to-edge gradient via vertex colours
    rose: new THREE.MeshPhysicalMaterial({ roughness: 0.6, sheen: 0.7, sheenRoughness: 0.5, sheenColor: new THREE.Color(1, 1, 1), side: THREE.DoubleSide, vertexColors: true }),
    peony: new THREE.MeshPhysicalMaterial({ roughness: 0.65, sheen: 0.8, sheenRoughness: 0.5, sheenColor: new THREE.Color(1, 1, 1), side: THREE.DoubleSide, vertexColors: true }),
    hydrangea: new THREE.MeshPhysicalMaterial({ roughness: 0.7, sheen: 0.4, sheenColor: new THREE.Color(1, 1, 1), side: THREE.DoubleSide, vertexColors: true }),
    babyBreath: new THREE.MeshStandardMaterial({ roughness: 0.8, vertexColors: true }),
    // eucalyptus-like sage greenery, as in the catalog arrangements
    leaf: new THREE.MeshPhysicalMaterial({ roughness: 0.6, clearcoat: 0.15, clearcoatRoughness: 0.5, color: tokenColor("--decor-scene-1").clone().lerp(tokenColor("--decor-scene-12"), 0.25), side: THREE.DoubleSide, vertexColors: true }),
  }), []);
  const detailLvl = lowPower ? 0 : 1;
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (const t of TYPES) {
      const mesh = refs.current[t]; if (!mesh) continue;
      byType[t].forEach(({ b }, i) => {
        const [x, y, z] = toWorld(c, b.x, b.y, b.z);
        // blooms face the guests with a little natural scatter
        const jitter = Math.sin(b.x * 12.9898 + b.y * 78.233) * 0.25;
        e.set(t === "hydrangea" || t === "babyBreath" ? -0.3 + jitter * 0.4 : -1.05 + jitter, b.rot, jitter * 0.6); q.setFromEuler(e);
        const r = b.r * M * BLOOM_3D; s.set(r, r, r); p.set(x, y, z);
        mesh.setMatrixAt(i, m.compose(p, q, s));
        mesh.setColorAt(i, decorColor(b.color as ColorKey));
      });
      mesh.count = byType[t].length;
      mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    const lm = leafRef.current;
    if (lm) {
      leaves.forEach(({ l }, i) => { const [x, y, z] = toWorld(c, l.x, l.y, l.z); e.set(-0.3, l.rot, l.rot * 0.5); q.setFromEuler(e); const r = l.s * M * BLOOM_3D; s.set(r, r, r); p.set(x, y, z); lm.setMatrixAt(i, m.compose(p, q, s)); });
      lm.count = leaves.length; lm.instanceMatrix.needsUpdate = true; lm.computeBoundingSphere();
    }
    invalidate();
  }, [byType, leaves, c, invalidate, detailLvl]);
  const click = (t: BloomType | "leaf") => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const id = e.instanceId; if (id == null) return;
    const src = t === "leaf" ? leaves[id]?.src : byType[t][id]?.src;
    if (src) onSelect(src);
  };
  return (
    <>
      {TYPES.map(t => <instancedMesh key={`${t}${detailLvl}`} ref={el => { refs.current[t] = el; }} args={[FLOWER_GEOMETRY[t](detailLvl), mats[t], Math.max(1, byType[t].length)]} castShadow={!lowPower} receiveShadow onClick={click(t)} />)}
      <instancedMesh ref={leafRef} args={[leafGeometry(), mats.leaf, Math.max(1, leaves.length)]} castShadow={!lowPower} receiveShadow onClick={click("leaf")} />
    </>
  );
}

function SelectionRing({ L, c, selected }: { L: SceneLayout; c: Ctx; selected: string | null }) {
  const objs = [L.sofa, ...L.props, ...L.arches, ...L.flowers.filter(f => !f.mirrored)];
  const o = objs.find(o => o.sourceId === selected);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: decorColor("gold"), transparent: true, opacity: 0.95, depthTest: false, toneMapped: false }), []);
  if (selected === "stage") { const [x, y, z] = toWorld(c, 0, 1, L.stage.d / 2); return <mesh position={[x, y, z]} rotation={[-Math.PI / 2, 0, 0]} scale={[(L.stage.w / 2) * M, (L.stage.d / 2) * M, 1]} material={mat} renderOrder={10} raycast={NO_RAYCAST}><ringGeometry args={[0.97, 1, 64]} /></mesh>; }
  if (!o) return null;
  const [x, y, z] = toWorld(c, o.x, 1.5, o.z);
  const fl = o.kind === "flowers" ? (o as FlowerLayout) : null;
  const w = Math.max(30, fl?.arch ? fl.arch.w : o.w), d = Math.max(30, o.d);
  return <mesh position={[x, y, z]} rotation={[-Math.PI / 2, 0, 0]} scale={[(w / 2 + 12) * M, (d / 2 + 12) * M, 1]} material={mat} renderOrder={10} raycast={NO_RAYCAST}><ringGeometry args={[0.92, 1, 64]} /></mesh>;
}

/** Self-hosted CC0 hall HDRI (Poly Haven "Marry Hall"), loaded without suspending. */
let hdrState: THREE.DataTexture | "loading" | "failed" | null = null;
const hdrWaiters = new Set<() => void>();
function useHallHdr() {
  const [, bump] = useState(0);
  const invalidate = useThree(s => s.invalidate);
  useEffect(() => {
    if (hdrState instanceof THREE.DataTexture || hdrState === "failed") return;
    const f = () => { bump(n => n + 1); invalidate(); };
    hdrWaiters.add(f);
    if (!hdrState) {
      hdrState = "loading";
      new RGBELoader().load(hallHdr.url, t => { t.mapping = THREE.EquirectangularReflectionMapping; hdrState = t; hdrWaiters.forEach(w => w()); hdrWaiters.clear(); },
        undefined, () => { hdrState = "failed"; hdrWaiters.forEach(w => w()); hdrWaiters.clear(); });
    }
    return () => { hdrWaiters.delete(f); };
  }, [invalidate]);
  return hdrState instanceof THREE.DataTexture ? hdrState : null;
}

const ENV_I: Record<SceneLayout["lighting"], number> = { warm: 1.0, neutral: 1.15, ambient: 0.85, accent: 0.4 };

function Lights({ mode, lowPower, L }: { mode: SceneLayout["lighting"]; lowPower: boolean; L: SceneLayout }) {
  const warm = tokenColor("--decor-scene-11"), white = tokenColor("--decor-scene-12"), peach = tokenColor("--decor-scene-5");
  const key = mode === "neutral" ? white : mode === "ambient" ? peach : warm;
  const keyI = { warm: 1.9, neutral: 2.0, ambient: 0.8, accent: 0.5 }[mode];
  const hemiI = { warm: 0.5, neutral: 0.55, ambient: 0.7, accent: 0.22 }[mode];
  const map = lowPower ? 1024 : 2048;
  const hdr = useHallHdr();
  const spotTarget = useMemo(() => { const o = new THREE.Object3D(); o.position.set(0, 0.6, 0); return o; }, []);
  return (
    <>
      {hdr ? <Environment map={hdr} environmentIntensity={ENV_I[mode]} /> : (
        <Environment resolution={lowPower ? 64 : 256} frames={1} environmentIntensity={ENV_I[mode]}>
          <Lightformer intensity={2.4} position={[0, 5, 2]} scale={[10, 4, 1]} color={tokenColor("--decor-scene-12")} />
          <Lightformer intensity={1.2} position={[0, 2, 6]} scale={[12, 3, 1]} color={tokenColor("--decor-scene-11")} />
          <Lightformer intensity={0.8} position={[-5, 2, 1]} rotation-y={Math.PI / 2} scale={[10, 2, 1]} color={tokenColor("--decor-scene-11")} />
          <Lightformer intensity={0.6} position={[5, 2, 1]} rotation-y={-Math.PI / 2} scale={[10, 2, 1]} color={tokenColor("--decor-scene-5")} />
        </Environment>
      )}
      <hemisphereLight args={[white, tokenColor("--decor-scene-4"), hemiI]} />
      {/* soft key from high camera-right; wide shadow blur like a diffused event spotlight */}
      <directionalLight position={[2.8, 6.5, 5.5]} intensity={keyI} color={key} castShadow shadow-mapSize-width={map} shadow-mapSize-height={map} shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={6} shadow-camera-bottom={-3} shadow-bias={-0.0002} shadow-normalBias={0.025} shadow-radius={lowPower ? 3 : 8} shadow-blurSamples={16} />
      <directionalLight position={[-5, 3, 4]} intensity={keyI * 0.25} color={white} />
      {/* warm rim from behind so silhouettes separate from the backdrop */}
      <directionalLight position={[0, 4, -5]} intensity={keyI * 0.5} color={warm} />
      {mode === "accent" && <>
        <primitive object={spotTarget} />
        {[-0.3, 0, 0.3].map(f => <spotLight key={f} position={[f * L.stage.w * M, 6, 3]} angle={0.32} penumbra={0.7} intensity={40} distance={14} color={warm} target={spotTarget} castShadow={!lowPower && f === 0} />)}
      </>}
    </>
  );
}

/** Eye-level, ~50 mm-equivalent framings. */
const CAM: Record<CameraView, (W: number, D: number, H: number) => { pos: [number, number, number]; target: [number, number, number] }> = {
  front: (W, D, H) => ({ pos: [0, H * M + 1.5, (D / 2) * M + Math.max(6.2, W * M * 1.05)], target: [0, H * M + 1.05, -0.5] }),
  angled: (W, D, H) => ({ pos: [Math.max(4.4, W * M * 0.68), H * M + 2.1, (D / 2) * M + Math.max(4.8, W * M * 0.78)], target: [0, H * M + 0.85, -0.4] }),
  top: (W, D) => ({ pos: [0, Math.max(8, W * M * 1.25), (D / 2) * M + 0.8], target: [0, 0, 0] }),
};

function CameraRig({ view, L }: { view: CameraView; L: SceneLayout }) {
  const { camera, invalidate, controls } = useThree(s => ({ camera: s.camera, invalidate: s.invalidate, controls: s.controls as unknown as OrbitControlsImpl | null }));
  useEffect(() => {
    const p = CAM[view](L.stage.w, L.stage.d, L.stage.h);
    camera.position.set(...p.pos);
    if (controls) { controls.target.set(...p.target); controls.update(); } else camera.lookAt(...p.target);
    invalidate();
  }, [view, controls, camera, invalidate, L.stage.w, L.stage.d, L.stage.h]);
  return null;
}

function ReadySignal({ onReady, onCanvas }: { onReady?: () => void; onCanvas?: (c: HTMLCanvasElement | null) => void }) {
  const gl = useThree(s => s.gl);
  useEffect(() => { onCanvas?.(gl.domElement); const id = requestAnimationFrame(() => requestAnimationFrame(() => onReady?.())); return () => { cancelAnimationFrame(id); onCanvas?.(null); }; }, [gl, onReady, onCanvas]);
  return null;
}

/** Calibrated exposure per lighting mode (ACES filmic) for the no-post-processing path. */
const EXPOSURE: Record<SceneLayout["lighting"], number> = { warm: 0.95, neutral: 1, ambient: 1.05, accent: 0.9 };
function Exposure({ mode }: { mode: SceneLayout["lighting"] }) {
  const { gl, invalidate } = useThree(s => ({ gl: s.gl, invalidate: s.invalidate }));
  useEffect(() => { gl.toneMappingExposure = EXPOSURE[mode]; invalidate(); }, [gl, mode, invalidate]);
  return null;
}

/** Ambient occlusion for contact depth in flower masses and under the sofa, a faint glow on flames only, filmic grade. */
function Post() {
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO aoRadius={0.45} distanceFalloff={0.6} intensity={2.2} quality="medium" halfRes />
      {/* threshold above any lit white surface: only flames (emissive ×3) glow, no milky haze */}
      <Bloom luminanceThreshold={2.4} luminanceSmoothing={0.3} intensity={0.7} mipmapBlur />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {/* a touch of photographic contrast so white-on-white decor keeps its depth */}
      <BrightnessContrast brightness={-0.02} contrast={0.12} />
      <Vignette offset={0.32} darkness={0.42} />
      <SMAA />
    </EffectComposer>
  );
}

/** Dev-only / ?debug3d=1: measured renderer numbers for the performance budget. */
function Metrics() {
  const gl = useThree(s => s.gl);
  const scene = useThree(s => s.scene);
  useEffect(() => {
    const on = import.meta.env.DEV || new URLSearchParams(window.location.search).has("debug3d");
    if (!on) return;
    const w = window as unknown as { __studio3d?: () => unknown };
    w.__studio3d = () => {
      let meshes = 0, instances = 0, triangles = 0; const tex = new Set<THREE.Texture>();
      scene.traverse(o => {
        const m = o as THREE.Mesh; if (!m.isMesh) return; meshes++;
        const g = m.geometry; const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
        const n = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
        if ((m as THREE.InstancedMesh).isInstancedMesh) instances += n;
        triangles += tris * n;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mt of mats) for (const v of Object.values(mt)) if (v instanceof THREE.Texture) tex.add(v);
      });
      const texPx = [...tex].reduce((a, t) => { const i = t.image as { width?: number; height?: number } | undefined; return a + (i?.width ?? 0) * (i?.height ?? 0); }, 0);
      return { ...gl.info.render, sceneTriangles: Math.round(triangles), geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, meshes, instances, textureMegapixels: +(texPx / 1e6).toFixed(2), estTextureMB: +((texPx * 4 * 1.33) / 1048576).toFixed(1), pixelRatio: gl.getPixelRatio() };
    };
    return () => { delete w.__studio3d; };
  }, [gl, scene]);
  return null;
}

export default function Scene3D({ design, selected, onSelect, camera, lowPower, reducedMotion, onCanvas, onReady }: Scene3DProps) {
  const L = useMemo(() => layoutScene(design, { bloomCap: lowPower ? 260 : 520 }), [design, lowPower]);
  const c = useMemo<Ctx>(() => ({ H: L.stage.h, D: L.stage.d }), [L.stage.h, L.stage.d]);
  const select = (id: string) => onSelect(id);
  const bg = tokenColor(L.lighting === "ambient" || L.lighting === "accent" ? "--decor-scene-3" : "--decor-scene-7");
  // ?post3d=0 turns the post-processing off for A/B checks on a device
  const post = !lowPower && (typeof window === "undefined" || new URLSearchParams(window.location.search).get("post3d") !== "0");
  return (
    <Canvas
      frameloop="demand" shadows={{ type: THREE.VSMShadowMap }} dpr={lowPower ? [1, 1.25] : [1, 2]}
      gl={{ preserveDrawingBuffer: true, antialias: !lowPower && !post, powerPreference: lowPower ? "low-power" : "high-performance", toneMapping: THREE.ACESFilmicToneMapping, outputColorSpace: THREE.SRGBColorSpace }}
      onCreated={({ gl }) => { gl.toneMappingExposure = EXPOSURE[L.lighting]; }}
      camera={{ fov: 30, near: 0.1, far: 60, position: [0, 1.9, 7] }}
      onPointerMissed={() => onSelect(null)}
      aria-label={tr("معاينة ثلاثية الأبعاد تقريبية لتصوّرك")}
    >
      <color attach="background" args={[bg]} />
      <fog attach="fog" args={[bg, 16, 34]} />
      <Lights mode={L.lighting} lowPower={lowPower} L={L} />
      <Exposure mode={L.lighting} />
      <VenueFloor onSelect={onSelect} />
      <HallSurround L={L} c={c} lowPower={lowPower} />
      <Stage L={L} onSelect={select} />
      <Backdrop L={L} c={c} onSelect={select} />
      {L.arches.map(a => <ArchMesh key={a.id} a={a} c={c} onSelect={select} />)}
      <Sofa L={L} c={c} lowPower={lowPower} onSelect={select} />
      {L.props.map(o => <PropMesh key={o.id} o={o} c={c} lowPower={lowPower} onSelect={select} />)}
      <FlowerInstances L={L} c={c} lowPower={lowPower} onSelect={select} />
      <ContactShadows position={[0, L.stage.h * M + 0.004, 0]} scale={[L.stage.w * M * 1.1, L.stage.d * M * 1.4]} far={1.4} blur={2.6} opacity={0.6} resolution={lowPower ? 256 : 1024} frames={1} />
      <ContactShadows position={[0, 0.003, 0]} scale={[L.stage.w * M * 1.6, L.stage.d * M * 2]} far={1.2} blur={3} opacity={0.35} resolution={256} frames={1} />
      <SelectionRing L={L} c={c} selected={selected} />
      <Metrics />
      {post && <Post />}
      <OrbitControls makeDefault enablePan={false} enableDamping={!reducedMotion} minDistance={2.2} maxDistance={16} maxPolarAngle={Math.PI / 2 - 0.05} />
      <CameraRig view={camera} L={L} />
      <ReadySignal onReady={onReady} onCanvas={onCanvas} />
    </Canvas>
  );
}
