import { useId, useRef, useState } from "react";
import { Check } from "lucide-react";
import { V2 } from "@/data/tklhCatalog.v2";
import { carPhotos, CAR_PHOTO_SIZE, CAR_THUMB_SIZE } from "@/design/carPhotos";
import { CAR_MAX_DAYS, carBody, type CarBody } from "@/design/store";
import { catOf, daysText, idOf } from "@/lib/order/order";
import { num } from "@/lib/tklhPackages";
import { useOrder } from "./OrderContext";
import { Money, Step, useTx } from "./parts";

// One side-view drawing per body type for cars that have no photos yet; the paint takes the chosen colour.
const BODY: Record<CarBody, string> = {
  sedan: "M40 170L40 150Q45 128 90 122L190 112Q230 76 300 72L390 74Q430 78 470 112L540 122Q565 128 568 150L568 172Q566 180 556 180L520 180A42 42 0 0 0 436 180L184 180A42 42 0 0 0 100 180L52 180Q40 180 40 170Z",
  suv: "M36 172L36 130Q38 112 70 108L120 104L170 62Q180 54 200 54L470 54Q490 54 500 66L540 104Q566 108 570 128L570 172Q568 182 556 182L522 182A44 44 0 0 0 434 182L182 182A44 44 0 0 0 94 182L48 182Q36 182 36 172Z",
  box: "M40 172L40 116Q40 104 54 102L118 100L132 50Q134 42 144 42L462 42Q472 42 474 50L486 100L548 102Q562 104 562 116L562 172Q562 182 550 182L520 182A42 42 0 0 0 436 182L176 182A42 42 0 0 0 92 182L52 182Q40 182 40 172Z",
  pickup: "M30 172L30 128Q32 114 60 110L130 106L180 64Q188 58 202 58L330 58Q344 58 348 70L356 106L572 106L572 172Q572 182 560 182L520 182A42 42 0 0 0 436 182L178 182A42 42 0 0 0 94 182L42 182Q30 182 30 172Z",
};
const GLASS: Record<CarBody, [string, string, number, number, number, number]> = {
  sedan: ["M205 114Q240 84 300 82L340 82L340 114Z", "M352 82L388 82Q424 86 455 114L352 114Z", 142, 478, 180, 36],
  suv: ["M180 104L212 66L320 66L320 104Z", "M332 66L462 66Q474 66 482 76L510 104L332 104Z", 138, 478, 182, 38],
  box: ["M144 98L154 54L300 54L300 98Z", "M312 54L452 54L462 98L312 98Z", 134, 478, 182, 38],
  pickup: ["M190 104L214 70L262 70L262 104Z", "M274 70L334 70L342 104L274 104Z", 136, 478, 182, 38],
};
function Silhouette({ body, color, mini }: { body: CarBody; color: string; mini?: boolean }) {
  const id = useId().replace(/:/g, ""); const w = GLASS[body];
  const wheel = (cx: number) => <g><circle cx={cx} cy={w[4]} r={w[5]} fill="#1A1A18" /><circle cx={cx} cy={w[4]} r={w[5] * 0.58} fill="#9C9C97" /><circle cx={cx} cy={w[4]} r={w[5] * 0.18} fill="#4A4A46" /></g>;
  return <svg viewBox="0 0 610 230" aria-hidden="true"><defs>
    <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".38" /><stop offset=".45" stopColor="#fff" stopOpacity=".06" /><stop offset="1" stopColor="#000" stopOpacity=".22" /></linearGradient>
    <linearGradient id={`${id}w`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5B6670" /><stop offset="1" stopColor="#1C2228" /></linearGradient></defs>
    {!mini && <ellipse cx="305" cy={w[4] + w[5] - 2} rx="290" ry="12" fill="#000" opacity=".16" />}
    <path className="body" d={BODY[body]} fill={color} /><path d={BODY[body]} fill={`url(#${id}s)`} /><path d={w[0]} fill={`url(#${id}w)`} /><path d={w[1]} fill={`url(#${id}w)`} />
    {wheel(w[2])}{wheel(w[3])}</svg>;
}

const CARS = V2.cars.list.map((c, i) => ({ ...c, i, photos: carPhotos(c.en, c.year), body: carBody(c.n) }));
/** Cars with photos first, then the rest in the price file's order. */
const SORTED = [...CARS.filter(c => c.photos), ...CARS.filter(c => !c.photos)];

export function CarTab() {
  const o = useOrder(); const { ar, tx, p } = useTx(); const startX = useRef<number | null>(null);
  const inOrder = o.lines.find(l => catOf(l.key) === "car");
  const [car, setCar] = useState(() => (inOrder ? Number(idOf(inOrder.key)) : SORTED[0].i)); const [pic, setPic] = useState(0);
  const [color, setColor] = useState(inOrder?.color ?? 0); const [driver, setDriver] = useState(inOrder?.driver ?? false); const [days, setDays] = useState(Math.min(CAR_MAX_DAYS, inOrder?.qty ?? 1));
  const c = CARS[car] ?? SORTED[0]; const name = tx(c.n, c.en); const paint = V2.cars.colors[color] ?? V2.cars.colors[0]; const unit = driver ? c.driver : c.solo;
  const key = `car:${c.i}`; const on = o.has(key); const n = c.photos?.full.length ?? 0;
  const move = (by: number) => { if (n > 1) setPic(x => (x + by + n) % n); };
  const keys = (e: React.KeyboardEvent) => { if (e.key === "ArrowLeft") { e.preventDefault(); move(ar ? 1 : -1); } else if (e.key === "ArrowRight") { e.preventDefault(); move(ar ? -1 : 1); } };
  const photoName = (x: number) => (x ? tx(`الداخلية ${x}`, `Interior ${x}`) : tx("الخارجية", "Exterior"));
  return <div className="tkcar">
    {c.photos
      ? <div className="tkcar-st ph swap" tabIndex={0} role="group" aria-label={tx(`صور ${name}، بدّل بالأسهم`, `Photos of ${name}, change with the arrow keys`)} onKeyDown={keys}
        onTouchStart={e => { startX.current = e.touches[0].clientX; }} onTouchEnd={e => { if (startX.current === null) return; const dx = e.changedTouches[0].clientX - startX.current; startX.current = null; if (Math.abs(dx) > 40) move((dx < 0) !== ar ? 1 : -1); }}>
        <img className="pic" key={c.photos.full[pic]} src={c.photos.full[pic]} alt={`${name} ${c.year} · ${photoName(pic)}`} decoding="async" {...CAR_PHOTO_SIZE} />
        <div className="nm"><b>{name}</b><small className="ltr">{c.year}</small></div>
        <div className="tkcar-th" role="group" aria-label={tx("صور السيارة", "Car photos")}>{c.photos.thumbs.map((src, x) => <button key={src} type="button" aria-pressed={x === pic} aria-label={photoName(x)} onClick={() => setPic(x)}><img src={src} alt="" loading="lazy" decoding="async" {...CAR_THUMB_SIZE} /></button>)}</div></div>
      : <div className="tkcar-st"><div className="nm"><b>{name}</b><small className="ltr">{c.year}</small></div><Silhouette body={c.body} color={paint.hex} /><span className="note">{tx("صور السيارة قريبًا", "Car photos coming soon")}</span></div>}
    <div className="tkcar-cf">
      <div><h5>{tx("اللون", "Colour")}</h5><div className="tkcar-cl" role="group" aria-label={tx("لون السيارة", "Car colour")}>{V2.cars.colors.map((x, k) => <button key={x.hex} type="button" aria-pressed={k === color} aria-label={tx(x.ar, x.en)} style={{ background: x.hex }} onClick={() => setColor(k)} />)}</div>
        <p className="tkcar-cn">{tx(paint.ar, paint.en)} · {tx("حسب المتوفر وقت الحجز", "subject to availability at booking time")}</p></div>
      <div className="tkcar-opt"><label>{tx("مع سائق 12 ساعة", "With a driver for 12 hours")}<input type="checkbox" checked={driver} onChange={e => setDriver(e.target.checked)} /></label>
        <div className="tkcar-o">{tx("عدد الأيام", "Number of days")}<Step label={tx("عدد الأيام", "Number of days")} value={days} min={1} max={CAR_MAX_DAYS} onChange={setDays} /></div></div>
      <div className="tkcar-pr"><small>{driver ? tx("السعر لليوم مع السائق", "Price per day with the driver") : tx("السعر لليوم", "Price per day")}</small><b><Money n={unit} /></b>
        {days > 1 && <small>{tx(`${p(daysText(days))}: ${num(unit * days)} ريال`, `${p(daysText(days))}: SAR ${num(unit * days)}`)}</small>}</div>
      <button type="button" className="tkb" style={{ justifyContent: "center" }} onClick={() => o.put({ key, qty: days, color, driver })}>{on ? <><Check aria-hidden="true" />{tx("حدّث السيارة في طلبك", "Update the car in your order")}</> : tx("أضف السيارة لطلبك", "Add the car to your order")}</button>
    </div>
    <div className="tkcar-ls" tabIndex={0} role="group" aria-label={tx("كل السيارات", "All cars")}>{SORTED.map(x => <button key={x.i} type="button" aria-pressed={x.i === c.i} onClick={() => { setCar(x.i); setPic(0); }}>
      {x.photos ? <img src={x.photos.thumbs[0]} alt="" loading="lazy" decoding="async" {...CAR_THUMB_SIZE} /> : <Silhouette body={x.body} color="#8E8F8A" mini />}
      <b>{tx(x.n, x.en)}</b><small>{x.year} · {num(x.solo)}</small></button>)}</div>
  </div>;
}
