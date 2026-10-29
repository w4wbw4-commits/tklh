// REVIEW-ONLY candidate. Target: supabase/functions/_shared/otp-v2/ports.ts
// Narrow interfaces the flows depend on. Production adapters live in
// adapters.ts; tests use the real SQL via a local Postgres (integration) or a
// scripted fake (unit — orchestration only, proves nothing about atomicity).

export type Purpose = "signin" | "register" | "reset";

export type IssueOutcome = "send" | "suppressed" | "account_exists" | "cooldown" | "rate_limited";
export type VerifyOutcome = "verified" | "invalid" | "expired" | "locked";

export interface OtpStore {
  issue(phone: string, purpose: Purpose, salt: string, codeHash: string):
    Promise<{ outcome: IssueOutcome; challengeId: string | null; retryAfterSeconds: number }>;
  markDelivery(challengeId: string, status: "accepted" | "rejected" | "unknown", providerRef: string | null): Promise<boolean>;
  salt(challengeId: string, phone: string, purpose: Purpose): Promise<string | null>;
  verify(challengeId: string, phone: string, purpose: Purpose, codeHash: string):
    Promise<{ outcome: VerifyOutcome; accountId: string | null; attemptsRemaining: number }>;
  accountForPhone(phone: string): Promise<string | null>;
}

export type CreateUserResult =
  | { kind: "created"; id: string }
  | { kind: "exists" }
  | { kind: "weak_password" }
  | { kind: "error" };

export interface AuthAdmin {
  /** Creates the phone identity (synthetic email, confirmed). Password only for partners. */
  createPhoneUser(email: string, opts: { password?: string; displayName: string; phone: string }): Promise<CreateUserResult>;
  /** Short-lived single-use magic-link token hash for verifyOtp; null on failure. */
  sessionTokenHash(email: string): Promise<string | null>;
  /** Password RESET only (never on sign-in). */
  setPassword(userId: string, password: string): Promise<"ok" | "weak_password" | "error">;
}

export interface Profiles {
  get(userId: string): Promise<{ displayName: string | null; contactEmail: string | null } | null>;
  /** Writes only display fields; phone here is display data, never identity. */
  save(userId: string, fields: { phone: string; displayName?: string; contactEmail?: string }): Promise<boolean>;
}

export const SYNTHETIC_DOMAIN = "phone.tekillah.app";
export const syntheticEmail = (phoneE164: string) => `${phoneE164.slice(1)}@${SYNTHETIC_DOMAIN}`;
