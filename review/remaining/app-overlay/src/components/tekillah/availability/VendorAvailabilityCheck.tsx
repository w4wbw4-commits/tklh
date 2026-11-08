import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { serviceAvailability, OFFER_LABEL, type Offer, type SectionKey } from "@/domain/availability/scoped";
import { addHours, INTERVAL_MESSAGE, preliminaryPrice, validateRequest } from "@/domain/bookings/hourlyTime";
import { packageDurations, requestBooking } from "@/domain/bookings/requestBooking";

type Result = { id: string; name: string; state: Offer; reason: string };
type Pkg = { id: string; name: string; price?: number | null };
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const SECTION_LABEL: Record<SectionKey, string> = { both: "القاعة كاملة", men: "قسم الرجال", women: "قسم النساء" };

/**
 * Direct vendor page: (1) asks the server for each published service of THIS vendor (date, section for
 * halls, time for hourly trades); (2) a signed-in customer can send ONE pending request for a service that
 * is not unavailable. The request is validated again by the server; the partner confirms it.
 */
export function VendorAvailabilityCheck({ vendorId, category, hourly, packages, prices }: {
  vendorId: string; category: string; hourly: boolean; packages: Pkg[];
  prices?: { weekday?: number | null; weekend?: number | null; starting?: number | null };
}) {
  const { user } = useAuth();
  const [date, setDate] = useState("");
  const [section, setSection] = useState<SectionKey>("both");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);
  const [checkedKey, setCheckedKey] = useState("");
  const [durations, setDurations] = useState<Record<string, number>>({});
  const [chosen, setChosen] = useState<Result | null>(null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string; bookingId?: string } | null>(null);

  useEffect(() => { if (hourly) packageDurations(packages.map((p) => p.id)).then(setDurations); }, [hourly, packages]);

  const scopeKey = `${date}|${section}|${start}|${end}`;
  const stale = results !== null && checkedKey !== scopeKey;   // any change after a check needs a new check
  const formError = date && hourly && (start || end) ? validateRequest({ category, date, start, end }) : null;

  const check = async () => {
    if (!date) return;
    setBusy(true); setMessage(null); setChosen(null); setResults(null);   // never show the previous answer for a new question
    const scope = { date, section: category === "hall" ? section : undefined, start: start || undefined, end: end || undefined };
    const list = packages.length ? packages : [{ id: "", name: "الخدمة" }];
    const out = await Promise.all(list.map(async (p) => ({ id: p.id, name: p.name, ...(await serviceAvailability(vendorId, p.id || null, scope)) })));
    setResults(out); setCheckedKey(scopeKey);
    setBusy(false);
  };

  const pkgOf = (id: string) => packages.find((p) => p.id === id);
  const priceFor = (r: Result) => (date ? preliminaryPrice({ packagePrice: pkgOf(r.id)?.price ?? null, ...prices, date }) : null);
  const chooseStart = (v: string) => {
    setStart(v);
    const d = chosen ? durations[chosen.id] : Object.values(durations)[0];
    if (v && d && packages.length <= 1) { const e = addHours(v, d); if (e) setEnd(e); }
  };

  const send = async () => {
    if (!chosen || !user) return;
    setSending(true); setMessage(null);
    const r = await requestBooking({
      customerId: user.id, vendorId, category, packageId: chosen.id || null, date,
      section: category === "hall" ? section : null, start: hourly ? start : null, end: hourly ? end : null, price: priceFor(chosen),
    });
    setSending(false);
    if (r.ok) { setMessage({ tone: "ok", text: "أُرسل طلبك إلى المزوّد. الحالة: بانتظار موافقة المزوّد.", bookingId: r.bookingId }); setChosen(null); }
    else setMessage({ tone: "error", text: "ar" in r ? r.ar : "تعذّر إرسال الطلب" });
  };

  const summary = useMemo(() => [
    date && `التاريخ: ${date}`,
    category === "hall" && SECTION_LABEL[section],
    hourly && start && end && `الوقت: ${start} – ${end} (بتوقيت الرياض)`,
  ].filter(Boolean).join(" · "), [date, section, start, end, category, hourly]);

  return (
    <Card className="mb-8 p-5" aria-label="التحقق من التوفر">
      <h2 className="mb-3 text-lg font-black">تحقق من التوفر واطلب الحجز</h2>
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1">
          <Label htmlFor="va-date">التاريخ</Label>
          <Input id="va-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        {category === "hall" && (
          <div className="grid gap-1">
            <Label htmlFor="va-section">القسم</Label>
            <select id="va-section" className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              value={section} onChange={(e) => setSection(e.target.value as SectionKey)}>
              <option value="both">القاعة كاملة</option>
              <option value="men">قسم الرجال</option>
              <option value="women">قسم النساء</option>
            </select>
          </div>
        )}
        {hourly && (
          <>
            <div className="grid gap-1">
              <Label htmlFor="va-start">من</Label>
              <Input id="va-start" type="time" step={1800} value={start} onChange={(e) => chooseStart(e.target.value)} />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="va-end">إلى</Label>
              <Input id="va-end" type="time" step={1800} value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
          </>
        )}
        <Button onClick={check} disabled={!date || busy || !!formError}>تحقق</Button>
      </div>
      {hourly && <p className="mt-2 text-xs text-muted-foreground">خدمة بالساعة: الأوقات بتوقيت الرياض. ساعات عمل المزوّد غير منشورة، لذلك يؤكد المزوّد الوقت نفسه.</p>}
      {formError && <p role="alert" className="mt-2 text-sm text-destructive">{INTERVAL_MESSAGE[formError][0]}</p>}
      {results && (
        <ul className="mt-4 space-y-2 text-sm" aria-label="نتيجة التوفر">
          {results.map((r) => {
            const price = priceFor(r);
            const canRequest = r.state !== "unavailable" && !stale;
            return (
              <li key={r.id || "vendor"} data-state={r.state} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border px-3 py-2">
                <span className="font-bold">{r.name}</span>
                <span className={r.state === "available" ? "text-primary" : r.state === "unavailable" ? "text-destructive" : "text-muted-foreground"}>
                  {hourly && r.state === "unavailable" && start && end ? "غير متاح في هذا الوقت" : OFFER_LABEL[r.state]}
                </span>
                {canRequest && (
                  <Button size="sm" variant={chosen?.id === r.id ? "default" : "outline"} onClick={() => { setChosen(r); setMessage(null); }}
                    aria-label={`اختر ${r.name}`}>
                    {price ? `${fmt(price)} ر.س · اختر` : "اختر"}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {stale && <p className="mt-2 text-xs text-destructive">تغيّرت الاختيارات بعد التحقق — اضغط «تحقق» مجدداً قبل الطلب.</p>}

      {chosen && !stale && (
        <section aria-label="ملخص الطلب" className="mt-4 rounded-md border border-primary/30 bg-primary/5 p-4 text-sm">
          <div className="font-bold">{chosen.name}</div>
          <div className="mt-1">{summary}</div>
          <div className="mt-1">السعر المبدئي: {priceFor(chosen) ? `${fmt(priceFor(chosen)!)} ر.س` : "غير منشور — يحدده المنسق"}</div>
          {chosen.state === "pending_confirmation" && <div className="mt-1 text-muted-foreground">التوفر بانتظار تأكيد المزوّد.</div>}
          {user ? (
            <Button className="mt-3" onClick={send} disabled={sending || !priceFor(chosen)}>
              {sending ? "جارٍ الإرسال…" : "إرسال طلب الحجز"}
            </Button>
          ) : (
            <Button asChild className="mt-3"><Link to="/auth">سجّل الدخول لإرسال الطلب</Link></Button>
          )}
        </section>
      )}
      {message && (
        <p role={message.tone === "error" ? "alert" : "status"} aria-label="نتيجة الطلب"
          className={`mt-3 text-sm ${message.tone === "ok" ? "text-primary" : "text-destructive"}`}>
          {message.text}{message.bookingId && <> <Link className="underline" to="/dashboard">عرض طلباتي</Link></>}
        </p>
      )}
      <p className="mt-3 text-xs text-muted-foreground">النتيجة مبدئية؛ يتحقق النظام مرة أخرى عند إرسال الطلب، والتأكيد النهائي من المزود.</p>
    </Card>
  );
}
