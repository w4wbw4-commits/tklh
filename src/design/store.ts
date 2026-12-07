// Phase 3: display data for the services store and the order (texts, labels, English wording).
// No price lives here: every price is read from the approved price file (src/data/tklhCatalog.v2.ts).
export type Pair = [ar: string, en: string];

export const CATS = ["venue", "decor", "hosp", "dinner", "photo", "band", "car"] as const;
export type Cat = (typeof CATS)[number];
export type OrderCat = Cat | "pkg";
export const CAT_NAMES: Record<OrderCat, Pair> = {
  venue: ["المكان", "Venue"], decor: ["التنسيق", "Decor"], hosp: ["الضيافة", "Hospitality"], dinner: ["العشاء", "Dinner"],
  photo: ["التصوير", "Photography"], band: ["الفرقة", "Band"], car: ["سيارة العريس", "Groom's car"], pkg: ["الباقة", "Package"],
};

export const DECOR_SUBS = ["kosha", "entrance", "table", "terrace", "vip"] as const;
export type DecorSub = (typeof DECOR_SUBS)[number];
export const DECOR_SUB_NAMES: Record<DecorSub, { tab: Pair; one: Pair }> = {
  kosha: { tab: ["الكوش", "Koshas"], one: ["كوشة", "Kosha"] },
  entrance: { tab: ["مداخل الاستقبال", "Reception entrances"], one: ["مدخل", "Entrance"] },
  table: { tab: ["طاولات الاستقبال", "Reception tables"], one: ["طاولة استقبال", "Reception table"] },
  terrace: { tab: ["تعليقات السقف", "Ceiling pieces"], one: ["تعليقة", "Ceiling piece"] },
  vip: { tab: ["طاولات الضيوف", "Guest tables"], one: ["طاولات الضيوف", "Guest tables"] },
};
export const KOSHA_FILTERS: [id: string, name: Pair][] = [
  ["all", ["الكل", "All"]], ["A", ["فئة A · كبيرة", "Class A · large"]], ["B", ["فئة B · مع ديكور", "Class B · with decor"]], ["C", ["فئة C · ناعمة", "Class C · soft"]],
];
/** The 3D studio entry points in the store (photo zone, «شوفها 3D» chip, banner, cube button) stay hidden until Phase 4 builds the studio. */
export const STUDIO_FROM_STORE = false;

export const PROMO: { before: Pair; bold: Pair; after: Pair } = {
  before: ["كل خدمة تضيفها بعد الأولى عليها", "Every service you add after the first gets"],
  bold: ["خصم 10%", "10% off"],
  after: ["· لأن حنا لك تِكله", "· because TKLH has you covered"],
};

// English wording for venue facts that the price file holds in Arabic only.
export const VENUE_NAME_EN: Record<string, string> = {
  amsiya: "Amsiyat Ahla Al-Layali Hall", masina: "Masina Resort", aseeb2: "Aseeb Najd · Hall 2", kindah: "Kindah Resort", aseeb1: "Aseeb Najd · Hall 1",
};
export const VENUE_WORDS_EN: Record<string, string> = {
  "قاعة": "Hall", "منتجع": "Resort", "شرق الرياض": "East Riyadh", "العارض": "Al-Arid", "العمارية": "Al-Ammariyah", "الجبيلة": "Al-Jubaylah",
  "قسم رجال + قسم نساء": "Men's section + women's section",
};

