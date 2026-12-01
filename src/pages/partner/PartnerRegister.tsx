import { isStrongPassword, PASSWORD_MIN_LENGTH } from "@/lib/security/password";
import { L } from "@/i18n/bilingual";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import { ArrowRight, Loader2, Upload, X } from "lucide-react";
import { partnerService } from "@/domain";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { PasswordInput } from "@/components/tekillah/PasswordInput";
import { PartnerAuthShell, PhoneField } from "@/components/tekillah/vendor/PartnerAuthShell";
import { TempOtpNotice } from "@/components/tekillah/vendor/TempOtpNotice";
import { formatSaudiLocal, normalizeSaudiPhone, phoneToSyntheticEmail } from "@/lib/phone";
import type { Database } from "@/integrations/supabase/types";

type ServiceType = Database["public"]["Enums"]["vendor_category"];
type EntityType = Database["public"]["Enums"]["applicant_entity_type"];

const SERVICES: { value: ServiceType; label: string }[] = [
  { value: "hall", label: L("قاعات ومواقع", "Halls & Venues") },
  { value: "catering", label: L("ضيافة وتقديم طعام", "Hospitality & Catering") },
  { value: "photography", label: L("تصوير", "Photography") },
  { value: "dj", label: L("الصوتيات", "Audio") },
  { value: "decor", label: L("تنسيق وديكور", "Coordination and decor") },
  { value: "cars", label: L("سيارات وتنقل", "Cars & Transport") },
  { value: "beauty", label: L("تجميل وكوافيرة", "Beauty & Hairdresser") },
  { value: "other", label: L("أخرى", "Other") },
];

/** Only these categories can be rented per section (matches availability rules). */
const SECTION_CATEGORIES: ServiceType[] = ["hall", "photography"];

const accountSchema = z.object({
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, L("كلمة المرور يجب أن تكون 10 خانات على الأقل", "Password must be at least 10 characters"))
    .max(72)
    .refine(isStrongPassword, L("أضف حرفًا إنجليزيًا صغيرًا وحرفًا كبيرًا ورقمًا", "Add a lowercase letter, an uppercase letter and a number")),
});

// Quick sign-up: only business name, activity and city are required.
// Everything else is completed later from the partner profile.
const applicationSchema = z.object({
  full_name: z.string().trim().max(100).optional(),
  business_name: z.string().trim().min(2, L("أدخل اسم المنشأة", "Enter Establishment Name")).max(120),
  email: z.string().trim().email(L("البريد الإلكتروني غير صحيح", "Invalid email")).max(255).optional().or(z.literal("")),
  city: z.string().trim().min(2, L("أدخل المدينة", "Enter City")).max(80),
  address: z.string().trim().max(200).optional(),
  description: z.string().trim().max(1000).optional(),
  vat_number: z.string().trim().max(15).optional(),
});

