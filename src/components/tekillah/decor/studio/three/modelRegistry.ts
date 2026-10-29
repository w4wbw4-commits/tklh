/**
 * One model slot per object kind. Every slot is procedural until a validated,
 * licensed GLB is registered here. The slot always receives the same footprint
 * (cm) from layoutScene, so registering a model never touches the design engine.
 */
export type ModelSlot = "sofa" | "arch" | "candles" | "lanterns" | "planters" | "pedestals" | "rose" | "peony" | "hydrangea" | "babyBreath";

/** How a model is fitted into the footprint box layoutScene gives the slot. */
export type FitMode = "footprint" | "height" | "none";

export interface GlbSource {
  kind: "glb";
  /** Self-hosted URL (Lovable assets pointer url). Never a third-party CDN. */
  url: string;
  /** Lower-detail variant for low-power devices, optional. */
  lowUrl?: string;
  /** Units the file was authored in. */
  units: "m" | "cm";
  fit: FitMode;
  /** glTF material name → customer colour role. Unlisted materials keep their authored look. */
  materialSlots?: Record<string, "primary" | "accent" | "metal">;
  /** Refuse files larger than this (bytes) — guards the mobile budget. */
  maxBytes: number;
  license: string;
  credit: string;
  source: string;
}

export type ModelSource = { kind: "procedural" } | GlbSource;

export const MODEL_REGISTRY: Record<ModelSlot, ModelSource> = {
  sofa: { kind: "procedural" },
  arch: { kind: "procedural" },
  candles: { kind: "procedural" },
  lanterns: { kind: "procedural" },
  planters: { kind: "procedural" },
  pedestals: { kind: "procedural" },
  rose: { kind: "procedural" },
  peony: { kind: "procedural" },
  hydrangea: { kind: "procedural" },
  babyBreath: { kind: "procedural" },
};

/** Premium assets still needed for production quality (shown in reports, never fetched). */
export const MISSING_PREMIUM_ASSETS = [
  "طقم مسرح ملكي/كلاسيكي بزخارف منحوتة",
  "قوس منحوت بتفاصيل",
  "نماذج ورد واقعية: جوري، فاونيا، هيدرانجيا، زهرة النفس",
  "كنب كوشة فاخر (مخمل بأزرار ووسائد منفصلة)",
  "ستائر منسدلة مخبوزة بعدة أطوال",
];
