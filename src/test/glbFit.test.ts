import { describe, it, expect } from "vitest";
import { fitModel } from "@/components/tekillah/decor/studio/three/glbFit";

describe("GLB fitting into the layout footprint", () => {
  it("authored in cm, fits a 220×90×110 cm sofa footprint keeping proportions", () => {
    const f = fitModel({ min: [-100, 0, -40], max: [100, 100, 40] }, { w: 2.2, d: 0.9, h: 1.1 }, "footprint", "cm");
    // 2 m wide model scaled by min(2.2/2, 0.9/0.8, 1.1/1) = 1.1
    expect(f.scale[0]).toBeCloseTo(0.011);
    expect(f.scale[0]).toBe(f.scale[1]);
  });
  it("moves the pivot to the base centre", () => {
    const f = fitModel({ min: [1, 2, 3], max: [3, 4, 5] }, { w: 2, d: 2, h: 2 }, "none", "m");
    expect(f.offset).toEqual([-2, -2, -4]);
  });
  it("rejects an empty bounding box so the procedural fallback is used", () => {
    expect(() => fitModel({ min: [0, 0, 0], max: [0, 1, 1] }, { w: 1, d: 1, h: 1 }, "footprint", "m")).toThrow();
  });
});
