// REVIEW-ONLY candidate. Target: supabase/functions/_shared/otp-v2/deps.ts
import { rpcStore, supabaseAuthAdmin, supabaseProfiles, type ServiceClient } from "./adapters.ts";
import { createSmsProvider } from "./sms.ts";
import { forwardingPolicy } from "./net.ts";
import type { FlowDeps } from "./flows.ts";

/** Builds production deps. Missing SMS provider or OTP_PEPPER => flows fail closed. */
export function buildDeps(client: ServiceClient, env: (name: string) => string | undefined): FlowDeps {
  return {
    store: rpcStore(client),
    auth: supabaseAuthAdmin(client),
    profiles: supabaseProfiles(client),
    sms: createSmsProvider(env),
    pepper: env("OTP_PEPPER"),
    forwarding: forwardingPolicy(env),
    minSendMs: boundedMs(env("OTP_SEND_MIN_MS"), 1500),
  };
}

/** Integer milliseconds in [0, 5000]; anything else -> fallback. */
export function boundedMs(raw: string | undefined, fallback: number): number {
  if (raw === undefined || !/^\d{1,4}$/.test(raw.trim())) return fallback;
  const n = Number(raw.trim());
  return n <= 5000 ? n : fallback;
}
