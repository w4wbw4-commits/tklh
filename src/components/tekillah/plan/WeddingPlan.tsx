import { useState, type FormEvent, type ReactNode } from "react";
import { ThemeToggle } from "@/components/tekillah/ThemeToggle";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Clock, Copy, FileText, Home, LayoutGrid, MessageCircle, Printer, Star, Users, X, type LucideIcon } from "lucide-react";
import { tabRow } from "@/components/tekillah/overlay/tabRow";
import { CAR_THUMB_SIZE } from "@/design/carPhotos";
import { CITY, STAGES, confirmWindow } from "@/design/booking";
import { CAT_NAMES } from "@/design/store";
import { DAY_ORDER, OWNER_TAGS, PLAN_TABS, TIMELINE, type PlanTab } from "@/design/timeline";
import { toDigits } from "@/lib/order/order";
import { guestsText, loadPlan, longDate, requestMessage, savePlan, type OrderRequest, type PlanState } from "@/lib/order/request";
import { num } from "@/lib/tklhPackages";
import { buildWhatsappLink } from "@/lib/whatsapp";
import { Money, useTx } from "@/components/tekillah/store/parts";
import { PrintSummary, printSummary } from "@/components/tekillah/booking/PrintSummary";
import "@/styles/packages.css";
import "@/styles/store.css";
import "@/styles/booking.css";

const ICONS: Record<PlanTab, LucideIcon> = { ov: Home, tl: Clock, vd: LayoutGrid, gs: Users, iv: FileText, dy: Star };
const TAB_IDS = PLAN_TABS.map(t => t[0]);
const DAY = 864e5;

/**
 * «لوحة زواجك» for a request sent from this device. The request has no status yet, so the bar stays on step 1;
 * ticks and the guest list live on the device only (`tklh_plan_<request>`).
 */
