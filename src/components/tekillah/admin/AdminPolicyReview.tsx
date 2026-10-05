import { L } from "@/i18n/bilingual";
import { useEffect, useState } from "react";
import { ScrollText, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { listVendorPolicies, reviewVendorPolicy } from "@/domain/vendors/service";
import { CATEGORY_LABELS } from "@/components/tekillah/vendor/types";

type Status = "pending_approval" | "approved" | "rejected";
interface PolicyRow {
  id: string;
  business_name: string;
  category: string;
  city: string | null;
  cancellation_policy: string | null;
  cancellation_policy_status: Status | null;
  cancellation_policy_notes: string | null;
  cancellation_policy_submitted_at: string | null;
}

const STATUS: Record<Status, { label: string; cls: string }> = {
  pending_approval: { label: L("بانتظار المراجعة", "Pending Review"), cls: "bg-booking-pending/15 text-booking-pending" },
  approved: { label: L("معتمدة", "Approved"), cls: "bg-primary/10 text-primary" },
  rejected: { label: L("مرفوضة", "Rejected"), cls: "bg-destructive/10 text-destructive" },
};

const FILTERS: Array<{ key: Status | "all"; label: string }> = [
  { key: "pending_approval", label: L("بانتظار المراجعة", "Pending Review") },
  { key: "approved", label: L("معتمدة", "Approved") },
  { key: "rejected", label: L("مرفوضة", "Rejected") },
  { key: "all", label: L("الكل", "All") },
];

export const AdminPolicyReview = () => {
  const [rows, setRows] = useState<PolicyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Status | "all">("pending_approval");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const { data } = await listVendorPolicies();
    setRows((data as PolicyRow[] | null) ?? []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const act = async (r: PolicyRow, status: "approved" | "rejected") => {
    const note = (notes[r.id] ?? "").trim();
    if (status === "rejected" && note.length < 3) {
      toast({ title: L("اكتب سبب الرفض", "Enter rejection reason"), description: L("يظهر السبب للشريك ليعدّل سياسته.", "Reason shown to partner to adjust their policy."), variant: "destructive" });
      return;
    }
    setBusy(r.id);
    const { error } = await reviewVendorPolicy(r.id, status, note || null);
    setBusy(null);
    if (error) {
      toast({ title: L("تعذّر الحفظ", "Failed to Save"), description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: status === "approved" ? L("تم اعتماد السياسة", "Policy Adopted") : L("تم رفض السياسة", "Policy rejected") });
    load();
  };

  const shown = rows.filter((r) => filter === "all" || r.cancellation_policy_status === filter);
  const count = (k: Status) => rows.filter((r) => r.cancellation_policy_status === k).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Button key={f.key} size="sm" variant={filter === f.key ? "default" : "outline"} onClick={() => setFilter(f.key)}>
            {f.label}
            {f.key !== "all" && <span className="ms-1.5 opacity-70">({count(f.key)})</span>}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 text-center text-muted-foreground">{L("جارٍ التحميل…", "Loading…")}</div>
      ) : shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center text-muted-foreground">
          <ScrollText className="mx-auto mb-2 h-8 w-8 opacity-50" />
          {L("لا توجد سياسات في هذا القسم", "No policies in this section")}
        </div>
      ) : (
        shown.map((r) => {
          const st = r.cancellation_policy_status ? STATUS[r.cancellation_policy_status] : null;
          return (
            <div key={r.id} className="rounded-2xl border border-border bg-card p-4 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-foreground">{r.business_name}</div>
                  <div className="text-xs text-muted-foreground">
                    {CATEGORY_LABELS[r.category] ?? r.category}
                    {r.city ? ` · ${r.city}` : ""}
                    {r.cancellation_policy_submitted_at
                      ? ` · قُدّمت ${new Date(r.cancellation_policy_submitted_at).toLocaleDateString("ar-SA")}`
                      : ""}
                  </div>
                </div>
                {st && <Badge className={st.cls}>{st.label}</Badge>}
              </div>
              <div className="mt-3 whitespace-pre-wrap rounded-xl bg-muted/50 p-3 text-sm leading-7 text-foreground">
                {r.cancellation_policy}
              </div>
              {r.cancellation_policy_notes && (
                <div className="mt-2 text-xs text-muted-foreground">ملاحظات سابقة: {r.cancellation_policy_notes}</div>
              )}
              <Textarea
                className="mt-3"
                rows={2}
                placeholder={L("ملاحظات للشريك (إلزامية عند الرفض)", "Notes for Partner (Mandatory upon rejection)")}
                value={notes[r.id] ?? ""}
                onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" disabled={busy === r.id || r.cancellation_policy_status === "approved"} onClick={() => act(r, "approved")}>
                  <Check className="me-1 h-4 w-4" /> {L("اعتماد", "Approve")}
                </Button>
                <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => act(r, "rejected")}>
                  <X className="me-1 h-4 w-4" /> {L("رفض", "Reject")}
                </Button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};
