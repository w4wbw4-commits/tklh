/** Resolve the project's decor CSS tokens into three.js colours (no hard-coded palette). */
import * as THREE from "three";
import { COL, type ColorKey } from "@/lib/decorStudio";

const memo = new Map<string, THREE.Color>();

function parseCss(value: string): THREE.Color | null {
  const v = value.trim();
  const m = v.match(/^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/i);
  if (m) return new THREE.Color().setHSL(Number(m[1]) / 360, Number(m[2]) / 100, Number(m[3]) / 100, THREE.SRGBColorSpace);
  const bare = v.match(/^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%/);
  if (bare) return new THREE.Color().setHSL(Number(bare[1]) / 360, Number(bare[2]) / 100, Number(bare[3]) / 100, THREE.SRGBColorSpace);
  try { return v ? new THREE.Color(v) : null; } catch { return null; }
}

export function tokenColor(name: string): THREE.Color {
  const hit = memo.get(name); if (hit) return hit;
  let c: THREE.Color | null = null;
  if (typeof document !== "undefined") c = parseCss(getComputedStyle(document.documentElement).getPropertyValue(name));
  const out = c ?? new THREE.Color(0.7, 0.7, 0.7);
  memo.set(name, out);
  return out;
}

export const decorColor = (c: ColorKey) => tokenColor(COL[c].hex.replace(/^var\((--[a-z0-9-]+)\)$/, "$1"));
