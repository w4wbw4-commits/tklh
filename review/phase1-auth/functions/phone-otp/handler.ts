// REVIEW-ONLY candidate. Target: supabase/functions/phone-otp/handler.ts
// Customer phone sign-in. Responses never contain a code, hash, salt or
// password; the session credential (tokenHash) is returned once, no-store.

import {
  RequestError, isAllowedOrigin, jsonResponse, onlyKeys, optEmail, optName, preflight,
  readJsonObject, reqCode, reqPhone, reqUuid, safeLog,
} from "../_shared/otp-v2/http.ts";
import { StoreError } from "../_shared/otp-v2/adapters.ts";
import { customerSignIn, padTo, startChallenge, type FlowDeps } from "../_shared/otp-v2/flows.ts";
import { netForRequest } from "../_shared/otp-v2/net.ts";

const FN = "phone-otp";

export function createPhoneOtpHandler(deps: FlowDeps) {
  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get("origin");
    if (req.method === "OPTIONS") return preflight(origin);
    if (origin !== null && !isAllowedOrigin(origin)) return jsonResponse({ error: "forbidden_origin" }, 403, null);
    const started = Date.now();

    try {
      const raw = await readJsonObject(req);
      const action = raw.action;

      if (action === "send") {
        const b = onlyKeys(raw, ["action", "phone"] as const);
        const phone = reqPhone(b.phone);
        const net = await netForRequest(req.headers, deps.forwarding, deps.pepper);
        const r = await startChallenge(deps, phone, "signin", net);
        await padTo(started, deps.minSendMs);
        safeLog(FN, "send", { phone, outcome: r.kind, ipTag: net.tag });
        switch (r.kind) {
          case "ok": return jsonResponse({ ok: true, challengeId: r.challengeId, resendAfterSeconds: r.resendAfterSeconds }, 200, origin);
          case "cooldown": return jsonResponse({ error: "resend_cooldown", retryAfterSeconds: r.retryAfterSeconds }, 429, origin);
          case "rate_limited": return jsonResponse({ error: "rate_limited", retryAfterSeconds: r.retryAfterSeconds }, 429, origin);
          default: return jsonResponse({ error: "sms_unavailable" }, 503, origin);
        }
      }

      if (action === "verify") {
        const b = onlyKeys(raw, ["action", "phone", "challengeId", "code", "displayName", "contactEmail"] as const);
        const phone = reqPhone(b.phone);
        const challengeId = reqUuid(b.challengeId);
        const code = reqCode(b.code);
        const displayName = optName(b.displayName);
        const contactEmail = optEmail(b.contactEmail);
        const net = await netForRequest(req.headers, deps.forwarding, deps.pepper);
        const r = await customerSignIn(deps, { challengeId, phone, code, displayName, contactEmail, net });
        safeLog(FN, "verify", { phone, outcome: r.kind, ipTag: net.tag });
        switch (r.kind) {
          case "ok":
            return jsonResponse({
              ok: true, tokenHash: r.tokenHash, needsProfile: r.needsProfile,
              displayName: r.displayName, contactEmail: r.contactEmail,
            }, 200, origin);
          case "expired": return jsonResponse({ error: "code_expired" }, 400, origin);
          case "locked": return jsonResponse({ error: "too_many_attempts" }, 429, origin);
          case "rate_limited": return jsonResponse({ error: "rate_limited" }, 429, origin);
          case "session_unavailable": return jsonResponse({ error: "session_unavailable" }, 503, origin);
          default: return jsonResponse({ error: "invalid_code" }, 400, origin);
        }
      }

      throw new RequestError(400, "unknown_action");
    } catch (e) {
      if (e instanceof RequestError) {
        safeLog(FN, "rejected", { status: e.status, reason: e.code });
        return jsonResponse({ error: e.code }, e.status, origin);
      }
      safeLog(FN, "failed", { status: 500, reason: e instanceof StoreError ? e.message : "exception" });
      return jsonResponse({ error: "unexpected_error" }, 500, origin);
    }
  };
}
