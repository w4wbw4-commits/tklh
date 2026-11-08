import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { vendorsService } from "@/domain";
import { Navbar } from "@/components/tekillah/Navbar";
import { Footer } from "@/components/tekillah/Footer";
import { SEO } from "@/components/SEO";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RiyalSymbol } from "@/components/tekillah/RiyalSymbol";
import { CATEGORY_LABELS } from "@/components/tekillah/vendor/types";
import { isHourlyCategory } from "@/components/tekillah/vendor/serviceWording";
import { serviceWording } from "@/components/tekillah/vendor/serviceWording";
import { BadgeCheck, MapPin, Users } from "lucide-react";
import { VendorAvailabilityCheck } from "@/components/tekillah/availability/VendorAvailabilityCheck";

type Pkg = {
  id: string;
  name: string;
  price: number;
  description: string | null;
  includes: string[] | null;
  active: boolean;
  approval_status: string;
  image_url: string | null;
};

type PublicVendor = {
  id: string;
  business_name: string;
  bio: string | null;
  category: string;
  city: string | null;
  region: string | null;
  district: string | null;
  starting_price: number | null;
  weekday_price: number | null;
  weekend_price: number | null;
  min_deposit: number | null;
  men_capacity: number | null;
  women_capacity: number | null;
  extra_services: string[] | null;
  verified: boolean;
  portfolio_urls: string[] | null;
  google_maps_url: string | null;
  packages: Pkg[] | null;
};

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/** The partner's own shareable page: services, prices and a direct booking CTA. */
const VendorPublicPage = () => {
  const { vendorId = "" } = useParams();
  const [vendor, setVendor] = useState<PublicVendor | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    vendorsService.getPublicVendorPage(vendorId).then(({ data }) => {
      if (!alive) return;
      setVendor((data as unknown as PublicVendor) ?? null);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [vendorId]);

  const packages = (vendor?.packages ?? []).filter((p) => p.active && p.approval_status === "approved");
  const wording = serviceWording(vendor?.category);

  return (
    <div className="min-h-screen bg-background" dir="rtl">
      <SEO
        title={vendor ? `${vendor.business_name} — تِكله` : "صفحة المزود — تِكله"}
        description={vendor?.bio ?? "استعرض الخدمات والأسعار واحجز مباشرة عبر منصة تِكله."}
      />
      <Navbar />
      <main className="mx-auto max-w-5xl px-5 pb-24 pt-28">
        {loading ? (
          <div className="grid place-items-center py-24 text-muted-foreground">جارٍ التحميل…</div>
        ) : !vendor ? (
          <Card className="p-10 text-center">
            <p className="font-bold">هذه الصفحة غير متاحة حالياً.</p>
            <Button asChild className="mt-4">
              <Link to="/">العودة للرئيسية</Link>
            </Button>
          </Card>
        ) : (
          <>
            <header className="mb-8">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-black text-primary-deep">
                {CATEGORY_LABELS[vendor.category] ?? vendor.category}
              </span>
              <h1 className="mt-3 flex items-center gap-2 text-3xl font-black text-foreground">
                {vendor.business_name}
                {vendor.verified && <BadgeCheck className="h-6 w-6 text-primary" />}
              </h1>
              {(vendor.city || vendor.district) && (
                <p className="mt-2 flex items-center gap-1.5 text-sm text-foreground/65">
                  <MapPin className="h-4 w-4" />
                  {[vendor.district, vendor.city, vendor.region].filter(Boolean).join(" · ")}
                </p>
              )}
              {vendor.bio && <p className="mt-4 max-w-2xl text-sm leading-7 text-foreground/75">{vendor.bio}</p>}
            </header>

            <div className="mb-8 grid gap-3 sm:grid-cols-3">
              {[
                { label: "يبدأ من", value: vendor.starting_price },
                { label: "وسط الأسبوع", value: vendor.weekday_price },
                { label: "نهاية الأسبوع", value: vendor.weekend_price },
              ]
                .filter((x) => !!x.value)
                .map((x) => (
                  <Card key={x.label} className="p-5">
                    <div className="text-xs font-bold text-muted-foreground">{x.label}</div>
                    <div className="mt-2 flex items-center gap-1 text-2xl font-black text-primary">
                      {fmt(Number(x.value))} <RiyalSymbol className="h-4 w-4" />
                    </div>
                  </Card>
                ))}
            </div>

            {!isHourlyCategory(vendor.category) && (vendor.men_capacity || vendor.women_capacity) && (
              <Card className="mb-8 flex flex-wrap items-center gap-5 p-5 text-sm font-bold">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Users className="h-4 w-4" /> السعة
                </span>
                {!!vendor.men_capacity && <span>قسم الرجال: {fmt(vendor.men_capacity)}</span>}
                {!!vendor.women_capacity && <span>قسم النساء: {fmt(vendor.women_capacity)}</span>}
              </Card>
            )}

            <VendorAvailabilityCheck
              vendorId={vendor.id}
              category={vendor.category}
              hourly={isHourlyCategory(vendor.category)}
              packages={packages.map((p) => ({ id: p.id, name: p.name, price: Number(p.price) }))}
              prices={{ weekday: vendor.weekday_price, weekend: vendor.weekend_price, starting: vendor.starting_price }}
            />

            {packages.length > 0 && (
              <section className="mb-10">
                <h2 className="mb-4 text-xl font-black">الباقات والخدمات</h2>
                <div className="grid gap-4 md:grid-cols-2">
                  {packages.map((p) => (
                    <Card key={p.id} className="overflow-hidden">
                      {p.image_url && <img src={p.image_url} alt={p.name} className="h-40 w-full object-cover" loading="lazy" />}
                      <div className="p-5">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="font-black">{p.name}</h3>
                          <span className="flex shrink-0 items-center gap-1 font-black text-primary">
                            {fmt(Number(p.price))} <RiyalSymbol className="h-3.5 w-3.5" />
                          </span>
                        </div>
                        {p.description && <p className="mt-2 text-sm text-foreground/70">{p.description}</p>}
                        {!!p.includes?.length && (
                          <ul className="mt-3 space-y-1 text-xs text-foreground/65">
                            {p.includes.slice(0, 6).map((i) => (
                              <li key={i}>• {i}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </Card>
                  ))}
                </div>
              </section>
            )}

            {!!vendor.portfolio_urls?.length && (
              <section className="mb-10">
                <h2 className="mb-4 text-xl font-black">أعمالنا</h2>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                  {vendor.portfolio_urls.slice(0, 9).map((u) => (
                    <img key={u} src={u} alt={vendor.business_name} className="h-40 w-full rounded-xl object-cover" loading="lazy" />
                  ))}
                </div>
              </section>
            )}

            <Card className="flex flex-wrap items-center justify-between gap-4 border-primary bg-primary p-6 text-primary-foreground">
              <div>
                <div className="text-lg font-black">جاهز لـ{wording.bookingNoun} معنا؟</div>
                <div className="mt-1 text-xs opacity-80">أكمل خطوات التخطيط واختر تاريخك — التأكيد من المزود.</div>
              </div>
              <Button asChild variant="secondary" className="font-black">
                <Link to={`/planner?vendorId=${vendor.id}&category=${vendor.category}`}>ابدأ الحجز</Link>
              </Button>
            </Card>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default VendorPublicPage;
