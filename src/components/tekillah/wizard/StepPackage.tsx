import { useEffect, useState } from "react";
import { catalogImg } from "@/design/images";
import { tabRow } from "@/components/tekillah/overlay/tabRow";
import { Building2, Flower2, Utensils, Coffee, Camera, Music, Volume2, Car, ArrowLeft, ArrowRight, Check, ChevronDown, CalendarDays, Sparkles, X, Info } from "lucide-react";
import { usePackage } from "../packages/PackageContext";
import { ServiceSheet } from "../packages/ServiceSheet";
import { PackageGallery, TempPhotoDot } from "../packages/PackageGallery";
import { PackageRequest } from "../packages/PackageRequest";
import { DecorSummary } from "../decor/DecorChoice";
import { CATALOG } from "@/data/tklhCatalog";
import { signalsOf } from "@/lib/matching/understanding";
import { TIERS, TIER_NAMES, ORDER, SERVICE_NAMES, SVC_SLOTS, grand, venueState, num, svcTotal, svcLabel, slotLine, optionsFor, deposit, paymentSchedule, weekdaySaving, whatsappUrl, type Service, type GalleryImage } from "@/lib/tklhPackages";
import { venueName, englishWord, serviceText, signalText } from "../planner/display";
import { PT, SVC_EN, TIER_EN, yours } from "@/design/planner";
import { EVENT_TYPES, type EventTypeKey } from "./journeyData";
import { shortDate, usePt } from "@/components/tekillah/planner/parts";
import "@/styles/packages.css";
import "@/styles/matching.css";
import "@/styles/store.css";
import "@/styles/booking.css";

const icons = { hall: Building2, decor: Flower2, dinner: Utensils, hosp: Coffee, photo: Camera, band: Music, sound: Volume2, cars: Car };

/**
 * R5 result «رتّبنا لك…»: the model's layout over the site's own package engine.
 * Every figure comes from the engine and the price file; an untouched ready package keeps its fixed price and shows no line prices.
 */
