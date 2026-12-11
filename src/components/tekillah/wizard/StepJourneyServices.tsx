import { Check } from "lucide-react";
import { CATEGORIES, OTHER_SERVICE, SVC_NOTES, type EventTypeKey } from "./journeyData";
import { DecorChoice } from "@/components/tekillah/decor/DecorChoice";
import { PT } from "@/design/planner";
import { profileOf } from "@/lib/planner/occasion";
import { StepHead, SvcIcon, usePt } from "@/components/tekillah/planner/parts";

interface Props {
  eventType: EventTypeKey;
  selected: string[];
  toggle: (key: string) => void;
  /** «خدمة أخرى» in the customer's own words. */
  other: string;
  setOther: (v: string) => void;
}

/** Step 2, as the latest model: the occasion's own services, «خدمة أخرى», the notes of picked services and the real count. */
export const StepJourneyServices = ({ eventType, selected, toggle, other, setOther }: Props) => {
  const { ar, tx } = usePt(); const k = ar ? 0 : 1;
  const list = CATEGORIES[eventType] ?? []; const keys = profileOf(eventType).key ?? [];
  const otherOn = selected.includes(OTHER_SERVICE);
  const total = list.length + 1; const picked = list.filter(c => selected.includes(c.key)).length + (otherOn ? 1 : 0);
  const notes = list.filter(c => selected.includes(c.key) && SVC_NOTES[c.key]);

  return (
    <div className="wz-step">
      <StepHead i={1} title={tx(PT.s2)} sub={tx(PT.s2Sub)} />
      <div className="jx-tiles">
        {list.map((c) => (
          <button key={c.key} type="button" onClick={() => toggle(c.key)} aria-pressed={selected.includes(c.key)} className="jx-tile svc">
            <span className="jx-ic"><SvcIcon name={c.icon} /></span>
            <span className="jx-tl">{ar ? c.ar : c.en}{c.key === "audio" && <small>{tx(PT.equipOnly)}</small>}</span>
            {keys.includes(c.key) && <em className="jx-key">{tx(PT.keySvc)}</em>}
            <i className="jx-ck" aria-hidden="true"><Check strokeWidth={2.6} /></i>
          </button>
        ))}
        <button type="button" onClick={() => toggle(OTHER_SERVICE)} aria-pressed={otherOn} className="jx-tile svc jx-other">
          <span className="jx-ic"><SvcIcon name="Pen" /></span>
          <span className="jx-tl">{tx(PT.otherSvc)}<small>{tx(PT.otherSvcS)}</small></span>
          <i className="jx-ck" aria-hidden="true"><Check strokeWidth={2.6} /></i>
        </button>
      </div>

      {otherOn && (
        <div className="jx-otherbox">
          <label htmlFor="svc-other">{tx(PT.otherQ)}</label>
          <textarea id="svc-other" rows={3} maxLength={500} value={other} onChange={(e) => setOther(e.target.value)} placeholder={tx(PT.otherPh)}
            className="flex w-full border border-input bg-background px-3 py-2 text-base md:text-sm rounded-xl" />
          <p>{tx(PT.otherNote)}</p>
        </div>
      )}

      {notes.length > 0 && (
        <ul className="jx-snotes">
          {notes.map(c => <li key={c.key} className={c.key === "audio" ? "warn" : ""}><SvcIcon name={c.icon} /><div><b>{ar ? c.ar : c.en}</b><span>{SVC_NOTES[c.key][k]}</span></div></li>)}
        </ul>
      )}

      {selected.some(key => key === "decor" || key.endsWith("_decor")) && <DecorChoice wedding={eventType === "wedding"} />}

      <p className="jx-count" aria-live="polite">
        <span>{tx(PT.picked, { n: "\u0001", m: total }).split("\u0001").map((s, i) => i ? <span key={i}><b>{picked}</b>{s}</span> : s)}</span>
        <span className="jx-thread" aria-hidden="true"><i style={{ width: `${picked / total * 100}%` }} /></span>
      </p>
    </div>
  );
};
