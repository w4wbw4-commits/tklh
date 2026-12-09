import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Building2, Camera, Car, Coffee, Flame, Flower2, Music, Smartphone, Sparkles, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { V2, type Deal } from "@/data/tklhCatalog.v2";
import { SECTIONS, dealLines, dealsOf, type Section } from "@/lib/packageDeals";
import { DEFAULT_EVENT, num } from "@/lib/tklhPackages";
import { tabRow } from "@/components/tekillah/overlay/tabRow";
import { FEATURED_LABEL, FEATURED_TIER, PACKAGE_NAMES, SECTION_NAMES, VENUE_EN } from "@/design/packageNames";
import { STAGE_CARDS, lookByName, lookImage, type StageSpot } from "@/design/decorLooks";
import { PackageWindow } from "./PackageWindow";
import "@/styles/packages.css";
import "@/styles/packages-stage.css";
import "@/styles/stage.css";

export const LINE_ICONS: Record<string, LucideIcon> = { "المكان": Building2, "الضيافة": Coffee, "العشاء": UtensilsCrossed, "التصوير": Camera, "التنسيق": Flower2, "الفرقة": Music, "سيارة العريس": Car, "البخور والعود": Flame, "الزفة": Sparkles, "المحتوى": Smartphone };
const VENUE = V2.venues.find(v => v.id === "amsiya") ?? V2.venues[0];

/** Guests the package prices are worked out for today (the project's own basis, per section). */
export function guestsText(section: Section, ar: boolean) {
  const men = ar ? `${num(DEFAULT_EVENT.men)} رجل` : `${num(DEFAULT_EVENT.men)} men`;
  const women = ar ? `${num(DEFAULT_EVENT.women)} امرأة` : `${num(DEFAULT_EVENT.women)} women`;
  return section === "men" ? men : section === "women" ? women : ar ? `${men} و${women}` : `${men} and ${women}`;
}

/** Homepage packages stage: 3 sections × الباقة 1 · 2 · 3 from the approved price file, each on a hand-held card. A card opens the package window. */
const AUTO_MS = 8000;
const TAB_FULL: Record<Section, [string, string]> = { men: ["باقات الرجال", "Men’s packages"], women: ["باقات النساء", "Women’s packages"], both: ["باقات القسمين", "Both sections"] };
const TAB_SHORT: Record<Section, [string, string]> = { men: ["الرجال", "Men"], women: ["النساء", "Women"], both: ["القسمين", "Both"] };

