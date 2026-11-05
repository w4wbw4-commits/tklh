// Phase 1 isolated: one draft shape for the real Planning Wizard autosave (pure TS, unit-tested).
// The draft carries the wizard answers + progress and the shared package (tier, selections, studio V1/V2).
// It is only ever written to the browser and to customer_drafts — never to bookings/requests.
import type { DraftPayload } from "./draftSync";

export const WIZARD_DRAFT_KEY = "tklh_wizard_draft_v1";
export const MAX_DRAFT_BYTES = 256 * 1024; // same limit as migration 008

export interface WizardAnswers {
  step: number; eventType: string; customEventName: string; city: string; date: string; endDate: string;
  flexibleDate: boolean; guests: number; menGuests: number; womenGuests: number; splitGuests: boolean;
  selected: string[]; pinnedVendorId: string; pinnedSection: "men" | "women" | "both";
  visionPath: string; vision: string; blocks: Record<string, string | null>;
  visionRefs: Array<{ kind: string; url: string; name: string; tag: string }>;
}
export interface PackageSnapshot { tier: string; state: unknown; manual?: boolean }
export interface WizardDraft { kind: "wizard_v1"; wizard: WizardAnswers; package: PackageSnapshot | null; savedAt: string }

export function buildDraft(wizard: WizardAnswers, pkg: PackageSnapshot | null, now = new Date()): WizardDraft {
  // Local uploads (blob:/data:) cannot be restored on another device — keep links only.
  const visionRefs = wizard.visionRefs.filter((r) => /^https?:\/\//.test(r.url));
  return { kind: "wizard_v1", wizard: { ...wizard, visionRefs }, package: pkg, savedAt: now.toISOString() };
}

const SECTIONS = ["men", "women", "both"] as const;
/** Validates an untrusted payload (local storage / server). Returns null when it is not a wizard draft. */
export function parseDraft(p: unknown): WizardDraft | null {
  const d = p as Partial<WizardDraft> | null;
  if (!d || d.kind !== "wizard_v1" || !d.wizard || typeof d.wizard !== "object") return null;
  const w = d.wizard as Partial<WizardAnswers>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const step = Math.min(num(w.step), 3);
  const date = str(w.date);
  return {
    kind: "wizard_v1",
    savedAt: str(d.savedAt),
    package: d.package && typeof d.package === "object" && typeof (d.package as PackageSnapshot).tier === "string" ? d.package as PackageSnapshot : null,
    wizard: {
      step: step === 3 && !date ? 2 : step, // the package screen needs a date
      eventType: str(w.eventType), customEventName: str(w.customEventName), city: str(w.city), date,
      endDate: str(w.endDate), flexibleDate: !!w.flexibleDate, guests: num(w.guests), menGuests: num(w.menGuests),
      womenGuests: num(w.womenGuests), splitGuests: !!w.splitGuests,
      selected: Array.isArray(w.selected) ? w.selected.filter((x) => typeof x === "string") : [],
      pinnedVendorId: str(w.pinnedVendorId),
      pinnedSection: SECTIONS.find((s) => s === w.pinnedSection) ?? "both",
      visionPath: str(w.visionPath) || "team", vision: str(w.vision),
      blocks: w.blocks && typeof w.blocks === "object" ? w.blocks as Record<string, string | null> : {},
      visionRefs: Array.isArray(w.visionRefs) ? w.visionRefs.filter((r) => r && /^https?:\/\//.test(str(r.url))) : [],
    },
  };
}

/** Content used to decide "changed?" — ignores savedAt so identical content never re-saves. */
export const draftContent = (d: WizardDraft) => JSON.stringify({ w: d.wizard, p: d.package });
export const draftSize = (d: WizardDraft) => new TextEncoder().encode(JSON.stringify(d)).length;

export function readLocalDraft(storage: Storage = localStorage): WizardDraft | null {
  try { return parseDraft(JSON.parse(storage.getItem(WIZARD_DRAFT_KEY) ?? "null")); } catch { return null; }
}
export function writeLocalDraft(d: WizardDraft, storage: Storage = localStorage) {
  if (draftSize(d) > MAX_DRAFT_BYTES) return false;
  try { storage.setItem(WIZARD_DRAFT_KEY, JSON.stringify(d)); return true; } catch { return false; }
}
export const asPayload = (d: WizardDraft) => d as unknown as DraftPayload;
