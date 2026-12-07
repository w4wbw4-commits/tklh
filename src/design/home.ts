// Replica phase R1: the homepage texts of the owner's approved final model, word for word, with their English.
// No price lives here. The instalment figures are the model's illustrative example and are labelled as such on screen.
import type { Pair } from "@/design/store";

export const HOME_NAV: { id: string; label: Pair }[] = [
  { id: "tklh-packages", label: ["الباقات", "Packages"] },
  { id: "tklh-services", label: ["خدماتنا", "Our services"] },
  { id: "message", label: ["عن تِكله", "About Tklh"] },
];
export const HOME_PLAN: Pair = ["خطّط واحجز", "Plan & book"];
/** The model's light/dark button. Off while the whole site is locked to the light theme (App.tsx), so no control is shown that does nothing. */
export const HOME_THEME_TOGGLE = false;

export const HERO = {
  prefix: ["تِكله لـ", "Tklh for"] as Pair,
  words: [["مناسباتك", "your occasions"], ["ملكتك", "your milkah"], ["زواجك", "your wedding"], ["مؤتمراتك", "your conferences"], ["فعالياتك", "your events"]] as Pair[],
  title: [["خطط لمناسباتك", "Plan & book your"], ["واحجزها في مكان واحد", "occasions in one place"]] as Pair[],
  leadBefore: ["بدون حوسة المشاوير وأسابيع الترتيبات،", "No running around, no weeks of arranging."] as Pair,
  brand: ["تِكله", "Tklh"] as Pair,
  leadAfter: ["منصة ذكية تجمع كل احتياجات مناسباتك في مكان واحد.", "is a smart platform that brings everything your occasion needs into one place."] as Pair,
  steps: [["تحجزها", "You book it"], ["تديرها", "You plan it"], ["وحنا ننفذها لك", "We bring it to life"]] as Pair[],
  choose: ["اختر باقتك", "Choose your package"] as Pair,
  mirror: [
    [5, ["كوشة بستارة موجية وتعليقة كريستال", "A kosha with a wave drape and a crystal ceiling"]],
    [7, ["مدخل بمرايا بيضاوية مضيئة وورد", "An entrance of glowing oval mirrors and flowers"]],
    [6, ["كوشة أقواس كلاسيكية بورد عنابي", "A classic arches kosha with burgundy flowers"]],
    [8, ["كوشة مودرن بموجات مضيئة", "A modern kosha with glowing waves"]],
    [1, ["كرسي بقماش حرير وورد وردي", "A chair draped in silk with pink flowers"]],
  ] as [number, Pair][],
};

/** Hero counts, as in the approved model (Omar approved «+10 باقات جاهزة» on 7 Dec 2026). `pending` hides a count that waits on approval. */
export const HERO_STATS: { to: number; plus: boolean; label: Pair; pending?: boolean }[] = [
  { to: 100, plus: true, label: ["قاعة مسجلة", "Registered venues"] },
  { to: 80, plus: true, label: ["مزود خدمة", "Service providers"] },
  { to: 10, plus: true, label: ["باقات جاهزة لمناسباتك", "Ready packages"] },
];

export const WHY = {
  kick: ["ليش تكله؟", "Why Tklh?"] as Pair,
  title: ["من حوسة الأسابيع.. لليلة العمر", "From weeks of hassle to the night of a lifetime"] as Pair,
  lead: ["تتعامل مع تكله بس، وحنا نتكفل بالباقي.", "You deal with Tklh only, and we take care of the rest."] as Pair,
  clockLabel: ["من 6 أسابيع إلى 10 دقائق", "From 6 weeks to 10 minutes"] as Pair,
  old: ["6 أسابيع", "6 weeks"] as Pair,
  now: ["10 دقائق", "10 minutes"] as Pair,
  usual: ["بالطريقة المعتادة", "The usual way"] as Pair,
  pains: [
    [["تطارد كل مزود في كل مكان", "Chasing every vendor everywhere"], ["7 مزودين، 7 أرقام", "7 vendors, 7 numbers"]],
    [["أسعار تتغيّر كل مكالمة", "Prices that change with every call"], ["أمس بسعر، واليوم بسعر", "One price yesterday, another today"]],
    [["مشاوير في عز القوايل", "Errands in the midday heat"], ["47 درجة وزحمة", "47°C and traffic"]],
    [["مواعيد تتلخبط وتتعارض", "Appointments that slip and clash"], ["موعدين بنفس الساعة", "Two appointments at the same hour"]],
    [["مكالمات ما تخلص", "Endless calls"], ["«نرد عليك بكرة»", "“We’ll get back to you tomorrow”"]],
    [["عربون هنا وعربون هناك", "A deposit here, a deposit there"], ["وحجز غير مضمون", "and no guaranteed booking"]],
  ] as [Pair, Pair][],
  scene: ["مشهد توضيحي", "Illustrative scene"] as Pair,
  withUs: ["مع تكله", "With Tklh"] as Pair,
  steps: [
    [["اليوم", "Today"], ["خطط مناسباتك، احجزها، ديرها، من مكان واحد!", "Plan your occasions, book them and run them, all from one place!"]],
    [["الحجز", "Booking"], ["سعر واضح يناسب ميزانيتك", "A clear price that fits your budget"]],
    [["التجهيز", "Preparation"], ["مزودين موثوقين وجاهزين لك", "Trusted vendors, ready for you"]],
    [["ليلة الزواج", "Wedding night"], ["مناسبتك مثل ما تتصورها وأكثر، بإدارة تِكله", "Your occasion as you imagine it, and more, managed by Tklh"]],
  ] as [Pair, Pair][],
  seal: ["ليلة العمر", "The night of a lifetime"] as Pair,
};

