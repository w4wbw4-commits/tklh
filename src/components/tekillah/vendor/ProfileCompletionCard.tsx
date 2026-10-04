import { Link } from "react-router-dom";
import { CheckCircle2, Circle, ChevronLeft } from "lucide-react";
import type { VendorRow } from "./types";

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
      key: "basic", label: "البيانات الأساسية", hint: "اسم المنشأة، النشاط، المدينة والحي", weight: 20,
      done: !!v && has(v.business_name) && has(v.city) && has(v.district),
    },
    {
      key: "prices", label: "الأسعار والعربون", hint: "سعر أيام الأسبوع ونهاية الأسبوع والعربون", weight: 25,
      done: !!v && v.weekday_price > 0 && v.weekend_price > 0 && v.min_deposit > 0,
    },
    {
      key: "docs", label: "الوثائق الرسمية", hint: "السجل التجاري أو وثيقة العمل الحر", weight: 25,
      done: !!v && has(v.commercial_register_url),
    },
    {
      key: "bank", label: "البيانات البنكية", hint: "رقم الآيبان لتحويل مستحقاتك", weight: 15,
      done: !!v && has(v.iban),
    },
    {
      key: "media", label: "النبذة والصور", hint: "نبذة عن منشأتك و3 صور على الأقل", weight: 15,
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
  const msg =
    pct >= 100
      ? "ملفك مكتمل 100%! حسابك جاهز لاستقبال الحجوزات."
      : pct >= 50
        ? "أرفق وثائقك الرسمية وبياناتك البنكية لتفعيل ظهورك أمام العملاء."
        : "أضف أسعارك وبياناتك الأساسية للبدء.";

  return (
    <section className="rounded-3xl border border-accent/40 bg-card p-5 shadow-sm" dir="rtl">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-arabic text-base font-bold text-primary-deep">أكملت {pct}% من ملفك</h3>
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
                <span className="text-[11px] text-primary">تم</span>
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
