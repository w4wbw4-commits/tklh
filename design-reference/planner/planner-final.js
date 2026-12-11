/* planner (4-step wizard) for the tklh replica, mirroring the Lovable PlanningWizard */
(function(){
const T = window.TK, S = T.S, P = window.PKG, A = window.WZA, fmt = T.fmt, esc = T.esc;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const lu = (name, cls = 'h-5 w-5', sw = 2) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" class="${cls}">${A.ICONS[name] || ''}</svg>`;
const cn = (...a) => a.filter(Boolean).join(' ');
Object.assign(A.ICONS, {
  Perfume:'<path d="M9.5 2.5h5v3h-5z"/><path d="M11 5.5v2.5M13 5.5v2.5"/><rect x="6" y="8" width="12" height="13.5" rx="3.2"/><path d="M9.5 14.5h5"/>',
  Bean:'<path d="M9.6 3.4c3.7-1.4 8.1 1.6 9.7 6.5 1.6 4.9-.3 9.4-4 10.8-3.7 1.4-8.1-1.6-9.7-6.5-1.6-4.9.3-9.4 4-10.8z"/><path d="M8.4 5.6c3 2 4 5.6 3 8.6s1 5.4 3.9 6"/>',
  MapPin:'<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  Wallet:'<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  Box:'<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  Phone:'<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  CalendarDays:'<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/>'});

const EVENTS = [
  {key:'wedding', ar:'زواج', icon:'Heart', dateMode:'single'},
  {key:'malka', ar:'خطوبة / ملكة', icon:'Crown', wine:true, dateMode:'single'},
  {key:'conference', ar:'مؤتمرات وفعاليات', icon:'Presentation', dateMode:'range'},
  {key:'birthday', ar:'يوم ميلاد', icon:'Cake', dateMode:'single'},
  {key:'newborn', ar:'استقبال مولود', icon:'Baby', dateMode:'single'},
  {key:'graduation', ar:'حفلات تخرج', icon:'GraduationCap', dateMode:'single'},
  {key:'other', ar:'أخرى', icon:'Sparkles', dateMode:'single'}];
const SVC_BY_EVENT = {
  wedding:[['hall','قاعة','Building2'],['hospitality','ضيافة','Coffee'],['dinner','عشاء','UtensilsCrossed'],['photography','تصوير','Camera'],['decor','تنسيق وديكور','Flower2'],['band','فرقة رجال','Drum'],['audio','شاشات وصوتيات','Speaker'],['cars','تأجير سيارات','Car'],['oud','ركن عطور وعود','Perfume'],['specialty','ركن قهوة مختصة','Bean']],
  engagement:[['hall','قاعة أو صالة','Building2'],['hospitality','ضيافة','Coffee'],['photography','تصوير','Camera'],['decor','تنسيق وديكور','Flower2'],['audio','صوتيات','Speaker'],['cars','سيارات','Car']],
  malka:[['malka_venue','قاعة أو صالة منزلية','House'],['hospitality','ضيافة','Coffee'],['photography','تصوير','Camera'],['simple_decor','تنسيق بسيط','Flower2'],['audio','شاشات وصوتيات','Speaker'],['cars','تأجير سيارات','Car'],['oud','ركن عطور وعود','Perfume'],['specialty','ركن قهوة مختصة','Bean']],
  conference:[['valet','فاليه','Car'],['booths','تصميم وتصنيع بوثات','LayoutGrid'],['stage','تجهيز مسرح وإضاءة','Lightbulb'],['screens','شاشات وصوتيات','MonitorPlay'],['coffee','ضيافة وركن قهوة سعودية','Coffee'],['photography','تصوير وتوثيق','Camera'],['branding','هوية بصرية ومطبوعات','Palette'],['gifts','هدايا وتوزيعات','Gift']],
  birthday:[['balloons','بالونات وتنسيق حفلة','PartyPopper'],['cake','كيك وحلويات','Cake'],['light_food','ضيافة خفيفة','Coffee'],['photography','تصوير','Camera'],['entertainment','ترفيه وفعاليات','Gamepad2'],['lighting','ديكور وإضاءة','Lightbulb']],
  newborn:[['newborn_decor','ديكور استقبال مولود','Baby'],['sweets','ضيافة وحلويات','Cake'],['photography','تصوير','Camera'],['balloons','بالونات وتنسيق','PartyPopper'],['gifts','هدايا ضيوف وتوزيعات','Gift']],
  graduation:[['grad_decor','تنسيق وديكور التخرج','GraduationCap'],['hospitality','ضيافة وحلويات','Cake'],['photography','تصوير','Camera'],['balloons','بالونات وتنسيق','PartyPopper'],['gifts','هدايا وتوزيعات','Gift']],
  other:[['hospitality','ضيافة','Coffee'],['photography','تصوير','Camera'],['decor','تنسيق وديكور','Flower2'],['audio','شاشات وصوتيات','Speaker'],['gifts','هدايا وتوزيعات','Gift']]};
const CITIES = [['الرياض','Riyadh'],['جدة','Jeddah'],['مكة المكرمة','Makkah'],['المدينة المنورة','Madinah'],['الدمام','Dammam'],['الخبر','Khobar'],['الظهران','Dhahran'],['الطائف','Taif'],['بريدة','Buraidah'],['تبوك','Tabuk'],['خميس مشيط','Khamis Mushait'],['أبها','Abha'],['حائل','Hail'],['نجران','Najran'],['الجبيل','Jubail'],['ينبع','Yanbu'],['الأحساء','Al Ahsa'],['القطيف','Qatif'],['جازان','Jazan'],['عرعر','Arar'],['سكاكا','Sakaka'],['الباحة','Al-Bahah'],['عنيزة','Unaizah'],['الخرج','Al Kharj']];
const TAGS = [['styling_decor','تنسيق وديكور'],['lighting','إضاءة'],['venue','المكان'],['cake_sweets','كيك وحلويات'],['photography','تصوير'],['outfit','الزي / الفستان'],['other','شي ثاني']];
const BLOCKS = [['venue','مكان',[['hall','قاعة'],['resort','منتجع'],['resthouse','فنادق']]],['dinner','عشاء',[['seated_buffet','قعود مع بوفيه مفتوح'],['lamb_feast','ذبائح '],['buffet_only','بوفيه فقط']]],['photo','تصوير',[['photo_only','صور فقط'],['photo_video_hall','صور وفيديو للقاعة'],['cinematic_full','من البيت للزفة للقاعة']]],['mood','أجواء',[['classic','راقي ومميز'],['modern','مودرن وسادة'],['heritage','بسيط ويواجه']]]];
const BLOCK_WORD = {hall:'قاعة', resort:'منتجع', resthouse:'فنادق', lamb_feast:'ذبايحنا', classic:'كلاسيكي', modern:'مودرن بسيط', heritage:'تراثي'};
/* guest and budget ranges (like weddy), each with an exact option (Claude dev v6) */
/* journey v2: every occasion has its own sensible guest counts, budgets and details */
const mkR = (pre, list, more) => { const out = []; let lo = 0; list.forEach(([l, v], i) => { out.push([pre + i, l, v, lo]); lo = v; }); if (more) out.push([pre + 'm', more[0], more[1], lo, 1]); return out; };
const PROF = {
  wedding:{split:true, gmax:1000, step:10, cap:5000, per:35,
    gr:mkR('g', [['حتى 50',50],['50 – 100',100],['100 – 150',150],['150 – 200',200],['200 – 250',250],['250 – 300',300],['300 – 400',400],['400 – 500',500]], ['أكثر من 500',600]),
    br:mkR('b', [['أقل من 50 ألف',50000],['50 – 70 ألف',70000],['70 – 90 ألف',90000],['90 – 110 ألف',110000],['110 – 130 ألف',130000],['130 – 150 ألف',150000]], ['أكثر من 150 ألف',200000]), bph:'مثلًا 85,000'},
  malka:{split:true, gmax:250, step:10, cap:250, per:20, gnote:'الملكة والخطوبة جمعة مختصرة: الحد 250 لكل قسم، يعني 500 بالمجموع.',
    gr:mkR('g', [['حتى 30',30],['30 – 50',50],['50 – 100',100],['100 – 150',150],['150 – 200',200],['200 – 250',250]]),
    br:mkR('b', [['5 – 10 آلاف',10000],['10 – 20 ألف',20000],['20 – 30 ألف',30000],['30 – 50 ألف',50000],['50 – 70 ألف',70000]]), bph:'مثلًا 25,000',
    exT:'تفاصيل الملكة', ex:[['kind','نوعها',['ملكة','خطوبة','الاثنين في ليلة وحدة']],['where','وين بتكون',['البيت','استراحة','قاعة صغيرة','فندق']]]},
  conference:{seat:'theatre', split:false, glabel:'الحضور', unit:'شخص', gmax:3000, step:50, cap:20000, per:250, hall:'stage', htag:'المنصة',
    gr:mkR('g', [['حتى 100',100],['100 – 250',250],['250 – 500',500],['500 – 1000',1000],['1000 – 2000',2000]], ['أكثر من 2000',3000]),
    br:mkR('b', [['أقل من 50 ألف',50000],['50 – 100 ألف',100000],['100 – 250 ألف',250000],['250 – 500 ألف',500000]], ['أكثر من 500 ألف',800000]), bph:'مثلًا 180,000',
    exT:'تفاصيل الفعالية', ex:[['kind','نوعها',['مؤتمر','معرض','إطلاق منتج','حفل شركة','ملتقى أو ورشة']],['aud','الحضور',['عام بتسجيل','بدعوات خاصة','موظفين','كبار الضيوف VIP']],['venue','المكان',['فندق','مركز معارض','مكان مفتوح','عندنا مكان']],['need','تحتاج كمان',['تسجيل حضور وبطاقات','ترجمة فورية','بث مباشر','منصة متحدثين'],1]],
    exNote:'اختر اللي تعرفه، والباقي يكمله معك منسق الفعاليات.'},
  birthday:{seat:'tables', split:false, glabel:'الضيوف', gmax:200, step:5, cap:1000, per:10, hall:'stage', htag:'الطاولة',
    gr:mkR('g', [['حتى 10',10],['10 – 25',25],['25 – 50',50],['50 – 100',100],['100 – 150',150]], ['أكثر من 150',200]),
    br:mkR('b', [['أقل من 3 آلاف',3000],['3 – 5 آلاف',5000],['5 – 10 آلاف',10000],['10 – 20 ألف',20000]], ['أكثر من 20 ألف',30000]), bph:'مثلًا 6,000',
    exT:'تفاصيل الحفلة', ex:[['who','الحفلة لـ',['طفل','مراهق','كبار']],['where','وين',['البيت','استراحة','قاعة','مطعم أو كافيه']],['theme','الثيم',['ألوان هادية','شخصية كرتونية','رياضة','بدون ثيم']]]},
  newborn:{seat:'tables', split:false, glabel:'الضيوف', gmax:150, step:5, cap:500, per:10, hall:'kosha', htag:'الكوشة', key:['newborn_decor','gifts'],
    gr:mkR('g', [['حتى 20',20],['20 – 40',40],['40 – 70',70],['70 – 100',100]], ['أكثر من 100',130]),
    br:mkR('b', [['أقل من 3 آلاف',3000],['3 – 5 آلاف',5000],['5 – 10 آلاف',10000],['10 – 20 ألف',20000]], ['أكثر من 20 ألف',30000]), bph:'مثلًا 8,000',
    exT:'تفاصيل الاستقبال', ex:[['baby','المولود',['ولد','بنت','توأم']],['where','وين',['البيت','المستشفى','استراحة','قاعة']],['gift','توزيعات الضيوف',['توزيعة لكل ضيف','للنساء بس','بدون توزيعات']]],
    exNote:'أهم شي في الاستقبال: التنسيق والتوزيعات، وعدد التوزيعات نحسبه من عدد ضيوفك.'},
  graduation:{seat:'theatre', split:false, glabel:'الضيوف', gmax:300, step:5, cap:1000, per:20, hall:'stage', htag:'المنصة',
    gr:mkR('g', [['حتى 30',30],['30 – 60',60],['60 – 100',100],['100 – 200',200]], ['أكثر من 200',250]),
    br:mkR('b', [['أقل من 5 آلاف',5000],['5 – 10 آلاف',10000],['10 – 20 ألف',20000],['20 – 40 ألف',40000]], ['أكثر من 40 ألف',50000]), bph:'مثلًا 12,000',
    exT:'تفاصيل التخرج', ex:[['level','التخرج من',['الثانوية','البكالوريوس','الماجستير أو الدكتوراه']],['for','الحفلة لـ',['خريج واحد','دفعة أو مجموعة']],['where','وين',['البيت','استراحة','قاعة','فندق']]]},
  other:{seat:'tables', split:false, glabel:'الضيوف', gmax:1000, step:10, cap:5000, per:35, hall:'stage', htag:'المنصة',
    gr:mkR('g', [['حتى 50',50],['50 – 100',100],['100 – 200',200],['200 – 300',300],['300 – 500',500]], ['أكثر من 500',600]),
    br:mkR('b', [['أقل من 10 آلاف',10000],['10 – 25 ألف',25000],['25 – 50 ألف',50000],['50 – 100 ألف',100000]], ['أكثر من 100 ألف',150000]), bph:'مثلًا 30,000',
    exT:'تفاصيل مناسبتك', ex:[['where','وين',['البيت','استراحة','قاعة','فندق','مكان مفتوح']],['vibe','طابعها',['عائلي','رسمي','احتفالي']]]}};
const CUSTOM_SUG = ['عزيمة عائلية','حفل تقاعد','حفلة نجاح','ذكرى زواج','استقبال ضيوف','حفل عيد'];
const PF = () => PROF[W.type] || PROF.wedding, isSplit = () => !!PF().split;
const DATE_COPY = {wedding:['متى ليلة العمر؟','اختر تاريخ ليلة عمرك'], malka:['متى ملكتكم؟','اختر تاريخ ملكتك'], conference:['متى فعاليتكم؟','اختر يوم البداية'], birthday:['متى الاحتفال؟','اختر يوم الاحتفال'], newborn:['متى نستقبل المولود؟','اختر يوم الاستقبال'], graduation:['متى حفل التخرج؟','اختر يوم الحفل'], other:['متى مناسبتك؟','اختر يوم مناسبتك']};
const dCopy = e => DATE_COPY[e && e.key] || ['التاريخ','اختر اليوم'];
const GVAL = r => { const x = PF().gr.find(y => y[0] === r); return x ? x[2] : 0; };
const grOf = v => { if (!(v > 0)) return ''; const r = PF().gr.find(x => v > x[3] && (x[4] || v <= x[2])); return r ? r[0] : ''; };
const exText = () => { const pf = PF(); if (!pf.ex) return ''; return pf.ex.map(([f]) => W.ex[f]).flat().filter(Boolean).join(' · '); };
const CAPTIONS = ['كل تفصيل يبدأ بفكرة', 'اختر خدمات مناسبتك', 'مناسبتك بذوقك', 'نخبة من المزودين الموثوقين', 'ليلتك تستحق أن تُخلَد'];
const LABELS = ['تفاصيل المناسبة', 'اختيار الخدمات', 'ارسم رؤيتك', 'باقتك'];
const SVC_NOTE = {audio:'نوفر المعدات فقط: شاشات وسماعات ومكسر وفني تشغيل. المطرب أو الـ DJ مو داخل في هذا الخيار.', band:'فرقة شعبية لقسم الرجال.', oud:'ركن عطور وعود وبخور يستقبل الضيوف.', specialty:'ركن قهوة مختصة بباريستا وأدواته.'};
const SVC_EXTRA = ['oud', 'specialty'];
const SVC_MAP = {hall:'hall', decor:'decor', dinner:'dinner', hospitality:'hosp', photography:'photo', band:'band', audio:'sound', cars:'cars'};
const W = {ex:{}, t:0, type:'', custom:'', city:'', date:'', end:'', flex:false, guests:0, men:0, women:0, split:false, services:[], decorMode:'', other:'', path:'team', vision:'', blocks:{venue:null, dinner:null, photo:null, mood:null}, refs:[], manual:false, busy:false, grange:'', exact:false, brange:'', budget:0, more:false, gr:{men:'', women:'', guests:''}, gx:{men:false, women:false, guests:false}};
/* the home composer hands over what the customer wrote (Claude dev v2) */
try { const hv = sessionStorage.getItem('tklh:vision'); if (hv){ W.vision = hv; W.path = 'team'; sessionStorage.removeItem('tklh:vision'); } } catch (e) {}
const BTN = P.BTN;
const sec = $('#wizard');

/* ---------- visual panel ---------- */
const visual = (step, header) => `<div class="${header ? 'relative h-44 w-full overflow-hidden rounded-2xl border border-primary/15 bg-cream sm:h-56' : 'relative hidden h-full min-h-[560px] w-full overflow-hidden rounded-l-3xl border-r border-primary/10 bg-cream lg:block'}">
  <div class="pointer-events-none absolute inset-0 wz-toile" aria-hidden="true"></div>
  <div class="wz-scene absolute inset-0 flex items-center justify-center ${header ? 'pb-12' : 'pb-20'}">${A.SCENES[Math.min(step, 4)]}</div>

  <div class="wz-cap ${header ? 'absolute inset-x-4 bottom-3 sm:inset-x-6 sm:bottom-5' : 'absolute inset-x-6 bottom-6'}"><div class="mb-1 flex items-center gap-2 sm:mb-2"><span class="h-px w-6 bg-primary-deep/60 sm:w-8"></span><span class="text-[11px] font-bold uppercase tracking-[0.25em] text-primary-deep sm:text-xs">${String(step + 1).padStart(2, '0')}</span></div>
    <p class="font-arabic text-balance font-semibold leading-snug text-primary-deep ${header ? 'text-sm sm:text-base' : 'text-base sm:text-lg'}">${CAPTIONS[Math.min(step, 4)]}</p></div></div>`;

const EV = () => EVENTS.find(e => e.key === W.type);
const guestsTotal = () => W.split ? W.men + W.women : W.guests;
function required(){
  const d = [];
  if (W.t === 0){ if (!W.type) d.push('نوع المناسبة'); if (W.type === 'other' && !W.custom.trim()) d.push('اكتب نوع مناسبتك'); if (!W.date) d.push('التاريخ'); if (EV() && EV().dateMode === 'range' && !W.end) d.push('تاريخ النهاية'); if (!W.city) d.push('المدينة'); if (guestsTotal() <= 0) d.push('عدد الضيوف'); }
  else if (W.t === 1 && !W.services.length) d.push('خدمة واحدة على الأقل');
  else if (W.t === 1 && W.services.includes('other') && !W.other.trim()) d.push('اكتب الخدمة الأخرى');
  return d;
}
const fmtDMY = d => { if (!d) return ''; const [y, m, dd] = d.split('-'); return `${dd}/${m}/${y}`; };
const counter = (key, label) => `<div dir="ltr" class="flex items-center gap-2 rounded-xl border border-input bg-background p-1 transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
  <button type="button" class="${BTN} hover:bg-accent hover:text-accent-foreground h-9 w-9 shrink-0 rounded-lg text-primary hover:bg-primary/10 disabled:opacity-40" aria-label="decrement" data-cnt="${key}:-10" ${W[key] <= 0 ? 'disabled' : ''}>${lu('Minus') || '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4"><path d="M5 12h14"/></svg>'}</button>
  <input type="text" inputmode="numeric" pattern="[0-9]*" value="${W[key]}" placeholder="0" aria-label="${label}" data-num="${key}" class="flex w-full rounded-md px-3 py-2 ring-offset-background h-9 flex-1 border-0 bg-transparent text-center text-lg font-semibold tabular-nums text-primary shadow-none focus-visible:ring-0 focus-visible:ring-offset-0">
  <button type="button" class="${BTN} hover:bg-accent hover:text-accent-foreground h-9 w-9 shrink-0 rounded-lg text-primary hover:bg-primary/10 disabled:opacity-40" aria-label="increment" data-cnt="${key}:10" ${W[key] >= 5000 ? 'disabled' : ''}><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4"><path d="M5 12h14"/><path d="M12 5v14"/></svg></button></div>`;
const dateBtn = (key, label, min, disabled, ph) => `<button type="button" data-dpick="${key}" data-min="${min}" data-label="${label}" ${disabled ? 'disabled' : ''} aria-haspopup="dialog" class="${BTN} border border-input bg-background hover:bg-accent hover:text-accent-foreground px-4 py-2 relative h-12 w-full justify-start rounded-xl text-start font-normal tabular-nums ${W[key] ? '' : 'text-muted-foreground'} ${disabled ? 'pointer-events-none opacity-50' : ''}">
  ${lu('Calendar', 'me-2 h-4 w-4 opacity-70')}${label ? `<span class="me-2 font-arabic text-xs text-foreground/60">${label}</span>` : ''}<span dir="${W[key] ? 'ltr' : 'rtl'}" class="tabular-nums font-arabic">${W[key] ? fmtDMY(W[key]) : (ph || 'اختر اليوم')}</span></button>`;
const today = () => new Date().toISOString().slice(0, 10);

const gRow = (key, label) => { const pf = PF(), GMAX = pf.gmax, st = pf.step, v = W[key], pc = Math.min(v, GMAX) / GMAX * 100, g = grOf(v), q = n => n >= 1000 ? fmt(n) : n;
  return `<div class="wz-grow jx-g" data-g="${key}"><div class="jx-gtop"><span class="jx-gl">${label}</span>
      <div class="jx-gv" dir="ltr"><button type="button" data-cnt="${key}:-${st}" aria-label="أقل" ${v <= 0 ? 'disabled' : ''}>−</button><input type="text" inputmode="numeric" pattern="[0-9]*" data-num="${key}" value="${v || ''}" placeholder="0" aria-label="عدد ${label}"><button type="button" data-cnt="${key}:${st}" aria-label="أكثر" ${v >= pf.cap ? 'disabled' : ''}>+</button></div></div>
    <input type="range" class="jx-range" data-rng="${key}" min="0" max="${GMAX}" step="${st}" value="${Math.min(v, GMAX)}" aria-label="حرّك لتحديد عدد ${label}" style="--p:${pc.toFixed(1)}%">
    <div class="jx-scale" aria-hidden="true"><span>0</span><span>${q(GMAX / 4)}</span><span>${q(GMAX / 2)}</span><span>${q(GMAX * 3 / 4)}</span><span>${pf.cap > GMAX ? '+' : ''}${q(GMAX)}</span></div>
    <div class="wz-chips jx-quick" role="group" aria-label="خيارات سريعة">${pf.gr.map(([k, l]) => `<button type="button" data-gr="${key}:${k}" aria-pressed="${g === k}" class="wz-chip">${l}</button>`).join('')}</div></div>`; };
/* drag the bar or type: update the row, chips, halls and the card without re-rendering */
function syncG(key){ const row = $(`[data-g="${key}"]`, sec); if (!row) return; const GMAX = PF().gmax, v = W[key], g = grOf(v);
  const inp = $('[data-num]', row); if (inp && document.activeElement !== inp) inp.value = v || '';
  const r = $('[data-rng]', row); if (r){ if (document.activeElement !== r) r.value = Math.min(v, GMAX); r.style.setProperty('--p', (Math.min(v, GMAX) / GMAX * 100).toFixed(1) + '%'); }
  $$('[data-gr]', row).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.gr.split(':')[1] === g)));
  const [mi, pl] = $$('[data-cnt]', row); if (mi) mi.disabled = v <= 0; if (pl) pl.disabled = v >= PF().cap;
  const h = $('[data-gt]', sec); if (h) h.textContent = guestsTotal() ? `المجموع ${fmt(guestsTotal())} ${PF().unit || 'ضيف'}` : 'حرّك الشريط أو اختر بسرعة';
  refreshFoot(); liveHalls(); refreshTicket(); }
