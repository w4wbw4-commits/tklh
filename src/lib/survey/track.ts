// Survey and membership events. They are sent only after the visitor accepted tracking (tklh_consent_v1),
// and only to tools that are already loaded. No name, phone or free text is ever passed here.
type Params = Record<string, string | number | boolean | undefined>;
export type SurveyEvent = "survey_start" | "survey_step" | "survey_complete" | "seat_offer_view" | "register_view" | "sign_up" | "seat_reserved" | "survey_share" | "social_click";

const hasConsent = (): boolean => {
  try {
    const raw = localStorage.getItem("tklh_consent_v1");
    if (!raw) return false;
    if (raw === "granted" || raw === "all") return true;
    const v = JSON.parse(raw);
    return v === true || v?.analytics === true || v?.marketing === true || v?.all === true;
  } catch { return false; }
};
const PIXEL: Partial<Record<SurveyEvent, { meta: string; snap: string; tiktok: string }>> = {
  sign_up: { meta: "CompleteRegistration", snap: "SIGN_UP", tiktok: "CompleteRegistration" },
  seat_reserved: { meta: "Lead", snap: "CUSTOM_EVENT_1", tiktok: "SubmitForm" },
};

export const trackSurvey = (event: SurveyEvent, params: Params = {}) => {
  if (typeof window === "undefined" || !hasConsent()) return;
  try {
    const w = window as unknown as { dataLayer?: unknown[]; fbq?: (...a: unknown[]) => void; snaptr?: (...a: unknown[]) => void; ttq?: { track: (...a: unknown[]) => void } };
    w.dataLayer?.push({ event, ...params });
    const p = PIXEL[event];
    if (p) { w.fbq?.("track", p.meta); w.snaptr?.("track", p.snap); w.ttq?.track(p.tiktok); }
  } catch { /* tracking never breaks the page */ }
};
