import { COL, type ColorKey } from "@/lib/decorStudio";
import { CATALOG } from "@/data/tklhCatalog";
import type { EventDetails, Tier, Slot } from "@/lib/tklhPackages";
export const STY: Record<string,string> = { minimal:"هادي وبسيط",grand:"فخم",modern:"مودرن",classic:"كلاسيكي",natural:"طبيعي",garden:"حديقة",heritage:"تراثي",lighting:"إضاءة",arches:"أقواس",wave:"موج",mirrors:"مرايا",candles:"شموع",drapes:"ستائر",frames:"إطارات",lush:"ورد كثيف",romantic:"رومانسي",glam:"كريستال",soft:"ناعم",stage:"ستيج",calligraphy:"خط عربي" };
export const EVENTS = ["زواج","خطوبة / ملكة","حفلات تخرج","يوم ميلاد","استقبال مولود","مؤتمرات وفعاليات","مناسبة أخرى"];
export const SVC_LBL: Record<string,[string,string]> = {band:["فرقة شعبية","بدون فرقة"],dj:["DJ للنساء","بدون DJ"],drone:["تصوير بالدرون","بدون درون"],terrace:["تعليقة سقف","بدون تعليقة"],vip:["طاولات VIP","بدون VIP"],zaffa:["كشاف الزفة","بدون كشاف"],smoke:["جهاز البخار","بدون بخار"],sheep:["ذبايحكم ونطبخها","عشاء متكامل"]};
export const AR_DAYS = ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
export interface PhotoPalette {vec:number[]; chroma:number[]; colors:ColorKey[]; url:string}
export interface Engine {active:boolean;src:"quick"|"ai";text:string; colors:ColorKey[];imgColors:ColorKey[];avoid:ColorKey[];styles:string[];avoidStyles:string[];budgetMax:number|null;econ:boolean;lux:boolean;men:number|null;women:number|null;total:number|null;day:number|null;hallType:string|null;event:string|null;services:Record<string,boolean>;notes:string[];moods:string[];img:PhotoPalette|null;ai:Partial<Record<Tier,Partial<Record<Slot,string>>>>|null;summary:string;why:Record<string,string>;flowers:ColorKey[];edited?:boolean}
export function emptyE(): Engine {return {active:false,src:"quick",text:"",colors:[],imgColors:[],avoid:[],styles:[],avoidStyles:[],budgetMax:null,econ:false,lux:false,men:null,women:null,total:null,day:null,hallType:null,event:null,services:{},notes:[],moods:[],img:null,ai:null,summary:"",why:{},flowers:[]};}
export const NORM = (s: unknown) => String(s || "").replace(/[ً-ٰٟ]/g, "").replace(/ـ/g, "").replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).toLowerCase();
const LEX = [
  ["color","pink","وردي بينك pink زهري روز روزي بمبي باستيل فوشي فوشيا"],
  ["color","red","احمر حمرا حمراء عنابي ماروني خمري نبيتي كرزي red"],
  ["color","white","ابيض بيضا بيضاء وايت white ثلجي|اوف وايت"],
  ["color","beige","بيج كريمي كريم نود سكري عاجي beige"],
  ["color","green","اخضر خضرا خضراء زيتي سيج زمردي نعناعي green"],
  ["color","blue","ازرق زرقا سماوي لبني كحلي تركواز تركوازي blue"],
  ["color","gold","ذهبي قولد gold دهبي"],
  ["color","purple","بنفسجي ليلكي موف لافندر purple"],
  ["color","peach","برتقالي خوخي مشمشي تيراكوتا كورال اورنج orange peach"],
  ["color","black","اسود سودا سوداء black بلاك"],
  ["color","gray","رمادي رصاصي فضي gray grey"],
  ["color","wood","خشب خشبي خشبيه"],
  ["style","minimal","بسيط بسيطه هادي هاديه هادئ مينيمال minimal ساده خفيف|مو متكلف|مو متكلفه|بدون تكلف"],
  ["style","grand","ضخم ضخمه فخم فخمه فخامه كشخه ملكي ملكيه فاخر فاخره ضخم رويال لكجري luxury"],
  ["style","modern","مودرن عصري عصريه حديث حديثه modern"],
  ["style","classic","كلاسيك كلاسيكي كلاسيكيه تقليدي راقي راقيه classic"],
  ["style","natural","طبيعي طبيعيه طبيعه خضره خضار نباتات natural"],
  ["style","garden","حديقه جاردن garden عشب"],
  ["style","heritage","تراثي تراثيه نجدي نجديه شعبي حجري"],
  ["style","lighting","اضاءه اضاءات لايت لايتنق مضيء مضييه نيون ليد انوار"],
  ["style","arches","اقواس قوس حجازي حجازيه بوابه"],
  ["style","wave","موج موجه موجات منحني منحنيات wave"],
  ["style","mirrors","مرايا مرايه مراه"],
  ["style","candles","شموع شمعه شمع"],
  ["style","drapes","ستاره ستاير ستاره قماش كرتن"],
  ["style","frames","اطار اطارات برواز"],
  ["style","lush","كثيف كثيفه|مليان ورد|ورد كثير|كثير ورد|غابه ورد"],
  ["style","romantic","رومانسي رومانسيه حالم حالمه"],
  ["style","glam","لامع لامعه كريستال بلينق ستراس"],
  ["style","soft","ناعم ناعمه نعومه"],
  ["style","stage","ستيج ستيدج منصه مسرح"],
  ["style","calligraphy","مخطوطه كاليغرافي|خط عربي|اسماءنا|اسمائنا"],
  ["svc","band","فرقه فرقة عرضه سامري شعبيات خبيتي"],
  ["svc","dj","dj دجي ديجي اغاني|دي جي|دي جيه"],
  ["svc","drone","درون|تصوير جوي|من البيت"],
  ["svc","terrace","تعليقه تعليق سقف تراس ثريات"],
  ["svc","vip","vip|في اي بي|طاولات ضيافه|جلسات vip"],
  ["svc","zaffa","زفه كشاف"],
  ["svc","smoke","بخار دخان سموك"],
  ["svc","sheep","ذبايحنا ذبايحي|نجيب الذبايح|نجيب ذبايح|عندنا ذبايح|ذبايح من عندنا"],
  ["hall","منتجع","منتجع استراحه شاليه مزرعه"],
  ["hall","قاعة","قاعه قصر"],
  ["hall","فندق","فندق فنادق"],
  ["event","خطوبة / ملكة","ملكه خطوبه شبكه"],
  ["event","حفلات تخرج","تخرج"],
  ["event","يوم ميلاد","ميلاد"],
  ["event","استقبال مولود","مولود مولوده"],
  ["event","زواج","زواج زواجي عرس زفاف"],
  ["econ","1","رخيص رخيصه اقتصادي اقتصاديه ارخص توفير وفر نوفر|على قد|ميزانيه محدوده|مو غالي|على قد الحال"],
  ["lux","1","|ما يهمني السعر|مو مهم السعر|افخم شي|بدون حدود"],
].map(([t, v, w]) => ({t, v, single:w.split("|")[0].split(" ").filter(Boolean).map(NORM), multi:w.split("|").slice(1).filter(Boolean).map(x => NORM(x).split(" "))}));
const PFX = ["وال","بال","فال","كال","لل","ال","و","ب","ف","ل","ك"];
const variants = (tok: string) => { const v = new Set([tok]); for (const p of PFX) if (tok.startsWith(p) && tok.length - p.length >= 3) v.add(tok.slice(p.length)); return [...v]; };
const hit = (tok: string, w: string) => variants(tok).some(v => v === w || (w.length >= 4 && v.startsWith(w) && v.length <= w.length + 2));
const NEG = new Set(["بدون","مابي","مانبي","ماابي","مااحب","ماحب","مانبغى","مابغى","ابعد","ابعدو","ابعدوا","بلاش","اكره","ممنوع","بلا","غير","مو","مب","موب","لا","ماودي"]);
function negated(toks: string[], i: number){ for (let j = i - 1; j >= Math.max(0, i - 3); j--){ const t = toks[j];
    if (t === "|" || ["بس","لكن","بل","اما"].includes(t)) return false; if (NEG.has(t)) return true;
    if (t === "ما" && toks[j+1] && /^(ابي|احب|نبي|ودي|بغيت|نبغى|ابغى|يعجبني|اريد|نريد|نحب|ابغي)/.test(toks[j+1])) return true; } return false; }
