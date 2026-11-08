// Booking e-mail templates (Arabic RTL + English). Pure: no I/O. Values are escaped; the queue payload
// never carries personal data, so only ids, dates, times and amounts can appear.
export type Locale = "ar" | "en";
export interface Rendered { subject: string; html: string; text: string }

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const ref = (id: unknown) => (typeof id === "string" ? id.slice(0, 8).toUpperCase() : "");
const money = (n: unknown) => (Number.isFinite(Number(n)) ? `${Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })} SAR` : "");

type Copy = { subject: string; lines: string[] };
const T: Record<string, (p: Record<string, unknown>) => Record<Locale, Copy>> = {
  booking_request: (p) => ({
    ar: { subject: `طلب حجز جديد #${ref(p.booking_id)}`, lines: [`وصلك طلب حجز ليوم ${esc(p.event_date)}.`, "افتح بوابة الشريك للموافقة أو الاعتذار."] },
    en: { subject: `New booking request #${ref(p.booking_id)}`, lines: [`You have a booking request for ${esc(p.event_date)}.`, "Open the partner portal to accept or decline."] },
  }),
  booking_confirmed: (p) => ({
    ar: { subject: `تأكيد الحجز #${ref(p.booking_id)}`, lines: [`أكّد المزوّد حجزك ليوم ${esc(p.event_date)}.`] },
    en: { subject: `Booking confirmed #${ref(p.booking_id)}`, lines: [`Your provider confirmed the booking for ${esc(p.event_date)}.`] },
  }),
  booking_rejected: (p) => ({
    ar: { subject: `اعتذار عن الحجز #${ref(p.booking_id)}`, lines: ["اعتذر المزوّد عن هذا الطلب. سيتواصل معك منسق تِكله لاقتراح بديل."] },
    en: { subject: `Booking declined #${ref(p.booking_id)}`, lines: ["The provider declined this request. A TKLH coordinator will suggest an alternative."] },
  }),
  booking_cancelled: (p) => ({
    ar: { subject: `إلغاء الحجز #${ref(p.booking_id)}`, lines: [`أُلغي الحجز ليوم ${esc(p.event_date)}.`] },
    en: { subject: `Booking cancelled #${ref(p.booking_id)}`, lines: [`The booking for ${esc(p.event_date)} was cancelled.`] },
  }),
  booking_reassigned: (p) => ({
    ar: { subject: `تحديث على حجزك #${ref(p.old_booking_id)}`, lines: [`نقلنا طلبك ليوم ${esc(p.event_date)} إلى مزوّد بديل (طلب جديد #${ref(p.new_booking_id)}) بانتظار موافقته.`] },
    en: { subject: `Update on your booking #${ref(p.old_booking_id)}`, lines: [`We moved your request for ${esc(p.event_date)} to another provider (new request #${ref(p.new_booking_id)}), awaiting their acceptance.`] },
  }),
  booking_reassigned_away: (p) => ({
    ar: { subject: `نُقل طلب #${ref(p.old_booking_id)}`, lines: [`نُقل طلب يوم ${esc(p.event_date)} إلى مزوّد آخر.`] },
    en: { subject: `Request #${ref(p.old_booking_id)} moved`, lines: [`The request for ${esc(p.event_date)} was moved to another provider.`] },
  }),
  payment_released: (p) => ({
    ar: { subject: "تحويل مستحقات", lines: [`أُفرج عن مبلغ ${esc(money(p.amount))} لحجز #${ref(p.booking_id)}.`] },
    en: { subject: "Payout released", lines: [`${esc(money(p.amount))} was released for booking #${ref(p.booking_id)}.`] },
  }),
  booking_pending: (p) => ({
    ar: { subject: `استلمنا طلبك #${ref(p.booking_id)}`, lines: [`طلبك ليوم ${esc(p.event_date)} بانتظار موافقة المزوّد.`] },
    en: { subject: `Request received #${ref(p.booking_id)}`, lines: [`Your request for ${esc(p.event_date)} is awaiting the provider's acceptance.`] },
  }),
  booking_completed: (p) => ({
    ar: { subject: `اكتمل الحجز #${ref(p.booking_id)}`, lines: ["شكراً لاختيارك تِكله. يسعدنا تقييمك للخدمة."] },
    en: { subject: `Booking completed #${ref(p.booking_id)}`, lines: ["Thank you for choosing TKLH. We would love your review."] },
  }),
  payment_received: (p) => ({
    ar: { subject: `استلام دفعة #${ref(p.booking_id)}`, lines: [`سُجّلت دفعة بمبلغ ${esc(money(p.amount))}.`] },
    en: { subject: `Payment received #${ref(p.booking_id)}`, lines: [`A payment of ${esc(money(p.amount))} was recorded.`] },
  }),
  refund_requested: (p) => ({
    ar: { subject: `طلب استرداد #${ref(p.booking_id)}`, lines: [`سُجّل طلب استرداد بمبلغ ${esc(money(p.amount))} وهو قيد المراجعة.`] },
    en: { subject: `Refund requested #${ref(p.booking_id)}`, lines: [`A refund of ${esc(money(p.amount))} was requested and is under review.`] },
  }),
  refund_approved: (p) => ({
    ar: { subject: `اعتماد الاسترداد #${ref(p.booking_id)}`, lines: [`اعتُمد استرداد ${esc(money(p.amount))} وسيُنفّذ قريباً.`] },
    en: { subject: `Refund approved #${ref(p.booking_id)}`, lines: [`A refund of ${esc(money(p.amount))} was approved and will be processed.`] },
  }),
  refund_failed: (p) => ({
    ar: { subject: `تعذّر الاسترداد #${ref(p.booking_id)}`, lines: ["تعذّر تنفيذ الاسترداد. سيتواصل معك فريق تِكله."] },
    en: { subject: `Refund failed #${ref(p.booking_id)}`, lines: ["The refund could not be processed. The TKLH team will contact you."] },
  }),
  refund_voided: (p) => ({
    ar: { subject: `إلغاء طلب الاسترداد #${ref(p.booking_id)}`, lines: ["أُلغي طلب الاسترداد. تواصل مع فريق تِكله لأي استفسار."] },
    en: { subject: `Refund request cancelled #${ref(p.booking_id)}`, lines: ["The refund request was cancelled. Contact the TKLH team with any questions."] },
  }),
  refund_completed: (p) => ({
    ar: { subject: `استرداد مبلغ #${ref(p.booking_id)}`, lines: [`سُجّل استرداد ${esc(money(p.amount))}. قد يستغرق ظهوره في حسابك عدة أيام حسب البنك.`] },
    en: { subject: `Refund #${ref(p.booking_id)}`, lines: [`A refund of ${esc(money(p.amount))} was recorded. Your bank may take a few days to show it.`] },
  }),
};

export const KNOWN_TEMPLATES = Object.keys(T);

export function render(template: string, locale: Locale, payload: Record<string, unknown>, name?: string | null): Rendered | null {
  const t = T[template];
  if (!t) return null;                                   // unknown template → caller fails the message (no guessing)
  const c = t(payload ?? {})[locale === "en" ? "en" : "ar"];
  const greet = locale === "en" ? `Hello${name ? ` ${esc(name)}` : ""},` : `مرحباً${name ? ` ${esc(name)}` : ""}،`;
  const footer = locale === "en" ? "TKLH — this message was sent automatically." : "تِكله — رسالة آلية.";
  const dir = locale === "en" ? "ltr" : "rtl";
  const html = `<!doctype html><html lang="${locale}" dir="${dir}"><body style="font-family:Tahoma,Arial,sans-serif;direction:${dir};text-align:${dir === "rtl" ? "right" : "left"}">`
    + `<p>${greet}</p>${c.lines.map((l) => `<p>${l}</p>`).join("")}<p style="color:#666;font-size:12px">${footer}</p></body></html>`;
  const strip = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  return { subject: strip(c.subject), html, text: strip([greet, ...c.lines, footer].join("\n")) };
}
