import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowLeft, ArrowRight, ImageOff, MapPin, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Overlay, OverlayBar } from "@/components/tekillah/overlay/Overlay";
import { V2, type Deal } from "@/data/tklhCatalog.v2";
import { isLine } from "@/lib/packageDeals";
import { DEFAULT_EVENT, num } from "@/lib/tklhPackages";
import { ESSENTIALS_HEAD, FEATURED_LABEL, FEATURED_TIER, PACKAGE_NAMES, SECTION_TITLES, VENUE_LINE_EN, extrasHead, splitLine } from "@/design/packageNames";
import { lookByName, lookLineName, looksOf } from "@/design/decorLooks";
import { DEFAULT_DESIGN, designSummary, type PieceDesign } from "@/lib/decor/pieces";
import { usePackage } from "./PackageContext";
import "@/styles/studio-pieces.css";
import { useOrder } from "@/components/tekillah/store/OrderContext";
import { DecorLookView } from "./DecorLookView";
import { LINE_ICONS, guestsText } from "./PackagesStage";

/** Designs saved in «صمّم تنسيقك» for a package, kept for this visit only (nothing is stored until the package goes into the order). */
const savedDesigns = new Map<string, PieceDesign>();

/** The package window: what the package holds on one side, its decor look (or the venue for men's packages) on the other. Prices are read from the price file as they are. */
export function PackageWindow({ deal, onClose }: { deal: Deal | null; onClose: () => void }) {
  const { i18n } = useTranslation(); const ar = i18n.language?.startsWith("ar") ?? true; const tx = (a: string, e: string) => (ar ? a : e);
  const { openDeal } = usePackage(); const { addPackage, openStudio, lineOf } = useOrder();
  const [, redraw] = useState(0);
  const own = deal ? lookByName(deal.lines.filter(isLine).find(l => l.look)?.look) : null;
  const [lookId, setLookId] = useState<string | null>(null);
  useEffect(() => { setLookId(own?.id ?? null); }, [deal?.key]);
  const sar = tx("ر.س", "SAR"); const Arrow = ar ? ArrowLeft : ArrowRight;
  // «احجز الباقة»: the package goes into the order as one line (with the look chosen here) and the order drawer opens. /package/:tier still shows the same package.
  const looks = deal ? looksOf(deal.section) : []; const look = looks.find(l => l.id === lookId) ?? own;
  // a design belongs to the look it was made for: another look starts from that look's own pieces
  const kept = deal ? savedDesigns.get(deal.key) ?? lineOf(`pkg:${deal.key}`)?.studio : undefined;
  const design = kept && look && kept.look === look.id ? kept : null;
  const book = (d: Deal) => { openDeal(d.tier, d.section); onClose(); addPackage(d, look?.id ?? null, design); };
  const name = deal ? PACKAGE_NAMES[deal.tier] : PACKAGE_NAMES.basic;
  const date = new Intl.DateTimeFormat(ar ? "ar-u-ca-gregory-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${DEFAULT_EVENT.date}T00:00:00Z`));
  let heads = 0;
  return <Overlay open={!!deal} onClose={onClose} overlayClassName="pkg-modal-overlay" className={`pkg-scope pkm${look ? "" : " plain"}`} dir={ar ? "rtl" : "ltr"}>{deal && <>
    <Dialog.Close asChild><Button size="icon" variant="ghost" className="pkm-x" aria-label={tx("إغلاق الباقة", "Close package")}><X /></Button></Dialog.Close>
    <div className="pkm-media">{look
      ? <DecorLookView look={look} looks={looks} onPick={setLookId} ar={ar} saved={design ? designSummary(design)[ar ? 0 : 1] : null}
          onStudio={pieces => openStudio({ src: "pkg", pkName: name, design: design ?? { ...DEFAULT_DESIGN, base: { ...DEFAULT_DESIGN.base }, ids: { ...pieces }, look: look.id },
            onSave: d => { savedDesigns.set(deal.key, { ...d, look: look.id }); redraw(n => n + 1); } })} />
      : <div className="pkm-venue"><ImageOff aria-hidden="true" /><span>{tx("الصور الحقيقية قريبًا", "Real photos coming soon")}</span></div>}</div>
    <div className="pkm-info">
      <span className="pkm-kicker">{tx(...SECTION_TITLES[deal.section])}</span>
      <Dialog.Title className="pkm-title">{tx(...name)}{deal.tier === FEATURED_TIER && <span className="pkm-pick">{tx(...FEATURED_LABEL)}</span>}</Dialog.Title>
      <Dialog.Description className="pkm-venue-line"><MapPin size={16} aria-hidden="true" />{tx(V2.venueLine, VENUE_LINE_EN)}</Dialog.Description>
      <ul className="pkm-lines">{deal.lines.map((l, i) => {
        if (!isLine(l)) { const head = heads++ === 0 ? ESSENTIALS_HEAD : extrasHead(name); return <li key={i} className="pkm-head"><h3>{tx(...head)}</h3><span>{tx(l.sub, l.subEn)}</span></li>; }
        const Icon = LINE_ICONS[l.lab] ?? Sparkles; const text = splitLine(tx(l.name, l.nameEn));
        const title = l.look && look ? tx(...lookLineName(look)) : text.name;
        return <li key={i} className={`pkm-line${l.extra ? " extra" : ""}`}><Icon className="pkm-line-icon" aria-hidden="true" />
          <div><span className="pkm-lab">{tx(l.lab, l.labEn)}{l.upgraded && <em>{tx("مطوّر", "Upgraded")}</em>}</span><p>{title}</p>{text.detail && <small>{text.detail}</small>}</div>
          <strong>{num(l.price)} <small>{sar}</small></strong></li>; })}</ul>
      <p className="pkm-note">{tx("أسعار مبدئية · العشاء طبخ بس والذبايح على العميل · الصور الحقيقية للخدمات قريبًا", "Preliminary prices · dinner is cooking only and the sheep are on the customer · real service photos coming soon")}</p>
    </div>
    <OverlayBar className="pkm-foot">
      <div className="pkm-total"><small>{tx("تبدأ من", "Starts from")} · {guestsText(deal.section, ar)} · {date}</small><strong>{num(deal.total)} <small>{sar}</small></strong><span>{tx(`${num(deal.perGuest)} ريال للضيف`, `SAR ${num(deal.perGuest)} per guest`)}</span></div>
      <p className="pkm-compare">{tx("لو حجزتها خدمات منفصلة (بعد خصم 10%):", "Booked as separate services (after the 10% discount):")} <s>{num(deal.separate)}</s> · {tx("الباقة توفر عليك", "The package saves you")} <b>{num(deal.saving)} {sar}</b></p>
      <Button className="pkm-book" onClick={() => book(deal)}>{tx("احجز الباقة", "Book this package")} <Arrow /></Button>
    </OverlayBar>
  </>}</Overlay>;
}
