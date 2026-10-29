/**
 * One model slot per object kind. Today every slot is procedural; a premium
 * GLB can later be registered here (url + fit) without touching the design
 * engine — the slot still receives the same footprint (cm) from layoutScene.
 */
export type ModelSlot = "sofa" | "arch" | "candles" | "lanterns" | "planters" | "pedestals" | "rose" | "peony" | "hydrangea" | "babyBreath";

export type ModelSource =
  | { kind: "procedural" }
  /** url of a validated, self-hosted CC0 or licensed GLB; fitted to the footprint box. */
  | { kind: "glb"; url: string; license: string; credit: string; yUp?: boolean };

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
  "خامات مخمل وذهب عالية الدقة",
  "كنب كوشة فاخر (مخمل بأزرار)",
];
