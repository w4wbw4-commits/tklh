import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { X } from "lucide-react";
import { Overlay, OverlayBar } from "@/components/tekillah/overlay/Overlay";
import { CAR_THUMB_SIZE } from "@/design/carPhotos";
import { CATS, CAT_NAMES } from "@/design/store";
import { catOf, idOf, packageIncludes, toDigits } from "@/lib/order/order";
import { scrollToSection } from "@/lib/scrollToSection";
import "@/styles/packages.css";
import "@/styles/store.css";
import { useOrder } from "./OrderContext";
import { Money, useTx } from "./parts";

/** The order drawer: lines grouped by service, the 10% tag on discounted groups, totals, event fields and the WhatsApp request. */
export default function OrderDrawer() {
  const o = useOrder(); const { tx, p, dir } = useTx(); const { name, setName } = o; // kept in memory only and handed to «ثبّت طلبك»: never stored
  const t = o.totals; const hasPkg = t.groups.some(g => g.cat === "pkg");
  const included = new Set(o.lines.filter(l => catOf(l.key) === "pkg").flatMap(l => packageIncludes(idOf(l.key))));
  const missing = CATS.filter(c => !t.groups.some(g => g.cat === c) && !included.has(c));
  const go = (cat?: (typeof CATS)[number]) => { o.closeDrawer(); o.openStore(cat); };
  const count = (v: string) => toDigits(v).replace(/\D/g, "").slice(0, 4);
  const [dateOn, setDateOn] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  return <Overlay open={o.drawer} onClose={o.closeDrawer} overlayClassName="tks-scrim tkd-scrim" className="tk-store pkg-scope tkd-p" dir={dir} aria-describedby={undefined}>
    <OverlayBar className="tkd-hd"><Dialog.Title asChild><h3>{tx("طلبك", "Your order")}</h3></Dialog.Title><button type="button" className="tk-x" aria-label={tx("إغلاق الطلب", "Close the order")} onClick={o.closeDrawer}><X aria-hidden="true" /></button></OverlayBar>
    <div className="tkd-ls">{t.items.length ? <>
      {t.groups.map(g => <section className="tkd-g" key={g.cat} aria-label={p(CAT_NAMES[g.cat])}><div className="gh"><span>{p(CAT_NAMES[g.cat])}</span>{g.discount > 0 && <em>{tx("خصم 10%", "10% off")}</em>}</div>
        {g.items.map(i => <div className={`tkd-it${i.thumb ? " th" : ""}`} key={i.key}>{i.thumb && <img src={i.thumb} alt="" loading="lazy" decoding="async" {...CAR_THUMB_SIZE} />}
          <div>{p(i.name)}{i.qty > 1 ? ` × ${i.qty}` : ""}{p(i.detail) && <small>{p(i.detail)}</small>}</div><span><Money n={i.unit * i.qty} /></span>
          <button type="button" aria-label={tx(`احذف ${i.name[0]}`, `Remove ${i.name[1]}`)} onClick={() => o.remove(i.key)}><X aria-hidden="true" /></button></div>)}</section>)}
      {missing.length > 0 && <div className="tkd-up">{hasPkg ? tx("كمّل باقتك، وأي خدمة تضيفها عليها خصم 10%", "Complete your package: every service you add gets 10% off") : tx("أضف خدمة ثانية وخذ عليها خصم 10%:", "Add a second service and get 10% off it:")}
        <div>{missing.map(c => <button key={c} type="button" onClick={() => go(c)}>{p(CAT_NAMES[c])}</button>)}</div></div>}
    </> : <p className="tkd-empty">{tx("طلبك فاضي. اختر أي خدمة من خدماتنا.", "Your order is empty. Pick any of our services.")}</p>}</div>
    <OverlayBar className="tkd-ft">{t.items.length ? <>
      <div className="tkd-row"><span>{tx("المجموع", "Subtotal")}</span><span><Money n={t.sub} /></span></div>
      {t.discount > 0 && <div className="tkd-row dis"><span>{tx("خصم حنا لك تِكله", "TKLH discount")}</span><span>−<Money n={t.discount} /></span></div>}
      <div className="tkd-row tot"><b>{tx("الإجمالي", "Total")}</b><span><Money n={t.total} /></span></div>
      <div className="tkd-f">
        <input aria-label={tx("الاسم", "Name")} placeholder={tx("الاسم", "Name")} value={name} onChange={e => setName(e.target.value)} autoComplete="off" maxLength={80} />
        <input aria-label={tx("تاريخ المناسبة", "Event date")} placeholder={tx("تاريخ المناسبة", "Event date")} type={dateOn || o.form.date ? "date" : "text"} min={today} value={o.form.date} onFocus={() => setDateOn(true)} onBlur={() => setDateOn(false)} onChange={e => o.setForm({ date: e.target.value })} />
        <input aria-label={tx("عدد الرجال", "Number of men")} placeholder={tx("عدد الرجال", "Number of men")} inputMode="numeric" value={o.form.men} onChange={e => o.setForm({ men: count(e.target.value) })} />
        <input aria-label={tx("عدد النساء", "Number of women")} placeholder={tx("عدد النساء", "Number of women")} inputMode="numeric" value={o.form.women} onChange={e => o.setForm({ women: count(e.target.value) })} />
      </div>
      <button type="button" className="tkb" aria-haspopup="dialog" onClick={o.openBooking}>{tx("ثبّت طلبك", "Confirm your request")}</button>
      <p className="tkd-wait">{tx("نأكد التوفر خلال 24 ساعة، والعربون بعد التأكيد", "We confirm availability within 24 hours, and the deposit comes after confirmation")}</p>
      {!hasPkg && <p className="tkd-pk">{tx("تبي كل شي مرة وحدة؟ ", "Want everything in one go? ")}<button type="button" onClick={() => { o.closeDrawer(); o.closeStore(); requestAnimationFrame(() => scrollToSection("tklh-packages")); }}>{tx("الباقات الجاهزة", "The ready packages")}</button>{tx(" فيها الخدمات كاملة، وسعرها دايمًا أقل من مجموع الخدمات لحالها.", " hold all the services, and their price is always lower than the services added up on their own.")}</p>}
    </> : <button type="button" className="tkb" onClick={() => go()}>{tx("تصفّح الخدمات", "Browse the services")}</button>}</OverlayBar>
  </Overlay>;
}
