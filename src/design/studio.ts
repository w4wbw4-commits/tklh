// Phase 4: display data for «صمّم تنسيقك», the three-piece view of the decor studio.
// Labels, palettes and colours only. No price lives here: prices are read from the approved price file.
import type { Pair } from "@/design/store";

export const PIECE_KINDS = ["kosha", "entrance", "table"] as const;
export type PieceKind = (typeof PIECE_KINDS)[number];
export const PIECE_NAMES: Record<PieceKind, Pair> = { kosha: ["الكوشة", "Kosha"], entrance: ["المدخل", "Entrance"], table: ["طاولة الاستقبال", "Reception table"] };

/** Colour keys shared by the palettes, the catalog's flower colours and the 3D view. */
export const STUDIO_HEX = {
  white: "#F4F1EA", ivory: "#EFE4CC", blush: "#F2D3D9", powder: "#DDB2BA", pink: "#E59AAE", peach: "#F1B184", champagne: "#DCC5A2", fuchsia: "#C04A84",
  red: "#A3243A", burgundy: "#62203A", purple: "#A68BC6", green: "#6E8A5A", blue: "#93B2D6", beige: "#E2D2B5", nude: "#E4C2B2", gray: "#BDB6AA",
  gold: "#C9A86A", wood: "#8A5E3C", black: "#2A2926", sage: "#A9B59E",
} as const;
export type StudioColour = keyof typeof STUDIO_HEX;
/** Catalog colours that count as flower colours when the palette is «مثل الصورة». */
export const FLOWER_COLOURS: StudioColour[] = ["white", "ivory", "blush", "powder", "pink", "peach", "champagne", "fuchsia", "red", "burgundy", "purple", "green", "blue"];

export const PALETTES = [
  { key: "photo", name: ["مثل الصورة", "Like the photo"] as Pair, colours: null },
  { key: "white", name: ["أبيض ناعم", "Soft white"] as Pair, colours: ["white", "ivory", "green"] },
  { key: "blush", name: ["وردي بودري", "Powder pink"] as Pair, colours: ["blush", "powder", "white"] },
  { key: "royal", name: ["عنابي ملكي", "Royal burgundy"] as Pair, colours: ["burgundy", "red", "blush"] },
  { key: "peach", name: ["خوخي دافي", "Warm peach"] as Pair, colours: ["peach", "champagne", "ivory"] },
  { key: "lilac", name: ["ليلكي هادي", "Calm lilac"] as Pair, colours: ["purple", "white", "blush"] },
] as const satisfies readonly { key: string; name: Pair; colours: readonly StudioColour[] | null }[];
export type PaletteKey = (typeof PALETTES)[number]["key"];

export const DENSITIES = [["soft", ["ناعم", "Soft"]], ["mid", ["متوسط", "Medium"]], ["full", ["مليان", "Full"]]] as const satisfies readonly (readonly [string, Pair])[];
export type DensityKey = (typeof DENSITIES)[number][0];
export const LIGHTS = [["warm", ["دافية", "Warm"]], ["white", ["بيضاء", "White"]], ["dim", ["خافتة", "Dim"]]] as const satisfies readonly (readonly [string, Pair])[];
export type LightKey = (typeof LIGHTS)[number][0];

export type BaseKey = "sofa" | "back" | "top";
/** The one colour decision of each piece. `short` is how it reads inside a detail line («الكنب بيج»). */
export const PIECE_BASE: Record<PieceKind, { key: BaseKey; title: Pair; short: Pair; options: readonly StudioColour[] }> = {
  kosha: { key: "sofa", title: ["لون الكنب", "Sofa colour"], short: ["الكنب", "sofa"], options: ["white", "beige", "nude", "gray"] },
  entrance: { key: "back", title: ["لون الخلفية", "Backdrop colour"], short: ["الخلفية", "backdrop"], options: ["white", "beige", "blush", "sage"] },
  table: { key: "top", title: ["سطح الطاولة", "Table top"], short: ["سطح الطاولة", "table top"], options: ["white", "gold", "wood", "black"] },
};
export const COLOUR_NAMES: Partial<Record<StudioColour, Pair>> = {
  white: ["أبيض", "White"], beige: ["بيج", "Beige"], nude: ["نود", "Nude"], gray: ["رمادي", "Grey"], blush: ["وردي فاتح", "Light pink"],
  sage: ["سيج", "Sage"], gold: ["ذهبي", "Gold"], wood: ["خشبي", "Wood"], black: ["أسود", "Black"],
};
