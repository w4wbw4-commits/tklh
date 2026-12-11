import { useEffect, useState } from "react";
import { catalogImg } from "@/design/images";
import { tabRow } from "@/components/tekillah/overlay/tabRow";
import { Building2, Flower2, Utensils, Coffee, Camera, Music, Volume2, Car, ArrowLeft, ArrowRight, Check, ChevronDown, CalendarDays, Sparkles, X, Info, Gift } from "lucide-react";
import { toast } from "sonner";
import { usePackage } from "../packages/PackageContext";
import { ServiceSheet, pickSlot } from "../packages/ServiceSheet";
import { PackageGallery, TempPhotoDot } from "../packages/PackageGallery";
import { PackageRequest } from "../packages/PackageRequest";
import { submitPackageRequest } from "@/domain/packageRequests/service";
import { fitBudget } from "@/lib/matching/ranking";
import { perGuest, sameServices } from "@/lib/planner/occasion";
import { DecorSummary } from "../decor/DecorChoice";
import { DecorStudio } from "../decor/DecorStudio";
import { DecorCallDialog } from "../decor/DecorCallDialog";
import { initialDesign, saveDesign, writeDraft } from "../decor/studio/studioState";
import { useLocation, useNavigate } from "react-router-dom";
import { lookOf } from "@/lib/packageDeals";
import { DECOR_LOOKS } from "@/design/decorLooks";
import { CAR_THUMB_SIZE } from "@/design/carPhotos";
import { CATALOG } from "@/data/tklhCatalog";
import { signalsOf } from "@/lib/matching/understanding";
import { TIERS, TIER_NAMES, ORDER, SERVICE_NAMES, SVC_SLOTS, grand, venueState, num, svcTotal, svcLabel, slotLine, optionsFor, deposit, paymentSchedule, weekdaySaving, whatsappUrl, extras, tierServices, clearLook, DECOR_SLOTS, OPTIONAL_SLOTS, type Service, type Slot, type GalleryImage } from "@/lib/tklhPackages";
import { venueName, englishWord, serviceText, signalText, optionText, extraText } from "../planner/display";
import { PT, SLOT_T, SVC_EN, TIER_EN, yours } from "@/design/planner";
import { CATEGORIES, EVENT_TYPES, type CategoryDef, type EventTypeKey } from "./journeyData";
import { shortDate, usePt } from "@/components/tekillah/planner/parts";
import "@/styles/packages.css";
import "@/styles/matching.css";
import "@/styles/store.css";
import "@/styles/booking.css";

/** The step 2 tile behind each engine service, so a service keeps the name the visitor picked it by. */
const TILE: Record<Service, string> = { hall: "hall", decor: "decor", dinner: "dinner", hosp: "hospitality", photo: "photography", band: "band", sound: "audio", cars: "cars" };
const icons = { hall: Building2, decor: Flower2, dinner: Utensils, hosp: Coffee, photo: Camera, band: Music, sound: Volume2, cars: Car };

/**
 * Result «رتّبنا لك…»: the model's layout over the site's own package engine (R5), with the latest model's arch cards:
 * each service shows what is inside and opens in place to change it (R8).
 * Every figure comes from the engine and the price file; an untouched ready package keeps its fixed price and shows no line prices.
 * R9: only the services the visitor picked appear; `asks` and `other` are the extra requests the coordinator prices later (never in the total).
 */
