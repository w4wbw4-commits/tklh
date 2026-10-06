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
  return <Dialog open={open} onOpenChange={o => { if (!o && !busy) onClose(); }}><DialogContent className="pkg-scope pkg-request-dialog" dir="rtl"><DialogTitle>ثبّت باقتك</DialogTitle><DialogDescription>نأكد التوفر خلال 24 ساعة، والعربون بعد التأكيد.</DialogDescription><form onSubmit={async e => { e.preventDefault(); setError(""); if (name.trim().length < 2) { setError("اكتب اسمك الكامل"); return; } if (!/^05\d{8}$/.test(phone)) { setError("أدخل رقم جوال صحيح بصيغة 05XXXXXXXX"); return; } setBusy(true); try { const ticket = await submitPackageRequest(name, phone, tier, state); onSuccess(name.trim(), ticket); } catch { setError("تعذّر حفظ الطلب. حاول مرة ثانية أو تواصل مع المنسق."); } finally { setBusy(false); } }}><label htmlFor="pkg-name">الاسم</label><Input id="pkg-name" autoComplete="name" required minLength={2} maxLength={120} value={name} onChange={e => setName(e.target.value)} /><label htmlFor="pkg-phone">الجوال</label><Input id="pkg-phone" autoComplete="tel-national" dir="ltr" inputMode="tel" placeholder="05XXXXXXXX" required maxLength={10} value={phone} onChange={e => setPhone(e.target.value.replace(/[^0-9]/g, ""))} />{error && <p className="pkg-form-error" role="alert">{error}</p>}<Button type="submit" disabled={busy} className="w-full">{busy && <Loader2 className="animate-spin" />}إرسال طلب الباقة</Button></form></DialogContent></Dialog>;
}