// REVIEW-ONLY candidate. Target: supabase/functions/_shared/otp-v2/ports.ts
// Narrow interfaces the flows depend on. Production adapters live in
// adapters.ts; tests use the real SQL via a local Postgres (integration) or a
// scripted fake (unit — orchestration only, proves nothing about atomicity).

export type Purpose = "signin" | "register" | "reset";

/**
 * notice      register for an EXISTING account: send a no-code "you already
 *             have an account" SMS; the caller's response is identical to a
 *             normal send (Phase 1B: no registration enumeration oracle).
 * suppressed  reset for an UNKNOWN account: send nothing; same response.
 */
export type IssueOutcome = "send" | "suppressed" | "notice" | "cooldown" | "rate_limited";
export type NetAction = "send" | "verify";
export type SecurityEvent = "identity_conflict" | "ip_unknown";
export type VerifyOutcome = "verified" | "invalid" | "expired" | "locked";

export interface OtpStore {
  issue(phone: string, purpose: Purpose, salt: string, codeHash: string):
    Promise<{ outcome: IssueOutcome; challengeId: string | null; retryAfterSeconds: number }>;
  markDelivery(challengeId: string, status: "accepted" | "rejected" | "unknown", providerRef: string | null): Promise<boolean>;
  salt(challengeId: string, phone: string, purpose: Purpose): Promise<string | null>;
  verify(challengeId: string, phone: string, purpose: Purpose, codeHash: string):
    Promise<{ outcome: VerifyOutcome; accountId: string | null; attemptsRemaining: number }>;
  accountForPhone(phone: string): Promise<string | null>;
  /**
   * Atomic per-IP / per-network / phone+IP / global limits (Phase 1B).
   * Only digests are passed; raw addresses never reach the database.
   */
  networkCheck(action: NetAction, phone: string, net: { ipHash: string; netHash: string; known: boolean }, phoneTag: string):
    Promise<{ allowed: boolean; scope: string | null; retryAfterSeconds: number }>;
  /** Privacy-safe security event (tags only, no phone/IP). Never throws. */
  securityEvent(event: SecurityEvent, ipTag: string, phoneTag: string): Promise<void>;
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

/** Written into app_metadata (service-role only) for identities created by this service. */
export const IDENTITY_MARKER = { tklh_identity: "phone_v2" } as const;
/** Official identity domain (P0 remediation): new identities are created only here. */
export const SYNTHETIC_DOMAIN = "phone.tklh.sa";
/** Legacy, uncontrolled domain: lookup only (SQL otp_v2_account_for_phone), never creation. */
export const LEGACY_SYNTHETIC_DOMAIN = "phone.tekillah.app";
export const syntheticEmail = (phoneE164: string) => `${phoneE164.slice(1)}@${SYNTHETIC_DOMAIN}`;
