import { db } from "@/domain/client";

// ---------------------------------------------------------------------------
// auth domain — thin, transport-agnostic wrapper. The React session lives in
// `useAuth`; this module is what a mobile client mirrors.
// ---------------------------------------------------------------------------

export const getSession = () => db.auth.getSession();
export const getUser = () => db.auth.getUser();
/**
 * Reports a sign-in event to the admin security log. The server masks the
 * identifier and records the address; a logging failure never blocks sign-in.
 */
export const logAuthEvent = async (
  event: "login_success" | "login_failed" | "logout" | "password_reset_requested" | "password_changed",
  identifier?: string,
) => {
  try {
    await db.rpc("log_auth_event", { _event: event, _identifier: identifier ?? null });
  } catch {
    /* best effort */
  }
};

/** Signs out everywhere: the session is revoked on all devices. */
export const signOut = async () => {
  await logAuthEvent("logout");
  return db.auth.signOut({ scope: "global" });
};

export const signInWithPassword = (email: string, password: string) =>
  db.auth.signInWithPassword({ email, password });

export const signUpWithPassword = (
  email: string,
  password: string,
  options?: { data?: Record<string, unknown>; emailRedirectTo?: string },
) => db.auth.signUp({ email, password, options });

export const resetPasswordForEmail = (email: string, redirectTo?: string) =>
  db.auth.resetPasswordForEmail(email, redirectTo ? { redirectTo } : undefined);

export const updatePassword = async (password: string) => {
  const result = await db.auth.updateUser({ password });
  if (!result.error) await logAuthEvent("password_changed");
  return result;
};

export const onAuthStateChange: typeof db.auth.onAuthStateChange = (cb) =>
  db.auth.onAuthStateChange(cb);

export const setSession = (accessToken: string, refreshToken: string) =>
  db.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
