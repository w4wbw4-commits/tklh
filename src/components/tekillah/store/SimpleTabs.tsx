import { useState } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { V2 } from "@/data/tklhCatalog.v2";
import { GUEST_MAX, GUEST_STEP, PHOTO_EN } from "@/design/store";
import { DEFAULT_EVENT, extras } from "@/lib/tklhPackages";
import { useOrder } from "./OrderContext";
import { Money, NoPhoto, Step, useTx } from "./parts";

/** A row sold by quantity: name, one line, price for the chosen quantity, stepper, add / added. */
function QRow({ k, name, desc, unit, qty, min = 1, step = 1, fixed, label, onQty }: { k: string; name: string; desc: string; unit: number; qty: number; min?: number; step?: number; fixed?: boolean; label: string; onQty?: (n: number) => void }) {
  const o = useOrder(); const { tx } = useTx(); const line = o.lineOf(k); const q = fixed ? 1 : line?.qty ?? qty;
  return <div className={`tkq-it${line ? " on" : ""}`}><span className="ic"><NoPhoto small title={label} /></span><div><b>{name}</b><small>{desc}</small></div>
    <span className="p"><Money n={unit * q} /></span>
    {!fixed && <Step label={name} value={q} min={min} max={5000} step={step} onChange={n => (line ? o.put({ key: k, qty: n }, true) : onQty?.(n))} />}
    <button type="button" className="sw" aria-pressed={!!line} aria-label={`${line ? tx("مضاف", "Added") : tx("أضف", "Add")}: ${name}`} onClick={() => (line ? o.remove(k) : o.put({ key: k, qty: q }))}>{line ? tx("مضاف", "Added") : tx("أضف", "Add")}</button></div>;
}
function Guests({ note }: { note: string }) {
  const o = useOrder(); const { tx } = useTx();
  return <div className="tkg"><div className="tkg-l"><span>{tx("رجال", "Men")}</span><Step label={tx("عدد الرجال", "Number of men")} value={o.guests.men} min={GUEST_STEP} max={GUEST_MAX} step={GUEST_STEP} onChange={men => o.setGuests({ men })} /></div>
    <div className="tkg-l"><span>{tx("نساء", "Women")}</span><Step label={tx("عدد النساء", "Number of women")} value={o.guests.women} min={GUEST_STEP} max={GUEST_MAX} step={GUEST_STEP} onChange={women => o.setGuests({ women })} /></div><small>{note}</small></div>;
}

export function DinnerTab() {
  const o = useOrder(); const { tx } = useTx(); const [q, setQ] = useState<Record<string, number>>({});
  // Suggested sheep count comes from the project's own rule (the one the packages use); the buffet follows the women's count.
  const sheep = extras("dinner", { ...DEFAULT_EVENT, ...o.guests }).find(x => x.key === "cook")?.quantity ?? 1;
  return <>
    <Guests note={tx("الذبيحة لـ 20 رجل · البوفيه بعدد الضيوف", "One sheep per 20 men · the buffet follows the guest count")} />
    <div className="tkq">
      <QRow k="dinner:cook" label={tx("العشاء", "Dinner")} name={tx("طبخ الذبايح", "Cooking the sheep")} desc={tx("الذبايح عليكم وحنا نطبخ ونقدم مع المشاريب والماء والجريش والقرصان · السعر للذبيحة", "You bring the sheep, we cook and serve with drinks, water, jareesh and qursan · price per sheep")} unit={V2.dinner.cook.solo} qty={q.cook ?? sheep} onQty={n => setQ(s => ({ ...s, cook: n }))} />
      <QRow k="dinner:buffet" label={tx("العشاء", "Dinner")} name={tx("بوفيه", "Buffet")} desc={tx("12 سخان · السعر للشخص · للنساء، وللرجال بدل الذبايح أو معها", "12 warmers · price per person · for women, and for men instead of the sheep or with them")} unit={V2.dinner.buffet.solo} qty={q.buffet ?? o.guests.women} min={10} step={10} onQty={n => setQ(s => ({ ...s, buffet: n }))} />
    </div>
  </>;
}

export function BandTab() {
  const { tx } = useTx(); const [extra, setExtra] = useState(1);
  return <>
    <div className="tks-lede"><p>{tx("عرضة نجدية وسامري، 4 ساعات.", "Najdi ardah and samri, 4 hours.")}</p></div>
    <div className="tkq">
      <QRow k="band:b10" label={tx("الفرقة", "The band")} fixed name={tx("فرقة 10 أشخاص", "Band of 10")} desc={tx("عرضة نجدية وسامري · 4 ساعات", "Najdi ardah and samri · 4 hours")} unit={V2.band.ten.solo} qty={1} />
      <QRow k="band:extra" label={tx("الفرقة", "The band")} name={tx("شخص إضافي في الفرقة", "Extra band member")} desc={tx("فوق العشرة", "On top of the ten")} unit={V2.band.extra.solo} qty={extra} onQty={setExtra} />
    </div>
  </>;
}

