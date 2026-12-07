import { CATALOG, type DecorItem } from "@/data/tklhCatalog";
import { V2 } from "@/data/tklhCatalog.v2";
import { DECOR_SUB_NAMES, type Pair } from "@/design/store";
import {
  COLOUR_NAMES, DENSITIES, FLOWER_COLOURS, LIGHTS, PALETTES, PIECE_BASE, PIECE_KINDS, STUDIO_HEX,
  type BaseKey, type DensityKey, type LightKey, type PaletteKey, type PieceKind, type StudioColour,
} from "@/design/studio";

/**
 * «صمّم تنسيقك»: the kosha, the entrance and the reception table with four simple decisions
 * (flower palette, how much flowers, one colour per piece, the light). Pure data, no prices of its own:
 * a piece's price is always read from the price file by whoever shows it.
 */
export interface PieceDesign {
  ids: Partial<Record<PieceKind, string>>;
  pal: PaletteKey; dens: DensityKey; light: LightKey;
  base: Record<BaseKey, StudioColour>;
  /** The package look the design was made for (package window only). */
  look?: string;
}
export const DEFAULT_DESIGN: PieceDesign = { ids: {}, pal: "photo", dens: "mid", light: "warm", base: { sofa: "white", back: "white", top: "white" } };

export const isPieceKind = (kind: string): kind is PieceKind => (PIECE_KINDS as readonly string[]).includes(kind);
export const findPiece = (id?: string | null): DecorItem | undefined => (id ? CATALOG.decor.find(d => d.id === id && isPieceKind(d.kind)) : undefined);
export const pieceName = (x: DecorItem): Pair => [`${DECOR_SUB_NAMES[x.kind].one[0]} ${x.code}`, `${DECOR_SUB_NAMES[x.kind].one[1]} ${x.code}`];
export const chosenKinds = (d: PieceDesign) => PIECE_KINDS.filter(k => findPiece(d.ids[k]));
/** Store saves never add a kosha when the order already includes one in a package. */
export const orderPieceKinds = (d: PieceDesign, koshaIncluded: boolean) => chosenKinds(d).filter(k => !koshaIncluded || k !== "kosha");

/** The entrance or table that completes a kosha of this class, as the price file lists it. */
export function completeFor(kind: PieceKind, koshaId: string | undefined, list: DecorItem[]): string | undefined {
  const cls = findPiece(koshaId)?.cls ?? "B";
  const match = V2.completeByClass[cls].find(id => findPiece(id)?.kind === kind);
  return match ?? list[0]?.id;
}

/** The (up to three) flower colours the design paints with; «مثل الصورة» reads them from the piece itself. */
export function flowerColours(d: PieceDesign, item?: DecorItem): StudioColour[] {
  const pal = PALETTES.find(p => p.key === d.pal);
  if (pal?.colours) return [...pal.colours];
  const own = (item?.colors ?? []).filter((c): c is StudioColour => (FLOWER_COLOURS as string[]).includes(c)).slice(0, 3);
  return own.length ? own : ["white", "blush"];
}

const pick = (rows: readonly (readonly [string, Pair])[], key: string): Pair => rows.find(r => r[0] === key)?.[1] ?? ["", ""];
const palName = (d: PieceDesign): Pair => PALETTES.find(p => p.key === d.pal)?.name ?? PALETTES[0].name;
const baseText = (kind: PieceKind, d: PieceDesign): Pair => {
  const b = PIECE_BASE[kind]; const c = COLOUR_NAMES[d.base[b.key]] ?? ["", ""];
  return [`${b.short[0]} ${c[0]}`, `${c[1]} ${b.short[1]}`];
};
/** «ورد وردي بودري · متوسط · إضاءة دافية» */
export const designNote = (d: PieceDesign): Pair => {
  const p = palName(d); const n = pick(DENSITIES, d.dens); const l = pick(LIGHTS, d.light);
  return [`ورد ${p[0]} · ${n[0]} · إضاءة ${l[0]}`, `${p[1]} flowers · ${n[1]} · ${l[1]} light`];
};
/** Detail line of one piece in the order: «الكنب بيج · ورد وردي بودري · متوسط · إضاءة دافية». */
export const pieceDetail = (kind: PieceKind, d: PieceDesign): Pair => { const b = baseText(kind, d); const n = designNote(d); return [`${b[0]} · ${n[0]}`, `${b[1]} · ${n[1]}`]; };
/** The whole design in one line, for the package line and the coordinator message. */
export function designSummary(d: PieceDesign): Pair {
  const parts = chosenKinds(d).map(k => { const name = pieceName(findPiece(d.ids[k]) as DecorItem); const b = baseText(k, d); return [`${name[0]} (${b[0]})`, `${name[1]} (${b[1]})`] as Pair; });
  const n = designNote(d);
  return [[...parts.map(p => p[0]), n[0]].join(" · "), [...parts.map(p => p[1]), n[1]].join(" · ")];
}

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(value as T) ? (value as T) : fallback);
/** Reads a stored design, keeping only known values and pieces that still exist. Returns null when it is not a design. */
export function parsePieceDesign(raw: unknown): PieceDesign | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<PieceDesign>; const base = (r.base ?? {}) as Partial<Record<BaseKey, unknown>>; const ids: PieceDesign["ids"] = {};
  for (const k of PIECE_KINDS) { const x = findPiece(typeof r.ids?.[k] === "string" ? r.ids[k] : undefined); if (x?.kind === k) ids[k] = x.id; }
  const colour = (kind: PieceKind) => oneOf(base[PIECE_BASE[kind].key], PIECE_BASE[kind].options, "white");
  return {
    ids, pal: oneOf(r.pal, PALETTES.map(p => p.key), "photo"), dens: oneOf(r.dens, DENSITIES.map(x => x[0]), "mid"), light: oneOf(r.light, LIGHTS.map(x => x[0]), "warm"),
    base: { sofa: colour("kosha"), back: colour("entrance"), top: colour("table") },
    ...(typeof r.look === "string" ? { look: r.look.slice(0, 8) } : {}),
  };
}
export const hexOf = (c: StudioColour) => STUDIO_HEX[c];
