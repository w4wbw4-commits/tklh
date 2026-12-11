import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Check, ImagePlus, Sparkles, Users } from "lucide-react";
import { usePackage } from "@/components/tekillah/packages/PackageContext";
import { DecorStudio } from "@/components/tekillah/decor/DecorStudio";
import { DecorCallDialog } from "@/components/tekillah/decor/DecorCallDialog";
import { initialDesign, saveDesign, writeDraft } from "@/components/tekillah/decor/studio/studioState";
import { PT } from "@/design/planner";
import { usePt } from "./parts";

export type DecorMode = "pick" | "coord" | "ref";
/** The planner services that count as decor (the model's DECOR_KEYS). */
export const DECOR_KEYS = ["decor", "simple_decor", "newborn_decor", "grad_decor"];
const IMG = { loading: "lazy" as const, decoding: "async" as const };

/**
 * R8, step 3: «كيف تبي تنسيقك؟» with the model's three picture cards.
 * The cards open what the site already has: the decor studio and the coordinator call window.
 * The model's own coordinator form sends the name and phone through WhatsApp, which the privacy rule forbids, so it is not copied.
 */
export function DecorAsk({ mode, setMode, onRef }: { mode: DecorMode | ""; setMode: (m: DecorMode) => void; onRef: () => void }) {
  const { state, setState } = usePackage(); const { ar, tx } = usePt();
  const navigate = useNavigate(); const location = useLocation();
  const [dialog, setDialog] = useState<"studio" | "call" | null>(null);
  const { studio, decorCall } = state.selections; const cur = mode || "pick";
  const choose = (m: DecorMode) => { setMode(m); if (m === "ref") onRef(); if (m === "pick") setDialog("studio"); if (m === "coord" && !decorCall) setDialog("call"); };

  const media = (m: DecorMode) => m === "pick"
    ? <span className="jx-dm jx-dm3d"><img src="/decor/3d-preview.webp" alt={tx(PT.dPickAlt)} width={900} height={619} {...IMG} /><i><Sparkles strokeWidth={1.6} aria-hidden="true" />3D</i></span>
    : m === "coord"
      ? <span className="jx-dm jx-dmco"><span className="jx-dmav"><Users strokeWidth={1.5} aria-hidden="true" /></span><span className="jx-dmb"><b>{tx(PT.dCoordB)}</b><small>{tx(PT.dCoordS)}</small></span></span>
      : <span className="jx-dm jx-dmref"><img src="/decor/d1-1.webp" alt="" width={320} height={400} {...IMG} /><img src="/decor/d2-2.webp" alt="" width={240} height={200} {...IMG} /><img src="/decor/d3-1.webp" alt="" width={240} height={200} {...IMG} /><i><ImagePlus strokeWidth={1.6} aria-hidden="true" /></i></span>;
  const cards: Array<[DecorMode, string, string, string]> = [["pick", tx(PT.dPick), tx(PT.dPickD), tx(PT.dPickTag)], ["coord", tx(PT.dCoord), tx(PT.dCoordD), ""], ["ref", tx(PT.dRef), tx(PT.dRefD), ""]];

  return <div className="jx-dask" role="radiogroup" aria-label={tx(PT.dAsk)}>
    <div className="jx-dask-h"><b>{tx(PT.dAsk)}</b><small>{tx(PT.dAskHint)}</small></div>
    <div className="jx-dask-o">{cards.map(([m, title, text, tag]) => { const on = cur === m;
      return <div key={m} className={`jx-dopt${on ? " on" : ""}`}>
        <button type="button" role="radio" aria-checked={on} className="jx-dhit" onClick={() => choose(m)}>{media(m)}<span className="jx-dtx"><b>{title}{tag && <em>{tag}</em>}</b><small>{text}</small></span><i className="jx-drad" aria-hidden="true" /></button>
        {on && m === "coord" && (decorCall
          ? <div className="jx-dok" role="status"><Check strokeWidth={2.2} aria-hidden="true" /><span><b>{tx(PT.dOk)}</b>{tx(PT.dOkD)} {ar ? decorCall.slot : tx(PT.dOkEn)}</span></div>
          : <div className="jx-dform"><button type="button" aria-haspopup="dialog" onClick={() => setDialog("call")}>{tx(PT.dCall)}</button></div>)}
        {on && m === "pick" && (studio
          ? <div className="jx-dsaved"><Check strokeWidth={2.2} aria-hidden="true" /><span><b>{tx(PT.dSaved)}</b></span><button type="button" aria-haspopup="dialog" onClick={() => setDialog("studio")}>{tx(PT.dEdit)}</button></div>
          : <div className="jx-dsaved try"><button type="button" aria-haspopup="dialog" onClick={() => setDialog("studio")}><Sparkles strokeWidth={1.8} aria-hidden="true" />{tx(PT.dTry)}</button></div>)}
      </div>; })}</div>
    {dialog === "studio" && <DecorStudio initial={initialDesign(state.selections)} onClose={() => setDialog(null)} onSave={d => { setState(p => saveDesign(p, d)); setDialog(null); }} onOpenFull={d => { writeDraft(d); setDialog(null); navigate(`/studio?from=${encodeURIComponent(location.pathname + location.search)}`); }} />}
    {dialog === "call" && <DecorCallDialog onClose={() => setDialog(null)} onSaved={c => { setState(p => ({ ...p, selections: { ...p.selections, decorCall: c, decorMode: "call" } })); setDialog(null); }} />}
  </div>;
}
