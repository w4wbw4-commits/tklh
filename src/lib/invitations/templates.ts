/**
 * Invitation template catalogue — the 15 imported designs (renamed for TKLH,
 * drawn by their own page through the TKLH bridge) plus 4 exclusive Saudi
 * designs drawn by the TKLH renderer.
 */
export type OpeningKind =
  | "envelope" // envelope flap opens
  | "seal" // wax seal breaks
  | "curtain" // two curtains slide apart
  | "box" // ribbon box lid lifts
  | "gate" // two gate doors swing
  | "bisht" // gold-trimmed cloak panels part
  | "mirror"; // shimmer sweep reveals

export type MotifKind =
  | "feather"
  | "monogram"
  | "lines"
  | "ribbon"
  | "keyhole"
  | "crystal"
  | "lace"
  | "hearts"
  | "candles"
  | "pearls"
  | "flowers"
  | "stars"
  | "butterflies"
  | "gold-trim"
  | "embroidery"
  | "najdi"
  | "sadu";

export type TemplateCategory = "wedding" | "men" | "women" | "celebration";

export interface InvitationTemplate {
  id: string;
  /** imported design (owner-licensed): page in public/invite-templates/<ref>.html */
  ref?: string;
  number: number;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  category: TemplateCategory;
  saudi: boolean;
  opening: OpeningKind;
  motif: MotifKind;
  palette: {
    bg: string; // page background
    surface: string; // card surface
    ink: string; // main text
    accent: string; // gold / highlight
    soft: string; // secondary text
    cover: string; // opening cover colour
  };
  fontDisplay: "serif" | "kufi" | "naskh" | "sans";
}

