import { useEffect, useRef, useState } from "react";
import { catalogImg } from "@/design/images";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, ArrowLeft, MapPin, Images, Utensils, Coffee, Camera, Music, Car, Flower2, Building2, Volume2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SEO } from "@/components/SEO";
import { assetUrl, CATALOG } from "@/data/tklhCatalog";
import { TIERS, TIER_NAMES, ORDER, SERVICE_NAMES, SVC_SLOTS, grand, venueState, svcTotal, svcLabel, slotLine, galleryImages, num, deposit, weekdaySaving, dateLabel, whatsappUrl, paymentSchedule, type Tier, type Service, type GalleryImage, type PackageState } from "@/lib/tklhPackages";
import { usePackage } from "@/components/tekillah/packages/PackageContext";
import { PackageGallery, TempPhotoDot } from "@/components/tekillah/packages/PackageGallery";
import { ServiceSheet, Stepper } from "@/components/tekillah/packages/ServiceSheet";
import { PackageRequest } from "@/components/tekillah/packages/PackageRequest";
import { DecorSummary } from "@/components/tekillah/decor/DecorChoice";
import { resolveSlug } from "@/lib/packageDeals";
import { L } from "@/i18n/bilingual";
import "@/styles/packages.css";
import { UnderstandingStrip, BudgetBadge } from "@/components/tekillah/packages/UnderstandingStrip";

const ICONS = { hall: Building2, decor: Flower2, dinner: Utensils, hosp: Coffee, photo: Camera, band: Music, sound: Volume2, cars: Car };
const NOTICE = "الأسعار مبدئية. نأكد التوفر مع القاعة والمزودين خلال 24 ساعة، وما يندفع العربون إلا بعد التأكيد.";
interface Receipt { name: string; ticket: string; state: PackageState; tier: Tier }

