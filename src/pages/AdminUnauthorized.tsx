import { useNavigate } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

const AdminUnauthorized = () => {
  const navigate = useNavigate();
  const switchAccount = async () => {
    await supabase.auth.signOut();
    navigate("/auth?redirect=/admin", { replace: true });
  };
  return (
    <main dir="rtl" className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
        <ShieldAlert className="mx-auto h-12 w-12 text-primary" />
        <h1 className="mt-4 text-xl font-bold text-foreground">هذا الحساب غير مصرح له</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          لا يملك الحساب الحالي صلاحية الوصول إلى لوحة الإدارة. سجّل الدخول برقم الإدارة.
        </p>
        <Button className="mt-6 w-full" onClick={switchAccount}>تسجيل الخروج والدخول بحساب آخر</Button>
      </div>
    </main>
  );
};

export default AdminUnauthorized;
