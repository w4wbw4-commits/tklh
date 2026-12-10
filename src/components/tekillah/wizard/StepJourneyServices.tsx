import * as Icons from "lucide-react";
import { Check } from "lucide-react";
import { CATEGORIES, type EventTypeKey } from "./journeyData";
import { DecorChoice } from "@/components/tekillah/decor/DecorChoice";
import { PT } from "@/design/planner";
import { StepHead, usePt } from "@/components/tekillah/planner/parts";

interface Props {
  eventType: EventTypeKey;
  selected: string[];
  toggle: (key: string) => void;
}

export const StepJourneyServices = ({ eventType, selected, toggle }: Props) => {
  const { ar, tx } = usePt();
  const list = CATEGORIES[eventType] ?? [];
  const picked = list.filter(c => selected.includes(c.key)).length;

  return (
    <div className="wz-step">
      <StepHead i={1} title={tx(PT.s2)} sub={tx(PT.s2Sub)} />
      <div className="jx-tiles">
        {list.map((c) => {
          const Icon = (Icons as unknown as Record<string, Icons.LucideIcon>)[c.icon] ?? Icons.Sparkle;
          return (
            <button key={c.key} type="button" onClick={() => toggle(c.key)} aria-pressed={selected.includes(c.key)} className="jx-tile svc">
              <span className="jx-ic"><Icon strokeWidth={1.5} aria-hidden="true" /></span>
              <span className="jx-tl">{ar ? c.ar : c.en}</span>
              <i className="jx-ck" aria-hidden="true"><Check strokeWidth={2.6} /></i>
            </button>
          );
        })}
      </div>

      {selected.some(key => key === "decor" || key.endsWith("_decor")) && <DecorChoice wedding={eventType === "wedding"} />}

      <p className="jx-count" aria-live="polite">
        <span>{tx(PT.picked, { n: "\u0001", m: list.length }).split("\u0001").map((s, i) => i ? <span key={i}><b>{picked}</b>{s}</span> : s)}</span>
        <span className="jx-thread" aria-hidden="true"><i style={{ width: `${list.length ? picked / list.length * 100 : 0}%` }} /></span>
      </p>
    </div>
  );
};
