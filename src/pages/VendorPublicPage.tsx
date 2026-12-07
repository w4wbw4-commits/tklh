import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { BadgeCheck, Check, MessageCircle, Users } from "lucide-react";
import { vendorsService } from "@/domain";
import { SEO } from "@/components/SEO";
import { PageCta, PageShell, usePageLang } from "@/components/tekillah/page/PageParts";
import { ProviderGallery } from "@/components/tekillah/page/ProviderGallery";
import { useOrder } from "@/components/tekillah/store/OrderContext";
import { PROVIDER_AREA_EN, PROVIDER_CATEGORY, PROVIDER_TEXT as T } from "@/design/providerPage";
import { VENUE_WORDS_EN } from "@/design/store";
import { catOf, idOf, packageIncludes } from "@/lib/order/order";
import { enquiryText, providerOffer, stripContacts } from "@/lib/providers/publicOffer";
import { num } from "@/lib/tklhPackages";
import { buildWhatsappLink } from "@/lib/whatsapp";

type Pkg = { id: string; name: string; description: string | null; includes: string[] | null; active: boolean; approval_status: string };

/** Only what the public page shows. The provider's own prices are fetched by the shared query but never read here. */
type PublicVendor = {
  id: string; business_name: string; bio: string | null; category: string; city: string | null; region: string | null; district: string | null;
  men_capacity: number | null; women_capacity: number | null; extra_services: string[] | null; verified: boolean; portfolio_urls: string[] | null; packages: Pkg[] | null;
};

/**
 * /v/:vendorId, the public page of a provider or venue. Prices are TKLH sale prices from the
 * price file and only for a venue whose name is exactly a price-file venue's; those can be added
 * to the order. Every other provider shows no price and «اسأل عن التوفر».
 */
const VendorPublicPage = () => {
  const { vendorId = "" } = useParams();
  const { ar, tx } = usePageLang(); const o = useOrder();
  const [vendor, setVendor] = useState<PublicVendor | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    vendorsService.getPublicVendorPage(vendorId).then(({ data }) => {
      if (!alive) return;
      setVendor((data as unknown as PublicVendor) ?? null);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [vendorId]);

  const body = () => {
    if (loading) return <p className="tkpr-state" role="status">{tx(...T.loading)}</p>;
    if (!vendor) return <div className="tkpr-state"><p>{tx(...T.missing)}</p><PageCta to="/">{tx(...T.home)}</PageCta></div>;

    const name = vendor.business_name.trim();
    const offer = providerOffer(vendor);
    const on = !!offer && o.has(offer.key);
    const inPackage = !!offer && !on && o.lines.some(l => catOf(l.key) === "pkg" && packageIncludes(idOf(l.key)).includes("venue"));
    const area = [vendor.district, vendor.city].filter(Boolean).filter((x, k, all) => all.indexOf(x) === k).map(x => (ar ? x : PROVIDER_AREA_EN[(x as string).trim()] ?? x)).join(" · ");
    const category = PROVIDER_CATEGORY[vendor.category];
    const kicker = [category ? tx(...category) : "", area].filter(Boolean).join(" · ");
    const bio = stripContacts(vendor.bio);
    const men = Number(vendor.men_capacity) || 0; const women = Number(vendor.women_capacity) || 0;
    const included = [
      ...(offer ? [ar ? offer.venue.mode : VENUE_WORDS_EN[offer.venue.mode] ?? offer.venue.mode, tx(...T.fullNight)] : []),
      ...(vendor.extra_services ?? []).map(stripContacts),
    ].filter(Boolean);
    const packages = (vendor.packages ?? []).filter(p => p.active && p.approval_status === "approved");
    const ask = buildWhatsappLink({ message: enquiryText(name, ar) });

    return (
      <div className="tkpr-top">
        <ProviderGallery photos={(vendor.portfolio_urls ?? []).filter(Boolean)} name={name} />
        <div className="tkpr-in">
          {kicker && <span className="tkpg-kick">{kicker}</span>}
          <h1 className="font-display">{name}{vendor.verified && <BadgeCheck aria-hidden="true" />}</h1>
          {(men > 0 || women > 0) && (
            <p className="tkpr-cap"><Users aria-hidden="true" /><b>{tx(...T.capacity)}</b>
              <span>{[men > 0 ? `${tx(...T.men)} ${num(men)}` : "", women > 0 ? `${tx(...T.women)} ${num(women)}` : ""].filter(Boolean).join(" · ")}</span></p>
          )}
          {bio && <p className="tkpr-bio">{bio}</p>}

          {offer?.days ? (
            <table className="tkpr-days">
              <caption>{tx(...T.byDay)}</caption>
              <thead><tr><th scope="col">{tx(...T.day)}</th><th scope="col">{tx(...T.price)}</th></tr></thead>
              <tbody>
                {(["mid", "we", "fri"] as const).map(d => <tr key={d}><th scope="row">{tx(...T[d])}</th><td><Sar n={offer.days![d]} ar={ar} /></td></tr>)}
              </tbody>
            </table>
          ) : offer ? (
            <p className="tkpr-price"><small>{tx(...T.price)}</small><b><Sar n={offer.item.unit} ar={ar} /></b></p>
          ) : (
            <p className="tkpr-price quiet">{tx(...T.onConfirm)}</p>
          )}

          {(included.length > 0 || packages.length > 0) && (
            <div className="tkpr-inc">
              <h2>{tx(...T.included)}</h2>
              {included.length > 0 && <ul>{included.map(x => <li key={x}><Check aria-hidden="true" /><span>{x}</span></li>)}</ul>}
              {packages.map(p => (
                <div key={p.id} className="tkpr-pk">
                  <h3>{p.name}</h3>
                  {stripContacts(p.description) && <p>{stripContacts(p.description)}</p>}
                  {!!p.includes?.length && <ul>{p.includes.map(stripContacts).filter(Boolean).map(x => <li key={x}><Check aria-hidden="true" /><span>{x}</span></li>)}</ul>}
                </div>
              ))}
            </div>
          )}

          <div className="tkpr-acts">
            {offer && (inPackage
              ? <span className="tkpg-cta ghost" role="status">{tx(...T.inPackage)}</span>
              : <button type="button" className="home-cta tkpg-cta" aria-pressed={on} onClick={() => { if (on) o.remove(offer.key); else { o.put({ key: offer.key, qty: 1 }); o.openDrawer(); } }}>
                  {on && <Check aria-hidden="true" />}<span>{on ? tx(...T.added) : tx(...T.add)}</span>
                </button>)}
            <a className={offer ? "tkpg-cta ghost" : "home-cta tkpg-cta"} href={ask} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" /><span>{tx(...T.ask)}</span></a>
          </div>
        </div>
      </div>
    );
  };

  return (
    <PageShell>
      <SEO
        title={vendor ? `${vendor.business_name.trim()}، تِكله` : `${tx(...T.seoFallback)}، تِكله`}
        description={stripContacts(vendor?.bio) || tx(...T.seoDesc)}
        canonical={`/v/${vendorId}`}
      />
      <section className="tkpr" data-navbar-theme="light">
        <div className="home-shell">{body()}</div>
      </section>
    </PageShell>
  );
};

const Sar = ({ n, ar }: { n: number; ar: boolean }) => <span className="tkpr-sar" dir="ltr">{num(n)} <small>{ar ? "ر.س" : "SAR"}</small></span>;

export default VendorPublicPage;
