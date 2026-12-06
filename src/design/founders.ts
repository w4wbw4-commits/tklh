import type { Tx } from "./survey";

// Founding-member perks. A perk appears only while `show` is true.
// Perks 2 and 3 stay hidden until Omar confirms the wording and the discount licence. No percentage or amount here.
export interface FounderPerk { id: string; show: boolean; icon: string; title: Tx; body: Tx }

export const FOUNDER_PERKS: FounderPerk[] = [
  { id: "opening", show: true, icon: '<path d="M4 20l5-13 8 8z"/><path d="M14 4c.5 1.5 0 2.5-1 3M18 8c1-.6 2.2-.5 3 .3M17.5 3l.4 1.4M21 12.5l-1.4.4"/>', title: ["دعوة لحفل الافتتاح الرسمي", "An invitation to the official opening"], body: ["تكون معنا في ليلة إطلاق تِكله، وتشوف كل شي قبل الناس.", "Join us on TKLH's launch night and see everything before everyone else."] },
  { id: "first-wedding", show: false, icon: '<path d="M3.5 12V4.5H11l9.5 9.5-7.5 7.5z"/><circle cx="7.6" cy="8.6" r="1.5"/>', title: ["سعر خاص لأول زواج تحجزه", "A special price for the first wedding you book"], body: ["على أول حفل زواج تحجزه عن طريق المنصة.", "On the first wedding you book through the platform."] },
  { id: "discounts", show: false, icon: '<circle cx="12" cy="12" r="9"/><path d="M9 15l6-6"/><circle cx="9.3" cy="9.3" r=".9"/><circle cx="14.7" cy="14.7" r=".9"/>', title: ["خصومات حصرية على خدمات تِكله", "Exclusive discounts on TKLH services"], body: ["أسعار خاصة للأعضاء المؤسسين على الخدمات اللي تقدمها تِكله.", "Special prices for founding members on the services TKLH offers."] },
  { id: "more", show: true, icon: '<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18M12 9v11M12 9c-1.5-3.5-5-4-5-1.5S12 9 12 9zM12 9c1.5-3.5 5-4 5-1.5S12 9 12 9z"/>', title: ["ومزايا ثانية في الطريق", "And more perks on the way"], body: ["نكشفها للأعضاء المؤسسين قبل أي أحد.", "We reveal them to founding members before anyone else."] },
];
export const visiblePerks = () => FOUNDER_PERKS.filter(p => p.show);

/** Every founding-member text. `{n}` is the number of memberships from the settings. */
export const FOUNDER_TEXT = {
  join: ["سجّل وكن عضو مؤسس", "Sign up and be a founding member"],
  reserved: ["عضويتك محجوزة", "Your membership is reserved"],
  firstOnly: ["لأول {n} مسجّل فقط", "For the first {n} to sign up only"],
  seeBenefits: ["شوف المزايا", "See the perks"],
  seeMembership: ["شوف عضويتك المؤسِّسة", "See your founding membership"],
  seeMembershipShort: ["شوف عضويتك", "See your membership"],
  reservedTitle: ["عضويتك المؤسِّسة محجوزة", "Your founding membership is reserved"],
  reservedLead: ["مزاياك جاهزة لك يوم الإطلاق.", "Your perks are ready for you on launch day."],
  badge: ["عضو مؤسس", "Founding member"],
  badgeSeats: ["عضو مؤسس · {n} مقعد فقط", "Founding member · {n} seats only"],
  offerTitle: ["كن من أول {n} عضو مؤسس في تِكله", "Be one of TKLH's first {n} founding members"],
  offerLead: ["مكانك محجوز من أول يوم، ومزايا ما تتكرر بعد ما تكتمل المقاعد.", "Your place is reserved from day one, with perks that will not be repeated once the seats are full."],
  gift: ["متزوج؟ عضويتك المؤسِّسة تقدر تهديها لأخوك أو صديقتك أو أي أحد مقبل على الزواج.", "Married? You can gift your founding membership to your brother, your friend or anyone about to get married."],
  reserveCta: ["احجز عضويتك المؤسِّسة", "Reserve your founding membership"],
  haveAccount: ["عندي حساب", "I have an account"],
  limited: ["المقاعد محدودة، وتقفل مع أول {n} مسجّل.", "Seats are limited and close with the first {n} to sign up."],
  helper: ["مزايا العضو المؤسس حصرية لأول {n} مسجّل.", "Founding-member perks are only for the first {n} to sign up."],
  consentBefore: ["أوافق على ", "I agree to the "],
  consentLink: ["الشروط وسياسة الخصوصية", "terms and privacy policy"],
  consentAfter: ["، وإن تِكله تتواصل معي بخصوص عضويتي والإطلاق.", ", and to TKLH contacting me about my membership and the launch."],
  consentNeeded: ["نحتاج موافقتك عشان نسجّلك", "We need your consent to register you"],
  welcome: ["أهلًا بك", "Welcome"],
  seatBody: ["صرت من أول {n} عضو مؤسس في تِكله. هدفنا نسهّل ونسرّع تجهيز الزواج لكل شاب وبنت مقبلين عليه، وأنت من أول من يشاركنا هالرحلة.", "You are now one of TKLH's first {n} founding members. Our aim is to make preparing a wedding easier and faster for every young man and woman about to marry, and you are among the first to join us on this journey."],
  seatOf: ["رقم عضويتك من {n}", "Your membership number out of {n}"],
  continueSurvey: ["كمّل الاستبيان", "Continue the survey"],
  shareSurvey: ["شارك الاستبيان", "Share the survey"],
  shareGift: ["أهدِ أو شارك العضوية", "Gift or share the membership"],
  account: ["ادخل حسابك", "Go to your account"],
  shareText: ["جاوبت على استبيان تِكله عن الزواج وصرت عضو مؤسس مع أول {n} مسجّل. إذا أنت مقبل على الزواج لا تفوّتها: ", "I answered TKLH's wedding survey and became a founding member with the first {n} to sign up. If you are about to get married, do not miss it: "],
  // New lines, not in the reference (Omar can reword).
  waitlist: ["اكتملت المقاعد، وأنت في قائمة الانتظار.", "The seats are full, and you are on the waiting list."],
  ineligible: ["العضوية المؤسسة لحسابات العملاء.", "Founding membership is for customer accounts."],
  // Dashboard banner.
  bannerTitle: ["العضوية المؤسسة لأول {n} مسجّل", "Founding membership for the first {n} to sign up"],
  bannerCta: ["احجز عضويتك", "Reserve your membership"],
  // Shown only after the public counter threshold is reached (wording waits on Omar).
  left: ["باقي {left} مقعد من {n}", "{left} of {n} seats left"],
  failed: ["ما قدرنا نحجز عضويتك الحين. جرّب مرة ثانية.", "We could not reserve your membership right now. Please try again."],
  retry: ["جرّب مرة ثانية", "Try again"],
  loading: ["لحظة", "One moment"],
} satisfies Record<string, Tx>;
