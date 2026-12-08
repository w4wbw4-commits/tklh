/** Language-only adapter for the existing package engine. Never changes options, prices or selections. */
import { VENUE_NAME_EN, VENUE_WORDS_EN, PHOTO_EN, ROLES } from '@/design/store';
import { DECOR_LOOKS } from '@/design/decorLooks';
import { CATALOG } from '@/data/tklhCatalog';
import { V2 } from '@/data/tklhCatalog.v2';
import { extras, SVC_SLOTS, slotLine, svcLabel, num, type Option, type Slot, type Service, type PackageState, type Extra } from '@/lib/tklhPackages';
import type { Engine, Signal } from '@/lib/matching/understanding';
const COLORS: Record<string,string> = {white:'White',pink:'Pink',red:'Red',beige:'Beige',green:'Green',blue:'Blue',gold:'Gold',purple:'Purple',black:'Black',orange:'Orange'};
const STY: Record<string,string> = {minimal:'Calm and simple',grand:'Grand',modern:'Modern',classic:'Classic',natural:'Natural',garden:'Garden',heritage:'Heritage',lighting:'Lighting',arches:'Arches',wave:'Wave',mirrors:'Mirrors',candles:'Candles',drapes:'Drapes',frames:'Frames',lush:'Full flowers',romantic:'Romantic',glam:'Crystal',soft:'Soft',stage:'Stage',calligraphy:'Arabic calligraphy'};
export const englishWord = (s:string) => VENUE_WORDS_EN[s] ?? s;
export const venueName = (id:string, name:string, ar:boolean) => ar ? name : VENUE_NAME_EN[id] ?? name;
export function optionText(slot:Slot,o:Option,ar:boolean): {name:string; description:string} {
 if(ar)return {name:o.name,description:o.description};
 if(slot==='hall'){const v=CATALOG.venues.find(x=>x.id===o.id);return {name:venueName(o.id,o.name,false),description:v?[v.type,v.area,v.mode].map(englishWord).join(' · '):''};}
 if(['entrance','table','kosha','terrace','vip'].includes(slot))return {name:o.name,description:slot==='vip'?'Set of 8 guest tables':'Decor piece'};
 if(slot==='photoM'||slot==='photoW'){const p=(slot==='photoM'?PHOTO_EN.men:PHOTO_EN.women)[Number(o.id.slice(2))-1];return {name:p?.n??'',description:p?[p.hours,...p.includes].join(' · '):''};}
 if(slot==='band')return {name:`Band of ${o.id==='b14'?14:10}`,description:'Najdi ardah and samri · 4 hours'};
 if(slot==='dj')return {name:o.id==='djp'?'Advanced DJ':'Basic DJ',description:o.id==='djp'?'DJ equipment + 4 speakers + operator':'DJ equipment + 2 speakers + operator'};
 if(slot==='car'){const c=V2.cars.list[Number(o.id.slice(3))-1];return {name:c?`${c.en} ${c.year}`:'',description:o.description.includes('12')?'With a driver for 12 hours':'Day price'};}
 return {name:o.name,description:''};
}
export function extraText(x:Extra,ar:boolean):{name:string;description:string}{
 if(ar)return {name:x.name,description:x.description};
 if(x.key in ROLES){const r=ROLES[x.key as keyof typeof ROLES];return {name:`${r.name[1]} · ${r.section==='men'?"men's section":"women's section"}`,description:r.ruleEn};}
 if(x.key==='cook')return {name:"Lamb cooking · men's section",description:'We cook and serve with drinks, jareesh and qursan'};
 if(x.key==='buffetM'||x.key==='buffetW')return {name:x.key==='buffetM'?"Men's buffet":"Women's buffet",description:x.key==='buffetW'?`12 warmers · ${num(x.unit)} SAR per person`:`${num(x.unit)} SAR per person`};
 if(x.key.startsWith('inc'))return {name:`${x.key.endsWith('x')?'Premium incense and oud':'Incense and oud'} · ${x.key.includes('M')?"men's section":"women's section"}`,description:'Reception incense · estimated price'};
 const names:Record<string,string>={zaffa:'Zaffa spotlight',smoke:'Fog machine',bandx:'Extra band member',...PHOTO_EN.addons};
 return {name:names[x.key]??'Add-on',description:x.key==='zaffa'||x.key==='smoke'?'With an operator':x.description?'Photography add-on':''};
}
export function serviceText(s:Service,state:PackageState,ar:boolean){
 if(ar)return svcLabel(s,state);
 const look=s==='decor'?DECOR_LOOKS.find(l=>l.name===state.selections.look||l.id===state.selections.look):null;
 const picks=look&&!state.selections.lookCustom?[`Full "${look.nameEn}" decor`]:SVC_SLOTS[s].map(slot=>{const o=slotLine(slot,state);return o?optionText(slot,o,false).name:''}).filter(Boolean);
 const ext=extras(s,state.event,state.selections).filter(x=>!x.optional||state.selections._ex?.[x.key]).map(x=>{const q=state.quantities[x.key]??x.quantity;return `${q>1?`${num(q)} × `:''}${extraText(x,false).name}`;});
 return [...picks,...ext].join(' · ');
}
export function signalText(s:Signal,e:Engine,ar:boolean){
 if(ar)return s.type==='econ'?'السعر واضح، وقارن براحتك':s.label;
 const v=s.v??'';
 if(s.type==='color')return `${e.imgColors.includes(v as never)?'From your photo: ':''}${COLORS[v]??v}`;
 if(s.type==='avoid')return `No ${COLORS[v]??v}`;
 if(s.type==='style'||s.type==='avoidStyle')return `${s.type==='avoidStyle'?'No ':''}${STY[v]??v}`;
 if(s.type==='budget')return `Budget around ${num(e.budgetMax??0)}`;
 if(s.type==='econ')return 'Clear prices';if(s.type==='lux')return 'A full package';
 if(s.type==='day')return ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][e.day??0];
 if(s.type==='guests')return `${e.total??((e.men??0)+(e.women??0))} guests`;
 if(s.type==='image')return 'Your photo';
 if(s.type==='hall')return e.hallType==='منتجع'?'Resort':'Venue';
 if(s.type==='event')return 'Event type';
 if(s.type==='svc')return `${e.services[v]?'':'No '}${({band:'Band',dj:'DJ equipment',drone:'Drone photography',terrace:'Ceiling piece',vip:'VIP tables',zaffa:'Zaffa spotlight',smoke:'Fog machine',sheep:'Lamb cooking'} as Record<string,string>)[v]??'Service'}`;
 return /[\u0600-\u06ff]/.test(s.label)?(s.type==='mood'?'Mood':'Your note'):s.label;
}
