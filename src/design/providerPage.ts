import type { Pair } from "@/design/store";

/**
 * Public provider pages (/v/:vendorId).
 *
 * Omar's rule: a provider shows a price and «أضف لطلبك» only when it is a venue whose
 * name is exactly the name of a venue on sale in the price file. Hidden venues and
 * every other provider show no price and «اسأل عن التوفر». The matching itself is in
 * `src/lib/providers/publicOffer.ts`; there is no list to maintain here.
 */
export const PROVIDER_CATEGORY: Record<string, Pair> = {
  hall: ["قاعة", "Venue"], catering: ["ضيافة", "Catering"], photography: ["تصوير", "Photography"], dj: ["DJ وصوت", "DJ & Sound"],
  decor: ["تنسيق وديكور", "Coordination & Decor"], cars: ["سيارات", "Vehicles"], beauty: ["تجميل وكوافيرة", "Beauty & Hairdresser"],
};

/** English for the areas provider records use today; an area that is not listed shows as stored. */
export const PROVIDER_AREA_EN: Record<string, string> = {
  "الرياض": "Riyadh", "جدة": "Jeddah", "الدمام": "Dammam", "الملقا": "Al-Malqa", "الياسمين": "Al-Yasmin", "حطين": "Hittin", "العارض": "Al-Arid",
};

export const PROVIDER_TEXT = {
  seoDesc: ["استعرض الخدمات واسأل عن التوفر عبر منصة تِكله.", "See the services and ask about availability through TKLH."],
  seoFallback: ["صفحة المزود", "Provider page"],
  loading: ["جارٍ التحميل…", "Loading…"],
  missing: ["هذه الصفحة غير متاحة حالياً.", "This page is not available right now."],
  home: ["العودة للرئيسية", "Back to the homepage"],
  capacity: ["السعة", "Capacity"], men: ["رجال", "Men"], women: ["نساء", "Women"],
  byDay: ["السعر حسب اليوم", "Price by day"], day: ["اليوم", "Day"], price: ["السعر", "Price"],
  mid: ["وسط الأسبوع", "Midweek"], we: ["نهاية الأسبوع", "Weekend"], fri: ["الجمعة", "Friday"],
  onConfirm: ["السعر عند التأكيد", "Price on confirmation"],
  included: ["وش يشمل", "What is included"],
  fullNight: ["السعر لليلة كاملة بالقسمين", "The price is for a full night with both sections"],
  add: ["أضف لطلبك", "Add to your order"], added: ["مضافة لطلبك · شيلها", "In your order · remove"], inPackage: ["داخل باقتك", "In your package"],
  ask: ["اسأل عن التوفر", "Ask about availability"],
  photos: ["صور", "Photos of"], photo: ["صورة", "Photo"], open: ["كبّر الصورة", "Enlarge the photo"], close: ["إغلاق الصور", "Close photos"],
  prev: ["الصورة السابقة", "Previous photo"], next: ["الصورة التالية", "Next photo"], soon: ["الصور الحقيقية قريبًا", "Real photos coming soon"],
} satisfies Record<string, Pair>;
