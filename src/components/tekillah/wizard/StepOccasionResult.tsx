import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Gift, Info, Sparkles, X } from "lucide-react";
import { leadsService } from "@/domain";
import { buildWhatsappLink } from "@/lib/whatsapp";
import { num } from "@/lib/tklhPackages";
import { PT, yours } from "@/design/planner";
import { detailPairs, occasionResult, profileOf } from "@/lib/planner/occasion";
import { PackageRequest } from "../packages/PackageRequest";
import { shortDate, SvcIcon, usePt } from "../planner/parts";
import type { TicketData } from "../planner/PlannerTicket";
import { CATEGORIES, EVENT_TYPES } from "./journeyData";
import "@/styles/packages.css";
import "@/styles/matching.css";

/**
 * R7 result «رتّبنا لك مناسبتك» for the occasions the price file does not cover.
 * Omar, 10 Dec 2026: no wedding price on another occasion, so each service shows «السعر بعد التأكيد»
 * and the total card shows «منسقنا يرسل لك السعر خلال 24 ساعة». The request saves like the planner's interest request.
 */
export function StepOccasionResult({ ticket: d, selected, toggle, payload, other = "" }: { ticket: TicketData; selected: string[]; toggle: (key: string) => void; payload: Record<string, unknown>; other?: string }) {
  const { ar, tx, sar, dir } = usePt(); const k = ar ? 0 : 1;
  const [request, setRequest] = useState(false); const [name, setName] = useState("");
  const pf = profileOf(d.type); const e = EVENT_TYPES.find(x => x.key === d.type);
  const list = d.type ? CATEGORIES[d.type] : []; const mine = list.filter(c => selected.includes(c.key)); const rest = list.filter(c => !selected.includes(c.key));
  const res = occasionResult(d.type, mine.map(c => c.key)); const priceOf = (key: string) => res.lines.find(l => l.key === key)?.price ?? null;
  const n = d.split ? d.men + d.women : d.guests; const count = n ? tx(PT.nU, { n: num(n), u: tx(pf.unit) }) : "";
  const typeText = e ? (d.type === "other" && d.custom.trim() ? d.custom.trim() : (ar ? e.ar : e.en)) : "";
  const dates = d.date ? shortDate(d.date, ar) + (d.range && d.end ? ` – ${shortDate(d.end, ar)}` : "") : "";
  const chips = detailPairs(d.type, d.details); const yoursText = yours(d.type)[k]; const valid = mine.length > 0 || !!other;
  const Go = ar ? ArrowLeft : ArrowRight;
  const money = (v: number) => <>{num(v)} <small className="sar">{sar}</small></>;
  // WhatsApp carries the occasion, date, count and services only: never a name, a phone or free text.
  const wa = buildWhatsappLink({ message: [tx(PT.waAsk), e ? (ar ? e.ar : e.en) : "", d.date ? `${tx(PT.waDate)}: ${d.date}${d.range && d.end ? ` – ${d.end}` : ""}` : "", count, mine.length ? `${tx(PT.waSvc)}: ${mine.map(c => (ar ? c.ar : c.en)).join(ar ? "، " : ", ")}` : ""].filter(Boolean).join("\n") });
  const send = async (full_name: string, phone: string) => {
    // No row is read back on purpose: visitors may only insert.
    const { error } = await leadsService.submitPlannerInterest({ full_name: full_name.trim(), phone, details: payload });
    if (error) throw Object.assign(new Error("save"), /rate_limited/i.test(error.message) ? { shown: tx(PT.errRate) } : {});
    return "";
  };

  if (name) return <div className="pkg-scope engine-wizard" dir={dir}><div className="pkg-container"><Check aria-hidden="true" /><h1>{tx(PT.got, { x: name })}</h1><p>{tx(PT.quote)}</p><p><a className="rz-wa" href={wa} target="_blank" rel="noopener noreferrer">{tx(PT.askWa)}</a></p></div></div>;

  return <div className="pkg-scope rz" dir={dir}>
    <header className="rz-head">
      <span className="rz-kicker">{tx(PT.rKick)}</span><h1>{tx(PT.rTitle, { x: yoursText })}</h1>
      <p className="rz-facts">{[typeText, dates, d.city, count, d.budget].filter(Boolean).join(" · ")}</p>
      {chips.length > 0 && <div className="rz-read rz-chips"><span><Sparkles className="h-4 w-4" aria-hidden="true" />{tx(PT.builtOn)}</span>{chips.map(o => <em key={o[0]}>{o[k]}</em>)}</div>}
    </header>
    <div className="rz-layout">
      <div className="rz-main">
        <section className="rz-sec" aria-labelledby="rz-services">
          <div className="rz-sh"><h2 id="rz-services"><span>1</span>{tx(PT.services)}</h2></div>
          <ul className="rz-list rz-arches">{mine.map(c => { const price = priceOf(c.key); const label = ar ? c.ar : c.en;
            return <li className="rz-item rz-arch" key={c.key}><div className="rz-ac">
              <span className="rz-aimg rz-still"><span className="rz-aic"><SvcIcon name={c.icon} strokeWidth={1.3} /></span></span>
              <div className="rz-abody"><div className="rz-atop"><strong>{label}</strong><span className="rz-pr">{price == null ? <small className="rz-pend">{tx(PT.pending)}</small> : money(price)}</span></div>
                <button type="button" className="rz-aedit" onClick={() => toggle(c.key)} aria-label={tx(PT.drop, { x: label })}><X className="h-4 w-4" aria-hidden="true" />{tx(PT.drop, { x: "" }).trim()}</button>
              </div></div></li>; })}</ul>
          {other && <div className="rz-extra"><Gift className="h-4 w-4" aria-hidden="true" /><span>{tx(PT.extraLead)} <b>{tx(PT.otherIs, { x: other })}</b>. {tx(PT.extraTail)}</span></div>}
          {rest.length > 0 && <div className="rz-add"><span>{tx(PT.add)}</span>{rest.map(c => <button key={c.key} type="button" onClick={() => toggle(c.key)}>+ {ar ? c.ar : c.en}</button>)}</div>}
        </section>
      </div>
      <aside className="rz-sum" aria-label={tx(PT.sumKick, { x: yoursText })}>
        <span className="rz-kicker">{tx(PT.sumKick, { x: yoursText })}</span>
        {res.total == null ? <strong className="rz-total rz-quote">{tx(PT.quote)}</strong> : <strong className="rz-total">{money(res.total)}</strong>}
        {d.budget && <div className="rz-budget"><span>{tx(PT.budget)}: {d.budget}</span></div>}
        <dl>{mine.map(c => { const price = priceOf(c.key); return <div key={c.key}><dt>{ar ? c.ar : c.en}</dt><dd>{price == null ? tx(PT.pending) : num(price)}</dd></div>; })}</dl>
        <button type="button" className={`rz-confirm ${valid ? "" : "wait"}`} disabled={!valid} aria-haspopup="dialog" onClick={() => setRequest(true)}>{tx(PT.confirm)} <Go className="h-4 w-4" aria-hidden="true" /></button>
        {!valid && <p className="rz-why"><Info aria-hidden="true" />{tx(PT.needOne)}</p>}
        <a className="rz-wa" href={wa} target="_blank" rel="noopener noreferrer">{tx(PT.askWa)}</a>
      </aside>
    </div>
    <div className="rz-bar"><div><small>{tx(PT.sumKick, { x: yoursText })}</small><strong className="rz-pend">{res.total == null ? tx(PT.pending) : money(res.total)}</strong></div><button type="button" className={valid ? "" : "wait"} disabled={!valid} aria-haspopup="dialog" onClick={() => setRequest(true)}>{tx(PT.confirm)}</button></div>
    <PackageRequest open={request} onClose={() => setRequest(false)} onSuccess={(nm) => { setName(nm); setRequest(false); }} send={send} note={tx(PT.quote)} />
  </div>;
}
