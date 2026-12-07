import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { CalendarCheck, Check, ChevronLeft, ChevronRight, Lock, MapPin, MessageCircle, Printer, X } from "lucide-react";
import { Overlay, OverlayBar } from "@/components/tekillah/overlay/Overlay";
import { BOOK_STEPS, CITY, CONTACT_TIMES, ERRORS, SAVE_ERRORS, STAGES, confirmWindow } from "@/design/booking";
import { CAT_NAMES, type OrderCat, type Pair } from "@/design/store";
import { RequestSaveError, submitOrderRequest } from "@/domain/orderRequests/service";
import { toDigits } from "@/lib/order/order";
import { EMPTY_CONTACT, checkContact, checkReview, hasVenue, longDate, rememberRequest, requestMessage, todayIso, type Contact, type Errors, type OrderRequest, type RequestItem } from "@/lib/order/request";
import { deposit, num } from "@/lib/tklhPackages";
import { buildWhatsappLink } from "@/lib/whatsapp";
import { useOrder } from "@/components/tekillah/store/OrderContext";
import { Money, useTx } from "@/components/tekillah/store/parts";
import { PrintSummary, printSummary } from "./PrintSummary";
import "@/styles/packages.css";
import "@/styles/store.css";
import "@/styles/booking.css";

interface Group { cat: OrderCat; off: boolean; items: RequestItem[] }
function Lines({ groups, small }: { groups: Group[]; small?: boolean }) {
  const { tx, p } = useTx();
  return <>{groups.map(g => <section className="tkk-g" key={g.cat} aria-label={p(CAT_NAMES[g.cat])}>
    <div className="gh"><span>{p(CAT_NAMES[g.cat])}</span>{g.off && <em>{tx("خصم 10%", "10% off")}</em>}</div>
    {g.items.map((i, n) => <div className="tkk-it" key={n}><div><b>{p(i.name)}{i.qty > 1 ? ` × ${i.qty}` : ""}</b>{!small && p(i.detail) && <small>{p(i.detail)}</small>}</div><span><Money n={i.unit * i.qty} /></span></div>)}
  </section>)}</>;
}
function Sums({ sub, discount, total }: { sub: number; discount: number; total: number }) {
  const { tx } = useTx();
  return <div className="tkk-sum">
    <div><span>{tx("المجموع", "Subtotal")}</span><span><Money n={sub} /></span></div>
    {discount > 0 && <div className="dis"><span>{tx("خصم حنا لك تِكله", "TKLH discount")}</span><span>−<Money n={discount} /></span></div>}
    <div className="tot"><b>{tx("الإجمالي المبدئي", "Preliminary total")}</b><b><Money n={total} /></b></div>
    <div className="dep"><span>{tx("العربون بعد التأكيد", "Deposit after confirmation")}</span><span><Money n={deposit(total)} /></span></div>
  </div>;
}
/** «ما تدفع شي الحين…»: the time window appears only when the owner has set it. */
export const calmNote = (ar: boolean) => (ar
  ? `ما تدفع شي الحين. نأكد التوفر مع القاعة والمزودين${confirmWindow ? ` ${confirmWindow[0]}` : ""}، والعربون بعد التأكيد.`
  : `You pay nothing now. We check availability with the venue and the providers and get back to you${confirmWindow ? ` ${confirmWindow[1]}` : ""}, and the deposit comes after confirmation.`);

