import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { L } from "@/i18n/bilingual";
import { fmtNumber } from "@/i18n/format";

const count = async (table: "survey_responses" | "founding_seats", filter?: (q: any) => any) => {
  let q: any = supabase.from(table).select("id", { count: "exact", head: true });
  if (filter) q = filter(q);
  const { count: c, error } = await q;
  if (error) throw error;
  return c ?? 0;
};

const loadStats = async () => {
  const [total, married, unmarried, members, waitlist] = await Promise.all([
    count("survey_responses"),
    count("survey_responses", q => q.eq("path", "m")),
    count("survey_responses", q => q.eq("path", "u")),
    count("founding_seats", q => q.not("seat_no", "is", null)),
    count("founding_seats", q => q.is("seat_no", null)),
  ]);
  return { total, married, unmarried, members, waitlist };
};

const csvCell = (v: unknown) => {
  let s = v == null ? "" : String(v);
  // Keep spreadsheet apps from running a cell as a formula; a phone like +9665… stays as it is.
  if (/^[=+\-@\t\r]/.test(s) && !/^\+\d+$/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

/** Read-only survey overview for the team: totals and a members export. Nothing here writes. */
export const AdminSurveyPanel = () => {
  const stats = useQuery({ queryKey: ["admin-survey-stats"], queryFn: loadStats });
  const [exporting, setExporting] = useState(false);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const { data: seats, error } = await supabase.from("founding_seats").select("seat_no, created_at, consent_contact_at, user_id").order("seat_no", { ascending: true, nullsFirst: false }).order("created_at", { ascending: true });
      if (error) throw error;
      const ids = (seats ?? []).map(s => s.user_id);
      const profiles = new Map<string, { display_name: string | null; phone: string | null }>();
      for (let i = 0; i < ids.length; i += 200) {
        const { data, error: pe } = await supabase.from("profiles").select("user_id, display_name, phone").in("user_id", ids.slice(i, i + 200));
        if (pe) throw pe;
        (data ?? []).forEach(p => profiles.set(p.user_id, p));
      }
      const head = [L("رقم العضوية", "Membership number"), L("الحالة", "Status"), L("الاسم", "Name"), L("الجوال", "Phone"), L("تاريخ الحجز", "Reserved at"), L("موافقة التواصل", "Contact consent at")];
      const rows = (seats ?? []).map(s => [
        s.seat_no == null ? "" : String(s.seat_no).padStart(4, "0"),
        s.seat_no == null ? L("قائمة الانتظار", "Waiting list") : L("عضو مؤسس", "Founding member"),
        profiles.get(s.user_id)?.display_name ?? "", profiles.get(s.user_id)?.phone ?? "", s.created_at, s.consent_contact_at,
      ]);
      const csv = "\uFEFF" + [head, ...rows].map(r => r.map(csvCell).join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url; a.download = `tklh-founding-members-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch { toast.error(L("ما قدرنا نجهز الملف. جرّب مرة ثانية.", "We could not prepare the file. Please try again.")); }
    finally { setExporting(false); }
  };

  const cards: { label: string; value: number | undefined }[] = [
    { label: L("إجمالي الإجابات", "Total responses"), value: stats.data?.total },
    { label: L("سبق لهم الزواج", "Married before"), value: stats.data?.married },
    { label: L("لم يسبق لهم الزواج", "Not married yet"), value: stats.data?.unmarried },
    { label: L("الأعضاء المؤسسون", "Founding members"), value: stats.data?.members },
    { label: L("قائمة الانتظار", "Waiting list"), value: stats.data?.waitlist },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-arabic text-lg font-semibold text-foreground">{L("الاستبيان", "Survey")}</h2>
        <Button onClick={exportCsv} disabled={exporting} className="h-11 rounded-full bg-primary text-primary-foreground hover:bg-primary/90">
          {exporting ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Download className="me-2 h-4 w-4" />}
          {L("تصدير الأعضاء CSV", "Export members CSV")}
        </Button>
      </div>
      {stats.isError ? (
        <p className="text-sm text-destructive" role="alert">{L("ما قدرنا نحمّل الأرقام.", "We could not load the figures.")}</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {cards.map(c => (
            <div key={c.label} className="rounded-2xl border border-border bg-card p-4 shadow-card">
              <div className="text-xs text-foreground/65">{c.label}</div>
              <div className="mt-1 font-numeric text-2xl font-semibold text-foreground">{c.value == null ? "…" : fmtNumber(c.value)}</div>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-foreground/60">{L("عرض فقط. ملف الأعضاء فيه الاسم والجوال، وهو لفريق تِكله فقط.", "Read only. The members file holds names and phones and is for the TKLH team only.")}</p>
    </div>
  );
};
