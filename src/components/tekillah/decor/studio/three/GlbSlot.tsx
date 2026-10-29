/**
 * Renders the registered GLB for a slot, fitted into the footprint, or the procedural
 * fallback while it loads, when nothing is registered, or when loading/validation fails.
 * Non-suspending so a missing model never blanks the scene.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { GLTFLoader, MeshoptDecoder } from "three-stdlib";
import { MODEL_REGISTRY, type ModelSlot, type GlbSource } from "./modelRegistry";
import { fitModel, type Footprint } from "./glbFit";

type Entry = { state: "loading" } | { state: "ready"; scene: THREE.Group; box: THREE.Box3 } | { state: "failed"; error: string };
const cache = new Map<string, Entry>();
const waiters = new Map<string, Set<() => void>>();

async function fetchChecked(src: GlbSource, url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  if (buf.byteLength > src.maxBytes) throw new Error(`model exceeds budget (${buf.byteLength} > ${src.maxBytes} bytes)`);
  return buf;
}

function load(src: GlbSource, url: string) {
  if (cache.has(url)) return;
  cache.set(url, { state: "loading" });
  const done = (e: Entry) => { cache.set(url, e); waiters.get(url)?.forEach(f => f()); waiters.delete(url); };
  const timeout = new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 20000));
  Promise.race([fetchChecked(src, url), timeout])
    .then(buf => new Promise<THREE.Group>((res, rej) => {
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(typeof MeshoptDecoder === "function" ? (MeshoptDecoder as unknown as () => unknown)() as never : MeshoptDecoder as never);
      loader.parse(buf, "", g => res(g.scene), rej);
    }))
    .then(scene => {
      scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      done({ state: "ready", scene, box: new THREE.Box3().setFromObject(scene) });
    })
    .catch(err => { console.warn(`[studio3d] ${url} fell back to procedural:`, err?.message ?? err); done({ state: "failed", error: String(err?.message ?? err) }); });
}

export function GlbSlot({ slot, footprint, colors, lowPower, fallback }: {
  slot: ModelSlot; footprint: Footprint; colors?: Partial<Record<"primary" | "accent" | "metal", THREE.Color>>; lowPower: boolean; fallback: ReactNode;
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
    const root = ready.scene.clone(true); // geometry shared, materials cloned only where recoloured
    root.traverse(o => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      const role = src.materialSlots?.[(m.material as THREE.Material).name];
      const col = role ? colors?.[role] : undefined;
      if (col) { const mat = (m.material as THREE.MeshStandardMaterial).clone(); mat.color = col; m.material = mat; m.userData.ownedMaterial = true; }
    });
    const b = ready.box;
    const fit = fitModel({ min: b.min.toArray() as [number, number, number], max: b.max.toArray() as [number, number, number] }, footprint, src.fit, src.units);
    return { root, fit };
  }, [ready, src, colors, footprint]);
  useEffect(() => () => { inst?.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.userData.ownedMaterial) (m.material as THREE.Material).dispose(); }); }, [inst]);

  if (!inst) return <>{fallback}</>;
  return <group scale={inst.fit.scale}><primitive object={inst.root} position={inst.fit.offset.map((v, i) => v / inst.fit.scale[i]) as [number, number, number]} /></group>;
}
