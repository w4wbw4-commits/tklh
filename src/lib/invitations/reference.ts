/**
 * Imported invitation designs: everything the TKLH pages need to hand an
 * invitation to the design page (public/invite-templates/<ref>.html) and to
 * read a guest's reply back. Pure functions — no DOM, no storage.
 */
import type { InvitationData, Rsvp } from "./store";
import { getTemplate } from "./templates";
import { textsForLanguage, type InviteLang } from "./templateLanguages";
import { ARABIC_FONT_FACES, REFERENCE_TEMPLATES, type ReferenceTemplateMeta } from "./referenceManifest";

export type FrameMode = "demo" | "edit" | "guest";

export const referenceOf = (templateId: string): ReferenceTemplateMeta | null => {
  const ref = getTemplate(templateId).ref;
  return ref ? REFERENCE_TEMPLATES[ref] ?? null : null;
};
export const isReferenceTemplate = (templateId: string) => referenceOf(templateId) !== null;

const SAMPLE_VENUE = "Example venue";
const SAMPLE_ADDRESS = "Example address";

export interface ReplacePair { from: string; to: string }

/** Names / venue typed in the form replace the design's sample words everywhere. */
export const replacePairs = (inv: InvitationData): ReplacePair[] => {
  const meta = referenceOf(inv.templateId);
  if (!meta) return [];
  const pairs: ReplacePair[] = [];
  const [s1, s2] = meta.sampleNames;
  if (inv.name1?.trim() && s1) pairs.push({ from: s1, to: inv.name1.trim() });
  if (inv.name2?.trim() && s2) pairs.push({ from: s2, to: inv.name2.trim() });
  if (inv.venue.trim()) pairs.push({ from: SAMPLE_VENUE, to: inv.venue.trim() });
  if (inv.city.trim() && inv.venue.trim()) pairs.push({ from: SAMPLE_ADDRESS, to: inv.city.trim() });
  return pairs.filter((p) => p.from !== p.to);
};

const addHours = (iso: string, h: number) => {
  const d = new Date(`${iso}Z`);
  d.setUTCHours(d.getUTCHours() + h);
  return d.toISOString().slice(0, 19);
};

export const displayNames = (inv: InvitationData) => {
  const meta = referenceOf(inv.templateId);
  if (!meta) return inv.names;
  const n = [inv.name1?.trim() || meta.sampleNames[0], meta.sampleNames[1] ? inv.name2?.trim() || meta.sampleNames[1] : ""].filter(Boolean);
  return n.join(" & ");
};

export interface FrameData {
  mode: FrameMode;
  slug: string;
  rsvp: boolean;
  texts: Record<string, string>;
  replace: ReplacePair[];
  event: { start?: string; end?: string; title?: string; place?: string; map?: string; music?: string | false };
  arabicFonts: { serif: { url: string; style: string; weight: string }[]; sans: { url: string; style: string; weight: string }[] };
  full?: boolean;
  fullMessage?: string;
  inviteUrl?: string;
}

const arabicFonts = () => ({
  serif: ARABIC_FONT_FACES.filter((f) => f.kind === "serif"),
  sans: ARABIC_FONT_FACES.filter((f) => f.kind === "sans"),
});

/** Gallery preview: the design exactly as it was made, nothing replaced. */
export const demoFrameData = (): FrameData => ({
  mode: "demo", slug: "demo", rsvp: true, texts: {}, replace: [], event: {}, arabicFonts: arabicFonts(),
});

/** Customer's own wording for one language (Arabic edits live in tplTexts). */
export const editsFor = (inv: InvitationData, lang: InviteLang) => (lang === "en" ? inv.tplTextsEn : inv.tplTexts) ?? {};
export const invitationLang = (inv: InvitationData): InviteLang => (inv.lang === "en" ? "en" : "ar");

/** Per-design field list remembered from the last time the page loaded, so a reload opens already translated. */
const fieldCache = new Map<string, { key: string; orig: string }[]>();
export const rememberFields = (templateId: string, fields: { key: string; orig: string }[]) => { if (fields.length) fieldCache.set(templateId, fields); };
export const languageTexts = (inv: InvitationData, lang: InviteLang) =>
  textsForLanguage(fieldCache.get(inv.templateId) ?? [], lang, editsFor(inv, lang));

export const frameData = (inv: InvitationData, mode: FrameMode, extra: Partial<FrameData> = {}, lang: InviteLang = invitationLang(inv)): FrameData => {
  const start = inv.date ? `${inv.date}T${inv.time || "20:00"}:00` : undefined;
  const place = [inv.venue.trim(), inv.city.trim()].filter(Boolean).join(", ");
  return {
    mode,
    slug: inv.slug || inv.id,
    rsvp: inv.rsvpEnabled,
    texts: languageTexts(inv, lang),
    replace: replacePairs(inv),
    event: {
      ...(start ? { start, end: addHours(start, 4) } : {}),
      title: displayNames(inv),
      ...(place ? { place, map: place } : {}),
      ...(inv.musicUrl.trim() ? { music: inv.musicUrl.trim() } : inv.musicOn === false ? { music: false as const } : {}),
    },
    arabicFonts: arabicFonts(),
    ...extra,
  };
};

const b64url = (obj: unknown) => {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export const frameSrc = (templateId: string, data: FrameData, guestName?: string) => {
  const meta = referenceOf(templateId);
  if (!meta) return "";
  const q = guestName ? `?g=${encodeURIComponent(guestName.slice(0, 60))}` : "";
  return `${meta.html}${q}#tk=${b64url(data)}`;
};

/** A reply posted by a design's own form → TKLH reply. */
export const rsvpFromTemplate = (response: Record<string, unknown>): {
  guestName: string; phone: string; status: Rsvp["status"]; seats: number; note: string; answers: Record<string, unknown>;
} => {
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()) : str(v) ? [str(v)] : []);
  const come = str(response.come).toLowerCase();
  const status: Rsvp["status"] = come === "yes" ? "confirmed" : come === "no" ? "declined" : "maybe";
  const seats = status === "confirmed" ? 1 + (str(response.plus) ? 1 : 0) + list(response.kid).length : 0;
  const answers: Record<string, unknown> = {};
  Object.entries(response).forEach(([k, v]) => {
    if (k === "at") return;
    if (typeof v === "string") answers[k] = v.slice(0, 500);
    else if (Array.isArray(v)) answers[k] = v.filter((x) => typeof x === "string").slice(0, 12).map((x: string) => x.slice(0, 200));
  });
  return { guestName: str(response.name).slice(0, 80), phone: str(response.phone).slice(0, 30), status, seats, note: str(response.msg).slice(0, 300), answers };
};
