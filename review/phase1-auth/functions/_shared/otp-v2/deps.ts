// REVIEW-ONLY candidate. Target: supabase/functions/_shared/otp-v2/deps.ts
import { rpcStore, supabaseAuthAdmin, supabaseProfiles, type ServiceClient } from "./adapters.ts";
import { createSmsProvider } from "./sms.ts";
import type { FlowDeps } from "./flows.ts";

/** Builds production deps. Missing SMS provider or OTP_PEPPER => flows fail closed. */
export function buildDeps(client: ServiceClient, env: (name: string) => string | undefined): FlowDeps {
  return {
    store: rpcStore(client),
    auth: supabaseAuthAdmin(client),
    profiles: supabaseProfiles(client),
    sms: createSmsProvider(env),
    pepper: env("OTP_PEPPER"),
  };
}
