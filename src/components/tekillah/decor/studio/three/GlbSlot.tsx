/**
 * Renders the registered GLB for a slot, fitted into the footprint, or the procedural
 * fallback while it loads, when nothing is registered, or when loading/validation fails.
 * Non-suspending so a missing model never blanks the scene.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { GLTFLoader, MeshoptDecoder } from "three-stdlib";
import { MODEL_REGISTRY, type ModelSlot, type GlbSource, type MaterialRole } from "./modelRegistry";
import { fitModel, type Footprint } from "./glbFit";

type Entry = { state: "loading" } | { state: "ready"; scene: THREE.Group; box: THREE.Box3 } | { state: "failed"; error: string };
const cache = new Map<string, Entry>();
const waiters = new Map<string, Set<() => void>>();

async function fetchChecked(src: GlbSource, url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  if (buf.byteLength > src.maxBytes) throw new Error(`model exceeds budget (${buf.byteLength} > ${src.maxBytes} bytes)`);
  // glTF binary magic "glTF" — an HTML fallback page must never reach the parser
  if (new Uint32Array(buf, 0, 1)[0] !== 0x46546c67) throw new Error("not a GLB file");
  return buf;
}

function load(src: GlbSource, url: string) {
  if (cache.has(url)) return;
  cache.set(url, { state: "loading" });
  const done = (e: Entry) => { cache.set(url, e); waiters.get(url)?.forEach(f => f()); waiters.delete(url); };
  const timeout = new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 25000));
  Promise.race([fetchChecked(src, url), timeout])
    .then(buf => new Promise<THREE.Group>((res, rej) => {
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder() as never);
      loader.parse(buf, "", g => res(g.scene), rej);
    }))
    .then(scene => {
      scene.traverse(o => {
        const m = o as THREE.Mesh; if (!m.isMesh) return;
        m.castShadow = true; m.receiveShadow = true;
        const mat = m.material as THREE.MeshStandardMaterial;
        // flames: let them glow above the bloom threshold, never cast shadows
        if (mat.emissiveMap || /flame/i.test(mat.name)) { mat.emissive = new THREE.Color(1, 0.62, 0.3); mat.emissiveIntensity = 3; mat.toneMapped = false; m.castShadow = false; }
        for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap"] as const) { const t = mat[k]; if (t) t.anisotropy = 8; }
      });
      done({ state: "ready", scene, box: new THREE.Box3().setFromObject(scene) });
    })
    .catch(err => { console.warn(`[studio3d] ${url} fell back to procedural:`, err?.message ?? err); done({ state: "failed", error: String(err?.message ?? err) }); });
}

export type Finish = "velvet" | "linen" | "leather" | "satin";
const FINISH: Record<Finish, { rough: number; sheen: number; sheenRough: number; clearcoat: number }> = {
  velvet: { rough: 1, sheen: 1, sheenRough: 0.35, clearcoat: 0 },
  linen: { rough: 1, sheen: 0.25, sheenRough: 0.8, clearcoat: 0 },
  leather: { rough: 0.55, sheen: 0, sheenRough: 0.5, clearcoat: 0.3 },
  satin: { rough: 0.6, sheen: 0.8, sheenRough: 0.25, clearcoat: 0 },
};

/** Builds the per-instance material for a role; authored maps (normal, AO, roughness) stay. */
function roleMaterial(src: THREE.MeshStandardMaterial, role: MaterialRole, color: THREE.Color | undefined, finish: Finish) {
  if (role === "keep" || !color) return null;
  if (role === "metal") {
    const m = src.clone();
    m.color = color.clone().lerp(new THREE.Color(0.86, 0.78, 0.6), 0.15);
    m.metalness = 1; m.metalnessMap = null; m.roughness = 0.55; m.envMapIntensity = 1.4;
    return m;
  }
  const f = FINISH[finish];
  const m = new THREE.MeshPhysicalMaterial({
    color, map: src.map, normalMap: src.normalMap, normalScale: src.normalScale.clone(), aoMap: src.aoMap, aoMapIntensity: 1,
    roughnessMap: src.roughnessMap, roughness: f.rough, metalness: 0,
    sheen: f.sheen, sheenRoughness: f.sheenRough, sheenColor: color.clone().lerp(new THREE.Color(1, 1, 1), 0.45),
    clearcoat: f.clearcoat, clearcoatRoughness: 0.45, side: src.side,
  });
  m.name = src.name;
  return m;
}

export function GlbSlot({ slot, footprint, colors, finish = "velvet", lowPower, fallback }: {
  slot: ModelSlot; footprint: Footprint; colors?: Partial<Record<"primary" | "metal", THREE.Color>>; finish?: Finish; lowPower: boolean; fallback: ReactNode;
}) {
  const src = MODEL_REGISTRY[slot];
  const url = src.kind === "glb" ? (lowPower && src.lowUrl ? src.lowUrl : src.url) : null;
  const invalidate = useThree(s => s.invalidate);
  const [, bump] = useState(0);
  useEffect(() => {
    if (!url || src.kind !== "glb") return;
    const f = () => { bump(n => n + 1); invalidate(); };
    if (!waiters.has(url)) waiters.set(url, new Set());
    waiters.get(url)!.add(f);
    load(src, url);
    return () => { waiters.get(url)?.delete(f); };
  }, [url, src, invalidate]);
  const entry = url ? cache.get(url) : undefined;
  const ready = entry?.state === "ready" && src.kind === "glb" ? entry : null;

  const inst = useMemo(() => {
    if (!ready || src.kind !== "glb") return null;
    const root = ready.scene.clone(true); // geometry shared, materials replaced only where recoloured
    root.traverse(o => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      const base = m.material as THREE.MeshStandardMaterial;
      const role = src.materialSlots?.[base.name];
      if (!role) return;
      const mat = roleMaterial(base, role, colors?.[role === "metal" ? "metal" : "primary"], finish);
      if (mat) { m.material = mat; m.userData.ownedMaterial = true; }
    });
    const b = ready.box;
    try {
      const fit = fitModel({ min: b.min.toArray() as [number, number, number], max: b.max.toArray() as [number, number, number] }, footprint, src.fit, src.units);
      return { root, fit };
    } catch { return null; }
  }, [ready, src, colors, finish, footprint]);
  useEffect(() => () => { inst?.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.userData.ownedMaterial) (m.material as THREE.Material).dispose(); }); }, [inst]);

  if (!inst) return <>{fallback}</>;
  return <group scale={inst.fit.scale}><primitive object={inst.root} position={inst.fit.offset.map((v, i) => v / inst.fit.scale[i]) as [number, number, number]} /></group>;
}

/** True once a slot's GLB is on screen (used for the "simplified preview" badge). */
export const slotIsReal = (slot: ModelSlot) => { const s = MODEL_REGISTRY[slot]; return s.kind === "glb" && cache.get(s.url)?.state === "ready"; };
