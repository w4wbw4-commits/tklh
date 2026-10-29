#!/usr/bin/env python3
"""Generates the frontend candidate inside a COPY of the project (never the
live tree). Usage: apply_ui_candidate.py <copy-root>. Every replacement must
match exactly once, otherwise the script aborts (source drifted -> re-review).
The resulting diffs are stored as ui/*.patch for review."""
import json, sys, pathlib

root = pathlib.Path(sys.argv[1])
if root.resolve() == pathlib.Path("/dev-server").resolve():
    sys.exit("refusing to modify the live project tree")

def edit(rel, pairs):
    p = root / rel
    s = p.read_text()
    for old, new in pairs:
        n = s.count(old)
        if n != 1:
            sys.exit(f"{rel}: expected 1 match, found {n} for: {old[:70]!r}")
        s = s.replace(old, new)
    p.write_text(s)

# ---------------------------------------------------------------- phone.ts --
edit("src/lib/phone.ts", [
("""const invokeOtp = async <T>(body: Record<string, unknown>): Promise<T> => {
  const { data, error } = await functionsService.invokePhoneOtp(body);
  if (error) throw error;
  const payload = data as (T & { error?: string }) | null;
  if (!payload || payload.error) throw new Error(payload?.error ?? "otp_failed");
  return payload as T;
};""",
"""/** Server error code (e.g. "sms_unavailable", "resend_cooldown"); never contains secrets. */
export class OtpError extends Error {
  constructor(public readonly code: string, public readonly retryAfterSeconds?: number) {
    super(code);
  }
}

const invokeOtp = async <T>(body: Record<string, unknown>): Promise<T> => {
  const { data, error } = await functionsService.invokePhoneOtp(body);
  if (error) {
    const ctx = (error as { context?: { json?: () => Promise<{ error?: string; retryAfterSeconds?: number }> } }).context;
    const parsed = ctx?.json ? await ctx.json().catch(() => null) : null;
    throw new OtpError(parsed?.error ?? "otp_failed", parsed?.retryAfterSeconds);
  }
  const payload = data as (T & { error?: string }) | null;
  if (!payload || payload.error) throw new OtpError(payload?.error ?? "otp_failed");
  return payload as T;
};"""),
("""/**
 * Ask the server to issue a code. Returns the code only while SMS delivery is
 * not configured (the server decides via `PHONE_OTP_DEV_ECHO`).
 */
export const requestOtp = async (phoneE164: string): Promise<{ devCode?: string }> =>
  invokeOtp<{ ok: true; devCode?: string }>({ action: "send", phone: phoneE164 });

export interface VerifyOtpResult {
  userId: string;
  email: string;
  password: string;""",
"""export interface OtpChallenge {
  challengeId: string;
  resendAfterSeconds: number;
}

/** Ask the server to send a code by SMS. The code itself never reaches the browser. */
export const requestOtp = async (phoneE164: string): Promise<OtpChallenge> =>
  invokeOtp<{ ok: true } & OtpChallenge>({ action: "send", phone: phoneE164 });

export interface VerifyOtpResult {
  /** Single-use session credential: exchange immediately, never store or log. */
  tokenHash: string;"""),
("""/**
 * Verify the code server-side. On success the server provisions the account and
 * returns single-use credentials for the immediate sign-in, plus whether the
 * profile (name + email) still has to be collected.
 */
export const verifyOtpAndGetCredentials = async (
  phoneE164: string,
  code: string,""",
"""/**
 * Verify the code server-side. On success the server provisions the account (if
 * new) and returns a single-use session token hash — no password is created,
 * changed or returned — plus whether the profile still has to be collected.
 */
export const verifyOtpForSession = async (
  phoneE164: string,
  challengeId: string,
  code: string,"""),
("""    action: "verify",
    phone: phoneE164,
    code: code.trim(),""",
"""    action: "verify",
    phone: phoneE164,
    challengeId,
    code: code.trim(),"""),
])

# --------------------------------------------------------- auth service ----
edit("src/domain/auth/service.ts", [
("""export const signUpWithPassword = (""",
"""/** Exchanges the single-use token hash from phone-otp for a session. */
export const signInWithTokenHash = (tokenHash: string) =>
  db.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });

export const signUpWithPassword = ("""),
])

