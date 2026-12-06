// Phase 9 survey: Omar's questions, word for word (numbers are his form's numbers: 5, 13, 21, 36 and 40 do not exist).
// Every text is a pair [Arabic, English]. Answers are stored with the Arabic option text, whatever language was shown.
export type Tx = readonly [ar: string, en: string];

/** Settings Omar can change. An empty social url hides that icon. */
export const SURVEY_SETTINGS = {
  launchAt: "2026-12-15T00:00:00+03:00",
  /** Shown in texts; the cap itself is enforced by the database when a membership is reserved. */
  seats: 1000,
  /** The remaining count is shown publicly only after this many memberships are taken. */
  publicCounterFrom: 200,
  shareUrl: "tklh.sa/survey?utm_source=whatsapp&utm_medium=share",
  privacyPath: "/privacy",
  social: [
    { key: "tiktok", name: ["تيك توك", "TikTok"], handle: "", url: "" },
    { key: "instagram", name: ["إنستقرام", "Instagram"], handle: "", url: "" },
    { key: "snapchat", name: ["سناب شات", "Snapchat"], handle: "", url: "" },
    { key: "x", name: ["إكس", "X"], handle: "", url: "" },
  ] as { key: "tiktok" | "instagram" | "snapchat" | "x"; name: Tx; handle: string; url: string }[],
};

export type QKind = "text" | "one" | "multi" | "year" | "scale" | "pick" | "para";
export interface Question {
  t: Tx;
  k: QKind;
  o?: readonly Tx[];
  req?: boolean;
  /** Has «غير ذلك» with a short text field. */
  oth?: boolean;
  /** Options are followed by the city chosen in this question. */
  city?: number;
  hint?: Tx;
  ph?: Tx;
  /** Appears only after this question is answered. */
  after?: number;
}

export const OTHER = "__o";
export const OTHER_LABEL: Tx = ["غير ذلك", "Other"];
export const YEAR_FROM = 2010;
export const YEAR_TO = 1960;

const VEN: Tx[] = [["قاعة", "Hall"], ["فندق", "Hotel"], ["استراحة أو شاليه", "Rest house or chalet"], ["منتجع", "Resort"], ["مزرعة أو مكان مفتوح", "Farm or open-air place"], ["منزل أو مجلس خاص", "Home or private majlis"]];
const AREA: Tx[] = [["شمال", "North"], ["جنوب", "South"], ["شرق", "East"], ["غرب", "West"], ["وسط", "Central"]];
export const CITIES: Tx[] = [["الرياض", "Riyadh"], ["جدة", "Jeddah"], ["مكة المكرمة", "Makkah"], ["المدينة المنورة", "Madinah"], ["الدمام", "Dammam"], ["الخبر", "Khobar"], ["بريدة", "Buraydah"], ["أبها", "Abha"], ["الطائف", "Taif"], ["تبوك", "Tabuk"], ["حائل", "Hail"], ["جازان", "Jazan"], ["الأحساء", "Al-Ahsa"], ["نجران", "Najran"]];
export const CITY_FALLBACK: Tx = ["المدينة", "of the city"];
const TIME: Tx[] = [["أقل من شهر", "Less than a month"], ["من شهر إلى 3 أشهر", "1 to 3 months"], ["من 3 إلى 6 أشهر", "3 to 6 months"], ["أكثر من 6 أشهر", "More than 6 months"]];
const TYPE: Tx[] = [["حفل رجال فقط", "Men only"], ["حفل نساء فقط", "Women only"], ["حفل رجال ونساء", "Men and women"]];
const SVC2: Tx[] = [["ضيافة (قهوة وشاي)", "Hospitality (coffee and tea)"], ["عشاء بوفيه مفتوح", "Open buffet dinner"], ["عشاء ذبائح", "Whole lamb dinner"], ["تصوير", "Photography"], ["التنسيق الكامل", "Full decor"], ["فرقة شعبية (عرضة، سامري وغيرها)", "Folk band (Ardah, Samri and others)"], ["إضاءة وصوتيات", "Lighting and sound"], ["منسق مناسبات", "Event coordinator"], ["وصيف أو وصيفة", "Attendant (male or female)"], ["حلويات", "Sweets"], ["استئجار سيارة", "Car rental"], ["مكياج وتجميل", "Makeup and beauty"]];
const COST_HINT: Tx = ["كل تكاليف يوم الزواج بدون المهر", "All wedding day costs, without the dowry"];

