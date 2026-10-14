import { Link } from "react-router-dom";
import { CheckCircle2, Circle, ChevronLeft } from "lucide-react";
import type { VendorRow } from "./types";
import i18n from "@/i18n";

const L = (ar: string, en: string) => (i18n.language?.startsWith("ar") ? ar : en);

interface Step {
  key: string;
  label: string;
  hint: string;
  weight: number;
  done: boolean;
}

/** Profile completion weights: basics 20, prices 25, documents 25, bank 15, media 15. */
export const profileSteps = (v: VendorRow | null): Step[] => {
  const has = (s?: string | null) => !!s && s.trim().length > 0;
  return [
    {
      key: "basic", label: L("البيانات الأساسية", "Basic details"), hint: L("اسم المنشأة، النشاط، المدينة والحي", "Business name, activity, city and district"), weight: 20,
      done: !!v && has(v.business_name) && has(v.city) && has(v.district),
    },
    {
      key: "prices", label: L("الأسعار والعربون", "Prices & deposit"), hint: L("سعر أيام الأسبوع ونهاية الأسبوع والعربون", "Weekday, weekend prices and deposit"), weight: 25,
      done: !!v && v.weekday_price > 0 && v.weekend_price > 0 && v.min_deposit > 0,
    },
    {
      key: "docs", label: L("الوثائق الرسمية", "Official documents"), hint: L("السجل التجاري أو وثيقة العمل الحر", "Commercial register or freelance certificate"), weight: 25,
      done: !!v && has(v.commercial_register_url),
    },
    {
      key: "bank", label: L("البيانات البنكية", "Bank details"), hint: L("رقم الآيبان لتحويل مستحقاتك", "IBAN for your payouts"), weight: 15,
      done: !!v && has(v.iban),
    },
    {
      key: "media", label: L("النبذة والصور", "Bio & photos"), hint: L("نبذة عن منشأتك و3 صور على الأقل", "A short bio and at least 3 photos"), weight: 15,
      done: !!v && has(v.bio) && (v.portfolio_urls?.length ?? 0) >= 3,
    },
  ];
};

export const profilePercent = (v: VendorRow | null) =>
  profileSteps(v).reduce((s, x) => s + (x.done ? x.weight : 0), 0);

export const ProfileCompletionCard = ({ vendor, compact = false }: { vendor: VendorRow | null; compact?: boolean }) => {
  const steps = profileSteps(vendor);
  const pct = profilePercent(vendor);
  if (pct >= 100 && compact) return null;
  if (compact)
    return (
      <Link
        to="/partner/profile"
        dir={L("rtl", "ltr")}
        className="fixed left-3 top-20 z-40 flex w-36 flex-col gap-1.5 rounded-xl border border-accent/40 bg-card/95 p-2.5 shadow-md backdrop-blur transition-colors hover:border-accent"
        aria-label={L(`أكملت ${pct}% من ملفك`, `Profile ${pct}% complete`)}
      >
        <span className="flex items-center justify-between gap-1 text-[11px] font-bold text-primary-deep">
          {L("أكملت ملفك", "Profile")}
          <span className="font-display text-sm text-accent">{pct}%</span>
        </span>
        <span className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <span className="block h-full rounded-full bg-primary-deep" style={{ width: `${pct}%` }} />
        </span>
      </Link>
    );
  const msg =
    pct >= 100
      ? L("ملفك مكتمل 100%! حسابك جاهز لاستقبال الحجوزات.", "Your profile is 100% complete and ready for bookings.")
      : pct >= 50
        ? L("أرفق وثائقك الرسمية وبياناتك البنكية لتفعيل ظهورك أمام العملاء.", "Add your documents and bank details to appear to customers.")
        : L("أضف أسعارك وبياناتك الأساسية للبدء.", "Add your prices and basic details to get started.");

  return (
    <section className="rounded-3xl border border-accent/40 bg-card p-5 shadow-sm" dir={L("rtl", "ltr")}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-arabic text-base font-bold text-primary-deep">{L(`أكملت ${pct}% من ملفك`, `Profile ${pct}% complete`)}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{msg}</p>
        </div>
        <span className="font-display text-2xl font-bold text-accent">{pct}%</span>
      </div>
      <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-gradient-to-l from-accent to-primary-deep transition-all duration-700"
          style={{ width: `${pct}%` }}
        />
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {steps.map((s) => (
          <li key={s.key}>
            <Link
              to="/partner/profile"
              className={`flex items-center gap-3 rounded-2xl border p-3 text-sm transition-colors ${
                s.done ? "border-secondary/50 bg-secondary/10" : "border-border hover:border-accent/60"
              }`}
            >
              {s.done ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
              ) : (
                <Circle className="h-5 w-5 shrink-0 text-muted-foreground" />
              )}
              <span className="flex-1">
                <span className="block font-semibold text-foreground">{s.label}</span>
                <span className="block text-[11px] text-muted-foreground">{s.hint}</span>
              </span>
              {s.done ? (
                <span className="text-[11px] text-primary">{L("تم", "Done")}</span>
              ) : (
                <span className="flex items-center text-[11px] font-semibold text-accent">
                  +{s.weight}% <ChevronLeft className="h-3 w-3" />
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};