# ---------------------------------------------------------------- Auth.tsx --
edit("src/pages/Auth.tsx", [
("""  requestOtp,
  verifyOtpAndGetCredentials,
} from "@/lib/phone";""",
"""  OtpError,
  requestOtp,
  verifyOtpForSession,
} from "@/lib/phone";"""),
("""  const [phoneE164, setPhoneE164] = useState<string | null>(null);""",
"""  const [phoneE164, setPhoneE164] = useState<string | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);"""),
("""  const showDevCodeToast = (code?: string) => {
    if (!code) {
      toast.success(t("auth.phone.codeSentDevDesc"));
      return;
    }
    toast.success(t("auth.phone.codeSentDev", { code }), {
      duration: 12000,
      description: t("auth.phone.codeSentDevDesc"),
      action: {
        label: t("auth.phone.copyCode"),
        onClick: () => {
          navigator.clipboard?.writeText(code).catch(() => {});
          toast.success(t("auth.phone.codeCopied"));
        },
      },
    });
  };""",
"""  const notifySendError = (e: unknown) => {
    const err = e instanceof OtpError ? e : null;
    if (err?.code === "resend_cooldown") {
      if (err.retryAfterSeconds) setResendCooldown(err.retryAfterSeconds);
      toast.error(t("auth.phone.errors.resendWait", { seconds: err.retryAfterSeconds ?? 60 }));
    } else if (err?.code === "rate_limited") {
      toast.error(t("auth.phone.errors.rateLimited"));
    } else if (err?.code === "sms_unavailable") {
      toast.error(t("auth.phone.errors.smsUnavailable"));
    } else {
      toast.error(t("auth.phone.errors.sendFailed"));
    }
  };"""),
("""      const { devCode } = await requestOtp(normalized);
      setPhoneE164(normalized);
      setStage("otp");
      setResendCooldown(30);
      setOtp("");
      setOtpError(null);
      setOtpVerified(false);
      showDevCodeToast(devCode);
    } catch {
      toast.error(t("auth.phone.errors.sendFailed"));
    } finally {""",
"""      const sent = await requestOtp(normalized);
      setPhoneE164(normalized);
      setChallengeId(sent.challengeId);
      setStage("otp");
      setResendCooldown(sent.resendAfterSeconds || 60);
      setOtp("");
      setOtpError(null);
      setOtpVerified(false);
      toast.success(t("auth.phone.codeSent"));
    } catch (err) {
      notifySendError(err);
    } finally {"""),
("""    if (!phoneE164 || verifyInFlightRef.current) return;""",
"""    if (!phoneE164 || !challengeId || verifyInFlightRef.current) return;"""),
("""      // The code is validated on the server; it also returns single-use
      // credentials for the immediate sign-in.
      const { userId, email, password, needsProfile, displayName, contactEmail: savedEmail } =
        await verifyOtpAndGetCredentials(phoneE164, code);
      setOtpVerified(true);
      if (needsProfile) holdForProfileRef.current = true;

      const { data: signInData, error: signInError } = await authService.signInWithPassword(email, password);
      if (signInError || !signInData.user) throw signInError ?? new Error("Sign-in failed");

      const uid = userId ?? signInData.user.id;""",
"""      // The code is validated on the server, which returns a single-use
      // session token hash (no password is created, changed or returned).
      const { tokenHash, needsProfile, displayName, contactEmail: savedEmail } =
        await verifyOtpForSession(phoneE164, challengeId, code);
      setOtpVerified(true);
      if (needsProfile) holdForProfileRef.current = true;

      const { data: signInData, error: signInError } = await authService.signInWithTokenHash(tokenHash);
      if (signInError || !signInData.user) throw new OtpError("session_unavailable");

      const email = phoneToSyntheticEmail(phoneE164);
      const uid = signInData.user.id;"""),
("""    } catch {
      holdForProfileRef.current = false;
      setOtpVerified(false);
      setOtpError(t("auth.phone.errors.codeInvalid"));
    } finally {""",
"""    } catch (err) {
      holdForProfileRef.current = false;
      setOtpVerified(false);
      const errCode = err instanceof OtpError ? err.code : "";
      if (errCode === "session_unavailable") {
        // The code was already used; a new one is required.
        setChallengeId(null);
        setOtp("");
        setOtpError(t("auth.phone.errors.authFailed"));
      } else if (errCode === "too_many_attempts") {
        setChallengeId(null);
        setOtpError(t("auth.phone.errors.tooManyAttempts"));
      } else {
        setOtpError(t("auth.phone.errors.codeInvalid"));
      }
    } finally {"""),
("""      const { devCode } = await requestOtp(phoneE164);
      setResendCooldown(30);
      setOtp("");
      setOtpError(null);
      setOtpVerified(false);
      showDevCodeToast(devCode);
    } catch {
      toast.error(t("auth.phone.errors.sendFailed"));
    } finally {""",
"""      const sent = await requestOtp(phoneE164);
      setChallengeId(sent.challengeId);
      setResendCooldown(sent.resendAfterSeconds || 60);
      setOtp("");
      setOtpError(null);
      setOtpVerified(false);
      toast.success(t("auth.phone.codeSent"));
    } catch (err) {
      notifySendError(err);
    } finally {"""),
])

