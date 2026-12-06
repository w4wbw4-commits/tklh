// Pure survey rules: branching, required answers and the stored payload. No browser or network access here.
import { OTHER, OTHER_LABEL, Q, Q38_TITLES, STEPS, TOTAL_STEPS, CITIES, CITY_FALLBACK, type StepDef, type Tx } from "@/design/survey";

/** Draft answers keyed by question number ("7"), with «غير ذلك» text under "7o". */
export type Answers = Record<string, string | string[] | undefined>;
export type SurveyPath = "m" | "u";

export const toEnDigits = (s: string) =>
  String(s).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

export const surveyPath = (a: Answers): SurveyPath | "" => (a["4"] === "نعم" ? "m" : a["4"] === "لا" ? "u" : "");

/** The 7 steps for the current answer of question 4 (the «لا» steps until it is answered). */
export const visibleSteps = (a: Answers): StepDef[] => {
  const p = surveyPath(a) || "u";
  return STEPS.filter(s => s.s === "me" || s.s === "f" || s.s === p);
};
export const stepQuestions = (step: StepDef, a: Answers): number[] => (surveyPath(a) === "u" && step.qU ? step.qU : step.q);

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
export const isAnswered = (n: number, a: Answers): boolean => {
  const v = a[String(n)];
  const other = text(a[`${n}o`]) !== "";
  if (Q[n].k === "multi") return Array.isArray(v) && v.length > 0 && (!v.includes(OTHER) || other);
  if (Array.isArray(v) || text(v) === "") return false;
  return v === OTHER ? other : true;
};
export const isShown = (n: number, a: Answers): boolean => !Q[n].after || isAnswered(Q[n].after!, a);
/** Required questions of a step that still need an answer, in order. */
export const missingRequired = (step: StepDef, a: Answers): number[] =>
  stepQuestions(step, a).filter(n => isShown(n, a) && Q[n].req && !isAnswered(n, a));

export const questionTitle = (n: number, a: Answers): Tx => {
  if (n === 38) { const hit = Q38_TITLES.find(x => x.when.includes(String(a["37"] ?? ""))); if (hit) return hit.t; }
  return Q[n].t;
};

/** The chosen city's name for the region questions, in both languages. */
export const cityName = (cityQ: number, a: Answers): Tx => {
  const v = a[String(cityQ)];
  if (v === OTHER) { const o = text(a[`${cityQ}o`]); return o ? [o, o] : CITY_FALLBACK; }
  const hit = CITIES.find(c => c[0] === v);
  return hit ?? CITY_FALLBACK;
};

export const firstName = (a: Answers): string => text(a["1"]).split(/\s+/)[0] || "";

export const minutesLeft = (stepIndex: number): number => Math.max(1, Math.round((TOTAL_STEPS - stepIndex) * 0.6));

/** Whole days until launch (0 on launch day, -1 once launched). */
export const daysToLaunch = (launchAt: string, now: number): number => {
  const s = Math.floor((new Date(launchAt).getTime() - now) / 1000);
  return s <= 0 ? -1 : Math.floor(s / 86400);
};

const clip = (s: string, max: number) => toEnDigits(s).trim().slice(0, max);

/**
 * What is stored: keys q1..q43 for the questions of the person's path only, «غير ذلك» text under qNo.
 * The name (question 1) travels separately and is never part of the answers.
 */
export const buildPayload = (a: Answers): { path: SurveyPath; answers: Record<string, string | string[]>; name: string | null } | null => {
  const path = surveyPath(a);
  if (!path) return null;
  const out: Record<string, string | string[]> = {};
  for (const step of visibleSteps(a)) for (const n of stepQuestions(step, a)) {
    if (n === 1 || !isShown(n, a) || !isAnswered(n, a)) continue;
    const q = Q[n], v = a[String(n)];
    if (Array.isArray(v)) out[`q${n}`] = v.map(x => (x === OTHER ? OTHER_LABEL[0] : x));
    else if (v === OTHER) out[`q${n}`] = OTHER_LABEL[0];
    else out[`q${n}`] = q.k === "para" ? clip(String(v), 500) : q.k === "text" ? clip(String(v), 60) : String(v);
    const usedOther = Array.isArray(v) ? v.includes(OTHER) : v === OTHER;
    if (q.oth && usedOther) out[`q${n}o`] = clip(String(a[`${n}o`] ?? ""), 80);
  }
  const name = clip(String(a["1"] ?? ""), 60);
  return { path, answers: out, name: name || null };
};

/** Campaign parameters kept with the answers: utm_* and ref only, never personal data. */
export const readUtm = (search: string): Record<string, string> => {
  const out: Record<string, string> = {};
  try { new URLSearchParams(search).forEach((v, k) => { if (/^utm_[a-z_]+$|^ref$/.test(k)) out[k] = v.slice(0, 80); }); } catch { /* ignore */ }
  return out;
};
