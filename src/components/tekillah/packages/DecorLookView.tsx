import { useEffect, useRef, useState } from "react";
import { Box, ChevronLeft, ChevronRight } from "lucide-react";
import { LOOK_PIECES, STUDIO_FROM_PACKAGE, dotPosition, lookImage, type DecorLook } from "@/design/decorLooks";

/** Decor side of the package window: the full scene with numbered stops, the look's colours, the three looks of the section and the detail strip. */
export function DecorLookView({ look, looks, onPick, ar, onStudio, saved }: { look: DecorLook; looks: DecorLook[]; onPick: (id: string) => void; ar: boolean; onStudio?: (pieces: (typeof LOOK_PIECES)[keyof typeof LOOK_PIECES]) => void; saved?: string | null }) {
  const tx = (a: string, e: string) => (ar ? a : e);
  const [at, setAt] = useState(0);
  useEffect(() => { setAt(0); }, [look.id]);
  // The details sit in one row that slides sideways, as in the approved model: the chosen one is brought into view, and sliding by hand moves the choice.
  const row = useRef<HTMLDivElement>(null); const byHand = useRef(false); const first = useRef(true);
  useEffect(() => {
    const c = row.current; const el = c?.children[at] as HTMLElement | undefined;
    if (first.current) { first.current = false; return; }
    if (!c || !el || byHand.current) { byHand.current = false; return; }
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    c.scrollTo({ left: c.scrollLeft + (el.getBoundingClientRect().left - c.getBoundingClientRect().left) + (ar ? el.offsetWidth - c.clientWidth : 0), behavior: calm ? "auto" : "smooth" });
  }, [at, look.id, ar]);
  const settle = useRef<number>();
  const onSlide = () => { window.clearTimeout(settle.current); settle.current = window.setTimeout(() => {
    const c = row.current; if (!c) return; const edge = ar ? c.getBoundingClientRect().right : c.getBoundingClientRect().left;
    let best = 0, gap = Infinity; Array.from(c.children).forEach((k, i) => { const r = k.getBoundingClientRect(); const d = Math.abs((ar ? r.right : r.left) - edge); if (d < gap) { gap = d; best = i; } });
    setAt(cur => { if (cur !== best) byHand.current = true; return best; });
  }, 120); };
  useEffect(() => () => window.clearTimeout(settle.current), []);
  const total = look.stops.length;
  const move = (by: number) => setAt(i => (i + by + total) % total);
  const lookName = tx(look.name, look.nameEn);
  const Prev = ar ? ChevronRight : ChevronLeft; const Next = ar ? ChevronLeft : ChevronRight;
  return <div className="dlk">
    <div className="dlk-scene"><img key={look.id} {...lookImage.scene(look.id)} alt={tx(`تنسيق ${look.name}`, `${look.nameEn} decor`)} decoding="async" />
      {look.stops.map((s, i) => { const place = dotPosition(look, s); return place && <button key={s.file} type="button" className={`dlk-dot${i === at ? " on" : ""}`} style={place} aria-pressed={i === at} aria-label={`${i + 1}: ${tx(...s.title)}`} onClick={() => setAt(i)}>{i + 1}</button>; })}</div>
    <div className="dlk-caption"><h3>{tx(`تنسيق ${look.name}`, `${look.nameEn} decor`)}</h3><span className="dlk-colors" aria-hidden="true">{look.colors.map(c => <i key={c} style={{ background: c }} />)}</span>
      <span className="dlk-arrows"><button type="button" aria-label={tx("التفصيلة السابقة", "Previous detail")} onClick={() => move(-1)}><Prev aria-hidden="true" /></button><button type="button" aria-label={tx("التفصيلة التالية", "Next detail")} onClick={() => move(1)}><Next aria-hidden="true" /></button></span></div>
    <div className="dlk-switch"><span id="dlk-switch-label">{tx("غيّر الطابع:", "Change the look:")}</span>
      <div className="dlk-chips" role="group" aria-labelledby="dlk-switch-label">{looks.map(l => <button key={l.id} type="button" className={l.id === look.id ? "on" : ""} aria-pressed={l.id === look.id} onClick={() => onPick(l.id)}><img {...lookImage.cover(l.id)} alt="" loading="lazy" decoding="async" />{tx(l.name, l.nameEn)}</button>)}</div>
      {STUDIO_FROM_PACKAGE && onStudio && <button type="button" className="dlk-studio" onClick={() => onStudio(LOOK_PIECES[look.family])}><Box aria-hidden="true" />{tx("خصّص الألوان وشوفه 3D", "Customise colours in 3D")}</button>}
      {saved && <span className="tkz-saved" role="status"><b>{tx("تنسيقك محفوظ: ", "Your decor is saved: ")}</b>{saved}</span>}</div>
    <div className="dlk-ls" ref={row} onScroll={onSlide} role="group" aria-label={tx("تفاصيل التنسيق", "Decor details")} tabIndex={0}
      onKeyDown={e => { if (e.key === "ArrowLeft") { e.preventDefault(); move(ar ? 1 : -1); } else if (e.key === "ArrowRight") { e.preventDefault(); move(ar ? -1 : 1); } }}>
      {look.stops.map((s, i) => <article key={`${look.id}-${s.file}`} className="dlk-st" aria-current={i === at ? "true" : undefined}>
        <img {...lookImage.stop(look.id, s.file)} alt={`${lookName}: ${tx(...s.title)}`} loading="lazy" decoding="async" />
        <div><small>{tx(`${i + 1} من ${total}`, `${i + 1} of ${total}`)}</small><b>{tx(...s.title)}</b></div></article>)}</div>
    <small className="dlk-note">{tx("صور توضيحية للتنسيق، وتنفيذه يكون بنفس الروح والألوان.", "Illustrative photos of the decor. It is carried out in the same spirit and colours.")}</small>
  </div>;
}
