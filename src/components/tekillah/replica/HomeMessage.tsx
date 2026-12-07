import { MESSAGE } from "@/design/home";
import { useTx } from "@/components/tekillah/store/parts";
import { useSeen } from "./parts";

/** «رسالتنا للمجتمع»: the framed card with the official chair mark, the message and the slogan. */
export function HomeMessage() {
  const { p, dir } = useTx(); const [ref, seen] = useSeen<HTMLDivElement>(0.5);
  return <div className="tkr" dir={dir}><section className="msg" id="message">
    <div className="wrap">
      <div className="card" data-tk-rv="">
        {["a", "b", "c", "d"].map(k => <svg key={k} className={`cr ${k}`} viewBox="0 0 60 60" aria-hidden="true"><g className="emb"><use href="#crn" /></g></svg>)}
        <div className={`seal${seen ? " on" : ""}`} ref={ref} aria-hidden="true"><svg viewBox="0 0 100 100"><circle className="r0" cx="50" cy="50" r="48" /><circle className="r1" cx="50" cy="50" r="48" pathLength={1} /></svg><i /></div>
        <span className="kick">{p(MESSAGE.kick)}</span>
        <h2 className="rv-mask" style={{ "--rd": "260ms" } as React.CSSProperties}>{p(MESSAGE.before)} <b>{p(MESSAGE.bold)}</b> {p(MESSAGE.after)}</h2>
        <p>{p(MESSAGE.p)}</p>
        <p className="slogan">{p(MESSAGE.slogan)}</p>
      </div>
    </div>
  </section></div>;
}
