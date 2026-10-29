// A stored DesignV2 as the studio saves it (JSON copy; no app imports so tests stay node-only).
export const DESIGN = {
  version: 2, id: "design-test1", baseKosha: "K-H20", presetId: "K-H20", units: "cm",
  stage: { type: "royal", width: 800, depth: 400, height: 50, floor: "marble" },
  backdrop: { kind: "curtains", color: "white", material: "satin", height: 340 },
  arches: [{ id: "arch-1", style: "round", color: "gold", anchor: "center", width: 340, height: 300 }],
  sofa: { shape: "royal", color: "beige", material: "velvet", anchor: "center", width: 210 },
  props: [{ id: "prop-1", kind: "candles", anchor: "front-right" }, { id: "prop-2", kind: "candles", anchor: "front-left" }],
  flowers: { symmetry: "symmetric", groups: [
    { id: "g1", type: "mixed", colors: ["white", "blush"], density: "mid", anchor: "back-left", scale: 1 },
    { id: "g2", type: "hydrangea", colors: ["blue"], density: "mid", anchor: "arch", scale: 1 },
  ] },
  lighting: { mode: "accent" },
  notes: "",
} as const;

export const VENDOR = "11111111-1111-4111-8111-111111111111";
export const OTHER_VENDOR = "22222222-2222-4222-8222-222222222222";

export function item(p: Partial<Record<string, unknown>> & { kind: string; variant: string; unit_price: number }) {
  return {
    id: `it-${p.kind}-${p.variant}-${Math.random().toString(36).slice(2, 6)}`, vendor_id: VENDOR, material: null, colors: [],
    min_width_cm: null, max_width_cm: null, max_depth_cm: null, max_height_cm: null, quantity: 10, unit: "piece", includes: {}, active: true, ...p,
  } as never;
}
