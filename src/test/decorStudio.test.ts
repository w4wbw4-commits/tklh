import { describe, expect, it } from "vitest";
import { defaultStudio, studioText, visSVG } from "@/lib/decorStudio";
import { createPackage, grand, whatsappUrl } from "@/lib/tklhPackages";

describe("Decor studio", () => {
  it("initializes the current base with the specified defaults", () => {
    expect(defaultStudio("K-H20")).toMatchObject({ base: "K-H20", sofa: "beige", back: "white", spread: "both", density: "mid", sofaPos: "center", light: "warm" });
    expect(defaultStudio("K-H20").flowers.length).toBeGreaterThan(0);
  });
  it("renders a deterministic illustration that responds to choices", () => {
    const studio = defaultStudio("K-H20");
    expect(visSVG(studio)).toBe(visSVG(studio));
    for (const patch of [{ flowers: ["red"] as const }, { density: "full" as const }, { light: "dim" as const }, { sofaPos: "right" as const }]) {
      expect(visSVG({ ...studio, ...patch, flowers: "flowers" in patch ? [...patch.flowers] : studio.flowers })).not.toBe(visSVG(studio));
    }
  });
  it("keeps colors and arrangements included and sends the vision to the coordinator", () => {
    const state = createPackage("basic");
    const total = grand(state);
    state.selections.studio = defaultStudio(state.selections.kosha ?? "K-H20");
    expect(grand(state)).toBe(total);
    expect(studioText(state.selections.studio)).toContain("كنب بيج");
    expect(decodeURIComponent(whatsappUrl("basic", state))).toContain("تصوري:");
  });
});