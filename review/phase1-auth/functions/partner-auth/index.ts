// REVIEW-ONLY candidate. Target: supabase/functions/partner-auth/index.ts (Deno entrypoint)
import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { buildDeps } from "../_shared/otp-v2/deps.ts";
import type { ProfilesTable, ServiceClient } from "../_shared/otp-v2/adapters.ts";
import { jsonResponse } from "../_shared/otp-v2/http.ts";
import { createPartnerAuthHandler } from "./handler.ts";

const url = Deno.env.get("SUPABASE_URL");
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

function serviceClient(u: string, k: string): ServiceClient {
  const c = createClient(u, k, { auth: { persistSession: false, autoRefreshToken: false } });
  // rpc + auth.admin are structurally type-checked against supabase-js here.
  const typed: Pick<ServiceClient, "rpc" | "auth"> = c;
  // Unverified cast: supabase-js query-builder generics are too deep to check
  // structurally; only from("profiles").select/eq/maybeSingle/upsert are used.
  const profiles = c as unknown as ProfilesTable;
  return { rpc: (fn, args) => typed.rpc(fn, args), auth: typed.auth, from: (t) => profiles.from(t) };
}

const handler = url && key
  ? createPartnerAuthHandler(buildDeps(serviceClient(url, key), (n) => Deno.env.get(n)))
  : (req: Request) => Promise.resolve(jsonResponse({ error: "unavailable" }, 503, req.headers.get("origin")));

Deno.serve(handler);
