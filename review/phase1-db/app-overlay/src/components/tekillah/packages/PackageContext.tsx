import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { loadPendingPlan } from "@/lib/pendingPlan";
import { createPackage, DEFAULT_EVENT, type PackageState, type Tier, type EventDetails } from "@/lib/tklhPackages";
import { computePackage, suggestTier, emptySelections } from "@/lib/matching/ranking";
import { applyEvent, dropSignal, type Engine, type Signal } from "@/lib/matching/understanding";
const KEY = "tklh_catalog_package_v1";
interface SharedState { tier: Tier; state: PackageState; engine: Engine | null; manual?: boolean }
function initialState(): SharedState {
  try { const raw=localStorage.getItem(KEY);if(raw){const p=JSON.parse(raw);if(["basic","tklh","premium"].includes(p.tier)&&p.state?.event&&p.state?.selections&&Array.isArray(p.state.services))return {...p,engine:p.engine?.colors&&p.engine?.avoidStyles?p.engine:null};} }catch{/* default */}
  const draft=loadPendingPlan();const event=draft?.date?{date:draft.date,men:draft.men,women:draft.women,type:draft.eventType}:DEFAULT_EVENT;
  return {tier:"tklh",state:createPackage("tklh",event),engine:null};
}
interface ContextValue extends SharedState {setState:(updater:(s:PackageState)=>PackageState)=>void;selectTier:(tier:Tier)=>void;changeEvent:(patch:Partial<EventDetails>)=>void;applyEngine:(E:Engine|null,event:EventDetails,services?:PackageState["services"],manual?:boolean)=>EventDetails;removeSignal:(signal:Signal)=>void;clearEngine:()=>void;restore:(next:{tier:Tier;state:PackageState;manual?:boolean})=>void;preview:(tier:Tier)=>PackageState}
const Context=createContext<ContextValue|null>(null);
const keepDecor=(next:PackageState,previous:PackageState):PackageState=>({...next,modified:next.modified||!!previous.selections.studio,selections:{...next.selections,...(previous.selections.studio?{studio:previous.selections.studio,studioV2:previous.selections.studioV2,kosha:previous.selections.studio.base}:{}),decorCall:previous.selections.decorCall,decorMode:previous.selections.decorMode}});
export function PackageProvider({children}:{children:ReactNode}){
 const [shared,setShared]=useState(initialState);
 useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(shared));}catch{/* private browser */}},[shared]);
 const setState=(updater:(s:PackageState)=>PackageState)=>setShared(p=>({...p,state:updater(p.state)}));
  const make=(p:SharedState,tier:Tier,event=p.state.event)=>{const next=computePackage(tier,event,p.engine,p.state.services);if(p.manual){next.selections={...p.state.selections};next.quantities={...p.state.quantities};next.modified=p.state.modified;}return keepDecor(next,p.state);};
 const selectTier=(tier:Tier)=>setShared(p=>p.tier===tier?p:{...p,tier,state:make(p,tier)});
 const changeEvent=(patch:Partial<EventDetails>)=>setShared(p=>({...p,state:make(p,p.tier,{...p.state.event,...patch})}));
 const applyEngine=(engine:Engine|null,event:EventDetails,services?:PackageState["services"],manual=false)=>{const ev=engine?applyEvent(engine,event):event;const tier=manual?"basic":suggestTier(engine,ev,services);setShared(p=>{const next=computePackage(tier,ev,engine,services);if(manual)next.selections=emptySelections();return{tier,state:keepDecor(next,p.state),engine,manual};});return ev;};
  const removeSignal=(signal:Signal)=>setShared(p=>{if(!p.engine)return p;const engine=dropSignal(p.engine,signal);return{...p,engine,state:p.manual?p.state:keepDecor(computePackage(p.tier,p.state.event,engine,p.state.services),p.state)};});
  const clearEngine=()=>setShared(p=>({...p,engine:null,state:p.manual?p.state:keepDecor(computePackage(p.tier,p.state.event,null,p.state.services),p.state)}));
 // Phase 1 isolated: wizard draft autosave restores a saved package (incl. studio) in one step.
 const restore=(next:{tier:Tier;state:PackageState;manual?:boolean})=>setShared(p=>({...p,tier:next.tier,state:next.state,manual:next.manual}));
 const preview=(tier:Tier)=>computePackage(tier,shared.state.event,shared.engine,shared.state.services);
 return <Context.Provider value={{...shared,setState,selectTier,changeEvent,applyEngine,removeSignal,clearEngine,restore,preview}}>{children}</Context.Provider>;
}
export function usePackage(){const c=useContext(Context);if(!c)throw new Error("PackageProvider is required");return c;}
