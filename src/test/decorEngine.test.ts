import { describe, expect, it } from "vitest";
import { defaultStudio, type Studio } from "@/lib/decorStudio";
import { CATALOG } from "@/data/tklhCatalog";
import {
  fromV1, toV1, parseDesign, resolveDesign, rebase, presetFor, layoutScene, validateDesign, hasErrors,
  historyReducer, initHistory, HISTORY_LIMIT, priceSplit, designSpec, specText, COORDINATOR_NOTE, archPoint, type DesignV2,
} from "@/lib/decor";

const koshas = CATALOG.decor.filter(k => k.kind === "kosha");

describe("V1 compatibility", () => {
  it("round-trips every saved V1 studio shape without loss", () => {
    const spreads: Studio["spread"][] = ["both", "right", "left", "full"];
    const lights: Studio["light"][] = ["warm", "white", "dim"];
    for (const k of koshas) for (const spread of spreads) for (const light of lights) {
      const v1: Studio = { ...defaultStudio(k.id), spread, light, sofaPos: "left", density: "full", notes: "اسمنا على اللوحة" };
      expect(toV1(fromV1(v1))).toEqual(v1);
    }
  });
  it("opens a saved V2 only while it still agrees with the saved V1", () => {
    const v1 = defaultStudio("K-H20");
    const v2 = { ...fromV1(v1), stage: { ...fromV1(v1).stage, type: "royal" as const } };
    expect(resolveDesign(v1, v2).stage.type).toBe("royal");
    expect(resolveDesign({ ...v1, sofa: "olive" }, v2).sofa.color).toBe("olive");
    expect(resolveDesign(v1, { junk: true }).baseKosha).toBe("K-H20");
  });
  it("sanitises untrusted JSON: clamps sizes, drops bad enums, caps lists", () => {
    const bad = { ...presetFor("K-H20"), stage: { type: "castle", width: 99999, depth: -4, height: 40, floor: "wood" }, props: Array.from({ length: 20 }, () => ({ kind: "candles", anchor: "front-left" })), notes: "x".repeat(5000) };
    const d = parseDesign(JSON.parse(JSON.stringify(bad)))!;
    expect(d.stage.width).toBe(1200);
    expect(d.stage.depth).toBe(200);
    expect(d.stage.type).toBe(presetFor("K-H20").stage.type);
    expect(d.props).toHaveLength(4);
    expect(d.notes).toHaveLength(2000);
    expect(parseDesign({ version: 1 })).toBeNull();
  });
});

describe("history", () => {
  it("undoes and redoes, and keeps exactly 50 steps", () => {
    let h = initHistory(presetFor("K-H20"));
    for (let i = 0; i < 60; i++) h = historyReducer(h, { type: "apply", update: d => ({ ...d, stage: { ...d.stage, width: 500 + i * 10 } }) });
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    expect(h.present.stage.width).toBe(1090);
    h = historyReducer(h, { type: "undo" });
    expect(h.present.stage.width).toBe(1080);
    h = historyReducer(h, { type: "redo" });
    expect(h.present.stage.width).toBe(1090);
    for (let i = 0; i < 60; i++) h = historyReducer(h, { type: "undo" });
    expect(h.present.stage.width).toBe(590);
  });
  it("collapses typing into one undo step", () => {
    let h = initHistory(presetFor("K-H20"));
    for (const t of ["a", "ab", "abc"]) h = historyReducer(h, { type: "apply", update: d => ({ ...d, notes: t }), coalesce: "notes" });
    expect(h.past).toHaveLength(1);
    expect(historyReducer(h, { type: "undo" }).present.notes).toBe("");
  });
});