/** «ثبّت طلبك»: review, contact details, then the saved request. Nothing is charged and nothing typed is kept in the browser. */
export default function BookingFlow() {
  const o = useOrder(); const { ar, tx, p, dir } = useTx(); const k = ar ? 0 : 1;
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [c, setC] = useState<Contact>(EMPTY_CONTACT); const [err, setErr] = useState<Errors>({});
  const [busy, setBusy] = useState(false); const [fail, setFail] = useState<"save" | "rate" | null>(null); const [locating, setLocating] = useState(false);
  const [done, setDone] = useState<{ req: OrderRequest; name: string; phone: string } | null>(null);
  const panel = useRef<HTMLDivElement>(null); const title = useRef<HTMLHeadingElement>(null); const wasOpen = useRef(false); const lastStep = useRef(step);
  // a new visit starts clean before it is painted; the sent request stays drawn while its window closes
  useLayoutEffect(() => {
    if (o.booking && !wasOpen.current) { if (done) setDone(null); setStep(1); setErr({}); setFail(null); setC(x => ({ ...x, name: x.name || o.name })); }
    wasOpen.current = o.booking;
  }, [o.booking]); // eslint-disable-line react-hooks/exhaustive-deps
  // a new step starts at its title, so a screen reader hears where it is
  useEffect(() => { if (lastStep.current !== step) { lastStep.current = step; panel.current?.querySelector(".tkk-bd")?.scrollTo(0, 0); title.current?.focus(); } }, [step]);

  const close = () => { if (busy) return; o.closeBooking(); if (done) setC(EMPTY_CONTACT); };
  const focusError = () => requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  const set = (patch: Partial<Contact>, key?: keyof Errors) => { setC(x => ({ ...x, ...patch })); if (key && err[key]) setErr(({ [key]: _gone, ...rest }) => rest); };
  const count = (v: string) => toDigits(v).replace(/\D/g, "").slice(0, 4);
  const msg = (key: keyof Errors) => { const error = err[key]; return error ? p(ERRORS[error]) : ""; };
  const next = () => { const e = checkReview(o.form); setErr(e); if (Object.keys(e).length) focusError(); else setStep(2); };
  const locate = () => {
    if (!navigator.geolocation) { setErr(e => ({ ...e, location: "locDenied" })); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      pos => { setLocating(false); set({ location: `https://maps.google.com/?q=${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}` }, "location"); },
      () => { setLocating(false); setErr(e => ({ ...e, location: "locDenied" })); }, { timeout: 10000 });
  };
  const send = async () => {
    if (busy) return;
    const e = checkContact(c, o.lines); setErr(e); if (Object.keys(e).length) { focusError(); return; }
    setBusy(true); setFail(null);
    try {
      const req = await submitOrderRequest(o.lines, o.form, c, ar ? "ar" : "en");
      rememberRequest(req); setDone({ req, name: c.name.trim(), phone: c.phone.trim() }); setStep(3);
      o.clear(); o.closeDrawer(); // only after the request is saved
    } catch (x) { setFail(x instanceof RequestSaveError ? x.reason : "save"); } finally { setBusy(false); }
  };

  const t = o.totals; const Next = ar ? ChevronLeft : ChevronRight; const Back = ar ? ChevronRight : ChevronLeft;
  const groups: Group[] = t.groups.map(g => ({ cat: g.cat, off: g.discount > 0, items: g.items }));
  const needLocation = !hasVenue(o.lines); const ready1 = !Object.keys(checkReview(o.form)).length; const ready2 = !Object.keys(checkContact(c, o.lines)).length;
  const req = done?.req;
  const when: Pair[] = req ? [
    ["الحين", "Now"], confirmWindow ?? ["بعد الطلب", "After the request"],
    [`بعد التأكيد · ${num(req.deposit)} ريال`, `After confirmation · SAR ${num(req.deposit)}`], ["بعد العربون", "After the deposit"], [longDate(req.date, true), longDate(req.date, false)],
  ] : [];

  return <Overlay ref={panel} open={o.booking && (step === 3 ? !!req : o.lines.length > 0)} onClose={close} overlayClassName="tks-scrim tkk-scrim" className="tk-store pkg-scope tkk-p" dir={dir} aria-describedby={undefined}
    onPointerDownOutside={e => { if (busy) e.preventDefault(); }}>
    <OverlayBar className="tkk-hd"><div><span className="kick">{tx("ثبّت طلبك", "Confirm your request")}</span><Dialog.Title asChild><h3 ref={title} tabIndex={-1}>{p(BOOK_STEPS[step - 1])}</h3></Dialog.Title></div>
      {step !== 3 && <button type="button" className="tk-x" aria-label={tx("إغلاق", "Close")} onClick={close}><X aria-hidden="true" /></button>}</OverlayBar>
    <ol className="tkk-st" aria-label={tx("خطوات الطلب", "Request steps")}>{BOOK_STEPS.map((s, i) => { const n = i + 1; const state = n < step ? "done" : n === step ? "on" : "";
      return <li key={n} className={state} aria-current={n === step ? "step" : undefined}><b className="ltr">{n < step ? <Check aria-label={tx("تمت", "Done")} /> : n}</b><span>{p(s)}</span></li>; })}</ol>

    {step === 1 && <><div className="tkk-bd"><div className="tkk-cols">
      <div className="tkk-ls"><Lines groups={groups} />
        <button type="button" className="tkk-edit" onClick={() => { o.closeBooking(); o.openDrawer(); }}><Back aria-hidden="true" />{tx("عدّل الطلب", "Edit the order")}</button></div>
      <div className="tkk-side">
        <fieldset className="tkk-f"><legend>{tx("تفاصيل زواجك", "Your wedding details")}</legend>
          <label className="w" htmlFor="tkk-date">{tx("تاريخ الزواج", "Wedding date")}
            <input id="tkk-date" type="date" min={todayIso()} value={o.form.date} aria-invalid={err.date ? true : undefined} aria-describedby={err.date ? "tkk-date-e" : undefined} onChange={e => { o.setForm({ date: e.target.value }); setErr(({ date: _d, ...rest }) => rest); }} />
            {err.date && <em id="tkk-date-e" role="alert">{msg("date")}</em>}</label>
          <label htmlFor="tkk-men">{tx("عدد الرجال", "Number of men")}<input id="tkk-men" inputMode="numeric" value={o.form.men} aria-invalid={err.guests ? true : undefined} aria-describedby={err.guests ? "tkk-guests-e" : undefined} onChange={e => { o.setForm({ men: count(e.target.value) }); setErr(({ guests: _g, ...rest }) => rest); }} /></label>
          <label htmlFor="tkk-women">{tx("عدد النساء", "Number of women")}<input id="tkk-women" inputMode="numeric" value={o.form.women} onChange={e => { o.setForm({ women: count(e.target.value) }); setErr(({ guests: _g, ...rest }) => rest); }} /></label>
          {err.guests && <em id="tkk-guests-e" role="alert">{msg("guests")}</em>}
          <p className="tkk-hint">{tx(`المدينة: ${CITY[0]}. السعر يتأكد على تاريخك وعدد ضيوفك.`, `City: ${CITY[1]}. The price is confirmed for your date and your number of guests.`)}</p>
        </fieldset>
        <Sums sub={t.sub} discount={t.discount} total={t.total} />
        <p className="tkk-calm"><Lock aria-hidden="true" /><span>{calmNote(ar)}</span></p>
      </div></div></div>
      <OverlayBar className="tkk-ft"><button type="button" className="tkb gh" onClick={close}>{tx("كمّل التصفح", "Keep browsing")}</button>
        <button type="button" className={`tkb${ready1 ? "" : " dim"}`} onClick={next}>{tx("التالي: بياناتك", "Next: your details")}<Next aria-hidden="true" /></button></OverlayBar></>}

    {step === 2 && <><div className="tkk-bd"><div className="tkk-cols">
      <div className="tkk-side">
        <fieldset className="tkk-f" disabled={busy}><legend>{tx("وين نتواصل معك؟", "Where do we reach you?")}</legend>
          <label className="w" htmlFor="tkk-name">{tx("اسمك", "Your name")}
            <input id="tkk-name" autoComplete="name" maxLength={80} value={c.name} aria-invalid={err.name ? true : undefined} aria-describedby={err.name ? "tkk-name-e" : undefined} onChange={e => set({ name: e.target.value }, "name")} />
            {err.name && <em id="tkk-name-e" role="alert">{msg("name")}</em>}</label>
          <label className="w" htmlFor="tkk-phone">{tx("رقم الجوال", "Mobile number")}
            <input id="tkk-phone" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="05XXXXXXXX" maxLength={20} value={c.phone} aria-invalid={err.phone ? true : undefined} aria-describedby={err.phone ? "tkk-phone-e" : undefined} onChange={e => set({ phone: toDigits(e.target.value) }, "phone")} />
            {err.phone ? <em id="tkk-phone-e" role="alert">{msg("phone")}</em> : <small>{tx("نرسل لك تأكيد التوفر على الواتساب", "We send you the availability confirmation on WhatsApp")}</small>}</label>
          {needLocation && <div className="w tkk-loc"><label htmlFor="tkk-loc">{tx("موقع المناسبة", "Event location")}</label>
            <span className="tkk-locrow"><input id="tkk-loc" inputMode="url" dir="ltr" placeholder="https://maps.app.goo.gl/…" maxLength={500} value={c.location} aria-invalid={err.location ? true : undefined} aria-describedby={err.location ? "tkk-loc-e" : "tkk-loc-h"} onChange={e => set({ location: e.target.value }, "location")} />
              <button type="button" onClick={locate} disabled={locating}><MapPin aria-hidden="true" /><span>{locating ? tx("نحدد موقعك…", "Finding your location…") : tx("موقعي الحالي", "My current location")}</span></button></span>
            {err.location ? <em id="tkk-loc-e" role="alert">{msg("location")}</em>
              : <small id="tkk-loc-h">{tx("طلبك ما فيه قاعة، فنحتاج وين بتكون المناسبة. من قوقل ماب: اضغط على المكان ← مشاركة ← نسخ الرابط.", "Your order has no venue, so we need to know where the event will be. In Google Maps: press the place → Share → Copy link.")}</small>}</div>}
          <div className="w"><span className="lb" id="tkk-time-l">{tx("أنسب وقت نكلمك فيه", "The best time to call you")}</span>
            <div className="tkk-chips" role="group" aria-labelledby="tkk-time-l">{CONTACT_TIMES.map(([key, name]) => <button key={key} type="button" aria-pressed={c.time === key} onClick={() => set({ time: key })}>{name[k]}</button>)}</div></div>
          <label className="tkk-ok w"><input type="checkbox" checked={c.consent} aria-invalid={err.consent ? true : undefined} aria-describedby={err.consent ? "tkk-ok-e" : undefined} onChange={e => set({ consent: e.target.checked }, "consent")} />
            <span>{tx("أوافق إن تِكله تتواصل معي بخصوص طلبي، حسب ", "I agree that TKLH contacts me about my request, under the ")}<a href="/privacy" target="_blank" rel="noopener noreferrer">{tx("سياسة الخصوصية", "privacy policy")}</a>.</span></label>
          {err.consent && <em id="tkk-ok-e" role="alert">{msg("consent")}</em>}
        </fieldset>
        <p className="tkk-calm"><Lock aria-hidden="true" /><span>{calmNote(ar)}</span></p>
      </div>
      <div className="tkk-mini"><b>{tx("طلبك", "Your order")}</b><span>{tx(`${t.items.length} ${t.items.length === 1 ? "بند" : "بنود"}`, `${t.items.length} ${t.items.length === 1 ? "item" : "items"}`)} · {longDate(o.form.date, ar)}</span>
        <Lines groups={groups} small /><Sums sub={t.sub} discount={t.discount} total={t.total} /></div>
    </div></div>
      <OverlayBar className="tkk-ft">
        {fail && <p className="tkk-fail" role="alert">{p(SAVE_ERRORS[fail])}</p>}
        <button type="button" className="tkb gh" disabled={busy} onClick={() => { setErr({}); setStep(1); }}><Back aria-hidden="true" />{tx("رجوع", "Back")}</button>
        <button type="button" className={`tkb${ready2 ? "" : " dim"}`} aria-busy={busy} onClick={send}>{busy ? tx("نرسل طلبك…", "Sending your request…") : fail ? tx("جرّب مرة ثانية", "Try again") : tx("أرسل طلبي", "Send my request")}</button>
      </OverlayBar></>}

    {step === 3 && req && <><div className="tkk-bd"><div className="tkk-done">
      <div className="tkk-seal" aria-hidden="true"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" className="r0" /><circle cx="50" cy="50" r="46" className="r1" pathLength={1} /></svg><i /></div>
      <h4>{tx("وصل طلبك، وحنا لك تِكله", "Your request arrived, and TKLH has you covered")}</h4>
      <p>{tx("رقم طلبك ", "Your request number is ")}<b className="ltr">{req.ref}</b>{done?.phone && <>{tx(". نرسل لك تأكيد التوفر على ", ". We send you the availability confirmation on ")}<span className="ltr">{done.phone}</span>{confirmWindow ? ` ${p(confirmWindow)}` : ""}.</>}</p>
      <ol className="tkk-next">{STAGES.map((s, i) => <li key={i} className={i === 0 ? "on" : ""} aria-current={i === 0 ? "step" : undefined}><i>{i === 0 && <Check aria-hidden="true" />}</i><div><b>{p(s.long)}</b><small>{p(when[i])}</small></div></li>)}</ol>
      <div className="tkk-acts">
        <Link className="tkb" to="/dashboard?view=request" onClick={() => { close(); o.closeStore(); }}><CalendarCheck aria-hidden="true" />{tx("افتح لوحة زواجك", "Open your wedding dashboard")}</Link>
        <a className="tkb gh" href={buildWhatsappLink({ message: requestMessage(req, ar) })} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />{tx("تابع طلبك على الواتساب", "Follow your request on WhatsApp")}</a>
        <button type="button" className="tkb gh" onClick={printSummary}><Printer aria-hidden="true" />{tx("ملخص الطلب", "Request summary")}</button>
      </div>
      <button type="button" className="tkk-close" onClick={close}>{tx("رجوع للموقع", "Back to the site")}</button>
    </div></div>
      <PrintSummary req={req} name={done?.name} />
    </>}
  </Overlay>;
}
