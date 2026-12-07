import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useTheme } from "next-themes";
import { HOME_NAV, HOME_PLAN, HOME_THEME_TOGGLE } from "@/design/home";
import { scrollToSection } from "@/lib/scrollToSection";
import { useTx } from "@/components/tekillah/store/parts";

// Icons of the condensed bar, as supplied with the model (flow.js).
const ICONS = [
  <><path d="M4 9h16v11H4z" /><path d="M3 6h18v3H3z" /><path d="M12 6v14" /><path d="M12 6c-1.6-2.6-5-3-5-.9C7 6 9.5 6 12 6Zm0 0c1.6-2.6 5-3 5-.9C17 6 14.5 6 12 6Z" /></>,
  <><rect x="4" y="4" width="6.5" height="6.5" rx="2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="2" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="3.25" /></>,
  <path d="M12 20s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7.6 4.2 4.2 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z" />,
];

/** Homepage header of the approved model: the floating olive pill, condensed to the chair mark and icons once the sections begin. */
export function HomeHeader() {
  const { i18n } = useTranslation(); const { tx, p, ar, dir } = useTx();
  const { resolvedTheme, setTheme } = useTheme();
  const [cp, setCp] = useState(false); const [sc, setSc] = useState(false); const [here, setHere] = useState<string | null>(null); const [mounted, setMounted] = useState(false);
  const tick = useRef(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const upd = () => {
      tick.current = false; const hero = document.querySelector(".tkr .hero");
      const lim = hero ? Math.max(120, hero.getBoundingClientRect().bottom + window.scrollY - 140) : 120;
      setCp(window.scrollY > lim); setSc(window.scrollY > 8);
    };
    const on = () => { if (!tick.current) { tick.current = true; requestAnimationFrame(upd); } };
    upd(); window.addEventListener("scroll", on, { passive: true }); window.addEventListener("resize", upd);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", upd); };
  }, []);
  // The section being read is marked in the condensed bar.
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const seen = new Map<string, number>();
    const io = new IntersectionObserver(es => {
      es.forEach(e => seen.set(e.target.id, e.isIntersecting ? e.intersectionRect.height : 0));
      let best: string | null = null; let bh = 0; seen.forEach((h, id) => { if (h > bh) { bh = h; best = id; } }); setHere(bh > 0 ? best : null);
    }, { threshold: [0, 0.15, 0.3, 0.5, 0.75, 1] });
    const watch = () => HOME_NAV.forEach(n => { const el = document.getElementById(n.id); if (el) io.observe(el); });
    watch(); const t = window.setTimeout(watch, 1500);
    return () => { clearTimeout(t); io.disconnect(); };
  }, []);
  const dark = mounted && resolvedTheme === "dark";
  const go = (id: string) => (e: React.MouseEvent) => { e.preventDefault(); scrollToSection(id); };
  const top = (e: React.MouseEvent) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  return <div className="tkr tkr-hd" dir={dir}><header className={`hd${cp ? " cp" : ""}${sc ? " sc" : ""}`}>
    <div className="wrap">
      <a href="/" onClick={top} aria-label={tx("تِكله", "Tklh")}><span className="logo" role="img" aria-label={tx("TKLH تِكله", "TKLH")} /><span className="mark" aria-hidden="true" /></a>
      <nav aria-label={tx("الأقسام", "Sections")}>{HOME_NAV.map((n, i) => <a key={n.id} href={`#${n.id}`} className={here === n.id ? "here" : undefined} onClick={go(n.id)} aria-label={p(n.label)}>
        <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">{ICONS[i]}</svg><span className="lb">{p(n.label)}</span>
      </a>)}</nav>
      <div className="act">
        <Link className="btn" to="/planner" aria-label={p(HOME_PLAN)}>
          <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M9.2 14.6l1.9 1.8 3.8-3.8" /></svg><span className="lb">{p(HOME_PLAN)}</span>
        </Link>
        <button className="tg lg" type="button" lang={ar ? "en" : "ar"} aria-label={ar ? "English" : "Arabic"} onClick={() => i18n.changeLanguage(ar ? "en" : "ar")}>{ar ? "EN" : "AR"}</button>
        {HOME_THEME_TOGGLE && <button className="tg" type="button" aria-label={dark ? tx("الوضع النهاري", "Light mode") : tx("الوضع الليلي", "Dark mode")} onClick={() => setTheme(dark ? "light" : "dark")}>
          <svg className="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
          <svg className="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /></svg>
        </button>}
      </div>
    </div>
  </header></div>;
}
