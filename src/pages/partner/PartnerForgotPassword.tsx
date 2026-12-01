import { L } from "@/i18n/bilingual";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, Loader2 } from "lucide-react";
import { partnerService } from "@/domain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/tekillah/PasswordInput";
import { PartnerAuthShell, PhoneField } from "@/components/tekillah/vendor/PartnerAuthShell";
import { TempOtpNotice } from "@/components/tekillah/vendor/TempOtpNotice";
import { formatSaudiLocal, normalizeSaudiPhone } from "@/lib/phone";

const errorText = (code: string) =>
  ({
    no_account: L("لا يوجد حساب شريك مرتبط بهذا الرقم", "No partner account linked to this number"),
    rate_limited: L("تم إرسال عدد كبير من الرموز، حاول بعد ساعة", "Too many codes sent, try again in an hour"),
    invalid_code: L("رمز التحقق غير صحيح", "Invalid verification code"),
    code_expired: L("انتهت صلاحية الرمز، اطلب رمزًا جديدًا", "Code expired, request a new code"),
    weak_password: L("كلمة المرور يجب أن تكون 10 خانات على الأقل وتتضمن حرفًا إنجليزيًا صغيرًا وحرفًا كبيرًا ورقمًا", "Password must be at least 10 characters with a lowercase letter, an uppercase letter and a number and include a letter and a number"),
    pwned_password: L("كلمة المرور هذه شائعة ومكشوفة في تسريبات — اختر كلمة مرور أقوى", "This password is common and exposed in breaches — choose a stronger password"),
  })[code] ?? L("تعذر إكمال العملية، حاول مرة أخرى", "Could not complete operation, please try again");

/**
 * Partner password reset: mobile number → verification code → new password →
 * signed in. No SMS provider is connected yet, so when delivery is not
 * possible we say so plainly instead of pretending a message was sent.
 */
const PartnerForgotPassword = () => {
  const navigate = useNavigate();
  const [stage, setStage] = useState<"phone" | "code">("phone");
  const [phoneLocal, setPhoneLocal] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notDelivered, setNotDelivered] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);

  const sendCode = async () => {
    const phone = normalizeSaudiPhone(phoneLocal);
    if (!phone) {
      toast.error(L("أدخل رقم جوال سعودي صحيح (5XXXXXXXX)", "Enter a valid Saudi mobile number (5XXXXXXXX)"));
      return;
    }
    setBusy(true);
    try {
      const res = await partnerService.sendPartnerCode(phone, "reset");
      setNotDelivered(!res.delivered);
      setDevCode(res.devCode ?? null);
      setStage("code");
      if (res.delivered) toast.success(L("أرسلنا رمز التحقق إلى جوالك", "We sent a verification code to your mobile"));
      else if (res.devCode) {
        setCode(res.devCode);
        toast.info(L("رمزك المؤقت معروض في الصفحة", "Your temporary code is displayed on the page"));
      }
    } catch (e) {
      toast.error(errorText((e as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    const phone = normalizeSaudiPhone(phoneLocal);
    if (!phone) return;
    setBusy(true);
    try {
      await partnerService.resetPartnerPassword(phone, code.trim(), password);
      const { error } = await partnerService.signInWithPhonePassword(phone, password);
      if (error) {
        toast.success(L("تم تحديث كلمة المرور، سجّل الدخول الآن", "Password updated, log in now"));
        navigate("/partner/login", { replace: true });
        return;
      }
      toast.success(L("تم تحديث كلمة المرور", "Password updated"));
      navigate("/partner", { replace: true });
    } catch (e) {
      toast.error(errorText((e as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PartnerAuthShell
      title={L("استعادة كلمة المرور | شركاء تِكله", "Password Recovery | Tekle Partners")}
      description={L("استعد كلمة مرور حساب الشريك في تِكله عبر رقم جوالك.", "Recover your Tekle partner account password via your mobile number.")}
      canonical="/partner/forgot-password"
      eyebrow={L("لوحة تحكم الشريك", "Partner Dashboard")}
      heading={L("نسيت كلمة المرور", "Forgot Password")}
      sub={
        stage === "phone"
          ? L("أدخل رقم جوالك المسجّل وسنرسل لك رمز تحقق لتعيين كلمة مرور جديدة.", "Enter your registered mobile number and we'll send you a verification code to set a new password.")
          : L("أدخل رمز التحقق ثم كلمة المرور الجديدة.", "Enter the verification code, then the new password.")
      }
      footer={
        <Link to="/partner/login" className="font-semibold text-primary underline-offset-4 hover:underline">
          {L("العودة لتسجيل الدخول", "Back to Login")}
        </Link>
      }
    >
      {stage === "phone" ? (
        <>
          <div className="space-y-2">
            <Label htmlFor="pf-phone">{L(L("رقم الجوال", "Mobile Number"), "Mobile Number")}</Label>
            <PhoneField id="pf-phone" value={formatSaudiLocal(phoneLocal)} onChange={setPhoneLocal} />
          </div>
          <Button
            onClick={sendCode}
            disabled={busy}
            className="h-12 w-full rounded-full bg-primary-deep text-base text-primary-foreground hover:bg-primary-deep/90"
          >
            {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
            {L("إرسال رمز التحقق", "Send Verification Code")}
            <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
          </Button>
        </>
      ) : (
        <>
          {notDelivered ? <TempOtpNotice code={devCode} /> : null}

          <div className="space-y-2">
            <Label htmlFor="pf-code">{L(L("رمز التحقق", "Verification Code"), "Verification Code")}</Label>
            <Input
              id="pf-code"
              dir="ltr"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D+/g, ""))}
              placeholder="••••••"
              className="h-12 rounded-xl text-center text-lg tracking-[0.4em]"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="pf-pass">{L(L("كلمة المرور الجديدة", "New Password"), "New Password")}</Label>
            <PasswordInput
              id="pf-pass"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              placeholder={L("10 خانات على الأقل: حرف صغير، حرف كبير، رقم", "At least 10 characters: lowercase, uppercase, number")}
              show={show}
              onToggle={() => setShow((s) => !s)}
              t={(k) => (k === "auth.hidePassword" ? L("إخفاء كلمة المرور", "Hide Password") : L("إظهار كلمة المرور", "Show Password"))}
            />
          </div>

          <Button
            onClick={submit}
            disabled={busy || code.length !== 6 || password.length < 10}
            className="h-12 w-full rounded-full bg-primary-deep text-base text-primary-foreground hover:bg-primary-deep/90"
          >
            {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
            {L("تعيين كلمة المرور والدخول", "Set Password and Log In")}
          </Button>

          <button
            type="button"
            onClick={() => setStage("phone")}
            className="w-full text-center text-sm text-foreground/60 underline-offset-4 hover:underline"
          >
            {L("تغيير رقم الجوال", "Change Mobile Number")}
          </button>
        </>
      )}
    </PartnerAuthShell>
  );
};

export default PartnerForgotPassword;
