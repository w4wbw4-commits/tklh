import * as Icons from "lucide-react";
import { Calendar, MapPin, Users, Wallet } from "lucide-react";
import { num } from "@/lib/tklhPackages";
import { PT, yours } from "@/design/planner";
import { CATEGORIES, EVENT_TYPES, type EventTypeKey } from "@/components/tekillah/wizard/journeyData";
import { HallSketch } from "./HallSketch";
import { longDate, shortDate, usePt } from "./parts";

export interface TicketData {
  type: EventTypeKey | ""; custom: string; date: string; end: string; range: boolean; city: string;
  split: boolean; men: number; women: number; guests: number; budget: string; services: string[]; vision: string; visionDone: boolean;
}
const total = (d: TicketData) => (d.split ? d.men + d.women : d.guests);

/** R5 «بطاقة زواجك / مناسبتك»: the live summary beside the steps. It only repeats what the customer chose. */
export function PlannerTicket({ d }: { d: TicketData }) {
  const { ar, tx } = usePt(); const k = ar ? 0 : 1;
  const e = EVENT_TYPES.find(x => x.key === d.type); const n = total(d);
  const done = [!!d.type, !!d.date, !!d.city, n > 0, d.services.length > 0, d.visionDone]; const got = done.filter(Boolean).length;
  const title = e ? (d.type === "other" && d.custom.trim() ? d.custom.trim() : (ar ? e.ar : e.en)) : tx(PT.event);
  const facts: [typeof Calendar, string, string][] = [
    [Calendar, tx(PT.fDate), d.date ? longDate(d.date, ar) + (d.range && d.end ? ` – ${longDate(d.end, ar)}` : "") : ""],
    [MapPin, tx(PT.city), d.city],
    [Users, tx(PT.fGuests), n ? tx(PT.nGuests, { n: num(n) }) + (d.split && d.men && d.women ? ` · ${tx(PT.menWomen, { m: num(d.men), w: num(d.women) })}` : "") : ""],
    [Wallet, tx(PT.fBudget), d.budget],
  ];
  const svc = d.type ? CATEGORIES[d.type].filter(c => d.services.includes(c.key)) : [];
  const v = d.vision.trim(); const label = tx(PT.card, { x: yours(d.type)[k] });
  return <aside className="jx-tk" aria-label={label}><div className="jx-tk-in">
    <div className="jx-tk-top"><span className="jx-live">{label}</span><span className="jx-tk-n ltr">{got}/{done.length}</span></div>
    <h3 className={e ? "" : "mute"}>{title}</h3><p className="jx-tk-sub">{tx(e ? PT.cardOn : PT.cardOff)}</p>
    <dl>{facts.map(([Icon, l, val]) => <div key={l} className={val ? "on" : ""}><dt><Icon strokeWidth={1.5} aria-hidden="true" />{l}</dt><dd>{val || "—"}</dd></div>)}</dl>
    {n > 0 && <div className="jx-tk-hall"><HallSketch split={d.split} men={d.men} women={d.women} guests={d.guests} kosha={d.type === "newborn"} side tx={tx} /></div>}
    {svc.length > 0 && <div className="jx-tk-sv"><span>{tx(PT.fServices)}</span><ul>{svc.map(c => { const Icon = (Icons as unknown as Record<string, Icons.LucideIcon>)[c.icon] ?? Icons.Sparkle; return <li key={c.key}><Icon strokeWidth={1.5} aria-hidden="true" />{ar ? c.ar : c.en}</li>; })}</ul></div>}
    {v && <blockquote>«{v.length > 140 ? `${v.slice(0, 140)}…` : v}»</blockquote>}
    <div className="jx-tk-ft"><div className="seal sm" aria-hidden="true"><svg viewBox="0 0 100 100"><circle className="r0" cx="50" cy="50" r="48" /><circle className="r1" cx="50" cy="50" r="48" pathLength={1} style={{ strokeDashoffset: 1 - got / done.length }} /></svg><i /></div>
      <span>{got === done.length ? tx(PT.ready) : tx(PT.done, { n: got, m: done.length })}</span></div>
  </div></aside>;
}

/** The same card as one line of chips above the step on phones. */
export function PlannerTicketBar({ d }: { d: TicketData }) {
  const { ar, tx } = usePt(); const e = EVENT_TYPES.find(x => x.key === d.type); if (!e) return null; const n = total(d);
  const chips: [typeof Calendar, string][] = [[Calendar, d.date ? shortDate(d.date, ar) : ""], [MapPin, d.city], [Users, n ? tx(PT.nGuests, { n: num(n) }) : ""], [Wallet, d.budget]];
  return <div className="jx-mtk" aria-label={tx(PT.cardShort)}><span className="jx-live">{tx(PT.cardShort)}</span><b>{d.type === "other" && d.custom.trim() ? d.custom.trim() : (ar ? e.ar : e.en)}</b>{chips.filter(c => c[1]).map(([Icon, s]) => <span key={s}><Icon strokeWidth={1.5} aria-hidden="true" />{s}</span>)}</div>;
}