export default function WeddingPlan({ request: R, signedIn, top, eventsLink }: { request: OrderRequest; signedIn: boolean; top?: ReactNode; eventsLink?: boolean }) {
  const { ar, tx, p, dir } = useTx(); const nav = useNavigate(); const loc = useLocation();
  const [plan, setPlan] = useState<PlanState>(() => loadPlan(R.ref)); const [copied, setCopied] = useState(false);
  const update = (next: PlanState) => { setPlan(next); savePlan(R.ref, next); };
  const hash = loc.hash.slice(1) as PlanTab; const tab: PlanTab = TAB_IDS.includes(hash) ? hash : "ov";
  const go = (id: PlanTab) => nav({ search: loc.search, hash: id }, { replace: true });
  const jump = (id: PlanTab) => { go(id); requestAnimationFrame(() => document.getElementById(`tkp-tab-${id}`)?.focus()); };
  const tabs = tabRow<PlanTab>({ ids: TAB_IDS, value: tab, onChange: go, prefix: "tkp-tab", label: tx("أقسام لوحة زواجك", "Sections of your wedding dashboard"), panelId: "tkp-panel" });

  const wedding = new Date(`${R.date}T12:00:00`); const today = new Date(); today.setHours(12, 0, 0, 0);
  const days = Math.max(0, Math.round((wedding.getTime() - today.getTime()) / DAY));
  const short = (d: Date) => new Intl.DateTimeFormat(ar ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { day: "numeric", month: "long" }).format(d);
  const before = (n: number) => short(new Date(wedding.getTime() - n * DAY));
  const has = (cat?: string) => !cat || (R.covers as string[]).includes(cat);
  const groups = TIMELINE.map(g => ({ ...g, tasks: g.tasks.filter(t => has(t.needs)) })).filter(g => g.tasks.length);
  const mine = groups.flatMap(g => g.tasks.filter(t => t.who === "me")); const doneN = mine.filter(t => plan.done[t.id]).length;
  const listed = (side: "m" | "w") => plan.guests.filter(g => g.side === side).reduce((sum, g) => sum + g.count, 0);
  const ask = buildWhatsappLink({ message: requestMessage(R, ar, tx("أبي أسأل عن تأكيد التوفر", "I would like to ask about the availability confirmation")) });
  const dayOrder = DAY_ORDER.filter(x => has(x.needs));

  const addGuest = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget; const data = new FormData(f);
    const name = String(data.get("name") ?? "").trim().slice(0, 80); if (!name) return;
    const count = Math.min(999, Math.max(1, Number(toDigits(String(data.get("count") ?? "")).replace(/\D/g, "")) || 1));
    update({ ...plan, guests: [...plan.guests, { name, side: data.get("side") === "w" ? "w" : "m", count }] });
    f.reset(); f.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
  };
  const copyGuests = async () => {
    const text = plan.guests.map(g => `${g.name} · ${g.side === "m" ? tx("رجال", "Men") : tx("نساء", "Women")} · ${g.count}`).join("\n");
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); }
  };

  return <div className="tk-store pkg-scope tk-plan" dir={dir}>
    <header className="tkp-bar"><Link to="/" aria-label={tx("تِكله، الرئيسية", "TKLH, home")}><i className="tkp-logo" aria-hidden="true" /></Link><span className="t">{tx("لوحة زواجك", "Your wedding dashboard")}</span>
      {eventsLink && <Link className="gh" to="/dashboard?view=events">{tx("حجوزاتك", "Your bookings")}</Link>}
      {!signedIn && <Link className="gh" to="/auth?redirect=/dashboard">{tx("سجّل دخولك", "Sign in")}</Link>}
      <ThemeToggle /><Link className="b" to="/">{tx("الرئيسية", "Home")}</Link></header>
    <main className="tkp-wrap">
      {top}
      {!signedIn && <p className="tkp-note"><span>{tx("طلبك محفوظ على هذا الجهاز بس. سجّل دخولك عشان يكون حسابك جاهز.", "Your request is kept on this device only. Sign in so your account is ready.")}</span><Link to="/auth?redirect=/dashboard">{tx("سجّل دخولك", "Sign in")}</Link></p>}
      <section className="tkp-hero" aria-label={tx("طلبك", "Your request")}>
        <div className="tkp-card"><span className="tkp-kick">{tx("لوحة زواجك", "Your wedding dashboard")}</span>
          <h1>{R.firstName ? tx(`زواج ${R.firstName}`, `${R.firstName}'s wedding`) : tx("زواجك", "Your wedding")}</h1>
          <div className="tkp-meta"><span>{longDate(R.date, ar)}</span><span>{p(CITY)}</span><span>{R.men > 0 && R.women > 0 ? tx(`${num(R.men)} رجل · ${num(R.women)} امرأة`, `${num(R.men)} men · ${num(R.women)} women`) : guestsText(R.men, R.women, ar)}</span><span>{tx("طلب رقم ", "Request ")}<b className="ltr">{R.ref}</b></span></div>
          <ol className="tkp-steps" aria-label={tx("مراحل حجزك", "Stages of your booking")}>{STAGES.map((s, i) =>
            <li key={i} className={i === 0 ? "on" : ""} aria-current={i === 0 ? "step" : undefined}><i className="ltr">{i + 1}</i><span>{p(s.short)}</span></li>)}</ol>
        </div>
        <div className="tkp-card tkp-count" role="group" aria-label={tx(`باقي على زواجك ${days} يوم`, `${days} days to your wedding`)}>
          <span>{tx("باقي على زواجك", "To your wedding")}</span><b className="ltr">{days}</b><span>{tx("يوم", days === 1 ? "day" : "days")}</span><small>{short(wedding)}</small></div>
      </section>

      <div className="tkp-tabs" {...tabs.list}>{PLAN_TABS.map(([id, name]) => { const Icon = ICONS[id];
        return <button key={id} type="button" {...tabs.tab(id)} onClick={() => go(id)}><Icon aria-hidden="true" />{p(name)}</button>; })}</div>

      <section className="tkp-panel" key={tab} {...tabs.panel} tabIndex={0}>
        {tab === "ov" && <div className="tkp-grid">
          <div className="tkp-card tkp-next wide"><span className="tkp-pill">{tx("الخطوة الجاية", "The next step")}</span>
            <h3>{confirmWindow ? tx(`نأكد التوفر ${confirmWindow[0]}`, `We confirm availability ${confirmWindow[1]}`) : p(STAGES[1].long)}</h3>
            <p className="tkp-s">{tx("نكلم القاعة والمزودين على تاريخك، ونرسل لك التأكيد على الواتساب. بعدها تدفع العربون ونثبّت حجزك. ما يندفع شي قبل التأكيد.", "We talk to the venue and the providers about your date, and send you the confirmation on WhatsApp. Then you pay the deposit and we fix your booking. Nothing is paid before confirmation.")}</p>
            <div className="tkp-acts"><a className="tkb" href={ask} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />{tx("اسأل عن طلبك", "Ask about your request")}</a>
              <button type="button" className="tkb gh" onClick={() => jump("tl")}>{tx("شوف خطتك", "See your plan")}</button></div></div>
          <div className="tkp-card"><h3>{tx("طلبك", "Your request")}</h3>
            <dl className="tkp-kv"><div><dt>{tx("البنود", "Items")}</dt><dd>{R.items.length}</dd></div><div><dt>{tx("الإجمالي المبدئي", "Preliminary total")}</dt><dd><Money n={R.total} /></dd></div><div><dt>{tx("العربون بعد التأكيد", "Deposit after confirmation")}</dt><dd><Money n={R.deposit} /></dd></div></dl>
            <div className="tkp-acts"><button type="button" className="tkb gh" onClick={() => jump("iv")}><FileText aria-hidden="true" />{tx("التفاصيل", "Details")}</button></div></div>
          <div className="tkp-card"><h3>{tx("مهامك", "Your tasks")}</h3><div className="tkp-big">{doneN} / {mine.length}</div>
            <div className="tkp-bar2" aria-hidden="true"><i style={{ width: `${mine.length ? (doneN / mine.length) * 100 : 0}%` }} /></div>
            <p className="tkp-s">{tx("علّم اللي خلّصته.", "Tick what you have finished.")}</p>
            <div className="tkp-acts"><button type="button" className="tkb gh" onClick={() => jump("tl")}><Clock aria-hidden="true" />{tx("الخط الزمني", "Timeline")}</button></div></div>
          <div className="tkp-card"><h3>{tx("الضيوف", "Guests")}</h3>
            <dl className="tkp-kv"><div><dt>{tx("رجال", "Men")}</dt><dd>{num(R.men)}</dd></div><div><dt>{tx("نساء", "Women")}</dt><dd>{num(R.women)}</dd></div><div><dt>{tx("في قائمتك", "On your list")}</dt><dd>{num(listed("m") + listed("w"))}</dd></div></dl>
            <div className="tkp-acts"><button type="button" className="tkb gh" onClick={() => jump("gs")}><Users aria-hidden="true" />{tx("القائمة", "The list")}</button></div></div>
          <div className="tkp-card"><h3>{tx("منسقك", "Your coordinator")}</h3>
            <div className="tkp-coord"><span className="av" aria-hidden="true"><i /></span><div><b>{tx("يتعيّن بعد العربون", "Assigned after the deposit")}</b><p className="tkp-s">{tx("منسق واحد معك من أول جلسة لين آخر الليلة.", "One coordinator with you from the first session to the end of the night.")}</p></div></div>
            <div className="tkp-chips">{[...new Set(R.items.map(i => i.cat))].map(c => <span key={c}>{p(CAT_NAMES[c])}</span>)}</div></div>
        </div>}

        {tab === "tl" && <div className="tkp-tl">{groups.map(g => <section key={g.id}><h4>{p(g.title)}<small>{g.before == null ? tx("الحين", "Now") : g.before === 0 ? longDate(R.date, ar) : before(g.before)}</small></h4>
          <ul>{g.tasks.map(t => <li key={t.id}>{t.who === "me"
            ? <label className={`tkp-task${plan.done[t.id] ? " done" : ""}`}><input type="checkbox" checked={!!plan.done[t.id]} onChange={e => update({ ...plan, done: { ...plan.done, [t.id]: e.target.checked } })} /><span className="tx">{p(t.text)}</span><span className="who me">{p(OWNER_TAGS.me)}</span></label>
            : <div className="tkp-task"><span className="st" aria-hidden="true" /><span className="tx">{p(t.text)}</span><span className="who tklh">{p(OWNER_TAGS.tklh)}</span></div>}</li>)}</ul></section>)}</div>}

        {tab === "vd" && <div className="tkp-vend">{R.items.map((i, n) => <div className={`tkp-card tkp-vc${i.thumb ? " th" : ""}`} key={n}>{i.thumb && <img src={i.thumb} alt="" loading="lazy" decoding="async" {...CAR_THUMB_SIZE} />}
          <div><span className="tkp-kick">{p(CAT_NAMES[i.cat])}</span><b>{p(i.name)}{i.qty > 1 ? ` × ${i.qty}` : ""}</b>{p(i.detail) && <small>{p(i.detail)}</small>}<span className="tkp-state">{tx("بانتظار التأكيد", "Awaiting confirmation")}</span></div></div>)}</div>}

        {tab === "gs" && <div className="tkp-gst">
          <div className="tkp-card"><h3>{tx("عدد الضيوف", "Guest count")}</h3>
            <dl className="tkp-kv"><div><dt>{tx("رجال في طلبك", "Men in your request")}</dt><dd>{num(R.men)}</dd></div><div><dt>{tx("رجال في قائمتك", "Men on your list")}</dt><dd>{num(listed("m"))}</dd></div>
              <div><dt>{tx("نساء في طلبك", "Women in your request")}</dt><dd>{num(R.women)}</dd></div><div><dt>{tx("نساء في قائمتك", "Women on your list")}</dt><dd>{num(listed("w"))}</dd></div></dl>
            <p className="tkp-s" style={{ marginTop: 10 }}>{tx("العدد النهائي تأكده معنا قبل الزواج بشهر، والسعر يتعدل عليه.", "You confirm the final count with us a month before the wedding, and the price is adjusted to it.")}</p></div>
          <div className="tkp-card"><h3>{tx("قائمة الضيوف", "Guest list")}</h3><p className="tkp-s">{tx("اكتب العائلات أو الأسماء وعددهم. تنحفظ في جهازك بس.", "Write the families or names and how many they are. It is kept on your device only.")}</p>
            <form className="tkp-gadd" onSubmit={addGuest}>
              <input name="name" maxLength={80} required autoComplete="off" aria-label={tx("الاسم", "Name")} placeholder={tx("مثلًا: عائلة أبو خالد", "For example: the Abu Khalid family")} />
              <select name="side" defaultValue="m" aria-label={tx("القسم", "Side")}><option value="m">{tx("رجال", "Men")}</option><option value="w">{tx("نساء", "Women")}</option></select>
              <input name="count" inputMode="numeric" defaultValue="1" maxLength={3} aria-label={tx("العدد", "Count")} />
              <button type="submit" className="tkb">{tx("أضف", "Add")}</button></form>
            {plan.guests.length ? <><ul className="tkp-glist">{plan.guests.map((g, n) => <li key={n}><b>{g.name}</b><small>{g.side === "m" ? tx("رجال", "Men") : tx("نساء", "Women")} · <span className="ltr">{g.count}</span></small>
              <button type="button" aria-label={tx(`احذف ${g.name}`, `Remove ${g.name}`)} onClick={() => { setCopied(false); update({ ...plan, guests: plan.guests.filter((_, k) => k !== n) }); }}><X aria-hidden="true" /></button></li>)}</ul>
              <div className="tkp-acts"><button type="button" className="tkb gh" onClick={copyGuests}><Copy aria-hidden="true" /><span aria-live="polite">{copied ? tx("تم النسخ", "Copied") : tx("انسخ القائمة", "Copy the list")}</span></button></div></>
              : <p className="tkp-empty">{tx("قائمتك فاضية. أضف أول عائلة.", "Your list is empty. Add the first family.")}</p>}</div>
        </div>}

        {tab === "iv" && <div className="tkp-grid">
          <div className="tkp-card wide"><h3>{tx("ملخص الطلب", "Request summary")}</h3>
            <div className="tkp-tw" tabIndex={0} role="group" aria-label={tx("بنود الطلب", "Request items")}><table className="tkp-table"><thead><tr><th>{tx("البند", "Item")}</th><th>{tx("الكمية", "Qty")}</th><th className="n">{tx("السعر", "Price")}</th></tr></thead>
              <tbody>{R.items.map((i, n) => <tr key={n}><td>{p(i.name)}{p(i.detail) && <small>{p(i.detail)}</small>}</td><td className="ltr">{i.qty}</td><td className="n"><Money n={i.unit * i.qty} /></td></tr>)}</tbody></table></div>
            <dl className="tkp-kv" style={{ marginTop: 12 }}><div><dt>{tx("المجموع", "Subtotal")}</dt><dd><Money n={R.sub} /></dd></div>
              {R.discount > 0 && <div><dt>{tx("خصم حنا لك تِكله", "TKLH discount")}</dt><dd>−<Money n={R.discount} /></dd></div>}
              <div><dt>{tx("الإجمالي المبدئي", "Preliminary total")}</dt><dd><Money n={R.total} /></dd></div></dl>
            <div className="tkp-acts"><button type="button" className="tkb gh" onClick={printSummary}><Printer aria-hidden="true" />{tx("اطبع الملخص", "Print the summary")}</button></div></div>
          <div className="tkp-card"><h3>{tx("الدفعات", "Payments")}</h3>
            <div className="tkp-pay"><div className="r"><b>{tx("العربون", "Deposit")}</b><span className="am"><Money n={R.deposit} /></span><small>{tx("بعد تأكيد التوفر", "After availability is confirmed")}</small></div>
              <div className="r"><b>{tx("الباقي", "The rest")}</b><span className="am"><Money n={R.total - R.deposit} /></span><small>{tx("قبل الزواج حسب العقد", "Before the wedding, as the contract says")}</small></div></div>
            <p className="tkp-empty">{tx("فواتيرك وإيصالات الدفع تطلع هنا بعد ما نثبّت الحجز.", "Your invoices and payment receipts appear here once we fix the booking.")}</p></div>
        </div>}

        {tab === "dy" && <div className="tkp-grid"><div className="tkp-card wide"><h3>{tx("يوم زواجك بالترتيب", "Your wedding day in order")}</h3><p className="tkp-s">{tx("الأوقات يحددها منسقك معك.", "Your coordinator sets the times with you.")}</p>
          <ol className="tkp-run">{dayOrder.map((x, n) => <li key={x.id}><i className="ltr">{n + 1}</i><div><b>{p(x.title)}</b><small>{p(x.note)}</small></div></li>)}</ol></div>
          <div className="tkp-card"><h3>{tx("تواصل معنا", "Contact us")}</h3><p className="tkp-s">{tx("أي سؤال عن يوم زواجك، كلّمنا على الواتساب.", "For any question about your wedding day, message us on WhatsApp.")}</p>
            <div className="tkp-acts"><a className="tkb gh" href={buildWhatsappLink({ message: requestMessage(R, ar) })} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />{tx("كلّم تِكله", "Message TKLH")}</a></div></div></div>}
      </section>
    </main>
    <PrintSummary req={R} />
  </div>;
}

