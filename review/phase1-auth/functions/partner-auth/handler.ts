// REVIEW-ONLY candidate. Target: supabase/functions/partner-auth/handler.ts
// Partner register / password reset by phone code. Partner phone+password
// sign-in is unchanged and happens client-side via the auth API.
// Reset responses are generic: they never reveal whether an account exists.

import {
  RequestError, isAllowedOrigin, jsonResponse, onlyKeys, preflight, readJsonObject,
  reqCode, reqPassword, reqPhone, reqUuid, safeLog,
} from "../_shared/otp-v2/http.ts";
import { StoreError } from "../_shared/otp-v2/adapters.ts";
import { partnerRegister, partnerReset, startChallenge, type FlowDeps } from "../_shared/otp-v2/flows.ts";

const FN = "partner-auth";

export function createPartnerAuthHandler(deps: FlowDeps) {
  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get("origin");
    if (req.method === "OPTIONS") return preflight(origin);
    if (origin !== null && !isAllowedOrigin(origin)) return jsonResponse({ error: "forbidden_origin" }, 403, null);

    try {
      const raw = await readJsonObject(req);
      const action = raw.action;

      if (action === "send-code") {
        const b = onlyKeys(raw, ["action", "phone", "purpose"] as const);
        const phone = reqPhone(b.phone);
        if (b.purpose !== "register" && b.purpose !== "reset") throw new RequestError(400, "invalid_purpose");
        const r = await startChallenge(deps, phone, b.purpose);
        safeLog(FN, "send", { phone, outcome: r.kind });
        switch (r.kind) {
          case "ok": return jsonResponse({ ok: true, challengeId: r.challengeId, resendAfterSeconds: r.resendAfterSeconds }, 200, origin);
          case "account_exists": return jsonResponse({ error: "phone_exists" }, 409, origin);
          case "cooldown": return jsonResponse({ error: "resend_cooldown", retryAfterSeconds: r.retryAfterSeconds }, 429, origin);
          case "rate_limited": return jsonResponse({ error: "rate_limited", retryAfterSeconds: r.retryAfterSeconds }, 429, origin);
          default: return jsonResponse({ error: "sms_unavailable" }, 503, origin);
        }
      }

      if (action === "register" || action === "reset-password") {
        const b = onlyKeys(raw, ["action", "phone", "challengeId", "code", "password"] as const);
        const phone = reqPhone(b.phone);
        const challengeId = reqUuid(b.challengeId);
        const code = reqCode(b.code);
        const password = reqPassword(b.password); // validated BEFORE the code is spent
        const input = { challengeId, phone, code, password };
        const r = action === "register" ? await partnerRegister(deps, input) : await partnerReset(deps, input);
        safeLog(FN, action, { phone, outcome: r.kind });
        switch (r.kind) {
          case "ok": return jsonResponse({ ok: true }, 200, origin);
          case "expired": return jsonResponse({ error: "code_expired" }, 400, origin);
          case "locked": return jsonResponse({ error: "too_many_attempts" }, 429, origin);
          case "account_exists": return jsonResponse({ error: "phone_exists" }, 409, origin);
          case "weak_password": return jsonResponse({ error: "pwned_password" }, 400, origin);
          case "unavailable": return jsonResponse({ error: "unavailable" }, 503, origin);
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
