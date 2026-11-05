import { describe, expect, it } from "vitest";
import { buildDraft, draftContent, parseDraft, writeLocalDraft, readLocalDraft, MAX_DRAFT_BYTES, type WizardAnswers } from "../app-overlay/src/lib/drafts/wizardDraft";

const w: WizardAnswers = {
  step: 2, eventType: "wedding", customEventName: "", city: "Riyadh", date: "2030-03-20", endDate: "", flexibleDate: false,
  guests: 0, menGuests: 120, womenGuests: 150, splitGuests: true, selected: ["hall", "decor"], pinnedVendorId: "v1",
  pinnedSection: "women", visionPath: "team", vision: "ذهبي", blocks: { venue: "garden" },
  visionRefs: [{ kind: "link", url: "https://x.test/a.jpg", name: "a", tag: "mood" }, { kind: "file", url: "blob:abc", name: "b", tag: "mood" }],
};
const pkg = { tier: "premium", state: { selections: { studioV2: { v: 2, items: [{ id: "sofa", x: 1 }] } } }, manual: false };
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage; };

describe("wizard draft", () => {
  it("round-trips services, date, section, progress, package and studio", () => {
    const d = parseDraft(JSON.parse(JSON.stringify(buildDraft(w, pkg))))!;
    expect(d.wizard).toMatchObject({ step: 2, date: "2030-03-20", selected: ["hall", "decor"], pinnedSection: "women", menGuests: 120 });
    expect(d.package).toEqual(pkg);
  });
  it("drops device-local uploads that cannot be restored elsewhere", () => {
    expect(buildDraft(w, pkg).wizard.visionRefs.map((r) => r.url)).toEqual(["https://x.test/a.jpg"]);
  });
  it("rejects foreign payloads and clamps the package step without a date", () => {
    expect(parseDraft({ city: "x" })).toBeNull();
    expect(parseDraft({ kind: "wizard_v1", wizard: { step: 3 } })!.wizard.step).toBe(2);
    expect(parseDraft({ kind: "wizard_v1", wizard: { step: 9, date: "2030-01-01", pinnedSection: "x" } })!.wizard).toMatchObject({ step: 3, pinnedSection: "both" });
  });
  it("content comparison ignores the save time", () => {
    expect(draftContent(buildDraft(w, pkg, new Date(1)))).toBe(draftContent(buildDraft(w, pkg, new Date(2))));
  });
  it("guest draft persists locally and oversize drafts are refused", () => {
    const s = mem();
    expect(writeLocalDraft(buildDraft(w, pkg), s)).toBe(true);
    expect(readLocalDraft(s)!.wizard.city).toBe("Riyadh");
    expect(writeLocalDraft(buildDraft({ ...w, vision: "x".repeat(MAX_DRAFT_BYTES) }, pkg), s)).toBe(false);
    expect(readLocalDraft(s)!.wizard.vision).toBe("ذهبي");
  });
});