export default function PackageDetail() {
  const params = useParams(); const navigate = useNavigate(); const { tier, state, setState, selectTier, openDeal, changeEvent, preview } = usePackage();
  // Old slugs (basic, tklh, premium) keep working; a package key from the price file opens that package, then lands on its tier slug.
  const slug = resolveSlug(params.tier); const validTier = !!slug;
  useEffect(() => { if (!slug) return; if (slug.section) { openDeal(slug.tier, slug.section); navigate(`/package/${slug.tier}`, { replace: true }); } else selectTier(slug.tier); }, [params.tier]); // eslint-disable-line react-hooks/exhaustive-deps
  const [service, setService] = useState<Service | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const requested = searchParams.get("service");
    if (requested && ORDER.includes(requested as Service)) {
      setService(requested as Service);
      const next = new URLSearchParams(searchParams);
      next.delete("service");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [lightbox, setLightbox] = useState<{ images: GalleryImage[]; start: number } | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  // "طلب عرض سعر" from the kosha studio lands here with ?request=1 and opens the existing request form
  const [quoteAsked, setQuoteAsked] = useState(false);
  useEffect(() => {
    if (searchParams.get("request") !== "1") return;
    setService(null); setQuoteAsked(true);
    const next = new URLSearchParams(searchParams); next.delete("request"); setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const total = grand(state); const lastTotal = useRef(total); const [difference, setDifference] = useState(0);
  useEffect(() => { setDifference(total - lastTotal.current); lastTotal.current = total; const timer = setTimeout(() => setDifference(0), 2200); return () => clearTimeout(timer); }, [total]);
  const images = galleryImages(state); const hall = CATALOG.venues.find(v => v.id === state.selections.hall); const recommendation = preview(tier).selections; const saving = weekdaySaving(state);
  const openGallery = (images: GalleryImage[], start: number) => setLightbox({ images, start });
  const hallInvalid = state.services.includes("hall") && (!hall || !venueState(hall, state.event).ok);
  const confirm = () => { if (!hallInvalid && total > 0) setRequestOpen(true); };
  useEffect(() => { if (quoteAsked) { setQuoteAsked(false); confirm(); } }, [quoteAsked]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!validTier) return <main className="pkg-scope pkg-page" dir="rtl"><h1>الباقة غير موجودة</h1><Button asChild><Link to="/#tklh-packages">كل الباقات</Link></Button></main>;
  if (receipt) { const amount = grand(receipt.state); const payments = paymentSchedule(amount); const steps = ["استلمنا", "نأكد التوفر خلال 24 ساعة", "العقد والعربون", "التجهيز والمتابعة", "ليلتك"];
    return <main className="pkg-scope pkg-page" dir="rtl"><SEO title="وصلنا طلب باقتك — تكله" description="متابعة طلب باقة تكله وتأكيد التوفر" /><div className="pkg-receipt pkg-container"><span className="pkg-kicker">TKLH · {receipt.ticket}</span><h1>وصلتنا باقتك يا {receipt.name}</h1><p>رقم طلبك <strong dir="ltr">{receipt.ticket}</strong></p><ol className="pkg-request-timeline">{steps.map((step, i) => <li key={step} className={i === 0 ? "done" : i === 1 ? "current" : ""}><span>{i === 0 ? <Check /> : i + 1}</span><strong>{step}</strong></li>)}</ol>{receipt.state.selections.studio && <div className="decor-receipt-note"><Check /> تصوّرك وصل المنسق</div>}{receipt.state.selections.decorCall && <div className="decor-receipt-note">مكالمة التنسيق · {receipt.state.selections.decorCall.slot}</div>}<h2>جدول الدفعات</h2><div className="pkg-payments"><div><span>العربون بعد التأكيد</span><strong>{num(payments.first)} ر.س</strong></div><div><span>قبل شهر · 60% من الباقي</span><strong>{num(payments.month)} ر.س</strong></div><div><span>قبل أسبوع · الدفعة الأخيرة</span><strong>{num(payments.week)} ر.س</strong></div></div><p>{NOTICE}</p><Button asChild><a href={whatsappUrl(receipt.tier, receipt.state, receipt.ticket)} target="_blank" rel="noreferrer">تواصل مع منسقك <ArrowLeft /></a></Button><Button asChild variant="ghost"><Link to="/#tklh-packages">كل الباقات</Link></Button></div></main>;
  }
  return <main className="pkg-scope pkg-page" dir="rtl"><SEO title={`${TIER_NAMES[tier]} — تكله`} description="اختر خدمات باقتك وشاهد صور القاعة والتنسيق والأسعار" /><div className="pkg-container"><div className="pkg-page-top"><Button asChild variant="ghost"><Link to="/#tklh-packages"><ArrowRight />كل الباقات</Link></Button><nav className="pkg-tier-tabs" aria-label="مستويات الباقات">{TIERS.map(t => <Button key={t} asChild variant="ghost" className={tier === t ? "active" : ""}><Link to={`/package/${t}`} onClick={() => selectTier(t)}><span>{TIER_NAMES[t]}</span><small>{num(grand(preview(t)))} ر.س</small></Link></Button>)}</nav></div>
    <div className="pkg-mosaic">{images.slice(0, 5).map((image, i) => <Button key={image.path} variant="ghost" className={`pkg-mosaic-item item-${i}`} onClick={() => openGallery(images, i)} aria-label={`عرض ${image.title}`}><img {...catalogImg(image.path, "card", true)} alt={image.title} />{image.temp && <TempPhotoDot />}{i === 4 && images.length > 5 && <span className="pkg-more-photos">+{images.length - 5} صور</span>}</Button>)}{images.length > 0 && <Button className="pkg-all-photos" variant="secondary" onClick={() => openGallery(images, 0)}><Images />كل الصور ({images.length})</Button>}</div>
    <div className="pkg-detail-layout"><div className="pkg-detail-main"><div className="pkg-title-row"><div><span className="pkg-kicker">{state.modified ? "باقتك" : "باقة"}</span><h1>{TIER_NAMES[tier]}</h1></div>{state.modified ? <span className="pkg-outlined-badge">معدلة من {TIER_NAMES[tier]}</span> : tier === "tklh" && <span className="pkg-pick-badge">اخترناها لك</span>}</div><p className="pkg-hall-line"><MapPin />{hall ? `${hall.name} · ${hall.area} · ${hall.type}` : "لا توجد قاعة تناسب العدد والتاريخ. غيّر التفاصيل أو تواصل معنا."}</p>
      <div className="pkg-quick-editor"><label>التاريخ<input aria-label="تاريخ المناسبة" type="date" value={state.event.date} onChange={e => { if (e.target.value) changeEvent({ date: e.target.value }); }} /></label><div><label>عدد الرجال</label><Stepper label="عدد الرجال" step={10} value={state.event.men} onChange={n => changeEvent({ men: n })} /></div><div><label>عدد النساء</label><Stepper label="عدد النساء" step={10} value={state.event.women} onChange={n => changeEvent({ women: n })} /></div></div>
      {saving && <div className="pkg-saving"><p>لو خليتها <strong>{dateLabel(saving.date)}</strong> توفر <strong>{num(saving.saving)} ر.س</strong> في {saving.venue}</p><Button variant="ghost" onClick={() => changeEvent({ date: saving.date })}>انقلها لـ {dateLabel(saving.date)} <ArrowLeft /></Button></div>}
      <UnderstandingStrip /><header className="pkg-services-heading"><h2>خدمات باقتك</h2><p>ادخل أي خدمة وشوف خياراتها وفرق السعر</p></header><div className="pkg-service-grid">{ORDER.filter(s => state.services.includes(s)).map(svc => { const Icon = ICONS[svc]; const sl = svc === "hall" ? "hall" : svc === "decor" ? "kosha" : svc === "hosp" ? "vip" : svc === "cars" ? "car" : null; const photo = sl ? slotLine(sl, state) : null; const names = svcLabel(svc, state); const recommended = SVC_SLOTS[svc].every(sl => state.selections[sl] === recommendation[sl]); return <Button variant="ghost" className="pkg-service-card" key={svc} onClick={() => setService(svc)}><div className="pkg-service-photo">{photo?.img ? <><img {...catalogImg(photo.img, "card")} alt={SERVICE_NAMES[svc]} />{photo.temp && <TempPhotoDot />}</> : photo?.gallery ? <img src={photo.gallery[0]} alt={photo.name} loading="lazy" decoding="async" width={1000} height={750} /> : <><Icon />{photo?.pending && <small className="pkg-pending">{photo.pending === "car" ? L("صور السيارة قريبًا", "Car photos coming soon") : L("الصور الحقيقية قريبًا", "Real photos coming soon")}</small>}</>}{recommended && <span className="pkg-pick-badge">اخترناه لك</span>}{svc === "decor" && state.selections.studio && <span className="decor-saved-badge">تصوّرك محفوظ</span>}</div><div className="pkg-service-body"><h3>{SERVICE_NAMES[svc]}</h3><p>{names || (svc === "hosp" ? "قهوجي · قهوجية · ضيافة وخدمة" : svc === "cars" ? "بالتنسيق مع تكله" : "بدون")}</p><div><strong>{num(svcTotal(svc, state))} ر.س</strong><span>الخيارات ←</span></div></div></Button>; })}</div><div className="pkg-add-services"><h3>تبي تضيف خدمة؟</h3>{ORDER.filter(s => !state.services.includes(s)).map(s => <Button key={s} variant="outline" size="sm" onClick={() => { setState(p => ({ ...p, services: [...p.services, s], modified: true })); setService(s); }}>+ {SERVICE_NAMES[s]}</Button>)}{state.services.length === ORDER.length && <span>كل الخدمات مضافة</span>}</div>
    </div><aside className="pkg-summary"><span className="pkg-kicker">{state.modified ? "باقتك" : "باقة"}</span><h2>{TIER_NAMES[tier]}</h2><p>{hall?.name ?? "بدون قاعة"} · {dateLabel(state.event.date)}</p><div className="pkg-summary-photos">{["entrance", "table", "kosha"].map(sl => { const item = CATALOG.decor.find(x => x.id === state.selections[sl as "entrance" | "table" | "kosha"]); return item?.img && <img key={sl} {...catalogImg(item.img, "thumb")} alt={item.desc} />; })}</div><dl>{ORDER.filter(s => state.services.includes(s)).map(s => <div key={s}><dt>{s === "cars" && slotLine("car", state)?.thumb && <img className="pkg-line-thumb" src={slotLine("car", state)?.thumb} alt="" loading="lazy" decoding="async" width={240} height={180} />}{SERVICE_NAMES[s]}</dt><dd>{num(svcTotal(s, state))} ر.س</dd></div>)}</dl><DecorSummary /><BudgetBadge state={state} /><div className="pkg-summary-total"><small>الإجمالي المبدئي</small><strong>{num(total)} <span>ر.س</span></strong>{difference !== 0 && <span key={total} className={`pkg-total-delta ${difference > 0 ? "higher" : "lower"}`} dir="ltr">{difference > 0 ? "+" : "−"}{num(Math.abs(difference))}</span>}<p>{num(total / Math.max(1, state.event.men + state.event.women))} ر.س للضيف · العربون {num(deposit(total))} ر.س بعد التأكيد</p></div><Button className="pkg-confirm" onClick={confirm} disabled={total <= 0 || state.event.men + state.event.women === 0 || hallInvalid}>ثبّت باقتك <ArrowLeft /></Button><Button asChild variant="ghost" className="pkg-summary-link"><a href={whatsappUrl(tier, state)} target="_blank" rel="noreferrer">اسأل منسق تكله على الواتساب</a></Button><Button asChild variant="link" className="pkg-summary-link"><Link to="/planner">عدّل بالتفصيل في المعالج</Link></Button><p className="pkg-notice">{NOTICE}</p></aside></div>
    <div className="pkg-mobile-bar"><div><small>الإجمالي المبدئي</small><strong>{num(total)} ر.س</strong>{difference !== 0 && <span className="pkg-mobile-delta" dir="ltr">{difference > 0 ? "+" : "−"}{num(Math.abs(difference))}</span>}</div><Button onClick={confirm} disabled={total <= 0 || state.event.men + state.event.women === 0 || hallInvalid}>ثبّت باقتك <ArrowLeft /></Button></div>
    <ServiceSheet service={service} onClose={() => setService(null)} openGallery={openGallery} /><PackageGallery images={lightbox?.images ?? []} start={lightbox?.start ?? null} onClose={() => setLightbox(null)} /><PackageRequest open={requestOpen} onClose={() => setRequestOpen(false)} onSuccess={(name, ticket) => { setReceipt({ name, ticket, state: structuredClone(state), tier }); setRequestOpen(false); setState(p => ({ ...p, selections: { ...p.selections, decorCall: undefined } })); window.scrollTo(0, 0); }} />
  </div></main>;
}