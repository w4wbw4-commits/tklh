import i18n from "@/i18n";

/** Inline bilingual text: Arabic first, English second. Follows the active language. */
export const L = (ar: string, en: string) => (i18n.language?.startsWith("ar") ? ar : en);
