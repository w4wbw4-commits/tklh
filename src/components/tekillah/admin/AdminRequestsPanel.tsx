import { useQuery } from "@tanstack/react-query";
import { listTeamRequests, type TeamRequest } from "@/domain/orderRequests/service";
import { L } from "@/i18n/bilingual";
import { fmtNumber } from "@/i18n/format";

const TIMES: Record<string, string> = { am: L("الصبح", "Morning"), pm: L("العصر", "Afternoon"), eve: L("بعد المغرب", "After sunset"), any: L("أي وقت", "Any time") };
const TIERS: Record<string, string> = { basic: L("الباقة 1", "Package 1"), tklh: L("الباقة 2", "Package 2"), premium: L("الباقة 3", "Package 3") };
const when = (iso: string) => { try { return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)); } catch { return iso; } };
const text = (v: unknown) => (typeof v === "string" ? v : "");
type Item = { name?: string; detail?: string; qty?: number; unit?: number };

function Row({ r }: { r: TeamRequest }) {
  const d = r.details; const order = d.kind === "order"; const items = (Array.isArray(d.items) ? d.items : []) as Item[];
  const location = text(d.location); const safeLocation = /^https:\/\//i.test(location) ? location : "";
  return (
    <li className="rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="font-arabic font-semibold text-foreground">{r.name} <span dir="ltr" className="font-numeric text-sm font-normal text-foreground/70">{r.phone}</span></div>
        <div className="text-xs text-foreground/65"><span dir="ltr" className="font-numeric font-semibold text-foreground">{r.ref}</span> · <span dir="ltr">{when(r.at)}</span></div>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
        <div><dt className="text-xs text-foreground/65">{L("النوع", "Type")}</dt><dd>{r.source === "package" ? `${L("باقة", "Package")} · ${TIERS[text(d.tier)] ?? text(d.tier)}` : L("خدمات فقط", "Services only")}</dd></div>
        <div><dt className="text-xs text-foreground/65">{L("تاريخ المناسبة", "Event date")}</dt><dd dir="ltr" className="font-numeric rtl:text-right">{r.date || "—"}</dd></div>
        <div><dt className="text-xs text-foreground/65">{L("الضيوف", "Guests")}</dt><dd>{L(`${fmtNumber(r.men)} رجل · ${fmtNumber(r.women)} امرأة`, `${fmtNumber(r.men)} men · ${fmtNumber(r.women)} women`)}</dd></div>
        <div><dt className="text-xs text-foreground/65">{L("الإجمالي المبدئي", "Preliminary total")}</dt><dd className="font-numeric font-semibold">{fmtNumber(r.total)} {L("ريال", "SAR")}</dd></div>
        {order && <>
          <div><dt className="text-xs text-foreground/65">{L("العربون بعد التأكيد", "Deposit after confirmation")}</dt><dd className="font-numeric">{fmtNumber(Number(d.deposit) || 0)} {L("ريال", "SAR")}</dd></div>
          <div><dt className="text-xs text-foreground/65">{L("الخصم", "Discount")}</dt><dd className="font-numeric">{fmtNumber(Number(d.discount) || 0)} {L("ريال", "SAR")}</dd></div>
          <div><dt className="text-xs text-foreground/65">{L("أنسب وقت للتواصل", "Best time to call")}</dt><dd>{TIMES[text(d.contact_time)] ?? "—"}</dd></div>
          <div><dt className="text-xs text-foreground/65">{L("موافقة التواصل", "Contact consent")}</dt><dd dir="ltr" className="rtl:text-right">{d.consent === true && text(d.consent_at) ? when(text(d.consent_at)) : "—"}</dd></div>
        </>}
      </dl>
      {safeLocation && <p className="mt-3 text-sm">{L("موقع المناسبة: ", "Event location: ")}<a href={safeLocation} target="_blank" rel="noopener noreferrer" dir="ltr" className="break-all text-primary underline underline-offset-4">{safeLocation}</a></p>}
      {order ? (
        <details className="mt-3 text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center text-foreground/80">{L(`البنود (${items.length})`, `Items (${items.length})`)}</summary>
          <ul className="mt-1 space-y-1.5">
            {items.map((i, n) => (
              <li key={n} className="flex items-baseline justify-between gap-3 border-t border-border pt-1.5">
                <span>{text(i.name)}{Number(i.qty) > 1 ? ` × ${i.qty}` : ""}{text(i.detail) && <small className="block text-xs text-foreground/65">{text(i.detail)}</small>}</span>
                <span className="whitespace-nowrap font-numeric">{fmtNumber((Number(i.unit) || 0) * (Number(i.qty) || 1))}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : <p className="mt-3 text-xs text-foreground/60">{L("طلب من صفحة الباقة (قبل «ثبّت طلبك»).", "A request from the package page (before the confirmation steps).")}</p>}
    </li>
  );
}

/** Read-only list of customer requests for the team: package requests and services-only orders. Nothing here writes. */
export const AdminRequestsPanel = () => {
  const q = useQuery({ queryKey: ["admin-order-requests"], queryFn: listTeamRequests });
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-arabic text-lg font-semibold text-foreground">{L("الطلبات", "Requests")}</h2>
        {q.data && <span className="text-sm text-foreground/65">{L(`${fmtNumber(q.data.length)} طلب`, `${fmtNumber(q.data.length)} requests`)}</span>}
      </div>
      {q.isError ? <p className="text-sm text-destructive" role="alert">{L("ما قدرنا نحمّل الطلبات.", "We could not load the requests.")}</p>
        : q.isLoading ? <p className="text-sm text-foreground/65" role="status">{L("نحمّل الطلبات…", "Loading the requests…")}</p>
          : q.data?.length ? <ul className="space-y-3">{q.data.map(r => <Row key={`${r.source}-${r.id}`} r={r} />)}</ul>
            : <p className="text-sm text-foreground/65">{L("ما فيه طلبات للحين.", "No requests yet.")}</p>}
      <p className="text-xs text-foreground/60">{L("عرض فقط. الطلبات فيها الاسم والجوال، وهي لفريق تِكله فقط.", "Read only. Requests hold names and phones and are for the TKLH team only.")}</p>
    </div>
  );
};