describe("layout + validation", () => {
  it("lays out deterministically so 2D and 3D draw the same blooms", () => {
    const d = presetFor("K-H20", "design-fixed");
    expect(layoutScene(d)).toEqual(layoutScene(structuredClone(d)));
  });
  it("mirrors symmetric groups and keeps flower types distinct", () => {
    const d: DesignV2 = { ...presetFor("K-H20", "x"), flowers: { symmetry: "symmetric", groups: [{ id: "g", type: "rose", colors: ["red"], density: "mid", anchor: "back-left", scale: 1 }] } };
    const L = layoutScene(d);
    expect(L.flowers.map(f => f.id)).toEqual(["g", "g~m"]);
    expect(L.flowers[0].x).toBeCloseTo(-L.flowers[1].x);
    expect(new Set(L.flowers.flatMap(f => f.blooms.map(b => b.type)))).toEqual(new Set(["rose"]));
    const asym = layoutScene({ ...d, flowers: { ...d.flowers, symmetry: "asymmetric" } });
    expect(asym.flowers).toHaveLength(1);
  });
  it("flags a sofa wider than its stage slot as off-stage and overlaps as warnings", () => {
    const d = presetFor("K-H20", "x");
    expect(hasErrors(validateDesign(d))).toBe(false);
    const off = { ...d, stage: { ...d.stage, width: 400 }, sofa: { ...d.sofa, anchor: "right" as const, width: 280 } };
    expect(validateDesign(off).some(i => i.code === "offstage" && i.objectId === "sofa")).toBe(true);
    const clash = { ...d, props: [{ id: "p1", kind: "planters" as const, anchor: "mid-right" as const }], sofa: { ...d.sofa, anchor: "right" as const, width: 280 }, stage: { ...d.stage, width: 560 } };
    expect(validateDesign(clash).some(i => i.level === "warning" && i.code === "overlap")).toBe(true);
  });
  it("requires an arch before flowers can sit on it", () => {
    const d = { ...presetFor("K-H20", "x"), arches: [], flowers: { symmetry: "symmetric" as const, groups: [{ id: "g", type: "peony" as const, colors: ["white" as const], density: "mid" as const, anchor: "arch" as const, scale: 1 }] } };
    expect(validateDesign(d).some(i => i.code === "noarch")).toBe(true);
  });
  it("arch outline starts and ends at the feet", () => {
    for (const style of ["round", "pointed"] as const) {
      const a = { style, width: 300, height: 320 };
      expect(archPoint(a, 0)).toEqual({ x: -150, y: 0 });
      expect(archPoint(a, 1).x).toBeCloseTo(150);
      expect(archPoint(a, 1).y).toBeCloseTo(0);
    }
  });
});

describe("price split", () => {
  it("an untouched base has no pending items and shows the catalog base price", () => {
    for (const k of koshas) {
      const s = priceSplit(fromV1(defaultStudio(k.id)));
      expect(s.knownBasePrice).toBe(k.price);
      expect(s.pending).toEqual([]);
    }
  });
  it("colours and arrangement stay included; structural changes become coordinator-priced", () => {
    const d = presetFor("K-H20", "x");
    const recolored = { ...d, sofa: { ...d.sofa, color: "olive" as const, anchor: "left" as const }, backdrop: { ...d.backdrop, color: "black" as const }, flowers: { ...d.flowers, symmetry: "asymmetric" as const } };
    expect(priceSplit(recolored).pending).toEqual([]);
    const custom = { ...d, stage: { ...d.stage, type: d.stage.type === "royal" ? "modern" as const : "royal" as const }, sofa: { ...d.sofa, material: "leather" as const }, lighting: { mode: "accent" as const }, flowers: { ...d.flowers, groups: [{ ...d.flowers.groups[0], type: "hydrangea" as const, density: "full" as const }] } };
    const keys = priceSplit(custom).pending.map(p => p.key);
    expect(keys).toEqual(expect.arrayContaining(["stage.type", "sofa.material", "lighting.accent", "flowers.flowers-1.type", "flowers.flowers-1.full"]));
    expect(priceSplit(custom).knownBasePrice).toBe(priceSplit(d).knownBasePrice);
  });
  it("exports a spec that carries the coordinator note for every unpriced option", () => {
    const d = { ...presetFor("K-H20", "x"), lighting: { mode: "accent" as const } };
    const spec = designSpec(d);
    expect(spec.designId).toBe("x");
    expect(spec.pricing.pendingCoordinatorPricing).toContain("إضاءة مسرح مركّزة");
    expect(specText(d)).toContain(COORDINATOR_NOTE);
    expect(JSON.parse(JSON.stringify(spec))).toEqual(spec);
  });
  it("rebasing keeps the customer's colours but takes the new base structure", () => {
    const d = { ...presetFor("K-H20", "x"), sofa: { ...presetFor("K-H20").sofa, color: "olive" as const } };
    const other = koshas.find(k => k.id !== "K-H20")!;
    const r = rebase(d, other.id);
    expect(r.baseKosha).toBe(other.id);
    expect(r.sofa.color).toBe("olive");
    expect(r.stage).toEqual(presetFor(other.id).stage);
    expect(r.id).toBe("x");
  });
});
