import { useEffect, useRef, useState, type RefObject } from "react";

export const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** True once the element has come into view (at once under reduced motion). */
export function useSeen<T extends Element>(threshold = 0.2): [RefObject<T>, boolean] {
  const ref = useRef<T>(null); const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (reducedMotion() || !("IntersectionObserver" in window)) { setSeen(true); return; }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { threshold });
    io.observe(el); return () => io.disconnect();
  }, [threshold]);
  return [ref, seen];
}

/** Shared SVG filters and symbols of the model (embossed relief, arrow, card corner). Rendered once per page. */
export function ReplicaDefs() {
  return <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false"><defs>
    <filter id="emb" x="-6%" y="-6%" width="112%" height="112%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="1.2" result="b" />
      <feSpecularLighting in="b" surfaceScale="1.8" specularConstant=".55" specularExponent="18" lightingColor="#ffffff" result="sp"><feDistantLight azimuth="225" elevation="44" /></feSpecularLighting>
      <feComposite in="sp" in2="SourceAlpha" operator="in" result="spi" />
      <feOffset in="SourceAlpha" dx="1.1" dy="1.4" result="o" /><feGaussianBlur in="o" stdDeviation="1.2" result="ob" />
      <feFlood floodColor="#5E4B2C" floodOpacity=".2" /><feComposite in2="ob" operator="in" result="sh" />
      <feOffset in="SourceAlpha" dx="-.7" dy="-.7" result="h" /><feFlood floodColor="#ffffff" floodOpacity=".75" /><feComposite in2="h" operator="in" result="hi" />
      <feMerge><feMergeNode in="sh" /><feMergeNode in="hi" /><feMergeNode in="SourceGraphic" /><feMergeNode in="spi" /></feMerge>
    </filter>
    <filter id="embD" x="-6%" y="-6%" width="112%" height="112%">
      <feOffset in="SourceAlpha" dx="1.2" dy="1.5" result="o" /><feGaussianBlur in="o" stdDeviation="1.2" result="ob" />
      <feFlood floodColor="#000" floodOpacity=".55" /><feComposite in2="ob" operator="in" result="sh" />
      <feOffset in="SourceAlpha" dx="-.7" dy="-.7" result="h" /><feFlood floodColor="#F1EBDD" floodOpacity=".1" /><feComposite in2="h" operator="in" result="hi" />
      <feMerge><feMergeNode in="sh" /><feMergeNode in="hi" /><feMergeNode in="SourceGraphic" /></feMerge>
    </filter>
    <symbol id="arrL" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6" /></symbol>
    <symbol id="crn" viewBox="0 0 60 60"><path d="M58 4 H18 C10 4 4 10 4 18 V58" fill="none" strokeWidth="2" /><path d="M50 12 H24 C17 12 12 17 12 24 V50" fill="none" strokeWidth="1.2" /><path d="M20 20 C26 14 36 16 34 24 C32 30 24 28 26 23" fill="none" strokeWidth="2.4" strokeLinecap="round" /><circle cx="4" cy="4" r="2.6" /></symbol>
  </defs></svg>;
}

/** The model's reveals (flow.js): blocks fade up, grids stagger their children, headings rise from a mask. Re-run when the content changes. */
export function useFlowReveals(dep: unknown) {
  useEffect(() => {
    const all = [...document.querySelectorAll<HTMLElement>(".tkr [data-tk-rv]:not(.on), .tkr .rv-mask:not(.on)")];
    if (reducedMotion() || !("IntersectionObserver" in window)) { all.forEach(n => n.classList.add("on")); return; }
    const groups = new Map<Element, HTMLElement[]>();
    const io = new IntersectionObserver(es => es.forEach(en => {
      if (!en.isIntersecting) return; io.unobserve(en.target);
      (groups.get(en.target) ?? []).forEach(n => {
        if (n.dataset.tkRv === "st") [...n.children].forEach((c, i) => (c as HTMLElement).style.setProperty("--rd", `${i * 70}ms`));
        requestAnimationFrame(() => n.classList.add("on"));
      });
    }), { threshold: 0.14, rootMargin: "0px 0px -6% 0px" });
    // A masked heading is clipped to nothing, so its parent is what gets watched.
    all.forEach(n => { const t = n.classList.contains("rv-mask") && n.parentElement ? n.parentElement : n; groups.set(t, [...(groups.get(t) ?? []), n]); io.observe(t); });
    return () => io.disconnect();
  }, [dep]);
}
