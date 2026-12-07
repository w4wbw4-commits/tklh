import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Building2, Camera, Car, ChevronLeft, ChevronRight, Coffee, Drum, Flower2, Utensils, X, type LucideIcon } from "lucide-react";
import { Overlay, OverlayBar } from "@/components/tekillah/overlay/Overlay";
import { tabRow } from "@/components/tekillah/overlay/tabRow";
import { CATS, CAT_NAMES, PROMO, type Cat } from "@/design/store";
import { catOf } from "@/lib/order/order";
import { num } from "@/lib/tklhPackages";
import "@/styles/packages.css";
import "@/styles/store.css";
import "@/styles/studio-pieces.css";
import { useOrder } from "./OrderContext";
import { Money, useTx } from "./parts";
import { VenueTab } from "./VenueTab";
import { CrossSell, DecorTab } from "./DecorTab";
import { HospTab } from "./HospTab";
import { BandTab, DinnerTab, PhotoTab } from "./SimpleTabs";
import { CarTab } from "./CarTab";

const ICONS: Record<Cat, LucideIcon> = { venue: Building2, decor: Flower2, hosp: Coffee, dinner: Utensils, photo: Camera, band: Drum, car: Car };
const VIEWS: Record<Cat, () => JSX.Element> = { venue: VenueTab, decor: DecorTab, hosp: HospTab, dinner: DinnerTab, photo: PhotoTab, band: BandTab, car: CarTab };

/** The services store: one sheet, a tab per service, and a bottom bar with the order total. */
export default function StoreSheet() {
  const o = useOrder(); const { ar, tx, p, dir } = useTx(); const { cat, open } = o.store;
  const [xsOff, setXsOff] = useState(false);
  useEffect(() => { setXsOff(false); }, [cat, open]);
  // On narrow screens the tab row scrolls: keep the chosen tab in view.
  useEffect(() => { if (open) requestAnimationFrame(() => document.getElementById(`tks-tab-${cat}`)?.scrollIntoView({ block: "nearest", inline: "center" })); }, [cat, open]);
  const tabs = tabRow<Cat>({ ids: CATS, value: cat, onChange: c => o.openStore(c), prefix: "tks-tab", label: tx("الخدمات", "Services"), panelId: "tks-panel" });
  const count = (c: Cat) => o.lines.filter(l => catOf(l.key) === c).length;
  const t = o.totals; const View = VIEWS[cat]; const Arrow = ar ? ChevronLeft : ChevronRight;
  const xs = cat === "decor" && !xsOff ? <CrossSell onHide={() => setXsOff(true)} /> : null;
  return <Overlay open={open} onClose={o.closeStore} overlayClassName="tks-scrim" className="tk-store pkg-scope tks-sh" dir={dir} aria-describedby={undefined}>
    <OverlayBar className="tks-hd"><Dialog.Title asChild><h3>{tx("خدماتنا", "Our services")}</h3></Dialog.Title>
      <span className="promo"><span>{p(PROMO.before)} <b>{p(PROMO.bold)}</b> {p(PROMO.after)}</span></span>
      <button type="button" className="tk-x" aria-label={tx("إغلاق الخدمات", "Close services")} onClick={o.closeStore}><X aria-hidden="true" /></button></OverlayBar>
    <div className="tks-tabs" {...tabs.list}>{CATS.map(c => { const Icon = ICONS[c]; const n = count(c);
      return <button key={c} type="button" {...tabs.tab(c)} onClick={() => o.openStore(c)}><Icon aria-hidden="true" />{p(CAT_NAMES[c])}{n > 0 && <i aria-label={tx(`${n} في طلبك`, `${n} in your order`)}>{n}</i>}</button>; })}</div>
    <div className="tks-bd" key={cat} {...tabs.panel}><View /></div>
    <OverlayBar className={`tks-ft${xs ? " has-xs" : ""}`}>
      {xs}
      <div className="sum" aria-live="polite">{t.services
        ? <><small>{tx(`طلبك · ${t.services} ${t.services === 1 ? "خدمة" : "خدمات"}`, `Your order · ${t.services} ${t.services === 1 ? "service" : "services"}`)}</small><b><Money n={t.total} /></b>
          <span className="save">{t.discount ? tx(`وفّرت ${num(t.discount)} ريال بخصم حنا لك تِكله`, `You saved SAR ${num(t.discount)} with the TKLH discount`) : t.groups.some(g => g.cat === "pkg") ? tx("كمّل باقتك، وأي خدمة تضيفها عليها خصم 10%", "Complete your package: every service you add gets 10% off") : tx("أضف خدمة ثانية وخذ عليها خصم 10%", "Add a second service and get 10% off it")}</span></>
        : <><small>{tx("اختر الخدمة اللي تبيها، وتقدر تاخذها لحالها", "Pick the service you want. You can take it on its own")}</small><b><Money n={0} /></b></>}</div>
      <button type="button" className="tkb gh" onClick={o.closeStore}>{tx("كمّل التصفح", "Keep browsing")}</button>
      <button type="button" className="tkb" disabled={!o.lines.length} onClick={o.openDrawer}>{tx("أكمل الطلب", "Continue the order")}<Arrow aria-hidden="true" /></button>
    </OverlayBar>
  </Overlay>;
}
