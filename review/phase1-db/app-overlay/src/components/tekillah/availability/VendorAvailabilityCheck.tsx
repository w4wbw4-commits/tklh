import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { serviceAvailability, OFFER_LABEL, type Offer, type SectionKey } from "@/domain/availability/scoped";

type Result = { id: string; name: string; state: Offer; reason: string };

/**
 * Direct vendor page check: asks the server for each published service of THIS vendor
 * (date, section for halls, time for hourly trades). Informational only — the booking itself
 * is validated again by the server when the request is sent.
 */
export function VendorAvailabilityCheck({ vendorId, category, hourly, packages }: {
  vendorId: string; category: string; hourly: boolean; packages: { id: string; name: string }[];
}) {
  const [date, setDate] = useState("");
  const [section, setSection] = useState<SectionKey>("both");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);

  const check = async () => {
    if (!date) return;
    setBusy(true);
    const scope = { date, section: category === "hall" ? section : undefined, start: start || undefined, end: end || undefined };
    const list = packages.length ? packages : [{ id: "", name: "الخدمة" }];
    const out = await Promise.all(list.map(async (p) => ({ id: p.id, name: p.name, ...(await serviceAvailability(vendorId, p.id || null, scope)) })));
    setResults(out);
    setBusy(false);
  };

  return (
    <Card className="mb-8 p-5" aria-label="التحقق من التوفر">
      <h2 className="mb-3 text-lg font-black">تحقق من التوفر</h2>
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1">
          <Label htmlFor="va-date">التاريخ</Label>
          <Input id="va-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        {category === "hall" && (
          <div className="grid gap-1">
            <Label htmlFor="va-section">القسم</Label>
            <select id="va-section" className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              value={section} onChange={(e) => setSection(e.target.value as SectionKey)}>
              <option value="both">القاعة كاملة</option>
              <option value="men">قسم الرجال</option>
              <option value="women">قسم النساء</option>
            </select>
          </div>
        )}
        {hourly && (
          <>
            <div className="grid gap-1">
              <Label htmlFor="va-start">من</Label>
              <Input id="va-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="va-end">إلى</Label>
              <Input id="va-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
          </>
        )}
        <Button onClick={check} disabled={!date || busy}>تحقق</Button>
      </div>
      {results && (
        <ul className="mt-4 space-y-2 text-sm" aria-label="نتيجة التوفر">
          {results.map((r) => (
            <li key={r.id || "vendor"} data-state={r.state} className="flex justify-between gap-3 rounded-md border border-border px-3 py-2">
              <span className="font-bold">{r.name}</span>
              <span className={r.state === "available" ? "text-primary" : r.state === "unavailable" ? "text-destructive" : "text-muted-foreground"}>
                {OFFER_LABEL[r.state]}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted-foreground">النتيجة مبدئية؛ يتحقق النظام مرة أخرى عند إرسال الطلب، والتأكيد النهائي من المزود.</p>
    </Card>
  );
}