export function StepPackage({ city, manual, onEventChange, eventType, budget }: { city: string; manual: boolean; onEventChange: (date: string) => void; eventType: EventTypeKey | ""; budget: number | null }) {
  const { state, tier, selectTier, preview, changeEvent, engine, setState, removeSignal } = usePackage();
  const { ar, tx, sar, dir } = usePt(); const k = ar ? 0 : 1;
  const fixed = !manual && !state.modified && !engine?.active;
  const [service, setService] = useState<Service | null>(null);
  const [gallery, setGallery] = useState<{ images: GalleryImage[]; start: number } | null>(null);
  const [request, setRequest] = useState(false); const [ticket, setTicket] = useState(""); const [name, setName] = useState("");
  const [autoNext, setAutoNext] = useState(manual);
  useEffect(() => { if (manual) setService(state.services.includes("hall") ? "hall" : state.services[0] ?? null); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const closeService = () => { if (autoNext && service) { const i = ORDER.indexOf(service); const next = ORDER.slice(i + 1).find(s => state.services.includes(s)); if (next) { setService(next); return; } setAutoNext(false); } setService(null); };

  const hasHall = state.services.includes("hall");
  const hall = CATALOG.venues.find(x => x.id === state.selections.hall);
  const total = grand(state); const saving = weekdaySaving(state); const payments = paymentSchedule(total);
  const valid = total > 0 && (!hasHall || (!!hall && venueState(hall, state.event).ok));
  const svcName = (s: Service) => (ar ? SERVICE_NAMES[s] : SVC_EN[s]);
  const tierName = (t: typeof TIERS[number]) => (ar ? TIER_NAMES[t] : TIER_EN[t]);
  const yoursText = yours(eventType)[k];
  const money = (n: number) => <>{num(n)} <small className="sar">{sar}</small></>;
  const Go = ar ? ArrowLeft : ArrowRight;

  if (ticket) return <div className="pkg-scope engine-wizard" dir={dir}><div className="pkg-container"><Check aria-hidden="true" /><h1>{ar ? `وصلتنا باقتك يا ${name}` : `We received your package, ${name}`}</h1><p>{ar ? "رقم طلبك" : "Your request number"} <strong dir="ltr">{ticket}</strong></p><p>{ar ? "نأكد التوفر خلال 24 ساعة، والعربون بعد التأكيد." : "We confirm availability within 24 hours, and the deposit comes after confirmation."}</p>{state.selections.studio && <p>{ar ? "تصوّرك وصل المنسق" : "Your design reached the coordinator"}</p>}<h2>{ar ? "جدول الدفعات" : "Payment schedule"}</h2><div className="pkg-payments"><div>{ar ? "العربون بعد التأكيد" : "Deposit after confirmation"}<strong>{num(payments.first)} {sar}</strong></div><div>{ar ? "قبل شهر" : "A month before"}<strong>{num(payments.month)} {sar}</strong></div><div>{ar ? "قبل أسبوع" : "A week before"}<strong>{num(payments.week)} {sar}</strong></div></div></div></div>;

  const recommended = preview(tier).selections.hall;
  const hallCost = slotLine("hall", state)?.cost ?? 0;
  const venues = hasHall ? [...optionsFor("hall", state)].sort((a, b) => (Number(b.id === recommended) - Number(a.id === recommended)) || (Number(b.available !== false) - Number(a.available !== false)) || a.cost - b.cost) : [];
  const pickHall = (id: string) => setState(s => ({ ...s, selections: { ...s.selections, hall: id }, modified: true }));
  const addService = (svc: Service) => { setState(s => ({ ...s, services: ORDER.filter(x => s.services.includes(x) || x === svc), modified: true })); if (manual) setService(svc); };
  const diff = (n: number, mine: boolean) => mine ? <span className="rz-d mine">{tx(PT.mine)}</span> : n < 0 ? <span className="rz-d lo">{tx(PT.lower, { n: num(-n) })}</span> : n > 0 ? <span className="rz-d hi" dir="ltr">+{num(n)}</span> : <span className="rz-d eq">{tx(PT.same)}</span>;
  const services = ORDER.filter(s => s !== "hall" && state.services.includes(s));
  const missing = ORDER.filter(s => !state.services.includes(s));
  const sigs = engine?.active ? signalsOf(engine, state.event) : [];
  const ceiling = engine?.budgetMax ?? budget;
  const typeText = ar ? state.event.type : (EVENT_TYPES.find(e => e.ar === state.event.type)?.en ?? "");
  const guests = state.event.men + state.event.women;
  const tierTabs = tabRow({ ids: TIERS, value: tier, onChange: selectTier, prefix: "pkg-wizard-tier", label: tx(PT.tiers) });
  const open = (s: Service) => { setAutoNext(false); setService(s); };

  return <div className="pkg-scope rz" dir={dir}>
    <header className="rz-head">
      <span className="rz-kicker">{tx(PT.rKick)}</span><h1>{tx(PT.rTitle, { x: yoursText })}</h1>
      <p className="rz-facts">{[typeText, shortDate(state.event.date, ar), city, tx(PT.nGuests, { n: num(guests) })].filter(Boolean).join(" · ")}</p>
      {sigs.length > 0 && <div className="rz-read"><span><Sparkles className="h-4 w-4" aria-hidden="true" />{tx(PT.builtOn)}</span>{sigs.map(s => <button key={`${s.type}-${s.v ?? s.label}`} type="button" onClick={() => removeSignal(s)} aria-label={tx(PT.drop, { x: engine ? signalText(s,engine,ar) : s.label })}>{engine ? signalText(s,engine,ar) : s.label}<X className="h-3 w-3" aria-hidden="true" /></button>)}</div>}
    </header>
    <div className="rz-layout">
      <div className="rz-main">
        {hasHall && <section className="rz-sec" aria-labelledby="rz-place">
          <div className="rz-sh"><h2 id="rz-place"><span>1</span>{tx(PT.place)}</h2><p>{tx(PT.placeD, { x: yoursText })}</p></div>
          <div className="rz-venues">{venues.map(o => { const on = state.selections.hall === o.id; const ok = o.available !== false; const v = CATALOG.venues.find(x => x.id === o.id);
            return <button key={o.id} type="button" className={`rz-venue ${on ? "on" : ""}`} aria-pressed={on} disabled={!ok} onClick={() => pickHall(o.id)}>
              <span className="rz-vi">{o.img ? <img {...catalogImg(o.img, "card")} alt="" /> : <span className="rz-noimg" aria-hidden="true" />}{o.temp && <TempPhotoDot />}{recommended === o.id && <em>{tx(PT.ours)}</em>}{on && <i><Check className="h-4 w-4" aria-hidden="true" /></i>}</span>
              <span className="rz-vt"><strong>{venueName(o.id,o.name,ar)}</strong>{v && <small>{ar?v.type:englishWord(v.type)} · {ar?v.area:englishWord(v.area)}</small>}
                {ok ? <span className="rz-vp"><b>{num(o.cost)}</b> <span className="sar">{sar}</span> {diff(o.cost - hallCost, on)}</span> : <span className="rz-vx">{ar ? (o.reason || tx(PT.noFit)) : tx(PT.noFit)}</span>}</span>
            </button>; })}</div>
          {saving && <div className="rz-hint"><CalendarDays className="h-4 w-4" aria-hidden="true" /><span>{tx(PT.ifMove)} <b>{shortDate(saving.date, ar)}</b> {tx(PT.save)} <b>{num(saving.saving)} {sar}</b></span><button type="button" onClick={() => { changeEvent({ date: saving.date }); onEventChange(saving.date); }}>{tx(PT.move)}</button></div>}
        </section>}
        <section className="rz-sec" aria-labelledby="rz-services">
          <div className="rz-sh"><h2 id="rz-services"><span>{hasHall ? 2 : 1}</span>{tx(PT.services)}</h2><p>{tx(PT.servicesD)}</p></div>
          <ul className="rz-list">{services.map(s => { const Icon = icons[s]; const photo = SVC_SLOTS[s].map(sl => slotLine(sl, state)).find(x => x?.img); const what = serviceText(s,state,ar) || tx(PT.pickOptions);
            return <li className="rz-item" key={s}><button type="button" className="rz-row" aria-haspopup="dialog" onClick={() => open(s)}>
              <span className="rz-th">{photo?.img ? <img {...catalogImg(photo.img, "thumb")} alt="" /> : <Icon className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />}</span>
              <span className="rz-tx"><strong>{svcName(s)}</strong><small>{what}</small></span>
              <span className="rz-pr">{fixed ? <small>{tx(PT.inPackage)}</small> : money(svcTotal(s, state))}</span>
              <span className="rz-chev"><ChevronDown className="h-4 w-4" aria-hidden="true" /></span>
            </button></li>; })}</ul>
          <DecorSummary />
          {missing.length > 0 && <div className="rz-add"><span>{tx(PT.add)}</span>{missing.map(s => <button key={s} type="button" onClick={() => addService(s)}>+ {svcName(s)}</button>)}</div>}
        </section>
      </div>
      <aside className="rz-sum" aria-label={tx(PT.sumKick, { x: yoursText })}>
        <span className="rz-kicker">{tx(PT.sumKick, { x: yoursText })}</span>
        <strong className="rz-total">{money(total)}</strong>
        <p className="rz-per">{tx(PT.deposit, { n: `${num(deposit(total))} ${sar}` })}</p>
        {ceiling ? (total > ceiling
          ? <div className="rz-budget over"><span>{tx(PT.overBudget, { n: `${num(total - ceiling)} ${sar}` })}</span></div>
          : <div className="rz-budget"><span><Check className="h-4 w-4" aria-hidden="true" />{tx(PT.inBudget, { n: `${num(ceiling)} ${sar}` })}</span></div>) : null}
        <dl>{[...(hasHall ? ["hall" as Service] : []), ...services].map(s => { const noHall = s === "hall" && !hall;
          return <div key={s} className={noHall ? "rz-miss" : ""}><dt>{svcName(s)}</dt><dd>{noHall ? tx(PT.pickHall) : fixed ? <Check className="h-4 w-4" aria-label={tx(PT.inPackage)} /> : num(svcTotal(s, state))}</dd></div>; })}</dl>
        <button type="button" className={`rz-confirm ${valid ? "" : "wait"}`} disabled={!valid} aria-haspopup="dialog" onClick={() => setRequest(true)}>{tx(PT.confirm)} <Go className="h-4 w-4" aria-hidden="true" /></button>
        {!valid && hasHall && !hall && <p className="rz-why"><Info aria-hidden="true" />{tx(PT.whyHall)}</p>}
        <a className="rz-wa" href={whatsappUrl(tier, { ...state, selections: { ...state.selections, studio: undefined, decorCall: undefined } })} target="_blank" rel="noopener noreferrer">{tx(PT.askWa)}</a>
        <div className="rz-tiers"><span>{tx(PT.otherTier)}</span><div className="contents" {...tierTabs.list}>{TIERS.map(t => <button key={t} type="button" {...tierTabs.tab(t)} className={t === tier ? "on" : ""} onClick={() => selectTier(t)}>{tierName(t)} · {num(grand(preview(t)))}</button>)}</div></div>
        <p className="rz-note">{tx(PT.calm)}</p>
      </aside>
    </div>
    <div className="rz-bar"><div><small>{tx(PT.prelim)}</small><strong>{money(total)}</strong></div><button type="button" className={valid ? "" : "wait"} disabled={!valid} aria-haspopup="dialog" onClick={() => setRequest(true)}>{tx(PT.confirm)}</button></div>
    <ServiceSheet service={service} onClose={() => { setAutoNext(false); setService(null); }} onDone={closeService} openGallery={(images, start) => setGallery({ images, start })} />
    <PackageGallery images={gallery?.images ?? []} start={gallery?.start ?? null} onClose={() => setGallery(null)} />
    <PackageRequest open={request} onClose={() => setRequest(false)} onSuccess={(n, id) => { setName(n); setTicket(id); setRequest(false); }} />
  </div>;
}
