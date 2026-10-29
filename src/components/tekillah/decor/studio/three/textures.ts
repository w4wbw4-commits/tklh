/** Small procedural textures (canvas, generated once) so large surfaces never read as flat placeholders. */
import * as THREE from "three";
import marbleAsset from "@/assets/textures/marble_01-tint.jpg.asset.json";
import velvetAsset from "@/assets/textures/velour_velvet-tint.jpg.asset.json";
import satinAsset from "@/assets/textures/crepe_satin-tint.jpg.asset.json";
import woodAsset from "@/assets/textures/wood_floor-tint.jpg.asset.json";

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

// ---------- CC0 photo textures (Poly Haven), self-hosted, grey-scale so the chosen colour tints them ----------

export const PHOTO_TEXTURES = {
  marble: { url: marbleAsset.url, repeat: [3, 2] as [number, number] },
  velvet: { url: velvetAsset.url, repeat: [2, 2] as [number, number] },
  satin: { url: satinAsset.url, repeat: [3, 3] as [number, number] },
  wood: { url: woodAsset.url, repeat: [3, 2] as [number, number] },
};
export type PhotoKey = keyof typeof PHOTO_TEXTURES;

const photos = new Map<PhotoKey, THREE.Texture | "loading" | "failed">();
const waiters = new Map<PhotoKey, Set<() => void>>();

/** Non-suspending load: returns the texture once ready, otherwise null (procedural fallback stays). */
export function photoTexture(key: PhotoKey, onReady: () => void): THREE.Texture | null {
  const s = photos.get(key);
  if (s instanceof THREE.Texture) return s;
  if (s === "failed") return null;
  if (!waiters.has(key)) waiters.set(key, new Set());
  waiters.get(key)!.add(onReady);
  if (!s) {
    photos.set(key, "loading");
    const { url, repeat } = PHOTO_TEXTURES[key];
    new THREE.TextureLoader().load(url, t => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      photos.set(key, t); waiters.get(key)?.forEach(f => f()); waiters.delete(key);
    }, undefined, () => { photos.set(key, "failed"); waiters.delete(key); });
  }
  return null;
}
