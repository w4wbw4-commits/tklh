import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Overlay } from "@/components/tekillah/overlay/Overlay";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import lightLogo from "/tklh-logo-light-s.webp";
import "@/styles/matching.css";
export function EngineOverlay({open,hasImage,onSkip}:{open:boolean;hasImage:boolean;onSkip:()=>void}){const[seconds,setSeconds]=useState(0);useEffect(()=>{if(!open){setSeconds(0);return;}const start=Date.now();const timer=setInterval(()=>setSeconds(Math.floor((Date.now()-start)/1000)),1000);return()=>clearInterval(timer);},[open]);const steps=["نقرأ كلامك كلمة كلمة",...(hasImage?["نحلل صورتك: الألوان والشكل"]:[]),"نطابقه مع 65 قطعة تنسيق و6 قاعات","نحسب الأسعار على تاريخك وضيوفك"];const current=Math.min(steps.length-1,Math.floor(seconds/4));return <Overlay open={open} onClose={onSkip} overlayClassName="engine-overlay" className="engine-dialog pkg-scope" dir="rtl"><div className="engine-logo"><img src={lightLogo} alt="تكله" width={480} height={239} decoding="async"/></div><Dialog.Title>محرك تكله</Dialog.Title><Dialog.Description>يقرأ كلامك وصورتك ويختار من المتاح فعلًا</Dialog.Description><div className="engine-steps" aria-live="polite">{steps.map((s,i)=><div key={s} className={i<current?"done":i===current?"current":""}><span>{i<current?<Check/>:i+1}</span>{s}</div>)}</div><p className="engine-seconds">محرك تكله يفكر… {seconds} ث</p><Button variant="outline" onClick={onSkip}>تخطَّ، خلها قراءة سريعة</Button></Overlay>;}
