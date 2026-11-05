import { useCallback, useEffect, useMemo, useState } from "react";
import { db } from "@/domain/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { catalogItems, managedLabel, type CatalogItemRef, type ManagedBy } from "@/lib/providers/catalogMapping";

type Mapping = { id: string; catalog_item_id: string; vendor_id: string; package_id: string | null; managed_by: ManagedBy; linked_at: string; unlinked_at: string | null; unlink_reason: string | null };
type Vendor = { id: string; business_name: string; category: string };
type Pkg = { id: string; vendor_id: string; name: string };
const rpc = db.rpc.bind(db) as unknown as (fn: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
const from = (t: string) => (db as unknown as { from: (t: string) => any }).from(t); // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Admin-only catalog mapping (Phase 1 / 017, isolated). Every link is an explicit admin choice of a
 * verified vendor; the server re-validates the vendor/package and keeps the full history.
 */
export function AdminCatalogMapping() {
  const items = useMemo(catalogItems, []);
  const [maps, setMaps] = useState<Mapping[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [pkgs, setPkgs] = useState<Pkg[]>([]);
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<{ item: CatalogItemRef; mode: "link" | "unlink" } | null>(null);
  const [vendorId, setVendorId] = useState(""); const [packageId, setPackageId] = useState("");
  const [managedBy, setManagedBy] = useState<ManagedBy>("partner"); const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [m, v, p] = await Promise.all([
      from("catalog_vendor_mappings").select("id,catalog_item_id,vendor_id,package_id,managed_by,linked_at,unlinked_at,unlink_reason").order("linked_at"),
      from("vendors").select("id,business_name,category").eq("approval_status", "approved").eq("verified", true).eq("active", true).is("suspended_at", null).order("business_name"),
      from("packages").select("id,vendor_id,name").eq("approval_status", "approved").eq("active", true),
    ]);
    if (m.error) toast.error(m.error.message);
    setMaps(m.data ?? []); setVendors(v.data ?? []); setPkgs(p.data ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const active = useMemo(() => new Map(maps.filter((m) => !m.unlinked_at).map((m) => [m.catalog_item_id, m])), [maps]);
  const vendorName = (id: string) => vendors.find((v) => v.id === id)?.business_name ?? id.slice(0, 8);
  const shown = items.filter((i) => !q || `${i.key} ${i.title}`.includes(q));
  const mappedCount = items.filter((i) => active.has(i.key)).length;

  const open = (item: CatalogItemRef, mode: "link" | "unlink") => {
    const cur = active.get(item.key);
    setVendorId(mode === "link" ? "" : cur?.vendor_id ?? ""); setPackageId(""); setManagedBy(cur?.managed_by ?? "partner"); setReason("");
    setEdit({ item, mode });
  };
  const submit = async () => {
    if (!edit) return;
    setBusy(true);
    const { error } = edit.mode === "link"
      ? await rpc("admin_link_catalog_item", { _catalog_item_id: edit.item.key, _vendor_id: vendorId, _package_id: packageId || null, _managed_by: managedBy, _reason: reason || null })
      : await rpc("admin_unlink_catalog_item", { _catalog_item_id: edit.item.key, _reason: reason });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(edit.mode === "link" ? "تم الربط" : "تم فك الربط");
    setEdit(null); void load();
  };

  return (
    <Card className="p-5" data-testid="catalog-mapping">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-foreground">ربط عناصر الكتالوج بالمزوّدين</h3>
          <p className="text-sm text-muted-foreground">ربط يدوي فقط بمزوّد معتمد وموثّق. العناصر غير المربوطة تبقى «بانتظار تأكيد المنسق». مربوط: {mappedCount} من {items.length}</p>
        </div>
        <Input aria-label="بحث في الكتالوج" placeholder="بحث" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
      </div>
      <div className="mt-4 max-h-[480px] overflow-auto">
        <Table>
          <TableHeader><TableRow><TableHead>العنصر</TableHead><TableHead>الحالة</TableHead><TableHead>المزوّد</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {shown.map((i) => {
              const m = active.get(i.key);
              return (
                <TableRow key={i.key} data-testid={`map-row-${i.key}`}>
                  <TableCell><span className="font-medium">{i.code}</span> <span className="text-xs text-muted-foreground">{i.title}</span></TableCell>
                  <TableCell><Badge variant={m ? "default" : "outline"}>{managedLabel(m?.managed_by)}</Badge></TableCell>
                  <TableCell>{m ? vendorName(m.vendor_id) : "—"}</TableCell>
                  <TableCell className="space-x-2 whitespace-nowrap text-end">
                    <Button size="sm" variant="outline" onClick={() => open(i, "link")}>{m ? "إعادة تعيين" : "ربط"}</Button>
                    {m && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => open(i, "unlink")}>فك الربط</Button>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">السجل محفوظ: إعادة التعيين وفك الربط لا يحذفان أي ربط سابق، والحجوزات السابقة تحتفظ بمراجعها.</p>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent dir="rtl">
          <DialogHeader><DialogTitle>{edit?.mode === "unlink" ? "فك ربط" : "ربط"} {edit?.item.code}</DialogTitle></DialogHeader>
          {edit?.mode === "link" && (
            <div className="space-y-3">
              <div><Label htmlFor="map-vendor">المزوّد الموثّق</Label>
                <select id="map-vendor" className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm" value={vendorId} onChange={(e) => { setVendorId(e.target.value); setPackageId(""); }}>
                  <option value="">اختر مزوّدًا</option>
                  {vendors.map((v) => <option key={v.id} value={v.id}>{v.business_name} · {v.category}</option>)}
                </select></div>
              <div><Label htmlFor="map-package">الخدمة/الباقة (اختياري)</Label>
                <select id="map-package" className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm" value={packageId} onChange={(e) => setPackageId(e.target.value)} disabled={!vendorId}>
                  <option value="">بدون باقة محددة</option>
                  {pkgs.filter((p) => p.vendor_id === vendorId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select></div>
              <div><Label htmlFor="map-managed">نوع العنصر</Label>
                <select id="map-managed" className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm" value={managedBy} onChange={(e) => setManagedBy(e.target.value as ManagedBy)}>
                  <option value="partner">مخزون الشريك</option><option value="platform">عنصر تديره تِكله</option>
                </select></div>
            </div>
          )}
          <div><Label htmlFor="map-reason">السبب {edit?.mode === "unlink" ? "(مطلوب)" : "(اختياري)"}</Label>
            <Input id="map-reason" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
          <DialogFooter>
            <Button onClick={submit} disabled={busy || (edit?.mode === "link" ? !vendorId : !reason.trim())}>{edit?.mode === "unlink" ? "فك الربط" : "حفظ الربط"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
