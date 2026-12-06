import type { Deal } from "@/data/tklhCatalog.v2";

/**
 * Decor looks shown in the package window. Pictures live in public/decor:
 * <id>-0 = full scene, <id>-c = cover, <id>-<n> = detail stop. `name` is the
 * look name exactly as the price file writes it; the decor price is never
 * read from here (it follows the package level).
 */
type Pair = [ar: string, en: string];
/** x / y: where the stop sits on the full scene, in percent; left out when the detail is not visible in the scene. */
export interface LookStop { file: number; title: Pair; x?: number; y?: number }
export type LookFamily = "soft" | "royal" | "arches";
export interface DecorLook { id: string; name: string; nameEn: string; family: LookFamily; colors: string[]; aspect: number; stops: LookStop[] }

const KOSHA: Pair = ["الكوشة", "Kosha"];
const CEILING: Pair = ["تعليقة السقف", "Ceiling piece"];
const TABLE_FLOWERS: Pair = ["ورد الطاولات", "Table flowers"];
const SEATING: Pair = ["جلسات الضيوف", "Guest seating"];
const CAKE: Pair = ["طاولة الكيك", "Cake table"];
const WALL: Pair = ["الجدارية", "Wall relief"];

export const DECOR_LOOKS: DecorLook[] = [
  { id: "d6", name: "دوائر الموف", nameEn: "Mauve Circles", family: "soft", colors: ["#B79AA6", "#EADFD6", "#E7A9B8", "#6B2C3C"], aspect: 1114 / 714, stops: [
    { file: 1, title: CAKE }, { file: 2, title: ["طاولة الورد", "Flower table"] }, { file: 3, title: KOSHA, x: 52, y: 58 },
    { file: 4, title: TABLE_FLOWERS, x: 18, y: 70 }, { file: 5, title: CEILING, x: 47, y: 13 }, { file: 6, title: ["ألواح الدوائر", "Circle panels"], x: 19, y: 40 } ] },
  { id: "d2", name: "مصابيح العنّاب", nameEn: "Jujube Lanterns", family: "royal", colors: ["#7A3B3B", "#EDE6DA", "#C98C9B", "#5A1F2B"], aspect: 1134 / 735, stops: [
    { file: 1, title: ["المصابيح", "Lanterns"], x: 93, y: 40 }, { file: 2, title: WALL, x: 37, y: 42 }, { file: 3, title: TABLE_FLOWERS, x: 17, y: 74 },
    { file: 4, title: CAKE }, { file: 5, title: SEATING, x: 88, y: 72 }, { file: 6, title: CEILING, x: 50, y: 12 } ] },
  { id: "d7", name: "أقواس العاج", nameEn: "Ivory Arches", family: "arches", colors: ["#F1EADF", "#E8CFCB", "#D9C6A8"], aspect: 911 / 648, stops: [
    { file: 1, title: KOSHA, x: 50, y: 56 }, { file: 2, title: ["القوس", "Arch"], x: 44, y: 22 }, { file: 3, title: ["الثريا", "Chandelier"], x: 50, y: 34 },
    { file: 5, title: ["طاولات الضيوف", "Guest tables"], x: 93, y: 64 }, { file: 6, title: ["ورد الممر", "Aisle flowers"], x: 78, y: 80 } ] },
  { id: "d5", name: "سرب الطيور", nameEn: "Flock of Birds", family: "soft", colors: ["#D8C3A0", "#EFE8DC", "#C4677F", "#5A1F2B"], aspect: 1029 / 744, stops: [
    { file: 1, title: ["سرب الطيور", "Flock of birds"], x: 50, y: 14 }, { file: 2, title: WALL, x: 38, y: 42 }, { file: 3, title: KOSHA, x: 52, y: 58 },
    { file: 4, title: TABLE_FLOWERS, x: 22, y: 66 }, { file: 5, title: ["الممر", "Aisle"], x: 50, y: 84 } ] },
  { id: "d3", name: "ستائر الزيتون", nameEn: "Olive Drapes", family: "royal", colors: ["#5B5A3A", "#6B1E2B", "#EFE8DC", "#D7A3B0"], aspect: 1170 / 696, stops: [
    { file: 1, title: ["الستائر", "Drapes"], x: 50, y: 33 }, { file: 2, title: CEILING, x: 38, y: 12 }, { file: 3, title: KOSHA, x: 52, y: 52 },
    { file: 4, title: TABLE_FLOWERS, x: 15, y: 63 }, { file: 5, title: ["شموع الطاولات", "Table candles"], x: 92, y: 70 },
    { file: 6, title: ["درج الكوشة", "Kosha steps"], x: 52, y: 67 }, { file: 7, title: SEATING, x: 5, y: 66 } ] },
  { id: "d1", name: "فروع الورد", nameEn: "Rose Branches", family: "arches", colors: ["#B98A8A", "#E9DFD2", "#6E3B47", "#C2A27A"], aspect: 1600 / 900, stops: [
    { file: 1, title: ["جدارية الفروع", "Branch wall"], x: 50, y: 34 }, { file: 2, title: KOSHA, x: 50, y: 59 }, { file: 3, title: CEILING, x: 48, y: 9 },
    { file: 4, title: ["الأعمدة المخرّمة", "Lattice columns"], x: 23, y: 38 }, { file: 5, title: SEATING, x: 10, y: 68 }, { file: 6, title: ["طاولات الجلسات", "Side tables"], x: 22, y: 76 } ] },
];