export const INVITATION_TEMPLATES: InvitationTemplate[] = [
  { id: "white-swan", ref: "opaline", number: 1, nameAr: "نقاء البجعة", nameEn: "White Swan", descriptionAr: "ريش بلون الحليب ونقش بارز بلا حبر", category: "wedding", saudi: false, opening: "envelope", motif: "feather", fontDisplay: "serif",
    palette: { bg: "#f7f3ec", surface: "#fffdf8", ink: "#3b3a36", accent: "#b9a77f", soft: "#8a857a", cover: "#efe8dc" } },
  { id: "royal-monogram", ref: "vows", number: 2, nameAr: "المونوغرام الملكي", nameEn: "Monogramme", descriptionAr: "ورنيش أحمر ومونوغرام ذهبي ومخمل", category: "wedding", saudi: false, opening: "seal", motif: "monogram", fontDisplay: "serif",
    palette: { bg: "#f3ece1", surface: "#fbf6ee", ink: "#4a1d1f", accent: "#b48a3c", soft: "#7d5a4a", cover: "#7a1f24" } },
  { id: "silver-show", ref: "the-show", number: 3, nameAr: "المودرن الفضي", nameEn: "The Show", descriptionAr: "فضة وحروف بلا زخرفة واحدة", category: "wedding", saudi: false, opening: "curtain", motif: "lines", fontDisplay: "sans",
    palette: { bg: "#e9e9e7", surface: "#f6f6f4", ink: "#1b1b1b", accent: "#9a9a98", soft: "#5d5d5b", cover: "#c9c9c6" } },
  { id: "velvet-box", ref: "carmin", number: 4, nameAr: "الصندوق المخملي", nameEn: "Velvet Box", descriptionAr: "مخمل وشريط، كعلبة في داخلها هدية", category: "wedding", saudi: false, opening: "box", motif: "ribbon", fontDisplay: "serif",
    palette: { bg: "#5b0f17", surface: "#6d1520", ink: "#f6e7d6", accent: "#d9b26a", soft: "#e2c6b0", cover: "#7d1824" } },
  { id: "black-gold-soiree", ref: "soiree", number: 5, nameAr: "سواريه الذهب الأسود", nameEn: "Soirée", descriptionAr: "مخمل وذهب ونظرة من ثقب الباب", category: "celebration", saudi: false, opening: "gate", motif: "keyhole", fontDisplay: "serif",
    palette: { bg: "#0f0e0c", surface: "#1a1814", ink: "#f2e6cc", accent: "#c9a45a", soft: "#a89a7c", cover: "#16140f" } },
  { id: "crystal-mirror", ref: "the-mirror", number: 6, nameAr: "المرآة الكريستالية", nameEn: "The Mirror", descriptionAr: "حرير وظرف مخملي وعيد ميلاد على ضوء الشموع", category: "celebration", saudi: false, opening: "mirror", motif: "crystal", fontDisplay: "serif",
    palette: { bg: "#eef0f2", surface: "#fbfcfd", ink: "#2c3440", accent: "#9fb0c2", soft: "#66717f", cover: "#d7dde4" } },
  { id: "bordeaux-lace", ref: "bordeaux-lace", number: 7, nameAr: "دانتيل البوردو", nameEn: "Bordeaux Lace", descriptionAr: "مخمل خمري ودانتيل ناعم", category: "wedding", saudi: false, opening: "envelope", motif: "lace", fontDisplay: "serif",
    palette: { bg: "#3e0c14", surface: "#4d111b", ink: "#f4e4dc", accent: "#e3c3a4", soft: "#d1a9a0", cover: "#5a1420" } },
  { id: "love-story", ref: "love-simulator", number: 8, nameAr: "حكاية حب", nameEn: "Love Story", descriptionAr: "قصة حب مرحة بألوان الباستيل", category: "wedding", saudi: false, opening: "envelope", motif: "hearts", fontDisplay: "sans",
    palette: { bg: "#fdf0f2", surface: "#fffafb", ink: "#5a4a63", accent: "#f2a7b8", soft: "#8f7f98", cover: "#cfe8e2" } },
  { id: "velvet-curtain", ref: "behind-the-curtain", number: 9, nameAr: "الستار المخملي", nameEn: "Velvet Curtain", descriptionAr: "شموع وأقنعة وافتتاح مسرحي", category: "wedding", saudi: false, opening: "curtain", motif: "candles", fontDisplay: "serif",
    palette: { bg: "#1c1c1f", surface: "#26262a", ink: "#ece6dc", accent: "#b8a27a", soft: "#9a948a", cover: "#3a3a40" } },
  { id: "scarlet-pearl", ref: "scarlet-soiree", number: 10, nameAr: "اللؤلؤ القرمزي", nameEn: "Scarlet Pearl", descriptionAr: "رومانسية قرمزية ولآلئ ورسالة تتفتح", category: "wedding", saudi: false, opening: "seal", motif: "pearls", fontDisplay: "serif",
    palette: { bg: "#fbf4ef", surface: "#fffaf6", ink: "#7d1023", accent: "#c8203a", soft: "#9a5a63", cover: "#a3142c" } },
  { id: "ruby-hour", ref: "ruby-hour", number: 11, nameAr: "ساعة الياقوت", nameEn: "Ruby Hour", descriptionAr: "بريق وستائر ياقوتية وضوء الشموع", category: "wedding", saudi: false, opening: "curtain", motif: "candles", fontDisplay: "serif",
    palette: { bg: "#2a0710", surface: "#3a0b17", ink: "#fbe3e0", accent: "#e8b04f", soft: "#d8a3a3", cover: "#8e1028" } },
  { id: "pastel-blossom", ref: "mis-xv", number: 12, nameAr: "زهر الباستيل", nameEn: "Pastel Blossom", descriptionAr: "عيد الميلاد الخامس عشر بالوردي والباستيل", category: "celebration", saudi: false, opening: "envelope", motif: "flowers", fontDisplay: "serif",
    palette: { bg: "#fff1f4", surface: "#fffafb", ink: "#7a3a55", accent: "#e79ab3", soft: "#a5788b", cover: "#f6c9d6" } },
  { id: "azure-night", ref: "azure-birthday", number: 13, nameAr: "الأزرق اللازوردي", nameEn: "Azure", descriptionAr: "بريق أزرق وأمسية بجانب البحيرة", category: "celebration", saudi: false, opening: "mirror", motif: "stars", fontDisplay: "serif",
    palette: { bg: "#0d2140", surface: "#13294d", ink: "#e6eefb", accent: "#9cc3ff", soft: "#9fb3cf", cover: "#1a3766" } },
  { id: "starlight", ref: "starlight-vows", number: 14, nameAr: "بريق النجوم", nameEn: "Starlight", descriptionAr: "زفاف بين النجوم والفراشات المضيئة", category: "wedding", saudi: false, opening: "gate", motif: "butterflies", fontDisplay: "serif",
    palette: { bg: "#0b1026", surface: "#121a38", ink: "#eef0ff", accent: "#e9d48a", soft: "#a7adcf", cover: "#1b2350" } },
  { id: "candlelight", ref: "candlelight", number: 15, nameAr: "ضوء الشموع الدافئ", nameEn: "Candlelight", descriptionAr: "مخمل خمري وعيد ميلاد على ضوء الشموع", category: "celebration", saudi: false, opening: "box", motif: "candles", fontDisplay: "serif",
    palette: { bg: "#3a1410", surface: "#4a1b15", ink: "#fbe9d2", accent: "#f1b35b", soft: "#d9b39a", cover: "#5a2018" } },
  // ── TKLH exclusive Saudi designs ──
  { id: "royal-bisht", number: 16, nameAr: "البشت الملكي", nameEn: "Royal Bisht", descriptionAr: "قصب مذهب يحاكي فتح البشت مع خط عربي مهيب", category: "men", saudi: true, opening: "bisht", motif: "gold-trim", fontDisplay: "kufi",
    palette: { bg: "#0e0d0b", surface: "#171511", ink: "#f3e7c9", accent: "#c9a14a", soft: "#a8977a", cover: "#1a1813" } },
  { id: "velvet-abaya", number: 17, nameAr: "المخمل والعباية المطرزة", nameEn: "Embroidered Abaya", descriptionAr: "كحلي ليلي وتطريز كريستالي ومظروف مجوهرات", category: "women", saudi: true, opening: "envelope", motif: "embroidery", fontDisplay: "naskh",
    palette: { bg: "#0f1a2e", surface: "#16233d", ink: "#f1ead9", accent: "#d8c08a", soft: "#a9b2c4", cover: "#1d2c4c" } },
  { id: "lavender-najdi", number: 18, nameAr: "الخزامى والنجدية المعاصرة", nameEn: "Lavender Najdi", descriptionAr: "بنفسجي الخزامى ونقوش نجدية مجردة", category: "wedding", saudi: true, opening: "gate", motif: "najdi", fontDisplay: "naskh",
    palette: { bg: "#f4f0f7", surface: "#fcfaff", ink: "#3f2f55", accent: "#9d84bf", soft: "#7a6c8c", cover: "#d9cce8" } },
  { id: "sadu-gold", number: 19, nameAr: "السدو والذهب التراثي", nameEn: "Sadu & Gold", descriptionAr: "خطوط السدو بدرجات الأرض والذهب للملكة والحناء", category: "women", saudi: true, opening: "seal", motif: "sadu", fontDisplay: "kufi",
    palette: { bg: "#f3e9da", surface: "#fbf4e8", ink: "#4a2a18", accent: "#a8322a", soft: "#7d5b45", cover: "#6b2b1c" } },
];

export const getTemplate = (id: string): InvitationTemplate =>
  INVITATION_TEMPLATES.find((t) => t.id === id) ?? INVITATION_TEMPLATES[0];

/** Readable text colour on top of a template's cover colour. */
export const coverInk = (t: InvitationTemplate) => {
  const h = t.palette.cover.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? t.palette.ink : "#fbf5ea";
};

export const CATEGORY_LABELS: Record<TemplateCategory | "all" | "saudi", string> = {
  all: "الكل",
  saudi: "طابع سعودي",
  wedding: "زفاف",
  men: "رجال",
  women: "نساء",
  celebration: "مناسبات",
};

export const FONT_STACK: Record<InvitationTemplate["fontDisplay"], string> = {
  serif: "'Thmanyah Serif Display', 'Amiri', Georgia, serif",
  kufi: "'Reem Kufi', 'Thmanyah Serif Display', serif",
  naskh: "'Amiri', 'Thmanyah Serif Display', serif",
  sans: "'Thmanyah Sans', system-ui, sans-serif",
};
