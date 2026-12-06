// What the survey keeps on the device. The name (question 1) and the phone are never written to browser storage:
// the name lives in memory only, so it is gone after a reload.
import type { Answers, SurveyPath } from "./logic";

const DRAFT_KEY = "tklh_survey_draft_v3";
const SEAT_KEY = "tklh_seat_v3";

export interface SurveyDraft {
  /** Answers without question 1. */
  a: Answers;
  si: number;
  /** When the person started, for the duration. */
  t0?: number;
  /** Random id per device, to spot duplicates. */
  cid: string;
  utm: Record<string, string>;
  /** Set once the answers were sent; used to link the response to a membership. */
  done?: { id: string; path: SurveyPath };
}

const newId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const read = <T,>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is optional */ } };

export const loadDraft = (): SurveyDraft => {
  const d = read<Partial<SurveyDraft>>(DRAFT_KEY);
  const a = d && typeof d.a === "object" && d.a ? { ...d.a } : {};
  delete a["1"];
  return { a, si: Number.isInteger(d?.si) ? (d!.si as number) : 0, t0: d?.t0, cid: typeof d?.cid === "string" ? d.cid : newId(), utm: d?.utm && typeof d.utm === "object" ? d.utm : {}, done: d?.done };
};
export const saveDraft = (d: SurveyDraft) => { const a = { ...d.a }; delete a["1"]; write(DRAFT_KEY, { ...d, a }); };

let memoryName = "";
export const getSessionName = () => memoryName;
export const setSessionName = (n: string) => { memoryName = n.trim().slice(0, 60); };

/** The contact consent ticked on the sign-up screen, remembered until the membership is reserved. */
let contactConsent = false;
export const hasContactConsent = () => contactConsent;
export const setContactConsent = (v: boolean) => { contactConsent = v; };

export interface SeatCache { status: "reserved" | "waitlist"; no: number | null; at: string }
export const loadSeatCache = (): SeatCache | null => read<SeatCache>(SEAT_KEY);
export const saveSeatCache = (s: Omit<SeatCache, "at">) => write(SEAT_KEY, { ...s, at: new Date().toISOString() });
export const clearSeatCache = () => { try { localStorage.removeItem(SEAT_KEY); } catch { /* ignore */ } };
