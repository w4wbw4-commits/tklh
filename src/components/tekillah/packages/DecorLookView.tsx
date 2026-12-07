import { useEffect, useState } from "react";
import { Box, ChevronLeft, ChevronRight } from "lucide-react";
import { LOOK_PIECES, STUDIO_FROM_PACKAGE, dotPosition, lookImage, type DecorLook } from "@/design/decorLooks";

/** Decor side of the package window: the full scene with numbered stops, the look's colours, the three looks of the section and the detail strip. */
export function DecorLookView({ look, looks, onPick, ar, onStudio, saved }: { look: DecorLook; looks: DecorLook[]; onPick: (id: string) => void; ar: boolean; onStudio?: (pieces: (typeof LOOK_PIECES)[keyof typeof LOOK_PIECES]) => void; saved?: string | null }) {
  const tx = (a: string, e: string) => (ar ? a : e);
  const [at, setAt] = useState(0);
  useEffect(() => { setAt(0); }, [look.id]);
  const total = look.stops.length; const stop = look.stops[at] ?? look.stops[0];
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
    <div className="dlk-stop" aria-live="polite"><img key={`${look.id}-${stop.file}`} {...lookImage.stop(look.id, stop.file)} alt={`${lookName}: ${tx(...stop.title)}`} loading="lazy" decoding="async" />
      <div><small>{tx(`${at + 1} من ${total}`, `${at + 1} of ${total}`)}</small><strong>{tx(...stop.title)}</strong></div></div>
    <div className="dlk-strip" role="group" aria-label={tx("تفاصيل التنسيق", "Decor details")}>{look.stops.map((s, i) => <button key={s.file} type="button" className={i === at ? "on" : ""} aria-pressed={i === at} aria-label={`${i + 1}: ${tx(...s.title)}`} onClick={() => setAt(i)}><img {...lookImage.stop(look.id, s.file)} alt="" loading="lazy" decoding="async" /></button>)}</div>
  </div>;
}
