// REVIEW-ONLY candidate. Target: supabase/functions/partner-auth/index.ts (Deno entrypoint)
import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { buildDeps } from "../_shared/otp-v2/deps.ts";
import type { ServiceClient } from "../_shared/otp-v2/adapters.ts";
import { jsonResponse } from "../_shared/otp-v2/http.ts";
import { createPartnerAuthHandler } from "./handler.ts";

const url = Deno.env.get("SUPABASE_URL");
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

const handler = url && key
  ? createPartnerAuthHandler(buildDeps(
      createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) as unknown as ServiceClient,
      (n) => Deno.env.get(n),
    ))
  : (req: Request) => Promise.resolve(jsonResponse({ error: "unavailable" }, 503, req.headers.get("origin")));

Deno.serve(handler);
