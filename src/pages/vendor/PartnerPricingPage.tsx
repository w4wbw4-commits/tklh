import { userMessage } from "@/lib/security/errors";
import { L } from "@/i18n/bilingual";
import { useEffect, useState } from "react";
import { availabilityService } from "@/domain";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { SERVICES_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Plus, Tag } from "lucide-react";
import { toast } from "sonner";

type Rule = {
  id: string; rule_type: "weekend" | "weekday" | "seasonal";
  label: string | null; adjustment_percent: number;
  start_date: string | null; end_date: string | null; active: boolean;
};

const PartnerPricingPage = () => {
  const { vendor } = usePartnerVendor();
  const [rules, setRules] = useState<Rule[]>([]);
  const [newRule, setNewRule] = useState({
    rule_type: "weekend" as Rule["rule_type"], label: "", adjustment_percent: "20", start_date: "", end_date: "",
  });

  const fetchRules = async () => {
    if (!vendor) return;
    const { data } = await availabilityService.listPricingRulesAsc(vendor.id);
    setRules(((data as unknown) as Rule[]) || []);
  };
  useEffect(() => { fetchRules(); /* eslint-disable-next-line */ }, [vendor?.id]);

  const toggleActive = async (r: Rule) => {
    const { error } = await availabilityService.updatePricingRule(r.id, { active: !r.active });
    if (error) toast.error(userMessage(error)); else fetchRules();
  };

  const remove = async (id: string) => {
    const { error } = await availabilityService.deletePricingRule(id);
    if (error) toast.error(userMessage(error)); else { toast.success(L("تم الحذف", "Deleted")); fetchRules(); }
  };

  const addRule = async () => {
    if (!vendor) return;
    const { error } = await availabilityService.createPricingRule({
      vendor_id: vendor.id, rule_type: newRule.rule_type, label: newRule.label || null,
      adjustment_percent: Number(newRule.adjustment_percent) || 0,
      start_date: newRule.start_date || null, end_date: newRule.end_date || null, active: true,
    });
    if (error) { toast.error(userMessage(error)); return; }
    toast.success(L("تمت إضافة القاعدة", "Rule added"));
    setNewRule({ rule_type: "weekend", label: "", adjustment_percent: "20", start_date: "", end_date: "" });
    fetchRules();
  };

  const basePrice = Number(vendor?.starting_price || 0);

  return (
    <PortalLayout>
      <PortalHeader title={L("إدارة التسعير الديناميكي", "Manage Dynamic Pricing")} subtitle={L("فعل عروضاً موسمية وأسعاراً خاصة لزيادة إيراداتك", "Activate seasonal offers and special prices to increase your revenue")} />
      <PortalSubnav items={SERVICES_SUBNAV} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <h3 className="mb-4 flex items-center gap-2 font-black"><Tag className="h-4 w-4 text-primary" /> {L(L("القواعد الحالية", "Current Rules"), "Current Rules")}</h3>
          {rules.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{L(L("لا توجد قواعد بعد — أضف أول قاعدة من اليسار.", "No rules yet — Add the first rule from the left."), "No rules yet — Add the first rule from the left.")}</p>
          ) : (
            <div className="space-y-3">
              {rules.map((r) => {
                const adjusted = basePrice * (1 + r.adjustment_percent / 100);
                return (
                  <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 p-4">
                    <div className="flex items-center gap-3">
                      <Switch checked={r.active} onCheckedChange={() => toggleActive(r)} />
                      <div>
                        <div className="text-sm font-bold">
                          {r.label || (r.rule_type === "weekend" ? L("نهاية الأسبوع", "Weekend") : r.rule_type === "weekday" ? L("أيام الأسبوع", "Weekdays") : L("موسمي", "Seasonal"))}
                          <span className="ms-2 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-black text-primary-deep">
                            {r.adjustment_percent > 0 ? "+" : ""}{r.adjustment_percent}%
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {L("السعر:", "Price:")} {Math.round(adjusted).toLocaleString("en-US")} 
                          {r.start_date && ` · من ${r.start_date}`}{r.end_date && ` إلى ${r.end_date}`}
                        </div>
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => remove(r.id)} className="text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" /></Button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
        <Card className="h-fit p-5">
          <h3 className="mb-4 font-black">{L(L("إضافة قاعدة جديدة", "Add New Rule"), "Add New Rule")}</h3>
          <div className="space-y-3">
            <div>
              <Label>{L(L("النوع", "Type"), "Type")}</Label>
              <Select value={newRule.rule_type} onValueChange={(v) => setNewRule({ ...newRule, rule_type: v as Rule["rule_type"] })}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekend">{L(L("نهاية الأسبوع", "Weekend"), "Weekend")}</SelectItem>
                  <SelectItem value="weekday">{L(L("أيام الأسبوع", "Weekdays"), "Weekdays")}</SelectItem>
                  <SelectItem value="seasonal">{L(L("عرض موسمي", "Seasonal offer"), "Seasonal offer")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>{L(L("اسم العرض (اختياري)", "Offer Name (optional)"), "Offer Name (optional)")}</Label><Input value={newRule.label} onChange={(e) => setNewRule({ ...newRule, label: e.target.value })} placeholder={L("عرض العيد", "Eid offer")} className="mt-1.5" /></div>
            <div>
              <Label>{L(L("نسبة التعديل (%)", "Adjustment Rate (%)"), "Adjustment Rate (%)")}</Label>
              <Input type="number" value={newRule.adjustment_percent} onChange={(e) => setNewRule({ ...newRule, adjustment_percent: e.target.value })} className="mt-1.5" />
              <p className="mt-1 text-[11px] text-muted-foreground">{L(L("+ للزيادة، − للخصم", "+ for increase, − for discount"), "+ for increase, − for discount")}</p>
            </div>
            {newRule.rule_type === "seasonal" && (
              <div className="grid grid-cols-2 gap-2">
                <div><Label>{L(L("من", "From"), "From")}</Label><Input type="date" value={newRule.start_date} onChange={(e) => setNewRule({ ...newRule, start_date: e.target.value })} className="mt-1.5" /></div>
                <div><Label>{L(L("إلى", "To"), "To")}</Label><Input type="date" value={newRule.end_date} onChange={(e) => setNewRule({ ...newRule, end_date: e.target.value })} className="mt-1.5" /></div>
              </div>
            )}
            <Button onClick={addRule} disabled={!vendor} className="mt-2 w-full font-black"><Plus className="ml-2 h-4 w-4" /> {L(L("أضف القاعدة", "Add Rule"), "Add Rule")}</Button>
          </div>
        </Card>
      </div>
    </PortalLayout>
  );
};

export default PartnerPricingPage;