export const Q: Record<number, Question> = {
  1: { t: ["الاسم", "Name"], k: "text", ph: ["اسمك الأول", "Your first name"] },
  2: { t: ["الجنس", "Gender"], k: "one", o: [["ذكر", "Male"], ["أنثى", "Female"]], req: true },
  3: { t: ["سنة الميلاد", "Year of birth"], k: "year", req: true, ph: ["اختر السنة", "Choose the year"] },
  4: { t: ["هل سبق لك الزواج؟", "Have you been married before?"], k: "one", o: [["نعم", "Yes"], ["لا", "No"]], req: true },
  6: { t: ["أين أُقيم حفل زواجك؟", "Where was your wedding held?"], k: "one", o: VEN, oth: true, req: true },
  7: { t: ["في أي مدينة أُقيم زواجك؟", "In which city was your wedding held?"], k: "one", o: CITIES, oth: true, req: true },
  8: { t: ["في أي منطقة أُقيم زواجك؟", "In which part of the city was your wedding held?"], k: "one", o: AREA, city: 7 },
  9: { t: ["كم كان عدد ضيوف الزواج تقريبًا؟", "About how many guests were at the wedding?"], k: "one", o: [["أقل من 100", "Under 100"], ["بين 100 و200", "100 to 200"], ["بين 201 و300", "201 to 300"], ["بين 301 و500", "301 to 500"], ["أكثر من 500", "Over 500"]], req: true },
  10: { t: ["كم استغرق تجهيز الزواج؟", "How long did preparing the wedding take?"], k: "one", o: TIME, req: true },
  11: { t: ["ما نوع حفل الزواج الذي أقمته؟", "What kind of wedding did you hold?"], k: "one", o: TYPE, req: true },
  12: { t: ["كم كانت التكلفة الإجمالية لحفل زواجك تقريبًا؟", "About how much did your wedding cost in total?"], hint: COST_HINT, k: "one", o: [["أقل من 15 ألف", "Under 15,000"], ["15 إلى أقل من 25 ألف", "15,000 to under 25,000"], ["25 إلى أقل من 35 ألف", "25,000 to under 35,000"], ["35 إلى أقل من 45 ألف", "35,000 to under 45,000"], ["45 إلى أقل من 55 ألف", "45,000 to under 55,000"], ["55 إلى أقل من 65 ألف", "55,000 to under 65,000"], ["65 إلى أقل من 75 ألف", "65,000 to under 75,000"], ["75 إلى أقل من 85 ألف", "75,000 to under 85,000"], ["85 إلى أقل من 95 ألف", "85,000 to under 95,000"], ["95 ألف فأكثر", "95,000 or more"]], req: true },
  41: { t: ["متى كان زواجك؟", "When was your wedding?"], k: "one", o: [["خلال السنة الأخيرة", "Within the last year"], ["قبل سنة إلى 3 سنوات", "1 to 3 years ago"], ["قبل 3 إلى 5 سنوات", "3 to 5 years ago"], ["قبل أكثر من 5 سنوات", "More than 5 years ago"]], req: true },
  14: { t: ["ما الخدمات التي استعنت بها في تجهيز حفل زواجك؟", "Which services did you use to prepare your wedding?"], k: "multi", o: [["ضيافة (قهوة وشاي)", "Hospitality (coffee and tea)"], ["عشاء بوفيه مفتوح", "Open buffet dinner"], ["عشاء ذبائح", "Whole lamb dinner"], ["مصور", "Photographer"], ["التنسيق الكامل", "Full decor"], ["فرقة شعبية (عرضة، سامري وغيرها)", "Folk band (Ardah, Samri and others)"], ["إضاءة وصوتيات", "Lighting and sound"], ["استئجار سيارة", "Car rental"], ["وصيف أو وصيفة", "Attendant (male or female)"], ["مكياج وتجميل", "Makeup and beauty"]], oth: true, req: true },
  15: { t: ["ما أكبر تحدٍ واجهك أثناء تجهيز الزواج؟", "What was the biggest challenge you faced while preparing the wedding?"], k: "multi", o: [["ارتفاع الأسعار", "High prices"], ["عدم وضوح الأسعار", "Unclear prices"], ["صعوبة العثور على مزودين موثوقين", "Hard to find reliable providers"], ["صعوبة التنسيق بين الخدمات", "Hard to coordinate the services"], ["صعوبة إيجاد قاعة أو فندق مناسب", "Hard to find a suitable hall or hotel"], ["عدم الرضا عن جودة الخدمة", "Not satisfied with service quality"], ["صعوبة تنسيق خدمات الرجال والنساء", "Hard to coordinate men's and women's services"], ["ضيق الوقت", "Short on time"], ["صعوبة التواصل والمواعيد", "Hard to communicate and book appointments"]], oth: true, req: true },
  16: { t: ["كيف كان وضوح أسعار خدمات الزواج؟", "How clear were the prices of wedding services?"], k: "one", o: [["واضحة", "Clear"], ["واضحة إلى حد ما", "Somewhat clear"], ["غير واضحة", "Not clear"]], req: true },
  17: { t: ["ما أكثر شيء استهلك وقتك أثناء تجهيز الزواج؟", "What took most of your time while preparing the wedding?"], k: "text" },
  18: { t: ["كيف وصلت إلى مزودي خدمات الزواج؟", "How did you find your wedding service providers?"], k: "multi", o: [["توصيات الأهل والأصدقاء", "Recommendations from family and friends"], ["منصات التواصل الاجتماعي", "Social media"], ["بحث Google", "Google search"], ["زيارة المحلات مباشرة", "Visiting shops in person"], ["منسق مناسبات", "Event coordinator"], ["موقع أو منصة مخصصة للحجوزات", "A booking website or platform"]], oth: true, req: true },
  19: { t: ["بشكل عام، كيف تقيّم تجربة تجهيز زواجك؟", "Overall, how do you rate the experience of preparing your wedding?"], k: "scale", req: true },
  20: { t: ["لو رجع فيك الوقت، وش الشيء اللي كنت بتغيره في طريقة تجهيز زواجك؟", "If you could go back, what would you change in how you prepared your wedding?"], k: "para" },
  22: { t: ["ما المكان المفضل لإقامة زواجك؟", "Where would you prefer to hold your wedding?"], k: "one", o: VEN, oth: true, req: true },
  23: { t: ["في أي مدينة تتوقع إقامة زواجك؟", "In which city do you expect to hold your wedding?"], k: "one", o: CITIES, oth: true, req: true },
  24: { t: ["في أي منطقة تتوقع إقامة زواجك؟", "In which part of the city do you expect to hold your wedding?"], k: "one", o: AREA, city: 23 },
  25: { t: ["هل تفضّل إقامة زواجك في قاعة أو مكان معيّن؟", "Would you prefer a particular hall or place for your wedding?"], k: "text", ph: ["اسم القاعة أو المكان", "Name of the hall or place"] },
  26: { t: ["كم تتوقع عدد ضيوف الزواج؟", "How many wedding guests do you expect?"], k: "one", o: [["أقل من 100", "Under 100"], ["من 100 إلى 200", "100 to 200"], ["من 201 إلى 300", "201 to 300"], ["من 301 إلى 500", "301 to 500"], ["أكثر من 500", "Over 500"]], req: true },
  27: { t: ["ما نوع حفل الزواج الذي تخطط لإقامته؟", "What kind of wedding are you planning?"], k: "one", o: TYPE, req: true },
  28: { t: ["كم الميزانية الإجمالية التي تتوقع تخصيصها لحفل الزواج؟", "What total budget do you expect to set for the wedding?"], hint: COST_HINT, k: "one", o: [["أقل من 30 ألف ريال", "Under SAR 30,000"], ["من 30 إلى 50 ألف ريال", "SAR 30,000 to 50,000"], ["من 51 إلى 100 ألف ريال", "SAR 51,000 to 100,000"], ["من 101 إلى 150 ألف ريال", "SAR 101,000 to 150,000"], ["أكثر من 150 ألف ريال", "Over SAR 150,000"]], req: true },
  42: { t: ["متى تتوقع يكون زواجك؟", "When do you expect your wedding to be?"], k: "one", o: [["خلال 6 أشهر", "Within 6 months"], ["من 6 أشهر إلى سنة", "6 months to a year"], ["بعد أكثر من سنة", "In more than a year"], ["ما حددت بعد", "Not decided yet"]], req: true },
  29: { t: ["كم تتوقع تحتاج من الوقت لتجهيز زواجك؟", "How much time do you expect to need to prepare your wedding?"], k: "one", o: TIME, req: true },
  30: { t: ["كيف تخطط لتجهيز زواجك؟", "How do you plan to prepare your wedding?"], k: "one", o: [["بنفسي", "By myself"], ["بمساعدة الأهل والأصدقاء", "With help from family and friends"], ["عن طريق منسق مناسبات", "Through an event coordinator"], ["منصات التواصل الاجتماعي", "Social media"], ["عن طريق منصة إلكترونية لخدمات الزواج", "Through an online wedding services platform"]], oth: true, req: true },
  31: { t: ["ما الخدمات التي تتوقع احتياجها لتجهيز حفل زواجك؟", "Which services do you expect to need for your wedding?"], k: "multi", o: SVC2, oth: true, req: true },
  32: { t: ["وأي خدمة تهتم بجودتها أكثر ومستعد تخصص لها ميزانية أكبر؟", "Which service matters most to you in quality, so you would give it a bigger budget?"], k: "pick", o: SVC2, ph: ["اختر خدمة", "Choose a service"] },
  33: { t: ["ما أكثر شيء يقلقك بشأن تجهيز الزواج؟", "What worries you most about preparing the wedding?"], k: "multi", o: [["ارتفاع التكاليف", "High costs"], ["عدم وضوح الأسعار", "Unclear prices"], ["صعوبة إيجاد مزودي خدمات موثوقين", "Hard to find reliable providers"], ["عدم الالتزام بالخدمات المتفق عليها", "Agreed services not being delivered"], ["صعوبة التأكد من جودة الخدمات", "Hard to check service quality"], ["صعوبة التنسيق بين الخدمات", "Hard to coordinate the services"], ["ضيق الوقت", "Short on time"], ["عدم توفر التاريخ المناسب لإقامة حفل الزواج", "The right wedding date not being available"]], oth: true, req: true },
  34: { t: ["كيف تتمنى حفل زواجك المثالي؟", "How do you picture your ideal wedding?"], k: "para" },
  35: { t: ["ما أكثر ميزة تشجعك على استخدام منصة إلكترونية لتنظيم وحجز خدمات الزواج؟", "Which feature would most encourage you to use an online platform to organise and book wedding services?"], k: "one", o: [["وضوح الأسعار وعدم وجود رسوم مخفية", "Clear prices with no hidden fees"], ["تقييمات وتجارب العملاء السابقين", "Reviews and experiences of earlier customers"], ["ضمان جودة الخدمات والالتزام بالمواعيد", "Assured service quality and punctuality"], ["إمكانية متابعة جميع الحجوزات والتجهيزات", "Following all bookings and preparations"], ["وضوح سياسة الإلغاء واسترجاع المبالغ", "A clear cancellation and refund policy"], ["التعامل مع مزودي خدمات موثوقين ومعتمدين", "Dealing with reliable, approved providers"], ["سهولة التواصل مع مزودي الخدمات والدعم", "Easy contact with providers and support"], ["وجود مسؤولين ومنظمين لتنفيذ الزواج بالكامل", "Organisers who run the whole wedding"], ["وجود مزودي الخدمات في مكان واحد", "All providers in one place"], ["أسعار باقات شاملة فيها الخدمات اللي تحتاجها في زواجك", "Package prices covering the services your wedding needs"], ["سهولة حجز وتخصيص خدمة أو احتياج زواج بشكل مباشر", "Booking and customising a single service directly"]], req: true },
  43: { t: ["وأكثر شي ممكن يمنعك من استخدام منصة إلكترونية لخدمات الزواج؟", "And what would most stop you from using an online wedding services platform?"], k: "pick", ph: ["اختر السبب", "Choose the reason"], o: [["ما أثق أحجز خدمات الزواج أونلاين", "I do not trust booking wedding services online"], ["أفضّل أقابل المزود وأتفاهم معه وجهًا لوجه", "I prefer to meet the provider face to face"], ["خوف من رسوم أو عمولات إضافية", "Worry about extra fees or commissions"], ["خوف إن الخدمة ما تطابق الصور والوصف", "Worry the service will not match the photos and description"], ["صعوبة الإلغاء واسترجاع المبلغ", "Cancelling and getting a refund is hard"], ["قلة الخيارات أو المزودين في مدينتي", "Few choices or providers in my city"], ["أعتمد أكثر على توصيات الأهل والمعارف", "I rely more on recommendations from family and acquaintances"], ["ما أحتاج منصة، أقدر أنظم بنفسي", "I do not need a platform, I can organise it myself"]], req: true },
  37: { t: ["ما مدى تقبلك لفكرة استخدام منصة إلكترونية متكاملة لخدمات الزواج من التخطيط للتنفيذ؟", "How open are you to using one online platform for wedding services, from planning to the day itself?"], k: "one", o: [["متحمس جدًا", "Very excited"], ["متحمس", "Excited"], ["محايد", "Neutral"], ["غير متحمس", "Not excited"], ["غير متحمس إطلاقًا", "Not excited at all"]], req: true },
  38: { t: ["ما السبب الرئيسي لإجابتك السابقة؟", "What is the main reason for your previous answer?"], k: "para", req: true, after: 37 },
  39: { t: ["كيف تتخيل أن منصة إلكترونية متخصصة في خدمات الزواج ممكن تسهّل عليك تنظيم حفل زواجك؟", "How do you imagine an online platform for wedding services could make organising your wedding easier?"], k: "para", req: true },
};

