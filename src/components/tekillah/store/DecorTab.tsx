import { useState } from "react";
import { Box, MessageCircle, Plus, X } from "lucide-react";
import { tabRow } from "@/components/tekillah/overlay/tabRow";
import { CATALOG, type DecorItem } from "@/data/tklhCatalog";
import { V2 } from "@/data/tklhCatalog.v2";
import { catalogImg } from "@/design/images";
import { DECOR_SUBS, DECOR_SUB_NAMES, KOSHA_FILTERS, STUDIO_FROM_STORE, type DecorSub } from "@/design/store";
import { catOf, decorName, idOf, packageIncludes, storeDecor } from "@/lib/order/order";
import { isPieceKind } from "@/lib/decor/pieces";
import { buildWhatsappLink } from "@/lib/whatsapp";
import { useOrder } from "./OrderContext";
import { Money, useTx } from "./parts";

export function DecorTab() {
  const o = useOrder(); const { tx, p } = useTx(); const sub = o.store.sub; const [cls, setCls] = useState("all");
  const subs = tabRow<DecorSub>({ ids: DECOR_SUBS, value: sub, onChange: s => o.openStore("decor", s), prefix: "tks-sub", label: tx("أقسام التنسيق", "Decor sections"), panelId: "tks-decor" });
  const items = storeDecor(sub).filter(x => sub !== "kosha" || cls === "all" || x.cls === cls);
  return <>
    <div className="tks-sub" {...subs.list}>{DECOR_SUBS.map(s => <button key={s} type="button" {...subs.tab(s)} onClick={() => o.openStore("decor", s)}>{p(DECOR_SUB_NAMES[s].tab)}</button>)}</div>
    {STUDIO_FROM_STORE && <div className="tks-d3"><Box aria-hidden="true" /><div><b>{tx("صمّم تنسيقك وشوفه 3D", "Design your decor and see it in 3D")}</b><small>{tx("اضغط صورة أي قطعة، وغيّر ألوان الورد وكميته والإضاءة.", "Press the photo of any piece, then change the flower colours, their amount and the lighting.")}</small></div></div>}
    <div className="tks-lede"><p>{sub === "kosha"
      ? tx("كل كوشاتنا بأسعارها. تقدر تاخذ الكوشة لحالها، أو تكمّل عليها التنسيق والباقي عليه خصم 10%.", "All our koshas with their prices. Take the kosha on its own, or complete the decor around it and the rest gets 10% off.")
      : tx("تقدر تاخذها لحالها، وتطلع أحلى مع كوشة من عندنا.", "You can take it on its own, and it looks even better with one of our koshas.")}</p>
      {sub === "kosha" && <div className="tks-chips" role="group" aria-label={tx("تصفية الكوش", "Kosha filter")}>{KOSHA_FILTERS.map(([id, name]) => <button key={id} type="button" aria-pressed={cls === id} onClick={() => setCls(id)}>{p(name)}</button>)}</div>}</div>
    <div className="tks-grid" {...subs.panel}>{items.map(x => <DecorCard key={x.id} item={x} />)}</div>
  </>;
}

/** A package in the order already holds its kosha: those cards say «داخل باقتك» instead of offering to add it again. */
const usePackageDecor = () => { const o = useOrder(); return o.lines.some(l => catOf(l.key) === "pkg" && packageIncludes(idOf(l.key)).includes("decor")); };

