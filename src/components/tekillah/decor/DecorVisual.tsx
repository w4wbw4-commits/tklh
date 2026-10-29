import { CATALOG } from "@/data/tklhCatalog";
import { COL, visSVG, type Studio } from "@/lib/decorStudio";
import { resolveDesign } from "@/lib/decor";
import { Scene2D } from "./studio/Scene2D";

export function DecorVisual({ studio, design }: { studio: Studio; design?: unknown }) {
  // A saved V2 design that still matches the V1 view is drawn with the layered editor renderer.
  if (design) return <div className="decor-visual"><Scene2D design={resolveDesign(studio, design)} /></div>;
  // Only our typed, locally generated reference markup is rendered, never user notes.
  return <div className="decor-visual" dangerouslySetInnerHTML={{ __html: visSVG(studio, CATALOG.decor.find(k => k.id === studio.base)) }} />;
}
export function DecorColors({ studio }: { studio: Studio }) {
  return <div className="decor-color-dots">{studio.flowers.map(c => <span key={c} className={`decor-swatch color-${c}`} title={COL[c].n} />)}</div>;
}
