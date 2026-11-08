// Customer booking time rules (pure, no I/O). Hourly trades: photography, cars, dj, beauty — the same list the
// database uses (012/013). Times are wall-clock in Asia/Riyadh; a request never crosses midnight.
// These helpers only decide what the form allows; the database triggers stay the final judge.

export const RIYADH_TZ = "Asia/Riyadh";
export const HOURLY_CATEGORIES = ["photography", "cars", "dj", "beauty"] as const;
export const isHourlyCategory = (c?: string | null) => (HOURLY_CATEGORIES as readonly string[]).includes(c ?? "");

const HM = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const toMinutes = (hm: string): number | null => {
  const m = HM.exec((hm ?? "").slice(0, 5));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
export const fromMinutes = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

/** start + hours, or null when it would pass midnight (requests never span two days). */
export function addHours(start: string, hours: number): string | null {
  const s = toMinutes(start);
  if (s === null || !(hours > 0)) return null;
  const e = s + Math.round(hours * 60);
  return e >= 24 * 60 ? null : fromMinutes(e);
}

/** Today's date and time in Riyadh, independent of the device time zone. */
export function riyadhNow(now: Date = new Date()): { date: string; hm: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: RIYADH_TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now).map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hm: `${parts.hour}:${parts.minute}` };
}

export type IntervalError = "date_required" | "date_in_past" | "time_required" | "time_invalid" | "end_before_start" | "too_short" | "too_long" | "time_in_past";
export const MIN_MINUTES = 30;
export const MAX_MINUTES = 12 * 60;

/** Validates a requested interval. Day-based services pass with no times. */
export function validateRequest(input: { category: string; date: string; start?: string | null; end?: string | null; now?: Date }): IntervalError | null {
  const { date, category } = input;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) return "date_required";
  const today = riyadhNow(input.now);
  if (date < today.date) return "date_in_past";
  if (!isHourlyCategory(category)) return null;
  if (!input.start || !input.end) return "time_required";
  const s = toMinutes(input.start), e = toMinutes(input.end);
  if (s === null || e === null) return "time_invalid";
  if (e <= s) return "end_before_start";
  if (e - s < MIN_MINUTES) return "too_short";
  if (e - s > MAX_MINUTES) return "too_long";
  if (date === today.date && s <= (toMinutes(today.hm) ?? 0)) return "time_in_past";
  return null;
}

export const INTERVAL_MESSAGE: Record<IntervalError, [string, string]> = {
  date_required: ["اختر التاريخ", "Choose a date"],
  date_in_past: ["التاريخ المختار مضى", "The chosen date has passed"],
  time_required: ["هذه الخدمة بالساعة: اختر وقت البداية والنهاية", "This service is booked by the hour: choose a start and end time"],
  time_invalid: ["الوقت غير صحيح", "Invalid time"],
  end_before_start: ["وقت النهاية يجب أن يكون بعد البداية (في اليوم نفسه)", "End time must be after the start (same day)"],
  too_short: ["أقل مدة 30 دقيقة", "Minimum 30 minutes"],
  too_long: ["أطول مدة 12 ساعة", "Maximum 12 hours"],
  time_in_past: ["الوقت المختار مضى (بتوقيت الرياض)", "That time has passed (Riyadh time)"],
};

/** Saudi weekend is Friday and Saturday. */
export const isSaudiWeekend = (date: string) => [5, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());

/**
 * Preliminary price shown before sending. Package price when a package is chosen, otherwise the partner's
 * published weekday/weekend price for that date. Never a promise: the partner confirms the final amount.
 */
export function preliminaryPrice(p: { packagePrice?: number | null; weekday?: number | null; weekend?: number | null; starting?: number | null; date: string }): number | null {
  if (p.packagePrice && p.packagePrice > 0) return Number(p.packagePrice);
  const wk = Number(p.weekday ?? 0), we = Number(p.weekend ?? 0), st = Number(p.starting ?? 0);
  const v = isSaudiWeekend(p.date) ? (we || wk || st) : (wk || we || st);
  return v > 0 ? v : null;
}

export type RequestErrorKind = "conflict" | "suspended" | "price" | "time" | "auth" | "network" | "unknown";
/** Maps a database/network error to a customer message without leaking internals. */
export function mapRequestError(raw: string | null | undefined): { kind: RequestErrorKind; ar: string; en: string } {
  const m = (raw ?? "").toLowerCase();
  if (/failed to fetch|networkerror|network request failed|load failed|timeout/.test(m))
    return { kind: "network", ar: "تعذّر الاتصال. لم يُرسل الطلب — حاول مرة أخرى.", en: "Connection failed. The request was not sent — try again." };
  if (/booking_conflict|date_blocked|date_held_manually|time_held_manually|section_held|overlap/.test(m))
    return { kind: "conflict", ar: "هذا الموعد لم يعد متاحاً لدى المزوّد. اختر وقتاً أو تاريخاً آخر.", en: "This slot is no longer available. Choose another time or date." };
  if (/vendor_suspended|vendor_not_eligible/.test(m))
    return { kind: "suspended", ar: "المزوّد لا يستقبل طلبات حالياً.", en: "This provider is not accepting requests right now." };
  if (/سعر الحجز غير صحيح|price/.test(m))
    return { kind: "price", ar: "السعر غير صالح لهذه الخدمة.", en: "The price is not valid for this service." };
  if (/hourly_time|time_required|end_before_start|invalid_time/.test(m))
    return { kind: "time", ar: "حدّد وقتاً صالحاً لهذه الخدمة.", en: "Choose a valid time for this service." };
  if (/jwt|not_authorized|permission denied|row-level security/.test(m))
    return { kind: "auth", ar: "سجّل الدخول لإرسال الطلب.", en: "Sign in to send the request." };
  return { kind: "unknown", ar: "تعذّر إرسال الطلب. حاول مرة أخرى.", en: "The request could not be sent. Try again." };
}
