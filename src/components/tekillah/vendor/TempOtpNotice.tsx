import { L } from "@/i18n/bilingual";
import { useState } from "react";
import { Check, Copy, MessageSquareWarning } from "lucide-react";

/**
 * Shown when no SMS provider is connected yet: the verification code cannot be
 * delivered by message, so it is displayed here as a temporary code. Replaced
 * automatically by real SMS delivery once a provider is wired in _shared/sms.ts.
 */
export const TempOtpNotice = ({ code }: { code: string | null }) => {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable — the code is visible on screen anyway */
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-gold/40 bg-gold/10 p-4">
      <div className="flex gap-3 text-sm leading-relaxed text-foreground/80">
        <MessageSquareWarning className="mt-0.5 h-5 w-5 shrink-0 text-gold" />
        <p>
          {L("خدمة الرسائل النصية غير مربوطة بعد، لذلك نعرض لك رمزًا مؤقتًا هنا مباشرة.", "SMS service is not yet connected, so we are showing you a temporary code here directly.")}
          {code ? L(" استخدمه الآن، وسيصل الرمز برسالة نصية تلقائيًا بعد ربط الخدمة.", " Use it now, and the code will be sent via SMS automatically after the service is connected.") : L(" تواصل مع فريق تِكله لإكمال استعادة كلمة المرور.", " Contact Tekillah team to complete password recovery.")}
        </p>
      </div>

      {code ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-gold/40 bg-background/70 px-4 py-3">
          <span dir="ltr" className="text-2xl font-bold tracking-[0.35em] text-primary-deep">
            {code}
          </span>
          <button
            type="button"
            onClick={copy}
            className="inline-flex items-center gap-1.5 rounded-full border border-gold/50 px-3 py-1.5 text-xs font-semibold text-primary-deep transition hover:bg-gold/15"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? L("تم النسخ", "Copied") : L("نسخ الرمز", "Copy Code")}
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default TempOtpNotice;
