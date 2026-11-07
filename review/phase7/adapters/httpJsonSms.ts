// REVIEW-ONLY candidate (Phase 7). NOT registered in PROVIDERS and NOT deployed.
// A generic JSON-over-HTTPS SMS adapter shape that a real provider entry can wrap once
// a provider is chosen and its contract is validated. It implements the SmsProvider port
// from review/phase1-auth/functions/_shared/otp-v2/sms.ts.
//
// Contract (enforced here, tested in tests/httpJsonSms.test.ts against a LOOPBACK fake):
//   2xx + valid message id  -> accepted (NOT a delivery receipt)
//   4xx                     -> rejected (bad number / auth / policy)
//   5xx, network error, abort, unparseable body -> unknown (may or may not have been queued)
// The message body and credentials are never logged or included in returned values.
import type { SmsOutcome, SmsProvider } from "../../phase1-auth/functions/_shared/otp-v2/sms.ts";

export interface HttpJsonSmsConfig {
  endpoint: string;            // provider send URL (https only)
  apiKey: string;              // sent as Authorization: Bearer <key>
  sender: string;              // approved sender name
  idField?: string;            // JSON field carrying the provider message id (default "id")
  /** Tests only: allow http://127.0.0.1 — never set in production configuration. */
  allowLoopbackHttp?: boolean;
  fetchImpl?: typeof fetch;
}

const SENDER_RE = /^[A-Za-z0-9 .-]{2,11}$/;
const E164_SA = /^\+9665\d{8}$/;

export function createHttpJsonSms(cfg: HttpJsonSmsConfig): SmsProvider {
  let url: URL;
  try { url = new URL(cfg.endpoint); } catch { return { enabled: false, send: async () => ({ status: "rejected" }) }; }
  const loopback = url.protocol === "http:" && url.hostname === "127.0.0.1" && cfg.allowLoopbackHttp === true;
  const valid = (url.protocol === "https:" || loopback) && cfg.apiKey.length >= 16 && SENDER_RE.test(cfg.sender) && !url.username && !url.password;
  if (!valid) return { enabled: false, send: async () => ({ status: "rejected" }) };
  const doFetch = cfg.fetchImpl ?? fetch;
  const idField = cfg.idField ?? "id";
  return {
    enabled: true,
    async send(toE164: string, body: string, signal: AbortSignal): Promise<SmsOutcome> {
      if (!E164_SA.test(toE164) || body.length === 0 || body.length > 480) return { status: "rejected" };
      let res: Response;
      try {
        res = await doFetch(url.toString(), {
          method: "POST", signal, redirect: "error",
          headers: { "content-type": "application/json", authorization: `Bearer ${cfg.apiKey}` },
          body: JSON.stringify({ to: toE164, from: cfg.sender, text: body }),
        });
      } catch { return { status: "unknown" }; }
      if (res.status >= 400 && res.status < 500) { await res.body?.cancel().catch(() => {}); return { status: "rejected" }; }
      if (res.status < 200 || res.status >= 300) { await res.body?.cancel().catch(() => {}); return { status: "unknown" }; }
      try {
        const text = await res.text();
        if (text.length > 4096) return { status: "unknown" };
        const ref = (JSON.parse(text) as Record<string, unknown>)[idField];
        return typeof ref === "string" && ref.length > 0 ? { status: "accepted", providerRef: ref } : { status: "unknown" };
      } catch { return { status: "unknown" }; }
    },
  };
}
