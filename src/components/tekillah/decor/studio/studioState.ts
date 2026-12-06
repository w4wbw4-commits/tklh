import { defaultStudio } from "@/lib/decorStudio";
import { fromV1, rebase, resolveDesign, toV1, parseDesign, type DesignV2 } from "@/lib/decor";
import type { PackageState, Selections } from "@/lib/tklhPackages";

const DRAFT_KEY = "tklh_studio_draft_v2";

/** Open the saved design (V2 when it still matches V1), rebased to the currently selected kosha. */
export function initialDesign(sel: Selections): DesignV2 {
  const kosha = sel.kosha ?? sel.studio?.base ?? "K-H20";
  if (sel.studio) {
    const d = resolveDesign(sel.studio, sel.studioV2);
    return d.baseKosha === kosha ? d : rebase(d, kosha);
  }
  return fromV1(defaultStudio(kosha));
}

/** Commit a saved design into the shared package (V1 view stays the compatibility source). */
export function saveDesign(p: PackageState, design: DesignV2): PackageState {
  return {
    ...p,
    services: p.services.includes("decor") ? p.services : [...p.services, "decor"],
    selections: { ...p.selections, lookCustom: p.selections.look ? true : p.selections.lookCustom, kosha: design.baseKosha, studio: toV1(design), studioV2: structuredClone(design), decorMode: "studio" },
    modified: true,
  };
}

export function writeDraft(d: DesignV2) { try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch { /* private mode */ } }
export function readDraft(): DesignV2 | null { try { const raw = sessionStorage.getItem(DRAFT_KEY); return raw ? parseDesign(JSON.parse(raw)) : null; } catch { return null; } }
export function clearDraft() { try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* private mode */ } }

/** Only same-site relative paths may be used as a return target. */
export function safeReturn(from: string | null): string {
  return from && from.startsWith("/") && !from.startsWith("//") && !from.startsWith("/\\") ? from : "/planner";
}
