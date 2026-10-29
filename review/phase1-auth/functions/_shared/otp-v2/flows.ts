// REVIEW-ONLY candidate. Target: supabase/functions/_shared/otp-v2/flows.ts
//
// Orchestration only. Atomicity (rate limit, cooldown, single live challenge,
// single successful consumption, durable attempt counting, network limits)
// lives in the SQL functions of migrations/001 + 002 — not here.
//
// Phase 1B changes:
//   * every send/verify first passes otp_v2_network_check (per IP, per
//     network, phone+IP, global send breaker) using digests from net.ts;
//   * register for an existing account sends a no-code NOTICE SMS and returns
//     the same response as a real send (no enumeration oracle);
//   * a pre-existing, untrusted identity on the synthetic email (e.g. created
//     through public sign-up) is never adopted: sign-in fails closed and a
//     privacy-safe identity_conflict event is recorded.

import { generateCode, generateSalt, hashCode, MIN_PEPPER_LENGTH } from "./crypto.ts";
import { phoneTag, type ClientNet, type ForwardingPolicy } from "./net.ts";
import { sendWithTimeout, type SmsProvider } from "./sms.ts";
import { syntheticEmail, type AuthAdmin, type OtpStore, type Profiles, type Purpose } from "./ports.ts";

export interface FlowDeps {
  store: OtpStore;
  sms: SmsProvider;
  auth: AuthAdmin;
  profiles: Profiles;
  pepper: string | undefined;
  smsTimeoutMs?: number;
  /** Floor for send-code response time (ms) so "sent" vs "suppressed" is not timeable. */
  minSendMs?: number;
  /** How to read the client address from proxy headers (net.ts). */
  forwarding?: ForwardingPolicy;
}

export type StartResult =
  | { kind: "ok"; challengeId: string; resendAfterSeconds: number }
  | { kind: "cooldown" | "rate_limited"; retryAfterSeconds: number }
  | { kind: "sms_unavailable" };

const smsBody = (code: string) => `رمز التحقق من تِكلّه: ${code}\nTKLH code: ${code}`;
/** No code inside: the legitimate owner learns how to sign in; a prober learns nothing. */
export const NOTICE_BODY =
  "رقمك مسجّل لدى تِكلّه بالفعل. سجّل الدخول بكلمة المرور أو استخدم «نسيت كلمة المرور».\n" +
  "This number already has a TKLH account. Sign in with your password or use \"Forgot password\".";

export const otpReady = (d: Pick<FlowDeps, "sms" | "pepper">) =>
  d.sms.enabled && typeof d.pepper === "string" && d.pepper.length >= MIN_PEPPER_LENGTH;

async function guard(d: FlowDeps, action: "send" | "verify", phone: string, net: ClientNet) {
  const tag = await phoneTag(d.pepper as string, phone);
  if (!net.known) await d.store.securityEvent("ip_unknown", net.tag, tag);
  return d.store.networkCheck(action, phone, net, tag);
}

export async function startChallenge(d: FlowDeps, phone: string, purpose: Purpose, net: ClientNet): Promise<StartResult> {
  // Fail closed BEFORE creating anything: no provider or no pepper -> no challenge.
  if (!otpReady(d)) return { kind: "sms_unavailable" };

  // Network limits run before the per-phone budget, so one abusive network
  // cannot burn a victim's hourly phone budget.
  const g = await guard(d, "send", phone, net);
  if (!g.allowed) return { kind: "rate_limited", retryAfterSeconds: g.retryAfterSeconds };

  const code = generateCode();
  const salt = generateSalt();
  const codeHash = await hashCode(d.pepper as string, salt, purpose, phone, code);
  const issued = await d.store.issue(phone, purpose, salt, codeHash);

  switch (issued.outcome) {
    case "cooldown":
    case "rate_limited":
      return { kind: issued.outcome, retryAfterSeconds: issued.retryAfterSeconds };
    case "suppressed":
      // Generic: indistinguishable from a real send for the caller.
      return { kind: "ok", challengeId: issued.challengeId as string, resendAfterSeconds: issued.retryAfterSeconds };
    case "notice": {
      // Same provider call and same response shape as a real send.
      const sent = await sendWithTimeout(d.sms, phone, NOTICE_BODY, d.smsTimeoutMs ?? 8000);
      return sent.status === "accepted"
        ? { kind: "ok", challengeId: issued.challengeId as string, resendAfterSeconds: issued.retryAfterSeconds }
        : { kind: "sms_unavailable" };
    }
    case "send": {
      const id = issued.challengeId as string;
      const sent = await sendWithTimeout(d.sms, phone, smsBody(code), d.smsTimeoutMs ?? 8000);
      if (sent.status === "accepted") {
        const ok = await d.store.markDelivery(id, "accepted", sent.providerRef);
        // Superseded by a concurrent resend between issue and mark: this code is dead.
        return ok ? { kind: "ok", challengeId: id, resendAfterSeconds: issued.retryAfterSeconds } : { kind: "sms_unavailable" };
      }
      // rejected / unknown (timeout): retire the challenge, keep the row for rate limits.
      await d.store.markDelivery(id, sent.status, null);
      return { kind: "sms_unavailable" };
    }
  }
}

export type VerifyResult =
  | { kind: "verified"; accountId: string | null }
  | { kind: "invalid" | "expired" | "locked" | "rate_limited" };

type VerifyInput = { challengeId: string; phone: string; purpose: Purpose; code: string; net: ClientNet };