export const SOON = {
  title: ["مميزات حلوة في طريقها إليك", "Lovely features on the way"] as Pair,
  lead: ["حنا في مرحلة تطوير مستمر عشان نكون الحل الأول لجميع مناسباتك.", "We keep developing so we can be the first choice for all your occasions."] as Pair,
  tag: ["قريباً", "Coming soon"] as Pair,
  h: ["قسط زواجك براحتك", "Pay for your wedding in instalments, at your pace"] as Pair,
  p: ["خطط دفع مرنة بشراكات تمويل معتمدة. خلي ميزانيتك تمشي معك مثل تخطيطك ورؤيتك.", "Flexible payment plans through approved financing partners. Let your budget move with you, just like your planning and your vision."] as Pair,
  waysLabel: ["بدل الطرق المعتادة", "Instead of the usual ways"] as Pair,
  ways: [["قرض بنكي", "Bank loan"], ["قرض شخصي", "Personal loan"], ["بطاقة ائتمانية", "Credit card"]] as Pair[],
  interest: ["+ فوايد", "+ interest"] as Pair,
  one: ["مكان واحد", "One place"] as Pair,
  oneSub: ["تدفع وتقسّط زواجك", "Pay and split your wedding"] as Pair,
  partners: ["شركاء التقسيط", "Instalment partners"] as Pair,
  slots: [["تابي", "Tabby"], ["تمارا", "Tamara"], ["تكافل", "Takaful"]] as Pair[],
  namesNote: ["أسماء للتوضيح فقط", "Names shown for illustration only"] as Pair,
  total: ["إجمالي المناسبة", "Occasion total"] as Pair,
  rows: [
    ["✓", ["الدفعة الأولى", "First payment"], ["عند الحجز", "At booking"]],
    ["•", ["الدفعة القادمة", "Next payment"], ["بعد 30 يوم", "In 30 days"]],
    ["…", ["باقي الدفعات", "Remaining payments"], ["10 دفعات شهرية", "10 monthly payments"]],
  ] as [string, Pair, Pair][],
  monthly: ["قسطك الشهري تقريبًا", "Your monthly instalment, roughly"] as Pair,
  instead: [["12 دفعة بدل", "12 payments instead of"], ["مرة وحدة", "at once"]] as Pair[],
  dots: ["دفعتين من 12", "2 of 12"] as Pair,
  note: ["الأرقام توضيحية", "Illustrative figures"] as Pair,
  /** The model's example only: not a price, not an offer. */
  example: { total: "50,000", part: "4,167" },
};

export const MESSAGE = {
  kick: ["رسالتنا للمجتمع", "Our message to the community"] as Pair,
  before: ["اليوم تِكله مو مجرد مشروع تقني.. تِكله هي", "Today Tklh is more than a tech project.. Tklh is"] as Pair,
  bold: ["المسرع والمسهل", "the accelerator and the enabler"] as Pair,
  after: ["لكل شاب وبنت في السعودية مقبلين على حياة جديدة.", "for every young man and woman in Saudi Arabia starting a new life."] as Pair,
  p: ["طموحنا أن كل فرد يختار تِكله؛ لأننا ببساطة «نتكفل» بكل شي عنك. بنشيل عنك هم التخطيط والبحث، عشان تتفرغ للبسطة وتعيش فرحتك بكل تفاصيلها.", "Our ambition is for everyone to choose Tklh, simply because we take care of everything for you. We lift the worry of planning and searching, so you’re free to celebrate and live every detail of your joy."] as Pair,
  slogan: ["لا تشيل هم، تِكله تتكفّل لك بكل شي!", "No worries, Tklh takes care of everything for you!"] as Pair,
};

export const FOOT = {
  about: ["تِكله، منصة سعودية تشيل عنك هم التخطيط، وتخليك تعيش فرحتك بكل تفاصيلها. ثقة ووضوح من أول خطوة ليوم مناسبتك.", "Tklh, a Saudi platform that takes the worry of planning off your shoulders, so you can live every detail of your joy. Trust and clarity from the first step to the day of your occasion."] as Pair,
  email: "Call@tklh.sa", phone: "+966 53 046 6460", tel: "+966530466460",
  platform: ["المنصة", "Platform"] as Pair, meet: ["تعرف على تِكله", "Meet Tklh"] as Pair, wizard: ["معالج التخطيط", "Planning wizard"] as Pair, track: ["متابعة الخطة", "Track your plan"] as Pair,
  company: ["الشركة", "Company"] as Pair, aboutLink: ["عن تِكله", "About Tklh"] as Pair, join: ["انضم كمزود", "Join as a vendor"] as Pair, contact: ["تواصل معنا", "Contact us"] as Pair,
  legal: ["الروابط القانونية", "Legal"] as Pair, terms: ["شروط الاستخدام", "Terms of use"] as Pair, privacy: ["سياسة الخصوصية", "Privacy policy"] as Pair, refund: ["سياسة الإلغاء والاسترجاع", "Cancellation & refund policy"] as Pair,
  rights: ["© 2026 TKLH. جميع الحقوق محفوظة.", "© 2026 TKLH. All rights reserved."] as Pair,
  made: ["صُنع في المملكة العربية السعودية بكل فخر", "Proudly made in Saudi Arabia"] as Pair,
};
