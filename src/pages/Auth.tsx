import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { ArrowRight, Building2, CheckCircle2, Loader2, Phone, MessageSquareLock, Pencil, UserRound, Mail } from "lucide-react";
import { Logo } from "@/components/tekillah/Logo";
import { SEO } from "@/components/SEO";
import { authService, usersService } from "@/domain";
import { safeRedirectPath } from "@/lib/security/redirect";
import { useAuth } from "@/hooks/useAuth";
import {
  formatSaudiLocal,
  normalizeSaudiPhone,
  phoneToSyntheticEmail,
  requestOtp,
  verifyOtpAndGetCredentials,
} from "@/lib/phone";
import { upsertCustomerLead } from "@/lib/leads";
import { L } from "@/i18n/bilingual";
import { SURVEY_SETTINGS } from "@/design/survey";
import { FOUNDER_TEXT } from "@/design/founders";
import { getSessionName, setContactConsent } from "@/lib/survey/session";
import { trackSurvey } from "@/lib/survey/track";
import { isPendingPlanReady, loadPendingPlan } from "@/lib/pendingPlan";

type Stage = "choice" | "phone" | "otp" | "profile";

const Auth = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const explicitRedirect = safeRedirectPath(params.get("redirect"), "") || null;

  // Decide where the user should land after auth:
  // - explicit `?redirect=` always wins (e.g. came from /dashboard guard)
  // - else: if a pending guest plan is waiting, go to /dashboard so it
  //   finalises and forwards to /checkout/:bookingId
  // - else: go home.
  const computeRedirect = (emailHint?: string | null, phoneHint?: string | null) => {
    if (explicitRedirect) return explicitRedirect;
    return isPendingPlanReady(loadPendingPlan()) ? "/dashboard" : "/";
  };

  const { user, loading: authLoading } = useAuth();
  // Visitors arriving from the survey sign up for a founding membership: they start at the phone step
  // and tick the contact consent there. The sign-in logic itself is unchanged.
  const fromSurvey = explicitRedirect === "/survey/seat";
  const [stage, setStage] = useState<Stage>(fromSurvey ? "phone" : "choice");
  const [surveyConsent, setSurveyConsent] = useState(false);
  const [surveyConsentError, setSurveyConsentError] = useState(false);
  useEffect(() => { if (fromSurvey) trackSurvey("register_view"); }, [fromSurvey]);
  const [localInput, setLocalInput] = useState("");
  const [phoneE164, setPhoneE164] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpVerified, setOtpVerified] = useState(false);
  const [savingPlan, setSavingPlan] = useState(false);
  const [fullName, setFullName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [profileError, setProfileError] = useState<string | null>(null);
  const [signedUserId, setSignedUserId] = useState<string | null>(null);
  const verifyInFlightRef = useRef(false);
  // Set once the first-time profile step is required, so the auto-redirect
  // effect doesn't skip it after the session is established.
  const holdForProfileRef = useRef(false);

  useEffect(() => {
    if (!authLoading && user && !holdForProfileRef.current) {
      navigate(computeRedirect(), { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, authLoading, navigate]);

  // Cooldown ticker for the "Resend" button
  useEffect(() => {
    if (!resendCooldown) return;
    const id = setTimeout(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(id);
  }, [resendCooldown]);

  const showDevCodeToast = (code?: string) => {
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
  };

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeSaudiPhone(localInput);
    if (!normalized) {
      toast.error(t("auth.phone.errors.invalid"));
      return;
    }
    if (fromSurvey && !surveyConsent) {
      setSurveyConsentError(true);
      return;
    }
    setSubmitting(true);
    try {
      const { devCode } = await requestOtp(normalized);
      if (fromSurvey) setContactConsent(true);
      setPhoneE164(normalized);
      setStage("otp");
      setResendCooldown(30);
      setOtp("");
      setOtpError(null);
      setOtpVerified(false);
      showDevCodeToast(devCode);
    } catch {
      toast.error(t("auth.phone.errors.sendFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (codeOverride?: string) => {
    if (!phoneE164 || verifyInFlightRef.current) return;
    const code = codeOverride ?? otp;
    setOtpError(null);
    setOtpVerified(false);

    if (code.length !== 6) {
      setOtpError(t("auth.phone.errors.codeLength"));
      return;
    }

    verifyInFlightRef.current = true;
    setSubmitting(true);

    try {
      // The code is validated on the server; it also returns single-use
      // credentials for the immediate sign-in.
      const { userId, email, password, needsProfile, displayName, contactEmail: savedEmail } =
        await verifyOtpAndGetCredentials(phoneE164, code);
      setOtpVerified(true);
      if (needsProfile) holdForProfileRef.current = true;

      const { data: signInData, error: signInError } = await authService.signInWithPassword(email, password);
      if (signInError || !signInData.user) throw signInError ?? new Error("Sign-in failed");

      const uid = userId ?? signInData.user.id;
      setSignedUserId(uid);

      upsertCustomerLead({
        userId: uid,
        phone: phoneE164,
        displayName: displayName ?? undefined,
        contactEmail: savedEmail ?? undefined,
        status: "verified",
        source: "phone_otp",
      });

      // First-time user (or missing details): collect name + email before
      // sending them into the app.
      if (needsProfile) {
        setFullName(displayName ?? (fromSurvey ? getSessionName() : ""));
        setContactEmail(savedEmail ?? "");
        setProfileError(null);
        setStage("profile");
        return;
      }

      const hasPendingPlan = isPendingPlanReady(loadPendingPlan());
      if (hasPendingPlan) setSavingPlan(true);

      toast.success(t("auth.phone.verified"));
      const dest = computeRedirect(email, phoneE164);
      setTimeout(() => navigate(dest, { replace: true }), 250);
    } catch {
      holdForProfileRef.current = false;
      setOtpVerified(false);
      setOtpError(t("auth.phone.errors.codeInvalid"));
    } finally {
      setSubmitting(false);
      verifyInFlightRef.current = false;
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneE164) return;
    const name = fullName.trim();
    const mail = contactEmail.trim().toLowerCase();

    if (name.length < 2) {
      setProfileError(t("auth.phone.errors.nameRequired"));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      setProfileError(t("auth.phone.errors.emailRequired"));
      return;
    }

    setProfileError(null);
    setSubmitting(true);
    try {
      const { data: sessionData } = await authService.getUser();
      const uid = signedUserId ?? sessionData.user?.id;
      if (!uid) throw new Error("No session");

      const { error } = await usersService.updateProfile(uid, {
        display_name: name, contact_email: mail, phone: phoneE164,
      });
      if (error) throw error;

      await upsertCustomerLead({
        userId: uid,
        phone: phoneE164,
        displayName: name,
        contactEmail: mail,
        status: "verified",
        source: "phone_otp",
      });

      holdForProfileRef.current = false;
      toast.success(t("auth.phone.profileSaved"));
      if (fromSurvey) trackSurvey("sign_up", { method: "phone" });

      const hasPendingPlan = isPendingPlanReady(loadPendingPlan());
      if (hasPendingPlan) setSavingPlan(true);
      const dest = computeRedirect(sessionData.user?.email ?? null, phoneE164);
      setTimeout(() => navigate(dest, { replace: true }), 250);
    } catch {
      setProfileError(t("auth.phone.errors.profileFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!phoneE164 || resendCooldown > 0) return;
    setSubmitting(true);
    try {
      const { devCode } = await requestOtp(phoneE164);
      setResendCooldown(30);
      setOtp("");
      setOtpError(null);
      setOtpVerified(false);
      showDevCodeToast(devCode);
    } catch {
      toast.error(t("auth.phone.errors.sendFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-gradient-soft">
      <SEO
        title="تسجيل الدخول | TKLH"
        description="سجل الدخول إلى منصة تِكله TKLH عبر رقم جوالك السعودي لإدارة مناسبتك وحجوزاتك."
        canonical="/auth"
        noindex
      />
      <AnimatePresence>
        {savingPlan && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-center bg-background/80 backdrop-blur-md"
          >
            <div className="flex flex-col items-center gap-4 rounded-3xl border border-border bg-card px-10 py-8 shadow-luxury">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="font-arabic text-base font-medium text-foreground">
                {t("auth.phone.savingPlan")}
              </p>
              <p className="text-xs text-foreground/60">{t("auth.phone.savingPlanHint")}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Logo />
        <Link to="/" className="text-sm text-foreground/70 hover:text-foreground">
          {t("common.backToHome")}
        </Link>
      </header>

      <div className="mx-auto flex max-w-md flex-col items-center px-6 pb-20 pt-10">
        {/* Official TKLH lockup */}
        <div className="mb-6 flex justify-center">
          <Logo className="scale-125" />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="w-full"
        >
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              {stage === "choice" ? (
                <UserRound className="h-6 w-6" />
              ) : stage === "phone" ? (
                <Phone className="h-6 w-6" />
              ) : stage === "otp" ? (
                <MessageSquareLock className="h-6 w-6" />
              ) : (
                <UserRound className="h-6 w-6" />
              )}
            </div>
            <h1 className="font-arabic text-2xl font-semibold text-foreground sm:text-3xl">
              {stage === "choice"
                ? t("auth.choice.title")
                : stage === "phone"
                ? t("auth.phone.title")
                : stage === "otp"
                  ? t("auth.phone.otpTitle")
                  : t("auth.phone.profileTitle")}
            </h1>
            <p className="mt-2 text-sm text-foreground/65">
              {stage === "choice"
                ? t("auth.choice.subtitle")
                : stage === "phone"
                ? t("auth.phone.subtitle")
                : stage === "otp"
                  ? t("auth.phone.otpSubtitle", { phone: phoneE164 })
                  : t("auth.phone.profileSubtitle")}
            </p>
          </div>

          <div className="rounded-3xl border border-border bg-card p-6 shadow-luxury sm:p-8">
            <AnimatePresence mode="wait">
              {stage === "choice" ? (
                <motion.div
                  key="account-choice"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25 }}
                  className="grid gap-3 sm:grid-cols-2"
                >
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setStage("phone")}
                    className="h-auto min-h-36 flex-col gap-3 rounded-2xl border-primary/25 bg-background p-5 text-foreground hover:border-primary hover:bg-primary/5 hover:text-foreground"
                  >
                    <span className="grid h-11 w-11 place-items-center rounded-full bg-primary text-primary-foreground">
                      <UserRound className="h-5 w-5" />
                    </span>
                    <span className="font-arabic text-base font-bold">{t("auth.choice.customer")}</span>
                    <span className="whitespace-normal text-center text-xs font-normal leading-relaxed text-foreground/60">
                      {t("auth.choice.customerHint")}
                    </span>
                  </Button>

                  <Button
                    variant="outline"
                    asChild
                    className="h-auto min-h-36 flex-col gap-3 rounded-2xl border-gold/40 bg-gold/5 p-5 text-foreground hover:border-gold hover:bg-gold/10 hover:text-foreground"
                  >
                    <Link to="/vendor">
                      <span className="grid h-11 w-11 place-items-center rounded-full bg-gold text-primary-foreground">
                        <Building2 className="h-5 w-5" />
                      </span>
                      <span className="font-arabic text-base font-bold">{t("auth.choice.partner")}</span>
                      <span className="whitespace-normal text-center text-xs font-normal leading-relaxed text-foreground/60">
                        {t("auth.choice.partnerHint")}
                      </span>
                    </Link>
                  </Button>
                </motion.div>
              ) : stage === "phone" ? (
                <motion.form
                  key="phone-form"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25 }}
                  onSubmit={handleSendCode}
                  className="space-y-5"
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setStage("choice")}
                    className="h-auto px-0 text-xs text-foreground/60 hover:bg-transparent hover:text-primary"
                  >
                    <ArrowRight className="me-1.5 h-3.5 w-3.5" />
                    {t("auth.choice.back")}
                  </Button>
                  <div className="space-y-2">
                    <Label htmlFor="phone-input">{t("auth.phone.label")}</Label>
                    <div className="flex items-stretch gap-2">
                      {/* Saudi country code chip */}
                      <div
                        dir="ltr"
                        className="flex shrink-0 items-center gap-1.5 rounded-md border border-input bg-secondary/50 px-3 text-sm font-medium text-foreground"
                      >
                        <span aria-hidden>🇸🇦</span>
                        <span>+966</span>
                      </div>
                      <Input
                        id="phone-input"
                        dir="ltr"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        value={localInput}
                        onChange={(e) => setLocalInput(formatSaudiLocal(e.target.value))}
                        placeholder="5X XXX XXXX"
                        className="text-base tracking-wider"
                      />
                    </div>
                    <p className="text-[11px] text-foreground/55">{t("auth.phone.hint")}</p>
                  </div>

                  {fromSurvey && (
                    <div className="space-y-3">
                      <p className="text-xs text-foreground/70">
                        {L(...FOUNDER_TEXT.helper).replace("{n}", String(SURVEY_SETTINGS.seats))}
                      </p>
                      <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm leading-relaxed text-foreground/80">
                        <input
                          type="checkbox"
                          checked={surveyConsent}
                          onChange={(e) => { setSurveyConsent(e.target.checked); if (e.target.checked) setSurveyConsentError(false); }}
                          aria-describedby={surveyConsentError ? "survey-consent-error" : undefined}
                          className="mt-1 h-5 w-5 shrink-0 accent-primary"
                        />
                        <span>
                          {L(...FOUNDER_TEXT.consentBefore)}
                          <Link to={SURVEY_SETTINGS.privacyPath} target="_blank" rel="noopener" className="font-medium text-primary underline underline-offset-4">
                            {L(...FOUNDER_TEXT.consentLink)}
                          </Link>
                          {L(...FOUNDER_TEXT.consentAfter)}
                        </span>
                      </label>
                      {surveyConsentError && (
                        <p id="survey-consent-error" role="alert" className="text-xs text-destructive">
                          {L(...FOUNDER_TEXT.consentNeeded)}
                        </p>
                      )}
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={submitting}
                    className="h-11 w-full rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        {t("auth.phone.sendCode")}
                        <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
                      </>
                    )}
                  </Button>
                </motion.form>
              ) : stage === "otp" ? (
                <motion.div
                  key="otp-form"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-5"
                >
                  <div className="flex items-center justify-between">
                    <Label>{t("auth.phone.codeLabel")}</Label>
                    <button
                      type="button"
                      onClick={() => { setStage("phone"); setOtp(""); setOtpError(null); setOtpVerified(false); }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      <Pencil className="h-3 w-3" />
                      {t("auth.phone.editPhone")}
                    </button>
                  </div>

                  <div dir="ltr" className="flex justify-center">
                    <InputOTP
                      maxLength={6}
                      value={otp}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]*"
                      containerClassName="justify-center"
                      onChange={(v) => {
                        setOtpError(null);
                        if (otpVerified) setOtpVerified(false);
                        setOtp(v);
                        if (v.length === 6) handleVerify(v);
                      }}
                      className="tabular-nums"
                    >
                      <InputOTPGroup className="gap-2">
                        <InputOTPSlot index={0} className={otpVerified ? "border-success ring-1 ring-success/20 text-success" : otpError ? "border-destructive" : ""} />
                        <InputOTPSlot index={1} className={otpVerified ? "border-success ring-1 ring-success/20 text-success" : otpError ? "border-destructive" : ""} />
                        <InputOTPSlot index={2} className={otpVerified ? "border-success ring-1 ring-success/20 text-success" : otpError ? "border-destructive" : ""} />
                        <InputOTPSlot index={3} className={otpVerified ? "border-success ring-1 ring-success/20 text-success" : otpError ? "border-destructive" : ""} />
                        <InputOTPSlot index={4} className={otpVerified ? "border-success ring-1 ring-success/20 text-success" : otpError ? "border-destructive" : ""} />
                        <InputOTPSlot index={5} className={otpVerified ? "border-success ring-1 ring-success/20 text-success" : otpError ? "border-destructive" : ""} />
                      </InputOTPGroup>
                    </InputOTP>
                  </div>

                  <div className="min-h-5 text-center text-xs">
                    {otpVerified ? (
                      <span className="inline-flex items-center gap-1 font-medium text-success">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t("auth.phone.verified")}
                      </span>
                    ) : otpError ? (
                      <span className="text-destructive">{otpError}</span>
                    ) : null}
                  </div>

                  <Button
                    type="button"
                    onClick={() => handleVerify()}
                    disabled={submitting || otp.length !== 6 || otpVerified}
                    className="h-11 w-full rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        {t("auth.phone.verify")}
                        <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
                      </>
                    )}
                  </Button>

                  <div className="text-center text-xs text-foreground/65">
                    {resendCooldown > 0 ? (
                      <span>{t("auth.phone.resendIn", { seconds: resendCooldown })}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleResend}
                        disabled={submitting}
                        className="font-medium text-primary hover:underline"
                      >
                        {t("auth.phone.resend")}
                      </button>
                    )}
                  </div>
                </motion.div>
              ) : (
                <motion.form
                  key="profile-form"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25 }}
                  onSubmit={handleSaveProfile}
                  className="space-y-5"
                >
                  <div className="space-y-2">
                    <Label htmlFor="full-name">{t("auth.phone.nameLabel")}</Label>
                    <div className="relative">
                      <UserRound className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-foreground/40" />
                      <Input
                        id="full-name"
                        value={fullName}
                        autoComplete="name"
                        onChange={(e) => { setProfileError(null); setFullName(e.target.value); }}
                        placeholder={t("auth.phone.namePlaceholder")}
                        className="ps-9 text-base"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="contact-email">{t("auth.phone.emailLabel")}</Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-foreground/40" />
                      <Input
                        id="contact-email"
                        dir="ltr"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        value={contactEmail}
                        onChange={(e) => { setProfileError(null); setContactEmail(e.target.value); }}
                        placeholder={t("auth.phone.emailPlaceholder")}
                        className="ps-9 text-base"
                      />
                    </div>
                  </div>

                  <div className="min-h-5 text-center text-xs">
                    {profileError && <span className="text-destructive">{profileError}</span>}
                  </div>

                  <Button
                    type="submit"
                    disabled={submitting}
                    className="h-11 w-full rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        {t("auth.phone.saveProfile")}
                        <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
                      </>
                    )}
                  </Button>
                </motion.form>
              )}
            </AnimatePresence>

            <p className="mt-6 text-center text-[11px] leading-relaxed text-foreground/55">
              {t("auth.phone.legal")}
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default Auth;