/** Question 38's title follows the answer of 37. */
export const Q38_TITLES: { when: string[]; t: Tx }[] = [
  { when: ["متحمس جدًا", "متحمس"], t: ["وش أكثر شي متحمس له؟", "What are you most excited about?"] },
  { when: ["محايد"], t: ["وش اللي يخليك محايد؟", "What keeps you neutral?"] },
  { when: ["غير متحمس", "غير متحمس إطلاقًا"], t: ["وش اللي مخليك غير متحمس؟", "What makes you not excited?"] },
];

export type SectionKey = "me" | "m" | "u" | "f";
export type IconKey = "me" | "hall" | "rings" | "coins" | "glass" | "star" | "guests" | "tray" | "plan" | "talk";
const COST: Tx = ["نقصد كل تكاليف يوم الزواج، بدون المهر.", "We mean all wedding day costs, without the dowry."];
export const SEC: Record<SectionKey, { t: Tx; d: Tx; ic: IconKey }> = {
  me: { t: ["عرّفنا عليك", "Tell us about you"], d: ["أربعة أسئلة سريعة، وبعدها نعرف أي الأسئلة تناسبك.", "Four quick questions, then we know which questions fit you."], ic: "me" },
  m: { t: ["تجربة الزواج", "Your wedding experience"], d: COST, ic: "rings" },
  u: { t: ["توقعات وتجهيز الزواج", "Wedding expectations and preparation"], d: COST, ic: "plan" },
  f: { t: ["باقي لنا رأيك!", "One last thing: your opinion!"], d: ["وصلنا لنهاية الاستبيان، ويسعدنا تشاركنا/تشاركينا رأيك وأفكارك واقتراحاتك اللي تساعدنا في تطوير تجربة تجهيز حفلات الزواج وجعلها أسهل وأفضل للجميع.", "We have reached the end of the survey. We would love your opinion, ideas and suggestions to help us make preparing weddings easier and better for everyone."], ic: "talk" },
};