function DecorCard({ item: x }: { item: DecorItem }) {
  const o = useOrder(); const { ar, tx, p } = useTx(); const key = `decor:${x.id}`; const on = o.has(key);
  const inPackage = usePackageDecor() && x.kind === "kosha" && !on;
  const studio = STUDIO_FROM_STORE && isPieceKind(x.kind) && !inPackage; const name = p(decorName(x));
  const photo = <><img {...catalogImg(x.img, "thumb")} alt="" />{x.cls && <span className="cls">{tx(`فئة ${x.cls}`, `Class ${x.cls}`)}</span>}{studio && <span className="d3b"><Box aria-hidden="true" />{tx("شوفها 3D", "See it in 3D")}</span>}</>;
  const text = <><b>{name}</b>{ar && <small>{x.desc}</small>}<span className="pr"><span><Money n={x.solo ?? 0} /></span>{inPackage ? <span className="in">{tx("داخل باقتك", "In your package")}</span> : <span className="add">{on ? tx("مضافة", "Added") : tx("أضف", "Add")}</span>}</span></>;
  // the photo opens the studio on this piece; the text adds it to the order (or takes it out)
  return <div className={`tkc tkc3${on ? " on" : ""}${inPackage ? " inpk" : ""}`}>
    {studio ? <button type="button" className="im" aria-haspopup="dialog" aria-label={tx(`صمّم ${name} وشوفها 3D`, `Design ${name} and see it in 3D`)} onClick={() => o.openStudioFromOrder(x.id)}>{photo}</button> : <span className="im">{photo}</span>}
    {inPackage ? <span className="tx">{text}</span>
      : <button type="button" className="tx" aria-pressed={on} aria-label={on ? tx(`${name} مضافة · شيلها`, `${name} is added · remove it`) : tx(`أضف ${name}`, `Add ${name}`)} onClick={() => (on ? o.remove(key) : o.put({ key, qty: 1 }))}>{text}</button>}
  </div>;
}

/** Slim strip in the bottom bar once a kosha is in the order: the pieces that complete the kosha's class (from the price file). */
export function CrossSell({ onHide }: { onHide: () => void }) {
  const o = useOrder(); const { tx, p, sar } = useTx();
  const picked = o.lines.filter(l => catOf(l.key) === "decor").map(l => CATALOG.decor.find(d => d.id === idOf(l.key))).filter(Boolean) as DecorItem[];
  const kosha = picked.find(x => x.kind === "kosha"); if (!kosha?.cls) return null;
  const kinds = new Set(picked.map(x => x.kind));
  const suggest = V2.completeByClass[kosha.cls].map(id => CATALOG.decor.find(d => d.id === id)).filter((x): x is DecorItem => !!x && x.solo != null && !kinds.has(x.kind)).slice(0, 3);
  if (!suggest.length) return null;
  const codes = picked.map(x => x.id).join("، ");
  const call = buildWhatsappLink({ message: tx(`السلام عليكم، أبي أكلم منسق تِكله عن تنسيقي: ${codes}`, `Hello, I would like to talk to a TKLH coordinator about my decor: ${picked.map(x => x.id).join(", ")}`) });
  return <div className="tks-xs" role="region" aria-label={tx("كمّل التنسيق", "Complete the decor")}>
    <span className="lb"><b>{tx("تكمّل على كوشتك؟", "Complete your kosha?")}</b></span>
    <div className="ch">{suggest.map(x => <button key={x.id} type="button" aria-label={tx(`أضف ${decorName(x)[0]}`, `Add ${decorName(x)[1]}`)} onClick={() => o.put({ key: `decor:${x.id}`, qty: 1 })}>
      <img {...catalogImg(x.img, "thumb")} alt="" /><span><b>{p(decorName(x))}</b><small><span className="ltr">{(x.solo ?? 0).toLocaleString("en-US")}</span> {sar}</small></span><i><Plus aria-hidden="true" /></i></button>)}</div>
    <span className="ac">{suggest.length > 1 && <button type="button" className="lk" onClick={() => suggest.forEach(x => o.put({ key: `decor:${x.id}`, qty: 1 }))}>{tx("أضف الكل", "Add all")}</button>}
      <a className="lk" href={call} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" style={{ display: "inline", marginInlineEnd: 4, verticalAlign: "-2px" }} />{tx("كلّم منسق تِكله", "Talk to a TKLH coordinator")}</a>
      {STUDIO_FROM_STORE && <button type="button" className="ic cube" aria-haspopup="dialog" aria-label={tx("صمّم تنسيقك وشوفه 3D", "Design your decor and see it in 3D")} onClick={() => o.openStudioFromOrder()}><Box aria-hidden="true" /></button>}
      <button type="button" className="ic" aria-label={tx("إخفاء الاقتراح", "Hide the suggestion")} onClick={onHide}><X aria-hidden="true" /></button></span>
  </div>;
}
