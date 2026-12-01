import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, ShieldAlert, ShieldCheck, KeyRound, Ban, UserCog, RefreshCw } from "lucide-react";
import { L } from "@/i18n/bilingual";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/tekillah/EmptyState";

type AuditRow = {
  id: number;
  created_at: string;
  event_type: string;
  severity: string;
  actor_role: string | null;
  subject: string | null;
  target_table: string | null;
  ip_address: string | null;
  details: Record<string, unknown> | null;
};

type Filter = "all" | "failed" | "blocked" | "permissions" | "payments" | "admin";

const HOUR = 60 * 60 * 1000;

const eventLabel = (type: string) =>
  ({
    login_success: L("دخول ناجح", "Sign-in"),
    login_failed: L("محاولة دخول فاشلة", "Failed sign-in"),
    logout: L("تسجيل خروج", "Sign-out"),
    blocked_request: L("محاولة محجوبة", "Blocked attempt"),
    permission_change: L("تغيير صلاحية", "Permission change"),
    payment_event: L("حدث دفع", "Payment event"),
    admin_action: L("إجراء إداري", "Admin action"),
    account_created: L("حساب جديد", "New account"),
    password_changed: L("تغيير كلمة المرور", "Password changed"),
    password_reset_requested: L("طلب استعادة كلمة المرور", "Password reset requested"),
  })[type] ?? type;

const severityClass = (severity: string) =>
  severity === "alert"
    ? "bg-destructive text-destructive-foreground"
    : severity === "warn"
      ? "bg-accent text-accent-foreground"
      : "bg-secondary text-secondary-foreground";

const describe = (row: AuditRow) => {
  const d = row.details ?? {};
  const parts: string[] = [];
  if (row.target_table) parts.push(row.target_table);
  for (const [key, value] of Object.entries(d)) {
    if (key === "op" || key === "source") continue;
    if (value && typeof value === "object" && "to" in (value as Record<string, unknown>)) {
      const change = value as { from?: unknown; to?: unknown };
      parts.push(`${key}: ${String(change.from ?? "—")} → ${String(change.to ?? "—")}`);
    } else if (value !== null && value !== undefined) {
      parts.push(`${key}: ${String(value)}`);
    }
  }
  return parts.join(" · ").slice(0, 220);
};

/**
 * Admin-only view of the append-only security log. Rows are readable only by
 * administrators (enforced by the database), and nothing here can edit them.
 */