# ------------------------------------------------------------ partner service
edit("src/domain/partner/service.ts", [
("""export interface CodeDelivery {
  ok: true;
  /** True only when a real SMS provider accepted the message. */
  delivered: boolean;
  smsConfigured: boolean;
  /** Present only while no SMS provider is connected (development fallback). */
  devCode?: string;
}""",
"""export interface CodeDelivery {
  ok: true;
  /** Binds the code to this request; send it back with the code. */
  challengeId: string;
  resendAfterSeconds: number;
}"""),
("""/** Creates the auth account only. No vendor role, no vendor profile. */
export const registerPartnerAccount = (phoneE164: string, code: string, password: string) =>
  invoke<{ ok: true; userId: string; email: string }>({
    action: "register", phone: phoneE164, code, password,
  });

export const resetPartnerPassword = (phoneE164: string, code: string, password: string) =>
  invoke<{ ok: true; userId: string; email: string }>({
    action: "reset-password", phone: phoneE164, code, password,
  });""",
"""/** Creates the auth account only. No vendor role, no vendor profile. */
export const registerPartnerAccount = (phoneE164: string, challengeId: string, code: string, password: string) =>
  invoke<{ ok: true }>({
    action: "register", phone: phoneE164, challengeId, code, password,
  });

export const resetPartnerPassword = (phoneE164: string, challengeId: string, code: string, password: string) =>
  invoke<{ ok: true }>({
    action: "reset-password", phone: phoneE164, challengeId, code, password,
  });"""),
])

PARTNER_ERRORS_AR_EN = {
    "sms_unavailable": ("خدمة الرسائل غير متاحة حاليًا، حاول لاحقًا", "SMS service is unavailable right now, try again later"),
    "resend_cooldown": ("انتظر دقيقة قبل طلب رمز جديد", "Wait a minute before requesting a new code"),
    "too_many_attempts": ("محاولات كثيرة، اطلب رمزًا جديدًا", "Too many attempts, request a new code"),
    "unavailable": ("تعذر إكمال العملية الآن، اطلب رمزًا جديدًا وحاول مرة أخرى", "Could not complete now, request a new code and try again"),
}
def extra_errors():
    return "".join(f'    {k}: L("{a}", "{e}"),\n' for k, (a, e) in PARTNER_ERRORS_AR_EN.items())

# ------------------------------------------------------- PartnerRegister.tsx
edit("src/pages/partner/PartnerRegister.tsx", [
("""import { TempOtpNotice } from "@/components/tekillah/vendor/TempOtpNotice";\n""", ""),
("""    pwned_password: L("كلمة المرور هذه شائعة ومكشوفة في تسريبات — اختر كلمة مرور أقوى", "This password is common and exposed in breaches — choose a stronger password"),
  })[code] ?? L("تعذر إكمال العملية، حاول مرة أخرى", "Could not complete operation, please try again");

const PartnerRegister""",
"""    pwned_password: L("كلمة المرور هذه شائعة ومكشوفة في تسريبات — اختر كلمة مرور أقوى", "This password is common and exposed in breaches — choose a stronger password"),
""" + extra_errors() + """  })[code] ?? L("تعذر إكمال العملية، حاول مرة أخرى", "Could not complete operation, please try again");

const PartnerRegister"""),
("""  const [notDelivered, setNotDelivered] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);""",
"""  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);"""),
("""      const res = await partnerService.sendPartnerCode(phone, "register");
      setNotDelivered(!res.delivered);
      setDevCode(res.devCode ?? null);
      setCodeSent(true);
      if (res.delivered) toast.success(L("أرسلنا رمز التحقق إلى جوالك", "We sent a verification code to your mobile"));
      else if (res.devCode) {
        setCode(res.devCode);
        toast.info(L("رمزك المؤقت معروض في الصفحة", "Your temporary code is displayed on the page"));
      }
    } catch (e) {""",
"""      const res = await partnerService.sendPartnerCode(phone, "register");
      setChallengeId(res.challengeId);
      setCode("");
      setCodeSent(true);
      // Generic on purpose (Phase 1B): the same message whether or not the number is registered.
      // An existing owner receives an SMS explaining how to sign in instead of a code.
      toast.success(L("أرسلنا رسالة نصية إلى جوالك. إذا كان الرقم مسجّلًا لدينا فستوضح الرسالة طريقة الدخول.", "We sent an SMS to your mobile. If this number is already registered, the message explains how to sign in."));
    } catch (e) {"""),
("""    if (!phone) return;
    const parsed = accountSchema.safeParse({ password });""",
"""    if (!phone || !challengeId) return;
    const parsed = accountSchema.safeParse({ password });"""),
("""      const res = await partnerService.registerPartnerAccount(phone, code.trim(), password);
      const { error } = await partnerService.signInWithPhonePassword(phone, password);
      if (error) throw new Error("unexpected_error");
      try {
        await doSubmit(res.userId, phone);""",
"""      await partnerService.registerPartnerAccount(phone, challengeId, code.trim(), password);
      const { data: signedIn, error } = await partnerService.signInWithPhonePassword(phone, password);
      if (error || !signedIn.user) throw new Error("unexpected_error");
      try {
        await doSubmit(signedIn.user.id, phone);"""),
("""              {notDelivered ? <TempOtpNotice code={devCode} /> : null}\n\n""", ""),
])

