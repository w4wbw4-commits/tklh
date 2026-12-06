import type { Deal } from "@/data/tklhCatalog.v2";

/**
 * Display names of the ready packages. Display only: the stored tier slugs
 * (basic | tklh | premium) and the names in the price file do not change.
 */
type Pair = [ar: string, en: string];
export const PACKAGE_NAMES: Record<Deal["tier"], Pair> = {
  basic: ["الباقة 1", "Package 1"],
  tklh: ["الباقة 2", "Package 2"],
  premium: ["الباقة 3", "Package 3"],
};
export const FEATURED_TIER: Deal["tier"] = "tklh";
export const FEATURED_LABEL: Pair = ["اختيار تِكله", "TKLH's pick"];
export const SECTION_NAMES: Record<Deal["section"], Pair> = { men: ["الرجال", "Men"], women: ["النساء", "Women"], both: ["القسمين", "Both sections"] };
export const SECTION_TITLES: Record<Deal["section"], Pair> = {
  men: ["باقة جاهزة في الرياض · قسم الرجال", "Ready package in Riyadh · men's section"],
  women: ["باقة جاهزة في الرياض · قسم النساء", "Ready package in Riyadh · women's section"],
  both: ["باقة جاهزة في الرياض · القسمين", "Ready package in Riyadh · both sections"],
};
export const ESSENTIALS_HEAD: Pair = ["أساسيات أي زواج", "Wedding essentials"];
export const extrasHead = (name: Pair): Pair => [`إضافات ${name[0]}`, `${name[1]} extras`];
export const VENUE_EN = "Amsiyat Ahla Al-Layali Hall";
export const VENUE_LINE_EN = "Amsiyat Ahla Al-Layali Hall · East Riyadh · or a resort of your choice";

/**
 * A package line arrives as one string (item name + details). These are the
 * item-name openings, longest first, so the rest can be shown as the grey
 * detail line. Text only: no price is read or changed here.
 */
const OPENINGS = [
  "قاعة أمسية أحلى الليالي", "قهوجي و2 صبابين", "طبخ 5 ذبايح",
  "تصوير الرجال · فوتو وفيديو", "تصوير الرجال · بث مباشر", "تصوير الرجال · فوتو",
  "ركن بخور وعود فاخر · قسم الرجال", "ركن بخور وعود فاخر · قسم النساء", "ركن بخور وعود · قسم الرجال", "ركن بخور وعود · قسم النساء",
  "فرقة 10 أشخاص", "فرقة 14 شخص", "مرسيدس جي كلاس", "3 مقدمات ضيافة", "بوفيه النساء",
  "تصوير النساء · يوم كامل 8 ساعات", "تصوير النساء · 3 ساعات", "تصوير النساء · 5 ساعات",
  "كشاف متابعة الزفتين", "كشاف متابعة الزفة", "العرض التسويقي + تصوير جوال 6 ساعات",
  "Amsiyat Ahla Al-Layali Hall", "Coffee maker and 2 servers", "Cooking 5 sheep",
  "Men's photography · photo and video", "Men's photography · live stream", "Men's photography · photo",
  "Premium incense and oud corner · men's section", "Premium incense and oud corner · women's section", "Incense and oud corner · men's section", "Incense and oud corner · women's section",
  "Band of 10", "Band of 14", "Mercedes G-Class", "3 hospitality hostesses", "Women's buffet",
  "Women's photography · full day", "Women's photography · 3 hours", "Women's photography · 5 hours",
  "Follow spotlight for both zaffas", "Zaffa follow spotlight", "Promo reel + 6 hours of phone filming",
].sort((a, b) => b.length - a.length);
const DECOR = /^(تنسيق «[^»]+» كامل|Full "[^"]+" decor)/;
export function splitLine(text: string): { name: string; detail: string } {
  const opening = DECOR.exec(text)?.[0] ?? OPENINGS.find(o => text.startsWith(o));
  if (!opening) return { name: text, detail: "" };
  return { name: opening, detail: text.slice(opening.length).replace(/^[\s·:,]+/, "") };
}
