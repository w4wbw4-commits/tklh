/**
 * DesignV2 — the single structured design state shared by the 2D and 3D views.
 * Pure data: no React, no three.js. All lengths are centimetres.
 */
import { COL, type ColorKey } from "@/lib/decorStudio";

export const DESIGN_VERSION = 2 as const;

export const STAGE_TYPES = ["straight", "circular", "doubleArch", "classic", "modern", "royal"] as const;
export const FLOORS = ["wood", "marble", "carpet", "mirror"] as const;
export const BACKDROP_KINDS = ["curtains", "panels", "arches", "geometric"] as const;
export const BACKDROP_MATERIALS = ["fabric", "satin", "wood", "metal"] as const;
export const ARCH_STYLES = ["round", "pointed", "moon"] as const;
export const ARCH_ANCHORS = ["center", "left", "right"] as const;
export const SOFA_SHAPES = ["classic", "curved", "modern", "royal"] as const;
export const SOFA_MATERIALS = ["velvet", "linen", "leather", "satin"] as const;
export const SOFA_ANCHORS = ["right", "center", "left"] as const;
export const PROP_KINDS = ["candles", "lanterns", "planters", "pedestals"] as const;
export const PROP_ANCHORS = ["front-right", "front-left", "mid-right", "mid-left"] as const;
export const FLOWER_TYPES = ["rose", "peony", "hydrangea", "babyBreath", "mixed"] as const;
export const FLOWER_ANCHORS = ["back-right", "back-left", "back-full", "front-right", "front-left", "front-full", "arch", "sofa-right", "sofa-left"] as const;
export const DENSITIES = ["soft", "mid", "full"] as const;
export const SYMMETRIES = ["symmetric", "asymmetric"] as const;
export const LIGHT_MODES = ["warm", "neutral", "ambient", "accent"] as const;

export const FLOWER_COLORS = ["white", "blush", "pink", "fuchsia", "red", "peach", "purple", "blue", "green"] as const satisfies readonly ColorKey[];
export const SOFA_COLORS = ["white", "beige", "nude", "gray", "olive", "gold", "blush", "black"] as const satisfies readonly ColorKey[];
export const BACKDROP_COLORS = ["white", "beige", "blush", "sage", "black", "gold", "nude", "olive"] as const satisfies readonly ColorKey[];
export const ARCH_COLORS = ["white", "gold", "beige", "wood", "black"] as const satisfies readonly ColorKey[];

export type StageType = typeof STAGE_TYPES[number];
export type Floor = typeof FLOORS[number];
export type BackdropKind = typeof BACKDROP_KINDS[number];
export type BackdropMaterial = typeof BACKDROP_MATERIALS[number];
export type ArchStyle = typeof ARCH_STYLES[number];
export type ArchAnchor = typeof ARCH_ANCHORS[number];
export type SofaShape = typeof SOFA_SHAPES[number];
export type SofaMaterial = typeof SOFA_MATERIALS[number];
export type SofaAnchor = typeof SOFA_ANCHORS[number];
export type PropKind = typeof PROP_KINDS[number];
export type PropAnchor = typeof PROP_ANCHORS[number];
export type FlowerType = typeof FLOWER_TYPES[number];
export type FlowerAnchor = typeof FLOWER_ANCHORS[number];
export type Density = typeof DENSITIES[number];
export type Symmetry = typeof SYMMETRIES[number];
export type LightMode = typeof LIGHT_MODES[number];

export interface Arch { id: string; style: ArchStyle; color: ColorKey; anchor: ArchAnchor; width: number; height: number }
export interface Prop { id: string; kind: PropKind; anchor: PropAnchor }
export interface FlowerGroup { id: string; type: FlowerType; colors: ColorKey[]; density: Density; anchor: FlowerAnchor; scale: number }

export interface DesignV2 {
  version: typeof DESIGN_VERSION;
  id: string;
  baseKosha: string;
  presetId?: string;
  units: "cm";
  stage: { type: StageType; width: number; depth: number; height: number; floor: Floor };
  backdrop: { kind: BackdropKind; color: ColorKey; material: BackdropMaterial; height: number };
  arches: Arch[];
  sofa: { shape: SofaShape; color: ColorKey; material: SofaMaterial; anchor: SofaAnchor; width: number };
  props: Prop[];
  flowers: { groups: FlowerGroup[]; symmetry: Symmetry };
  lighting: { mode: LightMode };
  notes: string;
}

/** Allowed dimension ranges (cm). Visual validity only — partner confirms buildability. */
export const LIMITS = {
  stageWidth: [400, 1200], stageDepth: [200, 600], stageHeight: [20, 80],
  backdropHeight: [250, 450],
  sofaWidth: [160, 280],
  archWidth: [120, 420], archHeight: [180, 420],
  flowerScale: [0.6, 1.6],
  maxArches: 3, maxProps: 4, maxGroups: 8, maxGroupColors: 3, notes: 2000,
} as const;