export function StepPackage({ city, manual, onEventChange, eventType, budget, openDecor = false, asks = [], other = "" }: { city: string; manual: boolean; onEventChange: (date: string) => void; eventType: EventTypeKey | ""; budget: number | null; openDecor?: boolean; asks?: CategoryDef[]; other?: string }) {
  const { state, tier, selectTier, preview, changeEvent, engine, setState, removeSignal } = usePackage();
  const { ar, tx, sar, dir } = usePt(); const k = ar ? 0 : 1;
  // a ready package only while it is untouched and holds exactly that package's own services
  const fixed = !manual && !state.modified && !engine?.active && sameServices(state.services, tierServices(tier, state.event));
  const [service, setService] = useState<Service | null>(null);
  const [gallery, setGallery] = useState<{ images: GalleryImage[]; start: number } | null>(null);
  const [request, setRequest] = useState(false); const [ticket, setTicket] = useState(""); const [name, setName] = useState("");
  const [autoNext, setAutoNext] = useState(manual);
  // the service opened in place; decor starts open when the customer chose to pick it from our designs (as the model)
  const [openSvc, setOpenSvc] = useState<Service | null>(() => (openDecor && !manual && state.services.includes("decor") ? "decor" : null));
  const [dialog, setDialog] = useState<"studio" | "call" | null>(null);
  const navigate = useNavigate(); const location = useLocation();
  useEffect(() => { if (manual) setService(state.services.includes("hall") ? "hall" : state.services[0] ?? null); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const closeService = () => { if (autoNext && service) { const i = ORDER.indexOf(service); const next = ORDER.slice(i + 1).find(s => state.services.includes(s)); if (next) { setService(next); return; } setAutoNext(false); } setService(null); };

  const hasHall = state.services.includes("hall");
  const hall = CATALOG.venues.find(x => x.id === state.selections.hall);
  const total = grand(state); const saving = weekdaySaving(state); const payments = paymentSchedule(total);
  const valid = total > 0 && (!hasHall || (!!hall && venueState(hall, state.event).ok));
  const svcName = (s: Service) => { const c = CATEGORIES.wedding.find(x => x.key === TILE[s]); return c ? (ar ? c.ar : c.en) : ar ? SERVICE_NAMES[s] : SVC_EN[s]; };
  const tierName = (t: typeof TIERS[number]) => (ar ? TIER_NAMES[t] : TIER_EN[t]);
  const yoursText = yours(eventType)[k];
  const money = (n: number) => <>{num(n)} <small className="sar">{sar}</small></>;
  const Go = ar ? ArrowLeft : ArrowRight;

  if (ticket) return <div className="pkg-scope engine-wizard" dir={dir}><div className="pkg-container"><Check aria-hidden="true" /><h1>{ar ? `وصلتنا باقتك يا ${name}` : `We received your package, ${name}`}</h1><p>{ar ? "رقم طلبك" : "Your request number"} <strong dir="ltr">{ticket}</strong></p><p>{ar ? "نأكد التوفر خلال 24 ساعة، والعربون بعد التأكيد." : "We confirm availability within 24 hours, and the deposit comes after confirmation."}</p>{state.selections.studio && <p>{ar ? "تصوّرك وصل المنسق" : "Your design reached the coordinator"}</p>}<h2>{ar ? "جدول الدفعات" : "Payment schedule"}</h2><div className="pkg-payments"><div>{ar ? "العربون بعد التأكيد" : "Deposit after confirmation"}<strong>{num(payments.first)} {sar}</strong></div><div>{ar ? "قبل شهر" : "A month before"}<strong>{num(payments.month)} {sar}</strong></div><div>{ar ? "قبل أسبوع" : "A week before"}<strong>{num(payments.week)} {sar}</strong></div></div></div></div>;

  const rec = preview(tier).selections; const recommended = rec.hall;
  const hallCost = slotLine("hall", state)?.cost ?? 0;
  const venues = hasHall ? [...optionsFor("hall", state)].sort((a, b) => (Number(b.id === recommended) - Number(a.id === recommended)) || (Number(b.available !== false) - Number(a.available !== false)) || a.cost - b.cost) : [];
  const pickHall = (id: string) => setState(s => ({ ...s, selections: { ...s.selections, hall: id }, modified: true }));
  const addService = (svc: Service) => { setState(s => ({ ...s, services: ORDER.filter(x => s.services.includes(x) || x === svc), modified: true })); if (manual) setService(svc); };
  const diff = (n: number, mine: boolean) => mine ? <span className="rz-d mine">{tx(PT.mine)}</span> : n < 0 ? <span className="rz-d lo">{tx(PT.lower, { n: num(-n) })}</span> : n > 0 ? <span className="rz-d hi" dir="ltr">+{num(n)}</span> : <span className="rz-d eq">{tx(PT.same)}</span>;
  const services = ORDER.filter(s => s !== "hall" && state.services.includes(s));
  const missing = ORDER.filter(s => !state.services.includes(s));
  const sigs = engine?.active ? signalsOf(engine, state.event) : [];
  // the budget is one of the «بنيناها على» chips: removing the chip removes the check, as the model
  const ceiling = engine ? engine.budgetMax : budget;
  // «خلّها ضمن ميزانيتي»: the engine's own step-down, which only re-picks existing options (never a new price)
  const fit = () => { if (!engine?.budgetMax) return; const next = fitBudget(state, engine); setState(() => ({ ...next, modified: true })); toast(tx(grand(next) <= engine.budgetMax ? PT.fitOk : PT.fitNear)); };
  const asked = [...asks.map(c => (ar ? c.ar : c.en)), ...(other ? [tx(PT.otherIs, { x: other })] : [])];
  const each = perGuest(eventType, total, state.event.men + state.event.women);
  const typeText = ar ? state.event.type : (EVENT_TYPES.find(e => e.ar === state.event.type)?.en ?? "");
  const guests = state.event.men + state.event.women;
  const tierTabs = tabRow({ ids: TIERS, value: tier, onChange: selectTier, prefix: "pkg-wizard-tier", label: tx(PT.tiers) });
  const open = (s: Service) => { setAutoNext(false); setService(s); };
  const pick = (slot: Slot, id: string | null) => setState(st => pickSlot(st, slot, id));
  const look = lookOf(state.selections.look); const lookShow = look ? DECOR_LOOKS.find(l => l.name === look.name || l.id === look.id) : null;
  /** The options of one piece, in place: picture cards when the options have photos, plain rows otherwise (the model's rzOptions). */
  const optionList = (slot: Slot) => {
    const cur = slotLine(slot, state)?.cost ?? 0; const inLook = !!look && DECOR_SLOTS.includes(slot);
    const opts = optionsFor(slot, state); const pics = opts.some(o => o.img || o.thumb); const noneOn = !state.selections[slot];
    const none = OPTIONAL_SLOTS.includes(slot) ? <button type="button" className={`rz-opt ${pics ? "card none" : "row"} ${noneOn ? "on" : ""}`} aria-pressed={noneOn} onClick={() => pick(slot, null)}>{!pics && <span className="rz-radio" aria-hidden="true" />}<span className="rz-ot"><strong>{tx(PT.none)}</strong></span>{noneOn ? diff(0, true) : inLook ? null : diff(-cur, false)}</button> : null;
    const items = opts.map(o => { const on = state.selections[slot] === o.id; const t = optionText(slot, o, ar); const ours = rec[slot] === o.id; const tag = on ? diff(0, true) : inLook ? null : diff(o.cost - cur, false);
      return pics
        ? <button key={o.id} type="button" className={`rz-opt card ${on ? "on" : ""}`} aria-pressed={on} disabled={o.available === false} onClick={() => pick(slot, o.id)}><span className="rz-oi">{o.img ? <img {...catalogImg(o.img, "thumb")} alt="" /> : o.thumb ? <img src={o.thumb} alt="" loading="lazy" decoding="async" {...CAR_THUMB_SIZE} /> : <span className="rz-noimg" aria-hidden="true" />}{ours && <em>{tx(PT.ours)}</em>}</span><span className="rz-ot"><strong>{t.name}</strong><small>{t.description}</small></span><span className="rz-op">{num(o.cost)} {sar}</span>{tag}</button>
        : <button key={o.id} type="button" className={`rz-opt row ${on ? "on" : ""}`} aria-pressed={on} disabled={o.available === false} onClick={() => pick(slot, o.id)}><span className="rz-radio" aria-hidden="true" /><span className="rz-ot"><strong>{t.name}{ours && <> <em>{tx(PT.ours)}</em></>}</strong><small>{t.description}</small></span><span className="rz-op">{num(o.cost)} {sar}</span>{tag}</button>; });
    return pics ? <div className="rz-strip">{items}{none}</div> : <div className="rz-rows">{items}{none}</div>;
  };
  /** What is inside a service, readable without opening it: [piece, name, description]. */
  const linesOf = (sv: Service): Array<[string, string, string]> => {
    const slots = SVC_SLOTS[sv];
    // a package look: its own pieces from the decor data (the same ones the customer starts from when changing a piece), with slot, code and line
    if (sv === "decor" && look && !state.selections.lookCustom) { const seeded = { ...state, selections: clearLook(state.selections) };
      const ps = DECOR_SLOTS.flatMap((sl): Array<[string, string, string]> => { const o = slotLine(sl, seeded); if (!o) return []; const t = optionText(sl, o, ar); return [[tx(SLOT_T[sl]), t.name, t.description]]; });
      if (ps.length) return ps; }
    const picks = slots.flatMap((sl): Array<[string, string, string]> => { const o = slotLine(sl, state); if (!o) return []; const t = optionText(sl, o, ar); return [[slots.length > 1 ? tx(SLOT_T[sl]) : "", t.name, t.description]]; });
    const ext = extras(sv, state.event, state.selections).filter(x => !x.optional || state.selections._ex?.[x.key]).map((x): [string, string, string] => { const q = state.quantities[x.key] ?? x.quantity; return ["", `${q > 1 ? `${num(q)} × ` : ""}${extraText(x, ar).name}`, ""]; });
    const all = [...picks, ...ext]; if (all.length) return all;
    const what = serviceText(sv, state, ar); return [["", what || tx(PT.none), ""]];
  };

  return <div className="pkg-scope rz" dir={dir}>
    <header className="rz-head">
      <span className="rz-kicker">{tx(PT.rKick)}</span><h1>{tx(PT.rTitle, { x: yoursText })}</h1>
      <p className="rz-facts">{[typeText, shortDate(state.event.date, ar), city, tx(PT.nGuests, { n: num(guests) }), ceiling ? tx(PT.budgetFact, { n: `${num(ceiling)} ${sar}` }) : ""].filter(Boolean).join(" · ")}</p>
      {sigs.length > 0 && <div className="rz-read"><span><Sparkles className="h-4 w-4" aria-hidden="true" />{tx(PT.builtOn)}</span>{sigs.map(s => <button key={`${s.type}-${s.v ?? s.label}`} type="button" onClick={() => removeSignal(s)} aria-label={tx(PT.drop, { x: engine ? signalText(s,engine,ar) : s.label })}>{engine ? signalText(s,engine,ar) : s.label}<X className="h-3 w-3" aria-hidden="true" /></button>)}</div>}
    </header>
    <div className="rz-layout">
      <div className="rz-main">
        {hasHall && <section className="rz-sec" aria-labelledby="rz-place">
          <div className="rz-sh"><h2 id="rz-place"><span>1</span>{tx(PT.place)}</h2><p>{tx(PT.placeD, { x: yoursText })}</p></div>
          <div className="rz-venues">{venues.map(o => { const on = state.selections.hall === o.id; const ok = o.available !== false; const v = CATALOG.venues.find(x => x.id === o.id);
            return <button key={o.id} type="button" className={`rz-venue ${on ? "on" : ""}`} aria-pressed={on} disabled={!ok} onClick={() => pickHall(o.id)}>
              <span className="rz-vi">{o.img ? <img {...catalogImg(o.img, "card")} alt="" /> : <span className="rz-noimg" aria-hidden="true" />}{o.temp && <TempPhotoDot />}{recommended === o.id && <em>{tx(PT.ours)}</em>}{on && <i><Check className="h-4 w-4" aria-hidden="true" /></i>}</span>
              <span className="rz-vt"><strong>{venueName(o.id,o.name,ar)}</strong>{v && <small>{ar?v.type:englishWord(v.type)} · {ar?v.area:englishWord(v.area)}{v.capMen > 0 && v.capWomen > 0 && <> · {tx(PT.upTo, { n: num(v.capMen + v.capWomen) })}</>}</small>}
                {ok ? <span className="rz-vp"><b>{num(o.cost)}</b> <span className="sar">{sar}</span> {diff(o.cost - hallCost, on)}</span> : <span className="rz-vx">{ar ? (o.reason || tx(PT.noFit)) : tx(PT.noFit)}</span>}</span>
            </button>; })}</div>
          {saving && <div className="rz-hint"><CalendarDays className="h-4 w-4" aria-hidden="true" /><span>{tx(PT.ifMove)} <b>{shortDate(saving.date, ar)}</b> {tx(PT.save)} <b>{num(saving.saving)} {sar}</b></span><button type="button" onClick={() => { changeEvent({ date: saving.date }); onEventChange(saving.date); }}>{tx(PT.move)}</button></div>}
        </section>}
        <section className="rz-sec" aria-labelledby="rz-services">
          <div className="rz-sh"><h2 id="rz-services"><span>{hasHall ? 2 : 1}</span>{tx(PT.services)}</h2><p>{tx(PT.servicesD)}</p></div>
          <ul className="rz-list rz-arches">{services.map(s => { const Icon = icons[s]; const isOpen = openSvc === s; const slots = SVC_SLOTS[s];
            const photo = slots.map(sl => slotLine(sl, state)).find(x => x?.img); const cover = s === "decor" && lookShow && !state.selections.lookCustom ? `/decor/${lookShow.id}-c.webp` : null;
            const det = linesOf(s); const shown = isOpen ? det : det.slice(0, 3); const more = det.length - 3; const label = `${svcName(s)}: ${tx(isOpen ? PT.close : PT.edit)}`;
            const toggle = () => { setAutoNext(false); setOpenSvc(isOpen ? null : s); };
            return <li className={`rz-item rz-arch ${isOpen ? "open" : ""}`} key={s}><div className="rz-ac">
              <button type="button" className="rz-aimg" aria-expanded={isOpen} aria-label={label} onClick={toggle}>{cover ? <img src={cover} alt="" width={480} height={528} loading="lazy" decoding="async" /> : photo?.img ? <img {...catalogImg(photo.img, "card")} alt="" /> : <span className="rz-aic"><Icon strokeWidth={1.3} aria-hidden="true" /></span>}</button>
              <div className="rz-abody"><div className="rz-atop"><strong>{svcName(s)}</strong><span className="rz-pr">{fixed ? <small>{tx(PT.inPackage)}</small> : money(svcTotal(s, state))}</span></div>
                <ul className="rz-alines">{shown.map(([l, n, d], i) => <li key={i}><Check strokeWidth={2} aria-hidden="true" /><span>{l && <em>{l}</em>}<b>{n}</b>{d && <small>{d}</small>}</span></li>)}{!isOpen && more > 0 && <li className="rz-amore">{tx(more === 1 ? PT.pieceMore : PT.piecesMore, { n: more })}</li>}</ul>
                <button type="button" className="rz-aedit" aria-expanded={isOpen} onClick={toggle}>{tx(isOpen ? PT.close : PT.edit)}<span className="rz-chev"><ChevronDown className="h-4 w-4" aria-hidden="true" /></span></button>
              </div></div>
              {isOpen && <div className="rz-panel">
                {s === "decor" ? <>
                  <div className="rz-look">{lookShow && <img src={`/decor/${lookShow.id}-c.webp`} alt="" width={96} height={110} loading="lazy" decoding="async" />}
                    <div><strong>{lookShow ? (ar ? lookShow.name : lookShow.nameEn) : look ? look.name : tx(PT.lookDefault)}</strong><small>{look && ar ? look.text : tx(PT.lookDefaultD)}</small>{lookShow && <span className="rz-dots" aria-hidden="true">{lookShow.colors.map(c => <i key={c} style={{ background: c }} />)}</span>}</div>
                    <div className="rz-look-act"><button type="button" className="p" aria-haspopup="dialog" onClick={() => setDialog("studio")}>{state.selections.studio ? tx(PT.lookEdit) : tx(PT.lookPick, { x: yoursText })}</button><button type="button" className="g" aria-haspopup="dialog" onClick={() => setDialog("call")}>{tx(PT.lookCall)}</button></div></div>
                  <details className="rz-detail"><summary>{tx(PT.pieces)}</summary>{slots.map(sl => <div className="rz-slot" key={sl}><h4>{tx(SLOT_T[sl])}</h4>{optionList(sl)}</div>)}</details>
                </> : slots.map(sl => <div className="rz-slot" key={sl}>{(slots.length > 1 || s === "hosp") && <h4>{tx(SLOT_T[sl])}</h4>}{optionList(sl)}</div>)}
                <button type="button" className="rz-more" aria-haspopup="dialog" onClick={() => open(s)}>{tx(s === "hosp" || s === "sound" || s === "dinner" ? PT.addons : PT.allDetails)} <Go className="h-4 w-4" aria-hidden="true" /></button>
              </div>}
            </li>; })}</ul>
          {asked.length > 0 && <div className="rz-extra"><Gift className="h-4 w-4" aria-hidden="true" /><span>{tx(PT.extraLead)} <b>{asked.join(" · ")}</b>. {tx(PT.extraTail)}</span></div>}
          <DecorSummary />
          {missing.length > 0 && <div className="rz-add"><span>{tx(PT.add)}</span>{missing.map(s => <button key={s} type="button" onClick={() => addService(s)}>+ {svcName(s)}</button>)}</div>}
        </section>
      </div>
      <aside className="rz-sum" aria-label={tx(PT.sumKick, { x: yoursText })}>
        <span className="rz-kicker">{tx(PT.sumKick, { x: yoursText })}</span>
        <strong className="rz-total">{money(total)}</strong>
        <p className="rz-per">{each != null ? tx(PT.perGuest, { n: `${num(each)} ${sar}`, d: `${num(deposit(total))} ${sar}` }) : tx(PT.deposit, { n: `${num(deposit(total))} ${sar}` })}</p>
        {ceiling ? (total > ceiling
          ? <div className="rz-budget over"><span>{tx(PT.overBudget, { n: `${num(total - ceiling)} ${sar}` })}</span>{engine?.budgetMax ? <button type="button" onClick={fit}>{tx(PT.fit)}</button> : null}</div>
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
    {dialog === "studio" && <DecorStudio initial={initialDesign(state.selections)} onClose={() => setDialog(null)} onSave={d => { setState(p => saveDesign(p, d)); setDialog(null); }} onOpenFull={d => { writeDraft(d); setDialog(null); navigate(`/studio?from=${encodeURIComponent(location.pathname + location.search)}`); }} />}
    {dialog === "call" && <DecorCallDialog onClose={() => setDialog(null)} onSaved={c => { setState(p => ({ ...p, selections: { ...p.selections, decorCall: c, decorMode: "call" } })); setDialog(null); }} />}
    <PackageRequest open={request} onClose={() => setRequest(false)} onSuccess={(n, id) => { setName(n); setTicket(id); setRequest(false); }}
      send={asks.length || other ? (n, p) => submitPackageRequest(n, p, tier, { ...state, selections: { ...state.selections, asks: { items: asks.map(c => c.ar), ...(other ? { other } : {}) } } }) : undefined} />
  </div>;
}
