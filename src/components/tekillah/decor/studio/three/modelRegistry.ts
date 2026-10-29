/**
 * One model slot per object kind. A slot is procedural until a validated, licensed,
 * self-hosted GLB is registered here. The slot always receives the same footprint
 * (cm) from layoutScene, so registering a model never touches the design engine.
 */
import sofaClassic from "@/assets/models/sofa-classic.glb.asset.json";
import candelabra from "@/assets/models/candelabra.glb.asset.json";
import candelabraLow from "@/assets/models/candelabra-low.glb.asset.json";
import ceramicVase from "@/assets/models/ceramic-vase.glb.asset.json";

export type ModelSlot =
  | "sofa-classic" | "sofa-royal" | "sofa-curved" | "sofa-modern"
  | "arch" | "candles" | "lanterns" | "planters" | "pedestals" | "vase"
  | "rose" | "peony" | "hydrangea" | "babyBreath";

/** How a model is fitted into the footprint box layoutScene gives the slot. */
export type FitMode = "footprint" | "height" | "none";

/**
 * What the app does with an authored material:
 * - primary: tinted with the customer's colour; normal/roughness/AO maps kept.
 * - metal: turned into brushed gold (gilded frame) keeping the carving normal map.
 * - keep: authored look untouched (e.g. real brass, candle wax, flames).
 */
export type MaterialRole = "primary" | "metal" | "keep";

export interface GlbSource {
  kind: "glb";
  /** Self-hosted URL (Lovable assets pointer url). Never a third-party CDN. */
  url: string;
  /** Lower-detail variant for low-power devices, optional. */
  lowUrl?: string;
  /** Units the file was authored in. */
  units: "m" | "cm";
  fit: FitMode;
  /** glTF material name → role. Unlisted materials keep their authored look. */
  materialSlots?: Record<string, MaterialRole>;
  /** Refuse files larger than this (bytes) — guards the mobile budget. */
  maxBytes: number;
  license: string;
  credit: string;
  source: string;
}

export type ModelSource = { kind: "procedural" } | GlbSource;

const POLY_HAVEN = "CC0 1.0 (Poly Haven, verified Oct 2026)";

/** Poly Haven "Sofa 01" (Kirill Sannikov), split offline into fabric + frame materials. */
const SOFA_CLASSIC: GlbSource = {
  kind: "glb", url: sofaClassic.url, units: "m", fit: "footprint", maxBytes: 600_000,
  materialSlots: { fabric: "primary", frame: "metal" },
  license: POLY_HAVEN, credit: "Kirill Sannikov", source: "https://polyhaven.com/a/Sofa_01",
};

export const MODEL_REGISTRY: Record<ModelSlot, ModelSource> = {
  "sofa-classic": SOFA_CLASSIC,
  "sofa-royal": SOFA_CLASSIC,
  "sofa-curved": { kind: "procedural" },
  "sofa-modern": { kind: "procedural" },
  arch: { kind: "procedural" },
  /** Poly Haven "Brass Candleholders" (Tina) — only the tall five-arm candelabra is kept (~32k tris; low: ~8k, 512 px). */
  candles: { kind: "glb", url: candelabra.url, lowUrl: candelabraLow.url, units: "m", fit: "height", maxBytes: 1_200_000, license: POLY_HAVEN, credit: "Tina", source: "https://polyhaven.com/a/brass_candleholders" },
  lanterns: { kind: "procedural" },
  planters: { kind: "procedural" },
  pedestals: { kind: "procedural" },
  /** Poly Haven "Ceramic Vase 01" (James Ray Cock) — sits on the flower pedestal. */
  vase: { kind: "glb", url: ceramicVase.url, units: "m", fit: "height", maxBytes: 300_000, license: POLY_HAVEN, credit: "James Ray Cock", source: "https://polyhaven.com/a/ceramic_vase_01" },
  rose: { kind: "procedural" },
  peony: { kind: "procedural" },
  hydrangea: { kind: "procedural" },
  babyBreath: { kind: "procedural" },
};

/** Premium assets still needed for production quality (shown in reports, never fetched). */
export const MISSING_PREMIUM_ASSETS = [
  "كنب كوشة مطابق للكتالوج (مقعد منحني/مودرن، مخمل بأزرار ووسائد منفصلة)",
  "قوس منحوت بتفاصيل",
  "نماذج ورد ممسوحة ضوئيًا: جوري، فاونيا، هيدرانجيا، زهرة النفس، أوكالبتوس",
  "ستائر وخلفيات قماش بمحاكاة طيّات مخبوزة",
];
