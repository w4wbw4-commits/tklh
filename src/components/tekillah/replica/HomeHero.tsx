import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { HERO, HERO_STATS, HOME_PLAN } from "@/design/home";
import { scrollToSection } from "@/lib/scrollToSection";
import { useTx } from "@/components/tekillah/store/parts";
import { OVAL_FRAME } from "./ovalFrame";
import { reducedMotion, useSeen } from "./parts";

const MOVES = ["mvPush", "mvPanR", "mvPull", "mvPanL", "mvTilt"];

function Count({ to }: { to: number }) {
  const [ref, seen] = useSeen<HTMLSpanElement>(0.6); const [n, setN] = useState(to);
  useEffect(() => {
    if (!seen || reducedMotion()) return;
    let raf = 0; const t0 = performance.now() + 500; setN(0);
    const step = (t: number) => { const k = Math.max(0, Math.min(1, (t - t0) / 1400)); setN(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [seen, to]);
  return <span ref={ref}>{n}</span>;
}

/** Hero of the approved model: rotating word, one-line title, three-step pill, two buttons, counts and the oval mirror. */
export function HomeHero() {
  const { p, dir, ar } = useTx();
  const [word, setWord] = useState(0); const [shot, setShot] = useState(0); const [prev, setPrev] = useState<number | null>(null); const [step, setStep] = useState(HERO.steps.length - 1);
  const col = useRef<HTMLDivElement>(null); const h1 = useRef<HTMLHeadingElement>(null); const rot = useRef<HTMLDivElement>(null); const oval = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLDivElement>(null); const thumb = useRef<HTMLElement>(null);

  useEffect(() => { if (reducedMotion()) return; const id = window.setInterval(() => setWord(w => (w + 1) % HERO.words.length), 2600); return () => clearInterval(id); }, []);

  // The mirror: one photo cuts to the next with a slow camera move; it rests while off screen.
  useEffect(() => {
    if (reducedMotion()) return; let visible = true;
    const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; }); if (oval.current) io.observe(oval.current);
    const id = window.setInterval(() => { if (visible && !document.hidden) setShot(s => { setPrev(s); return (s + 1) % HERO.mirror.length; }); }, 3400);
    return () => { clearInterval(id); io.disconnect(); };
  }, []);
  useEffect(() => { if (prev == null) return; const id = window.setTimeout(() => setPrev(null), 700); return () => clearTimeout(id); }, [prev, shot]);

  // The highlight walks the three steps and rests longest on the promise.
  useEffect(() => {
    if (reducedMotion()) return; const last = HERO.steps.length - 1; let i = last; let tm = 0;
    const next = () => { if (!document.hidden) { i = (i + 1) % HERO.steps.length; setStep(i); } tm = window.setTimeout(next, i === last ? 3200 : 1700); };
    tm = window.setTimeout(() => { i = last; next(); }, 1600); return () => clearTimeout(tm);
  }, []);
  useLayoutEffect(() => {
    const place = () => { const bar = pill.current, th = thumb.current; const it = bar?.querySelectorAll<HTMLElement>(".hp-it")[step]; if (!bar || !th || !it) return; th.style.width = `${it.offsetWidth}px`; th.style.transform = `translateX(${it.offsetLeft}px)`; bar.classList.add("ready"); };
    place(); window.addEventListener("resize", place); document.fonts?.ready.then(place); return () => window.removeEventListener("resize", place);
  }, [step, ar]);

  // The title sits on one line on wide screens and is sized to the column, as in the model.
  useLayoutEffect(() => {
    const fit = () => {
      const h = h1.current, c = col.current, r = rot.current; if (!h || !c) return;
      const w = window.innerWidth; const cap = w <= 560 ? 52 : w <= 980 ? 60 : 72; const one = w > 980; h.classList.toggle("one", one); h.style.fontSize = `${cap}px`;
      const spans = [...h.children] as HTMLElement[]; const gap = parseFloat(getComputedStyle(h).columnGap || "0") || 0;
      const wide = one ? spans.reduce((t, s) => t + s.getBoundingClientRect().width, 0) + gap : Math.max(...spans.map(s => s.getBoundingClientRect().width));
      let fs = cap; if (wide > c.clientWidth) fs = Math.max(26, Math.floor(cap * c.clientWidth / wide * 0.98)); h.style.fontSize = `${fs}px`;
      if (r) r.style.fontSize = `${Math.max(18, Math.min(28, Math.round(fs * 0.38)))}px`;
    };
    fit(); window.addEventListener("resize", fit); document.fonts?.ready.then(fit); return () => window.removeEventListener("resize", fit);
  }, [ar]);

  const last = HERO.steps.length - 1;
  return <div className="tkr" dir={dir}><section className="hero" id="home" aria-label={ar ? "الواجهة" : "Hero"}>
    <div className="wrap">
      <div ref={col}>
        <div className="rot" ref={rot} aria-live="polite"><span>{p(HERO.prefix)}</span><b><em key={word}>{p(HERO.words[word])}</em></b></div>
        <h1 ref={h1}>{HERO.title.map(t => <span key={t[0]}>{p(t)}</span>)}</h1>
        <p>{p(HERO.leadBefore)} <b>{p(HERO.brand)}</b> {p(HERO.leadAfter)}</p>
        <div className={`hpill${step === last ? " we" : ""}`} ref={pill}>
          <em className="hp-th" ref={thumb} aria-hidden="true" />
          <span className={`hp-it${step === 0 ? " on" : ""}`}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M9.2 14.6l1.9 1.8 3.8-3.8" /></svg>{p(HERO.steps[0])}</span>
          <i aria-hidden="true" />
          <span className={`hp-it${step === 1 ? " on" : ""}`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>{p(HERO.steps[1])}</span>
          <i aria-hidden="true" />
          <span className={`hp-it hp-we${step === last ? " on" : ""}`}><span className="hp-chair" aria-hidden="true" />{p(HERO.steps[2])}</span>
        </div>
        <div className="cta">
          <Link className="btn" to="/planner" data-mag>{p(HOME_PLAN)}<svg aria-hidden="true"><use href="#arrL" /></svg></Link>
          <a className="btn ghost" href="#tklh-packages" onClick={e => { e.preventDefault(); scrollToSection("tklh-packages"); }}>{p(HERO.choose)}<svg aria-hidden="true" className="dn"><use href="#arrL" /></svg></a>
        </div>
        <div className="hstats">{HERO_STATS.filter(s => !s.pending).map((s, i) => <Fragment key={s.label[0]}>{i > 0 && <i aria-hidden="true" />}<div><b className="ltr"><Count to={s.to} />{s.plus ? "+" : ""}</b><span>{p(s.label)}</span></div></Fragment>)}</div>
      </div>
      <div className="oval" ref={oval}>
        <div className="ph">
          {HERO.mirror.map(([n, alt], i) => <img key={n} className={i === shot || i === prev ? "on" : ""} src={`/mirror/mir-${n}.webp`} alt={i === shot ? p(alt) : ""} width={800} height={1000} loading={i === 0 ? "eager" : "lazy"} decoding="async" {...{ fetchpriority: i === 0 ? "high" : "low" }}
            style={i === shot && !reducedMotion() ? { animation: `tkr-${MOVES[i % MOVES.length]} 4.2s cubic-bezier(.25,.1,.25,1) both` } : undefined} />)}
          <span className="fx" aria-hidden="true" />
        </div>
        <svg viewBox="0 0 420 540" aria-hidden="true" dangerouslySetInnerHTML={{ __html: OVAL_FRAME }} />
      </div>
    </div>
  </section></div>;
}
