/* تِكله · motion system (shared). Everything here is an enhancement: with reduced motion, or if this
   file fails, the pages read and work exactly the same. */
(()=>{
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine=matchMedia('(pointer:fine)').matches;
const root=document.documentElement;
if(document.body.classList.contains('jx')&&!reduce){root.classList.add('jx-first');setTimeout(()=>root.classList.remove('jx-first'),2000)}

/* ---- header: progress line, lift on scroll, steps aside while reading down (pages that ask for it) ---- */
const hd=document.querySelector('.hd');
if(hd){const pr=document.createElement('i');pr.className='prog';pr.setAttribute('aria-hidden','true');hd.appendChild(pr);
  const hide=hd.hasAttribute('data-hd-hide');let lastY=scrollY,ticking=false,acc=0;
  const upd=()=>{ticking=false;const y=scrollY,max=Math.max(1,root.scrollHeight-innerHeight);
    hd.style.setProperty('--sp',Math.min(1,y/max).toFixed(4));hd.classList.toggle('sc',y>8);
    if(hide&&!reduce){const d=y-lastY;acc=(Math.sign(d)===Math.sign(acc))?acc+d:d;
      if(y<160||hd.contains(document.activeElement))hd.classList.remove('away');
      else if(acc>48)hd.classList.add('away');else if(acc<-36)hd.classList.remove('away')}
    lastY=y};
  addEventListener('scroll',()=>{if(!ticking){ticking=true;requestAnimationFrame(upd)}},{passive:true});upd();
  hd.addEventListener('focusin',()=>hd.classList.remove('away'))}

/* ---- inertial wheel scrolling on desktop: the page glides instead of jumping ---- */
if(!reduce&&fine){let tgt=0,cur=0,raf=0;
  const max=()=>root.scrollHeight-innerHeight;
  const step=()=>{if(document.body.style.overflow==='hidden'||Math.abs(scrollY-Math.round(cur))>3){raf=0;tgt=cur=scrollY;return}
    cur+=(tgt-cur)*.1;if(Math.abs(tgt-cur)<.5)cur=tgt;scrollTo({top:cur,behavior:'instant'});raf=cur===tgt?0:requestAnimationFrame(step)};
  const inner=n=>{for(;n&&n!==document.body&&n.nodeType===1;n=n.parentElement){if(n.scrollHeight>n.clientHeight+1&&/(auto|scroll)/.test(getComputedStyle(n).overflowY))return true}return false};
  addEventListener('wheel',e=>{if(e.ctrlKey||e.defaultPrevented||Math.abs(e.deltaX)>Math.abs(e.deltaY)||document.body.style.overflow==='hidden'||inner(e.target))return;
    e.preventDefault();const d=e.deltaMode===1?e.deltaY*18:e.deltaMode===2?e.deltaY*innerHeight:e.deltaY;
    if(!raf)tgt=cur=scrollY;tgt=Math.max(0,Math.min(max(),tgt+d));if(!raf)raf=requestAnimationFrame(step)},{passive:false});
  addEventListener('scroll',()=>{if(!raf){tgt=cur=scrollY}},{passive:true});
  /* any click, tap or key ends the glide, so a menu link or a button that scrolls the page is never cancelled by it */
  const halt=()=>{if(raf){cancelAnimationFrame(raf);raf=0}tgt=cur=scrollY};
  addEventListener('pointerdown',halt,{passive:true,capture:true});addEventListener('click',halt,{capture:true});addEventListener('keydown',halt,{capture:true})}

/* ---- reveals: [data-tk-rv] fades up, [data-tk-rv="st"] staggers its children, .rv-mask rises from a mask ---- */
/* a masked heading is clipped to nothing, so its parent is what gets watched */
const io=('IntersectionObserver' in window)&&!reduce?new IntersectionObserver(es=>es.forEach(en=>{if(!en.isIntersecting)return;const t=en.target;io.unobserve(t);
  (t._tk||[t]).forEach(n=>{if(n.dataset.tkRv==='st')[...n.children].forEach((c,i)=>c.style.setProperty('--rd',(i*70)+'ms'));requestAnimationFrame(()=>n.classList.add('on'))})}),{threshold:.14,rootMargin:'0px 0px -6% 0px'}):null;
const watch=n=>{if(!n)return;if(!io){n.classList.add('on');return}
  if(n.classList.contains('rv-mask')&&n.parentElement){const t=n.parentElement;(t._tk=t._tk||[]).push(n);io.observe(t)}else{(n._tk=n._tk||[]).push(n);io.observe(n)}};
window.TKFLOW={watch,reduce};
document.querySelectorAll('[data-tk-rv],.rv-mask').forEach(watch);

/* ---- magnetic primary buttons ---- */
if(!reduce&&fine)document.querySelectorAll('[data-mag]').forEach(b=>{
  b.addEventListener('pointermove',e=>{const r=b.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)/r.width,y=(e.clientY-r.top-r.height/2)/r.height;
    b.style.translate=(x*10).toFixed(1)+'px '+(y*8).toFixed(1)+'px'});
  b.addEventListener('pointerleave',()=>{b.style.translate=''})});

/* ---- leaving for another page: native view transition where supported, a short fade otherwise ---- */
if(!reduce&&!('onpagereveal' in window)){
  document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    if(a.target&&a.target!=='_self')return;let u;try{u=new URL(a.href,location.href)}catch(_){return}
    if(u.origin!==location.origin||!/\.html$/.test(u.pathname)||(u.pathname===location.pathname&&u.hash))return;
    e.preventDefault();root.classList.add('leaving');setTimeout(()=>{location.href=u.href},300)});
  addEventListener('pageshow',()=>root.classList.remove('leaving'))}
})();

