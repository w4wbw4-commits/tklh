import { safeRedirectPath } from "@/lib/security/redirect";
import { L } from "@/i18n/bilingual";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, Loader2 } from "lucide-react";
import { partnerService } from "@/domain";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/tekillah/PasswordInput";
import { PartnerAuthShell, PhoneField } from "@/components/tekillah/vendor/PartnerAuthShell";
import { formatSaudiLocal, normalizeSaudiPhone } from "@/lib/phone";

/**
 * Partner sign-in — mobile number + password.
 * The account is created at registration; the vendor role (and therefore portal
 * access) is granted only after admin approval, enforced by RLS and the
 * RequirePartner guard.
 */
const PartnerLogin = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const redirect = safeRedirectPath(params.get("redirect"), "/partner");

  const [phoneLocal, setPhoneLocal] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const phone = normalizeSaudiPhone(phoneLocal);
    if (!phone) {
      toast.error(L("أدخل رقم جوال سعودي صحيح (5XXXXXXXX)", "Enter a valid Saudi mobile number (5XXXXXXXX)"));
      return;
    }
    if (!password) {
      toast.error(L("أدخل كلمة المرور", "Enter password"));
      return;
    }
    setBusy(true);
    const { error } = await partnerService.signInWithPhonePassword(phone, password);
    setBusy(false);
    if (error) {
      toast.error(L("رقم الجوال أو كلمة المرور غير صحيحة", "Incorrect mobile number or password"));
      return;
    }
    navigate(redirect, { replace: true });
  };

  return (
    <PartnerAuthShell
      title={L("دخول الشركاء | تِكله", "Partner Login | Tekle")}
      description={L("سجّل الدخول إلى لوحة تحكم الشريك في تِكله برقم جوالك وكلمة المرور.", "Log in to Tikkle Partner Dashboard with your mobile number and password.")}
      canonical="/partner/login"
      eyebrow={L("لوحة تحكم الشريك", "Partner Dashboard")}
      heading={L("تسجيل الدخول", "Login")}
      sub={L("أدخل رقم جوالك وكلمة المرور للوصول إلى حجوزاتك وتقويمك وفواتيرك.", "Enter your mobile number and password to access your bookings, calendar, and invoices.")}
      footer={
        <>
          {L("ليس لديك حساب؟", "Don't have an account?")}{" "}
          <Link to="/partner/register" className="font-semibold text-primary underline-offset-4 hover:underline">
            {L("سجل كمزود خدمة جديد", "Register as a New Service Provider")}
          </Link>
        </>
      }
    >
      <div className="space-y-2">
        <Label htmlFor="pl-phone">{L(L("رقم الجوال", "Mobile Number"), "Mobile Number")}</Label>
        <PhoneField id="pl-phone" value={formatSaudiLocal(phoneLocal)} onChange={setPhoneLocal} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="pl-pass">{L(L("كلمة المرور", "Password"), "Password")}</Label>
        <PasswordInput
          id="pl-pass"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          placeholder="••••••••"
          show={show}
          onToggle={() => setShow((s) => !s)}
          t={(k) => (k === "auth.hidePassword" ? L("إخفاء كلمة المرور", "Hide Password") : L("إظهار كلمة المرور", "Show Password"))}
        />
      </div>

      <Button
        onClick={submit}
        disabled={busy}
        className="h-12 w-full rounded-full bg-primary-deep text-base text-primary-foreground hover:bg-primary-deep/90"
      >
        {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
        {L("دخول", "Login")}
        <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
      </Button>

      <p className="text-center text-sm">
        <Link to="/partner/forgot-password" className="text-primary underline-offset-4 hover:underline">
          {L("نسيت كلمة المرور؟", "Forgot Password?")}
        </Link>
      </p>
    </PartnerAuthShell>
  );
};

export default PartnerLogin;
