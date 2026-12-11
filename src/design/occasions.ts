// R7 «خطّط واحجز»: each occasion's own settings, copied from the owner's planner model (PROF, VZ_PH).
// Display data only: no price lives here. Budget bands are the customer's own expectation, not a Tklh price.
import type { Pair } from "@/design/store";
import type { EventTypeKey } from "@/components/tekillah/wizard/journeyData";

/** `max` is the band's ceiling in riyals; the open «أكثر من» band has none. */
export interface Band { key: string; label: Pair; max: number | null }
/** A quick guest choice under the counter: `value` is what the counter becomes, `from` the count the range starts after. */
export interface GuestRange { key: string; label: Pair; value: number; from: number; open?: boolean }
export interface DetailGroup { key: string; label: Pair; options: Pair[]; multi?: boolean }
export interface Profile {
  /** Men and women counted separately. */
  split: boolean;
  /** Slider end, step of the slider and buttons, and the counter limit (per section when split). */
  gmax: number; step: number; cap: number;
  /** Limit when a split occasion is entered as one total. */
  capAll?: number;
  glabel: Pair; unit: Pair; gnote?: Pair;
  /** Quick ranges under each counter, as in the model (PROF.gr). */
  ranges: GuestRange[];
  /** The summary drawing: round tables or rows; split occasions draw the men's and women's halls. */
  seat?: "tables" | "theatre"; hall: "stage" | "kosha"; htag?: Pair;
  bands: Band[]; bph: Pair;
  exT?: Pair; ex?: DetailGroup[]; exNote?: Pair;
  /** Services marked «الأهم» at step 2 (the model's PROF.key). */
  key?: string[];
  /** Example shown inside «احكِ لنا». */
  ph: Pair;
}

const GUESTS: Pair = ["الضيوف", "Guests"], GUEST: Pair = ["ضيف", "guests"];
const k = (n: number) => (n >= 1000 ? n / 1000 : n);
/** Bands from their ceilings, worded like the model: «أقل من 3 آلاف · 3 – 5 آلاف · … · أكثر من 20 ألف». */
const bands = (id: string, tops: number[], first: "under" | "from", fromLow = 0): Band[] => {
  const word = (n: number) => (k(n) >= 3 && k(n) <= 10 ? "آلاف" : "ألف");
  const out: Band[] = tops.map((top, i) => {
    const low = i ? tops[i - 1] : fromLow;
    const label: Pair = i === 0 && first === "under" ? [`أقل من ${k(top)} ${word(top)}`, `Under ${k(top)}k`] : [`${k(low)} – ${k(top)} ${word(top)}`, `${k(low)}k – ${k(top)}k`];
    return { key: `${id}_${i === 0 && first === "under" ? "under" : k(low)}_${k(top)}`, label, max: top };
  });
  return out;
};
const over = (id: string, n: number): Band => ({ key: `${id}_over_${k(n)}`, label: [`أكثر من ${k(n)} ${k(n) >= 3 && k(n) <= 10 ? "آلاف" : "ألف"}`, `More than ${k(n)}k`], max: null });

/** Guest ranges from their tops, worded like the model: «حتى 50 · 50 – 100 · … · أكثر من 500»; `more` is the count the open range sets. */
const ranges = (tops: number[], more?: number): GuestRange[] => {
  const out: GuestRange[] = tops.map((top, i) => { const low = i ? tops[i - 1] : 0;
    return { key: `g${i}`, label: i ? [`${low} – ${top}`, `${low} – ${top}`] : [`حتى ${top}`, `Up to ${top}`], value: top, from: low }; });
  if (more) { const last = tops[tops.length - 1]; out.push({ key: "gm", label: [`أكثر من ${last}`, `More than ${last}`], value: more, from: last, open: true }); }
  return out;
};

const WHERE4: Pair[] = [["البيت", "Home"], ["استراحة", "Rest house"], ["قاعة", "Hall"], ["فندق", "Hotel"]];

const malka: Profile = {
  split: true, gmax: 250, step: 10, cap: 250, capAll: 500, glabel: GUESTS, unit: GUEST, hall: "kosha",
  ranges: ranges([30, 50, 100, 150, 200, 250]),
  gnote: ["الملكة والخطوبة جمعة مختصرة: الحد 250 لكل قسم، يعني 500 بالمجموع.", "An engagement is a small gathering: the limit is 250 per section, 500 in total."],
  bands: bands("malka", [10000, 20000, 30000, 50000, 70000], "from", 5000), bph: ["مثلًا 25,000", "For example 25,000"],
  exT: ["تفاصيل الملكة", "Engagement details"],
  ex: [
    { key: "kind", label: ["نوعها", "Type"], options: [["ملكة", "Malka"], ["خطوبة", "Engagement"], ["الاثنين في ليلة وحدة", "Both on one night"]] },
    { key: "where", label: ["وين بتكون", "Where"], options: [["البيت", "Home"], ["استراحة", "Rest house"], ["قاعة صغيرة", "Small hall"], ["فندق", "Hotel"]] },
  ],
  ph: ["مثال: ملكة بالبيت لـ 60 شخص من الأهل. ركن بسيط بورد أبيض وخلفية فيها اسمنا، ضيافة قهوة وتمر وحلا، وعشاء خفيف بوفيه. ومصوّرة ساعتين توثق لحظة التوقيع.", "Example: a malka at home for 60 family members. A simple corner with white flowers and a backdrop with our names, coffee, dates and sweets, and a light buffet dinner. A photographer for two hours to capture the signing."],
};