export const AdminSecurityPanel = () => {
  const [filter, setFilter] = useState<Filter>("all");

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["admin-audit-logs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_logs")
        .select("id, created_at, event_type, severity, actor_role, subject, target_table, ip_address, details")
        .order("created_at", { ascending: false })
        .limit(400);
      if (error) throw error;
      return (data ?? []) as AuditRow[];
    },
  });

  const rows = useMemo(() => data ?? [], [data]);

  const stats = useMemo(() => {
    const dayAgo = Date.now() - 24 * HOUR;
    const recent = rows.filter((r) => new Date(r.created_at).getTime() >= dayAgo);
    const failed = recent.filter((r) => r.event_type === "login_failed");
    const perAddress = new Map<string, number>();
    for (const r of failed) {
      const key = r.ip_address ?? r.subject ?? "—";
      perAddress.set(key, (perAddress.get(key) ?? 0) + 1);
    }
    const suspicious = [...perAddress.entries()].filter(([, n]) => n >= 5).sort((a, b) => b[1] - a[1]);
    return {
      failed: failed.length,
      blocked: recent.filter((r) => r.event_type === "blocked_request").length,
      permissions: recent.filter((r) => r.event_type === "permission_change").length,
      suspicious,
    };
  }, [rows]);

  const visible = useMemo(() => {
    switch (filter) {
      case "failed": return rows.filter((r) => r.event_type === "login_failed");
      case "blocked": return rows.filter((r) => r.event_type === "blocked_request");
      case "permissions": return rows.filter((r) => r.event_type === "permission_change");
      case "payments": return rows.filter((r) => r.event_type === "payment_event");
      case "admin": return rows.filter((r) => r.event_type === "admin_action");
      default: return rows;
    }
  }, [rows, filter]);

  const FILTERS: Array<{ key: Filter; label: string }> = [
    { key: "all", label: L("الكل", "All") },
    { key: "failed", label: L("دخول فاشل", "Failed sign-ins") },
    { key: "blocked", label: L("محجوبة", "Blocked") },
    { key: "permissions", label: L("الصلاحيات", "Permissions") },
    { key: "payments", label: L("المدفوعات", "Payments") },
    { key: "admin", label: L("إجراءات إدارية", "Admin actions") },
  ];

  if (isLoading) {
    return <div className="grid place-items-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }
  if (isError) {
    return <EmptyState icon={ShieldAlert} title={L("تعذر تحميل سجل الأمان", "Could not load the security log")} description={L("حاول مرة أخرى بعد قليل.", "Please try again shortly.")} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-arabic text-lg font-bold text-foreground">{L("الأمان وسجل النشاط", "Security & activity log")}</h2>
          <p className="text-xs text-foreground/60">{L("سجل لا يمكن تعديله أو حذفه، ويقرؤه المسؤولون فقط.", "This log cannot be edited or deleted and only administrators can read it.")}</p>
        </div>
        <Button variant="outline" size="sm" className="rounded-full" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`me-1 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> {L("تحديث", "Refresh")}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard Icon={KeyRound} label={L("محاولات دخول فاشلة (24 ساعة)", "Failed sign-ins (24h)")} value={stats.failed} />
        <StatCard Icon={Ban} label={L("محاولات محجوبة (24 ساعة)", "Blocked attempts (24h)")} value={stats.blocked} />
        <StatCard Icon={UserCog} label={L("تغييرات الصلاحيات (24 ساعة)", "Permission changes (24h)")} value={stats.permissions} />
      </div>

      <section className="rounded-2xl border border-border bg-card p-4 shadow-card">
        <h3 className="mb-2 flex items-center gap-2 font-arabic text-sm font-bold text-foreground">
          <ShieldAlert className="h-4 w-4 text-destructive" /> {L("نشاط مريب", "Suspicious activity")}
        </h3>
        {stats.suspicious.length === 0 ? (
          <p className="flex items-center gap-2 text-xs text-foreground/60">
            <ShieldCheck className="h-4 w-4 text-primary" />
            {L("لا يوجد عنوان تكررت منه 5 محاولات فاشلة أو أكثر خلال 24 ساعة.", "No address has 5 or more failed sign-ins in the last 24 hours.")}
          </p>
        ) : (
          <ul className="space-y-1.5 text-xs">
            {stats.suspicious.map(([address, count]) => (
              <li key={address} className="flex items-center justify-between rounded-xl bg-destructive/10 px-3 py-2">
                <span dir="ltr" className="font-mono text-foreground">{address}</span>
                <span className="font-bold text-destructive">{count} {L("محاولة فاشلة", "failed attempts")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`rounded-full border px-3 py-1.5 font-arabic text-xs font-bold transition ${
              filter === key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground/70 hover:bg-secondary/50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={ShieldCheck} title={L("لا توجد أحداث", "No events")} description={L("ستظهر الأحداث هنا فور وقوعها.", "Events appear here as they happen.")} />
      ) : (
        <ul className="space-y-2">
          {visible.map((row) => (
            <li key={row.id} className="rounded-2xl border border-border bg-card p-3 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={severityClass(row.severity)}>{eventLabel(row.event_type)}</Badge>
                  {row.subject && <span dir="ltr" className="font-mono text-xs text-foreground/70">{row.subject}</span>}
                  {row.actor_role && <span className="text-[11px] text-foreground/50">{row.actor_role}</span>}
                </div>
                <time dir="ltr" className="text-[11px] text-foreground/55">{new Date(row.created_at).toLocaleString()}</time>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-foreground/60">
                <span className="break-all">{describe(row) || "—"}</span>
                {row.ip_address && <span dir="ltr" className="font-mono">{row.ip_address}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const StatCard = ({ Icon, label, value }: { Icon: typeof KeyRound; label: string; value: number }) => (
  <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
    <div className="flex items-center gap-2 text-xs text-foreground/60"><Icon className="h-4 w-4 text-primary" /> {label}</div>
    <div className="mt-2 font-arabic text-2xl font-bold text-foreground">{value}</div>
  </div>
);