export function PackagesStage({ replica = false }: { replica?: boolean } = {}) {
  const { i18n } = useTranslation(); const ar = i18n.language?.startsWith("ar") ?? true; const tx = (a: string, e: string) => (ar ? a : e);
  const [section, setSection] = useState<Section>("both"); const [open, setOpen] = useState<Deal | null>(null); const pressed = useRef<HTMLElement | null>(null);
  const sar = tx("ر.س", "SAR");
  const tabs = tabRow<Section>({ ids: SECTIONS as readonly Section[], value: section, onChange: setSection, prefix: "pkg-tab", label: tx("قسم الباقة", "Package section"), panelId: "pkg-stage-panel" });
  // The photo follows the card's place on screen: the hand on the outer side holds the outer card.
  const spots: StageSpot[] = ar ? ["r", "c", "l"] : ["l", "c", "r"];
  // Replica homepage: the sections advance on their own (as in the approved model) until the visitor picks one or pauses.
  const [paused, setPaused] = useState(false); const root = useRef<HTMLElement>(null); const bar = useRef<HTMLDivElement>(null); const thumb = useRef<HTMLSpanElement>(null); const prog = useRef<HTMLElement>(null);
  const live = useRef({ open: false, paused: false }); live.current = { open: !!open, paused };
  useEffect(() => {
    if (!replica || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, last = 0, el = 0, vis = false, hold = false;
    const io = new IntersectionObserver(es => { vis = es[0].isIntersecting; }, { threshold: 0.25 }); if (root.current) io.observe(root.current);
    const b = bar.current; const on = () => { hold = true; }; const off = () => { hold = false; };
    b?.addEventListener("pointerenter", on); b?.addEventListener("pointerleave", off); b?.addEventListener("focusin", on); b?.addEventListener("focusout", off);
    const tick = (t: number) => {
      const dt = last ? Math.min(100, t - last) : 0; last = t;
      if (!live.current.paused && !live.current.open && vis && !hold && !document.hidden) {
        el += dt; prog.current?.style.setProperty("--p", (el / AUTO_MS).toFixed(4));
        if (el >= AUTO_MS) { el = 0; prog.current?.style.setProperty("--p", "0"); setSection(cur => SECTIONS[(SECTIONS.indexOf(cur) + 1) % SECTIONS.length] as Section); }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); io.disconnect(); b?.removeEventListener("pointerenter", on); b?.removeEventListener("pointerleave", off); b?.removeEventListener("focusin", on); b?.removeEventListener("focusout", off); };
  }, [replica]);
  useLayoutEffect(() => {
    if (!replica) return;
    const place = () => { const b = bar.current, th = thumb.current; const cur = b?.querySelector<HTMLElement>('[aria-selected="true"]'); if (!b || !th || !cur) return; th.style.width = `${cur.offsetWidth}px`; th.style.transform = `translateX(${cur.offsetLeft}px)`; };
    place(); window.addEventListener("resize", place); document.fonts?.ready.then(place); return () => window.removeEventListener("resize", place);
  }, [replica, section, ar]);
  const pick = (s: Section) => { setPaused(true); setSection(s); };
  // Replica homepage on phones: one card at a time, as in the approved model. The featured package (index 1) shows first.
  const [narrow, setNarrow] = useState(false); const [slide, setSlide] = useState(1); const touch = useRef<number | null>(null);
  useEffect(() => { if (!replica) return; const mq = window.matchMedia("(max-width: 720px)"); const f = () => setNarrow(mq.matches); f(); mq.addEventListener("change", f); return () => mq.removeEventListener("change", f); }, [replica]);
  const one = replica && narrow; const go = (i: number) => { setPaused(true); setSlide(Math.max(0, Math.min(2, i))); };
  const swipe = (dx: number) => { if (Math.abs(dx) < 40) return; const fwd = ar ? dx > 0 : dx < 0; go(slide + (fwd ? 1 : -1)); };
  return <section className={`pkg-scope stg-wrap${replica ? " stg-r1" : ""}`} id="tklh-packages" dir={ar ? "rtl" : "ltr"} ref={root}>
    {replica && <div className="tkr" dir={ar ? "rtl" : "ltr"}><div className="pk"><div className="wrap">
      <div className="sh"><h2 className="pk-h rv-mask">{tx("اختر باقتك الجاهزة وحنا لك تكله!", "Pick your ready package, and leave the rest to Tklh!")}</h2><p data-tk-rv="">{tx("باقات جاهزة بميزانيات تناسب مناسبتك، اختر الأنسب أو نسّقها بما يناسبك.", "Ready packages with budgets to suit your occasion. Pick the best fit, or tailor it your way.")}</p></div>
      <div className="pkt-wrap" data-tk-rv="">
        <div className={`pkt${paused ? " stop" : ""}`} ref={bar} {...tabs.list}><span className="pkt-th" ref={thumb} aria-hidden="true"><i className="pkt-pg" ref={prog} /></span>
          {SECTIONS.map(s => <button key={s} type="button" {...tabs.tab(s)} onClick={() => pick(s)}><b><span className="lf">{tx(...TAB_FULL[s])}</span><span className="ls">{tx(...TAB_SHORT[s])}</span></b></button>)}</div>
        <button type="button" className="pkt-pp" aria-label={paused ? tx("تشغيل التنقل التلقائي", "Play auto-advance") : tx("إيقاف التنقل التلقائي", "Pause auto-advance")} aria-pressed={paused} onClick={() => setPaused(v => !v)}><svg viewBox="0 0 24 24" aria-hidden="true"><path className="ps" d="M9 6v12M15 6v12" /><path className="pl" d="M8 5.5v13l11-6.5Z" /></svg></button>
      </div>
    </div></div></div>}
    <div className={`stg${one ? " one" : ""}`} style={one ? { "--i": slide } as CSSProperties : undefined} onTouchStart={one ? e => { touch.current = e.touches[0].clientX; } : undefined} onTouchEnd={one ? e => { if (touch.current != null) swipe(e.changedTouches[0].clientX - touch.current); touch.current = null; } : undefined}>
      <img className="stg-bg" src={`/stage/c-${section}.webp`} alt="" width={1280} height={853} loading="lazy" decoding="async" />
      <div className="pkg-container">
        {!replica && <><div className="pkg-section-heading stg-heading"><span className="pkg-kicker">TKLH · PACKAGES</span><h2>{tx("اختر باقتك وحنا لك تكله!", "Pick your package and leave it to TKLH!")}</h2><p>{tx("قاعة، تنسيق، عشاء، ضيافة، تصوير وفرقة في باقة وحدة. افتح أي باقة وشوف كل خدمة بصورتها وسعرها، وبدّل اللي تبيه.", "Venue, decor, dinner, hospitality, photography and a band in one package. Open any package to see each service with its price, and swap what you like.")}</p><small>{tx(V2.basis, "100 guests per section, a Thursday, Amsiyat Ahla Al-Layali Hall, venue included")}</small></div><div className="stg-tabs" {...tabs.list}>{SECTIONS.map(s => <button key={s} type="button" {...tabs.tab(s)} className={section === s ? "active" : ""} onClick={() => setSection(s)}>{tx(...SECTION_NAMES[s])}</button>)}</div></>}
        <div className="stg-row" {...tabs.panel}>{dealsOf(section).map((d, i) => {
          const pick = d.tier === FEATURED_TIER; const name = tx(...PACKAGE_NAMES[d.tier]); const spot = spots[i]; const [cx, cy, cw, ch] = STAGE_CARDS[section][spot];
          const lines = dealLines(d); const basics = [...new Map(lines.filter(l => !l.extra).map(l => [l.lab, l])).values()]; const extras = lines.filter(l => l.extra).length;
          const look = lookByName(lines.find(l => l.look)?.look);
          return <article key={d.key} className={`stg-hold spot-${spot}${pick ? " pick" : ""}${look ? "" : " plain"}${one && i === slide ? " cur" : ""}`} style={{ "--cx": cx, "--cy": cy, "--cw": cw, "--ch": ch } as CSSProperties}>
            <img className="stg-photo" src={`/stage/a-${section}-${spot}.webp`} alt="" width={1024} height={1536} loading="lazy" decoding="async" />
            <button type="button" className="stg-card" aria-haspopup="dialog" aria-label={`${tx("افتح الباقة", "Open package")}: ${name} · ${tx(...SECTION_NAMES[section])} · ${num(d.total)} ${sar}`} onClick={e => { if (one && i !== slide) go(i); else { pressed.current = e.currentTarget; setOpen(d); } }}>
              {look && <img className="stg-arch" {...lookImage.cover(look.id)} alt="" loading="lazy" decoding="async" />}
              <span className="stg-sec">{pick ? tx(...FEATURED_LABEL) : tx(...SECTION_NAMES[section])}</span>
              <span className="stg-name">{name}</span>
              <span className="stg-venue">{tx(VENUE.name, VENUE_EN)}</span>
              <span className="stg-from">{tx("تبدأ من", "Starts from")}</span>
              <span className="stg-price"><b>{num(d.total)}</b> {sar}</span>
              <span className="stg-save">{tx(`توفر ${num(d.saving)} عن الحجز المنفصل`, `Saves ${num(d.saving)} on booking separately`)}</span>
              <span className="stg-icons">{basics.map(l => { const Icon = LINE_ICONS[l.lab] ?? Sparkles; return <span key={l.lab}><Icon aria-hidden="true" /><i>{tx(l.lab, l.labEn)}</i></span>; })}{extras > 0 && <span className="more"><b>+{extras}</b><i>{tx("إضافات", "extras")}</i></span>}</span>
            </button>
          </article>; })}</div>
      </div>
      {one && <><button type="button" className="stg-nav p" aria-label={tx("الباقة السابقة", "Previous package")} disabled={slide === 0} onClick={() => go(slide - 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></button>
        <button type="button" className="stg-nav n" aria-label={tx("الباقة التالية", "Next package")} disabled={slide === 2} onClick={() => go(slide + 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg></button></>}
    </div>
    {one && <div className="stg-dots">{dealsOf(section).map((d, i) => <button key={d.key} type="button" className={i === slide ? "on" : ""} aria-pressed={i === slide} onClick={() => go(i)}>{tx(...PACKAGE_NAMES[d.tier])}</button>)}</div>}
    <p className="stg-basis">{tx(`أسعار مبدئية محسوبة لـ ${guestsText(section, true)} في ${VENUE.name}، وتشمل القاعة. تتغير حسب العدد والمكان والخدمات.`, `Preliminary prices worked out for ${guestsText(section, false)} at ${VENUE_EN}, venue included. They change with the guest count, the place and the services.`)}</p>
    <PackageWindow deal={open} onClose={() => setOpen(null)} from={pressed.current} />
  </section>;
}
