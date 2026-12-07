import { useState } from "react";
import { ChevronLeft, ChevronRight, Check, Coffee, ConciergeBell, type LucideIcon } from "lucide-react";
import { V2 } from "@/data/tklhCatalog.v2";
import { GUEST_MAX, GUEST_STEP, HOSP_PACKS, ROLES, type PackId, type RoleId } from "@/design/store";
import { DEFAULT_EVENT, extras, num } from "@/lib/tklhPackages";
import { useOrder } from "./OrderContext";
import { Money, Step, useTx } from "./parts";

const ART: Record<RoleId, LucideIcon> = { qahwaji: Coffee, sabbab: Coffee, hostess: ConciergeBell };
const PACKS: PackId[] = ["men", "women", "both"];
/** Suggested team for a guest count, from the project's own coverage rules (the same ones the packages use). */
const suggested = (men: number, women: number): Record<RoleId, number> => {
  const list = extras("hosp", { ...DEFAULT_EVENT, men, women }); const q = (key: string) => Math.max(1, list.find(x => x.key === key)?.quantity ?? 1);
  return { qahwaji: q("qahwaji"), sabbab: q("sabbab"), hostess: q("hostess") };
};
const unit = (r: RoleId) => V2.hospitality[r].solo;

export function HospTab() {
  const o = useOrder(); const { ar, tx, p } = useTx(); const [pack, setPack] = useState<PackId | null>(null); const [edit, setEdit] = useState<Partial<Record<RoleId, number>>>({});
  const { men, women } = o.guests; const team = suggested(men, women); const start = suggested(GUEST_STEP, GUEST_STEP);
  const isOn = (k: PackId) => HOSP_PACKS[k].roles.every(r => o.has(`hosp:${r}`));
  if (!pack) return <>
    <div className="tks-lede"><p>{tx("اختر باقة الضيافة، وبعدها حدد عدد ضيوفك ونقترح لك الفريق، وتقدر تعدّله على راحتك.", "Pick a hospitality pack, set your guest count and we suggest the team. You can adjust it as you like.")}</p></div>
    <div className="tkh-grid">{PACKS.map(k => { const P = HOSP_PACKS[k]; const on = isOn(k); const from = P.roles.reduce((sum, r) => sum + unit(r) * start[r], 0);
      const basis = k === "both" ? tx(`${GUEST_STEP} رجل و${GUEST_STEP} امرأة`, `${GUEST_STEP} men and ${GUEST_STEP} women`) : k === "men" ? tx(`${GUEST_STEP} رجل`, `${GUEST_STEP} men`) : tx(`${GUEST_STEP} امرأة`, `${GUEST_STEP} women`);
      return <button key={k} type="button" className={`tkc tkh-c${on ? " on" : ""}${k === "both" ? " wide" : ""}`} onClick={() => { setEdit({}); setPack(k); }}>
        <span className="im">{k === "both" ? <span className="duo"><span className="tkh-art"><Coffee aria-hidden="true" /></span><span className="tkh-art"><ConciergeBell aria-hidden="true" /></span></span>
          : <span className="tkh-art">{k === "men" ? <Coffee aria-hidden="true" /> : <ConciergeBell aria-hidden="true" />}</span>}</span>
        <span className="tx"><b>{p(P.name)}</b><small>{p(P.sub)}</small><span className="pr"><span><em>{tx("يبدأ من", "Starts from")} · {basis}</em><Money n={from} /></span><span className="add">{on ? tx("مضافة", "Added") : tx("التفاصيل", "Details")}</span></span></span>
      </button>; })}</div>
  </>;
  const P = HOSP_PACKS[pack]; const on = isOn(pack); const sections = [...new Set(P.roles.map(r => ROLES[r].section))];
  const qty = (r: RoleId) => edit[r] ?? o.lineOf(`hosp:${r}`)?.qty ?? team[r];
  const edited = P.roles.some(r => qty(r) !== team[r]); const total = P.roles.reduce((sum, r) => sum + unit(r) * qty(r), 0);
  const setGuests = (section: "men" | "women", n: number) => { o.setGuests({ [section]: n }); const next = suggested(section === "men" ? n : men, section === "women" ? n : women); setEdit(e => ({ ...e, ...Object.fromEntries(P.roles.filter(r => ROLES[r].section === section).map(r => [r, next[r]])) })); };
  const Back = ar ? ChevronRight : ChevronLeft;
  return <>
    <button type="button" className="tkpd-back" onClick={() => setPack(null)}><Back aria-hidden="true" />{tx("كل باقات الضيافة", "All hospitality packs")}</button>
    <div className="tkpd tkh-d">
      <div className="tkh-gal">{P.roles.map(r => { const Icon = ART[r]; return <div key={r} className="tkh-art"><Icon aria-hidden="true" /><b>{p(ROLES[r].name)}</b><small>{tx("الصور الحقيقية قريبًا", "Real photos coming soon")}</small></div>; })}</div>
      <div className="tkpd-in"><span className="kick">{tx("باقة الضيافة", "Hospitality pack")}</span><h4>{p(P.name)}</h4><p>{p(P.sub)}</p>
        <div className="tkh-g">{sections.map(s => { const label = s === "men" ? tx("عدد الرجال", "Number of men") : tx("عدد النساء", "Number of women");
          return <div className="tkh-gl" key={s}><span>{label}</span><Step label={label} value={o.guests[s]} min={GUEST_STEP} max={GUEST_MAX} step={GUEST_STEP} onChange={n => setGuests(s, n)} /></div>; })}</div>
        <h5 className="tkh-t">{tx("فريقك المقترح", "Your suggested team")}{edited ? <button type="button" onClick={() => setEdit(Object.fromEntries(P.roles.map(r => [r, team[r]])))}>{tx("رجّع للمقترح", "Back to the suggestion")}</button> : <small>{tx("محسوب على عدد ضيوفك", "Worked out from your guest count")}</small>}</h5>
        <div className="tkh-team">{P.roles.map(r => { const name = p(ROLES[r].name);
          return <div className="tkh-r" key={r}><div><b>{name}</b><small>{p(ROLES[r].job)} · {tx(V2.hospitality[r].rule, ROLES[r].ruleEn)}</small><span className="u"><Money n={unit(r)} /> {tx("للواحد", "each")}</span></div>
            <Step label={name} value={qty(r)} min={1} max={99} onChange={n => setEdit(e => ({ ...e, [r]: n }))} /></div>; })}</div>
        <div className="tkcar-pr"><small>{tx("إجمالي الباقة", "Pack total")}</small><b><Money n={total} /></b></div>
        <div className="tkx-act" style={{ marginTop: 12 }}>
          <button type="button" className="tkb" onClick={() => { P.roles.forEach(r => o.put({ key: `hosp:${r}`, qty: qty(r) })); setEdit({}); }}>{on ? <><Check aria-hidden="true" />{tx("حدّث الباقة في طلبك", "Update the pack in your order")}</> : tx("أضف الباقة لطلبك", "Add the pack to your order")}</button>
          {on && <button type="button" className="tkb gh" onClick={() => P.roles.forEach(r => o.remove(`hosp:${r}`))}>{tx("شيلها من الطلب", "Remove it from the order")}</button>}</div>
      </div>
    </div>
  </>;
}