export interface StepDef { s: SectionKey; ic: IconKey; q: number[]; /** Questions for the «لا» path when they differ. */ qU?: number[] }
export const STEPS: StepDef[] = [
  { s: "me", ic: "me", q: [1, 2, 3, 4] },
  { s: "m", ic: "hall", q: [6, 7, 8] }, { s: "m", ic: "rings", q: [41, 9, 10] }, { s: "m", ic: "coins", q: [11, 12, 14] }, { s: "m", ic: "glass", q: [15, 16, 18] }, { s: "m", ic: "star", q: [19, 17, 20] },
  { s: "u", ic: "hall", q: [22, 23, 24] }, { s: "u", ic: "guests", q: [25, 26, 27] }, { s: "u", ic: "coins", q: [42, 28, 29] }, { s: "u", ic: "tray", q: [30, 31, 32] }, { s: "u", ic: "plan", q: [33, 35, 43] },
  { s: "f", ic: "talk", q: [37, 38, 39], qU: [37, 34, 38, 39] },
];
export const TOTAL_STEPS = 7;

/** Line icons drawn on each step (never the chair: that comes only from the logo file). */
export const STEP_ICONS: Record<IconKey, string> = {
  me: '<circle cx="24" cy="16" r="7"/><path d="M11 39c2-8 7.5-11 13-11s11 3 13 11"/>',
  hall: '<path d="M10 39V22a14 14 0 0 1 28 0v17"/><path d="M6 39h36"/><path d="M18 39V27a6 6 0 0 1 12 0v12"/>',
  rings: '<circle cx="19" cy="27" r="9"/><circle cx="29" cy="27" r="9"/><path d="M24 9l3 3-3 3-3-3z"/>',
  coins: '<ellipse cx="24" cy="14" rx="11" ry="4"/><path d="M13 14v7c0 2.2 4.9 4 11 4s11-1.8 11-4v-7"/><path d="M13 21v7c0 2.2 4.9 4 11 4s11-1.8 11-4v-7"/><path d="M13 28v7c0 2.2 4.9 4 11 4s11-1.8 11-4v-7"/>',
  glass: '<path d="M14 8h20M14 40h20"/><path d="M16 8c0 10 16 9 16 16s-16 6-16 16"/><path d="M32 8c0 10-16 9-16 16s16 6 16 16"/>',
  star: '<path d="M24 8l4.7 9.6 10.6 1.5-7.7 7.5 1.8 10.5L24 32.1l-9.4 5 1.8-10.5-7.7-7.5 10.6-1.5z"/>',
  guests: '<circle cx="18" cy="17" r="5.5"/><circle cx="31.5" cy="18.5" r="4.5"/><path d="M7 38c1.6-6.5 5.8-9.5 11-9.5S27.4 31.5 29 38"/><path d="M28 29c1.2-.4 2.2-.6 3.6-.6 4.4 0 7.8 2.8 9.4 8.6"/>',
  tray: '<path d="M8 36h32"/><path d="M11 36a13 13 0 0 1 26 0"/><path d="M24 23v-4"/><path d="M21 19h6"/><path d="M6 40h36"/>',
  plan: '<rect x="9" y="12" width="30" height="27" rx="3"/><path d="M9 20h30M17 8v8M31 8v8"/><path d="M24 35c-4-2.4-6-4.5-6-6.8a3 3 0 0 1 6-1.2 3 3 0 0 1 6 1.2c0 2.3-2 4.4-6 6.8z"/>',
  talk: '<path d="M9 12h30v19H22l-8 7v-7H9z"/><path d="M16 20h16M16 25h10"/>',
};