/* v12: guests as a live wedding hall: back wall with arches and a chandelier, the sadr/kosha,
   a marble floor and tklh chairs facing each other across the aisle (each chair ≈ 35 guests) */
const MAJ_R = 6, majLast = {};
const HALL_SVG = (kind) => {
  let floor = '';
  for (let i = -6; i <= 6; i++){ const k = i / 5; floor += `<line x1="${(170 + k * 150).toFixed(1)}" y1="62" x2="${(170 + k * 210).toFixed(1)}" y2="260"/>`; }
  for (let j = 1; j <= 7; j++){ const y = 62 + 198 * Math.pow(j / 7, 1.7); floor += `<line x1="0" y1="${y.toFixed(1)}" x2="340" y2="${y.toFixed(1)}"/>`; }
  const arch = (x, w) => `<path d="M${x} 60V30a${w / 2} ${w / 2.4} 0 0 1 ${w} 0V60" class="hw-a"/><path d="M${x + 5} 60V31a${w / 2 - 5} ${w / 2.4 - 4} 0 0 1 ${w - 10} 0V60" class="hw-b"/>`;
  const flowers = kind === 'kosha' ? (() => { let f = ''; const C = ['#E9B8C1', '#D98C9C', '#F3D7DC', '#8A3A47', '#F6E3D6']; let r = 7;
      for (let i = 0; i < 26; i++){ const t = i / 25, ang = Math.PI * (1 - t), x = 170 + Math.cos(ang) * 46, y = 58 - Math.sin(ang) * 30; r = (r * 9301 + 49297) % 233280; f += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${3 + (r % 3)}" fill="${C[i % 5]}"/>`; }
      return f; })() : '';
  const sofa = kind === 'kosha'
    ? `<rect x="146" y="44" width="48" height="12" rx="5" class="hw-s"/><rect x="142" y="50" width="56" height="9" rx="3" class="hw-s"/>`
    : `<rect x="112" y="46" width="116" height="10" rx="4" class="hw-s"/><rect x="108" y="52" width="124" height="8" rx="3" class="hw-s"/>`;
  return `<svg class="hall-bg" viewBox="0 0 340 260" preserveAspectRatio="none" aria-hidden="true">
    <rect width="340" height="62" class="hw-w"/>${arch(18, 58)}${arch(96, 40)}${arch(204, 40)}${arch(264, 58)}
    <polygon points="0,62 340,62 340,260 0,260" class="hw-f"/><g class="hw-g">${floor}</g>
    <polygon points="149,62 191,62 199.4,260 140.6,260" class="hw-c"/>
    ${flowers}${sofa}
    <g class="hw-ch"><line x1="170" y1="0" x2="170" y2="10"/><path d="M150 14q20 12 40 0M156 18q14 8 28 0"/><circle cx="150" cy="14" r="1.6"/><circle cx="190" cy="14" r="1.6"/><circle cx="170" cy="22" r="2"/><circle cx="160" cy="20" r="1.3"/><circle cx="180" cy="20" r="1.3"/></g>
    <g class="hw-sc"><circle cx="8" cy="40" r="2.4"/><circle cx="332" cy="40" r="2.4"/></g></svg>`;
};
/* realistic seating (v13): the women's hall gets rows facing the kosha, the men's hall a majlis going around the walls,
   conferences and graduations theatre rows. Seats sit on the floor's vanishing lines so the plan reads like the hall. */
/* a wide hall seen from the entrance: the floor spans ±150 at the back wall and ±210 at the front */
const PW = y => 150 + 60 * (y - 62) / 198, PX = (u, y) => 170 + u * PW(y), PS = y => PW(y) / 210;
function seating(mode, n){
  const out = {cells:[], unit:1, used:0, cap:0, label:''};
  if (mode === 'tables'){
    const T = Math.ceil(n / 10), big = T > 30, rows = big ? [96, 116, 138, 162, 188, 216, 246] : [100, 128, 158, 190, 226], cols = big ? [.3, .48, .66, .84] : [.34, .57, .8];
    rows.forEach(y => cols.forEach(u => [1, -1].forEach(sd => out.cells.push({u:u * sd, y}))));
    out.cap = out.cells.length; out.unit = Math.max(1, Math.ceil(T / out.cap)); out.used = Math.min(out.cap, Math.ceil(T / out.unit)); out.label = T ? `${fmt(T)} طاولة` : '';
  } else if (mode === 'majlis'){
    /* a men's majlis goes around the hall: sofas along both walls, the back wall by the sadr and the front wall by the door,
       the middle of the hall stays open. More guests add a second ring inside the first. */
    [[.95, 82, 254, .3], [.83, 96, 240, .3], [.71, 110, 226, .32]].forEach(([w, top, bot, gap], ring) => {
      for (let y = top; y <= bot; y += 6) [1, -1].forEach(sd => out.cells.push({u:w * sd, y, ring, o:1}));
      for (let u = gap; u <= w - .07; u += .068) [1, -1].forEach(sd => { out.cells.push({u:u * sd, y:top - 4, ring, o:0}); out.cells.push({u:u * sd, y:bot + 4, ring, o:2}); });
    });
    out.cap = out.cells.length; out.unit = Math.max(1, Math.ceil(n / out.cap)); out.used = Math.min(out.cap, Math.ceil(n / out.unit)); out.label = n ? `${fmt(n)} مقعد` : '';
  } else {
    const ys = []; for (let y = 90; y <= 252; y += 10.5) ys.push(y); const us = [.22, .32, .42, .52, .62, .72, .82, .92];
    ys.forEach(y => us.forEach(u => [1, -1].forEach(sd => out.cells.push({u:u * sd, y}))));
    out.cap = out.cells.length; out.unit = Math.max(1, Math.ceil(n / out.cap)); out.used = Math.min(out.cap, Math.ceil(n / out.unit)); out.label = n ? `${fmt(n)} مقعد` : '';
  }
  /* fill from the kosha/sadr/stage outwards: back rows first, inner columns first for tables, outer rows first for majlis */
  out.cells.sort(mode === 'majlis' ? (a, b) => a.ring - b.ring || a.o - b.o || (a.o === 1 ? a.y - b.y : Math.abs(a.u) - Math.abs(b.u)) : (a, b) => a.y - b.y || Math.abs(a.u) - Math.abs(b.u));
  return out;
}
function seatSVG(mode, n, key){
  const S = seating(mode, n), prev = majLast[key] || 0; majLast[key] = S.used; let g = '';
  S.cells.forEach((c, i) => { const on = i < S.used, nw = on && i >= prev ? ' nw' : '', d = `style="animation-delay:${Math.min(900, (i - prev) * 18)}ms"`, x = PX(c.u, c.y), s = PS(c.y);
    if (mode === 'tables'){ const rx = 10.5 * s, ry = 4.6 * s;
      if (!on){ g += `<ellipse class="ht e" cx="${x.toFixed(1)}" cy="${c.y}" rx="${rx.toFixed(2)}" ry="${ry.toFixed(2)}"/>`; return; }
      let ch = ''; for (let k = 0; k < 10; k++){ const a = k / 10 * Math.PI * 2; ch += `<circle class="hc" cx="${(x + Math.cos(a) * (rx + 2.8 * s)).toFixed(1)}" cy="${(c.y + Math.sin(a) * (ry + 2.2 * s)).toFixed(1)}" r="${(1.7 * s).toFixed(2)}"/>`; }
      g += `<g class="tb${nw}" ${d}>${ch}<ellipse class="ht" cx="${x.toFixed(1)}" cy="${c.y}" rx="${rx.toFixed(2)}" ry="${ry.toFixed(2)}"/></g>`; }
    else { const w = (mode === 'majlis' ? 7.6 : 6.4) * s, h = (mode === 'majlis' ? 4.2 : 3.6) * s;
      g += `<rect class="hs${on ? '' : ' e'}${nw}" ${on ? d : ''} x="${(x - w / 2).toFixed(1)}" y="${(c.y - h).toFixed(1)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" rx="${(h * .35).toFixed(2)}"/>`; } });
  return {g, S};
}
function hallScene(key, label, n, kind, tagT, mode){
  const md = mode || (kind === 'sadr' ? 'majlis' : 'theatre');
  const {g, S} = seatSVG(md, n, key);
  const unitTxt = md === 'tables' ? `كل طاولة ${S.unit > 1 ? '≈ ' + fmt(S.unit * 10) : '10'} ضيوف` : S.unit > 1 ? `كل مقعد ≈ ${fmt(S.unit)} ${PF().unit || 'ضيوف'}` : `كل مقعد ${PF().unit || 'ضيف'}`;
  const kindTxt = md === 'tables' ? 'طاولات دائرية' : md === 'majlis' ? 'مجالس دايرة على جدران القاعة' : kind === 'kosha' ? 'صفوف كراسي مقابل الكوشة' : 'صفوف مقاعد مقابل المنصة';
  const tag = tagT || (kind === 'kosha' ? 'الكوشة' : kind === 'sadr' ? 'الصدر' : 'المنصة');
  const svg = HALL_SVG(kind).replace('</svg>', `<g class="seats">${g}</g></svg>`);
  return `<div class="hall"><header><span>${label}</span><b class="ltr" data-hn="${key}">${n ? fmt(n) : '—'}</b></header><div class="stage" role="img" aria-label="${label}: ${n} ضيف، ${kindTxt}، ${S.label}">${svg}<span class="hall-tag">${tag}</span></div><p class="hall-cap"><b>${S.label || '—'}</b> · ${kindTxt} · ${unitTxt}</p></div>`;
}
function majlis(K, where){
  const p = where || 'in';
  const body = K ? hallScene(p + 'men', 'قاعة الرجال', W.men, 'sadr') + hallScene(p + 'women', 'قاعة النساء', W.women, 'kosha') : hallScene(p + 'guests', PF().glabel || 'الضيوف', W.guests, PF().hall || 'stage', PF().htag, PF().seat);
  return `<div class="maj ${p === 'side' ? 'side' : 'm-only'}" data-maj="${p}">${body}</div><p class="maj-note ${p === 'side' ? '' : 'm-only'}">توزيع تقريبي لعدد ضيوفك، والتوزيع النهائي يتفق عليه منسقنا مع قاعتك.</p>`;
}
function hallPanel(){
  const K = isSplit(), n = guestsTotal();
  return `<div class="relative hidden h-full min-h-[560px] w-full overflow-hidden border-r border-primary/10 lg:block hall-panel"><div class="hp-in">
    <span class="hp-k">قاعتك لايف</span><h4>${n ? `<b class="ltr" data-hn="total">${fmt(n)}</b> ضيف` : 'اختر العدد وشوف قاعتك'}</h4>
    ${majlis(K, 'side')}</div></div>`;
}
/* refresh only the halls while typing an exact number */
function liveHalls(){ $$('[data-maj]', sec).forEach(m => { const p = m.dataset.maj, K = isSplit(); const tmp = document.createElement('div'); tmp.innerHTML = majlis(K, p); m.replaceWith(tmp.firstElementChild); });
  const tn = $('[data-hn="total"]', sec); if (tn) tn.textContent = fmt(guestsTotal()); }
function exBox(){ const pf = PF(); if (!pf.ex) return '';
  return `<div class="space-y-3 wz-box jx-ex"><div class="flex items-baseline justify-between gap-2"><label class="text-sm font-medium leading-none font-arabic text-foreground">${pf.exT}</label><span class="wz-hint">اختياري</span></div>
    ${pf.ex.map(([f, l, opts, multi]) => `<div class="jx-exg"><span class="jx-exl">${l}${multi ? ' <small>(تقدر تختار أكثر من وحدة)</small>' : ''}</span><div class="wz-chips">${opts.map(o => { const on = multi ? (W.ex[f] || []).includes(o) : W.ex[f] === o; return `<button type="button" data-ex="${f}" data-exv="${o}" aria-pressed="${on}" class="wz-chip">${o}</button>`; }).join('')}</div></div>`).join('')}
    ${pf.exNote ? `<p class="wz-note">${pf.exNote}</p>` : ''}</div>`; }
function step1(){
  const e = EV(), K = isSplit();
  return `<div class="wz-step">${stepHead(0, 'تفاصيل مناسبتك', W.pk ? 'باقتك جاهزة. نحتاج بس التاريخ والمدينة وعدد الضيوف.' : 'نبدأ بالأساس: وش المناسبة، ومتى، ووين، وكم ضيف.')}${W.pk ? `<div class="jx-pk"><span>${lu('Gift', 'h-5 w-5', 1.6)}</span><div><strong>باقة «${esc(W.pk.n || 'تكله')}»</strong><small>بعد هالخطوة نطلّع لك الباقة بخدماتها وأسعارها، وتقدر تعدّل أي شي فيها.</small></div><button type="button" data-pkclear>ابدأ من الصفر</button></div>` : ''}
    <div class="mt-6"><label class="text-sm font-medium leading-none font-arabic text-foreground">نوع المناسبة</label>
      <div class="jx-tiles">${EVENTS.map(g => { const on = W.type === g.key;
        return `<button type="button" data-ev="${g.key}" aria-pressed="${on}" class="jx-tile${on && window.__evJust === g.key ? ' just' : ''}"><span class="jx-ic">${lu(g.icon, '', 1.5)}</span><span class="jx-tl">${g.ar}</span></button>`; }).join('')}</div>
      ${W.type === 'other' ? `<input data-f="custom" value="${esc(W.custom)}" placeholder="اكتب وش مناسبتك، مثلًا: حفل تقاعد الوالد" aria-label="نوع المناسبة" class="flex w-full border border-input bg-background px-3 py-2 text-base md:text-sm mt-3 h-12 rounded-xl font-arabic"><div class="jx-sug"><span>أو اختر:</span>${CUSTOM_SUG.map(x => `<button type="button" data-cust="${x}" aria-pressed="${W.custom.trim() === x}" class="wz-chip">${x}</button>`).join('')}</div>` : ''}</div>
    ${e ? `<div class="mt-7 space-y-6 wz-rest"><div class="space-y-2"><label class="text-sm font-medium leading-none font-arabic text-foreground">${dCopy(e)[0]}</label>
        <div class="${cn('grid gap-2', e.dateMode === 'range' ? 'sm:grid-cols-2' : '')}">${dateBtn('date', e.dateMode === 'range' ? 'من' : '', today(), false, dCopy(e)[1])}${e.dateMode === 'range' ? dateBtn('end', 'إلى', W.date || today(), !W.date) : ''}</div>
        ${K ? `<div class="tk-flex-w"><button type="button" role="switch" id="flex-date" aria-checked="${W.flex}" data-flex class="tk-flex${W.flex ? ' on' : ''}">
          <span class="tk-flex-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M12 12.6l.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3Z"/></svg></span>
          <span class="tk-flex-tx"><b>محتار في التاريخ؟</b><span>لا تشيل هم، نختار لك الأقرب أو الأوفر حول تاريخك ${e.key === 'wedding' ? 'لليلتك' : 'لمناسبتك'}.</span></span>
          <span class="tk-sw" aria-hidden="true"><i></i></span></button>
          ${W.flex ? `<p class="tk-flex-note"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4L19 7"/></svg>تمام! بنعرض لك خيارات قبل وبعد تاريخك بأسعارها، وتختار اللي يريحك.</p>` : ''}</div>` : ''}</div>
      <div class="space-y-2"><label class="text-sm font-medium leading-none font-arabic text-foreground">المدينة</label>
        <div class="relative"><select data-f="city" class="flex w-full items-center justify-between border border-input bg-background px-3 py-2 text-sm ring-offset-background h-12 rounded-xl font-arabic appearance-none ${W.city ? '' : 'text-muted-foreground'}"><option value="" ${W.city ? '' : 'selected'} disabled>اختر مدينتك</option>${CITIES.map(([ar, en]) => `<option value="${en}" ${en === 'Riyadh' ? '' : 'disabled'} ${W.city === en ? 'selected' : ''}>${ar}${en === 'Riyadh' ? '' : ' · قريبًا'}</option>`).join('')}</select>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50"><path d="m6 9 6 6 6-6"/></svg></div></div>
      <div class="space-y-3 wz-box"><div class="flex items-baseline justify-between gap-2"><label class="text-sm font-medium leading-none font-arabic text-foreground">${PF().split ? 'عدد الضيوف' : 'عدد ' + (PF().glabel || 'الضيوف')}</label><span class="wz-hint" data-gt>${guestsTotal() ? `المجموع ${fmt(guestsTotal())} ضيف` : 'حرّك الشريط أو اختر بسرعة'}</span></div>
        ${K ? gRow('men', 'الرجال') + gRow('women', 'النساء') : gRow('guests', PF().glabel || 'الضيوف')}${PF().gnote ? `<p class="wz-note">${PF().gnote}</p>` : ''}${majlis(K)}</div>
      ${exBox()}
      <div class="space-y-3 wz-box"><div class="flex items-baseline justify-between gap-2"><label class="text-sm font-medium leading-none font-arabic text-foreground">ميزانيتك المتوقعة</label><span class="wz-hint">اختياري</span></div>
        ${W.brange === 'exact' ? `<div class="wz-money"><input type="text" inputmode="numeric" data-budget value="${W.budget ? fmt(W.budget) : ''}" placeholder="${PF().bph || 'مثلًا 75,000'}" aria-label="ميزانيتك بالريال"><span>ر.س</span></div><button type="button" data-brange="" class="wz-link">رجوع للخيارات</button>`
          : `<div class="wz-chips">${PF().br.map(([k, l]) => `<button type="button" data-brange="${k}" aria-pressed="${W.brange === k}" class="wz-chip">${l}</button>`).join('')}<button type="button" data-brange="exact" class="wz-chip ghost">رقم محدد</button></div>`}
        <p class="wz-note">نرتّب لك باقة على قدها، ونقولك بوضوح إذا شي ما يدخل فيها.</p></div></div>` : ''}</div>`;
}
/* decor picked: one light question on how they want it, answered right here (no extra screen) */
const DECOR_KEYS = ['decor','simple_decor','newborn_decor','grad_decor'];
const DMODES = [['pick','اختاره من تصاميمنا وصمّمه 3D','هذا شكل التصوّر: تغيّر لون الورد وكميته والإضاءة، وتشوفه من كل زاوية في صفحة باقتك','الأسهل'],
  ['coord','منسقنا يصممه معك','اترك رقمك ويتصل عليك منسق تِكله، يسمع تصورك ويبنيه معك',''],
  ['ref','عندي تصوّر جاهز','ارفع صور أو روابط من اللي عجبك تحت، ونبني تنسيقك عليها','']];
const dcallUrl = (name, phone) => { const c = P.callCtx() || {}; return 'https://wa.me/966564343704?text=' + encodeURIComponent(['السلام عليكم، أبي منسق تكله يصمم معي التنسيق.', name ? `الاسم: ${name}` : '', `رقمي: ${phone}`, c.type ? `المناسبة: ${c.type}${c.date ? ' · ' + c.date : ''}` : '', c.guests ? `الضيوف: ${c.guests}` : '', c.svcs && c.svcs.length ? `الخدمات: ${c.svcs.join('، ')}` : ''].filter(Boolean).join('\n')); };
function decorAsk(){ if (!W.services.some(k => DECOR_KEYS.includes(k))) return '';
  const cur = W.decorMode || 'pick';
  const media = k => k === 'pick' ? `<span class="jx-dm jx-dm3d"><img src="a/d3-preview.jpg" alt="نموذج من التصوّر 3D لكوشة بورد وردي" loading="lazy"><i>${lu('Sparkles', '', 1.6)}3D</i></span>`
    : k === 'coord' ? `<span class="jx-dm jx-dmco"><span class="jx-dmav">${lu('Users', '', 1.5)}</span><span class="jx-dmb"><b>منسق تِكله</b><small>مكالمة مجانية · خلال 24 ساعة</small></span></span>`
    : `<span class="jx-dm jx-dmref"><img src="a/decor/d1-1.jpg" alt="" loading="lazy"><img src="a/decor/d2-2.jpg" alt="" loading="lazy"><img src="a/decor/d3-1.jpg" alt="" loading="lazy"><i>${lu('ImagePlus', '', 1.6)}</i></span>`;
  const coordForm = W.coordSent ? `<div class="jx-dok" role="status">${lu('Check', '', 2.2)}<span><b>تم، وصلنا طلبك</b>منسقنا بيتواصل معك على ${W.coordSent}. لو ما انفتح الواتساب <a href="${W.coordUrl}" target="_blank" rel="noreferrer">اضغط هنا</a>.</span></div>`
    : `<div class="jx-dform"><input data-dname maxlength="60" autocomplete="name" placeholder="اسمك (اختياري)" aria-label="اسمك" value="${esc(W.coordName || '')}"><input data-dphone inputmode="tel" dir="ltr" maxlength="10" autocomplete="tel-national" placeholder="05XXXXXXXX" aria-label="رقم الجوال" value="${esc(W.coordPhone || '')}"><button type="button" data-dcall>أكّد واتصلوا فيني</button>${W.coordErr ? `<p role="alert">${W.coordErr}</p>` : ''}</div>`;
  return `<div class="jx-dask" role="radiogroup" aria-label="كيف تبي تنسيقك؟"><div class="jx-dask-h"><b>كيف تبي تنسيقك؟</b><small>تقدر تغيّر رأيك بعدين</small></div><div class="jx-dask-o">${DMODES.map(([k, t, d, tag]) => { const on = cur === k;
    return `<div class="jx-dopt${on ? ' on' : ''}"><button type="button" role="radio" aria-checked="${on}" data-dmode="${k}" class="jx-dhit">${media(k)}<span class="jx-dtx"><b>${t}${tag ? `<em>${tag}</em>` : ''}</b><small>${d}</small></span><i class="jx-drad" aria-hidden="true"></i></button>${on && k === 'coord' ? coordForm : ''}${on && k === 'pick' ? (S.decorMode === 'studio' && S.decorStyle ? `<div class="jx-dsaved">${lu('Check', '', 2.2)}<span><b>تنسيقك محفوظ</b>${esc((P.decorLook && P.decorLook() || {}).n || '')}</span><button type="button" data-decor="studio">عدّله</button></div>` : `<div class="jx-dsaved try"><button type="button" data-decor="studio">${lu('Sparkles', '', 1.8)}جرّبه الحين</button></div>`) : ''}</div>`; }).join('')}</div></div>`; }
function step2(){
  const list = SVC_BY_EVENT[W.type] || [];
  return `<div class="wz-step">${stepHead(1, 'وش تحتاج لمناسبتك؟', 'اختر الخدمات اللي تبيها، وحنا نكمل الباقي.')}
    <div class="jx-tiles">${list.map(([k, ar, icon]) => { const on = W.services.includes(k);
      return `<button type="button" data-svc="${k}" aria-pressed="${on}" class="jx-tile svc"><span class="jx-ic">${lu(icon, '', 1.5)}</span><span class="jx-tl">${ar}${k === 'audio' ? '<small>المعدات فقط</small>' : ''}</span>${(PF().key || []).includes(k) ? '<em class="jx-key">الأهم</em>' : ''}<i class="jx-ck" aria-hidden="true">${lu('Check', '', 2.6)}</i></button>`; }).join('')}${(() => { const on = W.services.includes('other');
      return `<button type="button" data-svc="other" aria-pressed="${on}" class="jx-tile svc jx-other"><span class="jx-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h8"/><path d="M15.8 4.2a2 2 0 0 1 2.9 2.9L7.5 18.3 4 19.2l.9-3.5Z"/></svg></span><span class="jx-tl">خدمة أخرى<small>اكتب تصوّرك</small></span><i class="jx-ck" aria-hidden="true">${lu('Check', '', 2.6)}</i></button>`; })()}</div>
    ${W.services.includes('other') ? `<div class="jx-otherbox"><label for="svc-other">وش الخدمة اللي في بالك؟</label><textarea id="svc-other" data-f="other" rows="3" placeholder="اكتبها بكلامك وتصوّرك لها، مثلًا: ركن حلويات بطابع نجدي، أو تصوير درون للزفة…" class="flex w-full border border-input bg-background px-3 py-2 text-base md:text-sm rounded-xl font-arabic">${esc(W.other)}</textarea><p>منسق تكله يقرأ طلبك، ويسعّره لك ويضيفه لباقتك بعد موافقتك.</p></div>` : ''}
    ${(() => { const ns = list.filter(([k]) => W.services.includes(k) && SVC_NOTE[k]); return ns.length ? `<ul class="jx-snotes">${ns.map(([k, ar, ic]) => `<li class="${k === 'audio' ? 'warn' : ''}">${lu(ic, '', 1.5)}<div><b>${ar}</b><span>${SVC_NOTE[k]}</span></div></li>`).join('')}</ul>` : ''; })()}
    <p class="jx-count"><span>اخترت <b>${W.services.length}</b> من ${list.length + 1} خدمات</span><span class="jx-thread" aria-hidden="true"><i style="width:${list.length ? W.services.length / (list.length + 1) * 100 : 0}%"></i></span></p></div>`;
}
const VZ_BY = {
  wedding:['كوشة بيضاء بورد جوري', 'بوفيه مندي ومشويات', 'مصوّرة من التجهيز للزفة', 'زفة بممر مضيء', 'ركن قهوة سعودية وتمر', 'توزيعات باسم العرسان'],
  malka:['ركن ورد أبيض واسمكم', 'قهوة وتمر وحلا', 'عشاء خفيف بوفيه', 'مصوّرة لحظة التوقيع', 'توزيعات بسيطة للضيوف'],
  conference:['مسرح بشاشة LED', 'بوث استقبال بهويتنا', 'ركن قهوة طول اليوم', 'تصوير فوتو وفيديو للجلسات', 'فاليه عند المدخل'],
  birthday:['ثيم وردي وذهبي', 'قوس بالونات بالمدخل', 'كيكة طابقين', 'منشط ألعاب للأطفال', 'ركن تصوير'],
  newborn:['ديكور أبيض وأزرق فاتح', 'ركن حلا وقهوة', 'توزيعات باسم المولود', 'بالونات بالمدخل'],
  graduation:['خلفية باسم الخريج وسنته', 'كيكة على شكل قبعة تخرج', 'عشاء بوفيه', 'ركن تصوير'],
  other:['جلسات أرضية', 'إضاءة خافتة', 'عشاء ذبايح', 'فيديو قصير للمناسبة', 'ركن قهوة سعودية']};
const VZ_PH = {
  wedding:'مثال: زواج حريم، الكوشة بيضاء بورد جوري وفل، والطاولات مفارش بيج مع شموع. العشاء بوفيه: مندي لحم ومشويات وسلطات وحلا. أبي مصوّرة تصوّر التجهيز من البيت لين الزفة، والزفة بإضاءة خافتة وممر مضيء.',
  malka:'مثال: ملكة بالبيت لـ ٦٠ شخص من الأهل. ركن بسيط بورد أبيض وخلفية فيها اسمنا، ضيافة قهوة وتمر وحلا، وعشاء خفيف بوفيه. ومصوّرة ساعتين توثق لحظة التوقيع.',
  conference:'مثال: مؤتمر يومين لـ ٤٠٠ شخص. مسرح بشاشة LED كبيرة، بوث استقبال بهويتنا، ركن قهوة سعودية طول اليوم، وتصوير فوتو وفيديو للجلسات مع فيديو ملخص دقيقة.',
  birthday:'مثال: عيد ميلاد بنتي ٧ سنين بالحديقة، ثيم وردي وذهبي، قوس بالونات عند المدخل، كيكة طابقين، ومنشط ألعاب ساعتين للأطفال.',
  newborn:'مثال: استقبال مولود بالبيت لـ ٤٠ ضيفة، ديكور أبيض وأزرق فاتح، ركن حلا وقهوة، وتوزيعات صغيرة فيها اسم المولود.',
  graduation:'مثال: حفل تخرج لـ ٣٠ شخص بالاستراحة، خلفية تصوير فيها اسم الخريجة وسنة التخرج، عشاء بوفيه، وكيكة على شكل قبعة تخرج.',
  other:'مثال: حفل تقاعد الوالد بالاستراحة لـ ٨٠ شخص، جلسات أرضية وإضاءة خافتة، عشاء ذبايح، وفيديو قصير فيه صور من مسيرته.'};
const VZ = () => VZ_BY[W.type] || VZ_BY.wedding;
function step3(){
  const ph = VZ_PH[W.type] || VZ_PH.wedding;
  const card = (p, icon, title, sub, soon) => `<button type="button" data-path="${p}" aria-pressed="${W.path === p}" class="${cn('rounded-2xl border p-4 text-start transition-all duration-500', W.path === p ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40')}">
    <span class="grid h-10 w-10 place-items-center rounded-full border border-primary/30 text-primary">${lu(icon, 'h-5 w-5', 1.6)}</span>
    ${soon ? `<span class="mt-3 flex items-center gap-2"><span class="font-arabic text-base font-semibold text-foreground">${title}</span><span class="rounded-full border border-[hsl(var(--gold))]/50 px-2 py-0.5 font-arabic text-[10px] font-semibold text-[hsl(var(--gold))]">قريبًا</span></span>` : `<span class="mt-3 block font-arabic text-base font-semibold text-foreground">${title}</span>`}
    <span class="mt-1 block font-arabic text-[13px] text-foreground/65">${sub}</span></button>`;
  const files = W.refs.filter(r => r.kind === 'file').length, links = W.refs.filter(r => r.kind === 'link').length;
  return `<div class="wz-step">${stepHead(2, 'اكتب رؤيتك', 'بكلامك العادي، مثل ما تحكيها لأحد قريب منك. محرك تكله يقرأها ويرتّب لك باقة تشبهها.')}
    <div class="mt-6 grid gap-3 sm:grid-cols-2">${card('team', 'Users', 'فريق تكله يختار لي الأنسب', 'اكتب لنا رؤيتك، وحنا نجهزها لك.')}${card('self', 'Hand', 'أبني اختياراتي بنفسي', 'تختار مزودينك بنفسك، ونشتغل معك خطوة بخطوة.', true)}</div>
    ${decorAsk()}
    ${W.path === 'team' ? `<div class="mt-7 space-y-7"><div class="vz-card">
        <div class="vz-head"><span class="vz-k">رسالتك لنا</span><h4>احكِ لنا ليلتك</h4><p>اكتبها مثل ما تحكيها لأحد قريب منك: الأجواء، الألوان، الضيوف، وأي تفصيل يهمك.</p></div>
        <textarea data-f="vision" rows="6" placeholder="${ph}" class="vz-ta" aria-label="احكِ لنا ليلتك">${esc(W.vision)}</textarea>
        <div class="vz-chips" role="group" aria-label="أفكار تساعدك تبدأ"><small>أفكار تساعدك تبدأ:</small>${VZ().map(t => `<button type="button" data-vz="${esc(t)}" ${W.vision.includes(t) ? 'aria-pressed="true"' : ''}>${W.vision.includes(t) ? lu('Check', 'h-3.5 w-3.5', 2) : '+'} ${t}</button>`).join('')}</div>
        <div class="vz-foot"><span class="vz-seal" aria-hidden="true"></span><p><b>محرك تكله يقرأ كلامك</b>ويرتّب لك باقة تشبهه. كل ما وضّحت أكثر، طلعت أقرب لك.</p></div></div>
      <div class="wz-more"><button type="button" role="switch" aria-checked="${W.more}" data-more class="wz-switch"><span></span></button><div><strong>أبي أوضّح أكثر</strong><small>صور وروابط من اللي عجبك، وخيارات جاهزة للمكان والعشاء والتصوير والأجواء</small></div></div>
      ${W.more ? `<div class="space-y-7 wz-more-body">      <div class="space-y-4"><div class="space-y-1"><label class="font-arabic text-base font-semibold text-foreground">ورّنا الشكل الذي تبيه</label><p class="font-arabic text-[13px] text-foreground/65">أضف صور أو فيديو، أو رابط من إنستقرام أو بنترست أو تيك توك، ووضّح وش تبي منه: تنسيق، ديكور، إضاءة، كيك، تصوير…</p></div>
        <div class="flex flex-wrap items-center gap-2"><input type="file" accept="image/*,video/*" multiple hidden data-file>
          <button type="button" data-pick-file class="${BTN} border bg-background hover:bg-accent hover:text-accent-foreground h-10 px-4 py-2 min-h-[44px] rounded-full border-primary/30 font-arabic text-[13px]" ${files >= 5 ? 'disabled' : ''}>${lu('ImagePlus', 'me-2 h-4 w-4')}أضف صورة أو فيديو</button></div>
        <div class="flex flex-wrap items-center gap-2"><div class="relative min-w-0 flex-1">${lu('Link2', 'pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/40 right-3')}<input data-link dir="ltr" placeholder="https://instagram.com/p/..." class="flex h-10 w-full border border-input px-3 py-2 text-base md:text-sm min-h-[44px] rounded-full bg-card font-arabic text-[13px] pr-9"></div>
          <button type="button" data-add-link class="${BTN} bg-primary text-primary-foreground hover:bg-primary/90 h-10 py-2 min-h-[44px] rounded-full px-5 font-arabic text-[13px]" ${links >= 2 ? 'disabled' : ''}>إضافة الرابط</button></div>
        ${W.refs.length ? `<ul class="space-y-3">${W.refs.map(a => `<li class="rounded-2xl border border-border bg-card p-3"><div class="flex items-start gap-2"><span class="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border border-primary/30 text-primary">${lu(a.kind === 'link' ? 'Link2' : /\.(mp4|mov|webm|m4v)$/i.test(a.name) ? 'Film' : 'Image', 'h-4 w-4')}</span><span class="min-w-0 flex-1 truncate font-arabic text-[13px] text-foreground/80">${esc(a.name)}</span><button type="button" data-rm="${a.id}" aria-label="حذف" class="grid h-8 w-8 shrink-0 place-items-center rounded-full text-foreground/50 transition-colors hover:text-foreground">${lu('X', 'h-4 w-4')}</button></div>
          <div class="mt-2 flex flex-wrap gap-1.5">${TAGS.map(([v, ar]) => `<button type="button" data-tag="${a.id}:${v}" class="${cn('rounded-full border px-3 py-1.5 font-arabic text-[12px] transition-all duration-300', a.tag === v ? 'border-primary bg-primary text-primary-foreground' : 'border-primary/25 text-foreground/70 hover:border-primary/60')}">${ar}</button>`).join('')}</div></li>`).join('')}</ul>` : ''}</div>
      <div class="space-y-5"><h4 class="font-arabic text-base font-semibold text-foreground">خيارات ممكن تساعدك</h4>${BLOCKS.map(([g, lab, opts]) => `<div class="space-y-2"><span class="font-arabic text-xs font-medium text-foreground/60">${lab}</span><div class="flex flex-wrap gap-2">${opts.map(([v, ar]) => `<button type="button" data-blk="${g}:${v}" class="${cn('min-h-[44px] rounded-full border px-4 py-2 font-arabic text-[13px] transition-all duration-500', W.blocks[g] === v ? 'border-primary bg-primary text-primary-foreground' : 'border-primary/30 text-foreground/80 hover:border-primary/60')}">${ar}</button>`).join('')}</div></div>`).join('')}</div></div>` : ''}</div>` : ''}</div>`;
}

/* ---------- step 4: «باقتك» built from the engine result ---------- */
function engineStrip(){
  const E = S.eng; if (!E || !E.active) return '';
  return `<section class="engine-strip pkg-scope" dir="rtl"><header><h3>وش فهمنا منك</h3><small>${E.src === 'ai' ? 'محرك تكله الذكي' : 'قراءة سريعة لكلامك'}</small></header>
    <p>${esc(E.summary || T.localSummary(E))}</p><div class="engine-signals">${T.signalsOf(E).map((s, i) => `<button type="button" class="${BTN} hover:bg-accent ${(s.type || '').startsWith('avoid') ? 'negative' : ''}" data-sig="${i}" aria-label="إزالة ${esc(s.label)}">${s.sw ? `<span class="engine-dot decor-color-${s.v || ''}"></span>` : ''} ${s.type === 'image' && E.img && E.img.url ? `<img src="${E.img.url}" alt="صورتك">` : ''}${esc(s.label)}${lu('X')}</button>`).join('')}</div>
    <footer><small>كل إشارة تقدر تشيلها، والباقات تتحدث على طول.</small><button type="button" class="${BTN} text-primary underline-offset-4 hover:underline" data-clear>امسح وابدأ من جديد</button></footer></section>`;
}
/* step 4 v6 (Claude dev): one package, ours. The venue sets the price; every other service is
   listed with our pick and opens like a phone settings row to swap options and see the price difference. */
let rzOpen = null;
const RZ_ICON = {hall:'Building2', decor:'Flower2', dinner:'UtensilsCrossed', hosp:'Coffee', photo:'Camera', band:'Drum', sound:'Speaker', cars:'Car'};
const RZ_OPT = ['terrace','photoM','photoW','band','dj','vip'];
const SLOT_T = {entrance:'المدخل', table:'طاولة الاستقبال', kosha:'الكوشة', terrace:'تعليقة السقف والممر', dinner:'العشاء', photoM:'تصوير الرجال', photoW:'تصوير النساء', band:'الفرقة', dj:'معدات الصوت', vip:'طاولات VIP'};
const diffTag = (n, mine) => mine ? '<span class="rz-d mine">اختيارك</span>' : n < 0 ? `<span class="rz-d lo">أقل بـ ${fmt(-n)}</span>` : n > 0 ? `<span class="rz-d hi">+${fmt(n)}</span>` : '<span class="rz-d eq">نفس السعر</span>';
function rzOptions(slot){
  const pv = T.tierPick(P.getTier()), cur = P.lineOf(slot), curCost = cur ? cur.cost : 0, opts = T.SLOTS[slot].opts();
  const none = RZ_OPT.includes(slot) ? `<button type="button" class="rz-opt row ${S.sel[slot] ? '' : 'on'}" data-rzpick="${slot}:"><span class="rz-radio"></span><span class="rz-ot"><strong>بدون</strong></span>${diffTag(-curCost, !S.sel[slot])}</button>` : '';
  const pics = opts.some(o => o.img);
  if (pics) return `<div class="rz-strip">${opts.map(o => { const on = S.sel[slot] === o.id, n = o.cost - curCost;
      return `<button type="button" class="rz-opt card ${on ? 'on' : ''}" data-rzpick="${slot}:${o.id}"><span class="rz-oi"><img src="${o.img}" alt="" loading="lazy">${pv[slot] === o.id ? '<em>اخترناه لك</em>' : ''}</span><span class="rz-ot"><strong>${esc(o.name)}</strong><small>${esc(o.d || '')}</small></span><span class="rz-op">${fmt(o.cost)} ر.س</span>${diffTag(n, on)}</button>`; }).join('')}${none ? none.replace('rz-opt row', 'rz-opt card none') : ''}</div>`;
  return `<div class="rz-rows">${opts.map(o => { const on = S.sel[slot] === o.id, n = o.cost - curCost;
      return `<button type="button" class="rz-opt row ${on ? 'on' : ''}" data-rzpick="${slot}:${o.id}"><span class="rz-radio"></span><span class="rz-ot"><strong>${esc(o.name)}${pv[slot] === o.id ? ' <em>اخترناه لك</em>' : ''}</strong><small>${esc(o.d || '')}</small></span><span class="rz-op">${fmt(o.cost)} ر.س</span>${diffTag(n, on)}</button>`; }).join('')}${none}</div>`;
}
function step4(){
  const v = T.VENUES.find(x => x.id === S.sel.hall), tot = P.total(), g = Math.max(1, S.ev.men + S.ev.women), hint = P.saveHint();
  const ok = tot > 0 && (!S.svcs.has('hall') || (!!v && T.venueState(v).ok)), B = S.eng && S.eng.budgetMax, tier = P.getTier();
  const sigs = S.eng && S.eng.active ? T.signalsOf(S.eng) : [];
  const pv = T.tierPick(tier), venues = T.SLOTS.hall.opts().sort((a, b) => ((b.id === pv.hall) - (a.id === pv.hall)) || (b.st.ok - a.st.ok) || a.cost - b.cost), curHall = (P.lineOf('hall') || {}).cost || 0;
  const svcs = P.ORDER.filter(x => x !== 'hall' && S.svcs.has(x));
  const row = x => { const lines = T.SVC_SLOTS[x].map(sl => P.lineOf(sl)).filter(Boolean), img = (lines.find(o => o.img) || {}).img, open = rzOpen === x;
    const what = x === 'hosp' ? ['قهوجي وقهوجية وصواني', ...lines.map(o => 'طاولات VIP ' + o.name)].join(' · ') : x === 'cars' ? 'يرشحها منسقك بعد التأكيد' : lines.map(o => o.name).join(' · ') || 'بدون';
    const det = x === 'hosp' ? [['', 'قهوجي وقهوجية وصواني', ''], ...lines.map(o => ['طاولات VIP', o.name, o.d || ''])] : x === 'cars' ? [['', 'يرشحها منسقك بعد التأكيد', '']]
      : T.SVC_SLOTS[x].map(sl => { const o = P.lineOf(sl); return o ? [T.SVC_SLOTS[x].length > 1 ? (SLOT_T[sl] || '') : '', o.name, o.d || ''] : null; }).filter(Boolean);
    return `<li class="rz-item rz-arch ${open ? 'open' : ''}"><div class="rz-ac">
        <button type="button" class="rz-aimg" data-rzopen="${x}" aria-expanded="${open}" aria-label="${esc(P.SVCN[x])}: ${open ? 'إغلاق' : 'غيّر أو شوف التفاصيل'}">${img ? `<img src="${img}" alt="" loading="lazy">` : `<span class="rz-aic">${lu(RZ_ICON[x], '', 1.3)}</span>`}<span class="rz-aname">${P.SVCN[x]}</span></button>
        <div class="rz-abody"><div class="rz-atop"><strong>${P.SVCN[x]}</strong><span class="rz-pr">${fmt(P.svcAmount(x))} <small>ر.س</small></span></div>
          <ul class="rz-alines">${(det.length ? det : [['', 'بدون', '']]).slice(0, open ? 99 : 3).map(([l, n, d]) => `<li>${lu('Check', '', 2)}<span>${l ? `<em>${esc(l)}</em>` : ''}<b>${esc(n)}</b>${d ? `<small>${esc(d)}</small>` : ''}</span></li>`).join('')}${!open && det.length > 3 ? `<li class="rz-amore">+ ${det.length - 3} ${det.length - 3 === 1 ? 'قطعة ثانية' : 'قطع ثانية'}</li>` : ''}</ul>
          <button type="button" class="rz-aedit" data-rzopen="${x}" aria-expanded="${open}">${open ? 'إغلاق' : 'غيّر أو شوف التفاصيل'}<span class="rz-chev">${lu('ChevronDown', 'h-4 w-4')}</span></button></div></div>
      ${open ? `<div class="rz-panel">${x === 'decor' ? (() => { const L = P.decorLook ? P.decorLook() : null;
          return `<div class="rz-look">${L && L.img ? `<img src="${L.img}" alt="">` : ''}<div><strong>${L ? esc(L.n) : 'تنسيق باقتك'}</strong><small>${L ? esc(L.d) : 'الكوشة ومدخل الاستقبال وطاولة الاستقبال'}</small>${L && L.pal ? `<span class="sx-dots">${L.pal.map(c => `<i class="color-${c}"></i>`).join('')}</span>` : ''}</div>
            <div class="rz-look-act"><button type="button" class="p" data-decor="studio">${L && L.chosen ? 'غيّر الطابع أو الألوان' : 'اختر طابع ليلتك'}</button><button type="button" class="g" data-decor="call">كلّم منسقنا</button></div></div>
          <details class="rz-detail"><summary>كل قطعة بالتفصيل</summary>${T.SVC_SLOTS[x].map(sl => `<div class="rz-slot">${T.SVC_SLOTS[x].length > 1 ? `<h4>${SLOT_T[sl] || ''}</h4>` : ''}${rzOptions(sl)}</div>`).join('')}</details>`; })()
        : T.SVC_SLOTS[x].map(sl => `<div class="rz-slot">${T.SVC_SLOTS[x].length > 1 || x === 'hosp' ? `<h4>${SLOT_T[sl] || ''}</h4>` : ''}${rzOptions(sl)}</div>`).join('')}
        <button type="button" class="rz-more" data-wsvc="${x}">${x === 'hosp' || x === 'sound' || x === 'dinner' ? 'الإضافات والكميات' : 'كل التفاصيل والصور'} ${lu('ArrowLeft', 'h-4 w-4')}</button></div>` : ''}</li>`; };
  const budget = B ? (() => { const n = tot - B; return n > 0 ? `<div class="rz-budget over"><span>أعلى من ميزانيتك بـ <b>${fmt(n)}</b> ر.س</span><button type="button" data-rzfit>خلّها ضمن ميزانيتي</button></div>` : `<div class="rz-budget"><span>${lu('Check', 'h-4 w-4')} ضمن ميزانيتك (${fmt(B)} ر.س)</span></div>`; })() : '';
  return `<div class="pkg-scope rz" dir="rtl">
    <header class="rz-head"><span class="rz-kicker">باقتك من تكله</span><h1>رتّبنا لك ليلتك</h1>
      <p class="rz-facts">${[esc(S.ev.type), P.shortDate(S.ev.date), `${fmt(S.ev.men + S.ev.women)} ضيف`, B ? `ميزانية ${fmt(B)} ر.س` : ''].filter(Boolean).join(' · ')}</p>
      ${sigs.length ? `<div class="rz-read"><span>${lu('Sparkles', 'h-4 w-4')}بنيناها على:</span>${sigs.map((s, i) => `<button type="button" data-sig="${i}" aria-label="إزالة ${esc(s.label)}">${esc(s.label)}${lu('X', 'h-3 w-3')}</button>`).join('')}</div>` : ''}</header>
    <div class="rz-layout"><div class="rz-main">
      ${S.svcs.has('hall') ? `<section class="rz-sec"><div class="rz-sh"><h2><span>1</span>المكان</h2><p>المكان يحدد سعر ليلتك. اختر غيره وشوف الإجمالي يتغيّر.</p></div>
        <div class="rz-venues">${venues.map(o => { const on = S.sel.hall === o.id, n = o.cost - curHall, vv = T.VENUES.find(x => x.id === o.id);
          return `<button type="button" class="rz-venue ${on ? 'on' : ''}" data-rzhall="${o.id}" ${o.st.ok ? '' : 'disabled'}><span class="rz-vi"><img src="${o.img}" alt="" loading="lazy">${P.tempDot}${pv.hall === o.id ? '<em>اخترناه لك</em>' : ''}${on ? `<i>${lu('Check', 'h-4 w-4')}</i>` : ''}</span>
            <span class="rz-vt"><strong>${esc(o.name)}</strong><small>${esc(vv.type)} · ${esc(vv.area)} · حتى ${fmt(vv.cap[0] + vv.cap[1])} ضيف</small>${o.st.ok ? `<span class="rz-vp"><b>${fmt(o.cost)}</b> ر.س ${diffTag(n, on)}</span>` : `<span class="rz-vx">${esc(o.st.why || 'ما تناسب العدد أو التاريخ')}</span>`}</span></button>`; }).join('')}</div>
        ${hint ? `<div class="rz-hint">${lu('CalendarDays', 'h-4 w-4')}<span>لو خليتها <b>${P.shortDate(hint.date)}</b> توفر <b>${fmt(hint.saving)} ر.س</b></span><button type="button" data-move="${hint.date}">انقلها</button></div>` : ''}</section>` : ''}
      <section class="rz-sec"><div class="rz-sh"><h2><span>${S.svcs.has('hall') ? 2 : 1}</span>خدماتك</h2><p>اخترنا لك الأنسب لتصوّرك. افتح أي خدمة وغيّر، وفرق السعر قدامك.</p></div>
        <ul class="rz-list rz-arches">${svcs.map(row).join('')}</ul>
        ${(() => { const ex = (SVC_BY_EVENT[W.type] || []).filter(([k]) => SVC_EXTRA.includes(k) && W.services.includes(k)); const oth = W.services.includes('other') && W.other.trim() ? ['خدمة أخرى: ' + esc(W.other.trim())] : []; return (ex.length || oth.length) ? `<div class="rz-extra">${lu('Gift', 'h-4 w-4')}<span>طلبات إضافية: <b>${ex.map(x => x[1]).concat(oth).join(' · ')}</b>. يسعّرها لك منسق تكله ويضيفها لباقتك بعد التأكيد.</span></div>` : ''; })()}
        ${P.ORDER.some(x => !S.svcs.has(x)) ? `<div class="rz-add"><span>تبي تضيف؟</span>${P.ORDER.filter(x => !S.svcs.has(x)).map(x => `<button type="button" data-rzadd="${x}">+ ${P.SVCN[x]}</button>`).join('')}</div>` : ''}</section>
    </div>
    <aside class="rz-sum"><span class="rz-kicker">إجمالي ليلتك</span><strong class="rz-total">${fmt(tot)} <small>ر.س</small></strong><p class="rz-per">${fmt(tot / g)} ر.س للضيف · العربون ${fmt(P.deposit(tot))} ر.س بعد التأكيد</p>
      ${budget}
      <dl>${[...(S.svcs.has('hall') ? ['hall'] : []), ...svcs].map(x => `<div${x === 'hall' && !v ? ' class="rz-miss"' : ''}><dt>${P.SVCN[x]}</dt><dd>${x === 'hall' && !v ? 'اختر قاعة' : fmt(P.svcAmount(x))}</dd></div>`).join('')}</dl>
      <button type="button" class="rz-confirm ${ok ? '' : 'wait'}" data-wconfirm>ثبّت باقتك ${lu('ArrowLeft', 'h-4 w-4')}</button>${ok ? '' : `<p class="rz-why"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.4"/></svg>${S.svcs.has('hall') && !v ? (venues.some(o => o.st.ok) ? 'اختر قاعتك عشان نثبت سعر ليلتك.' : `ما لقينا قاعة تكفي ${fmt(S.ev.men + S.ev.women)} ضيف بهالتاريخ. غيّر التاريخ أو العدد، أو اسأل منسقنا.`) : 'اختر خدمة وحدة على الأقل.'}</p>`}
      <a class="rz-wa" href="${P.waLink()}" target="_blank" rel="noreferrer">اسأل منسق تكله على الواتساب</a>
      <div class="rz-tiers"><span>تبيها بمستوى ثاني؟</span>${T.TIERS.filter(([x]) => x !== tier).map(([x]) => `<button type="button" data-wtier="${x}">${P.TN[x]} · ${fmt(T.totalOf(T.tierPick(x)))}</button>`).join('')}</div>
      <p class="rz-note">الأسعار مبدئية. نأكد التوفر مع المكان والمزودين خلال 24 ساعة، وما يندفع العربون إلا بعد التأكيد.</p></aside></div>
    <div class="rz-bar"><div><small>إجمالي ليلتك</small><strong>${fmt(tot)} ر.س</strong></div><button type="button" class="${ok ? '' : 'wait'}" data-wconfirm>ثبّت باقتك</button></div></div>`;
}
let receipt = null;
function step4Receipt(){
  const tot = P.total(), k = P.schedule(tot);
  return `<div class="pkg-scope engine-wizard" dir="rtl"><div class="pkg-container">${lu('Check', 'h-8 w-8')}<h1>وصلتنا باقتك يا ${esc(receipt.name)}</h1><p>رقم طلبك <strong dir="ltr">${receipt.ticket}</strong></p><p>نأكد التوفر خلال 24 ساعة، والعربون بعد التأكيد.</p>${S.studio ? '<p>تصوّرك وصل المنسق</p>' : ''}
    <h2>جدول الدفعات</h2><div class="pkg-payments"><div>العربون بعد التأكيد<strong>${fmt(k.first)} ر.س</strong></div><div>قبل شهر<strong>${fmt(k.month)} ر.س</strong></div><div>قبل أسبوع<strong>${fmt(k.week)} ر.س</strong></div></div></div></div>`;
}

/* ---------- render ---------- */
const stepHead = (i, title, sub) => `<header class="jx-sh"><span class="stamp ltr">${String(i + 1).padStart(2, '0')} / 04</span><h3>${title}</h3>${sub ? `<p>${sub}</p>` : ''}</header>`;
const MON = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'], DAY = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const longDate = d => { if (!d) return ''; const [y, m, dd] = d.split('-').map(Number), x = new Date(y, m - 1, dd); return `${DAY[x.getDay()]} ${dd} ${MON[m - 1]} ${y}`; };
const shortD = d => { if (!d) return ''; const [, m, dd] = d.split('-').map(Number); return `${dd} ${MON[m - 1]}`; };
const budgetText = () => W.brange === 'exact' ? (W.budget ? `${fmt(W.budget)} ر.س` : '') : W.brange ? ((PF().br.find(b => b[0] === W.brange) || [])[1] || '') + (W.brange ? ' ر.س' : '') : '';
function ticketFacts(){
  const e = EV(), n = guestsTotal(), K = isSplit(), city = (CITIES.find(c => c[1] === W.city) || [])[0] || '';
  return [['Calendar', 'التاريخ', W.date ? longDate(W.date) + (e && e.dateMode === 'range' && W.end ? ' – ' + longDate(W.end) : '') : '', W.date ? shortD(W.date) : ''],
    ['MapPin', 'المدينة', city, city],
    ['Users', PF().split ? 'الضيوف' : (PF().glabel || 'الضيوف'), n ? `${fmt(n)} ${PF().unit || 'ضيف'}` + (K && W.split && W.men && W.women ? ` · ${fmt(W.men)} رجال و${fmt(W.women)} نساء` : '') : '', n ? `${fmt(n)} ${PF().unit || 'ضيف'}` : ''],
    ['Wallet', 'الميزانية', budgetText(), budgetText()], ...(PF().ex ? [['Sparkles', 'التفاصيل', exText(), '']] : [])];
}
function ticketDone(){ const e = EV(); return [!!W.type, !!W.date, !!W.city, guestsTotal() > 0, W.services.length > 0, !!(W.vision.trim() || Object.values(W.blocks).some(Boolean) || W.refs.length)]; }
function ticket(){
  const e = EV(), n = guestsTotal(), K = isSplit(), dn = ticketDone(), got = dn.filter(Boolean).length, pct = got / dn.length;
  const svc = (SVC_BY_EVENT[W.type] || []).filter(([k]) => W.services.includes(k)).concat(W.services.includes('other') ? [['other', 'خدمة أخرى', 'Gift']] : []);
  const v = W.vision.trim(), title = e ? (W.type === 'other' && W.custom.trim() ? esc(W.custom.trim()) : e.ar) : 'مناسبتك';
  return `<aside class="jx-tk" aria-label="بطاقة ليلتك" data-tk><div class="jx-tk-in">
    <div class="jx-tk-top"><span class="jx-live">بطاقة ليلتك</span><span class="jx-tk-n ltr">${got}/${dn.length}</span></div>
    <h3 class="${e ? '' : 'mute'}">${title}</h3><p class="jx-tk-sub">${e ? 'تتعبّى معك وأنت تختار' : 'اختر نوع المناسبة وتبدأ البطاقة تتعبّى'}</p>
    <dl>${ticketFacts().map(([ic, l, val]) => `<div class="${val ? 'on' : ''}"><dt>${lu(ic, '', 1.5)}${l}</dt><dd>${val ? esc(val) : '—'}</dd></div>`).join('')}</dl>
    ${n ? `<div class="jx-tk-hall">${majlis(K, 'side')}</div>` : ''}
    ${svc.length ? `<div class="jx-tk-sv"><span>الخدمات</span><ul>${svc.map(([, ar, ic]) => `<li>${lu(ic, '', 1.5)}${ar}</li>`).join('')}</ul></div>` : ''}
    ${v ? `<blockquote>«${esc(v.length > 140 ? v.slice(0, 140) + '…' : v)}»</blockquote>` : ''}
    <div class="jx-tk-ft"><div class="seal sm" aria-hidden="true"><svg viewBox="0 0 100 100"><circle class="r0" cx="50" cy="50" r="48"/><circle class="r1" cx="50" cy="50" r="48" pathLength="1" style="stroke-dashoffset:${(1 - pct).toFixed(3)}"/></svg><i></i></div>
      <span>${got === dn.length ? 'بطاقتك جاهزة، نرتّب لك باقتك' : `اكتملت ${got} من ${dn.length} تفاصيل`}</span></div></div></aside>`;
}
function mticket(){
  const e = EV(); if (!e) return '';
  const f = ticketFacts().filter(x => x[3]);
  return `<div class="jx-mtk" aria-label="بطاقة ليلتك"><span class="jx-live">بطاقتك</span><b>${W.type === 'other' && W.custom.trim() ? esc(W.custom.trim()) : e.ar}</b>${f.map(([ic, , , s]) => `<span>${lu(ic, '', 1.5)}${esc(s)}</span>`).join('')}</div>`;
}
const refreshTicket = () => { const a = $('[data-tk]', sec); if (a){ const d = document.createElement('div'); d.innerHTML = ticket(); a.replaceWith(d.firstElementChild); } const m = $('.jx-mtk', sec); if (m){ const d = document.createElement('div'); d.innerHTML = mticket(); if (d.firstElementChild) m.replaceWith(d.firstElementChild); } };
function stepper(t){
  return `<nav class="jx-steps" aria-label="خطوات التخطيط"><ol>${LABELS.map((l, v) => { const done = v < t, on = v === t;
    const inner = `<b class="stamp ltr">${done ? lu('Check', '', 2.4) : String(v + 1).padStart(2, '0')}</b><em>${l}</em>`;
    return `<li class="${done ? 'done' : on ? 'on' : ''}" ${on ? 'aria-current="step"' : ''}>${done ? `<button type="button" data-goto="${v}" aria-label="رجوع إلى ${l}">${inner}</button>` : `<span>${inner}</span>`}</li>`; }).join('')}</ol></nav>`;
}
let lastT = -1;
function render(){
  const t = W.t, req = required(), ok = !req.length;
  const foot = `<footer class="jx-nav"><button type="button" data-prev class="jx-back" ${t === 0 ? 'disabled' : ''}>${lu('ArrowRight', '', 1.8)}السابق</button>
      <div class="jx-next"><span class="jx-req" ${ok ? 'hidden' : ''}>${ok ? '' : 'المطلوب: ' + req.join('، ')}</span><button type="button" data-next class="jx-go" ${ok ? '' : 'disabled'}>${t === 2 ? 'رتّب لي باقتي' : 'التالي'}${lu('ArrowLeft', '', 1.8)}</button></div></footer>`;
  sec.innerHTML = `<div class="jx-wrap"><header class="jx-intro" data-rv><span class="kick">خطّط واحجز</span><h2>خطط مناسبتك في 4 خطوات</h2><p>اختر تفاصيلك، ونرتّب لك باقة كاملة بسعر واضح، وتقدر تعدّل فيها كل شي.</p></header>
    ${stepper(t)}
    <div id="wzBody" class="${t === 3 ? 'jx-full' : 'jx-grid'}">${t < 3
      ? `<div class="jx-card">${mticket()}<div class="jx-in ${lastT !== t ? 'jx-anim' : ''}">${t === 0 ? step1() : t === 1 ? step2() : step3()}</div>${foot}</div>${ticket()}`
      : `<div class="jx-top4"><button type="button" data-prev class="jx-back">${lu('ArrowRight', '', 1.8)}رجوع للتعديل</button></div>${receipt ? step4Receipt() : step4()}`}</div></div>`;
  $$('[data-rv]', sec).forEach(el => el.classList.add('rv-in')); lastT = t;
}
const scrollToBody = () => { const d = $('#wzBody'); if (!d) return; const v = d.getBoundingClientRect(); if (!(v.top >= 80 && v.top < innerHeight * .6)) scrollTo({top:scrollY + v.top - 100, behavior:'smooth'}); };
/* after picking the occasion, glide down to the first field (the date) so it doesn't get mixed up with the side card */
const toFirstField = k => { const tg = k === 'other' ? $('[data-f="custom"]') : $('.wz-rest'); if (!tg) return; const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const r = tg.getBoundingClientRect(); const off = (() => { const n = $('.jx-steps'); if (!n) return 110; const cs = getComputedStyle(n); return cs.position === 'sticky' || cs.position === 'fixed' ? (parseFloat(cs.top) || 0) + n.offsetHeight : ($('.hd') ? $('.hd').offsetHeight : 72); })(); scrollTo({top:Math.max(0, scrollY + r.top - off - 24), behavior:rm ? 'auto' : 'smooth'});
  if (k === 'other'){ setTimeout(() => tg.focus({preventScroll:true}), rm ? 0 : 450); return; }
  const db = tg.querySelector('[data-dpick="date"]'); const fb = tg.querySelector('button'); const el = db || fb; if (el && !rm){ el.classList.remove('tk-nudge'); void el.offsetWidth; el.classList.add('tk-nudge'); setTimeout(() => el.classList.remove('tk-nudge'), 1700); } };
const go = t => { W.t = t; if (t === 3 && (W.decorMode || 'pick') === 'pick' && W.services.some(k => DECOR_KEYS.includes(k)) && !W._dOpened){ rzOpen = 'decor'; W._dOpened = true; } render(); requestAnimationFrame(scrollToBody); };
P.setHook(() => { if (W.t === 3 || W.t === 1 || W.t === 2) render(); });
P.callCtx = () => { const e = EV(); if (!e) return null; return {type:W.type === 'other' ? (W.custom.trim() || 'مناسبة أخرى') : e.ar, date:W.date ? longDate(W.date) : '', guests:guestsTotal(), svcs:(SVC_BY_EVENT[W.type] || []).filter(([k]) => W.services.includes(k)).map(x => x[1]).concat(W.services.includes('other') && W.other.trim() ? ['خدمة أخرى: ' + W.other.trim()] : [])}; };
P.onReceipt = (name, ticket) => { receipt = {name, ticket}; render(); scrollToBody(); };

/* ---------- engine ---------- */
let engineEl = null, runId = 0, timer = null, ctl = null;
function engineDialog(hasImage){
  const steps = ['نقرأ كلامك كلمة كلمة', ...(hasImage ? ['نحلل صورتك: الألوان والشكل'] : []), 'نطابقه مع 65 قطعة تنسيق و6 قاعات', 'نحسب الأسعار على تاريخك وضيوفك'];
  const t0 = Date.now(); engineEl = document.createElement('div');
  const draw = () => { const s = Math.floor((Date.now() - t0) / 1000), r = Math.min(steps.length - 1, Math.floor(s / 4));
    engineEl.innerHTML = `<div class="engine-overlay"></div><div class="engine-dialog pkg-scope" dir="rtl" role="dialog" aria-modal="true" aria-labelledby="engT"><div class="engine-logo"><img src="a/tklh-logo-light.png" alt="تكله"></div><h2 id="engT">محرك تكله</h2><p>يقرأ كلامك وصورتك ويختار من المتاح فعلًا</p>
      <div class="engine-steps" aria-live="polite">${steps.map((l, M) => `<div class="${M < r ? 'done' : M === r ? 'current' : ''}"><span>${M < r ? lu('Check', '') : M + 1}</span>${l}</div>`).join('')}</div>
      <p class="engine-seconds">محرك تكله يفكر… ${s} ث</p><button type="button" class="${BTN} border border-input bg-background hover:bg-accent h-10 px-4 py-2" data-skip>تخطَّ، خلها قراءة سريعة</button></div>`; };
  draw(); engineEl._iv = setInterval(draw, 1000); document.body.appendChild(engineEl); document.body.style.overflow = 'hidden';
  engineEl.addEventListener('click', e => { if (e.target.closest('[data-skip]')) skip(); });
}
const closeEngine = () => { if (!engineEl) return; clearInterval(engineEl._iv); engineEl.remove(); engineEl = null; document.body.style.overflow = ''; };
let quickE = null, pendingEv = null, pendingSvcs = null;
function apply(E, ev, svcs){
  const keepD = S.decorMode === 'studio' && S.decorStyle ? {kosha:S.sel.kosha, entrance:S.sel.entrance, table:S.sel.table, terrace:S.sel.terrace} : null;
  S.ev.date = ev.date; S.ev.men = ev.men; S.ev.women = ev.women; S.ev.type = ev.type;
  S.svcs = new Set(svcs.length ? svcs : ['hall','hosp','dinner','photo','decor','band','sound']);
  if (E){ E.active = T.hasSignals(E); T.applyEngine(E); } else { S.eng = null; S.engStamp++; }
  const tier = T.suggestTier(E && E.active ? E : null); P.resetTier(tier);
  if (keepD && S.svcs.has('decor')) Object.assign(S.sel, keepD);
  W.date = S.ev.date; W.men = S.ev.men; W.women = S.ev.women; W.guests = W.men + W.women; W.split = true; W.gx.men = W.gx.women = true;
  const ek = EVENTS.find(b => b.ar === S.ev.type); if (ek) W.type = ek.key;
  T.save();
}
function finish(E, id){ if (id !== runId) return; runId++; clearTimeout(timer); closeEngine(); apply(E, pendingEv, pendingSvcs); applyPk(); go(3); }
/* v14: a ready package keeps its look and hall after the details step */
function applyPk(){ if (!W.pk) return; if (W.pk.look && P.applyLook) P.applyLook(W.pk.look);
  const v = T.VENUES.find(x => x.id === W.pk.hall); if (v && T.venueState(v).ok && S.svcs.has('hall')) S.sel.hall = v.id; P.persist(); }
function skip(){ if (ctl) ctl.abort(); finish(quickE, runId); }
async function runEngine(){
  pendingSvcs = [...new Set(W.services.map(k => SVC_MAP[k]).filter(Boolean))];
  pendingEv = {date:W.date, men:W.split ? W.men : Math.ceil(W.guests / 2), women:W.split ? W.women : Math.floor(W.guests / 2), type:W.type === 'other' ? (W.custom.trim() || 'مناسبة أخرى') : (EV() || {}).ar || 'زواج'};
  if (W.path === 'self'){ apply(W.budget ? (() => { const E = T.emptyE(); E.budgetMax = W.budget; return E; })() : null, pendingEv, pendingSvcs); W.manual = true; go(3); return; }
  const words = [...Object.entries(W.blocks).map(([g, v]) => v ? (BLOCK_WORD[v] || `${g}: ${v}`) : '').filter(Boolean), ...(exText() ? [exText()] : [])];
  const img = W.refs.find(r => r.kind === 'file' && /\.(png|jpe?g|webp)$/i.test(r.name));
  const withBudget = E => { if (W.budget && E && !E.budgetMax) E.budgetMax = W.budget; return E; };
  if (!W.vision.trim() && !words.length && !img){ apply(W.budget ? withBudget(T.emptyE()) : null, pendingEv, pendingSvcs); go(3); return; }
  const id = ++runId; const text = [W.vision, ...words].filter(Boolean).join('، ');
  engineDialog(!!img);
  /* quick reading first: it is the answer if the AI is slow or unavailable */
  const E = T.emptyE(); E.text = text; T.parseText(text, E);
  if (img && T.analyzeImage){ try { const r = await T.analyzeImage(img.file); if (r){ E.img = r; E.imgColors = r.colors || []; E.colors = [...new Set([...E.colors, ...E.imgColors])].filter(c => !E.avoid.includes(c)); } } catch (e) {} }
  quickE = withBudget(E); timer = setTimeout(() => finish(quickE, id), 25000);
  try {
    const sample = await Promise.race([window.claude && window.claude.use ? window.claude.use('sample') : null, new Promise(r => setTimeout(() => r(null), 4000))]);
    if (!sample) throw new Error('no-ai');
    ctl = new AbortController(); const opts = {signal:ctl.signal, modelTier:'default'};
    try { const lim = sample.limits ? await sample.limits() : null; if (img && lim && lim.images) opts.images = [img.file]; } catch (e) {}
    const r = await sample.json(T.aiPrompt(text, !!opts.images), opts);
    if (id !== runId) return;
    const E2 = JSON.parse(JSON.stringify({...quickE, img:null})); E2.img = quickE.img; T.mergeAI(E2, r); E2.src = 'ai'; finish(withBudget(E2), id);
  } catch (e) { if (id !== runId) return; if (e && e.message !== 'no-ai' && !(ctl && ctl.signal.aborted)) tkToast('تعذر المحرك؛ نكمل بالقراءة السريعة.'); finish(quickE, id); }
}

/* ---------- events ---------- */
sec.addEventListener('click', e => {
  const t = e.target;
  const ev = t.closest('[data-ev]'); if (ev){ const k = ev.dataset.ev; W.type = k; window.__evJust = k; setTimeout(() => { window.__evJust = null; }, 50); W.services = []; W.end = ''; if (k !== 'other') W.custom = ''; W.split = !!(PROF[k] || {}).split; W.men = W.women = W.guests = 0; W.brange = ''; W.budget = 0; W.ex = {}; render(); requestAnimationFrame(() => toFirstField(k)); return; }
  const cnt = t.closest('[data-cnt]'); if (cnt){ const [k, d] = cnt.dataset.cnt.split(':'); W[k] = Math.max(0, Math.min(PF().cap, W[k] + +d)); if ($(`[data-g="${k}"]`, sec)) syncG(k); else render(); return; }
  const sp = t.closest('[data-split]'); if (sp){ W.split = sp.dataset.split === '1'; if (W.split && !W.men && !W.women){ W.men = Math.ceil(W.guests / 2); W.women = Math.floor(W.guests / 2); } render(); return; }
  const gq = t.closest('[data-gr]'); if (gq){ const [k, r] = gq.dataset.gr.split(':'); W[k] = grOf(W[k]) === r && W[k] === GVAL(r) ? 0 : GVAL(r); syncG(k); return; }
  const gz = t.closest('[data-gx]'); if (gz){ const [k, v] = gz.dataset.gx.split(':'); W.gx[k] = v === '1'; if (W.gx[k]){ W.gr[k] = ''; if (!W[k]) W[k] = 50; } render(); return; }
  const ex = t.closest('[data-exact]'); if (ex){ W.exact = ex.dataset.exact === '1'; if (W.exact){ W.grange = ''; if (!W.guests) W.guests = 100; } render(); return; }
  const br = t.closest('[data-brange]'); if (br){ const k = br.dataset.brange; if (k === 'exact'){ W.brange = 'exact'; render(); setTimeout(() => { const i = $('[data-budget]', sec); i && i.focus(); }, 30); return; } if (!k){ W.brange = ''; W.budget = 0; render(); return; } if (W.brange === k){ W.brange = ''; W.budget = 0; } else { W.brange = k; W.budget = (PF().br.find(x => x[0] === k) || [])[2] || 0; } render(); return; }
  const mo = t.closest('[data-more]'); if (mo){ W.more = !W.more; render(); return; }
  const vz = t.closest('[data-vz]'); if (vz){ const v = vz.dataset.vz; W.vision = W.vision.includes(v) ? W.vision.replace(new RegExp('(،\\s*)?' + v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), '').replace(/^،\s*/, '').trim() : (W.vision.trim() ? W.vision.trim() + '، ' : '') + v; render(); refreshTicket(); const ta = document.querySelector('[data-f="vision"]'); ta && ta.focus({preventScroll:true}); return; }
  if (t.closest('[data-flex]')){ W.flex = !W.flex; render(); return; }
  if (t.closest('[data-pkclear]')){ W.pk = null; W.services = []; W.vision = ''; try { history.replaceState(null, '', 'planner.html'); } catch (e) {} render(); return; }
  const sv = t.closest('[data-svc]'); if (sv){ const k = sv.dataset.svc; W.services = W.services.includes(k) ? W.services.filter(x => x !== k) : [...W.services, k]; render(); if (k === 'other' && W.services.includes('other')){ const ta = document.getElementById('svc-other'); ta && ta.focus({preventScroll:true}); } return; }
  if (t.closest('[data-dcall]')){ const ph = (($('[data-dphone]', sec) || {}).value || '').replace(/[٠-٩]/g, n => String(n.charCodeAt(0) - 1632)).replace(/[^0-9]/g, ''), nm = (($('[data-dname]', sec) || {}).value || '').trim(); W.coordPhone = ph; W.coordName = nm;
    if (!/^05\d{8}$/.test(ph)){ W.coordErr = 'اكتب رقم جوال صحيح بصيغة 05XXXXXXXX'; render(); const i = $('[data-dphone]', sec); i && i.focus(); return; }
    W.coordErr = ''; W.coordUrl = dcallUrl(nm, ph); W.coordSent = ph.slice(0, 3) + '•••••' + ph.slice(-2); try { window.open(W.coordUrl, '_blank', 'noopener'); } catch (x) {} render(); return; }
  const dm = t.closest('[data-dmode]'); if (dm){ W.decorMode = dm.dataset.dmode; if (W.decorMode === 'ref') W.more = true; W._dOpened = false; render(); if (W.decorMode === 'pick' && window.PKG && PKG.openStyles) requestAnimationFrame(() => PKG.openStyles()); return; }
  const pa = t.closest('[data-path]'); if (pa){ W.path = pa.dataset.path; render(); return; }
  const bl = t.closest('[data-blk]'); if (bl){ const [g, v] = bl.dataset.blk.split(':'); W.blocks[g] = W.blocks[g] === v ? null : v; render(); return; }
  if (t.closest('[data-pick-file]')){ $('[data-file]', sec).click(); return; }
  if (t.closest('[data-add-link]')){ addLink(); return; }
  const rm = t.closest('[data-rm]'); if (rm){ W.refs = W.refs.filter(r => r.id !== rm.dataset.rm); render(); return; }
  const tg = t.closest('[data-tag]'); if (tg){ const [id, v] = tg.dataset.tag.split(':'); W.refs = W.refs.map(r => r.id === id ? {...r, tag:v} : r); render(); return; }
  const xb = t.closest('[data-ex]'); if (xb){ const f = xb.dataset.ex, v = xb.dataset.exv, def = (PF().ex || []).find(x => x[0] === f);
    if (def && def[3]){ const a = W.ex[f] || []; W.ex[f] = a.includes(v) ? a.filter(x => x !== v) : [...a, v]; } else W.ex[f] = W.ex[f] === v ? '' : v; render(); return; }
  const cs = t.closest('[data-cust]'); if (cs){ W.custom = cs.dataset.cust; render(); return; }
  const gt = t.closest('[data-goto]'); if (gt){ if (W.t === 3) receipt = null; go(+gt.dataset.goto); return; }
  if (t.closest('[data-prev]')){ if (W.t === 3) receipt = null; go(Math.max(0, W.t - 1)); return; }
  if (t.closest('[data-next]')){ if (required().length){ tkToast('أكمل الحقول المطلوبة عشان نكمل معك'); return; } if (W.t === 2 || (W.t === 0 && W.pk)){ runEngine(); return; } go(Math.min(3, W.t + 1)); return; }
  const wt = t.closest('[data-wtier]'); if (wt){ P.resetTier(wt.dataset.wtier); render(); return; }
  const ws = t.closest('[data-wsvc]'); if (ws){ P.openSheet(ws.dataset.wsvc); return; }
  const ro = t.closest('[data-rzopen]'); if (ro){ rzOpen = rzOpen === ro.dataset.rzopen ? null : ro.dataset.rzopen; render(); return; }
  const rp = t.closest('[data-rzpick]'); if (rp){ const [slot, id] = rp.dataset.rzpick.split(':'); if (slot === 'kosha' && S.sel.kosha !== id) S.studio = null; S.sel[slot] = id || null; P.persist(); render(); return; }
  const rh = t.closest('[data-rzhall]'); if (rh && !rh.disabled){ S.sel.hall = rh.dataset.rzhall; P.persist(); render(); return; }
  if (t.closest('[data-rzfit]')){ const B = S.eng && S.eng.budgetMax; if (B){ T.fitBudget(S.sel, B); P.persist(); render(); tkToast(P.total() <= B ? 'صارت ضمن ميزانيتك' : 'قرّبناها قد ما نقدر بدون ما نخرب ذوقك'); } return; }
  const ra = t.closest('[data-rzadd]'); if (ra){ S.svcs.add(ra.dataset.rzadd); rzOpen = ra.dataset.rzadd; P.persist(); render(); return; }
  const mv = t.closest('[data-move]'); if (mv){ S.ev.date = mv.dataset.move; W.date = S.ev.date; P.refreshPick(); render(); return; }
  if (t.closest('[data-wconfirm]')){ const v = T.VENUES.find(x => x.id === S.sel.hall); const hallOk = !S.svcs.has('hall') || (!!v && T.venueState(v).ok);
    if (P.total() > 0 && hallOk){ P.openRequest(); return; }
    const vs = $('.rz-venues', sec); if (!hallOk && vs){ vs.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block:'center'}); vs.classList.remove('rz-flag'); void vs.offsetWidth; vs.classList.add('rz-flag'); }
    tkToast(!hallOk ? (T.SLOTS.hall.opts().some(o => o.st.ok) ? 'اختر قاعتك عشان نثبت سعر ليلتك' : 'ما فيه قاعة تكفي عدد ضيوفك بهالتاريخ. غيّر التاريخ أو العدد') : 'اختر خدمة وحدة على الأقل'); return; }
  const sg = t.closest('[data-sig]'); if (sg){ dropSig(+sg.dataset.sig); return; }
  if (t.closest('[data-clear]')){ S.eng = null; S.engStamp++; P.resetTier(T.REC_TIER); T.save(); render(); return; }
});
sec.addEventListener('click', e => {
  const b = e.target.closest('[data-dpick]'); if (!b || b.disabled) return;
  const key = b.dataset.dpick;
  tkDatePicker({anchor:b, value:W[key] || '', min:b.dataset.min, title:key === 'end' ? 'تاريخ النهاية' : (W.type === 'wedding' ? 'تاريخ ليلة عمرك' : 'تاريخ مناسبتك'), onPick:v => { W[key] = v; if (key === 'date' && W.end && W.end < W.date) W.end = ''; render(); }});
});
sec.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.f === 'custom'){ W.custom = t.value; refreshFoot(); refreshTicket(); }
  if (t.dataset.f === 'vision'){ W.vision = t.value; refreshTicket(); }
  if (t.dataset.f === 'other'){ W.other = t.value; refreshFoot(); }
  if (t.matches('[data-budget]')){ const v = t.value.replace(/[٠-٩]/g, n => String(n.charCodeAt(0) - 1632)).replace(/[^\d]/g, ''); W.budget = v ? Math.min(5000000, parseInt(v, 10)) : 0; refreshTicket(); }
  if (t.dataset.num){ const v = t.value.replace(/[٠-٩]/g, n => String(n.charCodeAt(0) - 1632)).replace(/[^\d]/g, ''); W[t.dataset.num] = v === '' ? 0 : Math.min(PF().cap, parseInt(v, 10)); if ($(`[data-g="${t.dataset.num}"]`, sec)) syncG(t.dataset.num); else { refreshFoot(); liveHalls(); refreshTicket(); } }
  if (t.dataset.rng){ W[t.dataset.rng] = +t.value; syncG(t.dataset.rng); }
});
sec.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.date){ W[t.dataset.date] = t.value; if (t.dataset.date === 'date' && W.end && W.end < W.date) W.end = ''; render(); }
  if (t.dataset.f === 'city'){ W.city = t.value; render(); }
  if (t.matches('[data-file]')){ const room = 5 - W.refs.filter(r => r.kind === 'file').length; if (room <= 0){ tkToast('تقدر تضيف ٥ صور أو فيديو كحد أقصى'); return; }
    [...t.files].slice(0, room).forEach(f => { if (f.size > 25 * 1024 * 1024){ tkToast(`${f.name} أكبر من ٢٥ ميجا`); return; } W.refs.push({id:Math.random().toString(36).slice(2), kind:'file', file:f, url:URL.createObjectURL(f), name:f.name, tag:'styling_decor'}); }); render(); }
});
sec.addEventListener('keydown', e => { if (e.target.matches('[data-link]') && e.key === 'Enter'){ e.preventDefault(); addLink(); } });
function addLink(){ const inp = $('[data-link]', sec); const a = (inp.value || '').trim(); if (!a) return; if (W.refs.filter(r => r.kind === 'link').length >= 2){ tkToast('تقدر تضيف رابطين كحد أقصى'); return; }
  const o = /^https?:\/\//i.test(a) ? a : `https://${a}`; try { const h = new URL(o).hostname.replace(/^www\./, ''); W.refs.push({id:Math.random().toString(36).slice(2), kind:'link', url:o, name:h, tag:'styling_decor'}); render(); } catch (err) { tkToast('الرابط غير صحيح'); } }
function refreshFoot(){ const req = required(), nb = $('[data-next]', sec), sp = $('.jx-req', sec); if (!nb) return; nb.disabled = !!req.length; if (sp){ sp.hidden = !req.length; sp.textContent = req.length ? 'المطلوب: ' + req.join('، ') : ''; } }
function dropSig(i){
  const E = S.eng, s = T.signalsOf(E)[i]; if (!s) return;
  const rm = (arr, v) => arr.filter(x => x !== v);
  if (s.type === 'color'){ E.colors = rm(E.colors, s.v); E.imgColors = rm(E.imgColors, s.v); } else if (s.type === 'avoid') E.avoid = rm(E.avoid, s.v);
  else if (s.type === 'style') E.styles = rm(E.styles, s.v); else if (s.type === 'avoidStyle') E.avoidStyles = rm(E.avoidStyles, s.v);
  else if (s.type === 'budget') E.budgetMax = null; else if (s.type === 'econ') E.econ = false; else if (s.type === 'lux') E.lux = false;
  else if (s.type === 'svc') delete E.services[s.v]; else if (s.type === 'mood') E.moods = rm(E.moods, s.v); else if (s.type === 'note') E.notes = rm(E.notes, s.v);
  else if (s.type === 'hall') E.hallType = null; else if (s.type === 'image') { E.img = null; E.imgColors = []; }
  E.active = T.hasSignals(E); S.engStamp++; P.resetTier(T.suggestTier(E.active ? E : null)); T.save(); render();
}
/* v12: arrive from the home page with a direction or a ready look (?v=text&occ=wedding) */
try { const q = new URLSearchParams(location.search), v = q.get('v'), occ = q.get('occ');
  if (occ && EVENTS.some(e => e.key === occ)){ W.type = occ; W.split = !!(PROF[occ] || {}).split; }
  if (v){ W.vision = v.slice(0, 600); W.path = 'team'; }
  const pk = q.get('pk'); if (pk){ W.pk = {key:pk, n:(q.get('n') || '').slice(0, 60), look:q.get('look') || '', hall:q.get('hall') || ''}; const sv = (q.get('svc') || '').split(',').filter(k => SVC_BY_EVENT[W.type || 'wedding'] && SVC_BY_EVENT[W.type || 'wedding'].some(x => x[0] === k)); W.services = sv.length ? sv : ['hall', 'hospitality', 'dinner', 'photography', 'decor']; }
  /* v17.1: "احجز الباقة" from the home page lands on the last step with the package already built */
  if (pk && q.get('go') === 'result'){ const d = q.get('date') || '', m = +q.get('men') || 0, w = +q.get('women') || 0;
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today() && (m || w)){ W.type = W.type || 'wedding'; W.date = d; W.city = 'Riyadh'; W.split = true; W.men = m; W.women = w; W.guests = m + w; W.gx.men = W.gx.women = true;
      pendingSvcs = [...new Set(W.services.map(k => SVC_MAP[k]).filter(Boolean))]; pendingEv = {date:d, men:m, women:w, type:(EV() || {}).ar || 'زواج'};
      apply(null, pendingEv, pendingSvcs); applyPk(); W.t = 3; W.fromPk = true; } }
} catch (e) {}
render();
if (W.fromPk) requestAnimationFrame(scrollToBody);
})();