export const SOFA_DEPTH = 95;
export const SOFA_HEIGHT: Record<SofaShape, number> = { classic: 100, curved: 105, modern: 85, royal: 145 };
export const PROP_SIZE: Record<PropKind, { w: number; d: number; h: number }> = {
  candles: { w: 50, d: 40, h: 90 }, lanterns: { w: 45, d: 45, h: 70 }, planters: { w: 60, d: 60, h: 110 }, pedestals: { w: 45, d: 45, h: 120 },
};

// ---------- Arabic labels ----------
export const L_STAGE: Record<StageType, string> = { straight: "مستقيم", circular: "دائري", doubleArch: "قوسين", classic: "كلاسيكي", modern: "مودرن", royal: "ملكي" };
export const L_FLOOR: Record<Floor, string> = { wood: "خشب", marble: "رخام", carpet: "سجاد", mirror: "مرايا" };
export const L_BACKDROP: Record<BackdropKind, string> = { curtains: "ستائر قماش", panels: "ألواح ديكور", arches: "جدار بأقواس", geometric: "تكوين هندسي" };
export const L_BACK_MAT: Record<BackdropMaterial, string> = { fabric: "قماش", satin: "ساتان", wood: "خشب", metal: "معدن" };
export const L_ARCH: Record<ArchStyle, string> = { round: "قوس دائري", pointed: "قوس مدبّب", moon: "حلقة قمر" };
export const L_ARCH_ANCHOR: Record<ArchAnchor, string> = { center: "بالنص", left: "يسار", right: "يمين" };
export const L_SOFA: Record<SofaShape, string> = { classic: "كلاسيكي", curved: "منحني", modern: "مودرن", royal: "ملكي عالي" };
export const L_SOFA_MAT: Record<SofaMaterial, string> = { velvet: "مخمل", linen: "كتان", leather: "جلد", satin: "ساتان" };
export const L_SOFA_ANCHOR: Record<SofaAnchor, string> = { right: "يمين", center: "بالنص", left: "يسار" };
export const L_PROP: Record<PropKind, string> = { candles: "شموع", lanterns: "فوانيس", planters: "أحواض نباتات", pedestals: "أعمدة ورد" };
export const L_PROP_ANCHOR: Record<PropAnchor, string> = { "front-right": "قدّام يمين", "front-left": "قدّام يسار", "mid-right": "النص يمين", "mid-left": "النص يسار" };
export const L_FLOWER: Record<FlowerType, string> = { rose: "جوري", peony: "فاونيا", hydrangea: "هيدرانجيا", babyBreath: "زهرة النفس", mixed: "تنسيق مشكّل" };
export const L_FLOWER_ANCHOR: Record<FlowerAnchor, string> = { "back-right": "ورا يمين", "back-left": "ورا يسار", "back-full": "على طول الخلفية", "front-right": "طرف المسرح يمين", "front-left": "طرف المسرح يسار", "front-full": "على طول طرف المسرح", arch: "على القوس", "sofa-right": "جنب الكنب يمين", "sofa-left": "جنب الكنب يسار" };
export const L_DENSITY: Record<Density, string> = { soft: "ناعم", mid: "متوسط", full: "مليان" };
export const L_SYMMETRY: Record<Symmetry, string> = { symmetric: "متماثل على الجهتين", asymmetric: "غير متماثل" };
export const L_LIGHT: Record<LightMode, string> = { warm: "أبيض دافئ", neutral: "أبيض محايد", ambient: "إضاءة محيطية ناعمة", accent: "إضاءة مسرح مركّزة" };

export const colorName = (c: ColorKey) => COL[c].n;
export const isColorKey = (v: unknown): v is ColorKey => typeof v === "string" && Object.prototype.hasOwnProperty.call(COL, v);
export const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);

/** Mirror a left/right anchor; others unchanged. */
export function mirrorAnchor<T extends string>(a: T): T {
  if (a.endsWith("-left")) return a.replace(/-left$/, "-right") as T;
  if (a.endsWith("-right")) return a.replace(/-right$/, "-left") as T;
  if (a === "left") return "right" as T;
  if (a === "right") return "left" as T;
  return a;
}

let counter = 0;
export function newId(prefix: string) {
  counter = (counter + 1) % 1e6;
  const rand = typeof crypto !== "undefined" && "getRandomValues" in crypto ? crypto.getRandomValues(new Uint32Array(1))[0].toString(36) : Math.floor(Math.random() * 1e9).toString(36);
  return `${prefix}-${rand.slice(0, 6)}${counter.toString(36)}`;
}
