import { useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Building2, Camera, Car, Coffee, Flame, Flower2, Music, Smartphone, Sparkles, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { V2, type Deal } from "@/data/tklhCatalog.v2";
import { SECTIONS, dealLines, dealsOf, type Section } from "@/lib/packageDeals";
import { DEFAULT_EVENT, num } from "@/lib/tklhPackages";
import { tabRow } from "@/components/tekillah/overlay/tabRow";
import { FEATURED_LABEL, FEATURED_TIER, PACKAGE_NAMES, SECTION_NAMES, VENUE_EN } from "@/design/packageNames";
import { STAGE_CARDS, lookByName, lookImage, type StageSpot } from "@/design/decorLooks";
import { PackageWindow } from "./PackageWindow";
import "@/styles/packages.css";
import "@/styles/packages-stage.css";
import "@/styles/stage.css";

export const LINE_ICONS: Record<string, LucideIcon> = { "المكان": Building2, "الضيافة": Coffee, "العشاء": UtensilsCrossed, "التصوير": Camera, "التنسيق": Flower2, "الفرقة": Music, "سيارة العريس": Car, "البخور والعود": Flame, "الزفة": Sparkles, "المحتوى": Smartphone };
const VENUE = V2.venues.find(v => v.id === "amsiya") ?? V2.venues[0];

/** Guests the package prices are worked out for today (the project's own basis, per section). */
export function guestsText(section: Section, ar: boolean) {
  const men = ar ? `${num(DEFAULT_EVENT.men)} رجل` : `${num(DEFAULT_EVENT.men)} men`;
  const women = ar ? `${num(DEFAULT_EVENT.women)} امرأة` : `${num(DEFAULT_EVENT.women)} women`;
  return section === "men" ? men : section === "women" ? women : ar ? `${men} و${women}` : `${men} and ${women}`;
}

/** Homepage packages stage: 3 sections × الباقة 1 · 2 · 3 from the approved price file, each on a hand-held card. A card opens the package window. */
export function PackagesStage() {
  const { i18n } = useTranslation(); const ar = i18n.language?.startsWith("ar") ?? true; const tx = (a: string, e: string) => (ar ? a : e);
  const [section, setSection] = useState<Section>("both"); const [open, setOpen] = useState<Deal | null>(null);
  const sar = tx("ر.س", "SAR");
  const tabs = tabRow<Section>({ ids: SECTIONS as readonly Section[], value: section, onChange: setSection, prefix: "pkg-tab", label: tx("قسم الباقة", "Package section"), panelId: "pkg-stage-panel" });
  // The photo follows the card's place on screen: the hand on the outer side holds the outer card.
  const spots: StageSpot[] = ar ? ["r", "c", "l"] : ["l", "c", "r"];
  return <section className="pkg-scope stg-wrap" id="tklh-packages" dir={ar ? "rtl" : "ltr"}>
    <div className="stg">
      <img className="stg-bg" src={`/stage/c-${section}.webp`} alt="" width={1280} height={853} loading="lazy" decoding="async" />
      <div className="pkg-container">
        <div className="pkg-section-heading stg-heading"><span className="pkg-kicker">TKLH · PACKAGES</span><h2>{tx("اختر باقتك وحنا لك تكله!", "Pick your package and leave it to TKLH!")}</h2><p>{tx("قاعة، تنسيق، عشاء، ضيافة، تصوير وفرقة في باقة وحدة. افتح أي باقة وشوف كل خدمة بصورتها وسعرها، وبدّل اللي تبيه.", "Venue, decor, dinner, hospitality, photography and a band in one package. Open any package to see each service with its price, and swap what you like.")}</p><small>{tx(V2.basis, "100 guests per section, a Thursday, Amsiyat Ahla Al-Layali Hall, venue included")}</small></div>
        <div className="stg-tabs" {...tabs.list}>{SECTIONS.map(s => <button key={s} type="button" {...tabs.tab(s)} className={section === s ? "active" : ""} onClick={() => setSection(s)}>{tx(...SECTION_NAMES[s])}</button>)}</div>
        <div className="stg-row" {...tabs.panel}>{dealsOf(section).map((d, i) => {
          const pick = d.tier === FEATURED_TIER; const name = tx(...PACKAGE_NAMES[d.tier]); const spot = spots[i]; const [cx, cy, cw, ch] = STAGE_CARDS[section][spot];
          const lines = dealLines(d); const basics = [...new Map(lines.filter(l => !l.extra).map(l => [l.lab, l])).values()]; const extras = lines.filter(l => l.extra).length;
          const look = lookByName(lines.find(l => l.look)?.look);
          return <article key={d.key} className={`stg-hold spot-${spot}${pick ? " pick" : ""}${look ? "" : " plain"}`} style={{ "--cx": cx, "--cy": cy, "--cw": cw, "--ch": ch } as CSSProperties}>
            <img className="stg-photo" src={`/stage/a-${section}-${spot}.webp`} alt="" width={1024} height={1536} loading="lazy" decoding="async" />
            <button type="button" className="stg-card" aria-haspopup="dialog" aria-label={`${tx("افتح الباقة", "Open package")}: ${name} · ${tx(...SECTION_NAMES[section])} · ${num(d.total)} ${sar}`} onClick={() => setOpen(d)}>
              {look && <img className="stg-arch" {...lookImage.cover(look.id)} alt="" loading="lazy" decoding="async" />}
              <span className="stg-sec">{pick ? tx(...FEATURED_LABEL) : tx(...SECTION_NAMES[section])}</span>
              <span className="stg-name">{name}</span>
              <span className="stg-venue">{tx(VENUE.name, VENUE_EN)}</span>
              <span className="stg-from">{tx("تبدأ من", "Starts from")}</span>
              <span className="stg-price"><b>{num(d.total)}</b> {sar}</span>
              <span className="stg-save">{tx(`توفر ${num(d.saving)} عن الحجز المنفصل`, `Saves ${num(d.saving)} on booking separately`)}</span>
              <span className="stg-icons">{basics.map(l => { const Icon = LINE_ICONS[l.lab] ?? Sparkles; return <span key={l.lab}><Icon aria-hidden="true" /><i>{tx(l.lab, l.labEn)}</i></span>; })}{extras > 0 && <span className="more"><b>+{extras}</b><i>{tx("إضافات", "extras")}</i></span>}</span>
            </button>
          </article>; })}</div>
      </div>
    </div>
    <p className="stg-basis">{tx(`أسعار مبدئية محسوبة لـ ${guestsText(section, true)} في ${VENUE.name}، وتشمل القاعة. تتغير حسب العدد والمكان والخدمات.`, `Preliminary prices worked out for ${guestsText(section, false)} at ${VENUE_EN}, venue included. They change with the guest count, the place and the services.`)}</p>
    <PackageWindow deal={open} onClose={() => setOpen(null)} />
  </section>;
}
