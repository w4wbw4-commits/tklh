import { Navigate, Route } from "react-router-dom";
import { lazyWithRetry } from "@/lib/lazyWithRetry";
import { RequireAdmin } from "@/domain/users/guards";

const Admin = lazyWithRetry(() => import("@/pages/Admin.tsx"));
const Auth = lazyWithRetry(() => import("@/pages/Auth.tsx"));
const ForgotPassword = lazyWithRetry(() => import("@/pages/ForgotPassword.tsx"));
const ResetPassword = lazyWithRetry(() => import("@/pages/ResetPassword.tsx"));
const AdminUnauthorized = lazyWithRetry(() => import("@/pages/AdminUnauthorized.tsx"));

/**
 * Admin console (admin.tklh.sa). `/admin` stays valid on the main domain too.
 * The admin shell mounts its own sign-in (`/auth`, `/login`) and a denied page
 * so the guard's redirects never land on a missing route.
 */
export const adminRoutes = [
  <Route key="/admin" path="/admin" element={<RequireAdmin><Admin /></RequireAdmin>} />,
  <Route key="/admin/unauthorized" path="/admin/unauthorized" element={<AdminUnauthorized />} />,
];

/** Sign-in routes only mounted on the admin shell (the customer shell has its own /auth). */
export const adminAuthRoutes = [
  <Route key="/auth" path="/auth" element={<Auth />} />,
  <Route key="/forgot-password" path="/forgot-password" element={<ForgotPassword />} />,
  <Route key="/reset-password" path="/reset-password" element={<ResetPassword />} />,
  <Route key="/login" path="/login" element={<Navigate to="/auth?redirect=/admin" replace />} />,
];
