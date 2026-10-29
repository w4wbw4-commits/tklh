import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { MODEL_REGISTRY, type GlbSource } from "@/components/tekillah/decor/studio/three/modelRegistry";

const glbs = Object.entries(MODEL_REGISTRY).filter((e): e is [string, GlbSource] => e[1].kind === "glb");
const pointers = readdirSync("src/assets/models").filter(f => f.endsWith(".asset.json")).map(f => JSON.parse(readFileSync(`src/assets/models/${f}`, "utf8")) as { url: string; size: number });

describe("3D model registry", () => {
  it("registers real models for the reference hero pieces (classic sofa, candelabra, vase)", () => {
    expect(MODEL_REGISTRY["sofa-classic"].kind).toBe("glb");
    expect(MODEL_REGISTRY.candles.kind).toBe("glb");
    expect(MODEL_REGISTRY.vase.kind).toBe("glb");
  });
  it("only ships CC0 models with a source page and credit", () => {
    for (const [, s] of glbs) {
      expect(s.license).toMatch(/^CC0/);
      expect(s.source).toMatch(/^https:\/\/polyhaven\.com\/a\//);
      expect(s.credit.length).toBeGreaterThan(0);
    }
  });
  it("self-hosts every model (never a third-party CDN) and keeps each file inside its byte budget", () => {
    for (const [, s] of glbs) for (const url of [s.url, s.lowUrl].filter(Boolean) as string[]) {
      expect(url.startsWith("/__l5e/assets-v1/")).toBe(true);
      const p = pointers.find(x => x.url === url);
      expect(p, url).toBeDefined();
      expect(p!.size).toBeLessThanOrEqual(s.maxBytes);
    }
  });
});
