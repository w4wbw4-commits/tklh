/** Small procedural textures (canvas, generated once) so large surfaces never read as flat placeholders. */
import * as THREE from "three";
import marbleAsset from "@/assets/textures/marble_01-tint.jpg.asset.json";
import velvetAsset from "@/assets/textures/velour_velvet-tint.jpg.asset.json";
import satinAsset from "@/assets/textures/crepe_satin-tint.jpg.asset.json";
import woodAsset from "@/assets/textures/wood_floor-tint.jpg.asset.json";
import marbleNor from "@/assets/textures/marble_01_nor_gl_1k.jpg.asset.json";
import marbleRough from "@/assets/textures/marble_01_rough_1k.jpg.asset.json";
import velvetNor from "@/assets/textures/velour_velvet_nor_gl_1k.jpg.asset.json";
import velvetRough from "@/assets/textures/velour_velvet_rough_1k.jpg.asset.json";
import satinNor from "@/assets/textures/crepe_satin_nor_gl_1k.jpg.asset.json";
import satinRough from "@/assets/textures/crepe_satin_rough_1k.jpg.asset.json";
import woodNor from "@/assets/textures/wood_floor_nor_gl_1k.jpg.asset.json";
import woodRough from "@/assets/textures/wood_floor_rough_1k.jpg.asset.json";

const cache = new Map<string, THREE.Texture>();

function canvasTexture(key: string, size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat: [number, number] = [1, 1]) {
  const hit = cache.get(key); if (hit) return hit;
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d")!;
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

let seed = 11; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** Light grey-scale maps: the material colour tints them. */
export const woodTexture = () => canvasTexture("wood", 256, (g, s) => {
  g.fillStyle = "rgb(235,235,235)"; g.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 32) {
    g.fillStyle = `rgb(${200 + R() * 40},${200 + R() * 40},${200 + R() * 40})`; g.fillRect(0, y, s, 31);
    g.strokeStyle = "rgba(90,90,90,.25)"; g.beginPath(); g.moveTo(0, y + 31.5); g.lineTo(s, y + 31.5); g.stroke();
    for (let i = 0; i < 10; i++) { g.strokeStyle = `rgba(120,120,120,${0.05 + R() * 0.08})`; g.beginPath(); const yy = y + R() * 30; g.moveTo(0, yy); g.bezierCurveTo(s * 0.3, yy + 3, s * 0.6, yy - 3, s, yy + 1); g.stroke(); }
  }
}, [4, 4]);

export const marbleTexture = () => canvasTexture("marble", 512, (g, s) => {
  g.fillStyle = "rgb(250,250,250)"; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 14; i++) {
    g.strokeStyle = `rgba(140,140,140,${0.12 + R() * 0.2})`; g.lineWidth = 0.6 + R() * 1.8;
    g.beginPath(); let x = R() * s, y = 0; g.moveTo(x, y);
    while (y < s) { x += (R() - 0.5) * 60; y += 20 + R() * 40; g.lineTo(x, y); }
    g.stroke();
  }
}, [2, 2]);

export const fabricTexture = () => canvasTexture("fabric", 128, (g, s) => {
  g.fillStyle = "rgb(240,240,240)"; g.fillRect(0, 0, s, s);
  for (let i = 0; i < s; i += 2) { g.fillStyle = `rgba(0,0,0,${0.02 + R() * 0.03})`; g.fillRect(i, 0, 1, s); g.fillRect(0, i, s, 1); }
}, [6, 6]);

// ---------- CC0 PBR maps (Poly Haven), self-hosted. Colour maps are grey-scale so the chosen colour tints them. ----------

export const PHOTO_TEXTURES = {
  marble: { url: marbleAsset.url, normal: marbleNor.url, rough: marbleRough.url, repeat: [3, 2] as [number, number] },
  velvet: { url: velvetAsset.url, normal: velvetNor.url, rough: velvetRough.url, repeat: [2, 2] as [number, number] },
  satin: { url: satinAsset.url, normal: satinNor.url, rough: satinRough.url, repeat: [3, 3] as [number, number] },
  wood: { url: woodAsset.url, normal: woodNor.url, rough: woodRough.url, repeat: [7, 3] as [number, number] },
};
export type PhotoKey = keyof typeof PHOTO_TEXTURES;
export type MapKind = "map" | "normal" | "rough";
export interface PbrSet { map: THREE.Texture | null; normal: THREE.Texture | null; rough: THREE.Texture | null }

const photos = new Map<string, THREE.Texture | "loading" | "failed">();
const waiters = new Map<string, Set<() => void>>();

/** Non-suspending load: returns the texture once ready, otherwise null (procedural fallback stays). */
function loadMap(key: PhotoKey, kind: MapKind, onReady: () => void): THREE.Texture | null {
  const id = `${key}:${kind}`;
  const s = photos.get(id);
  if (s instanceof THREE.Texture) return s;
  if (s === "failed") return null;
  if (!waiters.has(id)) waiters.set(id, new Set());
  waiters.get(id)!.add(onReady);
  if (!s) {
    photos.set(id, "loading");
    const def = PHOTO_TEXTURES[key];
    const url = kind === "map" ? def.url : kind === "normal" ? def.normal : def.rough;
    new THREE.TextureLoader().load(url, t => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...def.repeat); t.anisotropy = 8;
      // only colour data is sRGB; normal/roughness are linear data
      t.colorSpace = kind === "map" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      photos.set(id, t); waiters.get(id)?.forEach(f => f()); waiters.delete(id);
    }, undefined, () => { photos.set(id, "failed"); waiters.delete(id); });
  }
  return null;
}

export function photoTexture(key: PhotoKey, onReady: () => void): THREE.Texture | null {
  return loadMap(key, "map", onReady);
}

export function pbrTextures(key: PhotoKey, onReady: () => void): PbrSet {
  return { map: loadMap(key, "map", onReady), normal: loadMap(key, "normal", onReady), rough: loadMap(key, "rough", onReady) };
}
