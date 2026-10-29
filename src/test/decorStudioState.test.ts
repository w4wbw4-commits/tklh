import { describe, expect, it } from "vitest";
import { defaultStudio } from "@/lib/decorStudio";
import { createPackage, whatsappUrl } from "@/lib/tklhPackages";
import { fromV1, toV1 } from "@/lib/decor";
import { initialDesign, saveDesign, safeReturn } from "@/components/tekillah/decor/studio/studioState";

describe("studio state in the shared package", () => {
  it("opens an old V1-only saved design unchanged", () => {
    const state = createPackage("tklh");
    const v1 = { ...defaultStudio("K-H20"), sofa: "olive" as const, sofaPos: "left" as const };
    state.selections.kosha = "K-H20"; state.selections.studio = v1;
    expect(toV1(initialDesign(state.selections))).toEqual(v1);
  });
  it("saving keeps the V1 summary and WhatsApp text, and stores the full design alongside", () => {
    const state = createPackage("tklh");
    const before = defaultStudio(state.selections.kosha ?? "K-H20");
    const d = fromV1(before);
    const next = saveDesign(state, { ...d, stage: { ...d.stage, type: "modern" } });
    expect(next.selections.studio).toEqual(before);
    expect(next.selections.studioV2?.stage.type).toBe("modern");
    expect(next.services).toContain("decor");
    expect(decodeURIComponent(whatsappUrl("tklh", next))).toContain("تصوري:");
  });
  it("follows the currently selected kosha when the saved design was made on another base", () => {
    const state = createPackage("tklh");
    const v1 = defaultStudio("K-H20");
    state.selections.studio = v1; state.selections.studioV2 = fromV1(v1); state.selections.kosha = "K-H1";
    expect(initialDesign(state.selections).baseKosha).toBe("K-H1");
  });
  it("only returns to same-site paths after the full-screen studio", () => {
    expect(safeReturn("/package/tklh?service=decor")).toBe("/package/tklh?service=decor");
    expect(safeReturn("https://evil.example")).toBe("/planner");
    expect(safeReturn("//evil.example")).toBe("/planner");
    expect(safeReturn("/\\evil.example")).toBe("/planner");
    expect(safeReturn(null)).toBe("/planner");
  });
});
