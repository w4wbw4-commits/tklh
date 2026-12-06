import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowLeft, ArrowRight, ImageOff, MapPin, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { V2, type Deal } from "@/data/tklhCatalog.v2";
import { SECTIONS, dealLines, dealsOf, isLine, type Section } from "@/lib/packageDeals";
import { num } from "@/lib/tklhPackages";
import { usePackage } from "./PackageContext";
import "@/styles/packages.css";
import "@/styles/packages-stage.css";

const SECTION_NAMES: Record<Section, [string, string]> = { men: ["الرجال", "Men"], women: ["النساء", "Women"], both: ["القسمين", "Both sections"] };
const SECTION_TITLES: Record<Section, [string, string]> = { men: ["باقة جاهزة في الرياض · قسم الرجال", "Ready package in Riyadh · men's section"], women: ["باقة جاهزة في الرياض · قسم النساء", "Ready package in Riyadh · women's section"], both: ["باقة جاهزة في الرياض · القسمين", "Ready package in Riyadh · both sections"] };
const GUESTS: Record<Section, [string, string]> = { men: ["100 رجل", "100 men"], women: ["100 امرأة", "100 women"], both: ["100 رجل و100 امرأة", "100 men and 100 women"] };
const PICK: Deal["tier"] = "tklh";