const NUMW: Record<string,number> = {"واحد":1,"ثلاثه":3,"اربعه":4,"خمسه":5,"سته":6,"سبعه":7,"ثمانيه":8,"تسعه":9,"عشره":10,"عشرين":20,"ثلاثين":30,"اربعين":40,"خمسين":50,"ستين":60,"سبعين":70,"ثمانين":80,"تسعين":90,"ميه":100,"مايه":100,"ميتين":200,"ثلاثميه":300,"اربعميه":400,"خمسميه":500};
const DAYW: Record<string,number> = {"الاحد":0,"احد":0,"الاثنين":1,"اثنين":1,"الثلاثا":2,"الثلاثاء":2,"ثلاثا":2,"الاربعا":3,"الاربعاء":3,"اربعا":3,"الخميس":4,"خميس":4,"الجمعه":5,"جمعه":5,"السبت":6,"سبت":6};
export function parseText(text: string, E: Engine = emptyE()){
  const toks = NORM(text).replace(/(^|\s)(و|ب)(دي ?جي|dj)/g, "$1$2 $3").replace(/[،,.;؛!؟?\n\r()\-–:]+/g, " | ").split(/\s+/).filter(Boolean);
  const add = <T,>(arr: T[], v: T) => { if (!arr.includes(v)) arr.push(v); };
  const apply = (L: typeof LEX[number], neg: boolean) => {
    if (L.t === "color"){ if (neg){ add(E.avoid, L.v as ColorKey); E.colors = E.colors.filter(c => c !== L.v); } else if (!E.avoid.includes(L.v as ColorKey)) add(E.colors, L.v as ColorKey); }
    else if (L.t === "style"){ if (neg){ add(E.avoidStyles, L.v); E.styles = E.styles.filter(c => c !== L.v); } else if (!E.avoidStyles.includes(L.v)) add(E.styles, L.v); }
    else if (L.t === "svc") E.services[L.v] = !neg;
    else if (L.t === "hall"){ if (L.v === "فندق") { if (!neg) add(E.notes, "فنادق"); } else E.hallType = neg ? (L.v === "قاعة" ? "منتجع" : "قاعة") : L.v; }
    else if (L.t === "event" && !neg) E.event = L.v;
    else if (L.t === "econ" && !neg) E.econ = true;
    else if (L.t === "lux" && !neg) E.lux = true; };
  for (const L of LEX){
    toks.forEach((tok, i) => { if (tok === "|") return; if (L.single.some(w => hit(tok, w))) apply(L, negated(toks, i)); });
    L.multi.forEach(ws => { for (let i = 0; i + ws.length <= toks.length; i++){ if (ws.every((w, k) => hit(toks[i+k], w))) apply(L, negated(toks, i)); } });
  }
  if (E.styles.includes("grand") || E.lux) E.lux = E.lux || E.styles.includes("grand");
  // numbers: guests and budget
  const isM = (t: string) => variants(t).some(v => /^(رجال|رجل|رجاجيل|شباب|الرجال)/.test(v));
  const isW = (t: string) => variants(t).some(v => /^(حريم|نساء|نسا|بنات|حرمه|النساء|الحريم)/.test(v));
  const isG = (t: string) => variants(t).some(v => /^(ضيف|ضيوف|شخص|اشخاص|نفر|معزوم|معازيم|مدعو|مدعوين)/.test(v));
  toks.forEach((tok0, i) => { const tok = tok0.replace(/^و(?=\d)/, ""); let n = /^\d+(\.\d+)?k?$/.test(tok) ? parseFloat(tok) * (/k$/.test(tok) ? 1000 : 1) : NUMW[tok]; if (n == null || isNaN(n)) return;
    const nx = toks[i+1] || "", pv = toks[i-1] || "";
    if (/^(الف|الاف|ك)$/.test(nx)) n *= 1000;
    if (isM(nx)) E.men = n; else if (isW(nx)) E.women = n; else if (isG(nx)) E.total = n; else if (isM(pv) && n < 2000) E.men = n; else if (isW(pv) && n < 2000) E.women = n; else if (isG(pv) && n < 2000) E.total = n;
    else if (n >= 3000) E.budgetMax = n; });
  if (/(^|\s)(الف|الفين)(\s|$)/.test(toks.join(" ")) && !E.budgetMax){ const m = toks.join(" ").match(/(\d+)\s+(?:الف|الاف)/); if (m) E.budgetMax = +m[1] * 1000; }
  toks.forEach((tok, i) => { variants(tok).forEach(v => { if (DAYW[v] != null && !negated(toks, i)) E.day = DAYW[v]; }); });
  E.text = text; E.active = hasSignals(E); return E; }
