import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePackage } from "./PackageContext";
import { localSummary, signalsOf } from "@/lib/matching/understanding";
import { grand, num, type PackageState } from "@/lib/tklhPackages";
import "@/styles/matching.css";
export function UnderstandingStrip(){const{engine,state,removeSignal,clearEngine}=usePackage();if(!engine?.active)return null;return <section className="engine-strip pkg-scope" dir="rtl"><header><h3>وش فهمنا منك</h3><small>{engine.src==="ai"?"محرك تكله الذكي":"قراءة سريعة لكلامك"}</small></header><p>{engine.summary||localSummary(engine)}</p><div className="engine-signals">{signalsOf(engine,state.event).map(s=><Button key={`${s.type}-${s.v??s.label}`} className={s.type.startsWith("avoid")?"negative":""} variant="ghost" onClick={()=>removeSignal(s)} aria-label={`إزالة ${s.label}`}>{s.sw&&<span className={`engine-dot decor-color-${s.sw}`}/>} {s.type==="image"&&engine.img&&<img src={engine.img.url} alt="صورتك"/>}{s.label}<X/></Button>)}</div><footer><small>كل إشارة تقدر تشيلها، والباقات تتحدث على طول.</small><Button variant="link" onClick={clearEngine}>امسح وابدأ من جديد</Button></footer></section>;}
export function BudgetBadge({state}:{state:PackageState}){const{engine}=usePackage();if(!engine?.budgetMax)return null;const over=grand(state)-engine.budgetMax;return <span className={`engine-budget ${over>0?"over":""}`}>{over>0?`أعلى من ميزانيتك بـ ${num(over)} ر.س`:"ضمن ميزانيتك"}</span>;}
