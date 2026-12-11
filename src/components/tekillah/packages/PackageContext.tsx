import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { loadPendingPlan } from "@/lib/pendingPlan";
import { createPackage, DEFAULT_EVENT, TIERS, type PackageState, type Tier, type EventDetails } from "@/lib/tklhPackages";
import type { Section } from "@/lib/packageDeals";
import { computePackage, suggestTier, emptySelections } from "@/lib/matching/ranking";
import { applyEvent, dropSignal, type Engine, type Signal } from "@/lib/matching/understanding";
const KEY = "tklh_catalog_package_v1";
// Shape marker inside the same key: packages saved before the Phase P price file are rebuilt from their tier and event.
const SHAPE = 2;
const GUESTS = 100;
/** `picks`: the services are the visitor's own choice from the planner, so no package level may add or drop one. */
interface SharedState { tier: Tier; state: PackageState; engine: Engine | null; manual?: boolean; picks?: boolean }
function initialState(): SharedState {
  try { const raw=localStorage.getItem(KEY);if(raw){const p=JSON.parse(raw);if(TIERS.includes(p.tier)&&p.state?.event&&p.state?.selections&&Array.isArray(p.state.services)){if(p.v!==SHAPE)return {tier:p.tier,state:createPackage(p.tier,{...DEFAULT_EVENT,...p.state.event}),engine:null};return {tier:p.tier,state:p.state,manual:p.manual,picks:!!p.picks,engine:p.engine?.colors&&p.engine?.avoidStyles?p.engine:null};}} }catch{/* default */}
  const draft=loadPendingPlan();const event=draft?.date?{date:draft.date,men:draft.men,women:draft.women,type:draft.eventType}:DEFAULT_EVENT;
  return {tier:"tklh",state:createPackage("tklh",event),engine:null};
}
interface ContextValue extends SharedState {setState:(updater:(s:PackageState)=>PackageState)=>void;selectTier:(tier:Tier)=>void;openDeal:(tier:Tier,section:Section)=>void;changeEvent:(patch:Partial<EventDetails>)=>void;applyEngine:(E:Engine|null,event:EventDetails,services?:PackageState["services"],manual?:boolean)=>EventDetails;removeSignal:(signal:Signal)=>void;clearEngine:()=>void;preview:(tier:Tier)=>PackageState}
const Context=createContext<ContextValue|null>(null);
const keepDecor=(next:PackageState,previous:PackageState):PackageState=>({...next,modified:next.modified||!!previous.selections.studio,selections:{...next.selections,...(previous.selections.studio?{studio:previous.selections.studio,studioV2:previous.selections.studioV2,kosha:previous.selections.studio.base}:{}),decorCall:previous.selections.decorCall,decorMode:previous.selections.decorMode}});
export function PackageProvider({children}:{children:ReactNode}){
 const [shared,setShared]=useState(initialState);
 useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify({...shared,v:SHAPE}));}catch{/* private browser */}},[shared]);
 const setState=(updater:(s:PackageState)=>PackageState)=>setShared(p=>({...p,state:updater(p.state)}));
  // An untouched ready package follows the package of the new tier or section; a customised one, or one whose services the visitor picked in the planner, keeps its own services.
  const kept=(p:SharedState)=>p.state.modified||p.manual||p.picks||p.engine?.active?p.state.services:undefined;
  const make=(p:SharedState,tier:Tier,event=p.state.event)=>{const next=computePackage(tier,event,p.engine,kept(p));if(p.manual){next.selections={...p.state.selections};next.quantities={...p.state.quantities};next.modified=p.state.modified;}return keepDecor(next,p.state);};
 const selectTier=(tier:Tier)=>setShared(p=>p.tier===tier?p:{...p,tier,state:make(p,tier)});
 const openDeal=(tier:Tier,section:Section)=>setShared(p=>{const event={...p.state.event,men:section==="women"?0:GUESTS,women:section==="men"?0:GUESTS};return{tier,state:keepDecor(createPackage(tier,event),p.state),engine:null};});
 const changeEvent=(patch:Partial<EventDetails>)=>setShared(p=>({...p,state:make(p,p.tier,{...p.state.event,...patch})}));
 const applyEngine=(engine:Engine|null,event:EventDetails,services?:PackageState["services"],manual=false)=>{const ev=engine?applyEvent(engine,event):event;const tier=manual?"basic":suggestTier(engine,ev,services);setShared(p=>{const next=computePackage(tier,ev,engine,services);if(manual)next.selections=emptySelections();return{tier,state:keepDecor(next,p.state),engine,manual,picks:!!services};});return ev;};
  const removeSignal=(signal:Signal)=>setShared(p=>{if(!p.engine)return p;const engine=dropSignal(p.engine,signal);return{...p,engine,state:p.manual?p.state:keepDecor(computePackage(p.tier,p.state.event,engine,p.state.services),p.state)};});
  const clearEngine=()=>setShared(p=>({...p,engine:null,state:p.manual?p.state:keepDecor(computePackage(p.tier,p.state.event,null,p.state.services),p.state)}));
 const preview=(tier:Tier)=>computePackage(tier,shared.state.event,shared.engine,kept(shared));
 return <Context.Provider value={{...shared,setState,selectTier,openDeal,changeEvent,applyEngine,removeSignal,clearEngine,preview}}>{children}</Context.Provider>;
}
export function usePackage(){const c=useContext(Context);if(!c)throw new Error("PackageProvider is required");return c;}
