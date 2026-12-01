import { userMessage } from "@/lib/security/errors";
import { L } from "@/i18n/bilingual";
import { useEffect, useState } from "react";
import { Loader2, Inbox, Building2, User, MessageSquare, Mail, ChevronDown, Trash2 } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { leadsService, partnerService } from "@/domain";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { fmtDate, toLatinDigits } from "@/i18n/format";
import { EmptyState } from "@/components/tekillah/EmptyState";
import { buildWhatsappLink } from "@/lib/whatsapp";
import { toast } from "sonner";
import type { Database } from "@/integrations/supabase/types";

type AppStatus = Database["public"]["Enums"]["vendor_application_status"];

interface ApplicationRow {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  entity_type: Database["public"]["Enums"]["applicant_entity_type"];
  service_type: string;
  city: string | null;
  notes: string | null;
  status: AppStatus;
  created_at: string;
}

const STATUSES: AppStatus[] = ["new", "contacted", "approved", "rejected"];

const STATUS_LABEL: Record<AppStatus, string> = {
  new: L("جديد", "New"),
  contacted: L("تم التواصل", "Contacted"),
  approved: L("مقبول", "Accepted"),
  rejected: L("مرفوض", "Rejected"),
};

const SERVICE_LABEL: Record<string, string> = {
  hall: L("قاعات", "Halls"),
  catering: L("ضيافة", "Hospitality"),
  photography: L("تصوير", "Photography"),
  dj: L("صوتيات وDJ", "Audio & DJ"),
  decor: L("تنسيق وديكور", "Coordination and decor"),
  cars: L("سيارات", "Cars"),
};

const statusBadge = (s: AppStatus) => {
  if (s === "new") return "bg-amber-500/15 text-amber-700";
  if (s === "contacted") return "bg-blue-500/15 text-blue-700";
  if (s === "approved") return "bg-emerald-500/15 text-emerald-700";
  return "bg-destructive/15 text-destructive";
};

export const AdminVendorApplications = () => {
  const [rows, setRows] = useState<ApplicationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<AppStatus | "all">("all");

  const load = async () => {
    setLoading(true);
    const { data, error } = await leadsService.listVendorApplicationsForAdmin(filter);
    if (error) {
      toast.error(userMessage(error));
      setRows([]);
    } else {
      setRows((data ?? []) as ApplicationRow[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    return leadsService.subscribeVendorApplications(load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const updateStatus = async (id: string, next: AppStatus) => {
    // Approval is the only path that creates the vendor profile and grants the
    // vendor role — it runs as an admin-checked database function.
    if (next === "approved") {
      const { error } = await partnerService.approveApplication(id);
      if (error) {
        // Applications from the public join form have no account yet: record
        // the approval so the request moves on; the portal account is created
        // when the provider registers through the partner page.
        if (error.message.includes("application_has_no_account")) {
          const { error: statusError } = await leadsService.updateVendorApplicationStatus(id, next);
          if (statusError) { toast.error(statusError.message); return; }
          toast.success(L("تم قبول الطلب — لا يوجد حساب مرتبط به بعد، اطلب من المزود التسجيل عبر صفحة الشركاء لتفعيل لوحته", "Request approved — it has no account yet; ask the provider to register via the partners page to activate their portal"));
          load();
          return;
        }
        toast.error(userMessage(error));
        return;
      }
      toast.success(L("تم قبول الطلب وتفعيل حساب المزود", "Request accepted and provider account activated"));
      load();
      return;
    }
    const { error } = await leadsService.updateVendorApplicationStatus(id, next);
    if (error) { toast.error(userMessage(error)); return; }
    toast.success(L("تم تحديث حالة الطلب", "Request Status Updated"));
    load();
  };

  const removeApplication = async (id: string) => {
    const { error } = await leadsService.deleteVendorApplication(id);
    if (error) { toast.error(userMessage(error)); return; }
    toast.success(L("تم حذف الطلب من القائمة", "Order removed from list"));
    load();
  };

  if (loading) {
    return (
      <div className="grid place-items-center rounded-2xl border border-border bg-card p-12">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-arabic text-lg font-semibold text-foreground">{L(L("طلبات الانضمام", "Join requests"), "Join requests")}</h3>
          <p className="text-sm text-foreground/65">{L(L("مزودو خدمة سجلوا بياناتهم وينتظرون المراجعة والقبول", "Service providers registered their data and are awaiting review and approval"), "Service providers registered their data and are awaiting review and approval")}</p>
        </div>
        <Select value={filter} onValueChange={(v) => setFilter(v as AppStatus | "all")}>
          <SelectTrigger className="h-9 w-44 rounded-full">
            <SelectValue />
            <ChevronDown className="ms-1 h-3.5 w-3.5 opacity-60" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{L(L("كل الطلبات", "All orders"), "All orders")}</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={Inbox} title={L("لا توجد طلبات", "No requests")} description={L("ستظهر هنا طلبات مزودي الخدمة الجديدة فور استلامها.", "New service provider requests will appear here as soon as they are received.")} />
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.id} className="rounded-2xl border border-border bg-card p-4 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-primary/10 text-primary">
                      {r.entity_type === "company" ? <Building2 className="h-4 w-4" /> : <User className="h-4 w-4" />}
                    </span>
                    <span className="font-arabic text-base font-semibold text-foreground">{r.full_name}</span>
                    <Badge className={statusBadge(r.status)}>{STATUS_LABEL[r.status]}</Badge>
                    <Badge variant="outline">{SERVICE_LABEL[r.service_type] ?? r.service_type}</Badge>
                    <Badge variant="outline">{r.entity_type === "company" ? L("مؤسسة", "Institution") : "فرد"}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-foreground/60">
                    <span dir="ltr">{toLatinDigits(r.phone)}</span>
                    <span>·</span>
                    <span dir="ltr" className="inline-flex items-center gap-1"><Mail className="h-3 w-3" />{r.email}</span>
                    {r.city && <><span>·</span><span>{r.city}</span></>}
                    <span>·</span>
                    <span>{fmtDate(r.created_at)}</span>
                  </div>
                  {r.notes && <p className="max-w-2xl text-xs leading-relaxed text-foreground/70">{r.notes}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Select value={r.status} onValueChange={(v) => updateStatus(r.id, v as AppStatus)}>
                    <SelectTrigger className="h-9 w-36 rounded-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button asChild size="sm" className="rounded-full bg-primary text-primary-foreground hover:bg-primary/90">
                    <a
                      href={buildWhatsappLink({
                        number: r.phone,
                        message: `مرحباً ${r.full_name}، معك فريق تِكله بخصوص طلب انضمامك كمزود خدمة.`,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageSquare className="me-1 h-3.5 w-3.5" />
                      {L("واتساب", "WhatsApp")}
                    </a>
                  </Button>
                  {(r.status === "approved" || r.status === "rejected") && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-full border-destructive/30 text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="me-1 h-3.5 w-3.5" />
                          {L("حذف", "Delete")}
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{L(L("حذف الطلب من القائمة", "Delete order from list"), "Delete order from list")}</AlertDialogTitle>
                          <AlertDialogDescription>
                            سيُحذف طلب «{r.full_name}» من قائمة طلبات الانضمام نهائياً. لا يؤثر ذلك على أي حساب مزود خدمة تم إنشاؤه.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>{L(L("إلغاء", "Cancel"), "Cancel")}</AlertDialogCancel>
                          <AlertDialogAction
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={() => removeApplication(r.id)}
                          >
                            {L("حذف", "Delete")}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
