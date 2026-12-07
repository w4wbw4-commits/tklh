import { Building2, Camera, Car, Coffee, Drum, Utensils, type LucideIcon } from "lucide-react";
import { V2 } from "@/data/tklhCatalog.v2";
import { catalogImg } from "@/design/images";
import { carPhotos, CAR_THUMB_SIZE } from "@/design/carPhotos";
import { PROMO, type Cat, type DecorSub, type Pair } from "@/design/store";
import { storeDecor, storeVenues, venuePrice } from "@/lib/order/order";
import { num } from "@/lib/tklhPackages";
import "@/styles/packages.css";
import "@/styles/store.css";
import { useOrder } from "./OrderContext";
import { useTx } from "./parts";

interface Tile { cat: Cat; sub?: DecorSub; name: Pair; line: Pair; from: number | null; img?: string; site?: string; Icon: LucideIcon }
const min = (list: (number | null | undefined)[]) => { const n = list.filter((x): x is number => typeof x === "number"); return n.length ? Math.min(...n) : null; };
const pic = (id: string) => storeDecor(id.startsWith("K") ? "kosha" : id.startsWith("E") ? "entrance" : id.startsWith("T") ? "terrace" : "vip").find(x => x.id === id)?.img;

/** The ten service tiles. Every «تبدأ من» is the lowest single-service price of that service in the price file. */
function tiles(): Tile[] {
  const venues = storeVenues(); const K = storeDecor("kosha"); const E = storeDecor("entrance"); const R = storeDecor("table"); const T = storeDecor("terrace"); const S = storeDecor("vip");
  const P = V2.photography; const H = V2.hospitality; const cars = V2.cars.list; const g = cars[0];
  return [
    { cat: "venue", name: ["القاعة والمنتجعات", "Halls and resorts"], line: [`${venues.length} خيارات`, `${venues.length} options`], from: min(venues.map(v => venuePrice(v))), img: venues.find(v => v.photos.length)?.photos[0], Icon: Building2 },
    { cat: "decor", sub: "kosha", name: ["الكوش", "Koshas"], line: [`${K.length} كوشة`, `${K.length} koshas`], from: min(K.map(x => x.solo)), img: pic("K-H19"), Icon: Building2 },
    { cat: "decor", sub: "entrance", name: ["المداخل والطاولات", "Entrances and tables"], line: [`${E.length + R.length} قطعة`, `${E.length + R.length} pieces`], from: min([...E, ...R].map(x => x.solo)), img: pic("E-A110"), Icon: Building2 },
    { cat: "decor", sub: "terrace", name: ["تعليقات السقف", "Ceiling pieces"], line: [`${T.length} تعليقات`, `${T.length} pieces`], from: min(T.map(x => x.solo)), img: pic("T-5002"), Icon: Building2 },
    { cat: "decor", sub: "vip", name: ["طاولات الضيوف", "Guest tables"], line: [`${S.length} أطقم`, `${S.length} sets`], from: min(S.map(x => x.solo)), img: pic("S-s3"), Icon: Building2 },
    { cat: "hosp", name: ["الضيافة", "Hospitality"], line: ["قهوجي وصبّابين ومقدمات ضيافة", "Coffee maker, servers and hostesses"], from: min([H.qahwaji.solo, H.sabbab.solo, H.hostess.solo]), Icon: Coffee },
    { cat: "dinner", name: ["العشاء", "Dinner"], line: ["طبخ الذبايح والبوفيه", "Sheep cooking and the buffet"], from: min([V2.dinner.cook.solo, V2.dinner.buffet.solo]), Icon: Utensils },
    { cat: "photo", name: ["التصوير", "Photography"], line: [`${P.men.length + P.women.length} باقات + إضافات`, `${P.men.length + P.women.length} packages + add-ons`], from: min([...P.men, ...P.women].map(x => x.solo)), Icon: Camera },
    { cat: "band", name: ["الفرقة", "Band"], line: ["عرضة وسامري", "Ardah and samri"], from: V2.band.ten.solo, Icon: Drum },
    { cat: "car", name: ["سيارة العريس", "Groom's car"], line: [`${cars.length} سيارة · اختر اللون`, `${cars.length} cars · pick the colour`], from: min(cars.map(c => c.solo)), site: carPhotos(g.en, g.year)?.thumbs[0], Icon: Car },
  ];
}

/** Homepage section «خدماتنا»: a tile opens the store sheet on its tab (and sub-tab for decor). */
export function ServicesSection() {
  const { openStore } = useOrder(); const { tx, p, sar, dir } = useTx();
  return <div className="tkr" dir={dir}><section id="tklh-services" className="tk-store pkg-scope prov"><div className="wrap">
    <div className="sh"><h2 className="rv-mask">{tx("خدماتنا", "Our services")}</h2><p data-tk-rv="">{tx("خذ أي خدمة لحالها، بنفس جودة باقاتنا.", "Take any service on its own, with the same quality as our packages.")}</p>
      <span className="promo-s"><span>{p(PROMO.before)} <b>{p(PROMO.bold)}</b> {p(PROMO.after)}</span></span></div>
    <div className="tiles" data-tk-rv="st">{tiles().map(t => <button key={`${t.cat}-${t.sub ?? ""}`} type="button" className="tile" aria-haspopup="dialog" onClick={() => openStore(t.cat, t.sub)}>
      {/* A service without a photo shows the official chair mark on dark olive, as in the approved model. */}
      <span className={`ph${t.img || t.site ? "" : " np"}`}>{t.img ? <img {...catalogImg(t.img, "thumb")} alt="" /> : t.site ? <img src={t.site} alt="" loading="lazy" decoding="async" {...CAR_THUMB_SIZE} /> : <><i aria-hidden="true" /><em aria-hidden="true">{p(t.name)}</em></>}</span>
      <b>{p(t.name)}</b><small>{p(t.line)}</small>
      <span className="fr">{t.from != null ? <>{tx("تبدأ من", "Starts from")} <b>{num(t.from)}</b> <span className="sar" aria-hidden="true">{"\u20C1"}</span><span className="sr-only">{sar}</span></> : tx("السعر عند التأكيد", "Price on confirmation")}</span>
    </button>)}</div>
  </div></section></div>;
}
