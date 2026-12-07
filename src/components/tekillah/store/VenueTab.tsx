import { useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, ChevronLeft, ChevronRight, MessageCircle, X } from "lucide-react";
import { Overlay } from "@/components/tekillah/overlay/Overlay";
import { TempPhotoDot } from "@/components/tekillah/packages/PackageGallery";
import type { Venue } from "@/data/tklhCatalog";
import { catalogImg } from "@/design/images";
import { VENUE_NAME_EN, VENUE_WORDS_EN } from "@/design/store";
import { catOf, idOf, packageIncludes, storeVenues, venuePrice } from "@/lib/order/order";
import { PACKAGE_VENUE, num } from "@/lib/tklhPackages";
import { buildWhatsappLink } from "@/lib/whatsapp";
import { useOrder } from "./OrderContext";
import { Money, NoPhoto, useTx } from "./parts";

const en = (word: string) => VENUE_WORDS_EN[word] ?? word;

/** A package in the order already holds its venue: the cards say «داخل باقتك» instead of offering to book another one. */
const usePackageVenue = () => { const o = useOrder(); return o.lines.some(l => catOf(l.key) === "pkg" && packageIncludes(idOf(l.key)).includes("venue")); };

export function VenueTab() {
  const o = useOrder(); const { tx } = useTx(); const [open, setOpen] = useState<string | null>(null);
  const inPackage = usePackageVenue();
  const venues = storeVenues(); const soon = tx("الصور الحقيقية قريبًا", "Real photos coming soon");
  return <>
    <div className="tks-lede"><p>{tx("القاعة الأساسية لباقاتنا أمسية أحلى الليالي، أو منتجع من اختيارك. السعر لليلة كاملة بقسمين.", "Our packages' main hall is Amsiyat Ahla Al-Layali, or a resort of your choice. The price is for a full night with both sections.")}</p></div>
    <div className="tks-grid">{venues.map(v => { const price = venuePrice(v); const on = o.has(`venue:${v.id}`); const n = v.photos.length; const name = tx(v.name, VENUE_NAME_EN[v.id] ?? v.name);
      return <button key={v.id} type="button" className={`tkc tkc-v${on ? " on" : ""}`} aria-haspopup="dialog" aria-label={tx(`تفاصيل ${name}`, `Details of ${name}`)} onClick={() => setOpen(v.id)}>
        <span className={`im${n ? "" : " none"}`}>{n ? <><img {...catalogImg(v.photos[0], "thumb")} alt="" />{v.tempPhotos && <TempPhotoDot />}</> : <NoPhoto title={tx("القاعة", "The hall")} sub={name} note={soon} />}
          {v.id === PACKAGE_VENUE && <span className="cls">{tx("قاعة باقاتنا", "Our packages' hall")}</span>}{n > 1 && <span className="vn">{tx(`${n} صور`, `${n} photos`)}</span>}</span>
        <span className="tx"><b>{name}</b><small>{tx(`${v.type} · ${v.area} · ${num(v.capMen)} رجل و${num(v.capWomen)} امرأة`, `${en(v.type)} · ${en(v.area)} · ${num(v.capMen)} men and ${num(v.capWomen)} women`)}</small>
          <span className="pr"><span>{price != null ? <Money n={price} /> : tx("السعر عند التأكيد", "Price on confirmation")}</span>{inPackage && !on ? <span className="in">{tx("داخل باقتك", "In your package")}</span> : <span className="add">{on ? tx("مضافة", "Added") : tx("التفاصيل", "Details")}</span>}</span></span>
      </button>; })}</div>
    <VenueWindow venue={venues.find(v => v.id === open) ?? null} onClose={() => setOpen(null)} />
  </>;
}