/* ---- header v16: once you reach the sections the bar condenses to the chair mark and simple icons; hover or focus shows the name ---- */
(()=>{const hd=document.querySelector('.hd');if(!hd)return;const wrap=hd.querySelector('.wrap');if(!wrap)return;
  const I={
    packages:'<path d="M4 9h16v11H4z"/><path d="M3 6h18v3H3z"/><path d="M12 6v14"/><path d="M12 6c-1.6-2.6-5-3-5-.9C7 6 9.5 6 12 6Zm0 0c1.6-2.6 5-3 5-.9C17 6 14.5 6 12 6Z"/>',
    providers:'<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="3.25"/>',
    message:'<path d="M12 20s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7.6 4.2 4.2 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"/>',
    plan:'<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M9.2 14.6l1.9 1.8 3.8-3.8"/>'};
  const svg=k=>'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'+I[k]+'</svg>';
  const key=a=>{const h=(a.dataset.to||a.getAttribute('href')||'');return /packages/.test(h)?'packages':/providers/.test(h)?'providers':/message/.test(h)?'message':null};
  const label=(a,k)=>{if(a.querySelector('.lb'))return;const lb=document.createElement('span');lb.className='lb';
    [...a.childNodes].forEach(n=>{if(n.nodeType===3||(n.nodeType===1&&n.tagName!=='svg'&&n.tagName!=='SVG'))lb.appendChild(n)});
    a.insertAdjacentHTML('afterbegin',svg(k));a.appendChild(lb)};
  hd.querySelectorAll('nav a').forEach(a=>{const k=key(a);if(k){label(a,k);a.dataset.sec=k}});
  const cta=hd.querySelector('.act .btn');if(cta)label(cta,'plan');
  const home=wrap.querySelector('a:first-child');if(home&&!home.querySelector('.mark'))home.insertAdjacentHTML('beforeend','<span class="mark" aria-hidden="true"></span>');
  const hero=document.querySelector('.hero');let tick=false;
  const upd=()=>{tick=false;const lim=hero?Math.max(120,hero.getBoundingClientRect().bottom+scrollY-140):120;hd.classList.toggle('cp',scrollY>lim)};
  addEventListener('scroll',()=>{if(!tick){tick=true;requestAnimationFrame(upd)}},{passive:true});addEventListener('resize',upd);upd();
  /* the section you are reading is marked in the bar */
  const secs=['packages','providers','message'].map(id=>document.getElementById(id)).filter(Boolean);
  if(secs.length&&'IntersectionObserver' in window){const seen=new Map();
    const io=new IntersectionObserver(es=>{es.forEach(e=>seen.set(e.target.id,e.isIntersecting?e.intersectionRect.height:0));
      let best=null,bh=0;seen.forEach((h,id)=>{if(h>bh){bh=h;best=id}});
      hd.querySelectorAll('nav a[data-sec]').forEach(a=>a.classList.toggle('here',a.dataset.sec===best&&bh>0))},{threshold:[0,.15,.3,.5,.75,1]});
    secs.forEach(s=>io.observe(s))}
})();
