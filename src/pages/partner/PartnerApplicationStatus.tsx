import { L } from "@/i18n/bilingual";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, Clock, FileWarning, LogOut, ShieldCheck, XCircle } from "lucide-react";
import { partnerService } from "@/domain";
import { useAuth } from "@/hooks/useAuth";
import { useRoles } from "@/domain/users/guards";
import { Button } from "@/components/ui/button";
import { PartnerAuthShell } from "@/components/tekillah/vendor/PartnerAuthShell";

type Status = "new" | "contacted" | "approved" | "rejected";

/**
 * Landing page for a signed-in partner whose account is not activated yet:
 * shows where the application stands (submitted / changes requested / rejected)
 * and never grants portal access — the vendor role does that.
 */
const PartnerApplicationStatus = () => {
  const { user, signOut } = useAuth();
  const { isVendor, isAdmin, loading: rolesLoading } = useRoles();
  const navigate = useNavigate();
  const [status, setStatus] = useState<Status | null>(null);
  const [notes, setNotes] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!rolesLoading && (isVendor || isAdmin)) navigate("/partner", { replace: true });
  }, [rolesLoading, isVendor, isAdmin, navigate]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await partnerService.getMyApplication(user.id);
      setStatus((data?.status as Status | undefined) ?? null);
      setNotes(data?.review_notes ?? null);
      setLoading(false);
    })();
  }, [user]);

  if (!user) {
    return (
      <PartnerAuthShell
        title={L("حالة طلب الانضمام | شركاء تِكله", "Application Status | Tikkle Partners")}
        description={L("تابع حالة طلب الانضمام كمزود خدمة في تِكله.", "Track your service provider application status.")}
        canonical="/partner/status"
        eyebrow={L("لوحة تحكم الشريك", "Partner Dashboard")}
        heading={L("سجّل الدخول لمتابعة طلبك", "Log in to track your application")}
      >
        <Button asChild className="h-12 w-full rounded-full bg-primary-deep text-primary-foreground hover:bg-primary-deep/90">
          <Link to="/partner/login">{L(L("تسجيل الدخول", "Login"), "Login")}</Link>
        </Button>
      </PartnerAuthShell>
    );
  }

  const view =
    status === "rejected"
      ? { Icon: XCircle, title: L("لم تتم الموافقة على الطلب", "Application not approved"), body: L("راجع الملاحظات أدناه، ويمكنك التواصل مع فريق تِكله أو إرسال طلب محدَّث.", "Review the notes below. You can contact Tikkle team or submit an updated application.") }
      : status === "contacted"
        ? { Icon: FileWarning, title: L("فريق التحقق يطلب تعديلات", "Verification team requests amendments"), body: L("راجع الملاحظات أدناه وحدّث بيانات طلبك ثم أعد الإرسال.", "Review notes below, update your application data, then resubmit.") }
        : status === "approved"
          ? { Icon: ShieldCheck, title: L("تم قبول طلبك", "Your application has been accepted"), body: L("إذا لم تفتح لوحة التحكم تلقائيًا، أعد تسجيل الدخول.", "If the dashboard doesn't open automatically, please log in again.") }
          : status === "new"
            ? { Icon: Clock, title: L("طلبك قيد المراجعة", "Your application is under review"), body: L("فريق تِكله يراجع كل طلب يدويًا. سنُشعرك فور صدور القرار، ويُفتح الوصول للوحة التحكم بعد الموافقة.", "Tekle team manually reviews each application. We'll notify you once a decision is made, and dashboard access will be granted upon approval.") }
            : { Icon: FileWarning, title: L("لا يوجد طلب انضمام بعد", "No application yet"), body: L("أكمل نموذج الانضمام لتبدأ المراجعة.", "Complete the joining form to start the review.") };

  return (
    <PartnerAuthShell
      title={L("حالة طلب الانضمام | شركاء تِكله", "Application Status | Tikkle Partners")}
      description={L("تابع حالة طلب الانضمام كمزود خدمة في تِكله.", "Track your service provider application status.")}
      canonical="/partner/status"
      eyebrow={L("لوحة تحكم الشريك", "Partner Dashboard")}
      heading={loading ? L("جارٍ التحميل…", "Loading…") : view.title}
      sub={loading ? undefined : view.body}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { Icon: CheckCircle2, label: L("استلام الطلب", "Receive Order"), done: status !== null },
          { Icon: Clock, label: L("مراجعة الفريق", "Team Review"), done: status === "approved" },
          { Icon: ShieldCheck, label: L("تفعيل الحساب", "Activate Account"), done: status === "approved" },
        ].map(({ Icon, label, done }) => (
          <div
            key={label}
            className={`rounded-2xl border p-4 ${done ? "border-primary/30 bg-primary/5" : "border-border bg-muted/30"}`}
          >
            <Icon className={`h-5 w-5 ${done ? "text-primary" : "text-foreground/40"}`} />
            <div className="mt-2 font-arabic text-sm font-semibold text-foreground">{label}</div>
          </div>
        ))}
      </div>

      {notes ? (
        <div className="rounded-2xl border border-gold/40 bg-gold/10 p-4 text-sm leading-relaxed text-foreground/80">
          <span className="font-semibold">{L(L("ملاحظات فريق التحقق:", "Verification Team Notes:"), "Verification Team Notes:")} </span>
          {notes}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-3">
        {status === null || status === "contacted" || status === "rejected" ? (
          <Button asChild className="rounded-full bg-primary-deep px-6 text-primary-foreground hover:bg-primary-deep/90">
            <Link to="/partner/register">{status === null ? L("إكمال نموذج الانضمام", "Complete Join Form") : L("تحديث الطلب", "Update Order")}</Link>
          </Button>
        ) : null}
        <Button
          variant="outline"
          className="rounded-full border-gold/50 px-6"
          onClick={async () => {
            await signOut();
            navigate("/partner/login", { replace: true });
          }}
        >
          <LogOut className="me-2 h-4 w-4" />
          {L("خروج", "Logout")}
        </Button>
      </div>
    </PartnerAuthShell>
  );
};

export default PartnerApplicationStatus;
