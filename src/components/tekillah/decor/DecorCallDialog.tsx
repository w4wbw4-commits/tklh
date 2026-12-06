import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Overlay, OverlayBar } from "@/components/tekillah/overlay/Overlay";
import { X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CALLS, type DecorCall } from "@/lib/decorStudio";
import { submitDecorCall } from "@/domain/packageRequests/decorCalls";
export function DecorCallDialog({ onClose, onSaved }: { onClose: () => void; onSaved: (c: DecorCall) => void }) {
 const [slot, setSlot] = useState(CALLS[1]); const [phone, setPhone] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
 return <Overlay open onClose={() => { if (!busy) onClose(); }} overlayClassName="decor-overlay" className="pkg-scope decor-call-dialog" dir="rtl" onEscapeKeyDown={e => { if (busy) e.preventDefault(); }}><OverlayBar className="decor-dialog-head"><Dialog.Title>كلّمي منسقنا</Dialog.Title><Dialog.Description>اختاري الوقت اللي يناسبك، ويتصل عليك منسق تكله يسمع تصورك ويبنيه معك خطوة بخطوة. المكالمة مجانية.</Dialog.Description><Button className="decor-close" size="icon" variant="ghost" aria-label="إغلاق المكالمة" onClick={onClose} disabled={busy}><X /></Button></OverlayBar><form onSubmit={async e => { e.preventDefault(); setError(""); if (!/^05\d{8}$/.test(phone)) { setError("أدخل رقم جوال صحيح بصيغة 05XXXXXXXX"); return; } setBusy(true); try { onSaved(await submitDecorCall(slot,phone)); } catch { setError("تعذّر حفظ المكالمة، حاولي مرة ثانية."); } finally { setBusy(false); } }}><div className="decor-segments">{CALLS.map(c => <Button key={c} type="button" variant={slot === c ? "default" : "outline"} aria-pressed={slot === c} onClick={() => setSlot(c)} disabled={busy}>{c}</Button>)}</div><label htmlFor="decor-phone">الجوال</label><Input id="decor-phone" inputMode="tel" autoComplete="tel-national" dir="ltr" placeholder="05XXXXXXXX" maxLength={10} value={phone} disabled={busy} onChange={e => setPhone(e.target.value.replace(/[^0-9]/g,""))} />{error && <p role="alert" className="pkg-form-error">{error}</p>}<Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />}احجزي المكالمة</Button><Button asChild variant="link"><a href="https://wa.me/966564343704" target="_blank" rel="noreferrer">أو كلمينا واتساب الحين</a></Button></form></Overlay>;
}
