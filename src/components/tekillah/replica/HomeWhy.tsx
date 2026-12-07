import { useEffect, useState, type CSSProperties } from "react";
import { WHY } from "@/design/home";
import { useTx } from "@/components/tekillah/store/parts";
import { reducedMotion, useSeen } from "./parts";

const PAIN_ICONS = [
  <><circle cx="7" cy="8" r="2.5" /><circle cx="17" cy="7" r="2.5" /><circle cx="12" cy="17" r="2.5" /><path d="M7 8l10-1M17 7l-5 10M12 17L7 8" /></>,
  <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>,
  <><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" /></>,
  <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M9 14l6 4M15 14l-6 4" /></>,
  <><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /><path d="M16 3l5 5M21 3l-5 5" /></>,
  <><rect x="2.5" y="6" width="19" height="13" rx="2" /><path d="M2.5 10h19M6 15h4" /><path d="M16 15h2" /></>,
];

/** «ليش تكله؟»: the usual scattered way on one side, the calm «مع تكله» timeline and its seal on the other. */
export function HomeWhy() {
  const { p, dir } = useTx(); const [ref, seen] = useSeen<HTMLElement>(0.2);
  const [lit, setLit] = useState(0); const [seal, setSeal] = useState(0);
  useEffect(() => {
    if (!seen) return; const n = WHY.steps.length;
    if (reducedMotion()) { setLit(n); setSeal(2); return; }
    const ts = WHY.steps.map((_, i) => window.setTimeout(() => setLit(i + 1), 700 + i * 380));
    ts.push(window.setTimeout(() => setSeal(1), 700 + n * 380 + 200), window.setTimeout(() => setSeal(2), 700 + n * 380 + 400));
    return () => ts.forEach(clearTimeout);
  }, [seen]);
  return <div className="tkr" dir={dir}><section className={`why${seen ? " in" : ""}`} id="why" ref={ref}>
    <div className="wrap">
      <div className="sh"><span className="kick">{p(WHY.kick)}</span><h2>{p(WHY.title)}</h2><p>{p(WHY.lead)}</p></div>
      <div className="clock" role="img" aria-label={p(WHY.clockLabel)}><span className="old" aria-hidden="true">{p(WHY.old)}</span><span className="arr" aria-hidden="true">←</span><span className="new" aria-hidden="true">{p(WHY.now)}</span></div>
      <div className="vs2">
        <div className="mess3">
          <h3>{p(WHY.usual)}</h3>
          <ul className="pains">{WHY.pains.map(([b, em], i) => <li className="pain" key={b[0]} style={{ "--i": i } as CSSProperties}>
            <span className="pi"><svg viewBox="0 0 24 24" aria-hidden="true">{PAIN_ICONS[i]}</svg></span><b>{p(b)}</b><em>{p(em)}</em>
          </li>)}</ul>
          <small className="mess-n">{p(WHY.scene)}</small>
        </div>
        <div className="mid" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M30 20H10M16 13l-7 7 7 7" /></svg></div>
        <div className="plan2">
          <h3>{p(WHY.withUs)}</h3>
          <ol>{WHY.steps.map(([tag, text], i) => <li key={tag[0]} className={i < lit ? "v" : undefined}><span className="tag">{p(tag)}</span><p>{p(text)}</p></li>)}</ol>
          <div className={`inv-seal${seal > 0 ? " on" : ""}`}><div className={`seal sm${seal > 1 ? " on" : ""}`} aria-hidden="true"><svg viewBox="0 0 100 100"><circle className="r0" cx="50" cy="50" r="48" /><circle className="r1" cx="50" cy="50" r="48" pathLength={1} /></svg><i /></div><span>{p(WHY.seal)}</span></div>
        </div>
      </div>
    </div>
  </section></div>;
}