export const hasSignals = (E:Engine) => !!(E.colors.length || E.avoid.length || E.styles.length || E.avoidStyles.length || E.budgetMax || E.econ || E.lux || E.men || E.women || E.total || E.day != null || E.hallType || E.event || Object.keys(E.services).length || E.img || E.notes.length || E.ai);
export function applyEvent(E: Engine, event: EventDetails): EventDetails {
 const next = {...event}; const clamp=(n:number)=>Math.max(10,Math.min(1000,Math.round(n)));
 if(E.men || E.women){if(E.men)next.men=clamp(E.men);if(E.women)next.women=clamp(E.women);}else if(E.total){next.men=clamp(Math.ceil(E.total/2));next.women=clamp(Math.floor(E.total/2));}
 if(E.event && EVENTS.includes(E.event))next.type=E.event;
 if(E.day!=null){const d=new Date(`${event.date}T12:00:00Z`);if(!Number.isNaN(d.getTime())){d.setUTCDate(d.getUTCDate()+(E.day-d.getUTCDay()+7)%7);next.date=d.toISOString().slice(0,10);}}
 return next;
}
export function localSummary(E:Engine){return [...E.colors.map(c=>COL[c].n),...E.avoid.map(c=>`بدون ${COL[c].n}`),...E.styles.map(s=>STY[s]),...(E.budgetMax?[`ميزانية ${E.budgetMax.toLocaleString("en-US")} ر.س`]:[]),...(E.men||E.women?[`${E.men??"—"} رجل و${E.women??"—"} امرأة`]:E.total?[`${E.total} ضيف`]:[])].join(" · ") || "نرتّب ليلتك على الخيارات اللي اخترتها.";}
export interface Signal {type:string;v?:string;label:string;sw?:ColorKey}
export function signalsOf(E:Engine,event:EventDetails):Signal[]{const s:Signal[]=[];
 E.colors.forEach(c=>s.push({type:"color",v:c,label:(E.imgColors.includes(c)?"من صورتك: ":"")+COL[c].n,sw:c}));E.avoid.forEach(c=>s.push({type:"avoid",v:c,label:"بدون "+COL[c].n,sw:c}));E.styles.forEach(v=>s.push({type:"style",v,label:STY[v]}));E.avoidStyles.forEach(v=>s.push({type:"avoidStyle",v,label:"مو "+STY[v]}));
 if(E.budgetMax)s.push({type:"budget",label:`ميزانيتك حدود ${E.budgetMax.toLocaleString("en-US")}`});if(E.econ)s.push({type:"econ",label:"تبي الأوفر"});if(E.lux)s.push({type:"lux",label:"تبيها كاملة"});if(E.men||E.women||E.total)s.push({type:"guests",label:E.total&&!E.men&&!E.women?`${E.total} ضيف`:`${E.men??event.men} رجل · ${E.women??event.women} امرأة`});if(E.day!=null)s.push({type:"day",label:"يوم "+AR_DAYS[E.day]});if(E.hallType)s.push({type:"hall",label:E.hallType});if(E.event)s.push({type:"event",label:E.event});Object.entries(E.services).forEach(([v,on])=>{if(SVC_LBL[v])s.push({type:"svc",v,label:SVC_LBL[v][on?0:1]});});E.notes.forEach(v=>s.push({type:"note",v,label:v}));E.moods.forEach(v=>s.push({type:"mood",v,label:v}));if(E.img)s.push({type:"image",label:"صورتك"});return s;
}
export function dropSignal(E:Engine,signal:Signal):Engine {const next=structuredClone(E);const v=signal.v;
  switch(signal.type){case "color":next.colors=next.colors.filter(c=>c!==v);next.imgColors=next.imgColors.filter(c=>c!==v);next.flowers=next.flowers.filter(c=>c!==v);break;case "avoid":next.avoid=next.avoid.filter(c=>c!==v);break;case "style":next.styles=next.styles.filter(c=>c!==v);break;case "avoidStyle":next.avoidStyles=next.avoidStyles.filter(c=>c!==v);break;case "budget":next.budgetMax=null;break;case "econ":next.econ=false;break;case "lux":next.lux=false;break;case "guests":next.men=next.women=next.total=null;break;case "day":next.day=null;break;case "hall":next.hallType=null;break;case "event":next.event=null;break;case "svc":if(v)delete next.services[v];break;case "note":next.notes=next.notes.filter(c=>c!==v);break;case "mood":next.moods=next.moods.filter(c=>c!==v);break;case "image":{const written=parseText(next.text).colors;next.img=null;next.colors=next.colors.filter(c=>!next.imgColors.includes(c)||written.includes(c));next.imgColors=[];break;}}
 next.ai=null;next.summary="";next.why={};next.edited=true;next.lux=next.lux && !next.avoidStyles.includes("grand");next.active=hasSignals(next);return next;
}
export function mergeAI(E:Engine,raw:unknown,event:EventDetails):Engine {
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return E;const r=raw as Record<string,unknown>;const next=structuredClone(E);
 const colors=(a:unknown)=>Array.isArray(a)?[...new Set(a.filter((c):c is ColorKey=>typeof c==="string"&&c in COL))]:null;
 const styles=(a:unknown)=>Array.isArray(a)?[...new Set(a.filter((c):c is string=>typeof c==="string"&&c in STY))]:null;
 const num=(v:unknown,lo:number,hi:number)=>typeof v==="number"&&Number.isFinite(v)&&v>=lo&&v<=hi?Math.round(v):null;
 next.avoid=[...new Set([...E.avoid,...(colors(r.avoid)??[]).filter(c=>!E.colors.includes(c))])];next.colors=[...new Set([...(colors(r.colors)??[]),...E.colors,...E.imgColors])].filter(c=>!next.avoid.includes(c));next.avoidStyles=[...new Set([...E.avoidStyles,...(styles(r.avoidStyles)??[])])];next.styles=(styles(r.styles)??E.styles).filter(c=>!next.avoidStyles.includes(c));next.flowers=(colors(r.flowers)??[]).filter(c=>!next.avoid.includes(c));
 if(Array.isArray(r.moods))next.moods=r.moods.filter((x):x is string=>typeof x==="string").map(x=>x.slice(0,30)).slice(0,3);
  next.budgetMax=E.budgetMax??num(r.budgetMax,3000,2000000);for(const key of ["men","women","total"] as const)next[key]=E[key]??num(r[key],10,3000);next.day=E.day;
  next.econ=E.econ;if(typeof r.lux==="boolean")next.lux=(E.lux||r.lux)&&!next.avoidStyles.includes("grand");if(!E.hallType&&(r.hallType==="قاعة"||r.hallType==="منتجع"))next.hallType=r.hallType;if(!E.event&&typeof r.event==="string"&&EVENTS.includes(r.event))next.event=r.event;
 if(r.services&&typeof r.services==="object")for(const [key,v]of Object.entries(r.services)){if(key in SVC_LBL && typeof v==="boolean" && E.services[key]!==false)next.services[key]=v;}
 const ev=applyEvent(next,event);if(r.picks&&typeof r.picks==="object"){next.ai={};for(const [alias,tier]of [["basic","basic"],["plus","premium"],["tklh","tklh"]]as const){const p=(r.picks as Record<string,unknown>)[alias];if(!p||typeof p!=="object")continue;const out:Partial<Record<Slot,string>>={};for(const [slot,id]of Object.entries(p)){if(typeof id!=="string")continue;const item=CATALOG.decor.find(x=>x.id===id&&x.kind===slot);if(item&&!item.colors.slice(0,3).some(c=>next.avoid.includes(c as ColorKey))&&!item.tags.some(t=>next.avoidStyles.includes(t))&&(ev.type==="حفلات تخرج"||!item.tags.includes("graduation"))&&(item.type!=="طاولة شبكة"||/خطوبة|ملكة/.test(ev.type)))out[slot as Slot]=id;if(slot==="hall"){const v=CATALOG.venues.find(x=>x.id===id);const day=new Date(`${ev.date}T12:00:00Z`).getUTCDay();if(v&&v.capMen>=ev.men&&v.capWomen>=ev.women&&v.price[day===5?"fri":day===4||day===6?"we":"mid"]!=null)out.hall=id;}}next.ai[tier]=out;}}
 if(typeof r.summary==="string")next.summary=r.summary.slice(0,220);if(r.why&&typeof r.why==="object")for(const[k,v]of Object.entries(r.why))if(["decor","hall"].includes(k)&&typeof v==="string")next.why[k]=v.slice(0,220);next.src="ai";next.active=hasSignals(next);return next;
}