/** Venue details: photos (arrows, thumbnails, swipe, arrow keys), capacity, day prices when they differ, add to the order or ask on WhatsApp. */
function VenueWindow({ venue: live, onClose }: { venue: Venue | null; onClose: () => void }) {
  // the last venue stays drawn while the window closes
  const last = useRef<Venue | null>(null); if (live) last.current = live; const v = live ?? last.current;
  const o = useOrder(); const inPackage = usePackageVenue(); const { ar, tx, dir } = useTx(); const [at, setAt] = useState(0); const startX = useRef<number | null>(null); const shown = useRef<string | null>(null);
  if (live && shown.current !== live.id) { shown.current = v.id; if (at !== 0) setAt(0); }
  const pics = v?.photos ?? []; const i = Math.min(at, Math.max(0, pics.length - 1));
  const move = (by: number) => setAt(n => (Math.min(n, pics.length - 1) + by + pics.length) % pics.length);
  const Prev = ar ? ChevronRight : ChevronLeft; const Next = ar ? ChevronLeft : ChevronRight;
  const body = () => { if (!v) return null;
    const key = `venue:${v.id}`; const on = o.has(key); const name = tx(v.name, VENUE_NAME_EN[v.id] ?? v.name);
    const mid = venuePrice(v, "mid"); const we = venuePrice(v, "we"); const fri = venuePrice(v, "fri"); const same = mid === we && we === fri;
    const ask = buildWhatsappLink({ message: tx(`السلام عليكم، أبي أسأل عن توفر ${v.name} في تاريخ زواجي`, `Hello, I would like to ask about the availability of ${name} on my wedding date`) });
    return <>
      <button type="button" className="tk-x" aria-label={tx("إغلاق تفاصيل المكان", "Close venue details")} onClick={onClose}><X aria-hidden="true" /></button>
      <div className="tkv-gal">
        <div className="tkv-main" tabIndex={pics.length > 1 ? 0 : undefined} role="group" aria-label={tx(`صور ${name}`, `Photos of ${name}`)}
          onKeyDown={e => { if (pics.length < 2) return; if (e.key === "ArrowLeft") { e.preventDefault(); move(ar ? 1 : -1); } else if (e.key === "ArrowRight") { e.preventDefault(); move(ar ? -1 : 1); } }}
          onTouchStart={e => { startX.current = e.touches[0].clientX; }}
          onTouchEnd={e => { if (startX.current === null || pics.length < 2) return; const dx = e.changedTouches[0].clientX - startX.current; startX.current = null; if (Math.abs(dx) > 40) move((dx < 0) !== ar ? 1 : -1); }}>
          {pics.length ? <><img key={pics[i]} {...catalogImg(pics[i], "card", true)} alt={tx(`${name} · صورة ${i + 1}`, `${name} · photo ${i + 1}`)} />{v.tempPhotos && <TempPhotoDot />}</>
            : <div className="none"><NoPhoto title={tx("القاعة", "The hall")} sub={name} note={tx("الصور الحقيقية قريبًا", "Real photos coming soon")} /></div>}
          {pics.length > 1 && <><button type="button" className="nv p" aria-label={tx("الصورة السابقة", "Previous photo")} onClick={() => move(-1)}><Prev aria-hidden="true" /></button>
            <button type="button" className="nv n" aria-label={tx("الصورة التالية", "Next photo")} onClick={() => move(1)}><Next aria-hidden="true" /></button><span className="ct ltr">{i + 1} / {pics.length}</span></>}
        </div>
        {pics.length > 1 && <div className="tkv-th" role="group" aria-label={tx("صور المكان", "Venue photos")}>{pics.map((src, n) => <button key={src} type="button" aria-pressed={n === i} aria-label={tx(`صورة ${n + 1}`, `Photo ${n + 1}`)} onClick={() => setAt(n)}><img {...catalogImg(src, "thumb")} alt="" /></button>)}</div>}
      </div>
      <div className="tkv-in"><span className="kick">{tx(`${v.type} · ${v.area}`, `${en(v.type)} · ${en(v.area)}`)}</span><Dialog.Title asChild><h4>{name}</h4></Dialog.Title>
        {v.id === PACKAGE_VENUE && <p className="tag">{tx("القاعة الأساسية لباقاتنا", "Our packages' main hall")}</p>}
        <div className="tkv-cap"><div><small>{tx("قسم الرجال", "Men's section")}</small><b>{num(v.capMen)}</b><small>{tx("ضيف", "guests")}</small></div><div><small>{tx("قسم النساء", "Women's section")}</small><b>{num(v.capWomen)}</b><small>{tx("ضيفة", "guests")}</small></div></div>
        <ul><li><Check aria-hidden="true" /><span>{tx(v.mode, en(v.mode))}</span></li><li><Check aria-hidden="true" /><span>{tx("السعر لليلة كاملة بالقسمين", "The price is for a full night with both sections")}</span></li></ul>
        {!same && mid != null && we != null && fri != null && <div className="tkv-days"><div><small>{tx("وسط الأسبوع", "Midweek")}</small><b><Money n={mid} /></b></div><div><small>{tx("نهاية الأسبوع", "Weekend")}</small><b><Money n={we} /></b></div><div><small>{tx("الجمعة", "Friday")}</small><b><Money n={fri} /></b></div></div>}
        <div className="tkv-buy"><div className="tkcar-pr"><small>{same ? tx("سعر الليلة", "Price for the night") : tx("يبدأ من", "Starts from")}</small><b>{mid != null ? <Money n={mid} /> : tx("السعر عند التأكيد", "Price on confirmation")}</b></div>
          <div className="tkx-act">{inPackage && !on ? <span className="tkb gh" role="status">{tx("داخل باقتك", "In your package")}</span>
            : <button type="button" className="tkb" aria-pressed={on} onClick={() => (on ? o.remove(key) : o.put({ key, qty: 1 }))}>{on ? <><Check aria-hidden="true" />{tx("مضافة لطلبك · شيلها", "In your order · remove")}</> : tx("احجزها في طلبك", "Book it in your order")}</button>}
            <a className="tkb gh" href={ask} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />{tx("اسأل عن التوفر", "Ask about availability")}</a></div></div>
      </div></>; };
  return <Overlay open={!!live} onClose={onClose} overlayClassName="tkv-scrim" className="tk-store pkg-scope tkv-p" dir={dir} aria-describedby={undefined}>{body()}</Overlay>;
}