export const PROFILES: Record<EventTypeKey, Profile> = {
  wedding: {
    split: true, gmax: 1000, step: 10, cap: 5000, glabel: GUESTS, unit: GUEST, hall: "kosha",
    ranges: ranges([50, 100, 150, 200, 250, 300, 400, 500], 600),
    // Omar, 11 Dec 2026: the model's seven bands, an exact copy. They are choice ranges, not prices.
    bands: [...bands("wedding", [50000, 70000, 90000, 110000, 130000, 150000], "under"), over("wedding", 150000)], bph: ["مثلًا 85,000", "For example 85,000"],
    ph: ["مثال: زواج حريم، الكوشة بيضاء بورد جوري وفل، والطاولات مفارش بيج مع شموع. العشاء بوفيه: مندي لحم ومشويات وسلطات وحلا. أبي مصوّرة تصوّر التجهيز من البيت لين الزفة، والزفة بإضاءة خافتة وممر مضيء.", "Example: a women's wedding, a white kosha with roses and jasmine, beige tablecloths with candles. A buffet dinner: lamb mandi, grills, salads and sweets. I want a photographer from the preparation at home to the zaffa, with soft lighting and a lit aisle."],
  },
  malka, engagement: malka,
  conference: {
    split: false, gmax: 3000, step: 50, cap: 20000, glabel: ["الحضور", "Attendees"], unit: ["شخص", "people"], seat: "theatre", hall: "stage", htag: ["المنصة", "Stage"],
    ranges: ranges([100, 250, 500, 1000, 2000], 3000),
    bands: [...bands("conference", [50000, 100000, 250000, 500000], "under"), over("conference", 500000)], bph: ["مثلًا 180,000", "For example 180,000"],
    exT: ["تفاصيل الفعالية", "Event details"],
    ex: [
      { key: "kind", label: ["نوعها", "Type"], options: [["مؤتمر", "Conference"], ["معرض", "Exhibition"], ["إطلاق منتج", "Product launch"], ["حفل شركة", "Company party"], ["ملتقى أو ورشة", "Forum or workshop"]] },
      { key: "aud", label: ["الحضور", "Attendees"], options: [["عام بتسجيل", "Public with registration"], ["بدعوات خاصة", "By private invitation"], ["موظفين", "Employees"], ["كبار الضيوف VIP", "VIP guests"]] },
      { key: "venue", label: ["المكان", "Venue"], options: [["فندق", "Hotel"], ["مركز معارض", "Exhibition centre"], ["مكان مفتوح", "Open-air place"], ["عندنا مكان", "We have a place"]] },
      { key: "need", label: ["تحتاج كمان", "You also need"], multi: true, options: [["تسجيل حضور وبطاقات", "Registration and badges"], ["ترجمة فورية", "Live interpreting"], ["بث مباشر", "Live stream"], ["منصة متحدثين", "Speakers' stage"]] },
    ],
    exNote: ["اختر اللي تعرفه، والباقي يكمله معك منسق الفعاليات.", "Pick what you know. The events coordinator completes the rest with you."],
    ph: ["مثال: مؤتمر يومين لـ 400 شخص. مسرح بشاشة LED كبيرة، بوث استقبال بهويتنا، ركن قهوة سعودية طول اليوم، وتصوير فوتو وفيديو للجلسات مع فيديو ملخص دقيقة.", "Example: a two-day conference for 400 people. A stage with a large LED screen, a branded reception booth, an all-day Saudi coffee corner, and photo and video of the sessions with a one-minute summary film."],
  },
  birthday: {
    split: false, gmax: 200, step: 5, cap: 1000, glabel: GUESTS, unit: GUEST, seat: "tables", hall: "stage", htag: ["الطاولة", "Table"],
    ranges: ranges([10, 25, 50, 100, 150], 200),
    bands: [...bands("birthday", [3000, 5000, 10000, 20000], "under"), over("birthday", 20000)], bph: ["مثلًا 6,000", "For example 6,000"],
    exT: ["تفاصيل الحفلة", "Party details"],
    ex: [
      { key: "who", label: ["الحفلة لـ", "The party is for"], options: [["طفل", "A child"], ["مراهق", "A teenager"], ["كبار", "Adults"]] },
      { key: "where", label: ["وين", "Where"], options: [["البيت", "Home"], ["استراحة", "Rest house"], ["قاعة", "Hall"], ["مطعم أو كافيه", "Restaurant or café"]] },
      { key: "theme", label: ["الثيم", "Theme"], options: [["ألوان هادية", "Calm colours"], ["شخصية كرتونية", "A cartoon character"], ["رياضة", "Sports"], ["بدون ثيم", "No theme"]] },
    ],
    ph: ["مثال: عيد ميلاد بنتي 7 سنين بالحديقة، ثيم وردي وذهبي، قوس بالونات عند المدخل، كيكة طابقين، ومنشط ألعاب ساعتين للأطفال.", "Example: my daughter's 7th birthday in the garden, a pink and gold theme, a balloon arch at the entrance, a two-tier cake and a games host for two hours."],
  },
  newborn: {
    split: false, gmax: 150, step: 5, cap: 500, glabel: GUESTS, unit: GUEST, seat: "tables", hall: "kosha", htag: ["الكوشة", "Kosha"], key: ["newborn_decor", "gifts"],
    ranges: ranges([20, 40, 70, 100], 130),
    bands: [...bands("newborn", [3000, 5000, 10000, 20000], "under"), over("newborn", 20000)], bph: ["مثلًا 8,000", "For example 8,000"],
    exT: ["تفاصيل الاستقبال", "Reception details"],
    ex: [
      { key: "baby", label: ["المولود", "The baby"], options: [["ولد", "Boy"], ["بنت", "Girl"], ["توأم", "Twins"]] },
      { key: "where", label: ["وين", "Where"], options: [["البيت", "Home"], ["المستشفى", "Hospital"], ["استراحة", "Rest house"], ["قاعة", "Hall"]] },
      { key: "gift", label: ["توزيعات الضيوف", "Guest giveaways"], options: [["توزيعة لكل ضيف", "One for every guest"], ["للنساء بس", "For women only"], ["بدون توزيعات", "No giveaways"]] },
    ],
    exNote: ["أهم شي في الاستقبال: التنسيق والتوزيعات، وعدد التوزيعات نحسبه من عدد ضيوفك.", "What matters most in a reception: the styling and the giveaways. We count the giveaways from your guest number."],
    ph: ["مثال: استقبال مولود بالبيت لـ 40 ضيفة، ديكور أبيض وأزرق فاتح، ركن حلا وقهوة، وتوزيعات صغيرة فيها اسم المولود.", "Example: a newborn reception at home for 40 guests, white and light blue decor, a sweets and coffee corner, and small giveaways with the baby's name."],
  },
  graduation: {
    split: false, gmax: 300, step: 5, cap: 1000, glabel: GUESTS, unit: GUEST, seat: "theatre", hall: "stage", htag: ["المنصة", "Stage"],
    ranges: ranges([30, 60, 100, 200], 250),
    bands: [...bands("graduation", [5000, 10000, 20000, 40000], "under"), over("graduation", 40000)], bph: ["مثلًا 12,000", "For example 12,000"],
    exT: ["تفاصيل التخرج", "Graduation details"],
    ex: [
      { key: "level", label: ["التخرج من", "Graduating from"], options: [["الثانوية", "High school"], ["البكالوريوس", "Bachelor's"], ["الماجستير أو الدكتوراه", "Master's or PhD"]] },
      { key: "for", label: ["الحفلة لـ", "The party is for"], options: [["خريج واحد", "One graduate"], ["دفعة أو مجموعة", "A class or group"]] },
      { key: "where", label: ["وين", "Where"], options: WHERE4 },
    ],
    ph: ["مثال: حفل تخرج لـ 30 شخص بالاستراحة، خلفية تصوير فيها اسم الخريجة وسنة التخرج، عشاء بوفيه، وكيكة على شكل قبعة تخرج.", "Example: a graduation party for 30 people at a rest house, a photo backdrop with the graduate's name and year, a buffet dinner and a graduation cap cake."],
  },
  other: {
    split: false, gmax: 1000, step: 10, cap: 5000, glabel: GUESTS, unit: GUEST, seat: "tables", hall: "stage", htag: ["المنصة", "Stage"],
    ranges: ranges([50, 100, 200, 300, 500], 600),
    bands: [...bands("other", [10000, 25000, 50000, 100000], "under"), over("other", 100000)], bph: ["مثلًا 30,000", "For example 30,000"],
    exT: ["تفاصيل مناسبتك", "Your event details"],
    ex: [
      { key: "where", label: ["وين", "Where"], options: [...WHERE4, ["مكان مفتوح", "Open-air place"]] },
      { key: "vibe", label: ["طابعها", "Its style"], options: [["عائلي", "Family"], ["رسمي", "Formal"], ["احتفالي", "Festive"]] },
    ],
    ph: ["مثال: حفل تقاعد الوالد بالاستراحة لـ 80 شخص، جلسات أرضية وإضاءة خافتة، عشاء ذبايح، وفيديو قصير فيه صور من مسيرته.", "Example: my father's retirement party at a rest house for 80 people, floor seating and soft lighting, a lamb feast dinner and a short film with photos from his career."],
  },
};
