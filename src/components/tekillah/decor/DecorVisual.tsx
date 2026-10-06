import { CATALOG } from "@/data/tklhCatalog";
import { COL, visSVG, type Studio } from "@/lib/decorStudio";
export function DecorVisual({ studio }: { studio: Studio }) {
  // Only our typed, locally generated reference markup is rendered, never user notes.
  return <div className="decor-visual" dangerouslySetInnerHTML={{ __html: visSVG(studio, CATALOG.decor.find(k => k.id === studio.base)) }} />;
}
export function DecorColors({ studio }: { studio: Studio }) {
  return <div className="decor-color-dots">{studio.flowers.map(c => <span key={c} className={`decor-swatch color-${c}`} title={COL[c].n} />)}</div>;
}