export type RoleId = "qahwaji" | "sabbab" | "hostess";
export const ROLES: Record<RoleId, { section: "men" | "women"; name: Pair; job: Pair; ruleEn: string }> = {
  qahwaji: { section: "men", name: ["قهوجي", "Coffee maker"], job: ["يجهّز القهوة والشاي ويشرف على ضيافة القسم", "Prepares the coffee and tea and looks after the section's hospitality"], ruleEn: "1 per 300 men" },
  sabbab: { section: "men", name: ["صبّاب", "Coffee server"], job: ["يدور على الضيوف بالدلة والفناجيل", "Goes round the guests with the coffee pot and cups"], ruleEn: "1 per 50 men" },
  hostess: { section: "women", name: ["مقدمة ضيافة", "Hospitality hostess"], job: ["تقدّم القهوة والشاي والتمر والحلا في قسم النساء", "Serves coffee, tea, dates and sweets in the women's section"], ruleEn: "1 per 42 women" },
};
export type PackId = "men" | "women" | "both";
export const HOSP_PACKS: Record<PackId, { name: Pair; sub: Pair; roles: RoleId[] }> = {
  men: { name: ["ضيافة الرجال", "Men's hospitality"], sub: ["قهوجي وصبّابين", "Coffee maker and servers"], roles: ["qahwaji", "sabbab"] },
  women: { name: ["ضيافة النساء", "Women's hospitality"], sub: ["مقدمات ضيافة", "Hospitality hostesses"], roles: ["hostess"] },
  both: { name: ["ضيافة القسمين", "Hospitality for both sections"], sub: ["رجال ونساء في باقة وحدة", "Men and women in one pack"], roles: ["qahwaji", "sabbab", "hostess"] },
};
/** Guest steppers in the store: step and smallest count per section. */
export const GUEST_STEP = 50;
export const GUEST_MAX = 1000;

// English wording of the photography packages (the Arabic texts and all prices come from the price file).
export const PHOTO_EN: { men: { n: string; hours: string; includes: string[] }[]; women: { n: string; hours: string; includes: string[] }[]; addons: Record<string, string> } = {
  men: [
    { n: "Photo", hours: "3 to 4 hours", includes: ["One photographer", "Unlimited photos", "Edited photos delivered"] },
    { n: "Photo and video", hours: "3 to 4 hours", includes: ["Two crew: photo and video", "Promo video over 5 minutes, edited", "Unlimited photos"] },
    { n: "Photo, video and drone", hours: "3 to 4 hours", includes: ["Everything in package 2", "Aerial drone shots"] },
    { n: "Live stream", hours: "3 to 4 hours", includes: ["Everything in package 3", "Live stream with one camera", "Team of 3"] },
    { n: "Live stream with two cameras", hours: "3 to 4 hours", includes: ["Everything in package 4", "Live stream with two cameras"] },
  ],
  women: [
    { n: "Silver", hours: "3 hours", includes: ["Photos of the couple and family", "A4 album of 30 retouched photos", "Edited video of the first zaffa", "Flash drive with all the original shots"] },
    { n: "Half day", hours: "5 hours", includes: ["Photos of the couple, the bride's details and family", "A4 album of 40 photos", "Luxury box for the album and flash drive", "Video of the hall, the zaffa and the first look", "One photo in a luxury frame"] },
    { n: "Full day", hours: "8 hours", includes: ["Main album of 60 photos + small album of 15", "Luxury box", "10 outdoor photos", "Video of two zaffas, the first look, the bride's preparations and the hall", "30 minutes of shooting free", "Mannequin to display the dress free", "One photo in a luxury frame"] },
  ],
  addons: {
    "x-hour": "Extra hour", "x-k1": "Follow spotlight for the first zaffa", "x-k2": "Follow spotlight for the second zaffa", "x-man": "Mannequin to display the dress",
    "x-promo": "Promo reel", "x-m2": "Phone filming · 2 hours", "x-m4": "Phone filming · 4 hours", "x-m6": "Phone filming · 6 hours",
  },
};

export type CarBody = "sedan" | "suv" | "box" | "pickup";
/** Silhouette used for a car that has no photos yet, by body type. */
export const carBody = (name: string): CarBody => /جي كلاس/.test(name) ? "box" : /سييرا/.test(name) ? "pickup" : /S450|E200|BMW|تورس/.test(name) ? "sedan" : "suv";
export const CAR_MAX_DAYS = 7;
