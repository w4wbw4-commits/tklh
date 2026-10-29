/**
 * Presets derived from the real catalog kosha designs. Structure is an
 * approximation read from catalog tags — the real photo stays the reference.
 */
import { CATALOG, type DecorItem } from "@/data/tklhCatalog";
import { defaultStudio } from "@/lib/decorStudio";
import { DESIGN_VERSION, newId, type DesignV2, type StageType, type BackdropKind, type SofaShape, type Arch, type Prop } from "./schema";

export const koshas = (): DecorItem[] => CATALOG.decor.filter(k => k.kind === "kosha");
export const findKosha = (id: string) => CATALOG.decor.find(k => k.id === id && k.kind === "kosha");

function stageFor(tags: string[]): StageType {
  if (tags.includes("grand") || tags.includes("glam")) return "royal";
  if (tags.includes("arches")) return "doubleArch";
  if (tags.includes("modern") || tags.includes("minimal")) return "modern";
  if (tags.includes("wave") || tags.includes("garden") || tags.includes("boho")) return "circular";
  if (tags.includes("classic") || tags.includes("heritage")) return "classic";
  return "straight";
}
function backdropFor(tags: string[]): BackdropKind {
  if (tags.includes("arches")) return "arches";
  if (tags.includes("frames")) return "geometric";
  if (tags.includes("wave")) return "panels";
  return "curtains";
}
function sofaFor(tags: string[]): SofaShape {
  if (tags.includes("grand") || tags.includes("glam")) return "royal";
  if (tags.includes("modern") || tags.includes("minimal")) return "modern";
  if (tags.includes("romantic") || tags.includes("soft")) return "curved";
  return "classic";
}

/**
 * Structural preset for a base kosha. Colours/arrangement follow the phase-two
 * defaults exactly (defaultStudio), so an untouched V1 design maps 1:1.
 */
export function presetFor(baseId: string, id = newId("design")): DesignV2 {
  const k = findKosha(baseId);
  const tags = k?.tags ?? [];
  const v1 = defaultStudio(baseId);
  const lush = tags.includes("lush") || tags.includes("grand");
  const arches: Arch[] = tags.includes("arches") ? [{ id: "arch-1", style: "round", color: "white", anchor: "center", width: 340, height: 300 }] : [];
  const props: Prop[] = [];
  if (tags.includes("candles")) props.push({ id: "prop-1", kind: "candles", anchor: "front-right" }, { id: "prop-2", kind: "candles", anchor: "front-left" });
  else if (tags.includes("garden") || tags.includes("natural")) props.push({ id: "prop-1", kind: "planters", anchor: "front-right" }, { id: "prop-2", kind: "planters", anchor: "front-left" });
  return {
    version: DESIGN_VERSION, id, baseKosha: baseId, presetId: baseId, units: "cm",
    stage: { type: stageFor(tags), width: 800, depth: 400, height: tags.includes("stage") ? 50 : 40, floor: tags.includes("grand") ? "marble" : "wood" },
    backdrop: { kind: backdropFor(tags), color: v1.back, material: tags.includes("drapes") ? "satin" : "fabric", height: lush ? 360 : 320 },
    arches,
    sofa: { shape: sofaFor(tags), color: v1.sofa, material: "velvet", anchor: "center", width: 210 },
    props,
    flowers: { groups: [{ id: "flowers-1", type: "mixed", colors: [...v1.flowers], density: v1.density, anchor: "back-left", scale: 1 }], symmetry: "symmetric" },
    lighting: { mode: "warm" },
    notes: "",
  };
}

export interface PresetCard { id: string; code: string; desc: string; img: string; price: number }
export const presetCards = (): PresetCard[] => koshas().map(k => ({ id: k.id, code: k.code, desc: k.desc, img: k.img, price: k.price }));
