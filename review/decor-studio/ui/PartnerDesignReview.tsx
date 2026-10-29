// CANDIDATE ONLY — not imported by the app. A partner-portal screen for an assigned design.
// Reads decor_designs (RLS: assigned partner only) and shows the spec the customer saved, the
// preview regenerated from the design data, and the server quote (never the browser total).
import { Scene2D } from "@/components/tekillah/decor/studio/Scene2D";
import { parseDesign, specText, COORDINATOR_NOTE, FEASIBILITY_NOTE } from "@/lib/decor";
import type { Quote } from "../core/quote.ts";

export interface DesignRow { id: string; design: unknown; status: string; server_quote: Quote | null; created_at: string }

const STATUS: Record<string, string> = { included: "ضمن الأساس", priced: "مسعّر من مخزونك", short: "الكمية غير كافية", missing: "غير موجود بمخزونك" };

export function PartnerDesignReview({ row, onRequote }: { row: DesignRow; onRequote: (id: string) => void }) {
  const design = parseDesign(row.design);
  if (!design) return <p>بيانات التصميم غير صالحة</p>;
  const q = row.server_quote;
  return (
    <section className="pkg-scope" dir="rtl">
      <h2>تصميم العميل · {design.id}</h2>
      <div className="decor-visual"><Scene2D design={design} /></div>
      <pre style={{ whiteSpace: "pre-wrap" }}>{specText(design)}</pre>
      <h3>عرض السعر من الخادم</h3>
      {q ? (
        <>
          <p>{q.available ? "متاح بالتاريخ" : "غير متاح بالتاريخ"} · السعر الأساسي: {q.basePrice ?? "غير محدد"} ر.س</p>
          <table><tbody>{q.lines.map(l => <tr key={l.key}><td>{l.key}</td><td>{l.qty}</td><td>{STATUS[l.status]}</td><td>{l.amount}</td></tr>)}</tbody></table>
          <p>{q.total != null ? `الإجمالي المبدئي: ${q.total} ر.س` : "لا يوجد إجمالي حتى تكتمل البنود"} · {COORDINATOR_NOTE}</p>
        </>
      ) : <p>ما فيه عرض سعر بعد.</p>}
      <button type="button" onClick={() => onRequote(row.id)}>احسب العرض من مخزوني</button>
      <small>{FEASIBILITY_NOTE}</small>
    </section>
  );
}
