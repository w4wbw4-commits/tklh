import { Link } from "react-router-dom";
import { catalogImg } from "@/design/images";
import { Image as ImageIcon, MapPin, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CATALOG, assetUrl } from "@/data/tklhCatalog";
import { TIERS, TIER_NAMES, TIER_DESCRIPTIONS, createPackage, grand, num, slotLine, dateLabel } from "@/lib/tklhPackages";
import { usePackage } from "./PackageContext";
import { TempPhotoDot } from "./PackageGallery";
import "@/styles/packages.css";
import { UnderstandingStrip, BudgetBadge } from "./UnderstandingStrip";

export function HomePackages() {
  const { state, selectTier, preview } = usePackage();
  return <section className="pkg-scope pkg-home" id="tklh-packages" dir="rtl"><div className="pkg-container"><header className="pkg-section-heading"><span className="pkg-kicker">TKLH · PACKAGES</span><h2>اختر باقتك وحنا لك تكله!</h2><p>قاعة، تنسيق، عشاء، ضيافة، تصوير وفرقة في باقة وحدة. افتح أي باقة وشوف كل خدمة بصورتها وسعرها، وبدّل اللي تبيه.</p><small>الأسعار محسوبة لـ <strong>{num(state.event.men)}</strong> رجل و<strong>{num(state.event.women)}</strong> امرأة · <strong>{dateLabel(state.event.date)}</strong> · تقدر تغيّرها داخل الباقة</small></header>
    <UnderstandingStrip /><div className="pkg-home-grid">{TIERS.map(tier => { const p = preview(tier); const total = grand(p); const hall = CATALOG.venues.find(v => v.id === p.selections.hall); const selected = tier === "tklh"; const collage = [{ label: "المدخل", path: slotLine("entrance", p)?.img }, { label: "القاعة", path: hall?.photos[0], hall: true }, { label: "الكوشة", path: slotLine("kosha", p)?.img }];
      const chips = ["قاعة", "تنسيق", "عشاء", "ضيافة", tier === "tklh" ? "تصوير + درون" : "تصوير", ...(p.selections.band ? ["فرقة"] : []), "DJ", ...(p.selections.terrace ? ["تعليقة سقف"] : []), ...(p.selections.vip ? ["طاولات VIP"] : []), ...(p.selections._ex.zaffa ? ["كشاف وبخار"] : [])];
      return <article key={tier} className={`pkg-home-card ${selected ? "recommended" : ""}`}>{selected && <span className="pkg-ribbon">اخترناها لك</span>}<div className="pkg-collage">{collage.map(img => <div className="pkg-collage-image" key={img.label}>{img.path ? <img {...catalogImg(img.path, "card")} alt={`${img.label} · باقة ${TIER_NAMES[tier]}`} /> : <MapPin />}<span className="pkg-image-label">{img.label}</span>{img.hall && <><TempPhotoDot /><span className="pkg-photo-count"><ImageIcon size={14} />{hall?.photos.length ?? 0}</span></>}</div>)}</div>
        <div className="pkg-home-card-body"><span className="pkg-kicker">باقة</span><h3>{TIER_NAMES[tier]}</h3><p>{TIER_DESCRIPTIONS[tier]}</p><div className="pkg-hall-line"><MapPin size={16} />{hall ? `${hall.name} · ${hall.area}` : "لا توجد قاعة مناسبة للعدد"}</div><div className="pkg-chips">{chips.map(chip => <span key={chip}>{chip}</span>)}</div><BudgetBadge state={p} /><div className="pkg-card-total"><small>الإجمالي المبدئي</small><div><strong>{num(total)}</strong><span>ر.س</span></div><small>{num(total / Math.max(1, state.event.men + state.event.women))} ر.س للضيف</small></div><Button asChild variant="ghost" className={selected ? "pkg-open featured" : "pkg-open"}><Link to={`/package/${tier}`} onClick={() => selectTier(tier)}>افتح الباقة <ArrowLeft /></Link></Button></div>
      </article>;
    })}</div>
  </div></section>;
}