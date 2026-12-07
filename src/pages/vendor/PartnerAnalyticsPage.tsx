import { L } from "@/i18n/bilingual";
import { useEffect, useState } from "react";
import { bookingsService } from "@/domain";
import { PortalLayout, PortalHeader, PortalSubnav } from "@/components/tekillah/vendor/PortalLayout";
import { REPORTS_SUBNAV } from "@/components/tekillah/vendor/portalSubnav";
import { usePartnerVendor } from "@/hooks/usePartnerVendor";
import PartnerSalesPage from "./PartnerSalesPage";
import { PortalCard } from "@/components/tekillah/vendor/portal/parts";
import { Wallet, Clock, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Line, LineChart } from "recharts";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const monthLabel = (d: Date) => d.toLocaleDateString(L("ar-SA", "en-US"), { month: "short" });

const PartnerAnalyticsPage = () => {
  const { vendor } = usePartnerVendor();
  const [data, setData] = useState({
    totalEarnings: 0, pendingPayments: 0, growth: 0,
    monthly: [] as Array<{ month: string; revenue: number; bookings: number }>,
  });

  useEffect(() => {
    if (!vendor) return;
    (async () => {
      const { data: rows } = await bookingsService.listForVendorAnalytics(vendor.id);
      const all = (rows as Array<{ event_date: string; total_price: number | null; status: string }>) || [];
      const totalEarnings = all.filter((b) => ["confirmed", "completed"].includes(b.status)).reduce((s, b) => s + Number(b.total_price ?? 0), 0);
      const pendingPayments = all.filter((b) => b.status === "pending").reduce((s, b) => s + Number(b.total_price ?? 0), 0);
      const buckets: Record<string, { revenue: number; bookings: number }> = {};
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        buckets[key] = { revenue: 0, bookings: 0 };
      }
      all.forEach((b) => {
        const key = b.event_date.slice(0, 7);
        if (buckets[key] && ["confirmed", "completed"].includes(b.status)) {
          buckets[key].revenue += Number(b.total_price ?? 0); buckets[key].bookings += 1;
        }
      });
      const monthly = Object.entries(buckets).map(([key, v]) => {
        const [y, m] = key.split("-");
        return { month: monthLabel(new Date(Number(y), Number(m) - 1, 1)), ...v };
      });
      const growth = monthly.length >= 2 && monthly[monthly.length - 2].revenue > 0
        ? ((monthly[monthly.length - 1].revenue - monthly[monthly.length - 2].revenue) / monthly[monthly.length - 2].revenue) * 100 : 0;
      setData({ totalEarnings, pendingPayments, growth, monthly });
    })();
  }, [vendor]);

  return (
    <PortalLayout>
      <PortalHeader title={L("التحليلات والمبيعات", "Analytics & Sales")} subtitle={L("الإيرادات والنمو، مع استيراد وتصدير مبيعاتك في مكان واحد", "Revenue & Growth, with sales import/export in one place")} />
      <PortalSubnav items={REPORTS_SUBNAV} />
      <div className="tkpp-kpis three">
        <PortalCard className="tkpp-kpi ink"><Wallet className="ic" /><span className="v">{fmt(data.totalEarnings)}</span><span className="l">{L(L("إجمالي الإيرادات ()", "Total Revenue ()"), "Total Revenue ()")}</span></PortalCard>
        <PortalCard className="tkpp-kpi"><Clock className="ic" /><span className="v">{fmt(data.pendingPayments)}</span><span className="l">{L(L("مدفوعات معلقة ()", "Pending Payments ()"), "Pending Payments ()")}</span></PortalCard>
        <PortalCard className="tkpp-kpi" data-trend={data.growth >= 0 ? "up" : "down"}>
          <TrendingUp className="ic" />
          <span className="v" dir="ltr">
            {data.growth >= 0 ? "+" : ""}{data.growth.toFixed(1)}%
          </span>
          <span className="l">{L(L("نمو شهر/شهر", "MoM Growth"), "MoM Growth")}</span>
        </PortalCard>
      </div>
      <div className="tkpp-two">
        <PortalCard>
          <h3>{L(L("الإيرادات الشهرية ()", "Monthly Revenue ()"), "Monthly Revenue ()")}</h3>
          <div className="tkpp-chart" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--foreground) / .14)" vertical={false} />
                <XAxis dataKey="month" stroke="hsl(var(--foreground) / .72)" fontSize={12} tickLine={false} />
                <YAxis stroke="hsl(var(--foreground) / .72)" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: "hsl(var(--foreground) / .06)" }} />
                <Bar dataKey="revenue" fill="hsl(var(--foreground))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </PortalCard>
        <PortalCard>
          <h3>{L(L("عدد الحجوزات الشهرية", "Monthly bookings count"), "Monthly bookings count")}</h3>
          <div className="tkpp-chart" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--foreground) / .14)" vertical={false} />
                <XAxis dataKey="month" stroke="hsl(var(--foreground) / .72)" fontSize={12} tickLine={false} />
                <YAxis stroke="hsl(var(--foreground) / .72)" fontSize={12} allowDecimals={false} tickLine={false} axisLine={false} />
                <Tooltip />
                <Line type="monotone" dataKey="bookings" stroke="var(--accent-ink)" strokeWidth={2.5} dot={{ fill: "var(--accent-ink)", r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </PortalCard>
      </div>
      <PartnerSalesPage embedded />
    </PortalLayout>
  );
};

export default PartnerAnalyticsPage;
