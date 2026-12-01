// ---------------------------------------------------------------------------
// CORS allowlist — browsers may call these functions only from TKLH's own
// sites, this project's Lovable previews, or a local dev server.
// The CORS headers are applied to EVERY response by `withCors`, so handlers
// never decide the origin themselves.
// ---------------------------------------------------------------------------
const PROJECT_ID = "d978ea61-fed9-4b34-bbe9-757c7793d22b";
const OWN_HOSTS = new Set([
  "tklh.sa",
  "www.tklh.sa",
  "partner.tklh.sa",
  "admin.tklh.sa",
  "tklh.lovable.app",
]);
const PREVIEW_SUFFIX = /\.(lovable\.app|lovableproject\.com|lovable\.dev)$/;
const FALLBACK_ORIGIN = "https://tklh.sa";

export const isAllowedOrigin = (origin: string | null): boolean => {
  if (!origin) return false;
  try {
    const url = new URL(origin);
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return true;
    if (url.protocol !== "https:") return false;
    if (OWN_HOSTS.has(url.hostname)) return true;
    return url.hostname.includes(PROJECT_ID) && PREVIEW_SUFFIX.test(url.hostname);
  } catch {
    return false;
  }
};

export const corsFor = (req: Request): Record<string, string> => {
  const origin = req.headers.get("Origin");
  return {
    "Access-Control-Allow-Origin": isAllowedOrigin(origin) ? origin! : FALLBACK_ORIGIN,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-supabase-api-version, x-lovable-aig-run-id",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  };
};

type Handler = (req: Request) => Response | Promise<Response>;

/** Answers preflight and stamps the allowlisted CORS headers on every response. */
export const withCors = (handler: Handler): Handler => async (req) => {
  const cors = corsFor(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  let res: Response;
  try {
    res = await handler(req);
  } catch (error) {
    console.error("unhandled function error:", error);
    res = new Response(JSON.stringify({ error: "unexpected_error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
  const headers = new Headers(res.headers);
  for (const [key, value] of Object.entries(cors)) headers.set(key, value);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
};
