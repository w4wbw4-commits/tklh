// REVIEW-ONLY candidate. Target: supabase/functions/_shared/otp-v2/flows.ts
//
// Orchestration only. Atomicity (rate limit, cooldown, single live challenge,
// single successful consumption, durable attempt counting) lives in the SQL
// functions of migrations/001_phone_otp_v2.sql — not here.

import { generateCode, generateSalt, hashCode, MIN_PEPPER_LENGTH } from "./crypto.ts";
import { sendWithTimeout, type SmsProvider } from "./sms.ts";
import { syntheticEmail, type AuthAdmin, type OtpStore, type Profiles, type Purpose } from "./ports.ts";

export interface FlowDeps {
  store: OtpStore;
  sms: SmsProvider;
  auth: AuthAdmin;
  profiles: Profiles;
  pepper: string | undefined;
  smsTimeoutMs?: number;
}

export type StartResult =
  | { kind: "ok"; challengeId: string; resendAfterSeconds: number }
  | { kind: "account_exists" }
  | { kind: "cooldown" | "rate_limited"; retryAfterSeconds: number }
  | { kind: "sms_unavailable" };

const smsBody = (code: string) => `رمز التحقق من تِكلّه: ${code}\nTKLH code: ${code}`;

export const otpReady = (d: Pick<FlowDeps, "sms" | "pepper">) =>
  d.sms.enabled && typeof d.pepper === "string" && d.pepper.length >= MIN_PEPPER_LENGTH;

export async function startChallenge(d: FlowDeps, phone: string, purpose: Purpose): Promise<StartResult> {
  // Fail closed BEFORE creating anything: no provider or no pepper -> no challenge.
  if (!otpReady(d)) return { kind: "sms_unavailable" };

  const code = generateCode();
  const salt = generateSalt();
  const codeHash = await hashCode(d.pepper as string, salt, purpose, phone, code);
  const issued = await d.store.issue(phone, purpose, salt, codeHash);

  switch (issued.outcome) {
    case "cooldown":
    case "rate_limited":
      return { kind: issued.outcome, retryAfterSeconds: issued.retryAfterSeconds };
    case "account_exists":
      return { kind: "account_exists" };
    case "suppressed":
      // Generic: indistinguishable from a real send for the caller.
      return { kind: "ok", challengeId: issued.challengeId as string, resendAfterSeconds: issued.retryAfterSeconds };
    case "send": {
      const id = issued.challengeId as string;
      const sent = await sendWithTimeout(d.sms, `${phone}`, smsBody(code), d.smsTimeoutMs ?? 8000);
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
  | { kind: "invalid" | "expired" | "locked" };

export async function verifyChallenge(d: FlowDeps, input: { challengeId: string; phone: string; purpose: Purpose; code: string }): Promise<VerifyResult> {
  if (!otpReady(d)) return { kind: "invalid" };
  const salt = await d.store.salt(input.challengeId, input.phone, input.purpose);
  if (!salt) return { kind: "invalid" };
  const codeHash = await hashCode(d.pepper as string, salt, input.purpose, input.phone, input.code);
  const r = await d.store.verify(input.challengeId, input.phone, input.purpose, codeHash);
  return r.outcome === "verified" ? { kind: "verified", accountId: r.accountId } : { kind: r.outcome };
}

// ---- customer: phone code -> session (no password anywhere) ------------------

export type CustomerResult =
  | { kind: "ok"; tokenHash: string; needsProfile: boolean; displayName: string | null; contactEmail: string | null }
  | { kind: "invalid" | "expired" | "locked" }
  | { kind: "session_unavailable" };

export async function customerSignIn(
  d: FlowDeps,
  input: { challengeId: string; phone: string; code: string; displayName: string | null; contactEmail: string | null },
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
    else if (created.kind === "exists") accountId = await d.store.accountForPhone(input.phone); // race: created concurrently
    else return { kind: "session_unavailable" };
    if (!accountId) return { kind: "session_unavailable" };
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
  | { kind: "invalid" | "expired" | "locked" }
  | { kind: "account_exists" | "weak_password" | "unavailable" };

export async function partnerRegister(d: FlowDeps, input: { challengeId: string; phone: string; code: string; password: string }): Promise<PartnerResult> {
  const v = await verifyChallenge(d, { ...input, purpose: "register" });
  if (v.kind !== "verified") return v;
  if (v.accountId) return { kind: "account_exists" };
  const created = await d.auth.createPhoneUser(syntheticEmail(input.phone), {
    password: input.password, displayName: input.phone, phone: input.phone,
  });
  if (created.kind === "exists") return { kind: "account_exists" }; // unique email = race-safe identity
  if (created.kind === "weak_password") return { kind: "weak_password" };
  if (created.kind === "error") return { kind: "unavailable" };
  await d.profiles.save(created.id, { phone: input.phone });
  return { kind: "ok" }; // NO vendor role: granted only by admin approval.
}

export async function partnerReset(d: FlowDeps, input: { challengeId: string; phone: string; code: string; password: string }): Promise<PartnerResult> {
  const v = await verifyChallenge(d, { ...input, purpose: "reset" });
  if (v.kind !== "verified") return v;
  if (!v.accountId) return { kind: "invalid" };
  const r = await d.auth.setPassword(v.accountId, input.password);
  if (r === "weak_password") return { kind: "weak_password" };
  if (r === "error") return { kind: "unavailable" };
  return { kind: "ok" };
}
