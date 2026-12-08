import { L } from "@/i18n/bilingual";
import { useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";
import { submitPackageRequest } from "@/domain/packageRequests/service";
import { usePackage } from "./PackageContext";

export function PackageRequest({ open, onClose, onSuccess }: { open: boolean; onClose: () => void; onSuccess: (name: string, ticket: string) => void }) {
  const { tier, state } = usePackage();
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  return <Dialog open={open} onOpenChange={o => { if (!o && !busy) onClose(); }}><DialogContent className="pkg-scope pkg-request-dialog" dir={L("rtl","ltr") as "rtl"|"ltr"}><DialogTitle>{L("ثبّت باقتك","Confirm your package")}</DialogTitle><DialogDescription>{L("نأكد التوفر خلال 24 ساعة، والعربون بعد التأكيد.","We confirm availability within 24 hours. The deposit comes after confirmation.")}</DialogDescription><form onSubmit={async e => { e.preventDefault(); setError(""); if (name.trim().length < 2) { setError(L("اكتب اسمك الكامل","Enter your full name")); return; } if (!/^05\d{8}$/.test(phone)) { setError(L("أدخل رقم جوال صحيح بصيغة 05XXXXXXXX","Enter a valid phone number in the format 05XXXXXXXX")); return; } setBusy(true); try { const ticket = await submitPackageRequest(name, phone, tier, state); onSuccess(name.trim(), ticket); } catch { setError(L("تعذّر حفظ الطلب. حاول مرة ثانية أو تواصل مع المنسق.","Could not save the request. Try again or contact the coordinator.")); } finally { setBusy(false); } }}><label htmlFor="pkg-name">{L("الاسم","Name")}</label><Input id="pkg-name" autoComplete="name" required minLength={2} maxLength={120} value={name} onChange={e => setName(e.target.value)} /><label htmlFor="pkg-phone">{L("الجوال","Phone")}</label><Input id="pkg-phone" autoComplete="tel-national" dir="ltr" inputMode="tel" placeholder="05XXXXXXXX" required maxLength={10} value={phone} onChange={e => setPhone(e.target.value.replace(/[^0-9]/g, ""))} />{error && <p className="pkg-form-error" role="alert">{error}</p>}<Button type="submit" disabled={busy} className="w-full">{busy && <Loader2 className="animate-spin" />}{L("إرسال طلب الباقة","Send package request")}</Button></form></DialogContent></Dialog>;
}