# ------------------------------------------------- PartnerForgotPassword.tsx
edit("src/pages/partner/PartnerForgotPassword.tsx", [
("""import { TempOtpNotice } from "@/components/tekillah/vendor/TempOtpNotice";\n""", ""),
("""    pwned_password: L("كلمة المرور هذه شائعة ومكشوفة في تسريبات — اختر كلمة مرور أقوى", "This password is common and exposed in breaches — choose a stronger password"),
  })[code]""",
"""    pwned_password: L("كلمة المرور هذه شائعة ومكشوفة في تسريبات — اختر كلمة مرور أقوى", "This password is common and exposed in breaches — choose a stronger password"),
""" + extra_errors() + """  })[code]"""),
("""  const [notDelivered, setNotDelivered] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);""",
"""  const [challengeId, setChallengeId] = useState<string | null>(null);"""),
("""      const res = await partnerService.sendPartnerCode(phone, "reset");
      setNotDelivered(!res.delivered);
      setDevCode(res.devCode ?? null);
      setStage("code");
      if (res.delivered) toast.success(L("أرسلنا رمز التحقق إلى جوالك", "We sent a verification code to your mobile"));
      else if (res.devCode) {
        setCode(res.devCode);
        toast.info(L("رمزك المؤقت معروض في الصفحة", "Your temporary code is displayed on the page"));
      }""",
"""      const res = await partnerService.sendPartnerCode(phone, "reset");
      setChallengeId(res.challengeId);
      setCode("");
      setStage("code");
      // Generic on purpose: the same message whether or not an account exists.
      toast.success(L("إذا كان الرقم مسجّلًا لدينا فسيصلك رمز تحقق برسالة نصية", "If this number is registered, you will receive a verification code by SMS"));"""),
("""    const phone = normalizeSaudiPhone(phoneLocal);
    if (!phone) return;
    setBusy(true);
    try {
      await partnerService.resetPartnerPassword(phone, code.trim(), password);""",
"""    const phone = normalizeSaudiPhone(phoneLocal);
    if (!phone || !challengeId) return;
    setBusy(true);
    try {
      await partnerService.resetPartnerPassword(phone, challengeId, code.trim(), password);"""),
("""          {notDelivered ? <TempOtpNotice code={devCode} /> : null}\n\n""", ""),
])

# --------------------------------------------------------------- locales ----
NEW_KEYS = {
    "en": {"codeSent": "We sent a 6-digit code by SMS.",
           "errors": {"smsUnavailable": "SMS service is unavailable right now. Please try again later.",
                      "rateLimited": "Too many codes requested. Please try again in an hour.",
                      "resendWait": "Please wait {{seconds}}s before requesting a new code.",
                      "tooManyAttempts": "Too many attempts. Please request a new code."}},
    "ar": {"codeSent": "أرسلنا رمزًا من 6 أرقام برسالة نصية.",
           "errors": {"smsUnavailable": "خدمة الرسائل غير متاحة حاليًا. حاول لاحقًا.",
                      "rateLimited": "طلبت رموزًا كثيرة. حاول بعد ساعة.",
                      "resendWait": "انتظر {{seconds}} ثانية قبل طلب رمز جديد.",
                      "tooManyAttempts": "محاولات كثيرة. اطلب رمزًا جديدًا."}},
}
for lang, keys in NEW_KEYS.items():
    p = root / f"src/i18n/locales/{lang}.json"
    original = p.read_text()
    data = json.loads(original)
    phone = data["auth"]["phone"]
    for k in ("codeSentDev", "codeSentDevDesc", "copyCode", "codeCopied"):
        phone.pop(k, None)
    phone["codeSent"] = keys["codeSent"]
    phone["errors"].update(keys["errors"])
    p.write_text(json.dumps(data, ensure_ascii=False, indent=2) + ("\n" if original.endswith("\n") else ""))

# The temporary-code notice exists only to display server-echoed codes.
(root / "src/components/tekillah/vendor/TempOtpNotice.tsx").unlink()

print("ui candidate applied to", root)