const splitList = (value: string) =>
  value.split(/[,،\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 30);

const errorText = (code: string) =>
  ({
    phone_exists: L("هذا الرقم مسجّل بالفعل — سجّل الدخول أو استعد كلمة المرور", "This number is already registered — log in or recover password"),
    no_account: L("لا يوجد حساب بهذا الرقم", "No account with this number"),
    rate_limited: L("عدد كبير من المحاولات، حاول بعد ساعة", "Too many attempts, try again in an hour"),
    invalid_code: L("رمز التحقق غير صحيح", "Invalid verification code"),
    code_expired: L("انتهت صلاحية الرمز، اطلب رمزًا جديدًا", "Code expired, request a new code"),
    weak_password: L("كلمة المرور يجب أن تكون 10 خانات على الأقل وتتضمن حرفًا إنجليزيًا صغيرًا وحرفًا كبيرًا ورقمًا", "Password must be at least 10 characters with a lowercase letter, an uppercase letter and a number"),
    pwned_password: L("كلمة المرور هذه شائعة ومكشوفة في تسريبات — اختر كلمة مرور أقوى", "This password is common and exposed in breaches — choose a stronger password"),
  })[code] ?? L("تعذر إكمال العملية، حاول مرة أخرى", "Could not complete operation, please try again");

const PartnerRegister = () => {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  // Step 1 = full application. Step 2 = account (phone + password + code).
  const [step, setStep] = useState<1 | 2>(1);
  const [phoneLocal, setPhoneLocal] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [notDelivered, setNotDelivered] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);

  // Application fields
  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [entity, setEntity] = useState<EntityType>("company");
  const [service, setService] = useState<ServiceType | "">("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");
  const [vat, setVat] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [instagram, setInstagram] = useState("");
  const [xAccount, setXAccount] = useState("");
  const [tiktok, setTiktok] = useState("");
  const [website, setWebsite] = useState("");
  const [services, setServices] = useState("");
  const [otherService, setOtherService] = useState("");
  const [areas, setAreas] = useState("");
  const [startingPrice, setStartingPrice] = useState("");
  const [supportsMen, setSupportsMen] = useState(false);
  const [supportsWomen, setSupportsWomen] = useState(false);
  const [independent, setIndependent] = useState(false);
  const [crFile, setCrFile] = useState<File | null>(null);
  const [idFile, setIdFile] = useState<File | null>(null);
  const [gallery, setGallery] = useState<File[]>([]);
  void authLoading;

  const showSections = useMemo(
    () => (service ? SECTION_CATEGORIES.includes(service as ServiceType) : false),
    [service],
  );

  const sendCode = async () => {
    const phone = normalizeSaudiPhone(phoneLocal);
    if (!phone) {
      setPhoneError(L("الرقم غير صحيح — أدخل رقم جوال سعودي من 9 أرقام يبدأ بـ 5 (مثال: 5X XXX XXXX)", "Invalid number — enter a 9-digit Saudi mobile starting with 5 (e.g. 5X XXX XXXX)"));
      return;
    }
    setPhoneError(null);
    setBusy(true);
    try {
      const res = await partnerService.sendPartnerCode(phone, "register");
      setNotDelivered(!res.delivered);
      setDevCode(res.devCode ?? null);
      setCodeSent(true);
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

  const createAccount = async () => {
    const phone = normalizeSaudiPhone(phoneLocal);
    if (!phone) return;
    const parsed = accountSchema.safeParse({ password });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? L("كلمة مرور غير صالحة", "Invalid password"));
      return;
    }
    setBusy(true);
    try {
      const res = await partnerService.registerPartnerAccount(phone, code.trim(), password);
      const { error } = await partnerService.signInWithPhonePassword(phone, password);
      if (error) throw new Error("unexpected_error");
      try {
        await doSubmit(res.userId, phone);
      } catch {
        toast.error(L("تم إنشاء الحساب لكن تعذر إرسال الطلب، حاول مرة أخرى", "Account created but failed to send request, please try again"));
        setStep(1);
      }
    } catch (e) {
      toast.error(errorText((e as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const validateForm = () => {
    if (!service) {
      toast.error(L("اختر نوع النشاط", "Select Activity Type"));
      return null;
    }
    if (service === "other" && otherService.trim().length < 2) {
      toast.error(L("اكتب اسم الخدمة التي تقدمها", "Enter the name of the service you offer"));
      return null;
    }
    const parsed = applicationSchema.safeParse({
      full_name: fullName, business_name: businessName, email, city, address, description, vat_number: vat,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? L("راجع الحقول المطلوبة", "Review required fields"));
      return null;
    }
    if (vat && !/^\d{15}$/.test(vat)) {
      toast.error(L("الرقم الضريبي يجب أن يكون 15 رقمًا", "Tax number must be 15 digits"));
      return null;
    }
    return parsed.data;
  };

  const doSubmit = async (userId: string, phone: string) => {
    const data = validateForm();
    if (!data || !service) return false;
    const [crPath, idPath] = await Promise.all([
      crFile ? partnerService.uploadPrivateDoc(userId, entity === "company" ? "cr" : "freelance", crFile) : Promise.resolve(null),
      idFile ? partnerService.uploadPrivateDoc(userId, "identity", idFile) : Promise.resolve(null),
    ]);
    const galleryUrls = await Promise.all(
      gallery.slice(0, 10).map((f) => partnerService.uploadPortfolioMedia(userId, f)),
    );
    const { error } = await partnerService.submitApplication({
      user_id: userId,
      full_name: data.full_name || data.business_name,
      business_name: data.business_name,
      phone,
      email: data.email || phoneToSyntheticEmail(phone),
      entity_type: entity,
      service_type: service,
      city: data.city,
      region: region.trim() || null,
      address: data.address || null,
      description: data.description || null,
      commercial_register_url: crPath,
      identity_document_url: idPath,
      vat_number: vat.trim() || null,
      contact_whatsapp: whatsapp.trim() || null,
      social_links: {
        instagram: instagram.trim() || null,
        x: xAccount.trim() || null,
        tiktok: tiktok.trim() || null,
        website: website.trim() || null,
      },
      gallery_urls: galleryUrls,
      portfolio_urls: galleryUrls,
      services: service === "other" ? [otherService.trim(), ...splitList(services)].slice(0, 30) : splitList(services),
      notes: service === "other" ? L(`الخدمة: ${otherService.trim()}`, `Service: ${otherService.trim()}`) : null,
      service_areas: splitList(areas),
      starting_price: startingPrice ? Number(startingPrice) : null,
      supports_men: showSections ? supportsMen : false,
      supports_women: showSections ? supportsWomen : false,
      sections_independent: showSections ? independent : false,
      status: "new",
    });
    if (error) throw error;
    toast.success(L("تم إرسال طلبك للمراجعة", "Your application has been submitted for review"));
    navigate("/partner/status", { replace: true });
    return true;
  };

  /** Step 1 → validate the form; signed-in users submit directly, others verify their phone. */
  const continueFromForm = async () => {
    if (!validateForm()) return;
    if (!user) {
      setStep(2);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const phone = user.email ? `+${user.email.split("@")[0]}` : null;
    if (!phone) {
      toast.error(L("تعذر تحديد رقم الجوال", "Could not determine mobile number"));
      return;
    }
    setBusy(true);
    try {
      await doSubmit(user.id, phone);
    } catch {
      toast.error(L("تعذر إرسال الطلب، حاول مرة أخرى", "Could not submit application, please try again"));
    } finally {
      setBusy(false);
    }
  };

  const fileRow = (
    id: string,
    labelText: string,
    file: File | null,
    onPick: (f: File | null) => void,
    accept = "image/*,application/pdf",
  ) => (
    <div className="space-y-2">
      <Label htmlFor={id}>{labelText}</Label>
      <label
        htmlFor={id}
        className="flex h-12 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 px-3 text-sm text-foreground/70 hover:border-primary/40"
      >
        <Upload className="h-4 w-4 shrink-0" />
        <span className="truncate">{file ? file.name : L("اختر ملفًا (صورة أو PDF)", "Choose a file (image or PDF)")}</span>
      </label>
      <input
        id={id}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => onPick(e.target.files?.[0] ?? null)}
      />
    </div>
  );

  return (
    <PartnerAuthShell
      wide
      title={L("انضم كمزود خدمة | شركاء تِكله", "Join as a Service Provider | Tikkle Partners")}
      description={L("سجّل منشأتك في تِكله: قاعات، ضيافة، تصوير، صوتيات، تنسيق وسيارات — مع مراجعة من فريق التحقق.", "Register your establishment with Tekle: Venues, Hospitality, Photography, Audio, Coordination, and Cars — with review from the verification team.")}
      canonical="/partner/register"
      eyebrow={L("لوحة تحكم الشريك", "Partner Dashboard")}
      heading={step === 2 ? L("تأكيد رقم الجوال", "Confirm Mobile Number") : L("طلب الانضمام كمزود خدمة", "Request to join as a service provider")}
      sub={
        step === 2
          ? L("أدخل رقم جوالك وكلمة المرور، ثم رمز التحقق لإرسال طلبك.", "Enter your mobile number, password, and then the verification code to submit your application.")
          : L("سجّل خلال دقيقة: اسم المنشأة ونوع النشاط والمدينة فقط، وأكمل باقي ملفك لاحقًا.", "Register in 1 minute: establishment name, activity type, and city only. Complete the rest of your profile later.")
      }
      footer={
        step === 1 && !user ? (
          <>
            {L("لديك حساب شريك؟", "Have a partner account?")}{" "}
            <Link to="/partner/login" className="font-semibold text-primary underline-offset-4 hover:underline">
              {L("تسجيل الدخول", "Login")}
            </Link>
          </>
        ) : null
      }
    >
      {step === 2 ? (
        <>
          <button type="button" onClick={() => setStep(1)} className="text-sm text-primary underline-offset-4 hover:underline">
            {L("← الرجوع لتعديل البيانات", "← Back to edit data")}
          </button>
          <div className="space-y-2">
            <Label htmlFor="pr-phone">{L(L("رقم الجوال", "Mobile Number"), "Mobile Number")}</Label>
            <PhoneField
              id="pr-phone"
              value={formatSaudiLocal(phoneLocal)}
              onChange={(v) => {
                setPhoneLocal(v);
                if (phoneError && normalizeSaudiPhone(v)) setPhoneError(null);
              }}
              disabled={codeSent}
            />
            {phoneError ? (
              <p className="text-sm font-semibold text-destructive">{phoneError}</p>
            ) : null}
          </div>

          {!codeSent ? (
            <Button
              onClick={sendCode}
              disabled={busy}
              className="h-12 w-full rounded-full bg-primary-deep text-base text-primary-foreground hover:bg-primary-deep/90"
            >
              {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
              {L("إرسال رمز التحقق", "Send Verification Code")}
              <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
            </Button>
          ) : (
            <>
              {notDelivered ? <TempOtpNotice code={devCode} /> : null}

              <div className="space-y-2">
                <Label htmlFor="pr-code">{L(L("رمز التحقق", "Verification Code"), "Verification Code")}</Label>
                <Input
                  id="pr-code"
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
                <Label htmlFor="pr-pass">{L(L("كلمة المرور", "Password"), "Password")}</Label>
                <PasswordInput
                  id="pr-pass"
                  value={password}
                  onChange={setPassword}
                  autoComplete="new-password"
                  placeholder={L("10 خانات على الأقل: حرف صغير، حرف كبير، رقم", "At least 10 characters: lowercase, uppercase, number")}
                  show={showPass}
                  onToggle={() => setShowPass((s) => !s)}
                  t={(k) => (k === "auth.hidePassword" ? L("إخفاء كلمة المرور", "Hide Password") : L("إظهار كلمة المرور", "Show Password"))}
                />
              </div>

              <Button
                onClick={createAccount}
                disabled={busy || code.length !== 6 || password.length < PASSWORD_MIN_LENGTH}
                className="h-12 w-full rounded-full bg-primary-deep text-base text-primary-foreground hover:bg-primary-deep/90"
              >
                {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
                {L("تأكيد الرمز وإرسال الطلب", "Confirm Code & Submit Request")}
              </Button>
            </>
          )}
        </>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="ap-biz">{L(L("اسم المنشأة *", "Establishment Name *"), "Establishment Name *")}</Label>
              <Input id="ap-biz" value={businessName} onChange={(e) => setBusinessName(e.target.value)} maxLength={120} className="h-12 rounded-xl" />
            </div>
            <div className="space-y-2">
              <Label>{L(L("نوع النشاط *", "Activity Type *"), "Activity Type *")}</Label>
              <Select value={service} onValueChange={(v) => setService(v as ServiceType)}>
                <SelectTrigger className="h-12 rounded-xl">
                  <SelectValue placeholder={L("اختر نوع النشاط", "Select Activity Type")} />
                </SelectTrigger>
                <SelectContent>
                  {SERVICES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {service === "other" && (
                <Input
                  id="ap-other"
                  value={otherService}
                  onChange={(e) => setOtherService(e.target.value)}
                  maxLength={80}
                  placeholder={L("اكتب اسم الخدمة التي تقدمها", "Enter the service you offer")}
                  className="h-12 rounded-xl"
                />
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="ap-city">{L(L("المدينة *", "City *"), "City *")}</Label>
              <Input id="ap-city" value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} placeholder={L("الرياض", "Riyadh")} className="h-12 rounded-xl" />
            </div>
          </div>

          <p className="rounded-2xl border border-accent/40 bg-accent/5 p-3 text-xs leading-relaxed text-foreground/70">
            {L("سجّل الآن بهذه البيانات فقط، وأكمل الوثائق والأسعار والصور لاحقًا من «بياناتي» — سيظهر لك مقياس يوضح نسبة اكتمال ملفك.", "Register now with just this data. Complete documents, prices, and photos later from 'My Data' — a progress bar will show your profile completion.")}
          </p>

          <details className="group space-y-5 rounded-2xl border border-border p-4">
            <summary className="cursor-pointer font-arabic text-sm font-semibold text-primary-deep">
              {L("بيانات إضافية يمكنك إكمالها لاحقا", "Additional details you can complete later")}
            </summary>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="ap-name">{L(L("اسم المسؤول", "Responsible Person Name"), "Responsible Person Name")}</Label>
              <Input id="ap-name" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={100} className="h-12 rounded-xl" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ap-email">{L(L("البريد الإلكتروني", "Email"), "Email")}</Label>
              <Input id="ap-email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={255} className="h-12 rounded-xl" />
            </div>
            <div className="space-y-2">
              <Label>{L(L("نوع الكيان", "Entity Type"), "Entity Type")}</Label>
              <Select value={entity} onValueChange={(v) => setEntity(v as EntityType)}>
                <SelectTrigger className="h-12 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="company">{L(L("مؤسسة / شركة", "Establishment / Company"), "Establishment / Company")}</SelectItem>
                  <SelectItem value="individual">{L(L("فرد (عمل حر)", "Individual (Freelancer)"), "Individual (Freelancer)")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ap-region">{L(L("المنطقة", "Region"), "Region")}</Label>
              <Input id="ap-region" value={region} onChange={(e) => setRegion(e.target.value)} maxLength={80} placeholder={L("منطقة الرياض", "Riyadh Region")} className="h-12 rounded-xl" />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="ap-address">{L(L("العنوان", "Address"), "Address")}</Label>
            <Input id="ap-address" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} placeholder={L("الحي، الشارع، رقم المبنى", "Neighborhood, Street, Building Number")} className="h-12 rounded-xl" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="ap-desc">{L(L("وصف النشاط", "Activity Description"), "Activity Description")}</Label>
            <Textarea id="ap-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={4} placeholder={L("عرّفنا بمنشأتك، خبرتك، وما يميزك…", "Tell us about your establishment, experience, and what makes you unique…")} className="rounded-xl" />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            {fileRow(
              "ap-cr",
              entity === "company" ? L("السجل التجاري", "Commercial Registration") : "وثيقة العمل الحر",
              crFile,
              setCrFile,
            )}
            {fileRow("ap-id", L("الهوية الوطنية / الإقامة", "National ID / Iqama"), idFile, setIdFile)}
            <div className="space-y-2">
              <Label htmlFor="ap-vat">{L(L("الرقم الضريبي (إن وُجد)", "Tax ID (if applicable)"), "Tax ID (if applicable)")}</Label>
              <Input id="ap-vat" dir="ltr" inputMode="numeric" maxLength={15} value={vat} onChange={(e) => setVat(e.target.value.replace(/\D+/g, ""))} placeholder={L("15 رقمًا", "15 digits")} className="h-12 rounded-xl" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ap-wa">{L(L("رقم واتساب للتواصل", "WhatsApp Contact Number"), "WhatsApp Contact Number")}</Label>
              <Input id="ap-wa" dir="ltr" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} maxLength={20} placeholder="+9665XXXXXXXX" className="h-12 rounded-xl" />
            </div>
          </div>

          <p className="rounded-2xl border border-border bg-muted/20 p-3 text-[11px] leading-relaxed text-foreground/60">
            {L("مستندات الهوية والسجل التجاري تُحفظ في مساحة خاصة لا يراها إلا فريق التحقق — لا تُنشر للعملاء.", "Identity documents and commercial registration are stored in a private space accessible only to the verification team — not published to customers.")}
          </p>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="ap-ig">{L(L("إنستقرام", "Instagram"), "Instagram")}</Label>
              <Input id="ap-ig" dir="ltr" value={instagram} onChange={(e) => setInstagram(e.target.value)} maxLength={120} placeholder="@account" className="h-12 rounded-xl" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ap-x">{L(L("منصة X", "X Platform"), "X Platform")}</Label>
              <Input id="ap-x" dir="ltr" value={xAccount} onChange={(e) => setXAccount(e.target.value)} maxLength={120} placeholder="@account" className="h-12 rounded-xl" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ap-tt">{L(L("تيك توك", "TikTok"), "TikTok")}</Label>
              <Input id="ap-tt" dir="ltr" value={tiktok} onChange={(e) => setTiktok(e.target.value)} maxLength={120} placeholder="@account" className="h-12 rounded-xl" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ap-web">{L(L("الموقع الإلكتروني", "Website"), "Website")}</Label>
              <Input id="ap-web" dir="ltr" value={website} onChange={(e) => setWebsite(e.target.value)} maxLength={200} placeholder="https://" className="h-12 rounded-xl" />
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="ap-services">{L(L("الخدمات التي تقدمها", "Services you offer"), "Services you offer")}</Label>
              <Textarea id="ap-services" value={services} onChange={(e) => setServices(e.target.value)} rows={2} placeholder={L("إضاءة، بوفيه، كوشة… (افصل بينها بفاصلة)", "Lighting, Buffet, Koosha… (separate with comma)")} className="rounded-xl" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ap-areas">{L(L("مناطق الخدمة", "Service Areas"), "Service Areas")}</Label>
              <Textarea id="ap-areas" value={areas} onChange={(e) => setAreas(e.target.value)} rows={2} placeholder={L("الرياض، الدرعية… (افصل بينها بفاصلة)", "Riyadh, Diriyah... (separate with comma)")} className="rounded-xl" />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="ap-price">{L(L("السعر الابتدائي (ر.س)", "Starting Price (SAR)"), "Starting Price (SAR)")}</Label>
            <Input id="ap-price" dir="ltr" inputMode="decimal" value={startingPrice} onChange={(e) => setStartingPrice(e.target.value.replace(/[^\d.]/g, ""))} className="h-12 rounded-xl" />
          </div>

          {showSections ? (
            <div className="space-y-4 rounded-2xl border border-border bg-muted/20 p-4">
              <div className="font-arabic text-sm font-semibold text-foreground">{L(L("أقسام الرجال والنساء", "Men's and Women's Sections"), "Men's and Women's Sections")}</div>
              {[
                { label: L("أخدم قسم الرجال", "I serve the men's section"), value: supportsMen, set: setSupportsMen },
                { label: L("أخدم قسم النساء", "I serve the women's section"), value: supportsWomen, set: setSupportsWomen },
                {
                  label: L("القسمان مستقلان (يمكن حجز كل قسم على حدة في نفس اليوم)", "Sections are independent (each can be booked separately on the same day)"),
                  value: independent,
                  set: setIndependent,
                },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-4">
                  <span className="text-sm text-foreground/80">{row.label}</span>
                  <Switch checked={row.value} onCheckedChange={row.set} />
                </div>
              ))}
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="ap-gallery">{L(L("صور النشاط / أعمالك السابقة", "Activity Photos / Previous Works"), "Activity Photos / Previous Works")}</Label>
            <label
              htmlFor="ap-gallery"
              className="flex h-12 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 px-3 text-sm text-foreground/70 hover:border-primary/40"
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>{L(L("اختر حتى 10 صور", "Choose up to 10 photos"), "Choose up to 10 photos")}</span>
            </label>
            <input
              id="ap-gallery"
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => setGallery(Array.from(e.target.files ?? []).slice(0, 10))}
            />
            {gallery.length ? (
              <div className="flex flex-wrap gap-2">
                {gallery.map((f, i) => (
                  <span key={`${f.name}-${i}`} className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-3 py-1 text-[11px]">
                    <span className="max-w-[140px] truncate">{f.name}</span>
                    <button type="button" onClick={() => setGallery((g) => g.filter((_, idx) => idx !== i))} aria-label={L("إزالة", "Remove")}>
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          </details>

          <Button
            onClick={continueFromForm}
            disabled={busy}
            className="h-12 w-full rounded-full bg-primary-deep text-base text-primary-foreground hover:bg-primary-deep/90"
          >
            {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
            {user ? L("إرسال الطلب للمراجعة", "Submit Application for Review") : L("متابعة", "Continue")}
            <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
          </Button>
        </>
      )}
    </PartnerAuthShell>
  );
};

export default PartnerRegister;