export async function verifyChallenge(d: FlowDeps, input: VerifyInput): Promise<VerifyResult> {
  if (!otpReady(d)) return { kind: "invalid" };
  const g = await guard(d, "verify", input.phone, input.net);
  if (!g.allowed) return { kind: "rate_limited" };
  const salt = await d.store.salt(input.challengeId, input.phone, input.purpose);
  if (!salt) return { kind: "invalid" };
  const codeHash = await hashCode(d.pepper as string, salt, input.purpose, input.phone, input.code);
  const r = await d.store.verify(input.challengeId, input.phone, input.purpose, codeHash);
  return r.outcome === "verified" ? { kind: "verified", accountId: r.accountId } : { kind: r.outcome };
}

// ---- customer: phone code -> session (no password anywhere) ------------------

export type CustomerResult =
  | { kind: "ok"; tokenHash: string; needsProfile: boolean; displayName: string | null; contactEmail: string | null }
  | { kind: "invalid" | "expired" | "locked" | "rate_limited" }
  | { kind: "session_unavailable" };

export async function customerSignIn(
  d: FlowDeps,
  input: { challengeId: string; phone: string; code: string; displayName: string | null; contactEmail: string | null; net: ClientNet },
): Promise<CustomerResult> {
  const v = await verifyChallenge(d, { ...input, purpose: "signin" });
  if (v.kind !== "verified") return v;
  // From here the code is consumed. Any failure requires a NEW code; nothing
  // below can re-open the challenge or fall back to a password.
  const email = syntheticEmail(input.phone);
  let accountId = v.accountId;
  if (!accountId) {
    const created = await d.auth.createPhoneUser(email, { displayName: input.displayName ?? input.phone, phone: input.phone });
    if (created.kind === "created") accountId = created.id;
    // "exists": sequential duplicate (422 email_exists). "error": observed on the
    // real auth server (2.180.0) for CONCURRENT duplicates — losers get 500
    // unexpected_failure, not email_exists. Both re-resolve through the trusted rule.
    else if (created.kind === "exists" || created.kind === "error") accountId = await d.store.accountForPhone(input.phone);
    else return { kind: "session_unavailable" };
    if (!accountId) {
      // The synthetic email is taken by an identity this service did not
      // create (or that is unconfirmed/banned). Never adopt it.
      if (created.kind === "exists") {
        await d.store.securityEvent("identity_conflict", input.net.tag, await phoneTag(d.pepper as string, input.phone));
      }
      return { kind: "session_unavailable" };
    }
  }

  const existing = await d.profiles.get(accountId);
  const realName = existing?.displayName && existing.displayName !== input.phone ? existing.displayName : null;
  const displayName = input.displayName ?? realName;
  const contactEmail = input.contactEmail ?? existing?.contactEmail ?? null;
  if (input.displayName || input.contactEmail) {
    await d.profiles.save(accountId, {
      phone: input.phone,
      ...(input.displayName ? { displayName: input.displayName } : {}),
      ...(input.contactEmail ? { contactEmail: input.contactEmail } : {}),
    });
  }

  const tokenHash = await d.auth.sessionTokenHash(email);
  if (!tokenHash) return { kind: "session_unavailable" };
  return { kind: "ok", tokenHash, needsProfile: !displayName || !contactEmail, displayName, contactEmail };
}

// ---- partner: register / reset (password login itself is unchanged) ---------

export type PartnerResult =
  | { kind: "ok" }
  | { kind: "invalid" | "expired" | "locked" | "rate_limited" }
  | { kind: "account_exists" | "weak_password" | "unavailable" };

type PartnerInput = { challengeId: string; phone: string; code: string; password: string; net: ClientNet };

export async function partnerRegister(d: FlowDeps, input: PartnerInput): Promise<PartnerResult> {
  const v = await verifyChallenge(d, { ...input, purpose: "register" });
  if (v.kind !== "verified") return v;
  // Only reachable by the holder of a delivered code (the phone owner), so
  // this is not an enumeration oracle.
  if (v.accountId) return { kind: "account_exists" };
  const created = await d.auth.createPhoneUser(syntheticEmail(input.phone), {
    password: input.password, displayName: input.phone, phone: input.phone,
  });
  if (created.kind === "exists") return { kind: "account_exists" }; // unique email = race-safe identity
  if (created.kind === "weak_password") return { kind: "weak_password" };
  if (created.kind === "error") {
    // Concurrent-duplicate losers surface as a generic error on the real auth server.
    return (await d.store.accountForPhone(input.phone)) ? { kind: "account_exists" } : { kind: "unavailable" };
  }
  await d.profiles.save(created.id, { phone: input.phone });
  return { kind: "ok" }; // NO vendor role: granted only by admin approval.
}

export async function partnerReset(d: FlowDeps, input: PartnerInput): Promise<PartnerResult> {
  const v = await verifyChallenge(d, { ...input, purpose: "reset" });
  if (v.kind !== "verified") return v;
  if (!v.accountId) return { kind: "invalid" };
  const r = await d.auth.setPassword(v.accountId, input.password);
  if (r === "weak_password") return { kind: "weak_password" };
  if (r === "error") return { kind: "unavailable" };
  return { kind: "ok" };
}

/** Pads a response to at least `minMs` after `startedAt` (timing uniformity). */
export async function padTo(startedAt: number, minMs: number | undefined): Promise<void> {
  const wait = (minMs ?? 0) - (Date.now() - startedAt);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}
