import { SOON } from "@/design/home";
import { useTx } from "@/components/tekillah/store/parts";

const WAY_ICONS = [
  <path key="a" d="M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18M12 3l9 5H3Z" />,
  <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6" /></>,
  <><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="M3 10h18M6.5 15h4" /></>,
];
const Sar = () => <span className="sar">{"\u20C1"}</span>;

/** «مميزات حلوة في طريقها إليك»: the coming-soon instalments block. Every figure is the model's illustration, labelled on screen. */
export function HomeSoon() {
  const { p, dir } = useTx(); const { total, part } = SOON.example;
  return <div className="tkr" dir={dir}><section className="soon" aria-label={p(SOON.title)}>
    <div className="wrap">
      <div className="sh"><h2 className="rv-mask">{p(SOON.title)}</h2><p data-tk-rv="" style={{ "--rd": "160ms" } as React.CSSProperties}>{p(SOON.lead)}</p></div>
      <div className="card" data-tk-rv="" style={{ "--rd": "200ms" } as React.CSSProperties}>
        <div>
          <span className="tag"><span className="stamp ltr">01</span>{p(SOON.tag)}</span><h3>{p(SOON.h)}</h3><p>{p(SOON.p)}</p>
          <div className="ways sm" role="group" aria-label={p(SOON.waysLabel)}>
            {SOON.ways.map((w, i) => <div className="way" key={w[0]}><svg viewBox="0 0 24 24" aria-hidden="true">{WAY_ICONS[i]}</svg><b>{p(w)}</b><em>{p(SOON.interest)}</em></div>)}
            <div className="way-to" aria-hidden="true"><svg viewBox="0 0 40 24"><path d="M38 12H4M11 5 4 12l7 7" /></svg></div>
            <div className="way one"><span className="logo-s" aria-hidden="true" /><b>{p(SOON.one)}</b><em>{p(SOON.oneSub)}</em></div>
          </div>
          <div className="bnpl"><span>{p(SOON.partners)}</span><div className="slots">{SOON.slots.map(s => <i key={s[0]}>{p(s)}</i>)}</div><small className="illus">{p(SOON.namesNote)}</small></div>
        </div>
        <div className="pay">
          <div className="tot"><span>{p(SOON.total)}</span><span className="num ltr">{total} <Sar /></span></div>
          {SOON.rows.map(([mark, a, b], i) => <div className="r" key={a[0]}><span className={`st${i === 0 ? " ok" : ""}`} aria-hidden="true">{mark}</span><span>{p(a)}<small>{p(b)}</small></span><span className="num ltr">{part} <Sar /></span></div>)}
          <div className="pay-m"><small>{p(SOON.monthly)}</small><b className="ltr">{part} <Sar /></b><span>{p(SOON.instead[0])} <s className="ltr">{total}</s> {p(SOON.instead[1])}</span></div>
          <div className="dots12" role="img" aria-label={p(SOON.dots)}>{Array.from({ length: 12 }, (_, i) => <i key={i} className={i < 2 ? "on" : undefined} />)}<span>{p(SOON.dots)}</span></div>
          <p className="illus">{p(SOON.note)}</p>
        </div>
      </div>
    </div>
  </section></div>;
}
