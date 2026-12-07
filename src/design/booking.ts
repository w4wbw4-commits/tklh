// Phase 7: display data for «ثبّت طلبك» and «لوحة زواجك» (texts and labels only).
// No price lives here: totals come from the order and the deposit from the existing project rule.
import type { Pair } from "@/design/store";

/** The confirmation window, set by the owner. While it is empty no time promise is shown anywhere. */
export const confirmWindow: Pair | null = ["خلال 24 ساعة", "within 24 hours"];
export const CITY: Pair = ["الرياض", "Riyadh"];

export const BOOK_STEPS: Pair[] = [["راجع طلبك", "Review your order"], ["بياناتك", "Your details"], ["وصل طلبك", "Request received"]];
export const CONTACT_TIMES = [
  ["am", ["الصبح", "Morning"]], ["pm", ["العصر", "Afternoon"]], ["eve", ["بعد المغرب", "After sunset"]], ["any", ["أي وقت", "Any time"]],
] as const satisfies readonly (readonly [string, Pair])[];
export type ContactTime = (typeof CONTACT_TIMES)[number][0];

/** The five stages of a request; the same list feeds step 3 and the dashboard bar. */
export const STAGES: { short: Pair; long: Pair }[] = [
  { short: ["استلمنا طلبك", "Request received"], long: ["استلمنا طلبك", "We received your request"] },
  { short: ["تأكيد التوفر", "Availability"], long: ["نأكد التوفر مع القاعة والمزودين", "We confirm availability with the venue and the providers"] },
  { short: ["العربون", "Deposit"], long: ["تدفع العربون ونثبّت حجزك", "You pay the deposit and we fix your booking"] },
  { short: ["التجهيز", "Preparation"], long: ["منسقك يبدأ التجهيز معك", "Your coordinator starts preparing with you"] },
  { short: ["يوم زواجك", "Your wedding day"], long: ["يوم زواجك", "Your wedding day"] },
];

export type FieldError = "date" | "pastDate" | "guests" | "name" | "phone" | "locEmpty" | "locLink" | "locDenied" | "consent";
export const ERRORS: Record<FieldError, Pair> = {
  date: ["اختر تاريخ زواجك", "Choose your wedding date"],
  pastDate: ["اختر تاريخ من اليوم وطالع", "Choose a date from today onwards"],
  guests: ["اكتب عدد الضيوف ولو تقريبي", "Enter the number of guests, even roughly"],
  name: ["اكتب اسمك", "Enter your name"],
  phone: ["اكتب رقم جوال يبدأ بـ 05 ومن 10 أرقام", "Enter a mobile number that starts with 05 and has 10 digits"],
  locEmpty: ["حط رابط موقع المناسبة", "Add the link to the event location"],
  locLink: ["الصق رابط الموقع كامل (يبدأ بـ https)", "Paste the full location link (it starts with https)"],
  locDenied: ["ما قدرنا نحدد موقعك، الصق رابط الموقع", "We could not find your location. Paste the location link"],
  consent: ["نحتاج موافقتك عشان نتواصل معك", "We need your consent to contact you"],
};
export const SAVE_ERRORS: Record<"save" | "rate", Pair> = {
  save: ["ما انحفظ طلبك. بياناتك مثل ما هي، جرّب مرة ثانية.", "Your request was not saved. Everything you typed is still here, so try again."],
  rate: ["وصلتنا طلبات كثيرة من هذا الرقم. جرّب بعد شوي.", "We received several requests from this number. Try again a little later."],
};