/** The three looks offered per section, in display order. Men's packages have no decor looks. */
export const SECTION_LOOKS: Record<Deal["section"], string[]> = { men: [], women: ["d6", "d2", "d7"], both: ["d5", "d3", "d1"] };
export const looksOf = (section: Deal["section"]) => SECTION_LOOKS[section].map(id => DECOR_LOOKS.find(l => l.id === id) as DecorLook);
export const lookByName = (name?: string | null) => DECOR_LOOKS.find(l => l.name === name) ?? null;

/** Studio pieces pre-selected for each look family when the 3D studio opens from the package window. */
export const LOOK_PIECES: Record<LookFamily, { kosha: string; entrance: string; table: string }> = {
  soft: { kosha: "K-H23", entrance: "E-A116", table: "R-H1113" },
  royal: { kosha: "K-H19", entrance: "E-A113", table: "R-H1110" },
  arches: { kosha: "K-H20", entrance: "E-A110", table: "R-H1112" },
};
/** «خصّص الألوان وشوفه 3D» stays hidden until the Phase 4 studio is connected to the package window. */
export const STUDIO_FROM_PACKAGE = false;

export const lookLineName = (look: DecorLook): Pair => [`تنسيق «${look.name}» كامل`, `Full "${look.nameEn}" decor`];
export const lookImage = {
  scene: (id: string) => ({ src: `/decor/${id}-0.webp`, srcSet: `/decor/${id}-0-960.webp 960w, /decor/${id}-0.webp 1600w`, sizes: "(max-width: 900px) 100vw, 620px", width: 1600, height: 1067 }),
  cover: (id: string) => ({ src: `/decor/${id}-c.webp`, width: 480, height: 320 }),
  stop: (id: string, file: number) => ({ src: `/decor/${id}-${file}.webp`, width: 480, height: 360 }),
};
/** Scene pictures are cropped to 3:2; this moves a stop from picture percent to box percent, kept inside the frame. */
export function dotPosition(look: DecorLook, stop: LookStop): { left: string; top: string } | null {
  if (stop.x === undefined || stop.y === undefined) return null;
  const box = 3 / 2; let { x, y } = stop;
  if (look.aspect > box) x = (x - 50) / (box / look.aspect) + 50; else y = (y - 50) / (look.aspect / box) + 50;
  const keep = (v: number) => Math.min(94, Math.max(6, v));
  return { left: `${keep(x)}%`, top: `${keep(y)}%` };
}

/** Hand-and-card stage photos (public/stage): where the blank card sits in each 2:3 picture, as fractions [x, y, width, height]. */
export type StageSpot = "l" | "c" | "r";
export const STAGE_CARDS: Record<Deal["section"], Record<StageSpot, [number, number, number, number]>> = {
  both: { l: [0.308, 0.09, 0.458, 0.469], c: [0.267, 0.05, 0.462, 0.431], r: [0.185, 0.084, 0.482, 0.498] },
  men: { l: [0.315, 0.067, 0.45, 0.435], c: [0.268, 0.062, 0.451, 0.416], r: [0.211, 0.071, 0.489, 0.518] },
  women: { l: [0.309, 0.089, 0.479, 0.473], c: [0.247, 0.102, 0.503, 0.484], r: [0.251, 0.079, 0.477, 0.486] },
};