type Side = "m" | "w";
export function PhotoTab() {
  const o = useOrder(); const { ar, tx } = useTx(); const [open, setOpen] = useState<string | null>(null); const P = V2.photography;
  const list = (side: Side) => (side === "m" ? P.men : P.women);
  const text = (side: Side, i: number) => (ar ? list(side)[i] : (side === "m" ? PHOTO_EN.men : PHOTO_EN.women)[i]);
  const sectionName = (side: Side) => (side === "m" ? tx("قسم الرجال", "Men's section") : tx("قسم النساء", "Women's section"));
  if (open) {
    const side = open[0] as Side; const i = Number(open.slice(1)) - 1; const pack = list(side)[i]; const t = text(side, i); const key = `photo:${open}`; const on = o.has(key); const Back = ar ? ChevronRight : ChevronLeft;
    return <>
      <button type="button" className="tkpd-back" onClick={() => setOpen(null)}><Back aria-hidden="true" />{tx("كل باقات التصوير", "All photography packages")}</button>
      <div className="tkpd">
        <div className="tkpd-gal">{[0, 1, 2].map(j => <div key={j}><i aria-hidden="true" />{j === 0 && tx("صور من شغل المصور قريبًا", "Photos of the photographer's work coming soon")}</div>)}</div>
        <div className="tkpd-in"><span className="kick">{sectionName(side)} · {tx(`الباقة ${i + 1}`, `Package ${i + 1}`)}</span><h4>{t.n}</h4><p>{t.hours}</p>
          <ul>{t.includes.map(x => <li key={x}><Check aria-hidden="true" /><span>{x}</span></li>)}</ul>
          <div className="tkcar-pr"><small>{tx("سعر الباقة", "Package price")}</small><b><Money n={pack.solo} /></b></div>
          <div className="tkx-act" style={{ marginTop: 12 }}><button type="button" className="tkb" aria-pressed={on} onClick={() => (on ? o.remove(key) : o.put({ key, qty: 1 }))}>{on ? <><Check aria-hidden="true" />{tx("مضافة لطلبك", "In your order")}</> : tx("أضف الباقة لطلبك", "Add the package to your order")}</button></div>
          {side === "w" && <><h5 className="tkx-t">{tx("إضافات", "Add-ons")}</h5><div className="tkx-row">{P.womenAddons.map(x => { const k = `photo:${x.id}`; const added = o.has(k); const name = tx(x.n, PHOTO_EN.addons[x.id] ?? x.n);
            return <div className="tkx-it tkx-2" key={x.id}><div><b>{name}</b><small><Money n={x.solo} /></small></div><button type="button" aria-pressed={added} aria-label={`${added ? tx("مضافة", "Added") : tx("أضف", "Add")}: ${name}`} onClick={() => (added ? o.remove(k) : o.put({ key: k, qty: 1 }))}>{added ? tx("مضافة", "Added") : tx("أضف", "Add")}</button></div>; })}</div></>}
        </div>
      </div>
    </>;
  }
  const col = (side: Side, title: string, sub: string) => <div className="tkp-col"><h4>{title}<small>{sub}</small></h4><div className="tkp">{list(side).map((x, i) => { const id = `${side}${i + 1}`; const on = o.has(`photo:${id}`); const t = text(side, i);
    return <button key={id} type="button" className={`tkpc${on ? " on" : ""}${x.popular ? " pop" : ""}`} data-pop={tx("الأكثر طلبًا", "Most requested")} onClick={() => setOpen(id)}>
      <span className="nm"><b className="ltr">{i + 1}</b><small>{tx("الباقة", "Package")}</small></span>
      <span className="tx"><b>{t.n}</b><small>{t.hours}</small><span className="hl">{t.includes.slice(0, 2).map(h => <i key={h}>{h}</i>)}</span></span>
      <span className="p"><span><Money n={x.solo} /></span><em>{on ? tx("مضافة", "Added") : tx("التفاصيل", "Details")}</em></span></button>; })}</div></div>;
  return <>
    <div className="tks-lede"><p>{tx("باقات تصوير جاهزة لكل قسم. افتح أي باقة وشوف وش فيها.", "Ready photography packages for each section. Open any package to see what it holds.")}</p></div>
    <div className="tkp-cols">{col("m", sectionName("m"), tx(`${P.men.length} باقات`, `${P.men.length} packages`))}{col("w", sectionName("w"), tx(`${P.women.length} باقات + إضافات`, `${P.women.length} packages + add-ons`))}</div>
  </>;
}