/** Homepage packages stage: 3 sections × الباقة 1 · 2 · 3 from the approved price file. A package opens in a dialog; booking continues on /package/:tier. */
export function PackagesStage() {
  const { i18n } = useTranslation(); const ar = i18n.language?.startsWith("ar") ?? true; const tx = (a: string, e: string) => (ar ? a : e);
  const navigate = useNavigate(); const { openDeal } = usePackage();
  const [section, setSection] = useState<Section>("both"); const [open, setOpen] = useState<Deal | null>(null); const opener = useRef<HTMLElement | null>(null);
  // Focus goes back to the button that opened the package once the dialog is gone.
  const close = () => { setOpen(null); const el = opener.current; if (el) setTimeout(() => el.focus(), 0); };
  const sar = tx("ر.س", "SAR"); const Arrow = ar ? ArrowLeft : ArrowRight;
  const packageName = (d: Deal) => tx(d.name, `Package ${d.name.replace(/\D/g, "")}`);
  const book = (d: Deal) => { openDeal(d.tier, d.section); setOpen(null); navigate(`/package/${d.tier}`); };
  const onTabKey = (e: React.KeyboardEvent) => { const step = e.key === "ArrowLeft" ? (ar ? 1 : -1) : e.key === "ArrowRight" ? (ar ? -1 : 1) : 0; if (!step) return; e.preventDefault(); const next = SECTIONS[(SECTIONS.indexOf(section) + step + SECTIONS.length) % SECTIONS.length]; setSection(next); document.getElementById(`pkg-tab-${next}`)?.focus(); };
  return <section className="pkg-scope pkg-home pkg-stage" id="tklh-packages" dir={ar ? "rtl" : "ltr"}><div className="pkg-container">
    <header className="pkg-section-heading"><span className="pkg-kicker">TKLH · PACKAGES</span><h2>{tx("اختر باقتك وحنا لك تكله!", "Pick your package and leave it to TKLH!")}</h2><p>{tx("قاعة، تنسيق، عشاء، ضيافة، تصوير وفرقة في باقة وحدة. افتح أي باقة وشوف كل خدمة بصورتها وسعرها، وبدّل اللي تبيه.", "Venue, decor, dinner, hospitality, photography and a band in one package. Open any package to see each service with its price, and swap what you like.")}</p><small>{tx(V2.basis, "100 guests per section, a Thursday, Amsiyat Ahla Al-Layali Hall, venue included")}</small></header>
    <div className="pkg-stage-tabs" role="tablist" aria-label={tx("قسم الباقة", "Package section")} onKeyDown={onTabKey}>{SECTIONS.map(s => <button key={s} id={`pkg-tab-${s}`} type="button" role="tab" aria-selected={section === s} aria-controls="pkg-stage-panel" tabIndex={section === s ? 0 : -1} className={section === s ? "active" : ""} onClick={() => setSection(s)}>{tx(...SECTION_NAMES[s])}</button>)}</div>
    <div className="pkg-home-grid" id="pkg-stage-panel" role="tabpanel" aria-labelledby={`pkg-tab-${section}`}>{dealsOf(section).map(d => { const pick = d.tier === PICK; const labs = [...new Set(dealLines(d).map(l => tx(l.lab, l.labEn)))];
      return <article key={d.key} className={`pkg-home-card pkg-stage-card ${pick ? "recommended" : ""}`}>{pick && <span className="pkg-ribbon">{tx("اختيار تِكله", "TKLH's pick")}</span>}
        <div className="pkg-home-card-body"><span className="pkg-kicker">{tx(...SECTION_TITLES[d.section])}</span><h3>{packageName(d)}</h3><div className="pkg-hall-line"><MapPin size={16} />{tx(V2.venueLine, "Amsiyat Ahla Al-Layali Hall · East Riyadh · or a resort of your choice")}</div><div className="pkg-chips">{labs.map(l => <span key={l}>{l}</span>)}</div>
          <div className="pkg-card-total"><small>{tx("تبدأ من", "Starts from")} · {tx(...GUESTS[d.section])}</small><div><strong>{num(d.total)}</strong><span>{sar}</span></div></div>
          <Button variant="ghost" className={pick ? "pkg-open featured" : "pkg-open"} aria-label={`${tx("افتح الباقة", "Open package")}: ${packageName(d)} · ${tx(...SECTION_NAMES[d.section])}`} onClick={e => { opener.current = e.currentTarget; setOpen(d); }}>{tx("افتح الباقة", "Open package")} <Arrow /></Button></div>
      </article>; })}</div>
    <Dialog.Root open={!!open} onOpenChange={o => { if (!o) close(); }}><Dialog.Portal><Dialog.Overlay className="pkg-modal-overlay" />{open && <Dialog.Content className="pkg-scope pkg-deal" dir={ar ? "rtl" : "ltr"} onCloseAutoFocus={e => e.preventDefault()}>
      <header className="pkg-sheet-header"><span className="pkg-kicker">{tx(...SECTION_TITLES[open.section])}</span><Dialog.Title>{packageName(open)}{open.tier === PICK && <span className="pkg-deal-pick">{tx("اختيار تِكله", "TKLH's pick")}</span>}</Dialog.Title><Dialog.Description>{tx(V2.basis, "100 guests per section, a Thursday, Amsiyat Ahla Al-Layali Hall, venue included")}</Dialog.Description><Dialog.Close asChild><Button size="icon" variant="ghost" className="pkg-sheet-close" aria-label={tx("إغلاق الباقة", "Close package")}><X /></Button></Dialog.Close></header>
      <div className="pkg-sheet-scroll">
        <div className="pkg-deal-venue"><div className="pkg-deal-venue-photo"><ImageOff aria-hidden="true" /><span>{tx("الصور الحقيقية قريبًا", "Real photos coming soon")}</span></div><p><MapPin size={16} aria-hidden="true" />{tx(V2.venueLine, "Amsiyat Ahla Al-Layali Hall · East Riyadh · or a resort of your choice")}</p></div>
        <ul className="pkg-deal-lines">{open.lines.map((l, i) => isLine(l)
          ? <li key={i} className="pkg-deal-line"><div><span className="pkg-deal-lab">{tx(l.lab, l.labEn)}{l.upgraded && <em>{tx("مطوّر", "Upgraded")}</em>}</span><p>{tx(l.name, l.nameEn)}</p></div><strong>{num(l.price)} <small>{sar}</small></strong></li>
          : <li key={i} className="pkg-deal-head"><h3>{tx(l.head, l.headEn)}</h3><span>{tx(l.sub, l.subEn)}</span></li>)}</ul>
      </div>
      <footer className="pkg-deal-footer"><div className="pkg-deal-total"><small>{tx("تبدأ من", "Starts from")} · {tx(...GUESTS[open.section])}</small><strong>{num(open.total)} <small>{sar}</small></strong><span className="pkg-deal-guest">{tx(`${num(open.perGuest)} ريال للضيف`, `SAR ${num(open.perGuest)} per guest`)}</span></div>
        <p className="pkg-deal-compare">{tx("لو حجزتها خدمات منفصلة (بعد خصم 10%):", "Booked as separate services (after the 10% discount):")} <b>{num(open.separate)} {sar}</b> · {tx("الباقة توفر عليك", "The package saves you")} <b>{num(open.saving)} {sar}</b></p>
        <Button className="pkg-deal-book" onClick={() => book(open)}>{tx("احجز الباقة", "Book the package")} <Arrow /></Button></footer>
    </Dialog.Content>}</Dialog.Portal></Dialog.Root>
  </div></section>;
}
